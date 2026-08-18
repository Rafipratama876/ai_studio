export type PositionedDesignLike = {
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

/**
 * Turns positionX/positionY/scale (0-1 fractions) into a plain-English
 * placement instruction the image model can follow. Without this, the model
 * has no idea where on the photo the user actually wants the sign and tends
 * to invent its own generic placement/composition.
 *
 * Shared between the Channel Letters prompt builder and the generic
 * wall-composite render strategy -- placement is a product-agnostic concept
 * (it's about where on the base photo the sign goes, not what the sign is
 * made of), so it lives outside both.
 */
export function describePlacement(design: PositionedDesignLike): string {
  if (design.positionX == null || design.positionY == null) return '';
  const horiz = design.positionX < 0.4 ? 'toward the left side' : design.positionX > 0.6 ? 'toward the right side' : 'horizontally centered';
  const vert = design.positionY < 0.4 ? 'in the upper portion' : design.positionY > 0.6 ? 'in the lower portion' : 'vertically centered';
  const widthPct = design.scale ? Math.round(design.scale * 100) : null;
  const sizeNote = widthPct ? ` The sign should span roughly ${widthPct}% of the photo's width.` : '';
  return ` Position the sign ${horiz}, ${vert} of the frame (centered at approximately ${Math.round(design.positionX * 100)}% from the left and ${Math.round(design.positionY * 100)}% from the top of the image).${sizeNote}`;
}

/**
 * The dims sentence is likewise product-agnostic -- shared by Channel
 * Letters and the generic engine's prompt contexts.
 */
export function describeDimensions(design: PositionedDesignLike): string {
  return design.widthInches && design.heightInches
    ? `Overall sign size approximately ${design.widthInches} x ${design.heightInches} inches.`
    : '';
}
