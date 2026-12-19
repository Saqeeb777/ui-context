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
