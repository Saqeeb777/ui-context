import { useEffect, useRef, useState } from 'react';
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
  const showToast = useInspectorStore((s) => s.showToast);
  const [drag, setDrag] = useState<DragBox | null>(null);
  const dragRef = useRef<DragBox | null>(null);
  const captureRunRef = useRef(0);

  const updateDrag = (next: DragBox | null) => {
    dragRef.current = next;
    setDrag(next);
  };

  useEffect(() => {
    if (!isSnappingMode) {
      // Invalidate any in-flight capture when snapping is turned off
      // externally (e.g. closing the inspector or toggling active).
      captureRunRef.current++;
      updateDrag(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        captureRunRef.current++;
        updateDrag(null);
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

  const handlePointerUp = async () => {
    const live = dragRef.current;
    updateDrag(null);
    const finalRect = live
      ? new DOMRect(
          Math.min(live.startX, live.currentX),
          Math.min(live.startY, live.currentY),
          Math.abs(live.currentX - live.startX),
          Math.abs(live.currentY - live.startY)
        )
      : rect;
    if (!finalRect || finalRect.width < 8 || finalRect.height < 8) {
      return;
    }
    const runId = ++captureRunRef.current;
    try {
      const dataUrl = await captureElementDataUrl(finalRect);
      if (captureRunRef.current !== runId) return;
      if (dataUrl) {
        setPendingSnapDataUrl(dataUrl);
        try {
          const ClipboardItemCtor = (
            window as unknown as { ClipboardItem?: typeof ClipboardItem }
          ).ClipboardItem;
          if (!navigator.clipboard?.write || !ClipboardItemCtor) throw new Error('unsupported');
          const res = await fetch(dataUrl);
          const blob = await res.blob();
          await navigator.clipboard.write([new ClipboardItemCtor({ 'image/png': blob })]);
          if (captureRunRef.current !== runId) return;
          showToast('Screenshot Copied ✓');
        } catch {
          if (captureRunRef.current === runId) {
            showToast('Screenshot Captured ✓ (use Copy in Review)');
          }
        }
      } else {
        if (captureRunRef.current === runId) {
          showToast('Screenshot Failed', '#f43f5e');
        }
      }
    } catch {
      if (captureRunRef.current === runId) {
        showToast('Screenshot Failed', '#f43f5e');
      }
    } finally {
      if (captureRunRef.current === runId) {
        setSnappingMode(false);
      }
    }
  };

  return (
    <div
      data-ui-context-hud="true"
      className="fixed inset-0 z-[2147483647] cursor-crosshair touch-none bg-black/15"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        updateDrag({
          startX: e.clientX,
          startY: e.clientY,
          currentX: e.clientX,
          currentY: e.clientY,
        });
      }}
      onPointerMove={(e) => {
        const current = dragRef.current;
        if (!current) return;
        updateDrag({ ...current, currentX: e.clientX, currentY: e.clientY });
      }}
      onPointerUp={() => void handlePointerUp()}
      onPointerCancel={() => updateDrag(null)}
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
