export const EXTENSION_ROOT_ID = 'ui-context-inspector-root';

let extensionHost: HTMLElement | null = null;
let extensionShadow: ShadowRoot | null = null;

export function setExtensionRoot(host: HTMLElement, shadow: ShadowRoot): void {
  extensionHost = host;
  extensionShadow = shadow;
}

export function getExtensionHost(): HTMLElement | null {
  if (extensionHost?.isConnected) return extensionHost;
  return document.getElementById(EXTENSION_ROOT_ID) as HTMLElement | null;
}

export function getExtensionShadow(): ShadowRoot | null {
  return extensionShadow ?? extensionHost?.shadowRoot ?? null;
}

/**
 * Returns true if the node belongs to the extension's own Shadow DOM host.
 */
export function isExtensionElement(target: EventTarget | null): boolean {
  if (!(target instanceof Node)) return false;
  const host = getExtensionHost();
  if (!host) return false;
  if (host.contains(target)) return true;
  const shadow = getExtensionShadow();
  return Boolean(shadow && shadow.contains(target));
}

/**
 * Resolves an annotation's live element, preferring the WeakRef only while it
 * is still connected to the document and otherwise falling back to its selector.
 */
export function resolveAnnotationElement(ann: {
  elementRef?: WeakRef<Element> | null;
  fallbackSelector?: string;
}): Element | null {
  const referenced = ann.elementRef?.deref();
  if (referenced?.isConnected) return referenced;
  return ann.fallbackSelector ? safeQuerySelector(ann.fallbackSelector) : null;
}

/**
 * Safe querySelector that never throws on invalid selectors.
 */
export function safeQuerySelector(selector: string, root: ParentNode = document): Element | null {
  if (!selector) return null;
  try {
    return root.querySelector(selector);
  } catch {
    return null;
  }
}

/**
 * Target origin for window.postMessage that handles opaque origins ("null").
 */
export function getPostMessageTargetOrigin(): string {
  try {
    const origin = window.location.origin;
    return !origin || origin === 'null' ? '*' : origin;
  } catch {
    return '*';
  }
}

/**
 * Returns the deepest active element, piercing the extension's closed shadow root.
 */
export function getDeepActiveElement(): Element | null {
  let active: Element | null = document.activeElement;
  const shadow = getExtensionShadow();
  while (active && active === extensionHost && shadow?.activeElement) {
    active = shadow.activeElement;
  }
  return active;
}

export function isEditableElement(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement || el instanceof HTMLSelectElement) {
    return true;
  }
  if ((el as HTMLElement).isContentEditable) return true;
  const tag = el.tagName.toLowerCase();
  return tag === 'textarea' || tag === 'input' || tag === 'select';
}

/**
 * Copies text using the async Clipboard API when available, with a legacy fallback.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy copy below.
  }

  const previousFocus =
    document.activeElement instanceof HTMLElement ? document.activeElement : null;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.setAttribute('aria-hidden', 'true');
    textarea.style.setProperty('position', 'fixed', 'important');
    textarea.style.setProperty('top', '-9999px', 'important');
    textarea.style.setProperty('left', '-9999px', 'important');
    textarea.style.setProperty('opacity', '0', 'important');
    textarea.style.setProperty('pointer-events', 'none', 'important');
    (document.body ?? document.documentElement).appendChild(textarea);
    textarea.focus({ preventScroll: true });
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    previousFocus?.focus({ preventScroll: true });
    return ok;
  } catch {
    previousFocus?.focus({ preventScroll: true });
    return false;
  }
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
