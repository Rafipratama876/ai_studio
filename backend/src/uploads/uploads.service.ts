import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { saveUploadedFile } from '../common/storage';
import { PrismaService } from '../prisma/prisma.service';
import { ReferenceImageSlotDef } from '../common/product-types/spec-schema';

const ALLOWED_MIME = ['image/png', 'image/jpeg', 'image/webp'];

@Injectable()
export class UploadsService {
  constructor(private prisma: PrismaService) {}

  async saveImage(subfolder: 'logos' | 'walls', file: Express.Multer.File): Promise<string> {
    if (!ALLOWED_MIME.includes(file.mimetype)) {
      throw new BadRequestException(`Unsupported file type: ${file.mimetype}. Use PNG, JPG, or WebP.`);
    }
    const ext = file.mimetype === 'image/png' ? 'png' : file.mimetype === 'image/webp' ? 'webp' : 'jpg';
    const filename = `${randomUUID()}.${ext}`;
    return saveUploadedFile(subfolder, filename, file.buffer);
  }

  /**
   * Runs local background removal (ONNX model via @imgly/background-removal-node —
   * no external API call, no API key needed) and saves the result as a
   * transparent PNG.
   */
  async removeBackground(file: Express.Multer.File): Promise<string> {
    if (!ALLOWED_MIME.includes(file.mimetype)) {
      throw new BadRequestException(`Unsupported file type: ${file.mimetype}. Use PNG, JPG, or WebP.`);
    }

    // Imported lazily: this package loads a ~40MB ONNX model on first use,
    // no need to pay that cost unless this endpoint is actually hit.
    const { removeBackground } = await import('@imgly/background-removal-node');
    const blob = await removeBackground(new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }));
    const buffer = Buffer.from(await blob.arrayBuffer());

    const filename = `${randomUUID()}-nobg.png`;
    return saveUploadedFile('logos', filename, buffer);
  }

  /**
   * Generic reference-image upload for the catalog engine (any product
   * other than Channel Letters, which keeps using saveImage('logos'|'walls')
   * above). `slotKey` is validated against the product's own
   * referenceImageSlots rather than accepted as an arbitrary string --
   * rejects both typos and path-traversal-shaped input in one check.
   */
  async saveReferenceImage(productSlug: string, slotKey: string, file: Express.Multer.File): Promise<string> {
    if (!ALLOWED_MIME.includes(file.mimetype)) {
      throw new BadRequestException(`Unsupported file type: ${file.mimetype}. Use PNG, JPG, or WebP.`);
    }

    const productType = await this.prisma.productType.findUnique({ where: { slug: productSlug } });
    if (!productType) throw new NotFoundException(`Unknown product type "${productSlug}".`);

    const slots = (productType.referenceImageSlots as unknown as ReferenceImageSlotDef[] | null) ?? [];
    if (!slots.some((slot) => slot.key === slotKey)) {
      throw new BadRequestException(`"${slotKey}" is not a valid reference image slot for "${productSlug}".`);
    }

    const ext = file.mimetype === 'image/png' ? 'png' : file.mimetype === 'image/webp' ? 'webp' : 'jpg';
    const filename = `${randomUUID()}.${ext}`;
    return saveUploadedFile(`reference/${productSlug}/${slotKey}`, filename, file.buffer);
  }
}
