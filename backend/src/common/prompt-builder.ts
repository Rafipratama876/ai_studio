type SpecLike = {
  channelLetterType: string;
  faceColor: string;
  faceColorTreatment: string;
  trimCapColor: string;
  returnColor: string;
  returnDepth: string;
};

type DesignLike = {
  logoText?: string | null;
  widthInches?: number | null;
  heightInches?: number | null;
  // Center point (0-1, fraction of image width/height) and width-fraction
  // scale of the logo box the user placed in the "measure & position" step.
  // See NewDesignWizardPage.handleWallNext on the frontend for how these are
  // derived from the interactive positioning box.
  positionX?: number | null;
  positionY?: number | null;
  scale?: number | null;
};

type WallLike = {
  name: string;
  description?: string | null;
};

/**
 * Turns positionX/positionY/scale (0-1 fractions) into a plain-English
 * placement instruction the image model can follow. Without this, the model
 * has no idea where on the photo the user actually wants the sign and tends
 * to invent its own generic placement/composition.
 */
function describePlacement(design: DesignLike): string {
  if (design.positionX == null || design.positionY == null) return '';
  const horiz = design.positionX < 0.4 ? 'toward the left side' : design.positionX > 0.6 ? 'toward the right side' : 'horizontally centered';
  const vert = design.positionY < 0.4 ? 'in the upper portion' : design.positionY > 0.6 ? 'in the lower portion' : 'vertically centered';
  const widthPct = design.scale ? Math.round(design.scale * 100) : null;
  const sizeNote = widthPct ? ` The sign should span roughly ${widthPct}% of the photo's width.` : '';
  return ` Position the sign ${horiz}, ${vert} of the frame (centered at approximately ${Math.round(design.positionX * 100)}% from the left and ${Math.round(design.positionY * 100)}% from the top of the image).${sizeNote}`;
}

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
 */
export function buildEditPrompts(
  design: DesignLike,
  spec: SpecLike,
  opts: { hasLogoImage: boolean; wall?: WallLike } = { hasLogoImage: false },
) {
  const text = design.logoText?.trim() || 'SIGN';
  const dims =
    design.widthInches && design.heightInches
      ? `Overall sign size approximately ${design.widthInches} x ${design.heightInches} inches.`
      : '';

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
