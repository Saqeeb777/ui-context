/**
 * Converts an rgb/rgba CSS string into a compact hex string when opaque,
 * or valid rgba() when translucent.
 */
export function formatColor(cssColor: string): string {
  const trimmed = cssColor.trim();
  if (!trimmed) return cssColor;

  // Classic comma syntax: rgb(255, 0, 0) / rgba(255, 0, 0, 0.5)
  let match = trimmed.match(
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+%?))?\s*\)$/i
  );
  if (match) {
    const r = clampChannel(Number(match[1]));
    const g = clampChannel(Number(match[2]));
    const b = clampChannel(Number(match[3]));
    const a = parseAlpha(match[4]);
    return formatRgba(r, g, b, a);
  }

  // Modern space syntax: rgb(255 0 0 / 50%)
  match = trimmed.match(
    /^rgba?\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/i
  );
  if (match) {
    const r = clampChannel(Number(match[1]));
    const g = clampChannel(Number(match[2]));
    const b = clampChannel(Number(match[3]));
    const a = parseAlpha(match[4]);
    return formatRgba(r, g, b, a);
  }

  return cssColor;
}

function clampChannel(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(255, Math.max(0, Math.round(n)));
}

function parseAlpha(raw?: string): number {
  if (raw === undefined) return 1;
  if (raw.endsWith('%')) {
    const pct = Number(raw.slice(0, -1));
    return Number.isFinite(pct) ? Math.min(1, Math.max(0, pct / 100)) : 1;
  }
  const n = Number(raw);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 1;
}

function formatRgba(r: number, g: number, b: number, a: number): string {
  if (a === 0) return 'transparent';
  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  const hex = `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  if (a >= 1) return hex;
  const alpha = Math.round(a * 1000) / 1000;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Formats a pixel string (e.g. "16px") with its rem equivalent.
 */
export function formatPxWithRem(pxValue: string, baseFontSize = 16): string {
  const num = parseFloat(pxValue);
  if (Number.isNaN(num)) return pxValue;
  const rem = Number((num / baseFontSize).toFixed(3));
  return `${Math.round(num * 100) / 100}px (${rem}rem)`;
}

import type { Annotation } from '@/store/inspector-store';

export type PromptFormat = 'agent' | 'concise' | 'json';

export interface FormatPromptOptions {
  format?: PromptFormat;
  pageUrl?: string;
  viewport?: { width: number; height: number };
}

export function isMeaningfulComponentName(name?: string, filePath?: string): boolean {
  if (!name) return false;
  if (filePath) return true;
  // Ignore single/two-letter minified React/Vue component names (e.g. "w", "h", "Kt")
  return name.length > 2;
}

function getElementLabel(ann: Annotation): string {
  const { context } = ann;
  if (isMeaningfulComponentName(context.componentName, context.filePath)) {
    return `<${context.componentName} />`;
  }
  const idPart = context.id ? `#${context.id}` : '';
  const classPart = context.classes.length > 0 ? `.${context.classes.slice(0, 2).join('.')}` : '';
  return `${context.tag}${idPart}${classPart}`;
}

/**
 * Compiles numbered UI annotations into an AI-agent-ready prompt.
 */
export function formatAnnotationsPrompt(
  annotations: Annotation[],
  options: FormatPromptOptions = {}
): string {
  const {
    format = 'agent',
    pageUrl = typeof window !== 'undefined' ? window.location.href : '',
    viewport = typeof window !== 'undefined'
      ? { width: window.innerWidth, height: window.innerHeight }
      : { width: 0, height: 0 },
  } = options;

  if (annotations.length === 0) return '';

  if (format === 'json') {
    const payload = {
      pageUrl,
      viewport,
      annotations: annotations.map((ann) => ({
        index: ann.index,
        intent: ann.intent,
        priority: ann.priority ?? null,
        comment: ann.comment,
        component: ann.context.componentName ?? null,
        filePath: ann.context.filePath ?? null,
        lineNumber: ann.context.lineNumber ?? null,
        selector: ann.fallbackSelector,
        dimensions: { width: Math.round(ann.context.width), height: Math.round(ann.context.height) },
      })),
    };
    return JSON.stringify(payload, null, 2);
  }

  if (format === 'concise') {
    const items = annotations.map((ann) => {
      const label = getElementLabel(ann);
      const loc = ann.context.filePath
        ? ` (${ann.context.filePath}${ann.context.lineNumber ? `:${ann.context.lineNumber}` : ''})`
        : '';
      const priority = ann.priority ? ` (${ann.priority.toUpperCase()})` : '';
      return `${ann.index}. [${ann.intent.toUpperCase()}]${priority} \`${label}\`${loc}: ${ann.comment}`;
    });
    return `UI Review (${pageUrl}):\n\n${items.join('\n')}`;
  }

  // Default: 'agent'
  const hasScreenshots = annotations.some((a) => Boolean(a.screenshotDataUrl));
  const header = [
    `- Viewport: ${viewport.width}×${viewport.height}`,
    hasScreenshots
      ? 'Items with a Screenshot line refer to the image attached with this prompt. Look at it before working on those items.'
      : null,
    '',
  ].filter((line): line is string => line !== null);

  const blocks = annotations.map((ann) => {
    const { context, rect } = ann;
    const shortText = context.textSnippet
      ? ` "${context.textSnippet.slice(0, 42)}${context.textSnippet.length > 42 ? '…' : ''}"`
      : '';
    const title = ann.screenshotDataUrl
      ? `## ${ann.index}. screenshot of area ${Math.round(rect.width)}×${Math.round(rect.height)} at (${Math.round(rect.left)}, ${Math.round(rect.top)})`
      : `## ${ann.index}. Element: ${context.tag}${shortText}`;

    const classAttr = context.classes.length > 0 ? ` class="${context.classes.join(' ')}"` : '';
    const lines = [
      title,
      `Task: ${ann.comment}`,
      '',
      `- Intent: ${ann.intent}`,
      ann.priority ? `- Priority: ${ann.priority}` : null,
      ann.screenshotDataUrl ? '- Screenshot: the image attached with this prompt' : null,
      `- Selector: \`${ann.fallbackSelector}\``,
      context.classes.length > 0 ? `- Classes: \`${context.classes.join(' ')}\`` : null,
      context.textSnippet ? `- Text: "${context.textSnippet}"` : null,
      `- Position: ${Math.round(rect.width)}×${Math.round(rect.height)} at (${Math.round(rect.left)}, ${Math.round(rect.top)})`,
      context.section ? `- Section: "${context.section}"` : null,
      context.nearbyText ? `- Nearby: before it "${context.nearbyText}"` : null,
      `- HTML: \`<${context.tag}${classAttr}>\``,
    ].filter((line): line is string => line !== null);

    return lines.join('\n');
  });

  return [...header, ...blocks].join('\n\n');
}
