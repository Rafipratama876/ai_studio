import { describeDimensions, describePlacement, PositionedDesignLike } from './prompt-placement';

type SpecLike = {
  channelLetterType: string;
  faceColor: string;
  faceColorTreatment: string;
  faceColorTreatmentCustomDetail?: string | null;
  trimCapColor: string;
  returnColor: string;
  returnDepth: string;
  returnDepthCustomDetail?: string | null;
  installationMethod: string;
  installationMethodCustomDetail?: string | null;
};

// Mirrors the shared "installation_method"/"face_color_treatment" ontologies'
// descriptions (see prisma/seed.ts) -- duplicated here rather than looked up
// live so this stays a synchronous, DB-free function like the rest of
// Channel Letters' prompt building. Update both places together if an
// ontology's wording changes.
const INSTALLATION_METHOD_PROMPT_NOTES: Record<string, string> = {
  'Flush Mounted': 'mounted directly flush against the wall, with no visible gap or spacers behind it',
  'Direct Mounted with Spacers': 'mounted on standoff spacers, with a small visible gap and soft drop shadow between the sign and the wall',
  Raceway: 'mounted on a raceway — a low-profile, wall-colored metal box housing the wiring, visible as a rectangular housing behind/below the letters',
  Wireway: 'mounted using a wireway — a slim conduit visible as a thin strip along the mounting line, rather than a full raceway box',
};

const FACE_COLOR_TREATMENT_PROMPT_NOTES: Record<string, string> = {
  'Per Logo': 'face colors matched individually to the logo artwork provided',
  'Color Acrylic': 'acrylic face material manufactured in the specified color throughout',
  'Day/Night Vinyl': 'a day/night vinyl face — a controlled, true-to-color appearance in daylight that shifts to a different lit-up look when illuminated at night',
  'Painted Aluminum': 'a painted aluminum face finished in the specified color',
};

function describeInstallationMethod(spec: SpecLike): string {
  if (spec.installationMethod === 'Custom' && spec.installationMethodCustomDetail) {
    return spec.installationMethodCustomDetail;
  }
  return INSTALLATION_METHOD_PROMPT_NOTES[spec.installationMethod] ?? 'mounted flush against the wall';
}

function describeFaceColorTreatment(spec: SpecLike): string {
  if (spec.faceColorTreatment === 'Custom' && spec.faceColorTreatmentCustomDetail) {
    return spec.faceColorTreatmentCustomDetail;
  }
  return FACE_COLOR_TREATMENT_PROMPT_NOTES[spec.faceColorTreatment] ?? 'face colors matched individually to the logo artwork provided';
}

// Unlike installation method / face color treatment, a return depth is
// already self-explanatory as a number ("3\"") -- no description lookup
// needed, just substitute the user's own text when they picked "Custom".
function describeReturnDepth(spec: SpecLike): string {
  if (spec.returnDepth === 'Custom' && spec.returnDepthCustomDetail) {
    return spec.returnDepthCustomDetail;
  }
  return spec.returnDepth;
}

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
    `Using the first image as the exact wall photo${wallNote}, add a photorealistic dimensional channel-letter sign onto it, ${describeInstallationMethod(spec)}.`,
    'Keep the wall, its texture, framing, and perspective completely unchanged — only add the sign on top.',
    textInstruction,
    dims,
    `Sign type: ${spec.channelLetterType}. Letter face color: ${spec.faceColor}, via ${describeFaceColorTreatment(spec)}.`,
    `Trim cap color: ${spec.trimCapColor}. Return (side) color: ${spec.returnColor}, return depth: ${describeReturnDepth(spec)}.`,
  ]
    .filter(Boolean)
    .join(' ') + describePlacement(design);

  const dayPrompt = `${shared} Match the existing daylight in the photo, sign letters unlit or subtly lit, true-to-material colors visible.`;

  // Unlike everywhere else in this prompt, this deliberately asks for a
  // different camera angle than the source photo -- direct tension with the
  // "keep perspective unchanged" instruction in `shared`. Verified against
  // real renders (2026-08): the model reliably reangles the night shot to a
  // 3/4 view showing letter depth/side profile while keeping the day shot
  // (and the wall material/texture in both) unaffected, rather than
  // ignoring the instruction or fabricating an inconsistent background.
  // Channel Letters only for now -- Dimensional Letters' generic-engine
  // template hasn't been changed to match.
  const nightPrompt = `${shared} Darken the surroundings to nighttime and make the sign fully illuminated and glowing brightly (${spec.channelLetterType.toLowerCase()} lighting effect), with strong glow and light spill visible on the wall, dramatic contrast, but keep a soft ambient light on the wall surface itself (not pure black) so the raised, three-dimensional profile and depth of the letters stays clearly visible against it. Shift the camera to a three-quarter angle relative to the wall (rather than straight-on) to reveal the depth and side profile of the illuminated letters, while keeping the same wall material, surroundings, and mounting position.`;

  return { dayPrompt, nightPrompt };
}
