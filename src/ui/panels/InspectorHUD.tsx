import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Box,
  Camera,
  Check,
  CircleHelp,
  Copy,
  Crosshair,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  LayoutGrid,
  Lock,
  MessageSquarePlus,
  MousePointer2,
  Pipette,
  RotateCcw,
  ScanSearch,
  StickyNote,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { useInspectorStore, type IdeProtocol } from '@/store/inspector-store';
import { clampToViewport, copyTextToClipboard, resolveAnnotationElement } from '@/utils/dom';
import { sanitizeFilePath, sanitizeLineNumber } from '@/utils/metadata';
import { formatAnnotationsPrompt, formatPxWithRem, isMeaningfulComponentName, toColorInputHex, type PromptFormat } from '@/utils/formatters';
import { CopyButton } from '@/ui/components/CopyButton';
import { BoxModelDiagram } from '@/ui/components/BoxModelDiagram';
import { runPageAudit, type PageAuditResult } from '@/core/analyzers/page-audit';
import { buildCodeLocator } from '@/core/analyzers/code-locator';
import { toTailwindClasses } from '@/core/exporters/tailwind-mapper';
import { captureElementScreenshot, downloadPngDataUrl, hideExtensionHost, restoreExtensionHost } from '@/utils/screenshot';

type HudTab = 'inspect' | 'layout' | 'audit' | 'review';

const TABS: {
  id: HudTab;
  label: string;
  icon: typeof MousePointer2;
  hint: string;
}[] = [
  {
    id: 'inspect',
    label: 'Element',
    icon: MousePointer2,
    hint: 'Font, colors, size and source for the selected element.',
  },
  {
    id: 'review',
    label: 'Notes',
    icon: StickyNote,
    hint: 'Numbered feedback notes you can copy as a ready-to-send prompt.',
  },
  {
    id: 'layout',
    label: 'Spacing',
    icon: Box,
    hint: 'Box model, spacing and layout values for the selected element.',
  },
  {
    id: 'audit',
    label: 'Page scan',
    icon: ScanSearch,
    hint: 'Every font, text size, color and SVG used on this page.',
  },
];

const FORMAT_LABELS: Record<PromptFormat, string> = {
  agent: 'AI prompt',
  concise: 'Short',
  json: 'JSON',
};

function IconButton({
  label,
  active,
  tone,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  tone?: 'good';
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={active}
      data-active={active ? 'true' : undefined}
      data-tone={tone}
      className="ui-icon-btn"
    >
      {children}
    </button>
  );
}

function getBreakpoint(width: number): string {
  if (width >= 1536) return '2xl';
  if (width >= 1280) return 'xl';
  if (width >= 1024) return 'lg';
  if (width >= 768) return 'md';
  if (width >= 640) return 'sm';
  return 'xs';
}

function stepCssValue(raw: string, fallback: string, delta: number): string | null {
  const parse = (value: string) => {
    const match = value.trim().match(/^(-?\d*\.?\d+)([a-z%]+)?$/i);
    if (!match) return null;
    return { num: parseFloat(match[1]), unit: match[2] ?? 'px' };
  };
  const base = parse(raw) ?? parse(fallback);
  if (!base) return null;
  const step = /^(rem|em)$/i.test(base.unit) ? 0.125 : 1;
  const next = Math.max(0, base.num + delta * step);
  return `${Math.round(next * 1000) / 1000}${base.unit}`;
}

const DEFAULT_HUD_WIDTH = 460;
const HUD_HEIGHT = 480;

interface InlineStyleSnapshot {
  value: string;
  priority: string;
}

function snapshotInlineStyle(el: HTMLElement, prop: string): InlineStyleSnapshot {
  return {
    value: el.style.getPropertyValue(prop),
    priority: el.style.getPropertyPriority(prop),
  };
}

function restoreInlineStyle(el: HTMLElement, prop: string, snapshot: InlineStyleSnapshot): void {
  if (snapshot.value) el.style.setProperty(prop, snapshot.value, snapshot.priority);
  else el.style.removeProperty(prop);
}

export function InspectorHUD() {
  const isActive = useInspectorStore((s) => s.isActive);
  const isSnappingMode = useInspectorStore((s) => s.isSnappingMode);
  const isLocked = useInspectorStore((s) => s.isLocked);
  const ideProtocol = useInspectorStore((s) => s.ideProtocol);
  const context = useInspectorStore((s) => s.context);
  const selectedElement = useInspectorStore((s) => s.selectedElement);
  const hudPosition = useInspectorStore((s) => s.hudPosition);
  const setHudPosition = useInspectorStore((s) => s.setHudPosition);
  const setActive = useInspectorStore((s) => s.setActive);
  const setLocked = useInspectorStore((s) => s.setLocked);
  const setIdeProtocol = useInspectorStore((s) => s.setIdeProtocol);
  const mode = useInspectorStore((s) => s.mode);
  const setMode = useInspectorStore((s) => s.setMode);
  const annotations = useInspectorStore((s) => s.annotations);
  const activeAnnotationId = useInspectorStore((s) => s.activeAnnotationId);
  const setActiveAnnotationId = useInspectorStore((s) => s.setActiveAnnotationId);
  const updateAnnotation = useInspectorStore((s) => s.updateAnnotation);
  const removeAnnotation = useInspectorStore((s) => s.removeAnnotation);
  const clearAnnotations = useInspectorStore((s) => s.clearAnnotations);
  const reselectAnnotationId = useInspectorStore((s) => s.reselectAnnotationId);
  const setReselectAnnotationId = useInspectorStore((s) => s.setReselectAnnotationId);
  const [promptFormat, setPromptFormat] = useState<PromptFormat>('agent');
  const [copiedImageId, setCopiedImageId] = useState<string | null>(null);
  const setColorPickerActive = useInspectorStore((s) => s.setColorPickerActive);
  const isSelectPaused = useInspectorStore((s) => s.isSelectPaused);
  const setSelectPaused = useInspectorStore((s) => s.setSelectPaused);
  const showGrid = useInspectorStore((s) => s.showGrid);
  const toggleGrid = useInspectorStore((s) => s.toggleGrid);
  const gridColor = useInspectorStore((s) => s.gridColor);
  const setGridColor = useInspectorStore((s) => s.setGridColor);
  const showToast = useInspectorStore((s) => s.showToast);

  const dragOffset = useRef<{ x: number; y: number } | null>(null);
  const resizeStart = useRef<{ x: number; width: number } | null>(null);
  const asideRef = useRef<HTMLElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const hudHeightRef = useRef(HUD_HEIGHT);
  const editableTextNodesRef = useRef<{ node: Text; original: string }[]>([]);
  const originalInlineRef = useRef<{
    fontSize: InlineStyleSnapshot;
    padding: InlineStyleSnapshot;
    color: InlineStyleSnapshot;
  }>({
    fontSize: { value: '', priority: '' },
    padding: { value: '', priority: '' },
    color: { value: '', priority: '' },
  });
  const [hudWidth, setHudWidth] = useState(DEFAULT_HUD_WIDTH);
  const [showHelp, setShowHelp] = useState(false);
  const [isHudHidden, setIsHudHidden] = useState(false);
  const [tweaks, setTweaks] = useState<{ fontSize?: string; padding?: string; color?: string }>({});
  const [liveTexts, setLiveTexts] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<HudTab>('inspect');
  const [auditResult, setAuditResult] = useState<PageAuditResult | null>(null);
  const pageRevision = useInspectorStore((s) => s.pageRevision);
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  const [pickedColor, setPickedColor] = useState<string | null>(null);

  const handleEyedropper = async () => {
    const EyeDropperCtor = (window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper;
    if (!EyeDropperCtor) {
      showToast('Color picker is not supported in this browser', '#fb7185');
      return;
    }
    setColorPickerActive(true);
    hideExtensionHost();
    try {
      const result = await new EyeDropperCtor().open();
      setPickedColor(result.sRGBHex);
      const copied = await copyTextToClipboard(result.sRGBHex);
      showToast(copied ? `Copied ${result.sRGBHex}` : `Picked ${result.sRGBHex} (copy failed)`, result.sRGBHex);
    } catch {
      // User cancelled eyedropper
    } finally {
      restoreExtensionHost();
      setColorPickerActive(false);
      setTimeout(() => setPickedColor(null), 2000);
    }
  };

  const handleCaptureScreenshot = async () => {
    if (!selectedElement || !context) return;
    const ok = await captureElementScreenshot(selectedElement, context.tag);
    showToast(ok ? 'PNG saved to Downloads/UI-Context-Inspector' : 'Screenshot failed', ok ? '#58d68d' : '#fb7185');
  };

  const copyValue = async (value: string, label = 'Value') => {
    const ok = await copyTextToClipboard(value);
    showToast(ok ? `Copied ${label}` : 'Copy failed', value.startsWith('#') || value.startsWith('rgb') ? value : undefined);
  };

  useEffect(() => {
    const onResize = () => {
      const { hudPosition: pos, setHudPosition: updatePos } = useInspectorStore.getState();
      setViewportWidth(window.innerWidth);
      setHudWidth((w) => {
        const nextW = Math.min(w, Math.max(320, window.innerWidth - 24));
        updatePos(clampToViewport(pos.x, pos.y, nextW, hudHeightRef.current));
        return nextW;
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Always start a tab at the top so content is never hidden above the scroll area.
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [activeTab, showHelp]);

  // Keep the whole panel inside the viewport as its height changes (e.g. Notes tab).
  useEffect(() => {
    if (!isActive || isSnappingMode || isHudHidden) return;
    const el = asideRef.current;
    if (!el) return;
    const keepInView = () => {
      const rect = el.getBoundingClientRect();
      if (rect.height > 0) hudHeightRef.current = rect.height;
      const state = useInspectorStore.getState();
      const pos = state.hudPosition;
      const maxX = Math.max(8, window.innerWidth - rect.width - 8);
      const maxY = Math.max(8, window.innerHeight - rect.height - 8);
      if (pos.x > maxX || pos.y > maxY) {
        state.setHudPosition({ x: Math.min(pos.x, maxX), y: Math.min(pos.y, maxY) });
      }
    };
    keepInView();
    const observer = new ResizeObserver(keepInView);
    observer.observe(el);
    window.addEventListener('resize', keepInView);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', keepInView);
    };
  }, [isActive, isSnappingMode, isHudHidden, activeTab, annotations.length]);

  useEffect(() => {
    if (!isActive) {
      setIsHudHidden(false);
      setAuditResult(null);
    }
  }, [isActive]);

  useEffect(() => {
    setAuditResult(null);
  }, [pageRevision]);

  useEffect(() => {
    setTweaks({});
    const el = selectedElement;
    if (el instanceof HTMLElement) {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const nodes: { node: Text; original: string }[] = [];
      let n = walker.nextNode();
      while (n && nodes.length < 8) {
        if (n.textContent && n.textContent.trim().length > 0) {
          nodes.push({ node: n as Text, original: n.textContent });
        }
        n = walker.nextNode();
      }
      editableTextNodesRef.current = nodes;
      originalInlineRef.current = {
        fontSize: snapshotInlineStyle(el, 'font-size'),
        padding: snapshotInlineStyle(el, 'padding'),
        color: snapshotInlineStyle(el, 'color'),
      };
      const originalInline = originalInlineRef.current;
      setLiveTexts(nodes.map((item) => item.original));

      // Restore live edits when selection changes or the HUD unmounts.
      return () => {
        for (const item of nodes) {
          try {
            if (item.node.isConnected) item.node.textContent = item.original;
          } catch {
            // Ignore detached/read-only text nodes.
          }
        }
        if (el.isConnected) {
          restoreInlineStyle(el, 'font-size', originalInline.fontSize);
          restoreInlineStyle(el, 'padding', originalInline.padding);
          restoreInlineStyle(el, 'color', originalInline.color);
        }
        if (editableTextNodesRef.current === nodes) {
          editableTextNodesRef.current = [];
        }
      };
    } else {
      editableTextNodesRef.current = [];
      originalInlineRef.current = {
        fontSize: { value: '', priority: '' },
        padding: { value: '', priority: '' },
        color: { value: '', priority: '' },
      };
      setLiveTexts([]);
    }
  }, [selectedElement]);

  if (!isActive || isSnappingMode) return null;

  if (isHudHidden) {
    return (
      <div
        onPointerDown={(e) => {
          dragOffset.current = {
            x: e.clientX - hudPosition.x,
            y: e.clientY - hudPosition.y,
          };
          e.currentTarget.dataset.moved = 'false';
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dragOffset.current) return;
          const nextX = e.clientX - dragOffset.current.x;
          const nextY = e.clientY - dragOffset.current.y;
          if (Math.hypot(nextX - hudPosition.x, nextY - hudPosition.y) > 4) {
            e.currentTarget.dataset.moved = 'true';
          }
          const next = clampToViewport(nextX, nextY, 140, 36);
          setHudPosition(next);
        }}
        onPointerUp={(e) => {
          const moved = e.currentTarget.dataset.moved === 'true';
          dragOffset.current = null;
          if (!moved) {
            setHudPosition(
              clampToViewport(
                hudPosition.x,
                hudPosition.y,
                Math.min(hudWidth, window.innerWidth - 24),
                hudHeightRef.current
              )
            );
            setIsHudHidden(false);
          }
        }}
        onPointerCancel={() => {
          dragOffset.current = null;
        }}
        style={{
          transform: `translate3d(${hudPosition.x}px, ${hudPosition.y}px, 0)`,
        }}
        className="pointer-events-auto fixed left-0 top-0 z-[2147483647] flex cursor-grab touch-none select-none items-center gap-2 rounded-full border border-line bg-panel/95 py-1.5 pl-2 pr-3 font-sans text-[11px] font-medium text-ink shadow-[0_12px_32px_-8px_rgba(0,0,0,0.7)] backdrop-blur-xl transition-colors hover:border-line-strong active:cursor-grabbing"
        title="Drag to move · Click to show the inspector"
      >
        <span className="flex h-5 w-5 items-center justify-center rounded-md bg-accent/15 text-accent" aria-hidden="true">
          <Crosshair className="h-3 w-3" />
        </span>
        <Eye className="h-3.5 w-3.5 text-ink-2" />
        <span>Show inspector</span>
      </div>
    );
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.target instanceof Element && e.target.closest('button, a, input, textarea, select')) {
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
      hudHeightRef.current
    );
    setHudPosition(next);
  };

  const handlePointerUp = () => {
    dragOffset.current = null;
  };

  const handleResizePointerUp = () => {
    resizeStart.current = null;
  };

  const handleResetDocument = () => {
    if (annotations.length > 0 && !window.confirm('Clear all notes on this page?')) return;
    clearAnnotations();
  };

  const safeSourcePath = context?.filePath ? sanitizeFilePath(context.filePath) : undefined;
  const safeLineNumber =
    safeSourcePath && context?.lineNumber ? sanitizeLineNumber(context.lineNumber) : undefined;
  const ideFsPath =
    safeSourcePath && !/^(webpack|vite):\/\//i.test(safeSourcePath)
      ? safeSourcePath.replace(/^file:\/\//i, '').replace(/\\/g, '/')
      : null;
  const ideHref = ideFsPath
    ? (() => {
        const absolutePath = ideFsPath.startsWith('/') ? ideFsPath : `/${ideFsPath}`;
        return `${ideProtocol}://file${encodeURI(absolutePath)}${safeLineNumber ? `:${safeLineNumber}` : ''}`;
      })()
    : null;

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

  const activeTabMeta = TABS.find((t) => t.id === activeTab) ?? TABS[0];

  return (
    <aside
      ref={asideRef}
      className="ui-hud fixed left-0 top-0 z-[2147483647] flex max-w-[calc(100vw-24px)] select-none flex-col overflow-hidden rounded-2xl border border-line bg-panel/95 font-sans text-[12px] leading-normal text-ink shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05),0_24px_56px_-16px_rgba(0,0,0,0.8)] backdrop-blur-xl"
      style={{
        width: `${hudWidth}px`,
        maxHeight: `calc(100vh - ${Math.max(8, hudPosition.y)}px - 8px)`,
        transform: `translate3d(${hudPosition.x}px, ${hudPosition.y}px, 0)`,
      }}
    >
      {/* Draggable header */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="flex shrink-0 cursor-grab touch-none items-center justify-between gap-1 border-b border-line px-3 py-2 active:cursor-grabbing"
      >
        <div className="flex min-w-0 items-center gap-2" title="UI Context Inspector">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] bg-gradient-to-br from-accent/30 to-accent/5 text-accent-strong ring-1 ring-accent/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
            <Crosshair className="h-3.5 w-3.5" />
          </span>
          <span className="shrink-0 rounded-md border border-line bg-white/[0.04] px-1.5 py-0.5 font-mono text-[9.5px] text-ink-2">
            {getBreakpoint(viewportWidth)} · {viewportWidth}px
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <IconButton
            label={showHelp ? 'Close guide' : 'How to use · Feature guide'}
            active={showHelp}
            onClick={() => setShowHelp((v) => !v)}
          >
            <CircleHelp className="h-3.5 w-3.5" />
          </IconButton>
          <span className="mx-0.5 h-4 w-px shrink-0 bg-line" aria-hidden="true" />
          <IconButton
            label={showGrid ? 'Hide layout grid' : 'Show layout grid (12 / 8 / 4 columns)'}
            active={showGrid}
            onClick={toggleGrid}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
          </IconButton>
          <IconButton
            label={pickedColor ? `Copied ${pickedColor}` : 'Pick a color from the page'}
            active={Boolean(pickedColor)}
            onClick={() => void handleEyedropper()}
          >
            <Pipette className="h-3.5 w-3.5" />
          </IconButton>
          <IconButton
            label={isSelectPaused ? 'Resume picking elements (Alt+P)' : 'Pause picking to browse the page (Alt+P)'}
            active={!isSelectPaused}
            onClick={() => {
              const next = !isSelectPaused;
              setSelectPaused(next);
              if (next && isLocked) {
                setLocked(false);
              }
            }}
          >
            <MousePointer2 className="h-3.5 w-3.5" />
          </IconButton>
          <span className="mx-0.5 h-4 w-px shrink-0 bg-line" aria-hidden="true" />
          <IconButton
            label={isLocked ? 'Unlock selection (Esc)' : 'Lock the hovered element'}
            active={isLocked}
            tone="good"
            onClick={() => setLocked(!isLocked)}
          >
            {isLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
          </IconButton>
          <IconButton label="Collapse panel" onClick={() => setIsHudHidden(true)}>
            <EyeOff className="h-3.5 w-3.5" />
          </IconButton>
          <IconButton label="Close inspector (Esc)" onClick={() => setActive(false)}>
            <X className="h-3.5 w-3.5" />
          </IconButton>
        </div>
      </div>

      {/* Tabs */}
      <div className="shrink-0 px-2 pb-1.5 pt-2">
        <div className="flex items-center gap-0.5 rounded-xl border border-line bg-black/25 p-0.5">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActiveTab = activeTab === tab.id && !showHelp;
            const count = tab.id === 'review' ? annotations.length : 0;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={isActiveTab ? 'page' : undefined}
                onClick={() => {
                  setActiveTab(tab.id);
                  setShowHelp(false);
                }}
                className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[10px] px-1 py-1.5 text-[11px] font-medium transition-all duration-150 ${
                  isActiveTab
                    ? 'bg-raised text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_4px_12px_rgba(0,0,0,0.35)] ring-1 ring-line'
                    : 'text-ink-2 hover:bg-white/[0.04] hover:text-ink'
                }`}
                title={tab.label}
              >
                <Icon className={`h-3.5 w-3.5 shrink-0 transition-colors ${isActiveTab ? 'text-accent' : 'text-ink-3'}`} />
                <span className="truncate">{tab.label}</span>
                {count > 0 && (
                  <span className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-accent/20 px-1 text-[9px] font-semibold tabular-nums text-accent-strong">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Context bar: plain-language description + add note */}
      <div className="flex shrink-0 items-center justify-between gap-2 bg-gradient-to-b from-white/[0.03] to-transparent px-3 py-2">
        <p className="flex min-w-0 items-start gap-1.5 text-[11px] leading-snug text-ink-2">
          <span className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent/70" aria-hidden="true" />
          <span className="min-w-0">{showHelp ? 'Quick guide to every tool and shortcut.' : activeTabMeta.hint}</span>
        </p>
        <button
          type="button"
          onClick={() => {
            setShowHelp(false);
            setMode(mode === 'annotate' ? 'inspect' : 'annotate');
          }}
          title={mode === 'annotate' ? 'Stop adding notes' : 'Add a note · or Shift+Click any element'}
          aria-pressed={mode === 'annotate'}
          className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
            mode === 'annotate'
              ? 'border-accent/45 bg-accent/15 text-accent-strong'
              : 'border-line bg-white/[0.04] text-ink-2 hover:border-line-strong hover:text-ink'
          }`}
        >
          <MessageSquarePlus className="h-3.5 w-3.5" />
          <span>{mode === 'annotate' ? 'Adding notes' : 'Add note'}</span>
        </button>
      </div>

      {showGrid && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line bg-white/[0.02] px-3 py-1.5">
          <span className="ui-label flex items-center gap-1.5">
            <LayoutGrid className="h-3 w-3 text-accent" />
            Grid color
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setGridColor(null)}
              title="Auto contrast — adapts to any background"
              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                gridColor === null
                  ? 'border-accent/45 bg-accent/15 text-accent-strong'
                  : 'border-line bg-white/[0.03] text-ink-2 hover:text-ink'
              }`}
            >
              Auto
            </button>
            {['#7fb2ff', '#ffffff', '#0b0b0d', '#fb7185', '#5bd98f', '#f2c14e'].map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => setGridColor(color)}
                title={`Grid color ${color}`}
                aria-label={`Grid color ${color}`}
                className={`h-4 w-4 rounded-full ring-1 transition-transform hover:scale-110 ${
                  gridColor === color ? 'ring-2 ring-ink ring-offset-1 ring-offset-panel' : 'ring-line-strong'
                }`}
                style={{ backgroundColor: color }}
              />
            ))}
            <label
              className="relative flex h-5 w-5 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-line bg-well text-ink-2 transition-colors hover:border-line-strong hover:text-ink"
              title="Pick a custom grid color"
            >
              <Pipette className="h-2.5 w-2.5" />
              <input
                type="color"
                value={gridColor ?? '#7fb2ff'}
                onChange={(e) => setGridColor(e.target.value)}
                aria-label="Pick a custom grid color"
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </label>
          </div>
        </div>
      )}

      {/* Body */}
      <div ref={bodyRef} className="ui-scroll-body min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 py-3">
        {showHelp ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[13px] font-semibold tracking-tight text-ink">How to use UI Context</div>
                <div className="text-[11px] text-ink-2">Inspect any element on a page, then copy or save what you need.</div>
              </div>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line bg-white/[0.04] px-2 py-1 text-[11px] text-ink-2 hover:text-ink"
              >
                <ArrowLeft className="h-3 w-3" />
                Back
              </button>
            </div>

            <div className="ui-surface space-y-2.5 p-3">
              <div className="ui-label">What each tab shows</div>
              {[
                ['Element', 'Font, size, colors, spacing, contrast, classes and the source file of the selected element.'],
                ['Spacing', 'A visual box-model diagram plus computed layout properties.'],
                ['Page scan', 'Lists every font, text size, color and SVG used on the page. SVGs can be downloaded.'],
                ['Notes', 'Numbered feedback notes with screenshots. Copy them as a prompt for a developer or AI tool.'],
              ].map(([title, body]) => (
                <div key={title} className="text-[11px] leading-relaxed">
                  <span className="font-semibold text-ink">{title}</span>
                  <span className="text-ink-2"> — {body}</span>
                </div>
              ))}
            </div>

            <div className="ui-surface space-y-2.5 p-3">
              <div className="ui-label">Tools in the header</div>
              {[
                ['Layout grid', 'Overlay a 12 / 8 / 4 column responsive grid.'],
                ['Pick a color', 'Use the browser eyedropper and copy the hex value.'],
                ['Pause picking', 'Stop selecting elements so you can scroll and click the page normally.'],
                ['Lock selection', 'Keep the current element selected while you move around.'],
                ['Collapse panel', 'Shrink the panel to a small pill; click it again to reopen.'],
              ].map(([title, body]) => (
                <div key={title} className="text-[11px] leading-relaxed">
                  <span className="font-semibold text-ink">{title}</span>
                  <span className="text-ink-2"> — {body}</span>
                </div>
              ))}
            </div>

            <div className="ui-surface space-y-2 p-3">
              <div className="ui-label">Shortcuts</div>
              {[
                ['Alt + I', 'Open or close the inspector'],
                ['Alt + P', 'Pause or resume picking'],
                ['Click', 'Lock or unlock the hovered element'],
                ['↑ / ↓', 'Move to parent or child while locked'],
                ['Alt', 'Hold to measure distance to the parent'],
                ['Shift + Click', 'Add a note to any element'],
                ['Esc', 'Unlock, cancel or close'],
              ].map(([keys, action]) => (
                <div key={keys} className="flex items-center justify-between gap-3 text-[11px]">
                  <span className="text-ink-2">{action}</span>
                  <kbd className="ui-kbd shrink-0">{keys}</kbd>
                </div>
              ))}
            </div>
          </div>
        ) : activeTab === 'review' ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center rounded-lg border border-line bg-raised p-0.5">
                {(['agent', 'concise', 'json'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setPromptFormat(fmt)}
                    className={`rounded-md px-2 py-1 text-[10px] font-medium transition-colors ${
                      promptFormat === fmt
                        ? 'bg-white/[0.09] text-ink'
                        : 'text-ink-3 hover:text-ink-2'
                    }`}
                    title={`Copy notes as ${FORMAT_LABELS[fmt]}`}
                  >
                    {FORMAT_LABELS[fmt]}
                  </button>
                ))}
              </div>
              {annotations.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <CopyButton
                    label="Copy prompt"
                    text={formatAnnotationsPrompt(annotations, { format: promptFormat })}
                  />
                  <button
                    type="button"
                    onClick={handleResetDocument}
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-bad/15 hover:text-bad"
                    title="Clear all notes on this page"
                    aria-label="Clear all notes on this page"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            {annotations.length > 0 && (
              <pre className="max-h-28 overflow-auto rounded-xl border border-line bg-canvas/70 p-2.5 font-mono text-[10px] leading-relaxed text-ink-2">
                {formatAnnotationsPrompt(annotations, { format: promptFormat })}
              </pre>
            )}

            {annotations.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line-strong bg-white/[0.02] px-4 py-6 text-center">
                <span className="mx-auto mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-accent/12 text-accent">
                  <StickyNote className="h-4 w-4" />
                </span>
                <div className="text-[12px] font-medium text-ink">No notes yet</div>
                <p className="mx-auto mt-1 max-w-[260px] text-[11px] leading-relaxed text-ink-2">
                  Click <span className="font-medium text-ink">Add note</span>, or{' '}
                  <kbd className="ui-kbd">Shift</kbd> + click any element to write feedback. Copy all notes
                  as a ready-to-send prompt.
                </p>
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
                        const el = resolveAnnotationElement(ann);
                        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }}
                      className={`cursor-pointer rounded-xl border p-2.5 transition-colors ${
                        isSelected
                          ? 'border-accent/45 bg-accent/[0.07]'
                          : 'border-line bg-raised hover:border-line-strong'
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/15 text-[10px] font-semibold tabular-nums text-accent-strong">
                            {ann.index}
                          </span>
                          <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-ink-2">
                            {ann.intent}
                          </span>
                          {ann.priority && (
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${
                                ann.priority === 'blocking'
                                  ? 'bg-bad/15 text-bad'
                                  : ann.priority === 'major'
                                  ? 'bg-warn/15 text-warn'
                                  : 'bg-white/[0.06] text-ink-2'
                              }`}
                            >
                              {ann.priority}
                            </span>
                          )}
                          <span className="truncate font-mono text-[10px] text-ink-2">{label}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setReselectAnnotationId(
                                reselectAnnotationId === ann.id ? null : ann.id
                              );
                            }}
                            className={`rounded-md p-1 transition-colors ${
                              reselectAnnotationId === ann.id
                                ? 'bg-accent/20 text-accent-strong'
                                : 'text-ink-3 hover:bg-white/[0.07] hover:text-ink'
                            }`}
                            title={
                              reselectAnnotationId === ann.id
                                ? 'Click any element on the page to attach this note'
                                : 'Move this note to another element'
                            }
                            aria-label="Move this note to another element"
                          >
                            <Crosshair className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeAnnotation(ann.id);
                            }}
                            className="rounded-md p-1 text-ink-3 transition-colors hover:bg-white/[0.07] hover:text-bad"
                            title="Delete note"
                            aria-label="Delete note"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      <textarea
                        value={ann.comment}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => updateAnnotation(ann.id, { comment: e.target.value })}
                        rows={2}
                        aria-label={`Note ${ann.index}`}
                        placeholder="Write your note…"
                        className="w-full resize-none rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-[11px] leading-relaxed text-ink placeholder:text-ink-3 focus:border-accent/60 focus:outline-none"
                      />
                      {ann.screenshotDataUrl && (
                        <div className="group relative mt-2 overflow-hidden rounded-lg border border-line bg-canvas">
                          <img
                            src={ann.screenshotDataUrl}
                            alt={`Screenshot for note ${ann.index}`}
                            className="max-h-28 w-full object-contain"
                          />
                          <div className="absolute right-1.5 top-1.5 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async (e) => {
                                e.stopPropagation();
                                if (!ann.screenshotDataUrl) return;
                                try {
                                  const res = await fetch(ann.screenshotDataUrl);
                                  const blob = await res.blob();
                                  const ClipboardItemCtor = (
                                    window as unknown as {
                                      ClipboardItem?: typeof ClipboardItem;
                                    }
                                  ).ClipboardItem;
                                  if (!navigator.clipboard?.write || !ClipboardItemCtor) {
                                    throw new Error('Image clipboard not supported');
                                  }
                                  await navigator.clipboard.write([
                                    new ClipboardItemCtor({ 'image/png': blob }),
                                  ]);
                                  setCopiedImageId(ann.id);
                                  showToast('Image copied');
                                  setTimeout(() => setCopiedImageId(null), 1500);
                                } catch {
                                  showToast('Could not copy image', '#fb7185');
                                }
                              }}
                              className="flex items-center gap-1 rounded-md border border-line bg-panel/90 px-1.5 py-0.5 text-[10px] text-ink shadow-sm backdrop-blur hover:bg-well"
                              title="Copy screenshot to clipboard"
                            >
                              {copiedImageId === ann.id ? (
                                <Check className="h-2.5 w-2.5 text-good" />
                              ) : (
                                <Copy className="h-2.5 w-2.5" />
                              )}
                              <span>{copiedImageId === ann.id ? 'Copied' : 'Copy'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!ann.screenshotDataUrl) return;
                                void downloadPngDataUrl(
                                  ann.screenshotDataUrl,
                                  `ui-context-snap-${ann.index}.png`
                                ).then((ok) =>
                                  showToast(
                                    ok ? 'PNG saved to Downloads/UI-Context-Inspector' : 'Download failed',
                                    ok ? '#58d68d' : '#fb7185'
                                  )
                                );
                              }}
                              className="rounded-md border border-line bg-panel/90 p-1 text-ink shadow-sm backdrop-blur hover:bg-well"
                              title="Download screenshot as PNG"
                              aria-label="Download screenshot as PNG"
                            >
                              <Download className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeTab === 'audit' ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] leading-snug text-ink-2">
                Results appear below. Nothing leaves your browser.
              </p>
              <button
                type="button"
                onClick={() => setAuditResult(runPageAudit())}
                className="shrink-0 rounded-lg bg-accent px-3 py-1.5 text-[11px] font-semibold text-canvas transition-colors hover:bg-accent-strong active:scale-[0.98]"
              >
                {auditResult ? 'Scan again' : 'Scan page'}
              </button>
            </div>
            {auditResult && (
              <>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    ['DOM nodes', auditResult.totalNodes],
                    ['Fonts', auditResult.fonts.length],
                    ['Colors', auditResult.colors.length],
                  ].map(([label, count]) => (
                    <div key={String(label)} className="ui-surface px-2.5 py-2">
                      <div className="ui-label truncate">{label}</div>
                      <div className="mt-0.5 font-mono text-[15px] font-semibold tabular-nums text-ink">
                        {count}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="ui-surface space-y-3 p-3">
                  <div>
                    <div className="ui-label mb-1.5">Fonts — click to copy</div>
                    <div className="flex flex-wrap gap-1">
                      {auditResult.fonts.map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => void copyValue(f, 'font family')}
                          title={`Copy ${f}`}
                          className="ui-chip-btn"
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="ui-label mb-1.5">Text sizes — click to copy</div>
                    <div className="flex flex-wrap gap-1 font-mono">
                      {auditResult.fontSizes.map((size) => (
                        <button
                          key={size}
                          type="button"
                          onClick={() => void copyValue(size, 'font size')}
                          title={`Copy ${size}`}
                          className="ui-chip-btn tabular-nums"
                        >
                          {size}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="ui-label mb-1.5">Colors — click to copy</div>
                    <div className="flex flex-wrap gap-1.5">
                      {auditResult.colors.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => void copyValue(c, 'color')}
                          title={`Copy ${c}`}
                          aria-label={`Copy color ${c}`}
                          className="h-6 w-6 rounded-lg ring-1 ring-line-strong transition-transform hover:scale-110 active:scale-95"
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>
                  {auditResult.loadedFonts.length > 0 && (
                    <div>
                      <div className="ui-label mb-1.5">Loaded @font-face ({auditResult.loadedFonts.length})</div>
                      <div className="flex flex-wrap gap-1">
                        {auditResult.loadedFonts.map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => void copyValue(f, 'font file')}
                            title={`Copy ${f}`}
                            className="ui-chip-btn"
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {auditResult.svgs.length > 0 && (
                    <div>
                      <div className="ui-label mb-1.5">SVG graphics — click to download ({auditResult.svgs.length})</div>
                      <div className="flex flex-wrap gap-1">
                        {auditResult.svgs.map((svg, svgIndex) => (
                          <button
                            key={`${svg.id}-${svgIndex}`}
                            type="button"
                            onClick={() => {
                              const blob = new Blob([svg.markup], { type: 'image/svg+xml' });
                              const url = URL.createObjectURL(blob);
                              const safeId =
                                (svg.id || 'asset')
                                  .replace(/[^a-zA-Z0-9._-]/g, '-')
                                  .slice(0, 80) || 'asset';
                              const a = document.createElement('a');
                              a.href = url;
                              a.download = `${safeId}.svg`;
                              a.rel = 'noopener';
                              (document.body ?? document.documentElement).appendChild(a);
                              a.click();
                              a.remove();
                              setTimeout(() => URL.revokeObjectURL(url), 1000);
                            }}
                            className="ui-chip-btn font-mono"
                            title={`Download ${svg.id}.svg`}
                          >
                            <Download className="h-2.5 w-2.5 text-accent" />
                            {svg.id}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
            {!auditResult && (
              <div className="rounded-xl border border-dashed border-line-strong bg-white/[0.02] px-4 py-6 text-center">
                <span className="mx-auto mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-accent/12 text-accent">
                  <ScanSearch className="h-4 w-4" />
                </span>
                <div className="text-[12px] font-medium text-ink">Scan this page</div>
                <p className="mx-auto mt-1 max-w-[260px] text-[11px] leading-relaxed text-ink-2">
                  Find every font family, text size, color and SVG graphic used on the page.
                </p>
              </div>
            )}
          </div>
        ) : !context ? (
          <div className="rounded-xl border border-dashed border-line-strong bg-white/[0.02] px-4 py-8 text-center">
            <span className="mx-auto mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-accent/12 text-accent">
              <MousePointer2 className="h-4 w-4" />
            </span>
            <div className="text-[12px] font-medium text-ink">Hover over any element</div>
            <p className="mx-auto mt-1 max-w-[260px] text-[11px] leading-relaxed text-ink-2">
              Move your pointer over the page to preview it, then click to lock the selection.
            </p>
          </div>
        ) : activeTab === 'layout' ? (
          <div className="space-y-3">
            <BoxModelDiagram
              width={context.width}
              height={context.height}
              margin={context.margin}
              border={context.layoutStyles.border}
              padding={context.padding}
            />
            <div>
              <div className="ui-label mb-1.5">Computed layout</div>
              <div className="ui-surface divide-y divide-line">
                {[
                  ['display', context.layoutStyles.display, true],
                  ['position', context.layoutStyles.position, false],
                  ['z-index', context.layoutStyles.zIndex, false],
                  ['overflow', context.layoutStyles.overflow, false],
                  ['border radius', context.layoutStyles.borderRadius, false],
                  ...(context.layoutStyles.flexDirection
                    ? [['flex direction', context.layoutStyles.flexDirection, false]]
                    : []),
                  ...(context.layoutStyles.flexWrap
                    ? [['flex wrap', context.layoutStyles.flexWrap, false]]
                    : []),
                  ...(context.layoutStyles.gap && context.layoutStyles.gap !== 'normal'
                    ? [['gap', context.layoutStyles.gap, false]]
                    : []),
                  ...(context.layoutStyles.justifyContent
                    ? [
                        [
                          'justify / align',
                          `${context.layoutStyles.justifyContent} / ${context.layoutStyles.alignItems}`,
                          false,
                        ],
                      ]
                    : []),
                  ...(context.layoutStyles.gridTemplateColumns
                    ? [['grid columns', context.layoutStyles.gridTemplateColumns, false]]
                    : []),
                  ...(context.layoutStyles.boxShadow && context.layoutStyles.boxShadow !== 'none'
                    ? [['box shadow', context.layoutStyles.boxShadow, false]]
                    : []),
                  ...(context.layoutStyles.opacity && context.layoutStyles.opacity !== '1'
                    ? [['opacity', context.layoutStyles.opacity, false]]
                    : []),
                  ...(context.layoutStyles.transition
                    ? [['transition', context.layoutStyles.transition, false]]
                    : []),
                  ...(context.layoutStyles.animation
                    ? [['animation', context.layoutStyles.animation, false]]
                    : []),
                ].map(([label, value, highlight]) => (
                  <div key={String(label)} className="flex items-center justify-between gap-3 px-2.5 py-1.5 text-[11px]">
                    <span className="shrink-0 text-ink-2">{label}</span>
                    <span
                      className={`truncate font-mono ${highlight ? 'text-accent-strong' : 'text-ink'}`}
                      title={String(value)}
                    >
                      {value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="ui-label mb-1.5">Spacing values</div>
              <div className="ui-surface grid grid-cols-2 gap-x-3 gap-y-1.5 px-2.5 py-2 text-[11px]">
                <div className="col-span-2 flex justify-between">
                  <span className="text-ink-2">Margin</span>
                  <span className="font-mono tabular-nums text-ink">
                    {context.margin.top} {context.margin.right} {context.margin.bottom} {context.margin.left}
                  </span>
                </div>
                <div className="col-span-2 flex justify-between">
                  <span className="text-ink-2">Padding</span>
                  <span className="font-mono tabular-nums text-ink">
                    {context.padding.top} {context.padding.right} {context.padding.bottom} {context.padding.left}
                  </span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="relative overflow-hidden rounded-xl border border-accent/20 bg-gradient-to-br from-accent/[0.13] via-white/[0.02] to-transparent p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-mono text-[14px] font-semibold tracking-tight text-ink">
                      &lt;{context.tag}&gt;
                      {context.id && <span className="text-accent-strong">#{context.id}</span>}
                    </span>
                    {isMeaningfulComponentName(context.componentName, context.filePath) && (
                      <span className="ui-hide-narrow shrink-0 truncate rounded-md bg-accent/15 px-1.5 py-0.5 font-mono text-[9.5px] text-accent-strong ring-1 ring-accent/25">
                        &lt;{context.componentName} /&gt;
                      </span>
                    )}
                  </div>
                  {context.breadcrumb.length > 1 && (
                    <div
                      className="mt-1 truncate font-mono text-[10px] text-ink-3"
                      title={context.breadcrumb.join(' › ')}
                    >
                      {context.breadcrumb.join(' › ')}
                    </div>
                  )}
                  {context.textSnippet && (
                    <div className="mt-1.5 truncate text-[11px] italic text-ink-2" title={context.textSnippet}>
                      “{context.textSnippet}”
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <span className="rounded-md border border-line bg-black/25 px-2 py-0.5 font-mono text-[10px] tabular-nums text-ink-2">
                    {context.width} × {context.height}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <div className="ui-label mb-1.5">Appearance</div>
              <div className="ui-surface grid grid-cols-2 gap-x-3 gap-y-2.5 p-3">
                <button
                  type="button"
                  onClick={() => void copyValue(context.fontFamily, 'font family')}
                  className="group min-w-0 rounded-lg text-left"
                  title="Click to copy font family"
                >
                  <div className="ui-label transition-colors group-hover:text-ink-2">Font</div>
                  <div className="truncate text-[11px] font-medium text-ink group-hover:text-accent-strong">
                    {context.fontFamily}
                  </div>
                </button>
                <div className="min-w-0">
                  <div className="ui-label">Size / weight</div>
                  <div className="truncate text-[11px] tabular-nums text-ink">
                    {formatPxWithRem(context.fontSize)} · {context.fontWeight}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void copyValue(context.color, 'text color')}
                  className="group min-w-0 rounded-lg text-left"
                  title="Click to copy text color"
                >
                  <div className="ui-label transition-colors group-hover:text-ink-2">Text color</div>
                  <div className="flex items-center gap-2 font-mono text-[11px] text-ink">
                    <span
                      className="inline-block h-4 w-4 shrink-0 rounded-md ring-1 ring-line-strong transition-transform group-hover:scale-110"
                      style={{ backgroundColor: context.color }}
                    />
                    <span className="truncate group-hover:text-accent-strong">{context.color}</span>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void copyValue(context.backgroundColor, 'background color')}
                  className="group min-w-0 rounded-lg text-left"
                  title="Click to copy background color"
                >
                  <div className="ui-label transition-colors group-hover:text-ink-2">Background</div>
                  <div className="flex items-center gap-2 font-mono text-[11px] text-ink">
                    <span
                      className="inline-block h-4 w-4 shrink-0 rounded-md ring-1 ring-line-strong transition-transform group-hover:scale-110"
                      style={{ backgroundColor: context.backgroundColor }}
                    />
                    <span className="truncate group-hover:text-accent-strong">{context.backgroundColor}</span>
                  </div>
                </button>
                <div className="col-span-2 min-w-0">
                  <div className="ui-label">Line height</div>
                  <div className="text-[11px] tabular-nums text-ink">{context.lineHeight}</div>
                </div>
                {context.cssTokens && context.cssTokens.length > 0 && (
                  <div className="col-span-2 flex flex-wrap items-center gap-1">
                    <span className="ui-label mr-1">Tokens</span>
                    {context.cssTokens.map((tok) => (
                      <button
                        key={tok}
                        type="button"
                        onClick={() => void copyValue(tok, 'token')}
                        title="Click to copy token name"
                        className="rounded-md bg-accent/10 px-1.5 py-0.5 font-mono text-[10px] text-accent-strong ring-1 ring-accent/20 transition-colors hover:bg-accent/20"
                      >
                        {tok}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {selectedElement && (() => {
              const meta = {
                framework: context.framework ?? 'dom',
                componentName: context.componentName,
                filePath: context.filePath,
                lineNumber: context.lineNumber,
              };
              let locator = buildCodeLocator(selectedElement, meta);
              let classesText = locator.classes.clean.join(' ') || locator.classes.raw;
              let isParent = false;

              if (!classesText) {
                let parent = selectedElement.parentElement;
                let depth = 0;
                while (parent && depth < 3) {
                  const parentLocator = buildCodeLocator(parent, meta);
                  const parentClasses = parentLocator.classes.clean.join(' ') || parentLocator.classes.raw;
                  if (parentClasses) {
                    classesText = parentClasses;
                    isParent = true;
                    break;
                  }
                  parent = parent.parentElement;
                  depth++;
                }
              }

              if (!classesText) return null;
              return (
                <div className="ui-surface flex items-center justify-between gap-2 px-2.5 py-1.5">
                  <div className="min-w-0">
                    <div className="ui-label">{isParent ? 'Parent classes' : 'Classes'}</div>
                    <div
                      className="truncate font-mono text-[10px] text-ink-2"
                      title={classesText}
                    >
                      {classesText}
                    </div>
                  </div>
                  <CopyButton text={classesText} label="Copy" />
                </div>
              );
            })()}

            {context.a11y.contrastRatio !== null && (
              <div className="ui-surface space-y-1 px-2.5 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="ui-label">WCAG contrast</span>
                  <div className="flex items-center gap-1.5 tabular-nums">
                    <span className="font-mono text-[11px] text-ink">{context.a11y.contrastRatio}:1</span>
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                        context.a11y.wcagAA
                          ? 'bg-good/15 text-good'
                          : 'bg-bad/15 text-bad'
                      }`}
                    >
                      {context.a11y.wcagAAA ? 'AAA' : context.a11y.wcagAA ? 'AA' : 'Fail'}
                    </span>
                  </div>
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className={`h-full rounded-full transition-[width] duration-300 ${
                      context.a11y.wcagAA ? 'bg-good' : 'bg-bad'
                    }`}
                    style={{
                      width: `${Math.min(100, Math.max(4, (context.a11y.contrastRatio / 21) * 100))}%`,
                    }}
                  />
                </div>
                {context.a11y.issues.length > 0 && (
                  <div className="text-[10px] leading-snug text-bad">{context.a11y.issues.join(' · ')}</div>
                )}
              </div>
            )}

            {context.layoutWarnings.length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-warn/25 bg-warn/[0.07] px-2.5 py-2">
                <div className="ui-label" data-tone="warn">Layout checks</div>
                {context.layoutWarnings.map((w) => (
                  <div key={w.id} className="flex items-start gap-1.5 text-[11px] leading-snug">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" />
                    <div className="text-ink-2">
                      <span className="font-medium text-ink">{w.title}:</span> {w.detail}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {context.assetInfo && (
              <div className="ui-surface flex items-center justify-between gap-2 px-2.5 py-2">
                <div className="min-w-0 text-[11px] text-ink-2">
                  <span className="font-semibold uppercase tracking-wide text-accent-strong">
                    {context.assetInfo.kind}
                  </span>
                  {context.assetInfo.kind === 'img' && (
                    <span className="ml-2 font-mono text-[10px] text-ink-3">
                      natural {context.assetInfo.naturalWidth}×{context.assetInfo.naturalHeight}
                    </span>
                  )}
                  {context.assetInfo.kind === 'svg' && context.assetInfo.viewBox && (
                    <span className="ml-2 font-mono text-[10px] text-ink-3">
                      viewBox {context.assetInfo.viewBox}
                    </span>
                  )}
                </div>
                {context.assetInfo.svgCode && (
                  <CopyButton text={context.assetInfo.svgCode} label="Copy SVG" />
                )}
              </div>
            )}

            {isLocked && selectedElement instanceof HTMLElement && (
              <div className="ui-surface space-y-2.5 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="ui-label" data-tone="accent">Preview edits</div>
                    <div className="text-[10px] text-ink-3">Temporary — copy the CSS or reset to restore.</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        restoreInlineStyle(
                          selectedElement,
                          'font-size',
                          originalInlineRef.current.fontSize
                        );
                        restoreInlineStyle(
                          selectedElement,
                          'padding',
                          originalInlineRef.current.padding
                        );
                        restoreInlineStyle(
                          selectedElement,
                          'color',
                          originalInlineRef.current.color
                        );
                        setTweaks({});
                        editableTextNodesRef.current.forEach((item) => {
                          if (item.node.isConnected) item.node.textContent = item.original;
                        });
                        setLiveTexts(editableTextNodesRef.current.map((item) => item.original));
                      }}
                      title="Reset changes on the page"
                      className="inline-flex h-7 items-center gap-1 rounded-lg px-1.5 text-[10px] text-ink-2 transition-colors hover:bg-white/[0.06] hover:text-ink"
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
                  <label className="min-w-0 space-y-1">
                    <span className="ui-label block">Font size</span>
                    <input
                      type="text"
                      placeholder={context.fontSize}
                      value={tweaks.fontSize ?? ''}
                      title="Any CSS value works (px, rem, em, %, clamp…). Use ↑/↓ to adjust."
                      onChange={(e) => {
                        const val = e.target.value;
                        setTweaks((t) => ({ ...t, fontSize: val }));
                        selectedElement.style.fontSize = val;
                      }}
                      onKeyDown={(e) => {
                        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
                        e.preventDefault();
                        e.stopPropagation();
                        const next = stepCssValue(
                          tweaks.fontSize ?? '',
                          context.fontSize,
                          e.key === 'ArrowUp' ? 1 : -1
                        );
                        if (!next) return;
                        setTweaks((t) => ({ ...t, fontSize: next }));
                        selectedElement.style.fontSize = next;
                      }}
                      className="h-8 w-full rounded-lg border border-line bg-canvas px-2.5 font-mono text-[11px] text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
                    />
                  </label>
                  <label className="min-w-0 space-y-1">
                    <span className="ui-label block">Padding</span>
                    <input
                      type="text"
                      placeholder={(() => {
                        const sides = [
                          `${context.padding.top}px`,
                          `${context.padding.right}px`,
                          `${context.padding.bottom}px`,
                          `${context.padding.left}px`,
                        ];
                        return sides.every((v) => v === sides[0]) ? sides[0] : sides.join(' ');
                      })()}
                      value={tweaks.padding ?? ''}
                      title="Any CSS value works (px, rem, %, 16px 24px…). Use ↑/↓ to adjust."
                      onChange={(e) => {
                        const val = e.target.value;
                        setTweaks((t) => ({ ...t, padding: val }));
                        selectedElement.style.padding = val;
                      }}
                      onKeyDown={(e) => {
                        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
                        e.preventDefault();
                        e.stopPropagation();
                        const next = stepCssValue(
                          tweaks.padding ?? '',
                          `${context.padding.top}px`,
                          e.key === 'ArrowUp' ? 1 : -1
                        );
                        if (!next) return;
                        setTweaks((t) => ({ ...t, padding: next }));
                        selectedElement.style.padding = next;
                      }}
                      className="h-8 w-full rounded-lg border border-line bg-canvas px-2.5 font-mono text-[11px] text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
                    />
                  </label>
                  <label className="min-w-0 space-y-1">
                    <span className="ui-label block">Text color</span>
                    <div className="flex h-8 w-full items-center gap-1 rounded-lg border border-line bg-canvas px-1 focus-within:border-line-strong">
                      <input
                        type="color"
                        value={
                          toColorInputHex(tweaks.color) ??
                          toColorInputHex(context.color) ??
                          '#ffffff'
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          setTweaks((t) => ({ ...t, color: val }));
                          selectedElement.style.color = val;
                        }}
                        className="h-5 w-5 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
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
                        className="h-full min-w-0 flex-1 bg-transparent px-0.5 font-mono text-[10px] text-ink placeholder:text-ink-3 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const EyeDropperCtor = (
                            window as unknown as {
                              EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
                            }
                          ).EyeDropper;
                          if (!EyeDropperCtor) {
                            showToast('Color picker is not supported in this browser', '#fb7185');
                            return;
                          }
                          setColorPickerActive(true);
                          hideExtensionHost();
                          try {
                            const result = await new EyeDropperCtor().open();
                            setTweaks((t) => ({ ...t, color: result.sRGBHex }));
                            selectedElement.style.color = result.sRGBHex;
                          } catch {
                            // User cancelled eyedropper
                          } finally {
                            restoreExtensionHost();
                            setColorPickerActive(false);
                          }
                        }}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-ink-2 transition-colors hover:bg-white/[0.08] hover:text-ink"
                        title="Pick a color from the page"
                        aria-label="Pick a color from the page"
                      >
                        <Pipette className="h-3 w-3" />
                      </button>
                    </div>
                  </label>
                </div>

                {liveTexts.length > 0 && (
                  <div className="space-y-1.5 pt-0.5">
                    <span className="ui-label block">Text ({liveTexts.length})</span>
                    <div className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
                      {liveTexts.map((txt, idx) => (
                        <textarea
                          key={idx}
                          rows={3}
                          value={txt}
                          aria-label={`Text ${idx + 1}`}
                          onKeyDown={(e) => e.stopPropagation()}
                          onKeyUp={(e) => e.stopPropagation()}
                          onKeyPress={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const val = e.target.value;
                            setLiveTexts((prev) => prev.map((t, i) => (i === idx ? val : t)));
                            const target = editableTextNodesRef.current[idx];
                            if (target) target.node.textContent = val;
                          }}
                          placeholder={`Text ${idx + 1}…`}
                          className="h-[64px] w-full resize-none overflow-y-auto rounded-lg border border-line bg-canvas px-2.5 py-2 text-[11px] leading-relaxed text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {(context.filePath || isMeaningfulComponentName(context.componentName)) && (
              <div className="ui-surface space-y-1.5 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="ui-label">Source</span>
                  {context.framework && (
                    <span className="rounded-md bg-accent/12 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-accent-strong">
                      {context.framework}
                    </span>
                  )}
                </div>
                {context.componentName && (
                  <div className="truncate font-mono text-[12px] font-medium text-ink">
                    {context.componentName}
                  </div>
                )}
                {context.filePath && (
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="min-w-0 truncate font-mono text-[10px] text-ink-2"
                      title={context.filePath}
                    >
                      {safeSourcePath ?? context.filePath}
                      {safeLineNumber ? `:${safeLineNumber}` : ''}
                    </span>
                    {ideHref && (
                      <div className="flex shrink-0 items-center gap-1">
                        <select
                          value={ideProtocol}
                          onChange={(e) => setIdeProtocol(e.target.value as IdeProtocol)}
                          title="Choose code editor"
                          aria-label="Choose code editor"
                          className="rounded-md border border-line bg-well px-1.5 py-0.5 text-[10px] text-ink-2 focus:outline-none"
                        >
                          <option value="vscode">VS Code</option>
                          <option value="cursor">Cursor</option>
                          <option value="windsurf">Windsurf</option>
                          <option value="zed">Zed</option>
                        </select>
                        <a
                          href={ideHref}
                          title={`Open file in ${ideProtocol}`}
                          className="inline-flex items-center gap-1 rounded-md bg-accent/15 px-2 py-1 text-[10px] font-medium text-accent-strong ring-1 ring-accent/30 transition-colors hover:bg-accent/25"
                        >
                          <span>Open</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {context.props && Object.keys(context.props).length > 0 && (
              <div className="ui-surface space-y-1.5 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="ui-label">Component props</span>
                  <span className="font-mono text-[9.5px] tabular-nums text-ink-3">
                    {Object.keys(context.props).length}
                  </span>
                </div>
                <div className="max-h-44 space-y-1 overflow-y-auto pr-1 font-mono text-[10px]">
                  {Object.entries(context.props).map(([k, v]) => (
                    <div
                      key={k}
                      className="flex items-start justify-between gap-3 rounded-md px-1.5 py-1 odd:bg-white/[0.025]"
                    >
                      <span className="shrink-0 text-ink-3">{k}</span>
                      <span className="min-w-0 break-all text-right text-ink-2" title={v}>
                        {v}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Sticky action bar for the Element tab */}
      {!showHelp && activeTab === 'inspect' && context && (
        <div className="shrink-0 space-y-2 border-t border-line bg-panel px-3 py-2.5">
          <div className="grid grid-cols-4 gap-1.5">
            <CopyButton
              className="w-full justify-center"
              label="CSS"
              text={[
                `font-family: ${context.fontFamily};`,
                `font-size: ${tweaks.fontSize || context.fontSize};`,
                `font-weight: ${context.fontWeight};`,
                `line-height: ${context.lineHeight};`,
                `color: ${tweaks.color || context.color};`,
                `background-color: ${context.backgroundColor};`,
                tweaks.padding
                  ? `padding: ${tweaks.padding};`
                  : `padding: ${context.padding.top}px ${context.padding.right}px ${context.padding.bottom}px ${context.padding.left}px;`,
                `margin: ${context.margin.top}px ${context.margin.right}px ${context.margin.bottom}px ${context.margin.left}px;`,
                `border-radius: ${context.layoutStyles.borderRadius};`,
              ].join('\n')}
            />
            <CopyButton className="w-full justify-center" text={toTailwindClasses(context)} label="Tailwind" />
            <CopyButton className="w-full justify-center" text={exportMarkdown} label="Summary" />
            <button
              type="button"
              onClick={() => void handleCaptureScreenshot()}
              title="Save a cropped PNG of the selected element"
              className="inline-flex h-7 items-center justify-center gap-1.5 rounded-lg bg-accent px-2 text-[11px] font-semibold text-canvas shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] transition-all hover:bg-accent-strong active:scale-[0.98]"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>PNG</span>
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-[10px] text-ink-3">
            {isLocked ? (
              <>
                <span className="inline-flex items-center gap-1">
                  <kbd className="ui-kbd">↑</kbd>
                  <kbd className="ui-kbd">↓</kbd>
                  walk tree
                </span>
                <span>·</span>
                <span>
                  Hold <kbd className="ui-kbd">Alt</kbd> to measure
                </span>
                <span>·</span>
                <span>
                  <kbd className="ui-kbd">Esc</kbd> unlock
                </span>
              </>
            ) : (
              <>
                <span>
                  <kbd className="ui-kbd">Click</kbd> lock
                </span>
                <span>·</span>
                <span>
                  <kbd className="ui-kbd">Shift</kbd> + <kbd className="ui-kbd">Click</kbd> add note
                </span>
              </>
            )}
          </div>
        </div>
      )}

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
          const nextW = Math.min(maxW, Math.max(340, resizeStart.current.width + delta));
          setHudWidth(nextW);
          setHudPosition(clampToViewport(hudPosition.x, hudPosition.y, nextW, HUD_HEIGHT));
        }}
        onPointerUp={handleResizePointerUp}
        onPointerCancel={handleResizePointerUp}
        title="Drag to resize width"
        aria-label="Drag to resize width"
        className="absolute bottom-0 right-0 h-3.5 w-3.5 cursor-ew-resize touch-none opacity-40 transition-opacity hover:opacity-90"
        style={{
          background: 'linear-gradient(135deg, transparent 50%, rgba(168,168,176,0.6) 50%)',
        }}
      />
    </aside>
  );
}
