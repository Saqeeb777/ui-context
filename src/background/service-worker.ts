/**
 * Background service worker for UI Context Inspector.
 * Handles toolbar icon clicks and keyboard shortcut commands.
 */

async function toggleInspectorOnTab(tabId: number): Promise<void> {
  try {
    await chrome.tabs.sendMessage(tabId, { type: 'TOGGLE_INSPECTOR' });
  } catch {
    // Content script may not be injected on restricted pages (e.g. chrome://)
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
