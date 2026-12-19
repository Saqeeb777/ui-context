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
};

const FONT_WEIGHT_MAP: Record<string, string> = {
  '300': 'font-light',
  '400': 'font-normal',
  '500': 'font-medium',
  '600': 'font-semibold',
  '700': 'font-bold',
  '800': 'font-extrabold',
};

const SPACING_MAP: Record<number, string> = {
  0: '0',
  4: '1',
  8: '2',
  12: '3',
  16: '4',
  20: '5',
  24: '6',
  32: '8',
  40: '10',
  48: '12',
};

function mapSpacing(prefix: string, px: number): string | null {
  if (px <= 0) return null;
  const rounded = Math.round(px);
  const token = SPACING_MAP[rounded];
  return token ? `${prefix}-${token}` : `${prefix}-[${rounded}px]`;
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

  if (layoutStyles.flexDirection === 'column') classes.push('flex-col');
  if (layoutStyles.justifyContent === 'center') classes.push('justify-center');
  else if (layoutStyles.justifyContent === 'space-between') classes.push('justify-between');
  if (layoutStyles.alignItems === 'center') classes.push('items-center');

  const fontPx = Math.round(parseFloat(ctx.fontSize));
  if (FONT_SIZE_MAP[fontPx]) classes.push(FONT_SIZE_MAP[fontPx]);
  else if (!Number.isNaN(fontPx)) classes.push(`text-[${fontPx}px]`);

  if (FONT_WEIGHT_MAP[ctx.fontWeight]) classes.push(FONT_WEIGHT_MAP[ctx.fontWeight]);

  if (padding.top === padding.bottom && padding.left === padding.right) {
    if (padding.top === padding.left && padding.top > 0) {
      const p = mapSpacing('p', padding.top);
      if (p) classes.push(p);
    } else {
      const py = mapSpacing('py', padding.top);
      const px = mapSpacing('px', padding.left);
      if (py) classes.push(py);
      if (px) classes.push(px);
    }
  }

  if (margin.top > 0 && margin.top === margin.bottom && margin.left === margin.right && margin.top === margin.left) {
    const m = mapSpacing('m', margin.top);
    if (m) classes.push(m);
  }

  const radiusPx = parseFloat(layoutStyles.borderRadius);
  if (radiusPx >= 9999) classes.push('rounded-full');
  else if (radiusPx === 12) classes.push('rounded-xl');
  else if (radiusPx === 8) classes.push('rounded-lg');
  else if (radiusPx === 6) classes.push('rounded-md');
  else if (radiusPx === 4) classes.push('rounded');

  return classes.join(' ');
}
