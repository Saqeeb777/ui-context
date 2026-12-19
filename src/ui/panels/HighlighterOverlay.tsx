import { useEffect, useState } from 'react';
import { useInspectorStore, type AnnotationIntent } from '@/store/inspector-store';
import { measureDistancesToParent, type DistanceGuide } from '@/core/analyzers/distance-measure';
import { isExtensionElement } from '@/utils/dom';

const INTENT_PIN_COLORS: Record<AnnotationIntent, string> = {
  fix: 'bg-red-500 border-red-300',
  layout: 'bg-blue-500 border-blue-300',
  style: 'bg-purple-500 border-purple-300',
  a11y: 'bg-amber-500 border-amber-300',
  copy: 'bg-emerald-500 border-emerald-300',
  remove: 'bg-zinc-600 border-zinc-300',
};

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
  const annotations = useInspectorStore((s) => s.annotations);
  const activeAnnotationId = useInspectorStore((s) => s.activeAnnotationId);
  const setActiveAnnotationId = useInspectorStore((s) => s.setActiveAnnotationId);
  const [guides, setGuides] = useState<DistanceGuide[]>([]);
  const [flashes, setFlashes] = useState<{ id: number; rect: DOMRect }[]>([]);
  const [, setScrollTick] = useState(0);

  useEffect(() => {
    if (!isActive || annotations.length === 0) return;
    let raf = 0;
    const onViewportChange = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setScrollTick((t) => t + 1));
    };
    window.addEventListener('scroll', onViewportChange, true);
    window.addEventListener('resize', onViewportChange);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onViewportChange, true);
      window.removeEventListener('resize', onViewportChange);
    };
  }, [isActive, annotations.length]);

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

      {/* Numbered Annotation Markers */}
      {isActive &&
        annotations.map((ann) => {
          const el = ann.elementRef?.deref() ?? (ann.fallbackSelector ? document.querySelector(ann.fallbackSelector) : null);
          if (!el) return null;
          const liveRect = el.getBoundingClientRect();
          if (liveRect.width === 0 && liveRect.height === 0) return null;
          const isSelected = activeAnnotationId === ann.id;
          return (
            <button
              key={ann.id}
              type="button"
              data-ui-context-hud="true"
              onClick={(e) => {
                e.stopPropagation();
                setActiveAnnotationId(isSelected ? null : ann.id);
              }}
              title={`#${ann.index} [${ann.intent.toUpperCase()}]: ${ann.comment}`}
              className={`pointer-events-auto absolute z-[2147483646] flex h-6 w-6 items-center justify-center rounded-full border-2 text-[11px] font-bold text-white shadow-lg transition-transform hover:scale-110 ${
                INTENT_PIN_COLORS[ann.intent]
              } ${isSelected ? 'ring-2 ring-white ring-offset-2 ring-offset-zinc-900 scale-110' : ''}`}
              style={{
                left: `${Math.max(4, liveRect.left + window.scrollX - 12)}px`,
                top: `${Math.max(4, liveRect.top + window.scrollY - 12)}px`,
              }}
            >
              {ann.index}
            </button>
          );
        })}

      {/* Hover Element Label Pill */}
      {isActive && rect && context && (
        <div
          className="pointer-events-none fixed z-[2147483646] flex max-w-[420px] items-center gap-2 rounded-xl border border-white/15 bg-zinc-950/90 px-3 py-1.5 text-zinc-100 shadow-[0_8px_30px_rgb(0,0,0,0.45)] ring-1 ring-white/5 backdrop-blur-xl transition-all duration-150 ease-out"
          style={{
            left: `${Math.max(8, Math.min(rect.left, window.innerWidth - 428))}px`,
            top: `${rect.top > 40 ? rect.top - 36 : rect.bottom + 8}px`,
          }}
        >
          <span className="shrink-0 rounded-md bg-indigo-500/20 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-300 ring-1 ring-indigo-400/25">
            {context.tag}
            {context.id ? `#${context.id}` : ''}
          </span>
          {context.textSnippet && (
            <span className="truncate text-[13px] font-medium tracking-tight text-zinc-100">
              “{context.textSnippet}”
            </span>
          )}
          <span className="shrink-0 rounded bg-white/5 px-1.5 py-0.5 font-mono text-[11px] text-zinc-400">
            {Math.round(rect.width)}×{Math.round(rect.height)}
          </span>
        </div>
      )}
    </>
  );
}
