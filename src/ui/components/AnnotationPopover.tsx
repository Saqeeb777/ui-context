import { useEffect, useRef, useState } from 'react';
import { Camera, Check } from 'lucide-react';
import {
  useInspectorStore,
  type AnnotationIntent,
  type AnnotationPriority,
} from '@/store/inspector-store';
import { clampToViewport } from '@/utils/dom';
import { isMeaningfulComponentName } from '@/utils/formatters';

const INTENTS: { value: AnnotationIntent; label: string }[] = [
  { value: 'fix', label: 'Fix bug' },
  { value: 'layout', label: 'Layout' },
  { value: 'style', label: 'Style' },
  { value: 'a11y', label: 'Accessibility' },
  { value: 'copy', label: 'Content' },
  { value: 'remove', label: 'Remove' },
];

const PRIORITIES: { value: AnnotationPriority; label: string }[] = [
  { value: 'blocking', label: 'Blocking' },
  { value: 'major', label: 'Major' },
  { value: 'minor', label: 'Minor' },
];

const POPOVER_WIDTH = 320;
const POPOVER_HEIGHT = 250;

export function AnnotationPopover() {
  const isActive = useInspectorStore((s) => s.isActive);
  const isSnappingMode = useInspectorStore((s) => s.isSnappingMode);
  const setSnappingMode = useInspectorStore((s) => s.setSnappingMode);
  const pendingSnapDataUrl = useInspectorStore((s) => s.pendingSnapDataUrl);
  const setPendingSnapDataUrl = useInspectorStore((s) => s.setPendingSnapDataUrl);
  const pendingAnnotation = useInspectorStore((s) => s.pendingAnnotation);
  const setPendingAnnotation = useInspectorStore((s) => s.setPendingAnnotation);
  const addAnnotation = useInspectorStore((s) => s.addAnnotation);

  const [intent, setIntent] = useState<AnnotationIntent>('fix');
  const [priority, setPriority] = useState<AnnotationPriority>('major');
  const [comment, setComment] = useState('');
  const [screenshotDataUrl, setScreenshotDataUrl] = useState<string | undefined>(undefined);
  const [isSaving, setIsSaving] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const draftKey = pendingAnnotation
    ? pendingAnnotation.draftId ?? pendingAnnotation.element
    : null;

  useEffect(() => {
    if (!draftKey) return;
    setComment('');
    setIntent('fix');
    setPriority('major');
    setScreenshotDataUrl(undefined);
    const timer = setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
        textareaRef.current.focus();
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [draftKey]);

  useEffect(() => {
    if (pendingSnapDataUrl) {
      setScreenshotDataUrl(pendingSnapDataUrl);
      setPendingSnapDataUrl(null);
      setTimeout(() => textareaRef.current?.focus(), 0);
    }
  }, [pendingSnapDataUrl, setPendingSnapDataUrl]);

  if (!isActive || isSnappingMode || !pendingAnnotation) return null;

  const { rect, context, element, cursor } = pendingAnnotation;
  const estimatedHeight = POPOVER_HEIGHT + (screenshotDataUrl ? 128 : 0);
  const pos = clampToViewport(
    cursor ? cursor.x + 12 : rect.left,
    cursor ? cursor.y + 12 : rect.top + rect.height + 8,
    POPOVER_WIDTH,
    estimatedHeight
  );

  const handleSnap = () => {
    if (screenshotDataUrl) {
      setScreenshotDataUrl(undefined);
      return;
    }
    setSnappingMode(true);
  };

  const handleSave = async () => {
    if (!comment.trim() || isSaving) return;
    setIsSaving(true);
    addAnnotation({
      element,
      rect,
      context,
      intent,
      priority,
      comment,
      screenshotDataUrl,
    });
    setIsSaving(false);
  };

  const label = isMeaningfulComponentName(context.componentName, context.filePath)
    ? `<${context.componentName} />`
    : `${context.tag}${context.id ? `#${context.id}` : ''}`;

  return (
    <div
      data-ui-context-hud="true"
      role="dialog"
      aria-label="Add a note"
      className="fixed z-[2147483647] max-w-[calc(100vw-24px)] overflow-y-auto overscroll-contain rounded-2xl border border-line bg-panel/95 p-3.5 font-sans text-[12px] leading-normal text-ink shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05),0_20px_48px_-12px_rgba(0,0,0,0.75)] backdrop-blur-xl"
      style={{
        left: pos.x,
        top: pos.y,
        width: `min(${POPOVER_WIDTH}px, calc(100vw - 24px))`,
        maxHeight: `calc(100vh - ${pos.y}px - 12px)`,
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="mb-2.5 border-b border-line pb-2.5">
        <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-3">Add a note</div>
        <div className="mt-1 truncate font-mono text-[11px] font-medium text-accent-strong">{label}</div>
        {context.textSnippet && (
          <div className="mt-0.5 truncate text-[12px] font-medium text-ink">“{context.textSnippet}”</div>
        )}
      </div>

      <div className="mb-2.5 grid grid-cols-2 gap-2">
        <label className="min-w-0 space-y-1">
          <span className="ui-label block">Type of note</span>
          <select
            value={intent}
            onChange={(e) => setIntent(e.target.value as AnnotationIntent)}
            aria-label="Type of note"
            className="ui-select h-8 w-full rounded-lg border border-line bg-canvas pl-2 text-[11px] text-ink focus:border-line-strong focus:outline-none"
          >
            {INTENTS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0 space-y-1">
          <span className="ui-label block">Priority</span>
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as AnnotationPriority)}
            aria-label="Priority"
            className="ui-select h-8 w-full rounded-lg border border-line bg-canvas pl-2 text-[11px] text-ink focus:border-line-strong focus:outline-none"
          >
            {PRIORITIES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <textarea
        ref={textareaRef}
        value={comment}
        aria-label="Note"
        onChange={(e) => {
          setComment(e.target.value);
          const el = e.currentTarget;
          el.style.height = 'auto';
          el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            setPendingAnnotation(null);
          } else if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            if (comment.trim()) {
              e.preventDefault();
              void handleSave();
            }
          }
        }}
        placeholder="What should change? (Enter to save)"
        rows={3}
        className="max-h-[160px] min-h-[68px] w-full resize-none overflow-y-auto rounded-xl border border-line bg-canvas p-2.5 text-[12px] leading-relaxed text-ink placeholder:text-ink-3 focus:border-accent/60 focus:outline-none"
      />

      {screenshotDataUrl && (
        <div className="mt-2 overflow-hidden rounded-lg border border-line bg-canvas">
          <img
            src={screenshotDataUrl}
            alt="Screenshot attached to this note"
            className="max-h-24 w-full object-contain"
          />
        </div>
      )}

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleSnap}
          className={`flex h-7 items-center gap-1.5 rounded-lg border px-2 text-[11px] font-medium transition-colors ${
            screenshotDataUrl
              ? 'border-good/40 bg-good/15 text-good'
              : 'border-line bg-white/[0.04] text-ink-2 hover:border-line-strong hover:text-ink'
          }`}
          title="Drag on the page to capture a clean screenshot of an area"
        >
          <Camera className="h-3 w-3" />
          <span>{screenshotDataUrl ? 'Screenshot added' : 'Add screenshot'}</span>
        </button>

        <button
          type="button"
          disabled={!comment.trim() || isSaving}
          onClick={() => void handleSave()}
          className="flex h-7 items-center gap-1.5 rounded-lg bg-accent px-3 text-[11px] font-semibold text-canvas transition-colors hover:bg-accent-strong active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Check className="h-3 w-3" />
          <span>{isSaving ? 'Saving…' : 'Save note'}</span>
        </button>
      </div>
    </div>
  );
}
