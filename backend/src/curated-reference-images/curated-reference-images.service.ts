import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { saveUploadedFile } from '../common/storage';
import { SpecFieldDef } from '../common/product-types/spec-schema';
import { getOntologyOptions } from '../common/ontology';

const ALLOWED_MIME = ['image/png', 'image/jpeg', 'image/webp'];

@Injectable()
export class CuratedReferenceImagesService {
  constructor(private prisma: PrismaService) {}

  async create(productSlug: string, tagsRaw: string, label: string | undefined, file: Express.Multer.File) {
    if (!ALLOWED_MIME.includes(file.mimetype)) {
      throw new BadRequestException(`Unsupported file type: ${file.mimetype}. Use PNG, JPG, or WebP.`);
    }

    const productType = await this.prisma.productType.findUnique({ where: { slug: productSlug } });
    if (!productType) throw new NotFoundException(`Unknown product type "${productSlug}".`);

    let tags: Record<string, unknown>;
    try {
      tags = JSON.parse(tagsRaw);
    } catch {
      throw new BadRequestException('"tags" must be a JSON object string, e.g. \'{"material":"Acrylic","illumination":"None"}\'.');
    }
    if (typeof tags !== 'object' || tags === null || Array.isArray(tags)) {
      throw new BadRequestException('"tags" must be a JSON object.');
    }

    // Validate against the product's own specSchema up front -- catches a
    // mistagged image (wrong field name, value not in that field's options)
    // at curation time instead of it silently never matching later.
    const specSchema = (productType.specSchema as unknown as SpecFieldDef[] | null) ?? [];
    const visualFields = specSchema.filter((f) => f.affectsPrompt);
    const missing = visualFields.filter((f) => !(f.key in tags)).map((f) => f.key);
    if (missing.length > 0) {
      throw new BadRequestException(
        `Missing tag(s) for visual field(s): ${missing.join(', ')}. A curated image must tag every visual field or it can never match (see findMatchingCuratedImage).`,
      );
    }
    for (const field of visualFields) {
      if (field.ontologyCategory) {
        const options = await getOntologyOptions(this.prisma, field.ontologyCategory);
        if (!options.some((o) => o.id === tags[field.key])) {
          throw new BadRequestException(
            `Tag "${field.key}" has invalid value "${tags[field.key]}" -- expected one of: ${options.map((o) => o.id).join(', ')}.`,
          );
        }
      } else if (field.type === 'select' && field.options && !field.options.includes(String(tags[field.key]))) {
        throw new BadRequestException(
          `Tag "${field.key}" has invalid value "${tags[field.key]}" -- expected one of: ${field.options.join(', ')}.`,
        );
      }
    }

    const ext = file.mimetype === 'image/png' ? 'png' : file.mimetype === 'image/webp' ? 'webp' : 'jpg';
    const filename = `${randomUUID()}.${ext}`;
    const imageUrl = await saveUploadedFile(`curated/${productSlug}`, filename, file.buffer);

    return this.prisma.curatedReferenceImage.create({
      data: {
        productTypeId: productType.id,
        imageUrl,
        tags: tags as Prisma.InputJsonValue,
        label: label ?? null,
      },
    });
  }

  async findAll(productSlug: string) {
    const productType = await this.prisma.productType.findUnique({ where: { slug: productSlug } });
    if (!productType) throw new NotFoundException(`Unknown product type "${productSlug}".`);
    return this.prisma.curatedReferenceImage.findMany({
      where: { productTypeId: productType.id },
      orderBy: { createdAt: 'desc' },
    });
  }

  async remove(id: string) {
    await this.prisma.curatedReferenceImage.delete({ where: { id } });
    return { deleted: true };
  }
}
