/**
 * Matches an element's resolved color or fontSize against :root CSS custom properties.
 */
export function resolveCssTokens(colorHex: string, fontSize: string): string[] {
  const rootStyle = window.getComputedStyle(document.documentElement);
  const matches: string[] = [];

  for (let i = 0; i < rootStyle.length && matches.length < 3; i++) {
    const prop = rootStyle[i];
    if (!prop.startsWith('--')) continue;
    const val = rootStyle.getPropertyValue(prop).trim().toLowerCase();
    if (val === colorHex.toLowerCase() || val === fontSize.toLowerCase()) {
      matches.push(`var(${prop})`);
    }
  }

  return matches;
}
