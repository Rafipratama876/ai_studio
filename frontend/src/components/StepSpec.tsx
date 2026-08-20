import { SignSpec } from '../api/client';

interface Props {
  spec: Partial<SignSpec>;
  onChange: (patch: Partial<SignSpec>) => void;
  onBack: () => void;
  onSubmit: () => void;
  submitting: boolean;
}

const CHANNEL_LETTER_TYPES = ['Faux Neon', 'Standard Illuminated', 'Reverse Halo', 'Non-Illuminated'];
const INSTALLATION_METHODS = ['Flush Mounted', 'Direct Mounted with Spacers', 'Raceway', 'Wireway', 'Custom'];
const BACKER_PANEL_OPTIONS = ['No Backer', 'Straight Flat', 'Straight Pan', 'Contour Flat', 'Custom'];
const FACE_COLOR_TREATMENTS = ['Per Logo', 'Color Acrylic', 'Day/Night Vinyl', 'Painted Aluminum', 'Custom'];
const RETURN_DEPTHS = ['3"', '4"', '5"', 'Custom'];
const MATERIAL_THICKNESS_OPTIONS = ['Do Not Show On Proof', 'Standards'];

export default function StepSpec({ spec, onChange, onBack, onSubmit, submitting }: Props) {
  return (
    <div className="card">
      <h3 style={{ marginBottom: 4 }}>Sign Specification</h3>
      <p style={{ color: 'var(--muted)', fontSize: 13, marginTop: 4, marginBottom: 18 }}>
        Isi spesifikasi sign — field ini yang jadi input prompt AI render dan muncul di spec sheet / PDF export.
      </p>

      <div className="grid-3">
        <div className="field">
          <label>Channel Letter Type</label>
          <select value={spec.channelLetterType ?? 'Faux Neon'} onChange={(e) => onChange({ channelLetterType: e.target.value })}>
            {CHANNEL_LETTER_TYPES.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </div>
        <div className="field">
          <label>Face Color</label>
          <input value={spec.faceColor ?? ''} onChange={(e) => onChange({ faceColor: e.target.value })} placeholder="Per Logo" />
        </div>
        <div className="field">
          <label>Face Color Treatment</label>
          <select value={spec.faceColorTreatment ?? 'Per Logo'} onChange={(e) => onChange({ faceColorTreatment: e.target.value })}>
            {FACE_COLOR_TREATMENTS.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          {spec.faceColorTreatment === 'Custom' && (
            <input
              style={{ marginTop: 6 }}
              value={spec.faceColorTreatmentCustomDetail ?? ''}
              onChange={(e) => onChange({ faceColorTreatmentCustomDetail: e.target.value })}
              placeholder="Jelaskan detail treatment custom..."
            />
          )}
        </div>
        <div className="field">
          <label>Trim Cap Color</label>
          <input value={spec.trimCapColor ?? ''} onChange={(e) => onChange({ trimCapColor: e.target.value })} placeholder="Black" />
        </div>
        <div className="field">
          <label>Return Color</label>
          <input value={spec.returnColor ?? ''} onChange={(e) => onChange({ returnColor: e.target.value })} placeholder="Black" />
        </div>
        <div className="field">
          <label>Return Depth</label>
          <select value={spec.returnDepth ?? '5"'} onChange={(e) => onChange({ returnDepth: e.target.value })}>
            {RETURN_DEPTHS.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          {spec.returnDepth === 'Custom' && (
            <input
              style={{ marginTop: 6 }}
              value={spec.returnDepthCustomDetail ?? ''}
              onChange={(e) => onChange({ returnDepthCustomDetail: e.target.value })}
              placeholder="Jelaskan detail return depth custom..."
            />
          )}
        </div>
        <div className="field">
          <label>Installation Method</label>
          <select value={spec.installationMethod ?? 'Flush Mounted'} onChange={(e) => onChange({ installationMethod: e.target.value })}>
            {INSTALLATION_METHODS.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          {spec.installationMethod === 'Custom' && (
            <input
              style={{ marginTop: 6 }}
              value={spec.installationMethodCustomDetail ?? ''}
              onChange={(e) => onChange({ installationMethodCustomDetail: e.target.value })}
              placeholder="Jelaskan detail mounting custom..."
            />
          )}
        </div>
        <div className="field">
          <label>Backer Panel</label>
          <select value={spec.backerPanelOption ?? 'No Backer'} onChange={(e) => onChange({ backerPanelOption: e.target.value })}>
            {BACKER_PANEL_OPTIONS.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          {spec.backerPanelOption === 'Custom' && (
            <input
              style={{ marginTop: 6 }}
              value={spec.backerPanelCustomDetail ?? ''}
              onChange={(e) => onChange({ backerPanelCustomDetail: e.target.value })}
              placeholder="Jelaskan detail backer custom..."
            />
          )}
        </div>
        <div className="field">
          <label>Sign Quantity</label>
          <input
            type="number"
            min={1}
            value={spec.quantity ?? 1}
            onChange={(e) => onChange({ quantity: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <label>Material Thickness Details</label>
          <select
            value={spec.materialsThicknessOption ?? 'Do Not Show On Proof'}
            onChange={(e) => onChange({ materialsThicknessOption: e.target.value })}
          >
            {MATERIAL_THICKNESS_OPTIONS.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 20 }}>
        <button className="btn btn-secondary" onClick={onBack}>← Back</button>
        <button className="btn btn-primary" disabled={submitting} onClick={onSubmit}>
          {submitting ? 'Generating render…' : 'Generate AI Render →'}
        </button>
      </div>
    </div>
  );
}
