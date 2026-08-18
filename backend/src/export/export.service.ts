import { Injectable, BadRequestException } from '@nestjs/common';
import { mkdir } from 'fs/promises';
import { join } from 'path';
import PDFDocument from 'pdfkit';
import { createWriteStream } from 'fs';
import { PrismaService } from '../prisma/prisma.service';

const STORAGE_DIR = process.env.RENDER_STORAGE_DIR ?? './storage/renders';
const EXPORT_DIR = join(process.cwd(), 'storage', 'exports');

@Injectable()
export class ExportService {
  constructor(private prisma: PrismaService) {}

  async exportPdf(designId: string): Promise<string> {
    const design = await this.prisma.design.findUniqueOrThrow({
      where: { id: designId },
      include: { spec: true, wallPreset: true, renders: { orderBy: { version: 'desc' }, take: 1 } },
    });

    if (!design.spec) throw new BadRequestException('Design has no spec.');
    const latestRender = design.renders[0];
    if (!latestRender) throw new BadRequestException('Design has no render yet.');

    await mkdir(EXPORT_DIR, { recursive: true });
    const filePath = join(EXPORT_DIR, `${designId}.pdf`);

    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 30 });
    const stream = createWriteStream(filePath);
    doc.pipe(stream);

    this.drawHeader(doc, design.name);
    this.drawRenderImages(doc, design, latestRender);
    this.drawSpecTables(doc, design, latestRender);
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

  private drawRenderImages(doc: PDFKit.PDFDocument, design: any, render: any) {
    const top = 70;
    const imgWidth = (doc.page.width - 60 - 10) / 2;
    const imgHeight = 220;

    const dayPath = join(process.cwd(), 'storage', 'renders', design.id, render.dayImageUrl.split('/').pop());
    const nightPath = join(process.cwd(), 'storage', 'renders', design.id, render.nightImageUrl.split('/').pop());

    doc.fontSize(10).text('DAY VIEW', 30, top);
    doc.fontSize(10).text('NIGHT VIEW', 30 + imgWidth + 10, top);

    try {
      doc.image(dayPath, 30, top + 15, { width: imgWidth, height: imgHeight, fit: [imgWidth, imgHeight] });
    } catch {
      doc.rect(30, top + 15, imgWidth, imgHeight).stroke();
    }
    try {
      doc.image(nightPath, 30 + imgWidth + 10, top + 15, { width: imgWidth, height: imgHeight, fit: [imgWidth, imgHeight] });
    } catch {
      doc.rect(30 + imgWidth + 10, top + 15, imgWidth, imgHeight).stroke();
    }
  }

  private drawSpecTables(doc: PDFKit.PDFDocument, design: any, render: any) {
    const top = 310;
    const colWidth = (doc.page.width - 60) / 3;
    const spec = design.spec;

    // Column 1: Sign Specifications
    doc.fontSize(9).fillColor('#000');
    let y = top;
    doc.font('Helvetica-Bold').text('SIGN SPECIFICATIONS', 30, y);
    y += 16;
    const specRows: [string, string][] = [
      ['Channel Letter Type', spec.channelLetterType],
      ['Face Color', spec.faceColor],
      ['Face Color Treatment', spec.faceColorTreatment],
      ['Trim Cap Color', spec.trimCapColor],
      ['Return Color', spec.returnColor],
      ['Return Depth', spec.returnDepth],
    ];
    for (const [label, value] of specRows) {
      doc.font('Helvetica').fontSize(7).fillColor('#666').text(label.toUpperCase(), 30, y);
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#000').text(value, 30, y + 9);
      y += 26;
    }

    // Column 2: Logo Elevation / Dimensions
    let x2 = 30 + colWidth + 10;
    y = top;
    doc.font('Helvetica-Bold').text('LOGO ELEVATION / DIMENSIONS', x2, y);
    y += 16;
    doc.font('Helvetica').fontSize(8).text('Overall:', x2, y);
    y += 12;
    doc.font('Helvetica-Bold').fontSize(14).text(`${design.areaSqFt?.toFixed(2) ?? '—'} sq ft`, x2, y);
    y += 20;
    doc.font('Helvetica').fontSize(9).text(design.logoText ?? '', x2, y);
    y += 14;
    doc.fontSize(8).text(`${design.widthInches ?? '—'}" x ${design.heightInches ?? '—'}"`, x2, y);

    // Column 3: Installation / Backer / Qty
    let x3 = 30 + (colWidth + 10) * 2;
    y = top;
    doc.font('Helvetica-Bold').fontSize(9).text('INSTALLATION & OPTIONS', x3, y);
    y += 16;
    const otherRows: [string, string][] = [
      ['Installation Method', spec.installationMethod],
      ['Backer Panel', spec.backerPanelOption],
      ['Backer Panel Color', spec.backerPanelColor ?? 'Wall Color'],
      ['Sign Quantity', String(spec.quantity)],
    ];
    for (const [label, value] of otherRows) {
      doc.font('Helvetica').fontSize(7).fillColor('#666').text(label.toUpperCase(), x3, y);
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#000').text(value, x3, y + 9);
      y += 26;
    }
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
