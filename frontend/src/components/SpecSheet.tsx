import { Design } from '../api/client';

export default function SpecSheet({ design }: { design: Design }) {
  const spec = design.spec;
  if (!spec) return null;

  return (
    <div className="spec-sheet">
      <div className="spec-col">
        <h4>SIGN SPECIFICATIONS</h4>
        <Row k="Channel Letter Type" v={spec.channelLetterType} />
        <Row k="Face Color" v={spec.faceColor} />
        <Row k="Face Color Treatment" v={spec.faceColorTreatment} />
        <Row k="Trim Cap Color" v={spec.trimCapColor} />
        <Row k="Return Color" v={spec.returnColor} />
        <Row k="Return Depth" v={spec.returnDepth} />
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
        <Row k="Installation Method" v={spec.installationMethod} />
        <Row k="Backer Panel Options" v={spec.backerPanelOption} />
        <Row k="Backer Panel Color" v={spec.backerPanelColor ?? 'Wall Color'} />
        <Row k="Sign Quantity" v={String(spec.quantity)} />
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
