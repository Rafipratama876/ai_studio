/**
 * TypeScript shape that ProductType.specSchema (a Prisma Json column) is
 * expected to match. Purely structural data -- driving the wizard form
 * fields on the frontend and used at the service layer to validate a
 * design's specJson before it's used to build a prompt or persisted.
 *
 * Validation itself (validateSpecJson) lives in common/ontology.ts, not
 * here -- it needs a Prisma client to resolve ontologyCategory fields
 * against the shared Ontology table, and this file stays dependency-free on
 * purpose (just types) to avoid a circular import between the two.
 */
export type SpecFieldType = 'text' | 'select' | 'number' | 'boolean';

export interface SpecFieldDef {
  key: string;
  label: string;
  type: SpecFieldType;
  /**
   * Inline options -- for a plain 'select' field with no shared vocabulary
   * behind it. Mutually exclusive with `ontologyCategory`; ignored when
   * that's set.
   */
  options?: string[];
  /**
   * References a shared Ontology.category (e.g. "backer") instead of
   * listing options inline -- the field's valid values are that ontology's
   * option ids, resolved at read time via common/ontology.ts's
   * expandSpecSchemaOntologies (adds `ontologyOptions` for display/forms)
   * and resolveOntologyFieldsForPrompt (resolves the stored id to its
   * description for prompt building).
   */
  ontologyCategory?: string;
  default?: string | number | boolean;
  /**
   * Whether changing this field changes the rendered image (feeds the
   * prompt) vs. being quote/spec-sheet only (e.g. quantity, installation
   * method). Mirrors the visual/non-visual distinction the revision agent's
   * `needsRerender` already makes for Channel Letters -- see
   * revision.graph.ts's INTERPRET_SYSTEM_PROMPT.
   */
  affectsPrompt: boolean;
}

/** Same shape as SpecFieldDef, but with ontology fields' live options attached (see expandSpecSchemaOntologies). */
export interface ResolvedSpecFieldDef extends SpecFieldDef {
  ontologyOptions?: { id: string; name: string; description: string; custom_value_required?: boolean }[];
}

export interface ReferenceImageSlotDef {
  key: string;
  label: string;
  required: boolean;
}

export interface PromptTemplate {
  day: string;
  night: string;
}
