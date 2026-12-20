export interface A11yAudit {
  contrastRatio: number | null;
  wcagAA: boolean | null;
  wcagAAA: boolean | null;
  role: string | null;
  issues: string[];
}

interface ParsedColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function parseAlpha(raw?: string): number {
  if (raw === undefined) return 1;
  if (raw.endsWith('%')) {
    const n = Number(raw.slice(0, -1));
    return Number.isFinite(n) ? clamp(n / 100, 0, 1) : 1;
  }
  const n = Number(raw);
  return Number.isFinite(n) ? clamp(n, 0, 1) : 1;
}

function parseRgbChannel(raw: string): number {
  if (raw.endsWith('%')) {
    const n = Number(raw.slice(0, -1));
    return Number.isFinite(n) ? clamp((n / 100) * 255, 0, 255) : 0;
  }
  return clamp(Number(raw), 0, 255);
}

function parseSrgbFloat(raw: string): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  return clamp(n <= 1 ? n * 255 : n, 0, 255);
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 1);
  const light = clamp(l, 0, 1);
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

function parseCssColor(cssColor: string): ParsedColor | null {
  const value = cssColor.trim().toLowerCase();
  if (!value || value === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };

  if (value.startsWith('#')) {
    const hex = value.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      const a = hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1;
      if ([r, g, b].some(Number.isNaN)) return null;
      return { r, g, b, a };
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
      if ([r, g, b].some(Number.isNaN)) return null;
      return { r, g, b, a };
    }
    return null;
  }

  let match = value.match(
    /^rgba?\(\s*([\d.]+%?)\s*,\s*([\d.]+%?)\s*,\s*([\d.]+%?)(?:\s*,\s*([\d.]+%?))?\s*\)$/
  );
  if (match) {
    return {
      r: parseRgbChannel(match[1]),
      g: parseRgbChannel(match[2]),
      b: parseRgbChannel(match[3]),
      a: parseAlpha(match[4]),
    };
  }

  match = value.match(
    /^rgba?\(\s*([\d.]+%?)\s+([\d.]+%?)\s+([\d.]+%?)(?:\s*\/\s*([\d.]+%?))?\s*\)$/
  );
  if (match) {
    return {
      r: parseRgbChannel(match[1]),
      g: parseRgbChannel(match[2]),
      b: parseRgbChannel(match[3]),
      a: parseAlpha(match[4]),
    };
  }

  match = value.match(
    /^color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/
  );
  if (match) {
    return {
      r: parseSrgbFloat(match[1]),
      g: parseSrgbFloat(match[2]),
      b: parseSrgbFloat(match[3]),
      a: parseAlpha(match[4]),
    };
  }

  match = value.match(
    /^hsla?\(\s*([\d.]+)(?:deg)?\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%(?:\s*,\s*([\d.]+%?))?\s*\)$/
  );
  if (match) {
    const [r, g, b] = hslToRgb(Number(match[1]), Number(match[2]) / 100, Number(match[3]) / 100);
    return { r, g, b, a: parseAlpha(match[4]) };
  }

  match = value.match(
    /^hsla?\(\s*([\d.]+)(?:deg)?\s+([\d.]+)%\s+([\d.]+)%(?:\s*\/\s*([\d.]+%?))?\s*\)$/
  );
  if (match) {
    const [r, g, b] = hslToRgb(Number(match[1]), Number(match[2]) / 100, Number(match[3]) / 100);
    return { r, g, b, a: parseAlpha(match[4]) };
  }

  return null;
}

function compositeOver(foreground: ParsedColor, background: ParsedColor): ParsedColor {
  const a = foreground.a + background.a * (1 - foreground.a);
  if (a <= 0) return { r: 0, g: 0, b: 0, a: 0 };
  const blend = (fg: number, bg: number) =>
    (fg * foreground.a + bg * background.a * (1 - foreground.a)) / a;
  return {
    r: blend(foreground.r, background.r),
    g: blend(foreground.g, background.g),
    b: blend(foreground.b, background.b),
    a,
  };
}

function relativeLuminance({ r, g, b }: ParsedColor): number {
  const toLinear = (c: number) => {
    const s = clamp(c / 255, 0, 1);
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Composites ancestor background colors from the document root down to the
 * element, accounting for translucent backgrounds.
 */
function getEffectiveBackground(el: Element): ParsedColor {
  const chain: Element[] = [];
  let current: Element | null = el;
  while (current) {
    chain.unshift(current);
    current = current.parentElement;
  }

  let effective: ParsedColor = { r: 255, g: 255, b: 255, a: 1 };
  for (const node of chain) {
    const bg = parseCssColor(window.getComputedStyle(node).backgroundColor);
    if (bg && bg.a > 0) {
      effective = compositeOver(bg, effective);
    }
  }
  return effective;
}

function hasAccessibleButtonName(el: Element): boolean {
  if (el.textContent?.trim()) return true;
  if (el.getAttribute('aria-label')?.trim()) return true;
  if (el.getAttribute('aria-labelledby')?.trim()) return true;
  if (el.getAttribute('title')?.trim()) return true;
  const titled = el.querySelector('svg title, img[alt]');
  if (titled) {
    if (titled.tagName.toLowerCase() === 'title' && titled.textContent?.trim()) return true;
    if (titled.getAttribute('alt')?.trim()) return true;
  }
  return false;
}

/**
 * Runs a quick WCAG 2.1 contrast and accessibility check on the element.
 */
export function auditA11y(el: Element): A11yAudit {
  const style = window.getComputedStyle(el);
  const fgRaw = parseCssColor(style.color);
  const bg = getEffectiveBackground(el);

  let contrastRatio: number | null = null;
  let wcagAA: boolean | null = null;
  let wcagAAA: boolean | null = null;

  if (fgRaw) {
    const fg = compositeOver(fgRaw, bg);
    const l1 = relativeLuminance(fg);
    const l2 = relativeLuminance(bg);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    contrastRatio = Math.round(ratio * 100) / 100;

    const fontSize = parseFloat(style.fontSize);
    const weightRaw = style.fontWeight;
    const fontWeight = weightRaw === 'bold' ? 700 : Number(weightRaw) || 400;
    // WCAG large text: >= 24px regular, or >= 18.66px bold (18pt / 14pt).
    const isLargeText = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
    wcagAA = contrastRatio >= (isLargeText ? 3 : 4.5);
    wcagAAA = contrastRatio >= (isLargeText ? 4.5 : 7);
  }

  const issues: string[] = [];
  if (el.tagName === 'IMG' && !el.hasAttribute('alt')) {
    issues.push('Missing alt attribute');
  }
  if (el.tagName === 'INPUT' && (el as HTMLInputElement).type === 'image' && !el.getAttribute('alt')) {
    issues.push('Image input missing alt attribute');
  }
  if (el.tagName === 'BUTTON' && !hasAccessibleButtonName(el)) {
    issues.push('Icon button missing aria-label');
  }

  return {
    contrastRatio,
    wcagAA,
    wcagAAA,
    role: el.getAttribute('role'),
    issues,
  };
}
