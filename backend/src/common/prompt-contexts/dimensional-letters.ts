/**
 * Computes the placeholder values for Dimensional Letters' ProductType.promptTemplate.
 * Field values (material, faceColor, ...) are handed through as-is from
 * specJson -- the one bit of actual conditional LOGIC here is
 * `illuminationNote`, which can't be a flat DB value because its wording
 * depends on the `illumination` spec field. Computing it in code (reviewed,
 * tested) rather than as template conditionals is the whole point of the
 * hybrid split -- see the DB-vs-code discussion this was designed from.
 */
export interface DimensionalLettersSpec {
  material: string;
  faceColor: string;
  edgeColor: string;
  illumination: string;
  // Already resolved to prompt-ready text by resolveOntologyFieldsForPrompt
  // (the ontology description, or the user's own text if "Custom") by the
  // time this function sees it -- see GenericRenderService.generate.
  installationMethod: string;
  faceColorTreatment: string;
  returnDepth: string;
  [key: string]: unknown; // backerPanelOption, quantity, ... (non-visual, unused here)
}

export function buildDimensionalLettersContext(spec: DimensionalLettersSpec): Record<string, string> {
  const illuminationNote =
    spec.illumination === 'Halo-Lit (LED Backlit)'
      ? 'The sign has subtle halo-lit LED backlighting — a soft, even glow visible around the letter edges at night.'
      : 'The sign is not illuminated — no glow; it should be visible only under ambient exterior lighting at night, same material and colors as in daylight.';

  return {
    material: spec.material,
    faceColor: spec.faceColor,
    faceColorTreatment: spec.faceColorTreatment,
    edgeColor: spec.edgeColor,
    returnDepth: spec.returnDepth,
    illuminationNote,
    installationMethod: spec.installationMethod,
  };
}
