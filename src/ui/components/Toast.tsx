import { useInspectorStore } from '@/store/inspector-store';

/**
 * Global toast rendered after all dialogs/overlays so it always stays on top
 * of the HUD, annotation popover, and snap overlay.
 */
export function Toast() {
  const toast = useInspectorStore((s) => s.toast);
  if (!toast) return null;

  return (
    <div
      data-ui-context-hud="true"
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed left-1/2 top-5 z-[2147483647] flex -translate-x-1/2 items-center gap-2.5 rounded-full border border-line bg-panel/95 px-4 py-2 font-sans text-[12px] font-medium text-ink shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_12px_32px_-8px_rgba(0,0,0,0.7)] backdrop-blur-xl"
    >
      {toast.color && (
        <span
          className="h-3.5 w-3.5 shrink-0 rounded-[4px] ring-1 ring-line-strong"
          style={{ backgroundColor: toast.color }}
        />
      )}
      <span>{toast.text}</span>
    </div>
  );
}
