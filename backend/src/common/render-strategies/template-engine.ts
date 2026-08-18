/**
 * Fills {{placeholder}} tokens in a ProductType.promptTemplate string with
 * plain values. Deliberately just a regex replace -- no conditionals, no
 * loops, no expression evaluation. Any per-product conditional wording (e.g.
 * "the sign is illuminated" vs "not illuminated") must be computed ahead of
 * time by a small TS function in common/prompt-contexts/ and handed in here
 * as an already-resolved string value. Keeping the template language this
 * dumb is deliberate: it's data an admin can safely edit without being able
 * to inject logic into what's ultimately sent to the OpenAI API.
 */
export function fillTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => {
    if (!(key in vars)) {
      console.warn(`[template-engine] Prompt template references unknown placeholder "{{${key}}}" -- leaving it blank.`);
      return '';
    }
    return vars[key];
  });
}
