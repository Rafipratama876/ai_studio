import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, SignSpec } from '../api/client';
import Stepper from '../components/Stepper';
import StepLogo from '../components/StepLogo';
import StepWall, { WallStepValue } from '../components/StepWall';
import StepSpec from '../components/StepSpec';

const STEPS = ['Logo / Text', 'Wall Signs', 'Specification'];

export default function NewDesignWizardPage() {
  const navigate = useNavigate();
  const [stepIndex, setStepIndex] = useState(0);
  const [designId, setDesignId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [logoText, setLogoText] = useState('');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);

  const [wall, setWall] = useState<WallStepValue>({
    wallPresetId: null,
    customWallImageUrl: null,
    widthInches: '',
    heightInches: '',
    maxSignAreaAllowed: '',
    box: { xFrac: 0.25, yFrac: 0.35, widthFrac: 0.5, heightFrac: 0.3 },
  });

  const [spec, setSpec] = useState<Partial<SignSpec>>({
    channelLetterType: 'Faux Neon',
    faceColor: 'Per Logo',
    faceColorTreatment: 'Per Logo',
    trimCapColor: 'Black',
    returnColor: 'Black',
    returnDepth: '5"',
    installationMethod: 'Flush Mounted',
    backerPanelOption: 'No Backer',
    quantity: 1,
  });

  async function ensureDesign() {
    if (designId) return designId;
    const design = await api.createDesign(logoText || 'Untitled Sign');
    setDesignId(design.id);
    return design.id;
  }

  async function handleLogoNext() {
    setError(null);
    try {
      const id = await ensureDesign();
      await api.updateLogo(id, { logoText, logoUrl: logoUrl ?? undefined });
      // "Per Logo" only makes sense once a logo file exists for the AI to
      // match colors against -- without one it has no artwork to go by and
      // improvises a color per letter (inconsistently between day and night).
      // Swap the still-untouched default to a concrete color instead.
      if (!logoUrl && spec.faceColorTreatment === 'Per Logo') {
        setSpec((s) => ({ ...s, faceColor: 'Black', faceColorTreatment: 'Color Acrylic' }));
      }
      setStepIndex(1);
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function handleWallNext() {
    if (!designId) return;
    setError(null);
    try {
      // Interactive box (xFrac/yFrac = top-left corner) -> stored as
      // center-point positionX/positionY (0-1) + scale (box width fraction),
      // matching the backend's existing position/scale fields.
      await api.updateWallPosition(designId, {
        wallPresetId: wall.wallPresetId ?? undefined,
        customWallImageUrl: wall.customWallImageUrl ?? undefined,
        positionX: wall.box.xFrac + wall.box.widthFrac / 2,
        positionY: wall.box.yFrac + wall.box.heightFrac / 2,
        scale: wall.box.widthFrac,
        widthInches: Number(wall.widthInches),
        heightInches: Number(wall.heightInches),
        maxSignAreaAllowed: wall.maxSignAreaAllowed ? Number(wall.maxSignAreaAllowed) : undefined,
      });
      setStepIndex(2);
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function handleGenerateRender() {
    if (!designId) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.updateSpec(designId, spec);
      await api.generateRender(designId);
      navigate(`/designs/${designId}`);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <h1>New Design</h1>
        <p>Buat proof sign channel letter baru — AI akan generate render day &amp; night dari spec ini.</p>
      </div>

      <Stepper steps={STEPS} currentIndex={stepIndex} />

      {error && (
        <div className="card" style={{ borderColor: '#f3b8b8', background: '#fff5f5', marginBottom: 16 }}>
          <p style={{ margin: 0, color: '#b91c1c', fontSize: 13 }}>{error}</p>
        </div>
      )}

      {stepIndex === 0 && (
        <StepLogo
          logoText={logoText}
          logoUrl={logoUrl}
          onChange={(patch) => {
            if (patch.logoText !== undefined) setLogoText(patch.logoText);
            if (patch.logoUrl !== undefined) setLogoUrl(patch.logoUrl);
          }}
          onNext={handleLogoNext}
        />
      )}

      {stepIndex === 1 && (
        <StepWall
          value={wall}
          logoUrl={logoUrl}
          logoText={logoText}
          onChange={(patch) => setWall((w) => ({ ...w, ...patch }))}
          onBack={() => setStepIndex(0)}
          onNext={handleWallNext}
        />
      )}

      {stepIndex === 2 && (
        <StepSpec
          spec={spec}
          onChange={(patch) => setSpec((s) => ({ ...s, ...patch }))}
          onBack={() => setStepIndex(1)}
          onSubmit={handleGenerateRender}
          submitting={submitting}
        />
      )}
    </>
  );
}
