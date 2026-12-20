import type { ComponentMetadata } from '@/core/adapters/types';

export interface NormalizedClasses {
  /** Raw className string from the element (trimmed). */
  raw: string;
  /** Semantic / readable classes with runtime noise and hashes cleaned. */
  clean: string[];
  /** Hashed / generated classes (e.g. CSS Modules, Emotion) mapped to base names if possible. */
  hashed: string[];
  /** Top distinctive classes useful for grep / VS Code search. */
  searchTokens: string[];
}

export interface CodeLocatorResult {
  /** e.g. "src/components/Header.tsx:42" when dev metadata is available. */
  fileLocation: string | null;
  /** Component name if detected (e.g. "Header"). */
  componentName: string | null;
  /** Normalized class breakdown. */
  classes: NormalizedClasses;
  /** Ready-to-paste search query for VS Code / ripgrep. */
  searchQuery: string;
  /** Full structured locator text for IDE / AI chat. */
  formattedLocator: string;
}

const NOISE_CLASS_PATTERNS = [
  /^ui-context-/,
  /^js-/,
  /^is-(active|open|visible|hidden|focused|hovered|selected)$/,
  /^focus-visible$/,
];

// CSS Modules: _button_1a2b3_4 or button__1a2b3
const CSS_MODULE_RE = /^_?([a-zA-Z0-9-]+?)(?:__|_)[a-zA-Z0-9]{4,}(?:_\d+)?$/;
// Emotion / Styled-components: css-1a2b3c or sc-aBcDeF
const HASHED_CSS_RE = /^(?:css|sc)-[a-zA-Z0-9]{5,}$/;

export function normalizeElementClasses(el: Element): NormalizedClasses {
  const raw = (typeof el.className === 'string' ? el.className : el.getAttribute('class') || '').trim();
  const tokens = raw ? raw.split(/\s+/).filter(Boolean) : [];

  const clean: string[] = [];
  const hashed: string[] = [];

  for (const token of tokens) {
    if (NOISE_CLASS_PATTERNS.some((re) => re.test(token))) {
      continue;
    }

    if (HASHED_CSS_RE.test(token)) {
      hashed.push(token);
      continue;
    }

    const modMatch = token.match(CSS_MODULE_RE);
    if (modMatch && modMatch[1]) {
      hashed.push(token);
      if (!clean.includes(modMatch[1])) {
        clean.push(modMatch[1]);
      }
      continue;
    }

    clean.push(token);
  }

  // Pick up to 4 distinctive tokens for grep/search (prefer longer/specific utility or semantic classes)
  const searchTokens = [...clean]
    .sort((a, b) => b.length - a.length)
    .slice(0, 4);

  return { raw, clean, hashed, searchTokens };
}

export function buildCodeLocator(el: Element, component?: ComponentMetadata | null): CodeLocatorResult {
  const classes = normalizeElementClasses(el);
  const tag = el.tagName.toLowerCase();
  const componentName = component?.componentName || null;

  let fileLocation: string | null = null;
  if (component?.filePath) {
    fileLocation = component.lineNumber
      ? `${component.filePath}:${component.lineNumber}`
      : component.filePath;
  }

  const testId = el.getAttribute('data-testid') || el.getAttribute('data-test');
  const id = el.id && !/^\d/.test(el.id) ? el.id : null;
  const ariaLabel = el.getAttribute('aria-label');
  const textSnippet = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);

  // Build the best search query for VS Code / ripgrep
  let searchQuery = '';
  if (fileLocation) {
    searchQuery = fileLocation;
  } else if (testId) {
    searchQuery = `data-testid="${testId}"`;
  } else if (componentName && classes.searchTokens.length > 0) {
    searchQuery = `${componentName} ${classes.searchTokens.slice(0, 2).join(' ')}`;
  } else if (classes.searchTokens.length > 0) {
    searchQuery = classes.searchTokens.join(' ');
  } else if (id) {
    searchQuery = `id="${id}"`;
  } else if (ariaLabel) {
    searchQuery = `aria-label="${ariaLabel}"`;
  } else if (textSnippet) {
    searchQuery = textSnippet;
  } else {
    searchQuery = `<${tag}`;
  }

  const lines: string[] = [];
  if (fileLocation) lines.push(`File: ${fileLocation}`);
  if (componentName) lines.push(`Component: <${componentName}>`);
  lines.push(`Element: <${tag}>`);
  if (testId) lines.push(`Test ID: ${testId}`);
  if (id) lines.push(`ID: #${id}`);
  if (classes.clean.length > 0) {
    lines.push(`Classes: ${classes.clean.join(' ')}`);
  } else if (classes.raw) {
    lines.push(`Raw Classes: ${classes.raw}`);
  }
  if (textSnippet) lines.push(`Text: "${textSnippet}"`);
  lines.push(`Search: ${searchQuery}`);

  return {
    fileLocation,
    componentName,
    classes,
    searchQuery,
    formattedLocator: lines.join('\n'),
  };
}
