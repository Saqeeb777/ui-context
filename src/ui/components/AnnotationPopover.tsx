import { useEffect, useRef, useState } from 'react';
import { Camera, Check } from 'lucide-react';
import {
  useInspectorStore,
  type AnnotationIntent,
  type AnnotationPriority,
} from '@/store/inspector-store';
import { clampToViewport } from '@/utils/dom';
import { isMeaningfulComponentName } from '@/utils/formatters';

const INTENTS: { value: AnnotationIntent; label: string; color: string }[] = [
  { value: 'fix', label: 'Fix', color: 'bg-red-500/20 text-red-300 border-red-500/40' },
  { value: 'layout', label: 'Layout', color: 'bg-blue-500/20 text-blue-300 border-blue-500/40' },
  { value: 'style', label: 'Style', color: 'bg-purple-500/20 text-purple-300 border-purple-500/40' },
  { value: 'a11y', label: 'A11y', color: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
  { value: 'copy', label: 'Copy', color: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
  { value: 'remove', label: 'Remove', color: 'bg-rose-950/70 text-rose-200 border-rose-500/40' },
];

const PRIORITIES: { value: AnnotationPriority; label: string; color: string }[] = [
  { value: 'blocking', label: 'Blocking', color: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
  { value: 'major', label: 'Major', color: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
  { value: 'minor', label: 'Minor', color: 'bg-slate-600/45 text-slate-100 border-slate-400/50' },
];

const POPOVER_WIDTH = 312;
const POPOVER_HEIGHT = 245;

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
      className="fixed z-[2147483647] w-[312px] rounded-2xl border border-white/10 bg-zinc-950/95 p-3.5 text-xs text-zinc-100 shadow-[0_16px_48px_rgba(0,0,0,0.6)] ring-1 ring-white/5 backdrop-blur-xl"
      style={{ left: pos.x, top: pos.y }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="mb-2.5 space-y-1 border-b border-white/10 pb-2">
        <div className="truncate font-mono text-[11px] font-medium text-indigo-300">
          {label}
        </div>
        {context.textSnippet && (
          <div className="truncate text-[12px] font-medium text-zinc-100">
            “{context.textSnippet}”
          </div>
        )}
      </div>

      <div className="mb-2 flex flex-wrap gap-1">
        {INTENTS.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setIntent(item.value)}
            className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition ${
              intent === item.value
                ? item.color
                : 'border-zinc-700/60 bg-zinc-800/60 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="mb-2 flex items-center gap-1">
        <span className="mr-1 text-[10px] text-zinc-500">Priority:</span>
        {PRIORITIES.map((p) => (
          <button
            key={p.value}
            type="button"
            onClick={() => setPriority(p.value)}
            className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition ${
              priority === p.value
                ? p.color
                : 'border-white/10 bg-white/5 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <textarea
        ref={textareaRef}
        value={comment}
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
        placeholder="Describe the change… (Enter to save)"
        rows={3}
        className="min-h-[68px] max-h-[160px] w-full resize-none overflow-y-auto rounded-xl border border-white/10 bg-black/40 p-2.5 text-xs leading-relaxed text-zinc-100 placeholder-zinc-500 focus:border-indigo-400/60 focus:outline-none"
      />

      {screenshotDataUrl && (
        <div className="mt-2 overflow-hidden rounded-lg border border-white/10 bg-black/40">
          <img
            src={screenshotDataUrl}
            alt="Element snap"
            className="max-h-24 w-full object-contain"
          />
        </div>
      )}

      <div className="mt-2 flex items-center justify-between">
        <button
          type="button"
          onClick={handleSnap}
          className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] transition ${
            screenshotDataUrl
              ? 'border-blue-500/50 bg-blue-500/20 text-blue-300'
              : 'border-zinc-700/60 bg-zinc-800/60 text-zinc-400 hover:text-zinc-200'
          }`}
          title="Drag to capture a clean screenshot (hides extension UI)"
        >
          <Camera className="h-3 w-3" />
          <span>{screenshotDataUrl ? 'Snapped ✓' : 'Snap'}</span>
        </button>

        <button
          type="button"
          disabled={!comment.trim() || isSaving}
          onClick={() => void handleSave()}
          className="flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Check className="h-3 w-3" />
          <span>{isSaving ? 'Saving...' : 'Add Note'}</span>
        </button>
      </div>
    </div>
  );
}
