import { describeDimensions, describePlacement, PositionedDesignLike } from '../prompt-placement';
import { buildDimensionalLettersContext } from './dimensional-letters';

/**
 * Per-product placeholder builders, keyed by ProductType.slug. Each one
 * returns only the fields specific to that product (e.g. Dimensional
 * Letters' material/faceColorTreatment/illuminationNote) -- the fields common to
 * every wall-composite product (text instruction, dims, placement) are
 * added by buildPromptContext below so individual product builders don't
 * have to repeat that logic.
 */
const PRODUCT_CONTEXT_BUILDERS: Record<string, (specJson: Record<string, unknown>) => Record<string, string>> = {
  'dimensional-letters': (specJson) => buildDimensionalLettersContext(specJson as any),
};

export function buildPromptContext(
  productSlug: string,
  specJson: Record<string, unknown>,
  design: PositionedDesignLike & { logoText?: string | null },
  hasLogoImage: boolean,
  hasCuratedReference: boolean = false,
): Record<string, string> {
  const text = design.logoText?.trim() || 'SIGN';
  // Unchanged when hasCuratedReference is false -- this exact string is
  // already validated against a real render (see the Dimensional Letters
  // end-to-end test). Deliberately avoids "second"/"third image" ordinal
  // language so it stays correct regardless of which/how many extra
  // reference images end up attached.
  const textInstruction = hasLogoImage
    ? 'One of the additional reference images is the client\'s logo/text design — replicate its exact wording, letterforms, and layout; do not invent different text or a different typeface.'
    : `The sign spells out the exact text "${text}".`;

  const curatedReferenceNote = hasCuratedReference
    ? ' One of the additional reference images shows a curated example of the target material, color, and finish for this product — match that exact color and surface appearance for the sign. Ignore everything else about that reference image: its background, composition, camera angle, and any text or sign it shows.'
    : '';

  const builder = PRODUCT_CONTEXT_BUILDERS[productSlug];
  if (!builder) {
    throw new Error(`No prompt-context builder registered for product type "${productSlug}".`);
  }

  return {
    textInstruction: textInstruction + curatedReferenceNote,
    dims: describeDimensions(design),
    placementNote: describePlacement(design),
    ...builder(specJson),
  };
}
