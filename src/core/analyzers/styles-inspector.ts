export interface LayoutStyles {
  display: string;
  position: string;
  zIndex: string;
  overflow: string;
  flexDirection?: string;
  flexWrap?: string;
  justifyContent?: string;
  alignItems?: string;
  gap?: string;
  gridTemplateColumns?: string;
  borderRadius: string;
  boxShadow: string;
  opacity: string;
  transition?: string;
  animation?: string;
  border: {
    top: number;
    right: number;
    bottom: number;
    left: number;
  };
}

/**
 * Extracts DevTools-level layout, flex/grid, border, and visual styles.
 */
export function extractLayoutStyles(el: Element): LayoutStyles {
  const s = window.getComputedStyle(el);
  const isFlex = s.display.includes('flex');
  const isGrid = s.display.includes('grid');

  return {
    display: s.display,
    position: s.position,
    zIndex: s.zIndex,
    overflow: s.overflow,
    ...(isFlex || isGrid
      ? {
          flexDirection: s.flexDirection,
          justifyContent: s.justifyContent,
          alignItems: s.alignItems,
          gap: s.gap,
        }
      : {}),
    ...(isFlex ? { flexWrap: s.flexWrap } : {}),
    ...(isGrid ? { gridTemplateColumns: s.gridTemplateColumns } : {}),
    borderRadius: s.borderRadius,
    boxShadow: s.boxShadow === 'none' ? 'none' : s.boxShadow,
    opacity: s.opacity,
    ...(s.transitionDuration && s.transitionDuration !== '0s'
      ? { transition: `${s.transitionProperty} ${s.transitionDuration} ${s.transitionTimingFunction}` }
      : {}),
    ...(s.animationName && s.animationName !== 'none'
      ? { animation: `${s.animationName} ${s.animationDuration}` }
      : {}),
    border: {
      top: parseFloat(s.borderTopWidth) || 0,
      right: parseFloat(s.borderRightWidth) || 0,
      bottom: parseFloat(s.borderBottomWidth) || 0,
      left: parseFloat(s.borderLeftWidth) || 0,
    },
  };
}
