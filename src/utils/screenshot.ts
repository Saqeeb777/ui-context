/**
 * Captures the visible tab via background worker, crops to the element rect, and downloads PNG.
 */
export async function captureElementScreenshot(rect: DOMRect, tag: string): Promise<boolean> {
  const response = (await chrome.runtime.sendMessage({
    type: 'CAPTURE_ELEMENT_SCREENSHOT',
  })) as { dataUrl?: string | null } | undefined;

  if (!response?.dataUrl) return false;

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
  if (!ctx) return false;

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

  const link = document.createElement('a');
  link.download = `ui-context-${tag}-${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  return true;
}
