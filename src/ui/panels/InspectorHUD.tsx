import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Download, ExternalLink, GripHorizontal, Lock, MessageSquarePlus, Pipette, RotateCcw, Sliders, Trash2, Unlock, X } from 'lucide-react';
import { useInspectorStore, type IdeProtocol } from '@/store/inspector-store';
import { clampToViewport } from '@/utils/dom';
import { formatAnnotationsPrompt, formatPxWithRem, isMeaningfulComponentName, type PromptFormat } from '@/utils/formatters';
import { CopyButton } from '@/ui/components/CopyButton';
import { BoxModelDiagram } from '@/ui/components/BoxModelDiagram';
import { runPageAudit, type PageAuditResult } from '@/core/analyzers/page-audit';
import { toTailwindClasses } from '@/core/exporters/tailwind-mapper';
import { diffElementStyles } from '@/core/analyzers/style-diff';

type HudTab = 'inspect' | 'layout' | 'audit' | 'review';

function getBreakpoint(width: number): string {
  if (width >= 1536) return '2xl';
  if (width >= 1280) return 'xl';
  if (width >= 1024) return 'lg';
  if (width >= 768) return 'md';
  if (width >= 640) return 'sm';
  return 'xs';
}

const DEFAULT_HUD_WIDTH = 460;
const HUD_HEIGHT = 440;

export function InspectorHUD() {
  const isActive = useInspectorStore((s) => s.isActive);
  const isSnappingMode = useInspectorStore((s) => s.isSnappingMode);
  const isLocked = useInspectorStore((s) => s.isLocked);
  const context = useInspectorStore((s) => s.context);
  const selectedElement = useInspectorStore((s) => s.selectedElement);
  const pinnedContexts = useInspectorStore((s) => s.pinnedContexts);
  const ideProtocol = useInspectorStore((s) => s.ideProtocol);
  const hudPosition = useInspectorStore((s) => s.hudPosition);
  const setHudPosition = useInspectorStore((s) => s.setHudPosition);
  const setActive = useInspectorStore((s) => s.setActive);
  const setLocked = useInspectorStore((s) => s.setLocked);
  const mode = useInspectorStore((s) => s.mode);
  const setMode = useInspectorStore((s) => s.setMode);
  const annotations = useInspectorStore((s) => s.annotations);
  const activeAnnotationId = useInspectorStore((s) => s.activeAnnotationId);
  const setActiveAnnotationId = useInspectorStore((s) => s.setActiveAnnotationId);
  const updateAnnotation = useInspectorStore((s) => s.updateAnnotation);
  const removeAnnotation = useInspectorStore((s) => s.removeAnnotation);
  const clearAnnotations = useInspectorStore((s) => s.clearAnnotations);
  const [promptFormat, setPromptFormat] = useState<PromptFormat>('agent');
  const setIdeProtocol = useInspectorStore((s) => s.setIdeProtocol);
  const clearPinned = useInspectorStore((s) => s.clearPinned);

  const dragOffset = useRef<{ x: number; y: number } | null>(null);
  const resizeStart = useRef<{ x: number; width: number } | null>(null);
  const [hudWidth, setHudWidth] = useState(DEFAULT_HUD_WIDTH);
  const [showTweaker, setShowTweaker] = useState(false);
  const [tweaks, setTweaks] = useState<{ fontSize?: string; padding?: string; color?: string }>({});
  const [activeTab, setActiveTab] = useState<HudTab>('inspect');
  const [auditResult, setAuditResult] = useState<PageAuditResult | null>(null);
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  const [pickedColor, setPickedColor] = useState<string | null>(null);

  const handleEyedropper = async () => {
    const EyeDropperCtor = (window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper;
    if (!EyeDropperCtor) return;
    try {
      const result = await new EyeDropperCtor().open();
      setPickedColor(result.sRGBHex);
      await navigator.clipboard.writeText(result.sRGBHex);
      setTimeout(() => setPickedColor(null), 2000);
    } catch {
      // User cancelled eyedropper
    }
  };

  useEffect(() => {
    const onResize = () => {
      setViewportWidth(window.innerWidth);
      setHudWidth((w) => Math.min(w, Math.max(320, window.innerWidth - 24)));
      setHudPosition(clampToViewport(hudPosition.x, hudPosition.y, Math.min(hudWidth, window.innerWidth - 24), HUD_HEIGHT));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [hudPosition.x, hudPosition.y, hudWidth, setHudPosition]);

  useEffect(() => {
    setTweaks({});
  }, [selectedElement]);

  if (!isActive || isSnappingMode) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.target instanceof Element && e.target.closest('button, a, input')) {
      return;
    }
    dragOffset.current = {
      x: e.clientX - hudPosition.x,
      y: e.clientY - hudPosition.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOffset.current) return;
    const next = clampToViewport(
      e.clientX - dragOffset.current.x,
      e.clientY - dragOffset.current.y,
      Math.min(hudWidth, window.innerWidth - 24),
      HUD_HEIGHT
    );
    setHudPosition(next);
  };

  const handlePointerUp = () => {
    dragOffset.current = null;
  };

  const exportMarkdown = context
    ? [
        `### UI Context: \`<${context.tag}>\``,
        isMeaningfulComponentName(context.componentName, context.filePath)
          ? `- **Component:** \`${context.componentName}\` (${context.framework ?? 'dom'})`
          : null,
        context.filePath
          ? `- **Source:** \`${context.filePath}${context.lineNumber ? `:${context.lineNumber}` : ''}\``
          : null,
        context.id ? `- **ID:** \`#${context.id}\`` : null,
        context.classes.length ? `- **Classes:** \`${context.classes.join(' ')}\`` : null,
        `- **Size:** ${context.width}×${context.height}px`,
        `- **Selector:** \`${context.selector}\``,
        `- **Font:** ${context.fontFamily} | ${formatPxWithRem(context.fontSize)} | weight ${context.fontWeight} | line-height ${context.lineHeight}`,
        `- **Colors:** text \`${context.color}\` | bg \`${context.backgroundColor}\``,
        context.layoutWarnings.length
          ? `- **Layout Warnings:** ${context.layoutWarnings.map((w) => w.title).join('; ')}`
          : null,
      ]
        .filter(Boolean)
        .join('\n')
    : '';

  return (
    <aside
      className="fixed left-0 top-0 z-[2147483647] max-w-[calc(100vw-24px)] select-none overflow-hidden rounded-2xl border border-white/10 bg-zinc-950/92 text-xs text-zinc-100 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.75)] backdrop-blur-xl transition-shadow"
      style={{
        width: `${hudWidth}px`,
        transform: `translate3d(${hudPosition.x}px, ${hudPosition.y}px, 0)`,
      }}
    >
      {/* Draggable Header */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className="flex cursor-grab items-center justify-between border-b border-zinc-800 px-3 py-2 active:cursor-grabbing"
      >
        <div className="flex items-center gap-2 font-medium text-zinc-200">
          <GripHorizontal className="h-4 w-4 text-zinc-500" />
          <span></span>
          <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
            {getBreakpoint(viewportWidth)} · {viewportWidth}px
          </span>
          {isLocked && (
            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-300">
              Locked
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void handleEyedropper()}
            title={pickedColor ? `Copied ${pickedColor}` : 'Eyedropper Color Picker'}
            className={`rounded p-1 hover:bg-zinc-800 ${
              pickedColor ? 'text-emerald-400' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <Pipette className="h-3.5 w-3.5" />
          </button>
          {context && (
            <button
              type="button"
              onClick={() => setShowTweaker((v) => !v)}
              title="Live Style Tweaker"
              className={`rounded p-1 hover:bg-zinc-800 ${
                showTweaker ? 'text-indigo-400' : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Sliders className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setLocked(!isLocked)}
            title={isLocked ? 'Unlock selection (Esc)' : 'Lock selection'}
            className={`rounded p-1 hover:bg-zinc-800 ${
              isLocked ? 'bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-400/40' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            {isLocked ? <Lock className="h-3.5 w-3.5 text-emerald-400" /> : <Unlock className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setActive(false)}
            title="Close (Esc)"
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Tabs + Annotate Mode Toggle */}
      <div className="flex items-center gap-1 border-b border-white/10 bg-white/[0.02] p-1 text-[11px] font-medium">
        <div className="grid flex-1 grid-cols-4 gap-1">
          {(
            [
              ['inspect', 'Inspect'],
              ['layout', 'Layout'],
              ['audit', 'Audit'],
              ['review', `Review${annotations.length > 0 ? ` (${annotations.length})` : ''}`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`rounded-lg py-1.5 transition-all ${
                activeTab === id
                  ? 'bg-indigo-500/20 text-indigo-300 shadow-sm ring-1 ring-indigo-400/30'
                  : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setMode(mode === 'annotate' ? 'inspect' : 'annotate')}
          title={mode === 'annotate' ? 'Switch to Inspect mode' : 'Switch to Annotate mode (or Shift+Click)'}
          className={`flex items-center gap-1 rounded-lg px-2 py-1.5 transition-all ${
            mode === 'annotate'
              ? 'bg-rose-500/25 text-rose-300 ring-1 ring-rose-400/40'
              : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
          }`}
        >
          <MessageSquarePlus className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Body */}
      <div className="max-h-[calc(100vh-120px)] space-y-2.5 overflow-y-auto p-3.5">
        {activeTab === 'review' ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-lg bg-white/5 p-0.5 text-[10px]">
                {(['agent', 'concise', 'json'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setPromptFormat(fmt)}
                    className={`rounded-md px-2 py-1 capitalize transition ${
                      promptFormat === fmt
                        ? 'bg-indigo-500/30 text-indigo-200'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                {annotations.length > 0 && (
                  <>
                    <CopyButton
                      label="Copy Prompt"
                      text={formatAnnotationsPrompt(annotations, { format: promptFormat })}
                    />
                    <button
                      type="button"
                      onClick={clearAnnotations}
                      className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-zinc-400 hover:bg-rose-500/20 hover:text-rose-300"
                      title="Clear all annotations"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {annotations.length > 0 && (
              <pre className="max-h-28 overflow-auto rounded-xl border border-white/10 bg-black/40 p-2 font-mono text-[10px] leading-relaxed text-zinc-300">
                {formatAnnotationsPrompt(annotations, { format: promptFormat })}
              </pre>
            )}

            {annotations.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-5 text-center text-xs text-zinc-400">
                Click the <MessageSquarePlus className="mx-0.5 inline h-3.5 w-3.5 text-rose-300" /> button (or{' '}
                <kbd className="rounded bg-white/10 px-1 py-0.5 font-mono text-[10px] text-zinc-200">
                  Shift+Click
                </kbd>{' '}
                any element) to add numbered review notes.
              </div>
            ) : (
              <div className="space-y-2">
                {annotations.map((ann) => {
                  const isSelected = activeAnnotationId === ann.id;
                  const label = isMeaningfulComponentName(ann.context.componentName, ann.context.filePath)
                    ? `<${ann.context.componentName} />`
                    : `${ann.context.tag}${ann.context.id ? `#${ann.context.id}` : ''}${ann.context.textSnippet ? ` "${ann.context.textSnippet.slice(0, 28)}…"` : ''}`;
                  return (
                    <div
                      key={ann.id}
                      onClick={() => {
                        setActiveAnnotationId(ann.id);
                        const el = ann.elementRef?.deref() ?? (ann.fallbackSelector ? document.querySelector(ann.fallbackSelector) : null);
                        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }}
                      className={`cursor-pointer rounded-xl border p-2.5 transition ${
                        isSelected
                          ? 'border-indigo-400/50 bg-indigo-500/10'
                          : 'border-white/10 bg-white/[0.03] hover:border-white/20'
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-indigo-500/30 text-[10px] font-bold text-indigo-200">
                            {ann.index}
                          </span>
                          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-zinc-300">
                            {ann.intent}
                          </span>
                          <span className="truncate font-mono text-[11px] text-zinc-300">
                            {label}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeAnnotation(ann.id);
                          }}
                          className="rounded p-1 text-zinc-500 hover:bg-white/10 hover:text-rose-300"
                          title="Delete note"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                      <textarea
                        value={ann.comment}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => updateAnnotation(ann.id, { comment: e.target.value })}
                        rows={2}
                        className="w-full resize-none rounded-lg border border-white/10 bg-black/30 p-1.5 text-[11px] text-zinc-100 focus:border-indigo-400 focus:outline-none"
                      />
                      {ann.screenshotDataUrl && (
                        <div className="mt-1.5 overflow-hidden rounded-lg border border-white/10 bg-black/40">
                          <img
                            src={ann.screenshotDataUrl}
                            alt={`Annotation #${ann.index} snap`}
                            className="max-h-28 w-full object-contain"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeTab === 'audit' ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-zinc-400">
                Scan page fonts, sizes, colors &amp; DOM weight
              </span>
              <button
                type="button"
                onClick={() => setAuditResult(runPageAudit())}
                className="rounded-md bg-indigo-500/20 px-2.5 py-1 text-[11px] font-medium text-indigo-300 ring-1 ring-indigo-400/30 hover:bg-indigo-500/30"
              >
                Scan Page
              </button>
            </div>
            {auditResult && (
              <div className="space-y-2 rounded-lg bg-zinc-900/80 p-2.5 ring-1 ring-zinc-800">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-400">Total DOM Nodes</span>
                  <span className="font-mono tabular-nums text-zinc-200">
                    {auditResult.totalNodes}
                  </span>
                </div>
                <div>
                  <div className="mb-1 text-[10px] uppercase tracking-wider text-zinc-500">
                    Fonts ({auditResult.fonts.length})
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {auditResult.fonts.map((f) => (
                      <span key={f} className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-200">
                        {f}
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-1 text-[10px] uppercase tracking-wider text-zinc-500">
                    Font Sizes ({auditResult.fontSizes.length})
                  </div>
                  <div className="flex flex-wrap gap-1 font-mono">
                    {auditResult.fontSizes.map((s) => (
                      <span key={s} className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-1 text-[10px] uppercase tracking-wider text-zinc-500">
                    Colors ({auditResult.colors.length})
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {auditResult.colors.map((c) => (
                      <span
                        key={c}
                        title={c}
                        className="h-4 w-4 rounded-sm ring-1 ring-white/20"
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
                {auditResult.loadedFonts.length > 0 && (
                  <div>
                    <div className="mb-1 text-[10px] uppercase tracking-wider text-zinc-500">
                      Loaded @font-face ({auditResult.loadedFonts.length})
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {auditResult.loadedFonts.map((f) => (
                        <span key={f} className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300">
                          {f}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {auditResult.svgs.length > 0 && (
                  <div>
                    <div className="mb-1 text-[10px] uppercase tracking-wider text-zinc-500">
                      SVG Assets ({auditResult.svgs.length})
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {auditResult.svgs.map((svg) => (
                        <button
                          key={svg.id}
                          type="button"
                          onClick={() => {
                            const blob = new Blob([svg.markup], { type: 'image/svg+xml' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `${svg.id}.svg`;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                          className="inline-flex items-center gap-1 rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-200 hover:bg-zinc-700"
                        >
                          <Download className="h-2.5 w-2.5 text-indigo-300" />
                          {svg.id}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : !context ? (
          <p className="py-4 text-center text-zinc-400">
            Hover any element to inspect. Click to lock.
          </p>
        ) : activeTab === 'layout' ? (
          <div className="space-y-2.5">
            <BoxModelDiagram
              width={context.width}
              height={context.height}
              margin={context.margin}
              border={context.layoutStyles.border}
              padding={context.padding}
            />
            <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-zinc-900/80 p-2.5 text-[11px] ring-1 ring-zinc-800">
              <div>
                <span className="text-zinc-500">display:</span>{' '}
                <span className="font-mono text-indigo-300">{context.layoutStyles.display}</span>
              </div>
              <div>
                <span className="text-zinc-500">position:</span>{' '}
                <span className="font-mono text-zinc-200">{context.layoutStyles.position}</span>
              </div>
              <div>
                <span className="text-zinc-500">z-index:</span>{' '}
                <span className="font-mono text-zinc-200">{context.layoutStyles.zIndex}</span>
              </div>
              <div>
                <span className="text-zinc-500">overflow:</span>{' '}
                <span className="font-mono text-zinc-200">{context.layoutStyles.overflow}</span>
              </div>
              {context.layoutStyles.flexDirection && (
                <div>
                  <span className="text-zinc-500">direction:</span>{' '}
                  <span className="font-mono text-zinc-200">{context.layoutStyles.flexDirection}</span>
                </div>
              )}
              {context.layoutStyles.gap && context.layoutStyles.gap !== 'normal' && (
                <div>
                  <span className="text-zinc-500">gap:</span>{' '}
                  <span className="font-mono text-zinc-200">{context.layoutStyles.gap}</span>
                </div>
              )}
              {context.layoutStyles.justifyContent && (
                <div className="col-span-2 truncate">
                  <span className="text-zinc-500">justify / align:</span>{' '}
                  <span className="font-mono text-zinc-200">
                    {context.layoutStyles.justifyContent} / {context.layoutStyles.alignItems}
                  </span>
                </div>
              )}
              <div className="col-span-2 truncate">
                <span className="text-zinc-500">radius:</span>{' '}
                <span className="font-mono text-zinc-200">{context.layoutStyles.borderRadius}</span>
              </div>
              {context.layoutStyles.transition && (
                <div className="col-span-2 truncate">
                  <span className="text-zinc-500">transition:</span>{' '}
                  <span className="font-mono text-zinc-200">{context.layoutStyles.transition}</span>
                </div>
              )}
              {context.layoutStyles.animation && (
                <div className="col-span-2 truncate">
                  <span className="text-zinc-500">animation:</span>{' '}
                  <span className="font-mono text-zinc-200">{context.layoutStyles.animation}</span>
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="truncate font-mono text-sm font-semibold text-indigo-300">
                &lt;{context.tag}&gt;
                {context.id && <span className="text-amber-300">#{context.id}</span>}
              </div>
              <span className="tabular-nums text-[11px] text-zinc-400">
                {context.width}×{context.height}
              </span>
            </div>

            {context.breadcrumb.length > 1 && (
              <div className="truncate font-mono text-[10px] text-zinc-500">
                {context.breadcrumb.join(' › ')}
              </div>
            )}

            {(context.componentName || context.filePath) && (
              <div className="flex items-center justify-between gap-2 rounded-md bg-violet-500/10 px-2 py-1.5 ring-1 ring-violet-400/20">
                <div className="min-w-0">
                  {context.componentName && (
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-violet-500/20 px-1 py-0.2 text-[9px] font-semibold uppercase text-violet-300">
                        {context.framework}
                      </span>
                      <span className="truncate font-mono text-xs font-medium text-violet-200">
                        {context.componentName}
                      </span>
                    </div>
                  )}
                  {context.filePath && (
                    <div className="truncate font-mono text-[10px] text-zinc-400">
                      {context.filePath}
                      {context.lineNumber ? `:${context.lineNumber}` : ''}
                    </div>
                  )}
                </div>
                {context.filePath && (
                  <div className="flex shrink-0 items-center gap-1">
                    <select
                      value={ideProtocol}
                      onChange={(e) => setIdeProtocol(e.target.value as IdeProtocol)}
                      title="IDE Protocol"
                      className="rounded bg-zinc-900 px-1 py-0.5 text-[10px] text-zinc-300 ring-1 ring-zinc-700 focus:outline-none"
                    >
                      <option value="vscode">VS Code</option>
                      <option value="cursor">Cursor</option>
                      <option value="windsurf">Windsurf</option>
                      <option value="zed">Zed</option>
                    </select>
                    <a
                      href={`${ideProtocol}://file/${context.filePath}${context.lineNumber ? `:${context.lineNumber}` : ''}`}
                      title={`Open in ${ideProtocol}`}
                      className="rounded p-1 text-violet-300 hover:bg-violet-500/20"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                )}
              </div>
            )}

            {context.classes.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {context.classes.slice(0, 6).map((cls) => (
                  <span
                    key={cls}
                    className="rounded bg-zinc-800/90 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300"
                  >
                    .{cls}
                  </span>
                ))}
                {context.classes.length > 6 && (
                  <span className="text-[10px] text-zinc-500">
                    +{context.classes.length - 6} more
                  </span>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 rounded-lg bg-zinc-900/80 p-2.5 ring-1 ring-zinc-800">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-zinc-500">Font</div>
                <div className="truncate font-medium text-zinc-200">{context.fontFamily}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-zinc-500">Size / Weight</div>
                <div className="tabular-nums text-zinc-200">
                  {formatPxWithRem(context.fontSize)} · {context.fontWeight}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-zinc-500">Color</div>
                <div className="flex items-center gap-1.5 font-mono text-[11px] text-zinc-200">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-sm ring-1 ring-white/20"
                    style={{ backgroundColor: context.color }}
                  />
                  {context.color}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-zinc-500">Background</div>
                <div className="flex items-center gap-1.5 font-mono text-[11px] text-zinc-200">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-sm ring-1 ring-white/20"
                    style={{ backgroundColor: context.backgroundColor }}
                  />
                  {context.backgroundColor}
                </div>
              </div>
            </div>

            {context.cssTokens && context.cssTokens.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10px] text-zinc-500">Tokens:</span>
                {context.cssTokens.map((tok) => (
                  <span
                    key={tok}
                    className="rounded bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[10px] text-indigo-300 ring-1 ring-indigo-400/20"
                  >
                    {tok}
                  </span>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 rounded-md bg-zinc-900/70 px-2 py-1 ring-1 ring-zinc-800">
              <span className="truncate font-mono text-[10px] text-zinc-300" title={context.selector}>
                {context.selector}
              </span>
              <CopyButton text={context.selector} label="Selector" />
            </div>

            {context.a11y.contrastRatio !== null && (
              <div className="space-y-1 rounded-md bg-zinc-900/60 px-2 py-1 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">WCAG Contrast</span>
                  <div className="flex items-center gap-1.5 tabular-nums">
                    <span className="font-mono text-zinc-200">{context.a11y.contrastRatio}:1</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        context.a11y.wcagAA
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {context.a11y.wcagAAA ? 'AAA' : context.a11y.wcagAA ? 'AA' : 'Fail'}
                    </span>
                  </div>
                </div>
                {context.a11y.issues.length > 0 && (
                  <div className="text-[10px] text-rose-300">
                    {context.a11y.issues.join(' · ')}
                  </div>
                )}
              </div>
            )}

            {pinnedContexts.length > 0 && (
              <div className="rounded-md bg-zinc-900/80 p-2 ring-1 ring-zinc-800">
                <div className="mb-1 flex items-center justify-between text-[10px] uppercase tracking-wider text-zinc-500">
                  <span>Pinned ({pinnedContexts.length}/2)</span>
                  <button
                    type="button"
                    onClick={clearPinned}
                    className="text-zinc-400 hover:text-zinc-200"
                  >
                    Clear
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  {pinnedContexts.map((p, i) => (
                    <div key={i} className="rounded bg-zinc-950/70 p-1.5 font-mono">
                      <div className="truncate text-indigo-300">&lt;{p.tag}&gt;</div>
                      <div className="tabular-nums text-zinc-400">
                        {p.fontSize} · {p.width}×{p.height}
                      </div>
                    </div>
                  ))}
                </div>
                {pinnedContexts.length === 2 && (
                  <div className="mt-1.5 space-y-0.5 border-t border-zinc-800 pt-1.5 font-mono text-[10px]">
                    {diffElementStyles(pinnedContexts[0], pinnedContexts[1])
                      .slice(0, 4)
                      .map((d) => (
                        <div key={d.property} className="flex justify-between gap-2 truncate">
                          <span className="text-zinc-500">{d.property}:</span>
                          <span className="truncate text-amber-300">
                            {d.first} → {d.second}
                          </span>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            )}

            {context.layoutWarnings.length > 0 && (
              <div className="space-y-1 rounded-md bg-amber-500/10 p-2 ring-1 ring-amber-400/25">
                {context.layoutWarnings.map((w) => (
                  <div key={w.id} className="flex items-start gap-1.5 text-[11px] text-amber-200">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <div>
                      <span className="font-medium">{w.title}:</span>{' '}
                      <span className="text-amber-200/80">{w.detail}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {context.assetInfo && (
              <div className="flex items-center justify-between rounded-md bg-sky-500/10 px-2.5 py-1.5 ring-1 ring-sky-400/20">
                <div className="text-[11px] text-sky-200">
                  <span className="font-semibold uppercase">{context.assetInfo.kind}</span>
                  {context.assetInfo.kind === 'img' && (
                    <span className="ml-2 font-mono text-[10px] text-sky-300/80">
                      natural: {context.assetInfo.naturalWidth}×{context.assetInfo.naturalHeight}
                    </span>
                  )}
                  {context.assetInfo.kind === 'svg' && context.assetInfo.viewBox && (
                    <span className="ml-2 font-mono text-[10px] text-sky-300/80">
                      viewBox: {context.assetInfo.viewBox}
                    </span>
                  )}
                </div>
                {context.assetInfo.svgCode && (
                  <CopyButton text={context.assetInfo.svgCode} label="Copy SVG" />
                )}
              </div>
            )}

            {showTweaker && selectedElement instanceof HTMLElement && (
              <div className="space-y-1.5 rounded-md bg-zinc-900/90 p-2 ring-1 ring-indigo-500/30">
                <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-indigo-300">
                  <span>Live Style Tweaker</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        selectedElement.style.fontSize = '';
                        selectedElement.style.padding = '';
                        selectedElement.style.color = '';
                        setTweaks({});
                      }}
                      title="Reset inline styles"
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset
                    </button>
                    <CopyButton
                      label="Copy CSS"
                      text={Object.entries(tweaks)
                        .filter(([, v]) => v)
                        .map(([k, v]) => `${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}: ${v};`)
                        .join('\n')}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <label className="space-y-1">
                    <span className="block text-[10px] text-zinc-400">Font Size</span>
                    <input
                      type="text"
                      placeholder={context.fontSize}
                      value={tweaks.fontSize ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTweaks((t) => ({ ...t, fontSize: val }));
                        selectedElement.style.fontSize = val;
                      }}
                      className="w-full rounded bg-zinc-950 px-2 py-1 font-mono text-[10px] text-zinc-200 ring-1 ring-zinc-700 focus:outline-none focus:ring-indigo-400"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block text-[10px] text-zinc-400">Padding</span>
                    <input
                      type="text"
                      placeholder={`${context.padding.top}px`}
                      value={tweaks.padding ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTweaks((t) => ({ ...t, padding: val }));
                        selectedElement.style.padding = val;
                      }}
                      className="w-full rounded bg-zinc-950 px-2 py-1 font-mono text-[10px] text-zinc-200 ring-1 ring-zinc-700 focus:outline-none focus:ring-indigo-400"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block text-[10px] text-zinc-400">Text Color</span>
                    <div className="flex items-center gap-1">
                      <input
                        type="color"
                        value={tweaks.color?.startsWith('#') && tweaks.color.length === 7 ? tweaks.color : '#ffffff'}
                        onChange={(e) => {
                          const val = e.target.value;
                          setTweaks((t) => ({ ...t, color: val }));
                          selectedElement.style.color = val;
                        }}
                        className="h-6 w-6 shrink-0 cursor-pointer rounded border border-zinc-700 bg-transparent p-0"
                        title="Pick color"
                      />
                      <input
                        type="text"
                        placeholder={context.color}
                        value={tweaks.color ?? ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setTweaks((t) => ({ ...t, color: val }));
                          selectedElement.style.color = val;
                        }}
                        className="w-full rounded bg-zinc-950 px-2 py-1 font-mono text-[10px] text-zinc-200 ring-1 ring-zinc-700 focus:outline-none focus:ring-indigo-400"
                      />
                    </div>
                  </label>
                </div>
              </div>
            )}

            {context.props && (
              <div className="rounded-md bg-zinc-900/70 p-2 ring-1 ring-zinc-800">
                <div className="mb-1 text-[10px] uppercase tracking-wider text-violet-300">
                  Component Props
                </div>
                <div className="space-y-0.5 font-mono text-[10px]">
                  {Object.entries(context.props).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2 truncate">
                      <span className="text-zinc-400">{k}:</span>
                      <span className="truncate text-zinc-200">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2 border-t border-white/10 pt-2.5">
              <div className="flex items-center justify-end gap-1.5">
                <CopyButton
                  label="CSS"
                  text={[
                    `font-family: ${context.fontFamily};`,
                    `font-size: ${context.fontSize};`,
                    `font-weight: ${context.fontWeight};`,
                    `line-height: ${context.lineHeight};`,
                    `color: ${context.color};`,
                    `background-color: ${context.backgroundColor};`,
                    `padding: ${context.padding.top}px ${context.padding.right}px ${context.padding.bottom}px ${context.padding.left}px;`,
                    `margin: ${context.margin.top}px ${context.margin.right}px ${context.margin.bottom}px ${context.margin.left}px;`,
                    `border-radius: ${context.layoutStyles.borderRadius};`,
                  ].join('\n')}
                />
                <CopyButton text={toTailwindClasses(context)} label="Tailwind" />
                <CopyButton text={exportMarkdown} />
              </div>
              <div className="text-center text-[10px] text-zinc-500">
                {isLocked ? 'Locked · ↑/↓ tree · Alt measure · Esc unlock' : 'Click element to lock · Hover to inspect'}
              </div>
            </div>
          </>
        )}
      </div>
      {/* Bottom-right width resize handle */}
      <div
        onPointerDown={(e) => {
          e.stopPropagation();
          resizeStart.current = { x: e.clientX, width: hudWidth };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!resizeStart.current) return;
          const delta = e.clientX - resizeStart.current.x;
          const maxW = Math.min(720, window.innerWidth - 24);
          setHudWidth(Math.min(maxW, Math.max(340, resizeStart.current.width + delta)));
        }}
        onPointerUp={() => {
          resizeStart.current = null;
        }}
        title="Drag to resize width"
        className="absolute bottom-0 right-0 h-3.5 w-3.5 cursor-ew-resize opacity-40 hover:opacity-90"
        style={{
          background: 'linear-gradient(135deg, transparent 50%, rgba(161,161,170,0.6) 50%)',
        }}
      />
    </aside>
  );
}
