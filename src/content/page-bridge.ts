import { ReactAdapter } from '@/core/adapters/react-adapter';
import { VueAdapter } from '@/core/adapters/vue-adapter';
import { DomAdapter } from '@/core/adapters/dom-adapter';
import type { ComponentMetadata } from '@/core/adapters/types';

const adapters = [ReactAdapter, VueAdapter, DomAdapter];

function detectComponent(el: Element): ComponentMetadata {
  for (const adapter of adapters) {
    const result = adapter.detect(el);
    if (result) return result;
  }
  return { framework: 'dom' };
}

window.addEventListener('message', (event: MessageEvent) => {
  if (event.source !== window) return;
  const data = event.data as { type?: string; requestId?: string; x?: number; y?: number } | null;
  if (!data || data.type !== 'UI_CTX_INSPECT_REQUEST' || typeof data.x !== 'number' || typeof data.y !== 'number') {
    return;
  }

  const el = document.elementFromPoint(data.x, data.y);
  const metadata: ComponentMetadata = el ? detectComponent(el) : { framework: 'dom' };

  window.postMessage(
    {
      type: 'UI_CTX_INSPECT_RESPONSE',
      requestId: data.requestId,
      metadata,
    },
    window.location.origin
  );
});
