export interface DistanceGuide {
  axis: 'x' | 'y';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  distance: number;
}

/**
 * Computes Figma-style distance redlines from the selected element to its parent container.
 */
export function measureDistancesToParent(el: Element): DistanceGuide[] {
  const parent = el.parentElement;
  if (!parent || parent === document.documentElement) return [];

  const r = el.getBoundingClientRect();
  const p = parent.getBoundingClientRect();
  const guides: DistanceGuide[] = [];

  const top = Math.round(r.top - p.top);
  const bottom = Math.round(p.bottom - r.bottom);
  const left = Math.round(r.left - p.left);
  const right = Math.round(p.right - r.right);

  const midX = r.left + r.width / 2;
  const midY = r.top + r.height / 2;

  if (top > 0) guides.push({ axis: 'y', x1: midX, y1: p.top, x2: midX, y2: r.top, distance: top });
  if (bottom > 0) guides.push({ axis: 'y', x1: midX, y1: r.bottom, x2: midX, y2: p.bottom, distance: bottom });
  if (left > 0) guides.push({ axis: 'x', x1: p.left, y1: midY, x2: r.left, y2: midY, distance: left });
  if (right > 0) guides.push({ axis: 'x', x1: r.right, y1: midY, x2: p.right, y2: midY, distance: right });

  return guides;
}
