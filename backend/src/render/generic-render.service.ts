import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OpenAiImageProvider } from '../common/openai-image-provider';
import { readReferenceImage, saveRenderImage } from '../common/storage';
import { buildRenderStrategyRegistry } from '../common/render-strategies/registry';
import { PromptTemplate, ReferenceImageSlotDef, SpecFieldDef } from '../common/product-types/spec-schema';
import { findMatchingCuratedImage } from '../common/curated-reference-images';
import { resolveOntologyFieldsForPrompt, validateSpecJson } from '../common/ontology';

/**
 * Render orchestration for any ProductType whose renderStrategy is
 * registered in common/render-strategies/registry.ts (currently just
 * Dimensional Letters, via "wall-composite"). Channel Letters is NOT routed
 * through here -- it keeps its own dedicated RenderService/render.graph.ts,
 * which delegates to this service only for designs whose productType opts
 * into the generic engine. See RenderService.generate's delegation check.
 */
@Injectable()
export class GenericRenderService {
  private strategies = buildRenderStrategyRegistry(new OpenAiImageProvider());

  constructor(private prisma: PrismaService) {}

  async generate(designId: string) {
    const design = await this.prisma.design.findUniqueOrThrow({
      where: { id: designId },
      include: { productType: true, renders: true },
    });

    const productType = design.productType;
    if (!productType?.renderStrategy) {
      throw new BadRequestException('Design has no product type with a render strategy configured.');
    }
    const strategy = this.strategies[productType.renderStrategy];
    if (!strategy) {
      throw new BadRequestException(`Unknown render strategy "${productType.renderStrategy}" for product "${productType.slug}".`);
    }
    if (!design.widthInches || !design.heightInches) {
      throw new BadRequestException('Design has no dimensions yet — complete the measure & position step first.');
    }

    const specSchema = (productType.specSchema as unknown as SpecFieldDef[] | null) ?? [];
    let specJson: Record<string, unknown>;
    try {
      specJson = await validateSpecJson(this.prisma, specSchema, (design.specJson as Record<string, unknown> | null) ?? {});
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : 'Invalid spec.');
    }

    const slots = (productType.referenceImageSlots as unknown as ReferenceImageSlotDef[] | null) ?? [];
    const referenceImageUrls = (design.referenceImages as Record<string, string> | null) ?? {};

    await this.prisma.design.update({ where: { id: designId }, data: { status: 'RENDERING' } });

    let result;
    try {
      const referenceImages: Record<string, Buffer> = {};
      await Promise.all([
        ...slots.map(async (slot) => {
          const url = referenceImageUrls[slot.key];
          if (!url) {
            if (slot.required) throw new BadRequestException(`Missing required reference image: ${slot.label}.`);
            return;
          }
          referenceImages[slot.key] = await readReferenceImage(url);
        }),
        // Opt-in, exact-match only (see findMatchingCuratedImage) -- most
        // renders find nothing here and behave exactly as before.
        (async () => {
          const match = await findMatchingCuratedImage(this.prisma, productType.id, specJson, specSchema);
          if (match) referenceImages['curated'] = await readReferenceImage(match.imageUrl);
        })(),
      ]);

      // Ontology fields are stored as raw option ids (e.g. "straight_flat")
      // -- resolve them to their actual descriptions ONLY for the prompt.
      // The unresolved `specJson` above is what curated-image matching
      // compares against and what's already persisted to the design.
      const specJsonForPrompt = await resolveOntologyFieldsForPrompt(this.prisma, specSchema, specJson);

      result = await strategy({
        productSlug: productType.slug,
        promptTemplate: productType.promptTemplate as unknown as PromptTemplate,
        design: {
          logoText: design.logoText,
          widthInches: design.widthInches,
          heightInches: design.heightInches,
          positionX: design.positionX,
          positionY: design.positionY,
          scale: design.scale,
        },
        specJson: specJsonForPrompt,
        referenceImages,
      });
    } catch (err) {
      // Same revert-on-any-failure reasoning as RenderService.generate.
      await this.prisma.design.update({ where: { id: designId }, data: { status: 'DRAFT' } });
      throw err;
    }

    const version = design.renders.length + 1;
    const dayImageUrl = await saveRenderImage(designId, `v${version}-day.png`, result.dayImage.buffer);
    const nightImageUrl = await saveRenderImage(designId, `v${version}-night.png`, result.nightImage.buffer);

    const render = await this.prisma.render.create({
      data: { designId, version, dayImageUrl, nightImageUrl, promptUsed: result.dayPrompt },
    });

    await this.prisma.design.update({ where: { id: designId }, data: { status: 'READY' } });

    return render;
  }
}
