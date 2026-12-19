import { useEffect, useState } from 'react';
import { useInspectorStore } from '@/store/inspector-store';
import { measureDistancesToParent, type DistanceGuide } from '@/core/analyzers/distance-measure';
import { isExtensionElement } from '@/utils/dom';

/**
 * Renders a zero-jank, pointer-events-none box-model overlay (margin, padding, element).
 */
export function HighlighterOverlay() {
  const isActive = useInspectorStore((s) => s.isActive);
  const isLocked = useInspectorStore((s) => s.isLocked);
  const showGrid = useInspectorStore((s) => s.showGrid);
  const showRerenders = useInspectorStore((s) => s.showRerenders);
  const rect = useInspectorStore((s) => s.hoveredRect);
  const selectedElement = useInspectorStore((s) => s.selectedElement);
  const context = useInspectorStore((s) => s.context);
  const [guides, setGuides] = useState<DistanceGuide[]>([]);
  const [flashes, setFlashes] = useState<{ id: number; rect: DOMRect }[]>([]);

  useEffect(() => {
    if (!isActive || !showRerenders) {
      setFlashes([]);
      return;
    }
    let nextId = 1;
    const observer = new MutationObserver((mutations) => {
      const rects: { id: number; rect: DOMRect }[] = [];
      for (const m of mutations) {
        const target = m.target instanceof Element ? m.target : m.target.parentElement;
        if (!target || isExtensionElement(target)) continue;
        const r = target.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          rects.push({ id: nextId++, rect: r });
        }
        if (rects.length >= 6) break;
      }
      if (rects.length > 0) {
        setFlashes((prev) => [...prev.slice(-10), ...rects]);
        setTimeout(() => {
          const ids = new Set(rects.map((x) => x.id));
          setFlashes((prev) => prev.filter((x) => !ids.has(x.id)));
        }, 350);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [isActive, showRerenders]);

  useEffect(() => {
    if (!isActive || !isLocked || !selectedElement) {
      setGuides([]);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Alt') setGuides(measureDistancesToParent(selectedElement));
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Alt') setGuides([]);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      setGuides([]);
    };
  }, [isActive, isLocked, selectedElement]);

  if (!isActive || !rect) return null;

  const borderColor = isLocked ? 'border-emerald-400' : 'border-indigo-400';
  const bgColor = isLocked ? 'bg-emerald-500/10' : 'bg-indigo-500/10';
  const m = context?.margin;
  const p = context?.padding;

  return (
    <>
      {/* 8px Baseline Grid Overlay */}
      {showGrid && (
        <div
          className="pointer-events-none fixed inset-0 z-[2147483644]"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(99, 102, 241, 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(99, 102, 241, 0.08) 1px, transparent 1px)',
            backgroundSize: '8px 8px',
          }}
        />
      )}

      {/* Margin Overlay */}
      {m && (m.top > 0 || m.right > 0 || m.bottom > 0 || m.left > 0) && (
        <div
          className="pointer-events-none fixed left-0 top-0 z-[2147483645] border border-dashed border-amber-400/50 bg-amber-500/10 transition-transform duration-75 ease-out"
          style={{
            width: `${rect.width + m.left + m.right}px`,
            height: `${rect.height + m.top + m.bottom}px`,
            transform: `translate3d(${rect.left - m.left}px, ${rect.top - m.top}px, 0)`,
          }}
        />
      )}

      {/* Element + Padding Overlay */}
      <div
        className={`pointer-events-none fixed left-0 top-0 z-[2147483646] border-[1.5px] ${borderColor} ${bgColor} transition-transform duration-75 ease-out`}
        style={{
          width: `${rect.width}px`,
          height: `${rect.height}px`,
          transform: `translate3d(${rect.left}px, ${rect.top}px, 0)`,
          boxShadow: p
            ? `inset ${p.left}px ${p.top}px 0 0 rgba(16, 185, 129, 0.14), inset -${p.right}px -${p.bottom}px 0 0 rgba(16, 185, 129, 0.14)`
            : undefined,
        }}
      />

      {/* Re-render Flash Overlays */}
      {flashes.map((f) => (
        <div
          key={f.id}
          className="pointer-events-none fixed left-0 top-0 z-[2147483645] border border-emerald-400/80 bg-emerald-400/10"
          style={{
            width: `${f.rect.width}px`,
            height: `${f.rect.height}px`,
            transform: `translate3d(${f.rect.left}px, ${f.rect.top}px, 0)`,
          }}
        />
      ))}

      {/* Alt-Measure Redlines */}
      {guides.map((g, i) => (
        <div
          key={i}
          className="pointer-events-none fixed left-0 top-0 z-[2147483646]"
          style={{
            width: g.axis === 'x' ? `${g.distance}px` : '1px',
            height: g.axis === 'y' ? `${g.distance}px` : '1px',
            backgroundColor: '#f43f5e',
            transform: `translate3d(${g.x1}px, ${g.y1}px, 0)`,
          }}
        >
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded bg-rose-500 px-1 py-0.5 font-mono text-[9px] font-semibold text-white">
            {g.distance}
          </span>
        </div>
      ))}
    </>
  );
}
