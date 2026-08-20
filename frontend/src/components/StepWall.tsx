import { useEffect, useRef, useState } from 'react';
import { api, WallPreset } from '../api/client';
import PerspectiveCorrectionCanvas from './PerspectiveCorrectionCanvas';
import LogoPositioner, { LogoPositionerBox } from './LogoPositioner';

export interface WallStepValue {
  wallPresetId: string | null;
  customWallImageUrl: string | null; // uploaded server URL (post-correction)
  widthInches: string;
  heightInches: string;
  // Zoning/permit ceiling on sign area (sq ft) -- optional, empty string means unset.
  maxSignAreaAllowed: string;
  box: LogoPositionerBox;
}

interface Props {
  value: WallStepValue;
  logoUrl: string | null;
  logoText: string;
  onChange: (patch: Partial<WallStepValue>) => void;
  onBack: () => void;
  onNext: () => void;
}

const DEFAULT_BOX: LogoPositionerBox = { xFrac: 0.25, yFrac: 0.35, widthFrac: 0.5, heightFrac: 0.3 };

export default function StepWall({ value, logoUrl, logoText, onChange, onBack, onNext }: Props) {
  const [mode, setMode] = useState<'preset' | 'upload'>(value.customWallImageUrl ? 'upload' : 'preset');
  const [presets, setPresets] = useState<WallPreset[] | null>(null);

  // Upload flow sub-state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [rawPhotoUrl, setRawPhotoUrl] = useState<string | null>(null); // local object URL, pre-correction
  const [correcting, setCorrecting] = useState(false);
  const [uploadingCorrected, setUploadingCorrected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listWallPresets().then(setPresets).catch(() => setPresets([]));
  }, []);

  function handlePickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setRawPhotoUrl(URL.createObjectURL(file));
    setCorrecting(true);
  }

  async function handleCorrected(blob: Blob) {
    setCorrecting(false);
    setUploadingCorrected(true);
    setError(null);
    try {
      const { url } = await api.uploadWallPhoto(blob, 'wall-corrected.png');
      // Store the relative "/static/..." path the backend returns — the backend
      // reads this back from disk later (see storage.ts:readStaticFile), so it must
      // stay relative. Absolute-ify only for display, via api.assetUrl below.
      onChange({ customWallImageUrl: url, wallPresetId: null, box: DEFAULT_BOX });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUploadingCorrected(false);
    }
  }

  const currentWallImageUrl =
    mode === 'upload'
      ? value.customWallImageUrl
        ? api.assetUrl(value.customWallImageUrl)
        : null
      : presets?.find((p) => p.id === value.wallPresetId)?.imageUrl ?? null;

  const canContinue = !!currentWallImageUrl && !!value.widthInches && !!value.heightInches;
  const areaSqFt =
    value.widthInches && value.heightInches ? ((Number(value.widthInches) * Number(value.heightInches)) / 144).toFixed(2) : null;

  return (
    <div className="card">
      <h3 style={{ marginBottom: 4 }}>Wall Signs</h3>
      <p style={{ color: 'var(--muted)', fontSize: 13, marginTop: 4, marginBottom: 18 }}>
        Pilih preset wall atau upload foto dinding sendiri (dengan koreksi perspektif), lalu posisikan logo di atasnya.
      </p>

      {error && <p style={{ color: '#b91c1c', fontSize: 13, marginBottom: 12 }}>{error}</p>}

      {correcting && rawPhotoUrl ? (
        <PerspectiveCorrectionCanvas
          imageUrl={rawPhotoUrl}
          onCorrected={handleCorrected}
          onCancel={() => setCorrecting(false)}
        />
      ) : (
        <>
          <div className="render-toggle" style={{ marginBottom: 16 }}>
            <button className={mode === 'preset' ? 'active' : ''} onClick={() => setMode('preset')}>Preset Wall</button>
            <button className={mode === 'preset' ? '' : 'active'} onClick={() => setMode('upload')}>Upload Photo</button>
          </div>

          {mode === 'preset' && (
            <div className="wall-grid">
              {presets?.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`wall-option ${value.wallPresetId === p.id ? 'selected' : ''}`}
                  onClick={() => onChange({ wallPresetId: p.id, customWallImageUrl: null, box: DEFAULT_BOX })}
                >
                  <img src={p.imageUrl} alt={p.name} />
                  <div className="label">{p.name}</div>
                </button>
              ))}
            </div>
          )}

          {mode === 'upload' && (
            <div>
              <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" style={{ display: 'none' }} onChange={handlePickFile} />
              <button className="btn btn-secondary" onClick={() => fileInputRef.current?.click()} disabled={uploadingCorrected}>
                {uploadingCorrected ? 'Uploading…' : value.customWallImageUrl ? 'Replace Wall Photo' : 'Upload Wall Photo'}
              </button>
            </div>
          )}

          {currentWallImageUrl && (
            <div style={{ marginTop: 20 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                Position Logo
              </label>
              <div style={{ marginTop: 6 }}>
                <LogoPositioner
                  wallImageUrl={currentWallImageUrl}
                  logoUrl={logoUrl ? api.assetUrl(logoUrl) : null}
                  logoText={logoText}
                  value={value.box}
                  onChange={(box) => onChange({ box })}
                />
              </div>
            </div>
          )}

          <div className="grid-2" style={{ marginTop: 20 }}>
            <div className="field">
              <label>Width (inches)</label>
              <input type="number" value={value.widthInches} onChange={(e) => onChange({ widthInches: e.target.value })} placeholder="100" />
            </div>
            <div className="field">
              <label>Height (inches)</label>
              <input type="number" value={value.heightInches} onChange={(e) => onChange({ heightInches: e.target.value })} placeholder="19.25" />
            </div>
            <div className="field">
              <label>Max Sign Area Allowed (sq ft, opsional)</label>
              <input
                type="number"
                value={value.maxSignAreaAllowed}
                onChange={(e) => onChange({ maxSignAreaAllowed: e.target.value })}
                placeholder="Batas dari zoning/permit, kalau ada"
              />
            </div>
          </div>
          {areaSqFt && (
            <p style={{ fontSize: 13, color: 'var(--muted)' }}>
              Area: <strong style={{ color: 'var(--ink)' }}>{areaSqFt} sq ft</strong>
            </p>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 20 }}>
            <button className="btn btn-secondary" onClick={onBack}>← Back</button>
            <button className="btn btn-primary" disabled={!canContinue} onClick={onNext}>
              Continue →
            </button>
          </div>
        </>
      )}
    </div>
  );
}
