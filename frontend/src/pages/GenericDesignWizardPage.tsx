import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, ProductType } from '../api/client';
import Stepper from '../components/Stepper';
import LogoPositioner, { LogoPositionerBox } from '../components/LogoPositioner';
import DynamicSpecForm from '../components/DynamicSpecForm';

const STEPS = ['Reference Images', 'Specification'];
const DEFAULT_BOX: LogoPositionerBox = { xFrac: 0.25, yFrac: 0.35, widthFrac: 0.5, heightFrac: 0.3 };

/**
 * Wizard for any ProductType on the generic catalog engine (has both a
 * specSchema and referenceImageSlots -- see ProductPickerPage's isWired
 * check). Channel Letters keeps its own dedicated NewDesignWizardPage;
 * nothing here is Channel-Letters-specific.
 */
export default function GenericDesignWizardPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const [productType, setProductType] = useState<ProductType | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [stepIndex, setStepIndex] = useState(0);
  const [designId, setDesignId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [logoText, setLogoText] = useState('');
  const [referenceImages, setReferenceImages] = useState<Record<string, string>>({});
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [box, setBox] = useState<LogoPositionerBox>(DEFAULT_BOX);
  const [widthInches, setWidthInches] = useState('');
  const [heightInches, setHeightInches] = useState('');
  const [maxSignAreaAllowed, setMaxSignAreaAllowed] = useState('');

  const [specJson, setSpecJson] = useState<Record<string, unknown>>({});

  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    if (!slug) return;
    api
      .getProductType(slug)
      .then((pt) => {
        setProductType(pt);
        // Pre-fill spec defaults so the form (and a render triggered before
        // every field is touched) has sane values from the start.
        const defaults: Record<string, unknown> = {};
        for (const f of pt.specSchema ?? []) defaults[f.key] = f.default;
        setSpecJson(defaults);
      })
      .catch((e) => setLoadError(e.message));
  }, [slug]);

  async function ensureDesign() {
    if (designId) return designId;
    if (!slug) throw new Error('Missing product type.');
    const design = await api.createDesign(logoText || `Untitled ${productType?.name ?? 'Design'}`, slug);
    setDesignId(design.id);
    return design.id;
  }

  async function handlePickFile(slotKey: string, file: File) {
    setError(null);
    setUploadingSlot(slotKey);
    try {
      if (!slug) throw new Error('Missing product type.');
      const { url } = await api.uploadReferenceImage(slug, slotKey, file, file.name);
      setReferenceImages((prev) => ({ ...prev, [slotKey]: url }));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setUploadingSlot(null);
    }
  }

  const baseSlot = productType?.referenceImageSlots?.find((s) => s.key === 'base');
  const logoSlot = productType?.referenceImageSlots?.find((s) => s.key === 'logo');
  const baseUrl = referenceImages['base'] ? api.assetUrl(referenceImages['base']) : null;
  const logoUrl = referenceImages['logo'] ? api.assetUrl(referenceImages['logo']) : null;

  const canContinueStep1 =
    !!referenceImages['base'] && !!widthInches && !!heightInches && (!logoSlot?.required || !!referenceImages['logo']);

  async function handleReferenceImagesNext() {
    setError(null);
    try {
      const id = await ensureDesign();
      await api.updateLogo(id, { logoText });
      await api.updateReferenceImages(id, {
        referenceImages,
        positionX: box.xFrac + box.widthFrac / 2,
        positionY: box.yFrac + box.heightFrac / 2,
        scale: box.widthFrac,
        widthInches: Number(widthInches),
        heightInches: Number(heightInches),
        maxSignAreaAllowed: maxSignAreaAllowed ? Number(maxSignAreaAllowed) : undefined,
      });
      setStepIndex(1);
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function handleGenerateRender() {
    if (!designId) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.updateProductSpec(designId, specJson);
      await api.generateRender(designId);
      navigate(`/designs/${designId}`);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loadError) {
    return (
      <div className="card">
        <p style={{ color: '#b91c1c' }}>Gagal memuat produk "{slug}": {loadError}</p>
      </div>
    );
  }
  if (!productType) return <p>Memuat…</p>;
  if (!productType.specSchema || !productType.referenceImageSlots) {
    return (
      <div className="card">
        <p>Produk "{productType.name}" belum punya wizard AI concept.</p>
      </div>
    );
  }

  return (
    <>
      <div className="page-header">
        <h1>New {productType.name}</h1>
        <p>Buat proof {productType.name.toLowerCase()} baru — AI akan generate render day &amp; night dari spec ini.</p>
      </div>

      <Stepper steps={STEPS} currentIndex={stepIndex} />

      {error && (
        <div className="card" style={{ borderColor: '#f3b8b8', background: '#fff5f5', marginBottom: 16 }}>
          <p style={{ margin: 0, color: '#b91c1c', fontSize: 13 }}>{error}</p>
        </div>
      )}

      {stepIndex === 0 && (
        <div className="card">
          <h3 style={{ marginBottom: 4 }}>Reference Images</h3>
          <p style={{ color: 'var(--muted)', fontSize: 13, marginTop: 4, marginBottom: 18 }}>
            Upload foto/gambar referensi, lalu posisikan teks/logo di atasnya.
          </p>

          <div className="field" style={{ marginBottom: 16 }}>
            <label>Sign Text</label>
            <input value={logoText} onChange={(e) => setLogoText(e.target.value.toUpperCase())} placeholder="TEST" />
          </div>

          <div className="grid-2" style={{ marginBottom: 16 }}>
            {productType.referenceImageSlots.map((slot) => (
              <div key={slot.key}>
                <input
                  ref={(el) => (fileInputRefs.current[slot.key] = el)}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handlePickFile(slot.key, file);
                    e.target.value = '';
                  }}
                />
                <button
                  className="btn btn-secondary"
                  style={{ width: '100%' }}
                  disabled={uploadingSlot === slot.key}
                  onClick={() => fileInputRefs.current[slot.key]?.click()}
                >
                  {uploadingSlot === slot.key
                    ? 'Uploading…'
                    : `${referenceImages[slot.key] ? 'Replace' : 'Upload'} ${slot.label}${slot.required ? '' : ' (opsional)'}`}
                </button>
              </div>
            ))}
          </div>

          {baseUrl && (
            <div style={{ marginTop: 12 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                Position {baseSlot?.label ?? 'Sign'}
              </label>
              <div style={{ marginTop: 6 }}>
                <LogoPositioner wallImageUrl={baseUrl} logoUrl={logoUrl} logoText={logoText} value={box} onChange={setBox} />
              </div>
            </div>
          )}

          <div className="grid-2" style={{ marginTop: 16 }}>
            <div className="field">
              <label>Width (inches)</label>
              <input type="number" value={widthInches} onChange={(e) => setWidthInches(e.target.value)} />
            </div>
            <div className="field">
              <label>Height (inches)</label>
              <input type="number" value={heightInches} onChange={(e) => setHeightInches(e.target.value)} />
            </div>
            <div className="field">
              <label>Max Sign Area Allowed (sq ft, opsional)</label>
              <input
                type="number"
                value={maxSignAreaAllowed}
                onChange={(e) => setMaxSignAreaAllowed(e.target.value)}
                placeholder="Batas dari zoning/permit, kalau ada"
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 20 }}>
            <button className="btn btn-primary" disabled={!canContinueStep1} onClick={handleReferenceImagesNext}>
              Continue →
            </button>
          </div>
        </div>
      )}

      {stepIndex === 1 && (
        <div className="card">
          <h3 style={{ marginBottom: 4 }}>Specification</h3>
          <p style={{ color: 'var(--muted)', fontSize: 13, marginTop: 4, marginBottom: 18 }}>
            Atur material, warna, dan opsi lain untuk {productType.name.toLowerCase()}.
          </p>

          <DynamicSpecForm fields={productType.specSchema} value={specJson} onChange={(patch) => setSpecJson((s) => ({ ...s, ...patch }))} />

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 20 }}>
            <button className="btn btn-secondary" onClick={() => setStepIndex(0)}>
              ← Back
            </button>
            <button className="btn btn-primary" disabled={submitting} onClick={handleGenerateRender}>
              {submitting ? 'Generating…' : 'Generate Render'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
