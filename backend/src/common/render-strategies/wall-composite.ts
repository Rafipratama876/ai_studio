import { ImageGenProvider } from '../image-gen-provider.interface';
import { buildPromptContext } from '../prompt-contexts/registry';
import { fillTemplate } from './template-engine';
import { RenderStrategy } from './types';

/**
 * The generic version of what render.graph.ts hand-builds for Channel
 * Letters: composite a sign onto a real base photo (wall, or whatever the
 * product's "base" reference image slot represents), with an optional
 * second reference image (the client's logo) the model replicates instead
 * of inventing typography from scratch. Day and night fire together via
 * Promise.all -- same reasoning as render.graph.ts (independent calls,
 * roughly halves wall-clock time).
 *
 * Any product whose render is fundamentally "add a sign to a real photo"
 * can register this strategy (ProductType.renderStrategy = "wall-composite")
 * and only needs a specSchema + promptTemplate + a prompt-context builder --
 * no new render code. A product that needs a genuinely different pipeline
 * (e.g. a "document-generation" strategy for Sign Schedule Chart / Permit
 * Drawings, which likely aren't image-gen at all) gets its own strategy
 * function registered alongside this one -- see registry.ts.
 */
export function createWallCompositeStrategy(imageProvider: ImageGenProvider): RenderStrategy {
  return async ({ productSlug, promptTemplate, design, specJson, referenceImages }) => {
    const base = referenceImages['base'];
    if (!base) {
      throw new Error(`wall-composite strategy requires a "base" reference image (product "${productSlug}").`);
    }
    const extraReferenceImages = Object.entries(referenceImages)
      .filter(([slotKey]) => slotKey !== 'base')
      .map(([, buffer]) => buffer);

    const hasLogoImage = !!referenceImages['logo'];
    const hasCuratedReference = !!referenceImages['curated'];
    const context = buildPromptContext(productSlug, specJson, design, hasLogoImage, hasCuratedReference);

    const dayPrompt = fillTemplate(promptTemplate.day, context);
    const nightPrompt = fillTemplate(promptTemplate.night, context);

    const [dayImage, nightImage] = await Promise.all([
      imageProvider.editImage(base, dayPrompt, { referenceImages: extraReferenceImages }),
      imageProvider.editImage(base, nightPrompt, { referenceImages: extraReferenceImages }),
    ]);

    return { dayImage, nightImage, dayPrompt, nightPrompt };
  };
}
