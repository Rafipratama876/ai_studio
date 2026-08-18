import { describeDimensions, describePlacement, PositionedDesignLike } from '../prompt-placement';
import { buildDimensionalLettersContext } from './dimensional-letters';

/**
 * Per-product placeholder builders, keyed by ProductType.slug. Each one
 * returns only the fields specific to that product (e.g. Dimensional
 * Letters' material/faceFinish/illuminationNote) -- the fields common to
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
): Record<string, string> {
  const text = design.logoText?.trim() || 'SIGN';
  const textInstruction = hasLogoImage
    ? 'A second reference image is also provided: the client\'s logo/text design. Replicate its exact wording, letterforms, and layout — do not invent different text or a different typeface.'
    : `The sign spells out the exact text "${text}".`;

  const builder = PRODUCT_CONTEXT_BUILDERS[productSlug];
  if (!builder) {
    throw new Error(`No prompt-context builder registered for product type "${productSlug}".`);
  }

  return {
    textInstruction,
    dims: describeDimensions(design),
    placementNote: describePlacement(design),
    ...builder(specJson),
  };
}
