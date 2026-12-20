import { ReactAdapter } from '@/core/adapters/react-adapter';
import { VueAdapter } from '@/core/adapters/vue-adapter';
import { DomAdapter } from '@/core/adapters/dom-adapter';
import type { ComponentMetadata } from '@/core/adapters/types';
import { sanitizeComponentMetadata } from '@/utils/metadata';
import { getPostMessageTargetOrigin } from '@/utils/dom';

const adapters = [ReactAdapter, VueAdapter, DomAdapter];
const TARGET_ATTR = 'data-ui-context-target';
const TOKEN_PATTERN = /^[a-zA-Z0-9_-]{8,80}$/;

function detectComponent(el: Element): ComponentMetadata {
  for (const adapter of adapters) {
    try {
      const result = adapter.detect(el);
      if (result) return result;
    } catch {
      // Ignore adapter errors on malformed/exotic component internals
    }
  }
  return { framework: 'dom' };
}

function findTarget(token: unknown, x: number, y: number): Element | null {
  if (typeof token === 'string' && TOKEN_PATTERN.test(token)) {
    try {
      const marked = document.querySelector(`[${TARGET_ATTR}="${token}"]`);
      if (marked) {
        marked.removeAttribute(TARGET_ATTR);
        return marked;
      }
    } catch {
      // Fall back to coordinates.
    }
  }
  try {
    return document.elementFromPoint(x, y);
  } catch {
    return null;
  }
}

window.addEventListener('message', (event: MessageEvent) => {
  if (event.source !== window) return;
  const data = event.data as {
    type?: string;
    requestId?: string;
    token?: string;
    x?: number;
    y?: number;
  } | null;
  if (
    !data ||
    data.type !== 'UI_CTX_INSPECT_REQUEST' ||
    typeof data.x !== 'number' ||
    typeof data.y !== 'number' ||
    !Number.isFinite(data.x) ||
    !Number.isFinite(data.y)
  ) {
    return;
  }

  const el = findTarget(data.token ?? data.requestId, data.x, data.y);
  const metadata =
    sanitizeComponentMetadata(el ? detectComponent(el) : { framework: 'dom' }) ?? { framework: 'dom' };

  try {
    window.postMessage(
      {
        type: 'UI_CTX_INSPECT_RESPONSE',
        requestId: data.requestId,
        metadata,
      },
      getPostMessageTargetOrigin()
    );
  } catch {
    // Ignore postMessage failures on exotic documents.
  }
});
