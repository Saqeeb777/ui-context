import type { BoxSpacing, ElementContext } from '@/store/inspector-store';
import { formatColor } from '@/utils/formatters';
import { diagnoseLayout } from '@/core/analyzers/layout-doctor';
import { generateSmartSelector, getDomBreadcrumb } from '@/core/analyzers/selector';
import { auditA11y } from '@/core/analyzers/a11y';
import { extractLayoutStyles } from '@/core/analyzers/styles-inspector';
import { inspectAsset } from '@/core/analyzers/asset-inspector';
import { resolveCssTokens } from '@/core/analyzers/token-resolver';

function parseBoxSpacing(
  style: CSSStyleDeclaration,
  prefix: 'margin' | 'padding'
): BoxSpacing {
  return {
    top: parseFloat(style[`${prefix}Top`]) || 0,
    right: parseFloat(style[`${prefix}Right`]) || 0,
    bottom: parseFloat(style[`${prefix}Bottom`]) || 0,
    left: parseFloat(style[`${prefix}Left`]) || 0,
  };
}

function cleanPageText(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getTextContext(el: Element): Pick<ElementContext, 'textSnippet' | 'section' | 'nearbyText'> {
  const result: Pick<ElementContext, 'textSnippet' | 'section' | 'nearbyText'> = {};

  const rawText = cleanPageText(el.textContent);
  if (rawText) {
    result.textSnippet = rawText.length > 140 ? `${rawText.slice(0, 140)}…` : rawText;
  }

  const sectionEl = el.closest('section, article, main, header, footer');
  const heading = sectionEl?.querySelector('h1, h2, h3, h4');
  const headingText = cleanPageText(heading?.textContent);
  if (headingText) {
    result.section = headingText.length > 80 ? `${headingText.slice(0, 80)}…` : headingText;
  }

  const prevText = cleanPageText(el.previousElementSibling?.textContent);
  if (prevText) {
    result.nearbyText = prevText.length > 60 ? `${prevText.slice(0, 60)}…` : prevText;
  }

  return result;
}

/**
 * Extracts core DOM, box-model, and typography context from an element.
 */
export function analyzeElement(el: Element): ElementContext {
  const style = window.getComputedStyle(el);
  const rect = el.getBoundingClientRect();

  const rawFont = style.fontFamily.split(',')[0]?.replace(/['"]/g, '').trim() || 'system-ui';

  const colorHex = formatColor(style.color);

  return {
    tag: el.tagName.toLowerCase(),
    id: el.id || null,
    classes: Array.from(el.classList),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
    fontFamily: rawFont,
    fontSize: style.fontSize,
    fontWeight: style.fontWeight,
    lineHeight: style.lineHeight,
    color: colorHex,
    backgroundColor: formatColor(style.backgroundColor),
    margin: parseBoxSpacing(style, 'margin'),
    padding: parseBoxSpacing(style, 'padding'),
    selector: generateSmartSelector(el),
    breadcrumb: getDomBreadcrumb(el),
    layoutWarnings: diagnoseLayout(el),
    a11y: auditA11y(el),
    layoutStyles: extractLayoutStyles(el),
    assetInfo: inspectAsset(el),
    cssTokens: resolveCssTokens(colorHex, style.fontSize),
    ...getTextContext(el),
  };
}
