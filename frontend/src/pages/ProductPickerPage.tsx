import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ProductType } from '../api/client';

export default function ProductPickerPage() {
  const navigate = useNavigate();
  const [products, setProducts] = useState<ProductType[] | null>(null);

  useEffect(() => {
    api.listProductTypes().then(setProducts).catch(() => setProducts([]));
  }, []);

  function handlePick(p: ProductType) {
    if (p.status !== 'ACTIVE') return;
    if (p.slug === 'channel-letters') {
      navigate('/new/channel-letters');
      return;
    }
    if (p.specSchema && p.referenceImageSlots) {
      navigate(`/new/${p.slug}`);
      return;
    }
    // ACTIVE in the catalog but not yet wired to a render engine or wizard
    // (e.g. Post & Panel Signs, Plaques, Sign Cabinet as of this writing) --
    // nothing to open yet.
  }

  return (
    <>
      <div className="page-header">
        <h1>New Design</h1>
        <p>Pilih jenis produk sign yang mau dibuat AI concept-nya.</p>
      </div>

      {products === null && <p>Memuat…</p>}

      <div className="wall-grid">
        {products?.map((p) => {
          const isComingSoon = p.status !== 'ACTIVE';
          const isWired = p.slug === 'channel-letters' || !!(p.specSchema && p.referenceImageSlots);
          const clickable = !isComingSoon && isWired;
          return (
            <button
              key={p.id}
              type="button"
              className="wall-option"
              disabled={!clickable}
              onClick={() => handlePick(p)}
              style={{ position: 'relative', opacity: clickable ? 1 : 0.55, cursor: clickable ? 'pointer' : 'not-allowed' }}
            >
              {isComingSoon && (
                <span
                  style={{
                    position: 'absolute',
                    top: 8,
                    right: 8,
                    fontSize: 10,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    background: '#f59e0b',
                    color: '#fff',
                    padding: '2px 8px',
                    borderRadius: 999,
                  }}
                >
                  Coming Soon
                </span>
              )}
              {!isComingSoon && !isWired && (
                <span
                  style={{
                    position: 'absolute',
                    top: 8,
                    right: 8,
                    fontSize: 10,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    background: 'var(--muted)',
                    color: '#fff',
                    padding: '2px 8px',
                    borderRadius: 999,
                  }}
                >
                  Belum ada wizard
                </span>
              )}
              <div className="label" style={{ fontSize: 14, fontWeight: 600, padding: '18px 10px' }}>
                {p.name}
              </div>
            </button>
          );
        })}
      </div>
    </>
  );
}
