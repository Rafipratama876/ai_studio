import { useRef, useState } from 'react';
import { api } from '../api/client';

interface Props {
  logoText: string;
  logoUrl: string | null;
  onChange: (data: { logoText?: string; logoUrl?: string | null }) => void;
  onNext: () => void;
}

export default function StepLogo({ logoText, logoUrl, onChange, onNext }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [removingBg, setRemovingBg] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFilePicked(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const { url } = await api.uploadLogo(file, file.name);
      // Store the relative "/static/..." path — the backend reads this back
      // from disk when rendering (see storage.ts), so it must stay relative.
      onChange({ logoUrl: url });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleEliminateBackground() {
    if (!logoUrl) return;
    setError(null);
    setRemovingBg(true);
    try {
      const res = await fetch(api.assetUrl(logoUrl));
      const blob = await res.blob();
      const { url } = await api.removeBackground(blob, 'logo.png');
      onChange({ logoUrl: url });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setRemovingBg(false);
    }
  }

  const canContinue = !!logoText.trim() || !!logoUrl;

  return (
    <div className="card">
      <h3 style={{ marginBottom: 4 }}>Logo / Sign Text</h3>
      <p style={{ color: 'var(--muted)', fontSize: 13, marginTop: 4, marginBottom: 18 }}>
        Upload file logo, atau ketik teks yang mau tampil di sign (bisa dua-duanya — teks dipakai AI render, logo dipakai sebagai referensi visual di positioner).
      </p>

      {error && <p style={{ color: '#b91c1c', fontSize: 13, marginBottom: 12 }}>{error}</p>}

      <div className="grid-2">
        <div>
          <div className="field">
            <label>Sign text</label>
            <input
              value={logoText}
              onChange={(e) => onChange({ logoText: e.target.value.toUpperCase() })}
              placeholder="TEST"
            />
          </div>

          <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" style={{ display: 'none' }} onChange={handleFilePicked} />
          <button className="btn btn-secondary" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
            {uploading ? 'Uploading…' : logoUrl ? 'Replace Logo File' : 'Upload Logo'}
          </button>
        </div>

        <div>
          <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
            Preview
          </label>
          <div
            style={{
              marginTop: 6,
              border: '1px solid var(--line)',
              borderRadius: 10,
              height: 140,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#fff',
              backgroundImage:
                'linear-gradient(45deg, #f1f1f1 25%, transparent 25%), linear-gradient(-45deg, #f1f1f1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #f1f1f1 75%), linear-gradient(-45deg, transparent 75%, #f1f1f1 75%)',
              backgroundSize: '16px 16px',
              backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
            }}
          >
            {logoUrl ? (
              <img src={api.assetUrl(logoUrl)} alt="Logo preview" style={{ maxWidth: '90%', maxHeight: '90%', objectFit: 'contain' }} />
            ) : (
              <span style={{ color: 'var(--muted)', fontSize: 13 }}>{logoText || 'Belum ada logo'}</span>
            )}
          </div>
          {logoUrl && (
            <button className="btn btn-secondary" style={{ marginTop: 8, width: '100%' }} onClick={handleEliminateBackground} disabled={removingBg}>
              {removingBg ? 'Menghapus background…' : 'Eliminate Background'}
            </button>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 20 }}>
        <button className="btn btn-primary" disabled={!canContinue} onClick={onNext}>
          Continue →
        </button>
      </div>
    </div>
  );
}
