/**
 * Converts an rgb/rgba CSS string into a compact hex string when opaque.
 */
export function formatColor(cssColor: string): string {
  const match = cssColor.match(
    /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/i
  );
  if (!match) return cssColor;

  const r = Number(match[1]);
  const g = Number(match[2]);
  const b = Number(match[3]);
  const a = match[4] !== undefined ? Number(match[4]) : 1;

  if (a === 0) return 'transparent';

  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  const hex = `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  return a < 1 ? `${hex} (${Math.round(a * 100)}%)` : hex;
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
      const loc = ann.context.filePath ? ` (${ann.context.filePath}${ann.context.lineNumber ? `:${ann.context.lineNumber}` : ''})` : '';
      return `${ann.index}. [${ann.intent.toUpperCase()}] \`${label}\`${loc}: ${ann.comment}`;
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
