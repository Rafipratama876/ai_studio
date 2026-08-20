import { PrismaClient } from '@prisma/client';
import { ResolvedSpecFieldDef, SpecFieldDef } from './product-types/spec-schema';

/**
 * One entry in a shared Ontology.options array. Every ontology entry has at
 * least these fields; category-specific extras (e.g. "backer"'s `geometry`/
 * `edge_profile`) ride along in the same object and are ignored by anything
 * that doesn't know about them.
 */
export interface OntologyOption {
  id: string;
  name: string;
  description: string;
  custom_value_required?: boolean;
  [key: string]: unknown;
}

const cache = new Map<string, OntologyOption[]>();

/**
 * Loads an ontology category's options. Cached in-process for the life of
 * the server (ontologies change rarely and are read on every spec
 * validation + every render) -- call invalidateOntologyCache() after
 * writing to the Ontology table if that's ever exposed as an admin action.
 */
export async function getOntologyOptions(prisma: PrismaClient, category: string): Promise<OntologyOption[]> {
  const cached = cache.get(category);
  if (cached) return cached;

  const row = await prisma.ontology.findUnique({ where: { category } });
  const options = (row?.options as unknown as OntologyOption[] | undefined) ?? [];
  cache.set(category, options);
  return options;
}

export function invalidateOntologyCache(category?: string): void {
  if (category) cache.delete(category);
  else cache.clear();
}

/**
 * Resolves every ontologyCategory field in a validated specJson from its
 * stored raw value (an option `id`, e.g. "straight_flat") to prompt-ready
 * text (that option's `description`) -- so the image model gets a real
 * definition ("a pan-shaped backer with straight edges and a formed or
 * recessed profile...") instead of a bare label. Fields whose selected
 * option has custom_value_required use the user's own free-text detail
 * (specJson[`${key}_custom`]) instead, since that's more specific than the
 * ontology's generic "Custom" description.
 *
 * Returns a NEW object -- the caller's specJson (raw ids, what's actually
 * persisted to Design.specJson) is left untouched. Only pass the result of
 * this function into prompt building, never into a DB write.
 */
export async function resolveOntologyFieldsForPrompt(
  prisma: PrismaClient,
  specSchema: SpecFieldDef[],
  specJson: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const resolved = { ...specJson };

  for (const field of specSchema) {
    if (!field.ontologyCategory) continue;
    const options = await getOntologyOptions(prisma, field.ontologyCategory);
    const selected = options.find((o) => o.id === specJson[field.key]);
    if (!selected) continue;

    resolved[field.key] = selected.custom_value_required
      ? String(specJson[`${field.key}_custom`] ?? selected.description)
      : selected.description;
  }

  return resolved;
}

/**
 * Validates a design's specJson against its ProductType's specSchema --
 * every field must be present (falling back to its default), and:
 *   - a plain 'select' field's value must be one of its inline `options`.
 *   - an ontologyCategory field's value must be a valid option `id` in that
 *     shared ontology; if that option has custom_value_required, a
 *     non-empty `${key}_custom` companion value is also required.
 * Throws with a message naming the offending field rather than silently
 * letting a typo'd value reach the prompt builder.
 */
export async function validateSpecJson(
  prisma: PrismaClient,
  specSchema: SpecFieldDef[],
  specJson: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const validated: Record<string, unknown> = {};

  for (const field of specSchema) {
    const value = specJson[field.key] ?? field.default;
    if (value === undefined) {
      throw new Error(`Missing required spec field "${field.key}" (${field.label}) and no default is defined.`);
    }

    if (field.ontologyCategory) {
      const options = await getOntologyOptions(prisma, field.ontologyCategory);
      const selected = options.find((o) => o.id === value);
      if (!selected) {
        throw new Error(
          `Spec field "${field.key}" (${field.label}) has invalid value "${value}" -- expected one of: ${options.map((o) => o.id).join(', ')}.`,
        );
      }
      validated[field.key] = value;
      if (selected.custom_value_required) {
        const custom = specJson[`${field.key}_custom`];
        if (typeof custom !== 'string' || !custom.trim()) {
          throw new Error(
            `Spec field "${field.key}" is set to "${selected.name}", which requires additional detail in "${field.key}_custom".`,
          );
        }
        validated[`${field.key}_custom`] = custom;
      }
      continue;
    }

    if (field.type === 'select' && field.options && !field.options.includes(String(value))) {
      throw new Error(`Spec field "${field.key}" (${field.label}) has invalid value "${value}" -- expected one of: ${field.options.join(', ')}.`);
    }
    validated[field.key] = value;
  }

  return validated;
}

/**
 * Expands ontologyCategory fields in a specSchema with that category's live
 * options (as `ontologyOptions`) so a caller (the wizard form, the spec
 * sheet, curated-image tag validation) never has to fetch ontologies
 * itself -- one call, always current. Non-ontology fields pass through
 * unchanged.
 */
export async function expandSpecSchemaOntologies(
  prisma: PrismaClient,
  specSchema: SpecFieldDef[],
): Promise<ResolvedSpecFieldDef[]> {
  return Promise.all(
    specSchema.map(async (field) => {
      if (!field.ontologyCategory) return field;
      const ontologyOptions = await getOntologyOptions(prisma, field.ontologyCategory);
      return { ...field, ontologyOptions };
    }),
  );
}

/**
 * Convenience wrapper for anywhere a ProductType (with its specSchema) gets
 * handed to the frontend -- GET /product-types and every /designs response
 * that embeds a productType. Keeps ontology expansion consistent between
 * the two instead of each call site remembering to do it.
 */
export async function expandProductTypeOntologies<T extends { specSchema: unknown }>(
  prisma: PrismaClient,
  productType: T | null,
): Promise<T | null> {
  if (!productType?.specSchema) return productType;
  const specSchema = await expandSpecSchemaOntologies(prisma, productType.specSchema as SpecFieldDef[]);
  return { ...productType, specSchema };
}
