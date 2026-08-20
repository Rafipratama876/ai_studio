/**
 * Shared "Custom" + companion free-text detail check for Channel Letters'
 * SignSpec fields (backerPanelOption/backerPanelCustomDetail,
 * installationMethod/installationMethodCustomDetail). Used by both the
 * direct PATCH /designs/:id/spec endpoint (DesignsService.updateSpec) and
 * the chat revision agent (RevisionService, which applies an
 * LLM-generated specPatch straight to the DB and would otherwise bypass
 * this check entirely).
 */
export function assertCustomDetailPresent(
  fieldName: string,
  effectiveOption: string | null | undefined,
  effectiveDetail: string | null | undefined,
): void {
  if (effectiveOption === 'Custom' && !effectiveDetail?.trim()) {
    throw new Error(`${fieldName} is "Custom", which requires ${fieldName}CustomDetail.`);
  }
}
