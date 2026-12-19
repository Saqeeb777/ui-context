import { EXTENSION_ROOT_ID } from '@/utils/dom';

/**
 * Captures the visible tab via background worker (hiding the extension UI),
 * crops to the element rect, and returns a PNG data URL.
 */
export async function captureElementDataUrl(rect: DOMRect): Promise<string | null> {
  const host = document.getElementById(EXTENSION_ROOT_ID);
  if (host) host.style.visibility = 'hidden';

  let response: { dataUrl?: string | null } | undefined;
  try {
    // Wait one frame so the browser paints without the extension overlay
    await new Promise((r) => requestAnimationFrame(() => r(undefined)));
    response = (await chrome.runtime.sendMessage({
      type: 'CAPTURE_ELEMENT_SCREENSHOT',
    })) as { dataUrl?: string | null } | undefined;
  } finally {
    if (host) host.style.visibility = '';
  }

  if (!response?.dataUrl) return null;

  const img = new Image();
  img.src = response.dataUrl;
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Image load failed'));
  });

  const dpr = window.devicePixelRatio || 1;
  const pad = 16;
  const sx = Math.max(0, (rect.left - pad) * dpr);
  const sy = Math.max(0, (rect.top - pad) * dpr);
  const sw = Math.min(img.width - sx, (rect.width + pad * 2) * dpr);
  const sh = Math.min(img.height - sy, (rect.height + pad * 2) * dpr);

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sw));
  canvas.height = Math.max(1, Math.round(sh));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

/**
 * Captures the visible tab via background worker, crops to the element rect, and downloads PNG.
 */
export async function captureElementScreenshot(rect: DOMRect, tag: string): Promise<boolean> {
  const dataUrl = await captureElementDataUrl(rect);
  if (!dataUrl) return false;

  const link = document.createElement('a');
  link.download = `ui-context-${tag}-${Date.now()}.png`;
  link.href = dataUrl;
  link.click();
  return true;
}
