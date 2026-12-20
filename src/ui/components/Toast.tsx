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
      className="pointer-events-none fixed left-1/2 top-5 z-[2147483647] flex -translate-x-1/2 items-center gap-2.5 rounded-full border border-emerald-500/35 bg-zinc-950/95 px-5 py-2.5 font-mono text-sm font-medium text-emerald-300 shadow-[0_10px_35px_rgb(0,0,0,0.5)] backdrop-blur-xl"
    >
      {toast.color && (
        <span
          className="h-3.5 w-3.5 rounded-sm border border-white/25"
          style={{ backgroundColor: toast.color }}
        />
      )}
      <span>{toast.text}</span>
    </div>
  );
}
