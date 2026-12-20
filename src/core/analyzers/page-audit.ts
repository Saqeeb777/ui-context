import { formatColor } from '@/utils/formatters';

export interface PageAuditResult {
  totalNodes: number;
  fonts: string[];
  fontSizes: string[];
  colors: string[];
  svgs: { id: string; markup: string }[];
  loadedFonts: string[];
}

/**
 * Scans the current document for unique fonts, font sizes, colors, SVGs, and DOM weight.
 */
export function runPageAudit(maxNodes = 1500): PageAuditResult {
  const body = document.body;
  if (!body) {
    return { totalNodes: 0, fonts: [], fontSizes: [], colors: [], svgs: [], loadedFonts: [] };
  }

  const all = Array.from(body.querySelectorAll('*')).slice(0, maxNodes);
  const fonts = new Set<string>();
  const fontSizes = new Set<string>();
  const colors = new Set<string>();
  const svgs: { id: string; markup: string }[] = [];

  for (const el of all) {
    const s = window.getComputedStyle(el);
    const font = s.fontFamily.split(',')[0]?.replace(/['"]/g, '').trim();
    if (font) fonts.add(font);
    if (s.fontSize) fontSizes.add(s.fontSize);
    const color = formatColor(s.color);
    if (color && color !== 'transparent') colors.add(color);

    if (el.tagName.toLowerCase() === 'svg' && svgs.length < 12) {
      svgs.push({
        id: el.id || `svg-${svgs.length + 1}`,
        markup: el.outerHTML.slice(0, 100_000),
      });
    }
  }

  const loadedFonts = Array.from(document.fonts || [])
    .filter((f) => f.status === 'loaded')
    .map((f) => `${f.family} (${f.weight})`)
    .filter((v, i, arr) => arr.indexOf(v) === i)
    .slice(0, 10);

  return {
    totalNodes: body.querySelectorAll('*').length,
    fonts: Array.from(fonts).slice(0, 12),
    fontSizes: Array.from(fontSizes).sort((a, b) => parseFloat(a) - parseFloat(b)).slice(0, 16),
    colors: Array.from(colors).slice(0, 18),
    svgs,
    loadedFonts,
  };
}
