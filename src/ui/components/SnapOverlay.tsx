import { useEffect, useState } from 'react';
import { useInspectorStore } from '@/store/inspector-store';
import { captureElementDataUrl } from '@/utils/screenshot';

interface DragBox {
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
}

export function SnapOverlay() {
  const isSnappingMode = useInspectorStore((s) => s.isSnappingMode);
  const setSnappingMode = useInspectorStore((s) => s.setSnappingMode);
  const setPendingSnapDataUrl = useInspectorStore((s) => s.setPendingSnapDataUrl);
  const [drag, setDrag] = useState<DragBox | null>(null);

  useEffect(() => {
    if (!isSnappingMode) {
      setDrag(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setDrag(null);
        setSnappingMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isSnappingMode, setSnappingMode]);

  if (!isSnappingMode) return null;

  const rect = drag
    ? new DOMRect(
        Math.min(drag.startX, drag.currentX),
        Math.min(drag.startY, drag.currentY),
        Math.abs(drag.currentX - drag.startX),
        Math.abs(drag.currentY - drag.startY)
      )
    : null;

  const handleMouseUp = async () => {
    if (!rect || rect.width < 8 || rect.height < 8) {
      setDrag(null);
      return;
    }
    setDrag(null);
    try {
      const dataUrl = await captureElementDataUrl(rect);
      if (dataUrl) {
        setPendingSnapDataUrl(dataUrl);
      }
    } catch {
      // Ignore capture errors
    } finally {
      setSnappingMode(false);
    }
  };

  return (
    <div
      data-ui-context-hud="true"
      className="fixed inset-0 z-[2147483647] cursor-crosshair bg-black/15"
      onMouseDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setDrag({
          startX: e.clientX,
          startY: e.clientY,
          currentX: e.clientX,
          currentY: e.clientY,
        });
      }}
      onMouseMove={(e) => {
        if (!drag) return;
        setDrag({ ...drag, currentX: e.clientX, currentY: e.clientY });
      }}
      onMouseUp={() => void handleMouseUp()}
    >
      {!drag && (
        <div className="pointer-events-none fixed left-1/2 top-4 -translate-x-1/2 rounded-full border border-white/15 bg-zinc-950/90 px-3.5 py-1.5 text-xs font-medium text-zinc-100 shadow-xl backdrop-blur-md">
          Drag to capture screenshot • <span className="text-zinc-400">Esc to cancel</span>
        </div>
      )}
      {rect && (
        <div
          className="pointer-events-none fixed border-2 border-indigo-400 bg-indigo-500/15 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]"
          style={{
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          }}
        />
      )}
    </div>
  );
}
