import { Design } from '../api/client';

// Mirrors the shared "material_thickness_details" ontology's "standard"
// specifications (see backend's common/material-thickness.ts) -- Channel
// Letters-only, plain duplicate rather than a live fetch, same as every
// other ontology-derived list on this page.
const STANDARD_MATERIAL_THICKNESS_SPECS = [
  { label: 'Acrylic Face', value: '0.177"' },
  { label: 'Aluminum Returns', value: '0.063"' },
  { label: 'Aluminum Backs', value: '0.050"' },
];

export default function SpecSheet({ design }: { design: Design }) {
  if (design.spec) return <ChannelLettersSpecSheet design={design} />;
  if (design.specJson && design.productType?.specSchema) return <GenericSpecSheet design={design} />;
  return null;
}

function ChannelLettersSpecSheet({ design }: { design: Design }) {
  const spec = design.spec!;
  return (
    <div className="spec-sheet">
      <div className="spec-col">
        <h4>SIGN SPECIFICATIONS</h4>
        <Row k="Channel Letter Type" v={spec.channelLetterType} />
        <Row k="Face Color" v={spec.faceColor} />
        <Row
          k="Face Color Treatment"
          v={spec.faceColorTreatment === 'Custom' && spec.faceColorTreatmentCustomDetail ? `Custom: ${spec.faceColorTreatmentCustomDetail}` : spec.faceColorTreatment}
        />
        <Row k="Trim Cap Color" v={spec.trimCapColor} />
        <Row k="Return Color" v={spec.returnColor} />
        <Row
          k="Return Depth"
          v={spec.returnDepth === 'Custom' && spec.returnDepthCustomDetail ? `Custom: ${spec.returnDepthCustomDetail}` : spec.returnDepth}
        />
      </div>
      <div className="spec-col">
        <h4>LOGO ELEVATION / DIMENSIONS</h4>
        <div className="spec-row">
          <div className="k">Overall</div>
          <div className="v" style={{ fontSize: 18 }}>{design.areaSqFt?.toFixed(2) ?? '—'} sq ft</div>
        </div>
        <Row k="Sign Text" v={design.logoText ?? '—'} />
        <Row k="Dimensions" v={`${design.widthInches ?? '—'}" x ${design.heightInches ?? '—'}"`} />
      </div>
      <div className="spec-col">
        <h4>INSTALLATION &amp; OPTIONS</h4>
        <Row
          k="Installation Method"
          v={spec.installationMethod === 'Custom' && spec.installationMethodCustomDetail ? `Custom: ${spec.installationMethodCustomDetail}` : spec.installationMethod}
        />
        <Row
          k="Backer Panel Options"
          v={spec.backerPanelOption === 'Custom' && spec.backerPanelCustomDetail ? `Custom: ${spec.backerPanelCustomDetail}` : spec.backerPanelOption}
        />
        <Row k="Backer Panel Color" v={spec.backerPanelColor ?? 'Wall Color'} />
        <Row k="Sign Quantity" v={String(spec.quantity)} />
        <Row k="Max Sign Area Allowed" v={design.maxSignAreaAllowed ? `${design.maxSignAreaAllowed} sq ft` : 'Not provided'} />
      </div>
      {spec.materialsThicknessOption === 'Standards' && (
        <div className="spec-col" style={{ gridColumn: '1 / -1' }}>
          <h4>MATERIAL THICKNESS</h4>
          <div style={{ display: 'flex', gap: 24 }}>
            {STANDARD_MATERIAL_THICKNESS_SPECS.map((s) => (
              <Row key={s.label} k={s.label} v={s.value} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Spec sheet for any product on the generic catalog engine: driven straight
 * from productType.specSchema's field labels + design.specJson's values, so
 * a new product's spec shows up here with zero new frontend code, same as
 * DynamicSpecForm on the wizard side.
 */
function GenericSpecSheet({ design }: { design: Design }) {
  const fields = design.productType!.specSchema!;
  const specJson = design.specJson!;

  // Ontology fields store a raw option id ("straight_flat") -- display the
  // human name instead, using the ontologyOptions the backend already
  // attached (see backend's expandSpecSchemaOntologies). "Custom" options
  // show the client's own detail text alongside the option name.
  function valueFor(f: (typeof fields)[number]): string {
    const raw = specJson[f.key] ?? f.default;
    const option = f.ontologyOptions?.find((o) => o.id === raw);
    if (!option) return String(raw ?? '—');
    if (option.custom_value_required) {
      const custom = specJson[`${f.key}_custom`];
      return custom ? `${option.name}: ${custom}` : option.name;
    }
    return option.name;
  }

  return (
    <div className="spec-sheet">
      <div className="spec-col">
        <h4>SIGN SPECIFICATIONS</h4>
        {fields.map((f) => (
          <Row key={f.key} k={f.label} v={valueFor(f)} />
        ))}
      </div>
      <div className="spec-col">
        <h4>DIMENSIONS</h4>
        <div className="spec-row">
          <div className="k">Overall</div>
          <div className="v" style={{ fontSize: 18 }}>{design.areaSqFt?.toFixed(2) ?? '—'} sq ft</div>
        </div>
        <Row k="Sign Text" v={design.logoText ?? '—'} />
        <Row k="Dimensions" v={`${design.widthInches ?? '—'}" x ${design.heightInches ?? '—'}"`} />
        <Row k="Max Sign Area Allowed" v={design.maxSignAreaAllowed ? `${design.maxSignAreaAllowed} sq ft` : 'Not provided'} />
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="spec-row">
      <div className="k">{k}</div>
      <div className="v">{v}</div>
    </div>
  );
}
