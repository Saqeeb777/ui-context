export interface AssetInfo {
  kind: 'img' | 'svg';
  naturalWidth?: number;
  naturalHeight?: number;
  viewBox?: string | null;
  svgCode?: string;
}

/**
 * Extracts natural dimensions for <img> or viewBox/markup for <svg>.
 */
export function inspectAsset(el: Element): AssetInfo | undefined {
  const tag = el.tagName.toLowerCase();
  if (tag === 'img' && el instanceof HTMLImageElement) {
    return {
      kind: 'img',
      naturalWidth: el.naturalWidth,
      naturalHeight: el.naturalHeight,
    };
  }
  if (tag === 'svg' && el instanceof SVGSVGElement) {
    return {
      kind: 'svg',
      viewBox: el.getAttribute('viewBox'),
      // Cap markup so oversized SVG assets don't bloat store state/persistence.
      svgCode: el.outerHTML.slice(0, 200_000),
    };
  }
  return undefined;
}
