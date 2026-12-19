import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import shadowStyles from '@/ui/styles/shadow.css?inline';
import { useInspectorStore } from '@/store/inspector-store';
import { useElementPicker } from '@/ui/hooks/useElementPicker';
import { HighlighterOverlay } from '@/ui/panels/HighlighterOverlay';
import { InspectorHUD } from '@/ui/panels/InspectorHUD';
import { AnnotationPopover } from '@/ui/components/AnnotationPopover';
import { SnapOverlay } from '@/ui/components/SnapOverlay';
import { EXTENSION_ROOT_ID } from '@/utils/dom';

function App() {
  useElementPicker();

  useEffect(() => {
    try {
      chrome.storage?.local?.get('ideProtocol', (res) => {
        if (res?.ideProtocol) {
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
    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, []);

  return (
    <>
      <HighlighterOverlay />
      <InspectorHUD />
      <AnnotationPopover />
      <SnapOverlay />
    </>
  );
}

function mountExtension() {
  if (document.getElementById(EXTENSION_ROOT_ID)) return;

  const host = document.createElement('div');
  host.id = EXTENSION_ROOT_ID;
  document.documentElement.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });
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
