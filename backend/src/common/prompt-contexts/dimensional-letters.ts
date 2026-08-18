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
  faceFinish: string;
  edgeColor: string;
  thickness: string;
  illumination: string;
  [key: string]: unknown; // installationMethod, backerPanelOption, quantity, ... (non-visual, unused here)
}

export function buildDimensionalLettersContext(spec: DimensionalLettersSpec): Record<string, string> {
  const illuminationNote =
    spec.illumination === 'Halo-Lit (LED Backlit)'
      ? 'The sign has subtle halo-lit LED backlighting — a soft, even glow visible around the letter edges at night.'
      : 'The sign is not illuminated — no glow; it should be visible only under ambient exterior lighting at night, same material and colors as in daylight.';

  return {
    material: spec.material,
    faceColor: spec.faceColor,
    faceFinish: spec.faceFinish,
    edgeColor: spec.edgeColor,
    thickness: spec.thickness,
    illuminationNote,
  };
}
