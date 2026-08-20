import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api, Design } from '../api/client';
import SpecSheet from '../components/SpecSheet';
import ChatPanel from '../components/ChatPanel';

export default function ReviewPage() {
  const { id } = useParams<{ id: string }>();
  const [design, setDesign] = useState<Design | null>(null);
  const [view, setView] = useState<'day' | 'night'>('day');
  const [busy, setBusy] = useState(false);
  const [exportUrl, setExportUrl] = useState<string | null>(null);

  async function refresh() {
    if (!id) return;
    const d = await api.getDesign(id);
    setDesign(d);
  }

  useEffect(() => {
    refresh();
  }, [id]);

  if (!design) return <p>Memuat…</p>;

  const latestRender = design.renders[0];
  // The chat revision agent (POST /designs/:id/revise) is still Channel
  // Letters-only -- see revision.service.ts. Designs on the generic engine
  // (any productType) don't get a working chat panel yet.
  const canRevise = !design.productType;
  const subtitle = design.productType
    ? `${design.logoText ?? 'Belum ada teks'} · ${design.productType.name}`
    : `${design.logoText} · ${design.wallPreset?.name ?? (design.customWallImageUrl ? 'Custom Wall Photo' : 'Wall belum dipilih')}`;

  async function handleSend(message: string) {
    if (!id) return;
    await api.revise(id, message);
    await refresh();
    // Any exported PDF now reflects a stale render/spec -- drop it so "Buka
    // PDF" disappears until the user re-exports, rather than silently
    // linking to the pre-revision file.
    setExportUrl(null);
  }

  async function handleApprove() {
    if (!id) return;
    setBusy(true);
    try {
      await api.approve(id);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleExport() {
    if (!id) return;
    setBusy(true);
    try {
      const { url } = await api.exportPdf(id);
      // The export path is the same file every time (`/static/exports/<id>.pdf`)
      // -- bust the browser cache so "Buka PDF" always opens what was just
      // generated, not a previously cached response for that same URL.
      setExportUrl(`${api.assetUrl(url)}?t=${Date.now()}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1>{design.name}</h1>
          <p>{subtitle}</p>
        </div>
        <span className={`status-badge status-${design.status}`}>{design.status}</span>
      </div>

      <div className="grid-2" style={{ alignItems: 'start', gap: 24 }}>
        <div>
          <div style={{ marginBottom: 12 }}>
            <div className="render-toggle">
              <button className={view === 'day' ? 'active' : ''} onClick={() => setView('day')}>Day View</button>
              <button className={`${view === 'night' ? 'active night' : ''}`} onClick={() => setView('night')}>Night View</button>
            </div>
          </div>

          <div className="render-frame">
            {latestRender ? (
              <img
                src={api.assetUrl(view === 'day' ? latestRender.dayImageUrl : latestRender.nightImageUrl)}
                alt={`${view} view`}
              />
            ) : (
              <p className="empty">Belum ada render.</p>
            )}
          </div>

          {(design.spec || design.specJson) && (
            <div style={{ marginTop: 20 }}>
              <SpecSheet design={design} />
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
            <button className="btn btn-primary" disabled={busy || design.status === 'APPROVED'} onClick={handleApprove}>
              {design.status === 'APPROVED' ? 'Approved ✓' : 'Approve Design'}
            </button>
            <button className="btn btn-dark" disabled={busy || !latestRender} onClick={handleExport}>
              Export PDF
            </button>
            {exportUrl && (
              <a href={exportUrl} target="_blank" rel="noreferrer" className="btn btn-secondary">
                Buka PDF ↗
              </a>
            )}
          </div>
        </div>

        <div style={{ height: 520 }}>
          {canRevise ? (
            <ChatPanel messages={design.chatMessages ?? []} onSend={handleSend} disabled={!latestRender} />
          ) : (
            <div className="card" style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
              <p style={{ color: 'var(--muted)', fontSize: 13, margin: 0 }}>
                Revisi lewat chat belum tersedia untuk {design.productType?.name ?? 'produk ini'}.
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
