import type { ComponentMetadata, FrameworkAdapter } from './types';

interface VueComponentInstance {
  type?: {
    name?: string;
    __name?: string;
    __file?: string;
  };
  props?: Record<string, unknown>;
  parent?: VueComponentInstance | null;
}

function serializeVueProps(raw?: Record<string, unknown>): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, string> = {};
  try {
    for (const [k, v] of Object.entries(raw)) {
      if (k === 'key' || k === 'ref') continue;
      if (Object.keys(out).length >= 100) break;
      if (v === null || v === undefined) {
        out[k] = String(v);
      } else if (typeof v === 'string') {
        out[k] = v.slice(0, 160);
      } else if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'bigint') {
        out[k] = String(v);
      } else if (typeof v === 'function') {
        out[k] = `ƒ ${v.name || 'anonymous'}`;
      } else {
        try {
          const json = JSON.stringify(v);
          out[k] = json !== undefined ? (json.length > 160 ? `${json.slice(0, 159)}…` : json) : String(v);
        } catch {
          out[k] = Array.isArray(v) ? `Array(${v.length})` : '[object]';
        }
      }
    }
  } catch {
    // Ignore hostile/throwing prop getters.
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export const VueAdapter: FrameworkAdapter = {
  name: 'vue',
  detect(el: Element): ComponentMetadata | null {
    const instance = (el as unknown as Record<string, VueComponentInstance | undefined>)
      .__vueParentComponent;
    if (!instance) return null;

    let current: VueComponentInstance | null | undefined = instance;
    let componentName: string | undefined;
    let filePath: string | undefined;
    let props: Record<string, string> | undefined;
    let steps = 0;

    while (current && steps < 20) {
      const name = current.type?.__name || current.type?.name;
      if (!componentName && name) {
        componentName = name;
        props = serializeVueProps(current.props);
      }
      if (!filePath && current.type?.__file) filePath = current.type.__file;
      if (componentName && filePath) break;
      current = current.parent;
      steps++;
    }

    return {
      framework: 'vue',
      componentName,
      filePath,
      ...(props ? { props } : {}),
    };
  },
};
