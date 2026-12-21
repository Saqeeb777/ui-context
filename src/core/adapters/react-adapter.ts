import type { ComponentMetadata, FrameworkAdapter } from './types';

interface ReactDebugSource {
  fileName?: string;
  lineNumber?: number;
}

interface ReactDebugInfoEntry {
  source?: ReactDebugSource;
}

interface ReactFiber {
  type?: string | { displayName?: string; name?: string } | null;
  _debugSource?: ReactDebugSource;
  _debugInfo?: ReactDebugInfoEntry[];
  memoizedProps?: Record<string, unknown>;
  return?: ReactFiber | null;
}

function serializePropValue(value: unknown): string {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'string') return value.slice(0, 160);
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  if (typeof value === 'symbol') return value.toString();
  if (typeof value === 'function') return `ƒ ${value.name || 'anonymous'}`;
  if (typeof value === 'object') {
    const obj = value as { $$typeof?: unknown; type?: unknown };
    if (obj.$$typeof) {
      const type = obj.type;
      const name =
        typeof type === 'string'
          ? type
          : (type as { displayName?: string; name?: string } | undefined)?.displayName ||
            (type as { name?: string } | undefined)?.name;
      return name ? `<${name}>` : '<element>';
    }
    try {
      const json = JSON.stringify(value);
      if (json !== undefined) return json.length > 160 ? `${json.slice(0, 159)}…` : json;
    } catch {
      // Circular or non-serializable value.
    }
    return Array.isArray(value) ? `Array(${value.length})` : '[object]';
  }
  return String(value);
}

function serializeProps(raw?: Record<string, unknown>): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, string> = {};
  try {
    for (const [k, v] of Object.entries(raw)) {
      // React internals are not component props.
      if (k === 'key' || k === 'ref' || k === '__self' || k === '__source') continue;
      if (Object.keys(out).length >= 100) break;
      out[k] = serializePropValue(v);
    }
  } catch {
    // Ignore hostile/throwing prop getters.
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function getReactFiber(el: Element): ReactFiber | null {
  try {
    const key = Object.keys(el).find(
      (k) => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$')
    );
    if (!key) return null;
    return (el as unknown as Record<string, ReactFiber>)[key] ?? null;
  } catch {
    return null;
  }
}

function readDebugSource(fiber: ReactFiber): ReactDebugSource | undefined {
  if (fiber._debugSource?.fileName) return fiber._debugSource;
  if (Array.isArray(fiber._debugInfo)) {
    for (const entry of fiber._debugInfo) {
      if (entry?.source?.fileName) return entry.source;
    }
  }
  return undefined;
}

export const ReactAdapter: FrameworkAdapter = {
  name: 'react',
  detect(el: Element): ComponentMetadata | null {
    let fiber = getReactFiber(el);
    if (!fiber) return null;

    let componentName: string | undefined;
    let filePath: string | undefined;
    let lineNumber: number | undefined;
    let props: Record<string, string> | undefined;

    // Walk up the fiber tree to find the nearest composite (user) component
    let current: ReactFiber | null | undefined = fiber;
    let steps = 0;
    while (current && steps < 40) {
      const rawType = current.type as unknown;
      if (typeof rawType === 'function' || (rawType && typeof rawType === 'object')) {
        const typeObj = rawType as {
          displayName?: string;
          name?: string;
          type?: { displayName?: string; name?: string };
          render?: { displayName?: string; name?: string };
        };
        const name =
          typeObj.displayName ||
          typeObj.name ||
          typeObj.type?.displayName ||
          typeObj.type?.name ||
          typeObj.render?.displayName ||
          typeObj.render?.name;
        if (name && !componentName) {
          componentName = name;
          props = serializeProps(current.memoizedProps);
        }
      }
      if (!filePath) {
        const source = readDebugSource(current);
        if (source?.fileName) {
          filePath = source.fileName;
          lineNumber = source.lineNumber;
        }
      }
      if (componentName && filePath) break;
      current = current.return;
      steps++;
    }

    return {
      framework: 'react',
      componentName,
      filePath,
      lineNumber,
      props,
    };
  },
};
