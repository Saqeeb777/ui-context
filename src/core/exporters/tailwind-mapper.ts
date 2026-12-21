import type { ElementContext } from '@/store/inspector-store';

const FONT_SIZE_MAP: Record<number, string> = {
  12: 'text-xs',
  14: 'text-sm',
  16: 'text-base',
  18: 'text-lg',
  20: 'text-xl',
  24: 'text-2xl',
  30: 'text-3xl',
  36: 'text-4xl',
  48: 'text-5xl',
  60: 'text-6xl',
};

const FONT_WEIGHT_MAP: Record<string, string> = {
  '300': 'font-light',
  '400': 'font-normal',
  '500': 'font-medium',
  '600': 'font-semibold',
  '700': 'font-bold',
  '800': 'font-extrabold',
  '900': 'font-black',
};

const SPACING_MAP: Record<number, string> = {
  0: '0',
  2: '0.5',
  4: '1',
  6: '1.5',
  8: '2',
  10: '2.5',
  12: '3',
  16: '4',
  20: '5',
  24: '6',
  28: '7',
  32: '8',
  36: '9',
  40: '10',
  44: '11',
  48: '12',
  56: '14',
  64: '16',
  80: '20',
  96: '24',
};

function mapSpacing(prefix: string, px: number): string | null {
  const rounded = Math.round(px);
  if (rounded === 0) return null;
  if (rounded < 0 && !prefix.startsWith('m')) return null;
  const abs = Math.abs(rounded);
  const token = SPACING_MAP[abs];
  const sign = rounded < 0 ? '-' : '';
  return token ? `${sign}${prefix}-${token}` : `${sign}${prefix}-[${abs}px]`;
}

function mapAllSides(
  axisPrefix: 'p' | 'm',
  prefixTop: string,
  prefixRight: string,
  prefixBottom: string,
  prefixLeft: string,
  sides: { top: number; right: number; bottom: number; left: number }
): string[] {
  const classes: string[] = [];
  const { top, right, bottom, left } = sides;
  if (top === right && right === bottom && bottom === left) {
    const all = mapSpacing(axisPrefix, top);
    if (all) classes.push(all);
    return classes;
  }
  if (top === bottom && left === right) {
    const py = mapSpacing(`${axisPrefix}y`, top);
    const px = mapSpacing(`${axisPrefix}x`, left);
    if (py) classes.push(py);
    if (px) classes.push(px);
    return classes;
  }
  const t = mapSpacing(prefixTop, top);
  const r = mapSpacing(prefixRight, right);
  const b = mapSpacing(prefixBottom, bottom);
  const l = mapSpacing(prefixLeft, left);
  if (t) classes.push(t);
  if (r) classes.push(r);
  if (b) classes.push(b);
  if (l) classes.push(l);
  return classes;
}

function toArbitraryColor(prefix: 'text' | 'bg', color: string): string | null {
  const value = color.trim();
  if (!value || value === 'transparent') return null;
  if (!/^(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\)|[a-zA-Z]+)$/.test(value)) return null;
  const safe = value.replace(/\s+/g, '_');
  return `${prefix}-[${safe}]`;
}

/**
 * Converts an element's computed styles into copyable Tailwind utility classes.
 */
export function toTailwindClasses(ctx: ElementContext): string {
  const classes: string[] = [];
  const { layoutStyles, padding, margin } = ctx;

  if (layoutStyles.display === 'flex') classes.push('flex');
  else if (layoutStyles.display === 'inline-flex') classes.push('inline-flex');
  else if (layoutStyles.display === 'grid') classes.push('grid');
  else if (layoutStyles.display === 'inline-block') classes.push('inline-block');
  else if (layoutStyles.display === 'block') classes.push('block');

  if (layoutStyles.flexDirection === 'column') classes.push('flex-col');
  if (layoutStyles.flexDirection === 'row-reverse') classes.push('flex-row-reverse');
  if (layoutStyles.flexDirection === 'column-reverse') classes.push('flex-col-reverse');
  if (layoutStyles.flexWrap === 'wrap') classes.push('flex-wrap');
  else if (layoutStyles.flexWrap === 'wrap-reverse') classes.push('flex-wrap-reverse');
  if (layoutStyles.justifyContent === 'center') classes.push('justify-center');
  else if (layoutStyles.justifyContent === 'space-between') classes.push('justify-between');
  else if (layoutStyles.justifyContent === 'flex-end') classes.push('justify-end');
  if (layoutStyles.alignItems === 'center') classes.push('items-center');
  else if (layoutStyles.alignItems === 'flex-start') classes.push('items-start');
  else if (layoutStyles.alignItems === 'flex-end') classes.push('items-end');

  if (layoutStyles.gap) {
    const gapPx = parseFloat(layoutStyles.gap);
    if (Number.isFinite(gapPx) && gapPx > 0) {
      const gapClass = mapSpacing('gap', gapPx);
      if (gapClass) classes.push(gapClass);
    }
  }

  const fontPx = Math.round(parseFloat(ctx.fontSize));
  if (FONT_SIZE_MAP[fontPx]) classes.push(FONT_SIZE_MAP[fontPx]);
  else if (!Number.isNaN(fontPx)) classes.push(`text-[${fontPx}px]`);

  if (FONT_WEIGHT_MAP[ctx.fontWeight]) classes.push(FONT_WEIGHT_MAP[ctx.fontWeight]);

  classes.push(...mapAllSides('p', 'pt', 'pr', 'pb', 'pl', padding));
  classes.push(...mapAllSides('m', 'mt', 'mr', 'mb', 'ml', margin));

  const textColor = toArbitraryColor('text', ctx.color);
  if (textColor) classes.push(textColor);
  const bgColor = toArbitraryColor('bg', ctx.backgroundColor);
  if (bgColor) classes.push(bgColor);

  const radiusRaw = layoutStyles.borderRadius.trim();
  const radiusPx = parseFloat(radiusRaw);
  // Tailwind's rounded-* utilities only map a single uniform radius; corners
  // like "8px 8px 0px 0px" must not be reduced to the first value.
  const isUniformRadius = radiusRaw.length > 0 && !/\s/.test(radiusRaw) && !radiusRaw.includes('/');
  if (isUniformRadius) {
    if (radiusRaw.includes('%') && radiusPx >= 50) classes.push('rounded-full');
    else if (radiusPx >= 9999) classes.push('rounded-full');
    else if (radiusPx === 24) classes.push('rounded-3xl');
    else if (radiusPx === 16) classes.push('rounded-2xl');
    else if (radiusPx === 12) classes.push('rounded-xl');
    else if (radiusPx === 8) classes.push('rounded-lg');
    else if (radiusPx === 6) classes.push('rounded-md');
    else if (radiusPx === 4) classes.push('rounded-sm');
    else if (radiusPx === 2) classes.push('rounded-xs');
  }

  return classes.join(' ');
}
