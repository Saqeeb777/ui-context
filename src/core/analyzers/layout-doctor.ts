export interface LayoutWarning {
  id: string;
  title: string;
  detail: string;
}

/**
 * Diagnoses common CSS layout traps on the selected element.
 */
export function diagnoseLayout(el: Element): LayoutWarning[] {
  const warnings: LayoutWarning[] = [];
  const style = window.getComputedStyle(el);
  const rect = el.getBoundingClientRect();

  // 1. z-index without positioning
  if (style.zIndex !== 'auto' && style.position === 'static') {
    warnings.push({
      id: 'z-index-static',
      title: 'z-index has no effect',
      detail: 'Element has position: static. Set relative, absolute, fixed, or sticky.',
    });
  }

  // 2. position: sticky blocked by ancestor overflow
  if (style.position === 'sticky') {
    let parent = el.parentElement;
    while (parent && parent !== document.documentElement) {
      const pStyle = window.getComputedStyle(parent);
      if (/(hidden|clip)/.test(pStyle.overflow + pStyle.overflowY + pStyle.overflowX)) {
        warnings.push({
          id: 'sticky-overflow',
          title: 'sticky may be blocked',
          detail: `Ancestor <${parent.tagName.toLowerCase()}> has overflow: ${pStyle.overflow}.`,
        });
        break;
      }
      parent = parent.parentElement;
    }
  }

  // 3. Horizontal overflow beyond viewport
  if (rect.width > window.innerWidth + 1) {
    warnings.push({
      id: 'horizontal-overflow',
      title: 'Exceeds viewport width',
      detail: `Element is ${Math.round(rect.width)}px wide (viewport: ${window.innerWidth}px).`,
    });
  }

  return warnings;
}
