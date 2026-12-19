export interface A11yAudit {
  contrastRatio: number | null;
  wcagAA: boolean | null;
  wcagAAA: boolean | null;
  role: string | null;
  issues: string[];
}

function parseRgb(cssColor: string): [number, number, number] | null {
  const match = cssColor.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Resolves the nearest non-transparent background color up the DOM tree.
 */
function getEffectiveBackground(el: Element): [number, number, number] {
  let current: Element | null = el;
  while (current) {
    const bg = window.getComputedStyle(current).backgroundColor;
    const match = bg.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
    if (match) {
      const alpha = match[4] !== undefined ? Number(match[4]) : 1;
      if (alpha > 0.1) {
        return [Number(match[1]), Number(match[2]), Number(match[3])];
      }
    }
    current = current.parentElement;
  }
  return [255, 255, 255];
}

/**
 * Runs a quick WCAG 2.1 contrast and accessibility check on the element.
 */
export function auditA11y(el: Element): A11yAudit {
  const style = window.getComputedStyle(el);
  const fg = parseRgb(style.color);
  const bg = getEffectiveBackground(el);

  let contrastRatio: number | null = null;
  let wcagAA: boolean | null = null;
  let wcagAAA: boolean | null = null;

  if (fg) {
    const l1 = relativeLuminance(fg);
    const l2 = relativeLuminance(bg);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    contrastRatio = Math.round(ratio * 100) / 100;
    const isLargeText = parseFloat(style.fontSize) >= 18 || (parseFloat(style.fontSize) >= 14 && Number(style.fontWeight) >= 700);
    wcagAA = contrastRatio >= (isLargeText ? 3 : 4.5);
    wcagAAA = contrastRatio >= (isLargeText ? 4.5 : 7);
  }

  const issues: string[] = [];
  if (el.tagName === 'IMG' && !el.hasAttribute('alt')) {
    issues.push('Missing alt attribute');
  }
  if (el.tagName === 'BUTTON' && !el.textContent?.trim() && !el.getAttribute('aria-label')) {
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
