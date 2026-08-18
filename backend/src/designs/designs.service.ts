import { Injectable, BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SpecFieldDef, validateSpecJson } from '../common/product-types/spec-schema';
import { PUBLIC_PRODUCT_TYPE_SELECT } from '../common/product-types/public-select';
import {
  CreateDesignDto,
  UpdateLogoDto,
  UpdateProductSpecDto,
  UpdateReferenceImagesDto,
  UpdateSignSpecDto,
  UpdateWallPositionDto,
} from './dto';

@Injectable()
export class DesignsService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateDesignDto) {
    if (dto.productTypeSlug) {
      // Generic catalog engine: no SignSpec row -- spec lives in
      // Design.specJson once the wizard's spec step runs (see
      // updateProductSpec). Defaults from the schema aren't pre-filled here
      // so an empty specJson cleanly means "not filled in yet".
      const productType = await this.prisma.productType.findUnique({ where: { slug: dto.productTypeSlug } });
      if (!productType) throw new BadRequestException(`Unknown product type "${dto.productTypeSlug}".`);
      return this.prisma.design.create({
        data: { name: dto.name, productTypeId: productType.id },
        include: { spec: true, productType: { select: PUBLIC_PRODUCT_TYPE_SELECT } },
      });
    }

    // Original Channel Letters flow, unchanged.
    return this.prisma.design.create({
      data: {
        name: dto.name,
        spec: { create: {} }, // default spec, matches the "Per Logo / Black / Flush Mounted" defaults from the reference app
      },
      include: { spec: true },
    });
  }

  findAll() {
    return this.prisma.design.findMany({
      orderBy: { updatedAt: 'desc' },
      include: {
        spec: true,
        wallPreset: true,
        productType: { select: PUBLIC_PRODUCT_TYPE_SELECT },
        renders: { orderBy: { version: 'desc' }, take: 1 },
      },
    });
  }

  findOne(id: string) {
    return this.prisma.design.findUniqueOrThrow({
      where: { id },
      include: {
        spec: true,
        wallPreset: true,
        productType: { select: PUBLIC_PRODUCT_TYPE_SELECT },
        renders: { orderBy: { version: 'desc' } },
        chatMessages: { orderBy: { createdAt: 'asc' }, select: { id: true, role: true, content: true, createdAt: true } },
      },
    });
  }

  updateLogo(id: string, dto: UpdateLogoDto) {
    return this.prisma.design.update({
      where: { id },
      data: { logoUrl: dto.logoUrl, logoText: dto.logoText },
    });
  }

  updateWallPosition(id: string, dto: UpdateWallPositionDto) {
    if (!dto.wallPresetId && !dto.customWallImageUrl) {
      throw new BadRequestException('Provide either wallPresetId or customWallImageUrl.');
    }

    // Mirrors the reference app's "Measure & Position Logo" step: area is
    // derived from the real-world width/height the user set with the ruler.
    const areaSqIn = dto.widthInches * dto.heightInches;
    const areaSqFt = areaSqIn / 144;

    return this.prisma.design.update({
      where: { id },
      data: {
        // Switching wall type clears the other one, so a design never has
        // both a preset and a custom wall image set at once.
        wallPresetId: dto.wallPresetId ?? null,
        customWallImageUrl: dto.customWallImageUrl ?? null,
        positionX: dto.positionX,
        positionY: dto.positionY,
        scale: dto.scale,
        rotation: dto.rotation ?? 0,
        widthInches: dto.widthInches,
        heightInches: dto.heightInches,
        areaSqIn,
        areaSqFt,
      },
    });
  }

  updateSpec(id: string, dto: UpdateSignSpecDto) {
    return this.prisma.signSpec.update({
      where: { designId: id },
      data: dto,
    });
  }

  /**
   * Generic-engine equivalent of updateWallPosition: stores reference-image
   * URLs keyed by the product's referenceImageSlots (instead of the
   * Channel-Letters-specific wallPresetId/customWallImageUrl columns), plus
   * the same shared position/scale/dimensions fields.
   */
  async updateReferenceImages(id: string, dto: UpdateReferenceImagesDto) {
    const design = await this.prisma.design.findUniqueOrThrow({ where: { id }, include: { productType: true } });
    if (!design.productType) {
      throw new BadRequestException('This design has no product type -- use PATCH /designs/:id/wall-position instead.');
    }

    const slots = (design.productType.referenceImageSlots as unknown as { key: string; label: string; required: boolean }[] | null) ?? [];
    for (const slot of slots) {
      if (slot.required && !dto.referenceImages[slot.key]) {
        throw new BadRequestException(`Missing required reference image: ${slot.label}.`);
      }
    }

    const areaSqIn = dto.widthInches * dto.heightInches;
    const areaSqFt = areaSqIn / 144;

    return this.prisma.design.update({
      where: { id },
      data: {
        referenceImages: dto.referenceImages,
        positionX: dto.positionX,
        positionY: dto.positionY,
        scale: dto.scale,
        rotation: dto.rotation ?? 0,
        widthInches: dto.widthInches,
        heightInches: dto.heightInches,
        areaSqIn,
        areaSqFt,
      },
    });
  }

  /**
   * Generic-engine equivalent of updateSpec: validates specJson against the
   * design's ProductType.specSchema (rejecting unknown/invalid values,
   * filling in declared defaults) before persisting -- see
   * validateSpecJson's own doc comment for why that matters.
   */
  async updateProductSpec(id: string, dto: UpdateProductSpecDto) {
    const design = await this.prisma.design.findUniqueOrThrow({ where: { id }, include: { productType: true } });
    if (!design.productType?.specSchema) {
      throw new BadRequestException('This design has no product type with a spec schema -- use PATCH /designs/:id/spec instead.');
    }

    const specSchema = design.productType.specSchema as unknown as SpecFieldDef[];
    let validated: Record<string, unknown>;
    try {
      validated = validateSpecJson(specSchema, dto.specJson);
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : 'Invalid spec.');
    }

    return this.prisma.design.update({
      where: { id },
      data: { specJson: validated as Prisma.InputJsonValue },
    });
  }

  approve(id: string) {
    return this.prisma.design.update({
      where: { id },
      data: { status: 'APPROVED' },
    });
  }
}
