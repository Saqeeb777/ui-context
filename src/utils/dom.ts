export const EXTENSION_ROOT_ID = 'ui-context-inspector-root';

/**
 * Returns true if the node belongs to the extension's own Shadow DOM host.
 */
export function isExtensionElement(target: EventTarget | null): boolean {
  if (!(target instanceof Node)) return false;
  const host = document.getElementById(EXTENSION_ROOT_ID);
  if (!host) return false;
  return target === host || host.contains(target);
}

/**
 * Clamps floating HUD coordinates so it never clips outside the viewport.
 */
export function clampToViewport(
  x: number,
  y: number,
  width: number,
  height: number,
  padding = 12
): { x: number; y: number } {
  const maxX = Math.max(padding, window.innerWidth - width - padding);
  const maxY = Math.max(padding, window.innerHeight - height - padding);
  return {
    x: Math.min(Math.max(padding, x), maxX),
    y: Math.min(Math.max(padding, y), maxY),
  };
}
