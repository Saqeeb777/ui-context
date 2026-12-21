import { getExtensionHost } from '@/utils/dom';

async function nextPaint(): Promise<void> {
  await new Promise<void>((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (timer !== null) clearTimeout(timer);
      resolve();
    };
    // Fallback for background/frozen tabs where rAF may be paused.
    timer = setTimeout(finish, 250);
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => requestAnimationFrame(finish));
    } else {
      finish();
    }
  });
}

type ScreenshotResponse = { ok?: boolean; dataUrl?: string | null } | undefined;
type DownloadResponse = { ok?: boolean } | undefined;

interface RecentCapture {
  dataUrl: string;
  capturedAt: number;
  scrollX: number;
  scrollY: number;
  viewportWidth: number;
  viewportHeight: number;
  mutationVersion: number;
}

// captureVisibleTab is rate-limited by Chrome; reuse the same frame for rapid clicks.
let recentCapture: RecentCapture | null = null;
let captureInFlight: Promise<string | null> | null = null;
let mutationVersion = 0;
let mutationObserver: MutationObserver | null = null;
let mutationWatchTimer: ReturnType<typeof setTimeout> | null = null;

// Watch page mutations briefly after a capture so cached frames are not reused
// after the page content has changed.
function startMutationWatch(): void {
  if (typeof MutationObserver === 'undefined' || !document.documentElement) return;
  if (!mutationObserver) {
    mutationObserver = new MutationObserver((records) => {
      const host = getExtensionHost();
      for (const record of records) {
        if (host && (record.target === host || host.contains(record.target))) continue;
        mutationVersion++;
        return;
      }
    });
    mutationObserver.observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
  }
  if (mutationWatchTimer !== null) clearTimeout(mutationWatchTimer);
  mutationWatchTimer = setTimeout(() => {
    mutationObserver?.disconnect();
    mutationObserver = null;
    mutationWatchTimer = null;
  }, 700);
}

function getReusableCapture(): string | null {
  if (
    recentCapture &&
    Date.now() - recentCapture.capturedAt < 500 &&
    recentCapture.scrollX === window.scrollX &&
    recentCapture.scrollY === window.scrollY &&
    recentCapture.viewportWidth === window.innerWidth &&
    recentCapture.viewportHeight === window.innerHeight &&
    recentCapture.mutationVersion === mutationVersion
  ) {
    return recentCapture.dataUrl;
  }
  return null;
}

async function captureVisibleTabOnce(): Promise<string | null> {
  const cached = getReusableCapture();
  if (cached) return cached;
  if (captureInFlight) {
    const shared = await captureInFlight;
    if (shared) return shared;
    if (captureInFlight) return captureInFlight;
  }

  const attempt = (async () => {
    let response: ScreenshotResponse;
    try {
      response = (await chrome.runtime.sendMessage({
        type: 'CAPTURE_ELEMENT_SCREENSHOT',
      })) as ScreenshotResponse;
    } catch {
      return null;
    }
    if (!response?.dataUrl) return null;
    recentCapture = {
      dataUrl: response.dataUrl,
      capturedAt: Date.now(),
      scrollX: window.scrollX,
      scrollY: window.scrollY,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      mutationVersion,
    };
    startMutationWatch();
    return response.dataUrl;
  })();
  captureInFlight = attempt;

  try {
    return await attempt;
  } finally {
    if (captureInFlight === attempt) captureInFlight = null;
  }
}

async function cropVisibleTab(dataUrl: string, rect: DOMRect): Promise<string | null> {
  try {
    const img = new Image();
    img.src = dataUrl;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image load failed'));
    });

    if (rect.width <= 0 || rect.height <= 0) return null;

    // Use the actual captured image size vs viewport so zoom/DPR scales match.
    const scaleX = img.width / Math.max(1, window.innerWidth);
    const scaleY = img.height / Math.max(1, window.innerHeight);

    const sx = Math.max(0, rect.left * scaleX);
    const sy = Math.max(0, rect.top * scaleY);
    const ex = Math.min(img.width, rect.right * scaleX);
    const ey = Math.min(img.height, rect.bottom * scaleY);
    const sw = ex - sx;
    const sh = ey - sy;
    if (sw < 1 || sh < 1) return null;

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(sw));
    canvas.height = Math.max(1, Math.round(sh));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

let hostHideDepth = 0;
let hostOriginalDisplay = '';
let hostOriginalDisplayPriority = '';

export function hideExtensionHost(): void {
  const host = getExtensionHost();
  if (!host) return;
  if (hostHideDepth === 0) {
    hostOriginalDisplay = host.style.getPropertyValue('display');
    hostOriginalDisplayPriority = host.style.getPropertyPriority('display');
  }
  hostHideDepth++;
  // Use display:none rather than visibility:hidden. Several HUD controls have
  // `transition-all`, and visibility is transitionable, so visibility:hidden
  // can leave the tabs bar painted for ~150ms and leak into the capture.
  host.style.setProperty('display', 'none', 'important');
}

export function restoreExtensionHost(): void {
  hostHideDepth = Math.max(0, hostHideDepth - 1);
  if (hostHideDepth !== 0) return;
  const host = getExtensionHost();
  if (!host) return;
  if (hostOriginalDisplay) {
    host.style.setProperty('display', hostOriginalDisplay, hostOriginalDisplayPriority);
  } else {
    host.style.removeProperty('display');
  }
}

/**
 * Captures the visible tab with the extension UI completely hidden, then crops
 * exactly to the provided viewport rectangle. No padding/overlays are included.
 */
export async function captureElementDataUrl(rect: DOMRect): Promise<string | null> {
  if (rect.width <= 0 || rect.height <= 0) return null;

  // A fresh cached frame was already captured with the extension UI hidden, so
  // it can be cropped immediately without hiding the host or waiting for paint.
  const cached = getReusableCapture();
  if (cached) return cropVisibleTab(cached, rect);

  hideExtensionHost();
  let dataUrl: string | null = null;
  try {
    await nextPaint();
    // Give the compositor a frame to paint without the HUD/popovers/markers.
    await new Promise<void>((resolve) => setTimeout(resolve, 34));
    dataUrl = await captureVisibleTabOnce();
  } finally {
    restoreExtensionHost();
  }

  if (!dataUrl) return null;
  return cropVisibleTab(dataUrl, rect);
}

/**
 * Downloads a PNG data URL into the browser Downloads folder via the
 * background worker (Downloads/UI-Context-Inspector/...). Falls back to an
 * anchor download when the downloads API is unavailable.
 */
export async function downloadPngDataUrl(dataUrl: string, filename: string): Promise<boolean> {
  if (!dataUrl.startsWith('data:image/png;base64,')) return false;
  const baseName = filename
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^[.-]+/, '');
  const stem = (baseName.toLowerCase().endsWith('.png') ? baseName.slice(0, -4) : baseName)
    .slice(0, 136)
    .replace(/[.-]+$/, '');
  const safeName = `${stem || 'ui-context'}.png`;

  try {
    const response = (await chrome.runtime.sendMessage({
      type: 'DOWNLOAD_PNG_DATA_URL',
      dataUrl,
      filename: safeName,
    })) as DownloadResponse;
    if (response?.ok) return true;
  } catch {
    // Fall through to the legacy anchor download.
  }

  try {
    const link = document.createElement('a');
    link.download = safeName;
    link.href = dataUrl;
    link.rel = 'noopener';
    (document.body ?? document.documentElement).appendChild(link);
    link.click();
    link.remove();
    return true;
  } catch {
    return false;
  }
}

/**
 * Captures exactly the selected element (after scrolling it into view if
 * needed) with zero extension UI in the frame, then saves it as PNG to the
 * Downloads/UI-Context-Inspector folder.
 */
export async function captureElementScreenshot(element: Element, tag: string): Promise<boolean> {
  if (!element || !element.isConnected) return false;

  const before = element.getBoundingClientRect();
  const isFullyVisible =
    before.top >= 0 &&
    before.left >= 0 &&
    before.bottom <= window.innerHeight &&
    before.right <= window.innerWidth;

  if (!isFullyVisible) {
    try {
      element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
      await nextPaint();
    } catch {
      // Ignore scroll failures; capture what is currently visible.
    }
  }

  const rect = element.getBoundingClientRect();
  const dataUrl = await captureElementDataUrl(rect);
  if (!dataUrl) return false;

  const safeTag = (tag || 'element').toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'element';
  return downloadPngDataUrl(dataUrl, `ui-context-${safeTag}-${Date.now()}.png`);
}
