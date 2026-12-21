/**
 * Background service worker for UI Context Inspector.
 * Handles toolbar icon clicks and keyboard shortcut commands.
 */

async function sendToggle(tabId: number): Promise<boolean> {
  try {
    await chrome.tabs.sendMessage(tabId, { type: 'TOGGLE_INSPECTOR' });
    return true;
  } catch {
    return false;
  }
}

async function injectContentScripts(tabId: number): Promise<void> {
  const manifest = chrome.runtime.getManifest();
  const scripts = manifest.content_scripts ?? [];
  for (const script of scripts) {
    if (!script.js?.length) continue;
    const world = (script as { world?: string }).world;
    try {
      await chrome.scripting.executeScript({
        target: { tabId, allFrames: Boolean(script.all_frames) },
        files: script.js,
        ...(world === 'MAIN' ? { world: 'MAIN' as const } : {}),
      });
    } catch {
      // Restricted pages (chrome://, Web Store, PDF viewer) will reject injection.
    }
  }
}

async function toggleInspectorOnTab(tabId: number): Promise<void> {
  // Normal path: content script is already alive in this tab.
  if (await sendToggle(tabId)) return;

  // Fallback for restored/background tabs where the content script was never injected.
  // `activeTab` grants temporary scripting access after the user clicks or uses the shortcut.
  await injectContentScripts(tabId);
  // Dynamic import of the injected content script is async; retry briefly.
  for (let attempt = 0; attempt < 10; attempt++) {
    if (await sendToggle(tabId)) return;
    await new Promise((resolve) => setTimeout(resolve, 75));
  }
}

chrome.action.onClicked.addListener((tab) => {
  if (tab.id !== undefined) {
    void toggleInspectorOnTab(tab.id);
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-inspector') return;
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (activeTab?.id !== undefined) {
    void toggleInspectorOnTab(activeTab.id);
  }
});

const DOWNLOAD_FOLDER = 'UI-Context-Inspector';

function sanitizePngFilename(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const base = raw
    .replace(/[\\/]/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^[.-]+/, '');
  if (!base) return null;
  const stem = (base.toLowerCase().endsWith('.png') ? base.slice(0, -4) : base)
    .slice(0, 136)
    .replace(/[.-]+$/, '');
  return `${stem || 'ui-context'}.png`;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'CAPTURE_ELEMENT_SCREENSHOT') {
    const windowId = sender.tab?.windowId;
    chrome.tabs.captureVisibleTab(windowId ?? chrome.windows.WINDOW_ID_CURRENT, { format: 'png' })
      .then((dataUrl) => sendResponse({ dataUrl }))
      .catch(() => sendResponse({ dataUrl: null }));
    return true;
  }

  if (message?.type === 'DOWNLOAD_PNG_DATA_URL') {
    const filename = sanitizePngFilename(message.filename);
    const dataUrl = message.dataUrl;
    if (
      !filename ||
      typeof dataUrl !== 'string' ||
      !dataUrl.startsWith('data:image/png;base64,') ||
      dataUrl.length > 64 * 1024 * 1024 ||
      !chrome.downloads?.download
    ) {
      sendResponse({ ok: false });
      return false;
    }
    chrome.downloads
      .download({
        url: dataUrl,
        filename: `${DOWNLOAD_FOLDER}/${filename}`,
        saveAs: false,
        conflictAction: 'uniquify',
      })
      .then((downloadId) => sendResponse({ ok: typeof downloadId === 'number' }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  return false;
});
