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
    let resolved = String(colorProbe.fillStyle);
    if (resolved.toLowerCase() === '#010203') {
      // Re-probe with another sentinel to distinguish an invalid value from a
      // real color that canonicalizes to #010203.
      colorProbe.fillStyle = '#040506';
      colorProbe.fillStyle = value;
      const second = String(colorProbe.fillStyle);
      if (second.toLowerCase() === '#040506') return null;
      resolved = second;
    }
    return normalizeTokenValue(resolved);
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

const FONT_SIZE_TOKEN_NAME_RE =
  /(font|text|type|heading|title|body|copy|caption|label|display|leading|line-height|tracking)/i;
const NON_SIZE_TOKEN_NAME_RE =
  /(space|spacing|gap|padding|margin|radius|inset|width|height|border|grid|column|row|offset|translate|shadow)/i;

function isFontSizeTokenName(prop: string): boolean {
  const name = prop.slice(2);
  return FONT_SIZE_TOKEN_NAME_RE.test(name) && !NON_SIZE_TOKEN_NAME_RE.test(name);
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
    if (val === targetColor || canonicalColor(raw) === targetColor) {
      matches.push(`var(${prop})`);
      continue;
    }
    // Only treat length matches as font-size tokens when the token name looks
    // font-related, so spacing/sizing tokens (e.g. --space-4: 16px) don't match.
    if (val === targetSize && isFontSizeTokenName(prop)) {
      matches.push(`var(${prop})`);
    }
  }

  return matches;
}
