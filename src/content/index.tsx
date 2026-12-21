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
      });
      void useInspectorStore.getState().loadAnnotationsForPage();
    } catch {
      // Ignore outside extension context
    }
    const listener = (message: { type?: string }) => {
      if (message?.type === 'TOGGLE_INSPECTOR') {
        useInspectorStore.getState().toggleActive();
      }
    };
    try {
      chrome.runtime?.onMessage?.addListener(listener);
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
        chrome.runtime?.onMessage?.removeListener(listener);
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

function mountExtension() {
  if (hasMounted) return;
  hasMounted = true;

  // Do not let a page-owned element with the same ID block the inspector.
  const existing = document.getElementById(EXTENSION_ROOT_ID);
  const hostId = existing ? `${EXTENSION_ROOT_ID}-${Math.random().toString(36).slice(2, 8)}` : EXTENSION_ROOT_ID;

  const host = document.createElement('div');
  host.id = hostId;
  // Protect the host itself from page CSS selectors like `html > div { display: none }`.
  host.style.setProperty('all', 'initial', 'important');
  // Inline `all: initial !important` overrides the shadow `:host` rule, so re-apply
  // the base typography/theme values here to keep the extension UI out of serif fallback.
  host.style.setProperty(
    'font-family',
    'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    'important'
  );
  host.style.setProperty('color', '#f4f4f5', 'important');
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
