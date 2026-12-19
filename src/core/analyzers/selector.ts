/**
 * Generates a resilient selector for testing (Playwright/Cypress) or CSS.
 */
export function generateSmartSelector(el: Element): string {
  const testId = el.getAttribute('data-testid') || el.getAttribute('data-test');
  if (testId) return `[data-testid="${testId}"]`;

  if (el.id && !/^\d/.test(el.id)) {
    return `#${CSS.escape(el.id)}`;
  }

  const role = el.getAttribute('role');
  const ariaLabel = el.getAttribute('aria-label');
  if (role && ariaLabel) {
    return `getByRole('${role}', { name: '${ariaLabel}' })`;
  }

  const parts: string[] = [];
  let current: Element | null = el;
  let depth = 0;

  while (current && current !== document.body && depth < 4) {
    let part = current.tagName.toLowerCase();
    if (current.id && !/^\d/.test(current.id)) {
      parts.unshift(`#${CSS.escape(current.id)}`);
      break;
    }
    const classes = Array.from(current.classList)
      .filter((c) => !c.includes(':') && c.length < 28)
      .slice(0, 2);
    if (classes.length > 0) {
      part += `.${classes.map((c) => CSS.escape(c)).join('.')}`;
    }
    parts.unshift(part);
    current = current.parentElement;
    depth++;
  }

  return parts.join(' > ');
}

/**
 * Returns a short DOM breadcrumb path (up to 4 ancestors).
 */
export function getDomBreadcrumb(el: Element): string[] {
  const trail: string[] = [];
  let current: Element | null = el;
  let depth = 0;

  while (current && current !== document.documentElement && depth < 4) {
    const tag = current.tagName.toLowerCase();
    const id = current.id ? `#${current.id}` : '';
    trail.unshift(`${tag}${id}`);
    current = current.parentElement;
    depth++;
  }

  return trail;
}
