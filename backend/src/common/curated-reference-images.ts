import { PrismaClient } from '@prisma/client';
import { SpecFieldDef } from './product-types/spec-schema';

export interface MatchedCuratedImage {
  imageUrl: string;
  label: string | null;
}

/**
 * Finds a curated reference image for this exact spec combination -- exact
 * match required on EVERY specSchema field flagged affectsPrompt: true (not
 * a subset, not a "best partial match"). Chosen deliberately over fuzzy/
 * partial matching: a curated image tagged for the wrong material or color
 * shown to the image-edit model risks "reference bleeding" (the model
 * echoing details from a not-quite-right example), which is worse than
 * falling back to the text-only prompt. See the prompting-cost discussion
 * this was designed from.
 *
 * Returns null (fall back to no curated reference, current behavior)
 * whenever there's no exact match, including when the product has zero
 * visual fields or no curated images at all.
 */
export async function findMatchingCuratedImage(
  prisma: PrismaClient,
  productTypeId: string,
  specJson: Record<string, unknown>,
  specSchema: SpecFieldDef[],
): Promise<MatchedCuratedImage | null> {
  const visualKeys = specSchema.filter((f) => f.affectsPrompt).map((f) => f.key);
  if (visualKeys.length === 0) return null;

  const candidates = await prisma.curatedReferenceImage.findMany({ where: { productTypeId } });

  for (const candidate of candidates) {
    const tags = candidate.tags as Record<string, unknown>;
    const tagsCoverAllVisualFields = visualKeys.every((key) => key in tags);
    if (!tagsCoverAllVisualFields) continue;

    const allMatch = visualKeys.every((key) => String(tags[key]) === String(specJson[key]));
    if (allMatch) return { imageUrl: candidate.imageUrl, label: candidate.label };
  }

  return null;
}
