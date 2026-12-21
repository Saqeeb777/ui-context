import { useEffect, useState } from 'react';
import { useInspectorStore, type AnnotationIntent } from '@/store/inspector-store';
import { measureDistancesToParent, type DistanceGuide } from '@/core/analyzers/distance-measure';
import { resolveAnnotationElement } from '@/utils/dom';

function hexToRgba(hex: string, alpha: number): string {
  const cleaned = hex.replace('#', '').trim();
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => c + c)
          .join('')
      : cleaned;
  if (!/^[0-9a-f]{6}$/i.test(full)) return `rgba(127, 178, 255, ${alpha})`;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const INTENT_PIN_STYLES: Record<AnnotationIntent, string> = {
  fix: 'bg-bad text-canvas',
  layout: 'bg-accent text-canvas',
  style: 'bg-[#c3a6ff] text-canvas',
  a11y: 'bg-warn text-canvas',
  copy: 'bg-good text-canvas',
  remove: 'bg-zinc-500 text-white',
};

/**
 * Renders a zero-jank, pointer-events-none box-model overlay (margin, padding, element).
 */
export function HighlighterOverlay() {
  const isActive = useInspectorStore((s) => s.isActive);
  const isLocked = useInspectorStore((s) => s.isLocked);
  const showGrid = useInspectorStore((s) => s.showGrid);
  const gridColor = useInspectorStore((s) => s.gridColor);
  const rect = useInspectorStore((s) => s.hoveredRect);
  const isColorPickerActive = useInspectorStore((s) => s.isColorPickerActive);
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const selectedElement = useInspectorStore((s) => s.selectedElement);
  const context = useInspectorStore((s) => s.context);
  const annotations = useInspectorStore((s) => s.annotations);
  const activeAnnotationId = useInspectorStore((s) => s.activeAnnotationId);
  const setActiveAnnotationId = useInspectorStore((s) => s.setActiveAnnotationId);
  const [guides, setGuides] = useState<DistanceGuide[]>([]);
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

  if (!isActive || isColorPickerActive) return null;

  const borderColor = isLocked ? 'border-good' : 'border-accent';
  const bgColor = isLocked ? 'bg-good/10' : 'bg-accent/10';
  const m = context?.margin;
  const p = context?.padding;

  return (
    <>
      {/* Responsive Column Grid Overlay (12 / 8 / 4) */}
      {showGrid && (() => {
        const vw = viewportWidth;
        const cols = vw >= 1024 ? 12 : vw >= 768 ? 8 : 4;
        const gutter = vw >= 768 ? 24 : 16;
        const margin = vw >= 1024 ? 32 : vw >= 768 ? 24 : 16;
        return (
          <>
            <div
              className="pointer-events-none fixed inset-0 flex justify-center"
              style={{
                zIndex: 2147483644,
                paddingLeft: `${margin}px`,
                paddingRight: `${margin}px`,
              }}
            >
              {/* Dual-tone lines: dark outer + light inner line stay visible on any background. */}
              <div
                className="grid h-full w-full max-w-[1440px]"
                style={{
                  gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                  gap: `${gutter}px`,
                }}
              >
                {Array.from({ length: cols }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-full"
                    style={
                      gridColor
                        ? {
                            backgroundColor: hexToRgba(gridColor, 0.08),
                            borderLeft: `1px solid ${hexToRgba(gridColor, 0.65)}`,
                            borderRight: `1px solid ${hexToRgba(gridColor, 0.65)}`,
                            boxShadow:
                              'inset 1px 0 0 rgba(255,255,255,0.25), inset -1px 0 0 rgba(255,255,255,0.25)',
                          }
                        : {
                            backgroundColor: 'rgba(127,127,127,0.055)',
                            borderLeft: '1px solid rgba(0,0,0,0.32)',
                            borderRight: '1px solid rgba(0,0,0,0.32)',
                            boxShadow:
                              'inset 1px 0 0 rgba(255,255,255,0.42), inset -1px 0 0 rgba(255,255,255,0.42)',
                          }
                    }
                  />
                ))}
              </div>
            </div>
            <div
              className="pointer-events-none fixed bottom-3 left-3 z-[2147483644] rounded-full border border-line bg-panel/95 px-3 py-1 font-mono text-[10px] font-medium text-ink shadow-[0_12px_32px_-8px_rgba(0,0,0,0.7)] backdrop-blur-md"
            >
              <span
                className="mr-1.5 inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: gridColor ?? '#7fb2ff' }}
              />
              {cols}-column grid · {gutter}px gutter
            </div>
          </>
        );
      })()}

      {/* Margin Overlay */}
      {rect && m && (m.top > 0 || m.right > 0 || m.bottom > 0 || m.left > 0) && (
        <div
          className="pointer-events-none fixed left-0 top-0 z-[2147483645] border border-dashed border-warn/50 bg-warn/[0.06] transition-transform duration-75 ease-out"
          style={{
            width: `${rect.width + m.left + m.right}px`,
            height: `${rect.height + m.top + m.bottom}px`,
            transform: `translate3d(${rect.left - m.left}px, ${rect.top - m.top}px, 0)`,
          }}
        />
      )}

      {/* Element + Padding Overlay */}
      {rect && (
        <div
          className={`pointer-events-none fixed left-0 top-0 z-[2147483646] border-[1.5px] ${borderColor} ${bgColor} transition-transform duration-75 ease-out`}
          style={{
            width: `${rect.width}px`,
            height: `${rect.height}px`,
            transform: `translate3d(${rect.left}px, ${rect.top}px, 0)`,
            boxShadow: p
              ? `inset ${p.left}px ${p.top}px 0 0 rgba(138, 180, 255, 0.16), inset -${p.right}px -${p.bottom}px 0 0 rgba(138, 180, 255, 0.16)`
              : undefined,
          }}
        />
      )}

      {/* Alt-Measure Redlines */}
      {guides.map((g, i) => (
        <div
          key={i}
          className="pointer-events-none fixed left-0 top-0 z-[2147483646]"
          style={{
            width: g.axis === 'x' ? `${g.distance}px` : '1px',
            height: g.axis === 'y' ? `${g.distance}px` : '1px',
            backgroundColor: '#8ab4ff',
            transform: `translate3d(${g.x1}px, ${g.y1}px, 0)`,
          }}
        >
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-md bg-accent px-1 py-0.5 font-mono text-[9px] font-semibold text-canvas">
            {g.distance}
          </span>
        </div>
      ))}

      {/* Numbered Annotation Markers */}
      {isActive &&
        annotations.map((ann) => {
          const el = resolveAnnotationElement(ann);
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
              title={`Note ${ann.index} [${ann.intent.toUpperCase()}]: ${ann.comment}`}
              aria-label={`Note ${ann.index}: ${ann.comment}`}
              className={`pointer-events-auto fixed z-[2147483646] flex h-6 w-6 items-center justify-center rounded-full border-2 border-panel text-[11px] font-semibold shadow-[0_4px_12px_rgba(0,0,0,0.4)] transition-transform hover:scale-110 ${
                INTENT_PIN_STYLES[ann.intent]
              } ${isSelected ? 'scale-110 ring-2 ring-ink ring-offset-2 ring-offset-panel' : ''}`}
              style={{
                left: `${Math.max(4, liveRect.left - 12)}px`,
                top: `${Math.max(4, liveRect.top - 12)}px`,
              }}
            >
              {ann.index}
            </button>
          );
        })}

      {/* Hover Element Label Pill */}
      {isActive && rect && context && (
        <div
          className="pointer-events-none fixed z-[2147483646] flex max-w-[420px] items-center gap-2 rounded-xl border border-line bg-panel/95 px-2.5 py-1.5 font-sans text-ink shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05),0_12px_32px_-8px_rgba(0,0,0,0.65)] backdrop-blur-xl transition-all duration-150 ease-out"
          style={{
            left: `${Math.max(8, Math.min(rect.left, window.innerWidth - 428))}px`,
            top: `${Math.max(
              8,
              Math.min(
                rect.top > 40 ? rect.top - 36 : rect.bottom + 8,
                window.innerHeight - 44
              )
            )}px`,
          }}
        >
          <span className="shrink-0 rounded-md bg-accent/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-accent-strong ring-1 ring-accent/25">
            {context.tag}
            {context.id ? `#${context.id}` : ''}
          </span>
          {context.textSnippet && (
            <span className="truncate text-[12px] font-medium tracking-tight text-ink">
              “{context.textSnippet}”
            </span>
          )}
          <span className="shrink-0 rounded-md bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-ink-2">
            {Math.round(rect.width)}×{Math.round(rect.height)}
          </span>
        </div>
      )}

    </>
  );
}
