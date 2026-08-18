import { describeDimensions, describePlacement, PositionedDesignLike } from './prompt-placement';

type SpecLike = {
  channelLetterType: string;
  faceColor: string;
  faceColorTreatment: string;
  trimCapColor: string;
  returnColor: string;
  returnDepth: string;
};

type DesignLike = PositionedDesignLike & {
  logoText?: string | null;
};

type WallLike = {
  name: string;
  description?: string | null;
};

/**
 * Builds the day/night prompts sent to the image-EDIT call. Always grounded
 * in a real reference photo (the actual wall — upload or preset — passed as
 * the base image), so the wall itself is never reinterpreted by the model,
 * only the sign gets added to it.
 *
 * When `hasLogoImage` is true, the caller also attaches the client's
 * uploaded logo/text file as a second input image (see
 * OpenAiImageProvider.editImage's `referenceImages`); the prompt then points
 * the model at that image instead of describing the text, so the exact
 * wording/typography gets replicated rather than reinvented.
 *
 * This is Channel Letters' own dedicated prompt builder -- it stays as
 * hand-written code (not a DB-driven ProductType.promptTemplate) since it
 * predates the generic catalog engine and is already working/tested. Every
 * OTHER product type (starting with Dimensional Letters) is driven by
 * ProductType.promptTemplate + common/prompt-contexts instead -- see
 * common/render-strategies/wall-composite.ts.
 */
export function buildEditPrompts(
  design: DesignLike,
  spec: SpecLike,
  opts: { hasLogoImage: boolean; wall?: WallLike } = { hasLogoImage: false },
) {
  const text = design.logoText?.trim() || 'SIGN';
  const dims = describeDimensions(design);

  const textInstruction = opts.hasLogoImage
    ? 'A second reference image is also provided: the client\'s logo/text design. Replicate its exact wording, letterforms, and layout as the dimensional channel letters — do not invent different text or a different typeface.'
    : `The sign spells out the exact text "${text}" as individual dimensional channel letters.`;

  const wallNote = opts.wall?.description ? ` (${opts.wall.name.toLowerCase()}: ${opts.wall.description})` : '';

  const shared = [
    `Using the first image as the exact wall photo${wallNote}, add a photorealistic dimensional channel-letter sign onto it, mounted flush.`,
    'Keep the wall, its texture, framing, and perspective completely unchanged — only add the sign on top.',
    textInstruction,
    dims,
    `Sign type: ${spec.channelLetterType}. Letter face color: ${spec.faceColor}, face finish: ${spec.faceColorTreatment}.`,
    `Trim cap color: ${spec.trimCapColor}. Return (side) color: ${spec.returnColor}, return depth: ${spec.returnDepth}.`,
  ]
    .filter(Boolean)
    .join(' ') + describePlacement(design);

  const dayPrompt = `${shared} Match the existing daylight in the photo, sign letters unlit or subtly lit, true-to-material colors visible.`;

  const nightPrompt = `${shared} Darken the surroundings to nighttime and make the sign fully illuminated and glowing brightly (${spec.channelLetterType.toLowerCase()} lighting effect), with strong glow and light spill visible on the wall, dramatic contrast.`;

  return { dayPrompt, nightPrompt };
}
