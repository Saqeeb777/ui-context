import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import shadowStyles from '@/ui/styles/shadow.css?inline';
import { useInspectorStore } from '@/store/inspector-store';
import { useElementPicker } from '@/ui/hooks/useElementPicker';
import { HighlighterOverlay } from '@/ui/panels/HighlighterOverlay';
import { InspectorHUD } from '@/ui/panels/InspectorHUD';
import { AnnotationPopover } from '@/ui/components/AnnotationPopover';
import { SnapOverlay } from '@/ui/components/SnapOverlay';
import { ErrorBoundary } from '@/ui/components/ErrorBoundary';
import { Toast } from '@/ui/components/Toast';
import { EXTENSION_ROOT_ID, setExtensionRoot } from '@/utils/dom';

function App() {
  useElementPicker();

  useEffect(() => {
    try {
      chrome.storage?.local?.get('ideProtocol', (res) => {
        if (
          res?.ideProtocol === 'vscode' ||
          res?.ideProtocol === 'cursor' ||
          res?.ideProtocol === 'windsurf' ||
          res?.ideProtocol === 'zed'
        ) {
          useInspectorStore.getState().setIdeProtocol(res.ideProtocol);
        }
        if (res && (res.gridColor === null || typeof res.gridColor === 'string')) {
          useInspectorStore.getState().setGridColor(res.gridColor);
        }
      });
      void useInspectorStore.getState().loadAnnotationsForPage();
    } catch {
      // Ignore outside extension context
    }
    // Keep annotations and shared preferences in sync across open tabs.
    const handleStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName !== 'local') return;
      try {
        if (Object.keys(changes).some((key) => key.startsWith('annotations:'))) {
          void useInspectorStore.getState().syncAnnotationsFromStorage();
        }
        if ('gridColor' in changes) {
          const next = changes.gridColor.newValue;
          if (next === null || typeof next === 'string') {
            useInspectorStore.getState().setGridColor(next);
          }
        }
        if ('ideProtocol' in changes) {
          const next = changes.ideProtocol.newValue;
          if (next === 'vscode' || next === 'cursor' || next === 'windsurf' || next === 'zed') {
            useInspectorStore.getState().setIdeProtocol(next);
          }
        }
      } catch {
        // Ignore storage listener failures.
      }
    };
    try {
      chrome.storage?.onChanged?.addListener(handleStorageChange);
    } catch {
      // Ignore outside extension context
    }

    // History API / SPA route changes don't reload the content script, so swap
    // annotations to match the new URL (Navigation API fires for pushState too).
    let lastUrl = window.location.href;
    const handleUrlChange = () => {
      const nextUrl = window.location.href;
      if (nextUrl === lastUrl) return;
      lastUrl = nextUrl;
      void useInspectorStore.getState().switchPage();
    };
    const handlePageHide = () => {
      useInspectorStore.getState().flushPendingWrites();
    };
    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('hashchange', handleUrlChange);
    window.addEventListener('pagehide', handlePageHide);
    const navigation = (
      window as unknown as {
        navigation?: {
          addEventListener?: (type: string, listener: () => void) => void;
          removeEventListener?: (type: string, listener: () => void) => void;
        };
      }
    ).navigation;
    navigation?.addEventListener?.('currententrychange', handleUrlChange);

    return () => {
      try {
        chrome.storage?.onChanged?.removeListener(handleStorageChange);
      } catch {
        // Ignore outside extension context
      }
      window.removeEventListener('popstate', handleUrlChange);
      window.removeEventListener('hashchange', handleUrlChange);
      window.removeEventListener('pagehide', handlePageHide);
      navigation?.removeEventListener?.('currententrychange', handleUrlChange);
    };
  }, []);

  return (
    <ErrorBoundary>
      <HighlighterOverlay />
      <InspectorHUD />
      <AnnotationPopover />
      <SnapOverlay />
      {/* Toast is rendered last so it always stacks above HUD, popovers, and modals. */}
      <Toast />
    </ErrorBoundary>
  );
}

let hasMounted = false;

const EXTENSION_HOST_ATTR = 'data-ui-context-extension-host';

function mountExtension() {
  if (hasMounted) return;
  // Guard against a second injection in the same tab (e.g. restored tab fallback).
  if (document.querySelector(`[${EXTENSION_HOST_ATTR}]`)) {
    hasMounted = true;
    return;
  }
  hasMounted = true;

  // Register before render so toolbar/shortcut toggles work immediately.
  try {
    chrome.runtime?.onMessage?.addListener((message: { type?: string }) => {
      if (message?.type === 'TOGGLE_INSPECTOR') {
        useInspectorStore.getState().toggleActive();
      }
    });
  } catch {
    // Ignore outside extension context
  }

  // Do not let a page-owned element with the same ID block the inspector.
  const existing = document.getElementById(EXTENSION_ROOT_ID);
  const hostId = existing ? `${EXTENSION_ROOT_ID}-${Math.random().toString(36).slice(2, 8)}` : EXTENSION_ROOT_ID;

  const host = document.createElement('div');
  host.id = hostId;
  host.setAttribute(EXTENSION_HOST_ATTR, 'true');
  // Protect the host itself from page CSS selectors like `html > div { display: none }`.
  host.style.setProperty('all', 'initial', 'important');
  // Inline `all: initial !important` overrides the shadow `:host` rule, so re-apply
  // the base typography/theme values here to keep the extension UI out of serif fallback.
  host.style.setProperty(
    'font-family',
    'ui-sans-serif, -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI Variable Display", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    'important'
  );
  host.style.setProperty('color', '#f8f8f6', 'important');
  host.style.setProperty('line-height', '1.5', 'important');
  host.style.setProperty('-webkit-font-smoothing', 'antialiased', 'important');
  host.style.setProperty('display', 'block', 'important');
  host.style.setProperty('width', '0', 'important');
  host.style.setProperty('height', '0', 'important');
  host.style.setProperty('overflow', 'visible', 'important');
  document.documentElement.appendChild(host);

  const shadow = host.attachShadow({ mode: 'closed' });
  setExtensionRoot(host, shadow);

  const styleEl = document.createElement('style');
  styleEl.textContent = shadowStyles;
  shadow.appendChild(styleEl);

  const mountPoint = document.createElement('div');
  shadow.appendChild(mountPoint);

  createRoot(mountPoint).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}

mountExtension();
