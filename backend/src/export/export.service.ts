import { Injectable, BadRequestException } from '@nestjs/common';
import { mkdir } from 'fs/promises';
import { join } from 'path';
import PDFDocument from 'pdfkit';
import { createWriteStream } from 'fs';
import { PrismaService } from '../prisma/prisma.service';
import { SpecFieldDef } from '../common/product-types/spec-schema';
import { expandSpecSchemaOntologies } from '../common/ontology';
import { STANDARD_MATERIAL_THICKNESS_SPECS } from '../common/material-thickness';

const STORAGE_DIR = process.env.RENDER_STORAGE_DIR ?? './storage/renders';
const EXPORT_DIR = join(process.cwd(), 'storage', 'exports');

// Layout constants -- landscape A4 with a 30pt margin (page ~841.89 x
// 595.28pt). Kept as named constants (not scattered magic numbers) because
// several draw methods need to agree on where a section starts/ends to
// avoid the overlap bug the material-thickness section hit earlier.
const PAGE_MARGIN = 30;
const IMAGES_TOP = 65;
const IMAGES_HEIGHT = 150;
const MIDDLE_TOP = IMAGES_TOP + IMAGES_HEIGHT + 15; // ~230
const MIDDLE_HEIGHT = 180;
const BOTTOM_TOP = MIDDLE_TOP + MIDDLE_HEIGHT + 10; // ~420

@Injectable()
export class ExportService {
  constructor(private prisma: PrismaService) {}

  async exportPdf(designId: string): Promise<string> {
    const design = await this.prisma.design.findUniqueOrThrow({
      where: { id: designId },
      include: { spec: true, wallPreset: true, productType: true, renders: { orderBy: { version: 'desc' }, take: 1 } },
    });

    // Channel Letters designs have `spec` (SignSpec); designs on the generic
    // catalog engine have `specJson` + a productType.specSchema to read
    // field labels from instead -- see drawSpecTables.
    if (!design.spec && !design.specJson) throw new BadRequestException('Design has no spec.');
    const latestRender = design.renders[0];
    if (!latestRender) throw new BadRequestException('Design has no render yet.');

    await mkdir(EXPORT_DIR, { recursive: true });
    const filePath = join(EXPORT_DIR, `${designId}.pdf`);

    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: PAGE_MARGIN });
    const stream = createWriteStream(filePath);
    doc.pipe(stream);

    this.drawHeader(doc, design.name);
    this.drawImagePanels(doc, design, latestRender);
    await this.drawSpecTables(doc, design);
    this.drawFooter(doc);

    doc.end();
    await new Promise<void>((resolve) => stream.on('finish', () => resolve()));

    return `/static/exports/${designId}.pdf`;
  }

  private drawHeader(doc: PDFKit.PDFDocument, name: string) {
    doc.rect(0, 0, doc.page.width, 55).fill('#e5e5e5');
    doc.fillColor('#111').fontSize(16).text(name.toUpperCase(), 30, 18);
    doc.fontSize(9).fillColor('#333').text('AI Channel Letters — Sign Proof', doc.page.width - 260, 15, {
      width: 230,
      align: 'right',
    });
    doc.fillColor('#000');
  }

  /**
   * DAY VIEW / NIGHT VIEW as a dark badge overlaid on the image's top-left
   * corner (not a text line above it) -- matches the reference layout.
   */
  private drawImagePanels(doc: PDFKit.PDFDocument, design: any, render: any) {
    const imgWidth = (doc.page.width - 60 - 10) / 2;

    const dayPath = join(process.cwd(), 'storage', 'renders', design.id, render.dayImageUrl.split('/').pop());
    const nightPath = join(process.cwd(), 'storage', 'renders', design.id, render.nightImageUrl.split('/').pop());

    this.drawImagePanel(doc, dayPath, 30, IMAGES_TOP, imgWidth, IMAGES_HEIGHT, 'DAY VIEW');
    this.drawImagePanel(doc, nightPath, 30 + imgWidth + 10, IMAGES_TOP, imgWidth, IMAGES_HEIGHT, 'NIGHT VIEW');
  }

  private drawImagePanel(doc: PDFKit.PDFDocument, imagePath: string, x: number, y: number, width: number, height: number, label: string) {
    try {
      doc.image(imagePath, x, y, { width, height, fit: [width, height] });
    } catch {
      doc.rect(x, y, width, height).stroke();
    }

    const badgeWidth = doc.font('Helvetica-Bold').fontSize(9).widthOfString(label) + 16;
    doc.rect(x + 8, y + 8, badgeWidth, 18).fill('#111');
    doc.fillColor('#fff').fontSize(9).text(label, x + 8 + 8, y + 8 + 5);
    doc.fillColor('#000');
  }

  private async drawSpecTables(doc: PDFKit.PDFDocument, design: any) {
    if (design.spec) {
      this.drawChannelLettersSpecTables(doc, design);
    } else {
      await this.drawGenericSpecTables(doc, design);
    }
  }

  /** Channel Letters layout. */
  private drawChannelLettersSpecTables(doc: PDFKit.PDFDocument, design: any) {
    const colWidth = (doc.page.width - 60 - 20) / 3;
    const spec = design.spec;

    const specRows: [string, string][] = [
      ['Channel Letter Type', spec.channelLetterType],
      ['Face Color', spec.faceColor],
      [
        'Face Color Treatment',
        spec.faceColorTreatment === 'Custom' && spec.faceColorTreatmentCustomDetail
          ? `Custom: ${spec.faceColorTreatmentCustomDetail}`
          : spec.faceColorTreatment,
      ],
      ['Trim Cap Color', spec.trimCapColor],
      ['Return Color', spec.returnColor],
      [
        'Return Depth',
        spec.returnDepth === 'Custom' && spec.returnDepthCustomDetail ? `Custom: ${spec.returnDepthCustomDetail}` : spec.returnDepth,
      ],
    ];

    // Column 1: Sign Specifications (numbered).
    const x1 = 30;
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#000').text('SIGN SPECIFICATIONS', x1, MIDDLE_TOP);
    this.drawNumberedRows(doc, specRows, x1, MIDDLE_TOP + 16);

    // Column 2: Logo Elevation / Dimensions, with a dimension diagram.
    const x2 = x1 + colWidth + 10;
    this.drawDimensionsPanel(doc, design, x2, MIDDLE_TOP, colWidth);

    // Column 3: side/section detail -- specific to channel letters'
    // hollow face+return(+backer) construction.
    const x3 = x2 + colWidth + 10;
    const hasBacker = spec.backerPanelOption && spec.backerPanelOption !== 'No Backer';
    this.drawSectionDiagram(doc, x3, MIDDLE_TOP, colWidth, 'SIDE / SECTION DETAIL (TYPICAL CHANNEL LETTER)', [
      ...(hasBacker ? [{ label: 'Backer', color: '#999' }] : []),
      { label: 'Return', color: '#555' },
      { label: 'Face', color: spec.faceColor && /^#/.test(spec.faceColor) ? spec.faceColor : '#3aa0ff' },
    ]);

    // Bottom row: 5 equal columns.
    const bottomRows: [string, string][] = [
      [
        'Installation Method',
        spec.installationMethod === 'Custom' && spec.installationMethodCustomDetail
          ? `Custom: ${spec.installationMethodCustomDetail}`
          : spec.installationMethod,
      ],
      [
        'Backer Panel Options',
        spec.backerPanelOption === 'Custom' && spec.backerPanelCustomDetail
          ? `Custom: ${spec.backerPanelCustomDetail}`
          : spec.backerPanelOption,
      ],
      ['Backer Panel Color', spec.backerPanelColor ?? 'Wall Color'],
      ['Sign Quantity', String(spec.quantity)],
      ['Max Sign Area Allowed', design.maxSignAreaAllowed ? `${design.maxSignAreaAllowed} sq ft` : 'Not provided'],
    ];
    this.drawBottomRow(doc, bottomRows);

    if (spec.materialsThicknessOption === 'Standards') {
      this.drawMaterialThicknessSection(doc, 30, BOTTOM_TOP + 50);
    }
  }

  /**
   * Fixed acrylic-face/aluminum-returns/aluminum-backs thickness table --
   * only drawn when materialsThicknessOption is "Standards" (see
   * common/material-thickness.ts).
   */
  private drawMaterialThicknessSection(doc: PDFKit.PDFDocument, x: number, y: number) {
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#000').text('MATERIAL THICKNESS', x, y);
    y += 16;
    const colWidth = 140;
    for (const [i, spec] of STANDARD_MATERIAL_THICKNESS_SPECS.entries()) {
      const colX = x + i * colWidth;
      doc.font('Helvetica').fontSize(7).fillColor('#666').text(spec.label.toUpperCase(), colX, y);
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#000').text(spec.value, colX, y + 9);
    }
  }

  /**
   * Layout for any product on the generic catalog engine: field labels come
   * from productType.specSchema, values from design.specJson -- same
   * approach as SpecSheet.tsx's GenericSpecSheet on the frontend.
   */
  private async drawGenericSpecTables(doc: PDFKit.PDFDocument, design: any) {
    const colWidth = (doc.page.width - 60 - 20) / 3;
    const rawFields: SpecFieldDef[] = design.productType?.specSchema ?? [];
    const specJson: Record<string, unknown> = design.specJson ?? {};
    // Resolve ontologyCategory fields' options so their raw stored id (e.g.
    // "straight_flat") displays as its human name ("Straight Flat") rather
    // than the id itself -- same resolution DynamicSpecForm/SpecSheet use.
    const fields = await expandSpecSchemaOntologies(this.prisma, rawFields);

    const visualFields = fields.filter((f) => f.affectsPrompt);
    const otherFields = fields.filter((f) => !f.affectsPrompt);
    const valueFor = (f: (typeof fields)[number]) => {
      const raw = specJson[f.key] ?? f.default;
      const option = f.ontologyOptions?.find((o) => o.id === raw);
      if (!option) return String(raw ?? '—');
      if (option.custom_value_required) {
        const custom = specJson[`${f.key}_custom`];
        return custom ? `${option.name}: ${custom}` : option.name;
      }
      return option.name;
    };

    // Column 1: Sign Specifications (numbered, visual fields only).
    const x1 = 30;
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#000').text('SIGN SPECIFICATIONS', x1, MIDDLE_TOP);
    this.drawNumberedRows(doc, visualFields.map((f) => [f.label, valueFor(f)] as [string, string]), x1, MIDDLE_TOP + 16);

    // Column 2: Dimensions, same diagram as Channel Letters.
    const x2 = x1 + colWidth + 10;
    this.drawDimensionsPanel(doc, design, x2, MIDDLE_TOP, colWidth);

    // Column 3: generic material/thickness section detail -- labeled with
    // this product's own name rather than "channel letter", and built from
    // whatever it calls its depth/thickness field (if it has one at all).
    const x3 = x2 + colWidth + 10;
    const productName = design.productType?.name ?? 'Sign';
    const depthField = visualFields.find((f) => /depth|thickness/i.test(f.key));
    this.drawSectionDiagram(doc, x3, MIDDLE_TOP, colWidth, `SIDE / SECTION DETAIL (TYPICAL ${productName.toUpperCase()})`, [
      { label: depthField?.label ?? 'Material', color: '#3aa0ff' },
    ]);

    // Bottom row: non-visual fields + Max Sign Area Allowed, 5 columns.
    const bottomRows: [string, string][] = [
      ...otherFields.map((f) => [f.label, valueFor(f)] as [string, string]),
      ['Max Sign Area Allowed', design.maxSignAreaAllowed ? `${design.maxSignAreaAllowed} sq ft` : 'Not provided'],
    ];
    this.drawBottomRow(doc, bottomRows);
  }

  private drawDimensionsPanel(doc: PDFKit.PDFDocument, design: any, x: number, top: number, colWidth: number) {
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#000').text('LOGO ELEVATION / DIMENSIONS', x, top);
    let y = top + 16;
    doc.font('Helvetica').fontSize(8).text('Overall:', x, y);
    y += 12;
    doc.font('Helvetica-Bold').fontSize(14).text(`${design.areaSqFt?.toFixed(2) ?? '—'} sq ft`, x, y);
    y += 26;

    // Dimension diagram: a labeled box with a width callout below and a
    // height callout to the right, like a simple architectural elevation.
    const boxWidth = Math.min(140, colWidth - 60);
    const boxHeight = 34;
    const boxX = x;
    const boxY = y;
    doc.roundedRect(boxX, boxY, boxWidth, boxHeight, 3).fillAndStroke('#e9e9e9', '#999');
    doc.fillColor('#333').fontSize(11).font('Helvetica-Bold').text(design.logoText ?? '', boxX, boxY + boxHeight / 2 - 6, {
      width: boxWidth,
      align: 'center',
    });

    // Width dimension (below the box).
    const dimY = boxY + boxHeight + 12;
    this.drawDimensionLine(doc, boxX, dimY, boxX + boxWidth, dimY);
    doc.font('Helvetica').fontSize(7).fillColor('#666').text(`${design.widthInches ?? '—'}"`, boxX, dimY + 4, { width: boxWidth, align: 'center' });

    // Height dimension (to the right of the box).
    const dimX = boxX + boxWidth + 16;
    this.drawDimensionLine(doc, dimX, boxY, dimX, boxY + boxHeight);
    doc
      .save()
      .rotate(-90, { origin: [dimX + 20, boxY + boxHeight / 2] })
      .fontSize(7)
      .fillColor('#666')
      .text(`${design.heightInches ?? '—'}"`, dimX - 20, boxY + boxHeight / 2 - 4, { width: 40, align: 'center' })
      .restore();

    doc.fillColor('#000');
  }

  /** A straight dimension line with small perpendicular tick marks at both ends. */
  private drawDimensionLine(doc: PDFKit.PDFDocument, x1: number, y1: number, x2: number, y2: number) {
    doc.save().lineWidth(0.75).strokeColor('#999');
    doc.moveTo(x1, y1).lineTo(x2, y2).stroke();
    const tick = 4;
    if (y1 === y2) {
      doc.moveTo(x1, y1 - tick).lineTo(x1, y1 + tick).stroke();
      doc.moveTo(x2, y2 - tick).lineTo(x2, y2 + tick).stroke();
    } else {
      doc.moveTo(x1 - tick, y1).lineTo(x1 + tick, y1).stroke();
      doc.moveTo(x2 - tick, y2).lineTo(x2 + tick, y2).stroke();
    }
    doc.restore();
  }

  /**
   * Schematic side/section-view diagram: a hatched wall on the left, with
   * one or more labeled material "layers" extending out from it (e.g.
   * Backer -> Return -> Face for a channel letter, or just a single
   * Material layer for a generic product). Deliberately illustrative, not
   * an accurate CAD drawing -- same spirit as the reference layout's own
   * simple line-art callout.
   */
  private drawSectionDiagram(doc: PDFKit.PDFDocument, x: number, top: number, colWidth: number, title: string, layers: { label: string; color: string }[]) {
    doc.font('Helvetica-Bold').fontSize(8).fillColor('#000').text(title, x, top, { width: colWidth });

    const diagTop = top + 30;
    const diagHeight = 60;
    const wallWidth = 10;
    const wallX = x + 10;

    // Wall: solid fill + diagonal hatch lines, clipped to the wall rect.
    doc.save();
    doc.rect(wallX, diagTop, wallWidth, diagHeight).fill('#ddd');
    doc.rect(wallX, diagTop, wallWidth, diagHeight).clip();
    doc.lineWidth(0.5).strokeColor('#999');
    for (let hx = wallX - diagHeight; hx < wallX + wallWidth + diagHeight; hx += 6) {
      doc.moveTo(hx, diagTop).lineTo(hx + diagHeight, diagTop + diagHeight).stroke();
    }
    doc.restore();

    // Layers extending right from the wall, stacked horizontally.
    let curX = wallX + wallWidth;
    const layerWidth = Math.min(22, Math.max(10, (colWidth - 40) / Math.max(layers.length, 1)));
    for (const layer of layers) {
      doc.rect(curX, diagTop + 10, layerWidth, diagHeight - 20).fillAndStroke(layer.color, '#333');
      curX += layerWidth;
    }

    // Legend: a small color swatch + label per item, laid out left-to-right
    // with fixed padding -- labeling narrow rects directly underneath them
    // (as this used to) overlaps once there are 2+ thin layers, since a
    // rect can be much narrower than its own label text.
    const legendItems = [{ label: 'Wall', color: '#ddd' }, ...layers];
    doc.font('Helvetica').fontSize(6.5);
    let legendX = x;
    const legendY = diagTop + diagHeight + 10;
    for (const item of legendItems) {
      doc.rect(legendX, legendY, 6, 6).fillAndStroke(item.color, '#999');
      doc.fillColor('#666').text(item.label, legendX + 9, legendY - 1);
      legendX += 9 + doc.widthOfString(item.label) + 10;
    }

    doc.fillColor('#000');
  }

  /** Numbered spec rows (circle badge + label + value) for the "SIGN SPECIFICATIONS" column. */
  private drawNumberedRows(doc: PDFKit.PDFDocument, rows: [string, string][], x: number, startY: number) {
    let y = startY;
    rows.forEach(([label, value], i) => {
      const badgeCenterY = y + 6;
      doc.circle(x + 6, badgeCenterY, 6).fill('#111');
      doc.font('Helvetica-Bold').fontSize(7).fillColor('#fff').text(String(i + 1), x, badgeCenterY - 3, { width: 12, align: 'center' });

      doc.font('Helvetica').fontSize(7).fillColor('#666').text(label.toUpperCase(), x + 18, y);
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#000').text(value, x + 18, y + 9);
      y += 24;
    });
    doc.fillColor('#000');
  }

  /** Bottom strip: up to 5 equal-width columns, one row of label+value each. */
  private drawBottomRow(doc: PDFKit.PDFDocument, items: [string, string][]) {
    const contentWidth = doc.page.width - 60;
    const colWidth = contentWidth / Math.max(items.length, 1);
    items.forEach(([label, value], i) => {
      const x = 30 + i * colWidth;
      doc.font('Helvetica').fontSize(7).fillColor('#666').text(label.toUpperCase(), x, BOTTOM_TOP, { width: colWidth - 10 });
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#000').text(value, x, BOTTOM_TOP + 9, { width: colWidth - 10 });
    });
    doc.fillColor('#000');
  }

  private drawFooter(doc: PDFKit.PDFDocument) {
    const y = doc.page.height - 40;
    doc.rect(0, y, doc.page.width, 40).fill('#111');

    // doc.text() checks the page's bottom margin to decide whether to
    // auto-insert a new page. The footer sits inside that margin band
    // (by design, flush with the page edge), so temporarily zero out
    // the bottom margin to avoid spilling a blank trailing page.
    const originalBottomMargin = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.fillColor('#fff').fontSize(8).text(
      'NOTE: Colors shown are for presentation purposes only. Final color and illumination may vary.',
      30,
      y + 14,
    );
    doc.page.margins.bottom = originalBottomMargin;
  }
}
