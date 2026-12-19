import type { ElementContext } from '@/store/inspector-store';

export interface StyleDiffRow {
  property: string;
  first: string;
  second: string;
}

/**
 * Compares two ElementContext snapshots and returns only properties that differ.
 */
export function diffElementStyles(a: ElementContext, b: ElementContext): StyleDiffRow[] {
  const pairs: [string, string, string][] = [
    ['size', `${a.width}×${a.height}`, `${b.width}×${b.height}`],
    ['font-family', a.fontFamily, b.fontFamily],
    ['font-size', a.fontSize, b.fontSize],
    ['font-weight', a.fontWeight, b.fontWeight],
    ['color', a.color, b.color],
    ['background', a.backgroundColor, b.backgroundColor],
    ['display', a.layoutStyles.display, b.layoutStyles.display],
    ['padding', `${a.padding.top}/${a.padding.right}/${a.padding.bottom}/${a.padding.left}`, `${b.padding.top}/${b.padding.right}/${b.padding.bottom}/${b.padding.left}`],
    ['margin', `${a.margin.top}/${a.margin.right}/${a.margin.bottom}/${a.margin.left}`, `${b.margin.top}/${b.margin.right}/${b.margin.bottom}/${b.margin.left}`],
  ];

  return pairs
    .filter(([, v1, v2]) => v1 !== v2)
    .map(([property, first, second]) => ({ property, first, second }));
}
