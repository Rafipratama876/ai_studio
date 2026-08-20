/**
 * Mirrors the shared "material_thickness_details" ontology's Channel
 * Letters-relevant data (see prisma/seed.ts's
 * materialThicknessDetailsOntologyOptions) -- kept as a plain static
 * constant here rather than a live DB lookup, same reasoning as
 * INSTALLATION_METHODS/BACKER_PANEL_OPTIONS in designs/dto.ts. Shared
 * between dto.ts (validation) and export.service.ts (PDF display); the
 * frontend keeps its own duplicate for SpecSheet.tsx, same cross-project
 * duplication pattern already used for the other option lists.
 */
export const MATERIAL_THICKNESS_OPTIONS = ['Do Not Show On Proof', 'Standards'];

export const STANDARD_MATERIAL_THICKNESS_SPECS: { label: string; value: string }[] = [
  { label: 'Acrylic Face', value: '0.177"' },
  { label: 'Aluminum Returns', value: '0.063"' },
  { label: 'Aluminum Backs', value: '0.050"' },
];
