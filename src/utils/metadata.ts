import type { ComponentMetadata } from '@/core/adapters/types';

const MAX_NAME = 120;
const MAX_PATH = 320;
const MAX_PROPS = 8;

export function cleanText(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  // Strip control characters and collapse newlines so untrusted page data
  // cannot forge lines in prompts/UI labels.
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return undefined;
  return cleaned.slice(0, maxLength);
}

/**
 * Validates a local source path before it is displayed or turned into an IDE URL.
 * Rejects schemes, query/hash fragments, quotes, and control characters.
 */
export function sanitizeFilePath(value: unknown): string | undefined {
  const cleaned = cleanText(value, MAX_PATH);
  if (!cleaned) return undefined;
  if (!/^[A-Za-z0-9 _.\-\\/:@()+~]+$/.test(cleaned)) return undefined;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(cleaned)) {
    const isWindowsDrive = /^[A-Za-z]:[\\/]/.test(cleaned);
    const isAllowedScheme = /^(webpack|vite|file):\/\//i.test(cleaned);
    if (!isWindowsDrive && !isAllowedScheme) return undefined;
  }
  if (cleaned.includes('://') && !/^(webpack|vite|file):\/\//i.test(cleaned)) return undefined;
  return cleaned;
}

export function sanitizeLineNumber(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  const n = Math.trunc(value);
  if (n < 1 || n > 10_000_000) return undefined;
  return n;
}

/**
 * Sanitizes framework metadata coming from the page's MAIN world. The page is
 * untrusted, so every field is validated before it reaches the store/UI.
 */
export function sanitizeComponentMetadata(raw: unknown): ComponentMetadata | null {
  if (!raw || typeof raw !== 'object') return null;
  const input = raw as Record<string, unknown>;
  const framework =
    input.framework === 'react' || input.framework === 'vue' || input.framework === 'dom'
      ? input.framework
      : 'dom';

  const componentName = cleanText(input.componentName, MAX_NAME);
  const filePath = sanitizeFilePath(input.filePath);
  const lineNumber = filePath ? sanitizeLineNumber(input.lineNumber) : undefined;

  let props: Record<string, string> | undefined;
  if (input.props && typeof input.props === 'object' && !Array.isArray(input.props)) {
    const out: Record<string, string> = {};
    for (const [key, value] of Object.entries(input.props as Record<string, unknown>)) {
      if (Object.keys(out).length >= MAX_PROPS) break;
      const safeKey = cleanText(key, 48);
      const safeValue = cleanText(value, MAX_NAME);
      if (safeKey && safeValue !== undefined) out[safeKey] = safeValue;
    }
    if (Object.keys(out).length > 0) props = out;
  }

  return {
    framework,
    ...(componentName ? { componentName } : {}),
    ...(filePath ? { filePath } : {}),
    ...(lineNumber ? { lineNumber } : {}),
    ...(props ? { props } : {}),
  };
}
