/**
 * TypeScript shape that ProductType.specSchema (a Prisma Json column) is
 * expected to match. Purely structural data -- driving the wizard form
 * fields on the frontend (not built yet, see conversation) and used at the
 * service layer to validate a design's specJson before it's used to build a
 * prompt or persisted.
 */
export type SpecFieldType = 'text' | 'select' | 'number' | 'boolean';

export interface SpecFieldDef {
  key: string;
  label: string;
  type: SpecFieldType;
  /** Required (and only meaningful) when type === 'select'. */
  options?: string[];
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

export interface ReferenceImageSlotDef {
  key: string;
  label: string;
  required: boolean;
}

export interface PromptTemplate {
  day: string;
  night: string;
}

/**
 * Validates a design's specJson against its ProductType's specSchema:
 * every field must be present (falling back to its default) and, for
 * 'select' fields, hold one of the declared options. Throws with a message
 * naming the offending field rather than silently letting a typo'd value
 * reach the prompt builder.
 */
export function validateSpecJson(specSchema: SpecFieldDef[], specJson: Record<string, unknown>): Record<string, unknown> {
  const validated: Record<string, unknown> = {};

  for (const field of specSchema) {
    const value = specJson[field.key] ?? field.default;
    if (value === undefined) {
      throw new Error(`Missing required spec field "${field.key}" (${field.label}) and no default is defined.`);
    }
    if (field.type === 'select' && field.options && !field.options.includes(String(value))) {
      throw new Error(`Spec field "${field.key}" (${field.label}) has invalid value "${value}" -- expected one of: ${field.options.join(', ')}.`);
    }
    validated[field.key] = value;
  }

  return validated;
}
