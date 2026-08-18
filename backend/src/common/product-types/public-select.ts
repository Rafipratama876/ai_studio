/**
 * Prisma `select` shape for ProductType fields safe to hand to the
 * frontend: catalog display info + everything a dynamic wizard form needs
 * (specSchema, referenceImageSlots). `promptTemplate` and `renderStrategy`
 * are deliberately excluded -- internal prompt-engineering/pipeline detail
 * the client has no use for, not because either is sensitive. Shared
 * between ProductTypesService (GET /product-types) and DesignsService
 * (whose responses embed a design's productType) so both stay consistent.
 */
export const PUBLIC_PRODUCT_TYPE_SELECT = {
  id: true,
  slug: true,
  name: true,
  iconUrl: true,
  status: true,
  sortOrder: true,
  specSchema: true,
  referenceImageSlots: true,
} as const;
