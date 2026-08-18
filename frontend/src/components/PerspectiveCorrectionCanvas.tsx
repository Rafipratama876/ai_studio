import { useRef, useState } from 'react';
import { warpToRectangle, Point } from '../utils/homography';

interface Props {
  imageUrl: string;
  onCorrected: (blob: Blob) => void;
  onCancel: () => void;
}

const OUTPUT_WIDTH = 1000;
const OUTPUT_HEIGHT = 600;
const HANDLE_LABELS = ['Top-left', 'Top-right', 'Bottom-right', 'Bottom-left'];

export default function PerspectiveCorrectionCanvas({ imageUrl, onCorrected, onCancel }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [displaySize, setDisplaySize] = useState<{ w: number; h: number } | null>(null);
  // Corners stored in DISPLAYED (on-screen) pixel coordinates.
  const [corners, setCorners] = useState<Point[] | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [processing, setProcessing] = useState(false);

  function handleImageLoad() {
    const img = imgRef.current!;
    setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
    const w = img.clientWidth;
    const h = img.clientHeight;
    setDisplaySize({ w, h });
    // Default corners: a 10% inset rectangle, user drags to match the wall's actual edges.
    setCorners([
      { x: w * 0.1, y: h * 0.1 },
      { x: w * 0.9, y: h * 0.1 },
      { x: w * 0.9, y: h * 0.9 },
      { x: w * 0.1, y: h * 0.9 },
    ]);
  }

  function handlePointerMove(e: React.PointerEvent) {
    if (dragIndex === null || !corners || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = Math.min(Math.max(e.clientX - rect.left, 0), rect.width);
    const y = Math.min(Math.max(e.clientY - rect.top, 0), rect.height);
    const next = [...corners];
    next[dragIndex] = { x, y };
    setCorners(next);
  }

  async function handleConfirm() {
    if (!corners || !naturalSize || !displaySize || !imgRef.current) return;
    setProcessing(true);
    try {
      // Scale corners from displayed size -> natural (full-res) pixel size,
      // since warpToRectangle samples from the full-resolution image.
      const scaleX = naturalSize.w / displaySize.w;
      const scaleY = naturalSize.h / displaySize.h;
      const scaledCorners = corners.map((c) => ({ x: c.x * scaleX, y: c.y * scaleY })) as [Point, Point, Point, Point];

      const outCanvas = warpToRectangle(imgRef.current, scaledCorners, OUTPUT_WIDTH, OUTPUT_HEIGHT);
      outCanvas.toBlob((blob) => {
        setProcessing(false);
        if (blob) onCorrected(blob);
      }, 'image/png');
    } catch (e) {
      setProcessing(false);
      console.error(e);
    }
  }

  return (
    <div className="card">
      <h3 style={{ marginBottom: 4 }}>Fix Picture Distortion</h3>
      <p style={{ color: 'var(--muted)', fontSize: 13, marginTop: 4, marginBottom: 16 }}>
        Tarik 4 titik sudut supaya pas dengan tepi dinding di foto. Ini mengoreksi distorsi perspektif fotonya.
      </p>

      <div
        ref={containerRef}
        style={{ position: 'relative', display: 'inline-block', maxWidth: '100%', touchAction: 'none' }}
        onPointerMove={handlePointerMove}
        onPointerUp={() => setDragIndex(null)}
        onPointerLeave={() => setDragIndex(null)}
      >
        <img
          ref={imgRef}
          src={imageUrl}
          alt="Wall to correct"
          onLoad={handleImageLoad}
          style={{ display: 'block', maxWidth: '100%', maxHeight: 480, userSelect: 'none' }}
          draggable={false}
        />

        {corners && (
          <svg
            width={displaySize?.w}
            height={displaySize?.h}
            style={{ position: 'absolute', top: 0, left: 0, pointerEvents: 'none' }}
          >
            <polygon
              points={corners.map((c) => `${c.x},${c.y}`).join(' ')}
              fill="rgba(34,197,94,0.15)"
              stroke="var(--green-500)"
              strokeWidth={2}
            />
          </svg>
        )}

        {corners?.map((c, i) => (
          <div
            key={i}
            onPointerDown={(e) => {
              (e.target as Element).setPointerCapture(e.pointerId);
              setDragIndex(i);
            }}
            title={HANDLE_LABELS[i]}
            style={{
              position: 'absolute',
              left: c.x - 9,
              top: c.y - 9,
              width: 18,
              height: 18,
              borderRadius: '50%',
              background: 'var(--green-600)',
              border: '2px solid #fff',
              boxShadow: '0 1px 4px rgba(0,0,0,0.4)',
              cursor: 'grab',
            }}
          />
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 20 }}>
        <button className="btn btn-secondary" onClick={onCancel}>Cancel</button>
        <button className="btn btn-primary" disabled={processing || !corners} onClick={handleConfirm}>
          {processing ? 'Correcting…' : 'Next: Position Logo →'}
        </button>
      </div>
    </div>
  );
}
