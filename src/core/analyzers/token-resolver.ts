let colorProbe: CanvasRenderingContext2D | null | undefined;

/**
 * Canonicalizes any CSS color (named, hex, rgb/hsl) into the same form the
 * browser reports from getComputedStyle. Returns null for non-color values.
 */
function canonicalColor(value: string): string | null {
  try {
    if (typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && !CSS.supports('color', value)) {
      return null;
    }
    if (colorProbe === undefined) {
      try {
        colorProbe = document.createElement('canvas').getContext('2d');
      } catch {
        colorProbe = null;
      }
    }
    if (!colorProbe) return null;
    colorProbe.fillStyle = '#010203';
    colorProbe.fillStyle = value;
    return normalizeTokenValue(String(colorProbe.fillStyle));
  } catch {
    return null;
  }
}

function normalizeTokenValue(value: string): string {
  const trimmed = value.trim().toLowerCase().replace(/\s+/g, ' ');
  // Expand 3/4-digit hex (e.g. #fff -> #ffffff) so tokens match computed colors.
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }
  if (/^#[0-9a-f]{4}$/.test(trimmed)) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}${trimmed[4]}${trimmed[4]}`;
  }
  if (/^rgba?\(/.test(trimmed)) {
    return trimmed.replace(/\s*,\s*/g, ', ').replace(/,\s*\)/g, ')');
  }
  return trimmed;
}

/**
 * Matches an element's resolved color or fontSize against :root CSS custom properties.
 */
export function resolveCssTokens(colorHex: string, fontSize: string): string[] {
  const rootStyle = window.getComputedStyle(document.documentElement);
  const matches: string[] = [];
  const targetColor = normalizeTokenValue(colorHex);
  const targetSize = normalizeTokenValue(fontSize);

  for (let i = 0; i < rootStyle.length && matches.length < 3; i++) {
    const prop = rootStyle[i];
    if (!prop.startsWith('--')) continue;
    const raw = rootStyle.getPropertyValue(prop).trim();
    if (!raw) continue;
    const val = normalizeTokenValue(raw);
    if (val === targetColor || val === targetSize) {
      matches.push(`var(${prop})`);
      continue;
    }
    // Handle equivalent color formats (e.g. --brand: #f00 vs rgb(255, 0, 0)).
    if (val !== targetSize) {
      const rawCanonical = canonicalColor(raw);
      if (rawCanonical && rawCanonical === targetColor) {
        matches.push(`var(${prop})`);
      }
    }
  }

  return matches;
}
