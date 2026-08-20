import { SpecFieldDef } from '../api/client';

interface Props {
  fields: SpecFieldDef[];
  value: Record<string, unknown>;
  onChange: (patch: Record<string, unknown>) => void;
}

/**
 * Renders a spec form straight from a ProductType.specSchema -- one input
 * per field, type picked from field.type. This is what lets a new product
 * on the generic engine get a working wizard step with zero new frontend
 * code, as long as its fields are text/select/number/boolean/ontology.
 */
export default function DynamicSpecForm({ fields, value, onChange }: Props) {
  return (
    <div className="grid-2">
      {fields.map((field) => {
        const current = value[field.key] ?? field.default ?? '';
        // An ontology-backed field (field.ontologyOptions present) renders
        // like a select but shows each option's human `name` while storing
        // its `id`; if the selected option requires extra detail, a second
        // free-text input collects `${key}_custom` right below it.
        const selectedOntologyOption = field.ontologyOptions?.find((o) => o.id === current);

        return (
          <div className="field" key={field.key}>
            <label>{field.label}</label>

            {field.ontologyOptions ? (
              <>
                <select value={String(current)} onChange={(e) => onChange({ [field.key]: e.target.value })}>
                  {field.ontologyOptions.map((opt) => (
                    <option key={opt.id} value={opt.id} title={opt.description}>
                      {opt.name}
                    </option>
                  ))}
                </select>
                {selectedOntologyOption?.custom_value_required && (
                  <input
                    type="text"
                    style={{ marginTop: 6 }}
                    placeholder={`Jelaskan detail "${selectedOntologyOption.name}"...`}
                    value={String(value[`${field.key}_custom`] ?? '')}
                    onChange={(e) => onChange({ [`${field.key}_custom`]: e.target.value })}
                  />
                )}
              </>
            ) : (
              <>
                {field.type === 'select' && (
                  <select value={String(current)} onChange={(e) => onChange({ [field.key]: e.target.value })}>
                    {(field.options ?? []).map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                )}
                {field.type === 'text' && (
                  <input
                    type="text"
                    value={String(current)}
                    onChange={(e) => onChange({ [field.key]: e.target.value })}
                  />
                )}
                {field.type === 'number' && (
                  <input
                    type="number"
                    value={Number(current)}
                    onChange={(e) => onChange({ [field.key]: Number(e.target.value) })}
                  />
                )}
                {field.type === 'boolean' && (
                  <input
                    type="checkbox"
                    checked={Boolean(current)}
                    onChange={(e) => onChange({ [field.key]: e.target.checked })}
                  />
                )}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
