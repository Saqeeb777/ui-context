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

function serializeProps(raw?: Record<string, unknown>): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, string> = {};
  try {
    for (const [k, v] of Object.entries(raw)) {
      if (k === 'children' || typeof v === 'function') continue;
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
        out[k] = String(v).slice(0, 48);
      } else if (v && typeof v === 'object') {
        out[k] = Array.isArray(v) ? `Array(${v.length})` : '{...}';
      }
      if (Object.keys(out).length >= 8) break;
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
