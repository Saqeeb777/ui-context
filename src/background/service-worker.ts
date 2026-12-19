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

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== 'CAPTURE_ELEMENT_SCREENSHOT') return false;
  const windowId = sender.tab?.windowId;
  chrome.tabs.captureVisibleTab(windowId ?? chrome.windows.WINDOW_ID_CURRENT, { format: 'png' })
    .then((dataUrl) => sendResponse({ dataUrl }))
    .catch(() => sendResponse({ dataUrl: null }));
  return true;
});
