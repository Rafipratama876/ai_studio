import { useRef, useState } from 'react';

interface Box {
  xFrac: number; // 0-1, left edge as fraction of container width
  yFrac: number; // 0-1, top edge as fraction of container height
  widthFrac: number; // 0-1, box width as fraction of container width
  heightFrac: number; // 0-1, box height as fraction of container height
}

interface Props {
  wallImageUrl: string;
  logoUrl?: string | null;
  logoText?: string;
  value: Box;
  onChange: (box: Box) => void;
}

type DragMode = 'move' | 'resize' | null;

export default function LogoPositioner({ wallImageUrl, logoUrl, logoText, value, onChange }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dragMode, setDragMode] = useState<DragMode>(null);
  const dragStart = useRef<{ x: number; y: number; box: Box } | null>(null);

  function toFrac(clientX: number, clientY: number) {
    const rect = containerRef.current!.getBoundingClientRect();
    return { x: (clientX - rect.left) / rect.width, y: (clientY - rect.top) / rect.height };
  }

  function handleMoveStart(e: React.PointerEvent) {
    (e.target as Element).setPointerCapture(e.pointerId);
    const p = toFrac(e.clientX, e.clientY);
    dragStart.current = { x: p.x, y: p.y, box: value };
    setDragMode('move');
  }

  function handleResizeStart(e: React.PointerEvent) {
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    const p = toFrac(e.clientX, e.clientY);
    dragStart.current = { x: p.x, y: p.y, box: value };
    setDragMode('resize');
  }

  function handlePointerMove(e: React.PointerEvent) {
    if (!dragMode || !dragStart.current) return;
    const p = toFrac(e.clientX, e.clientY);
    const dx = p.x - dragStart.current.x;
    const dy = p.y - dragStart.current.y;
    const start = dragStart.current.box;

    if (dragMode === 'move') {
      onChange({
        ...start,
        xFrac: clamp(start.xFrac + dx, 0, 1 - start.widthFrac),
        yFrac: clamp(start.yFrac + dy, 0, 1 - start.heightFrac),
      });
    } else {
      // Resize from bottom-right handle, keep aspect ratio of the current box.
      const aspect = start.heightFrac / start.widthFrac;
      const newWidth = clamp(start.widthFrac + dx, 0.05, 1 - start.xFrac);
      onChange({ ...start, widthFrac: newWidth, heightFrac: newWidth * aspect });
    }
  }

  return (
    <div>
      <div
        ref={containerRef}
        onPointerMove={handlePointerMove}
        onPointerUp={() => setDragMode(null)}
        onPointerLeave={() => setDragMode(null)}
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '16 / 9',
          borderRadius: 10,
          overflow: 'hidden',
          border: '1px solid var(--line)',
          background: '#0d1117',
          touchAction: 'none',
        }}
      >
        <img src={wallImageUrl} alt="Wall" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} draggable={false} />

        <div
          onPointerDown={handleMoveStart}
          style={{
            position: 'absolute',
            left: `${value.xFrac * 100}%`,
            top: `${value.yFrac * 100}%`,
            width: `${value.widthFrac * 100}%`,
            height: `${value.heightFrac * 100}%`,
            border: '2px dashed var(--green-500)',
            background: 'rgba(34,197,94,0.12)',
            cursor: dragMode === 'move' ? 'grabbing' : 'grab',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {logoUrl ? (
            <img src={logoUrl} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' }} draggable={false} />
          ) : (
            <span style={{ color: '#fff', fontWeight: 700, fontSize: 14, pointerEvents: 'none' }}>{logoText || 'SIGN'}</span>
          )}

          <div
            onPointerDown={handleResizeStart}
            title="Resize"
            style={{
              position: 'absolute',
              right: -8,
              bottom: -8,
              width: 16,
              height: 16,
              borderRadius: '50%',
              background: 'var(--green-600)',
              border: '2px solid #fff',
              cursor: 'nwse-resize',
            }}
          />
        </div>
      </div>
      <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 8 }}>
        Drag kotak untuk pindah posisi, drag titik hijau di pojok kanan-bawah untuk resize.
      </p>
    </div>
  );
}

function clamp(v: number, min: number, max: number) {
  return Math.min(Math.max(v, min), Math.max(min, max));
}

export type { Box as LogoPositionerBox };
