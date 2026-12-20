function escapeAttrValue(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\a ')
    .replace(/\r/g, '\\d ');
}

function escapeIdent(value: string): string {
  try {
    return CSS.escape(value);
  } catch {
    return value.replace(/[^a-zA-Z0-9_-]/g, (ch) => `\\${ch}`);
  }
}

function isUniqueSelector(selector: string, el: Element): boolean {
  try {
    const matches = document.querySelectorAll(selector);
    return matches.length === 1 && matches[0] === el;
  } catch {
    return false;
  }
}

function nthOfType(el: Element): number {
  const parent = el.parentElement;
  if (!parent) return 1;
  let index = 1;
  let sibling = el.previousElementSibling;
  while (sibling) {
    if (sibling.tagName === el.tagName) index++;
    sibling = sibling.previousElementSibling;
  }
  return index;
}

function sameTagSiblings(el: Element): number {
  const parent = el.parentElement;
  if (!parent) return 1;
  let count = 0;
  for (const child of Array.from(parent.children)) {
    if (child.tagName === el.tagName) count++;
  }
  return count;
}

function buildCssPath(el: Element): string {
  if (el === document.documentElement) return 'html';
  if (el === document.body) return 'body';

  const parts: string[] = [];
  let current: Element | null = el;
  let depth = 0;

  while (current && current !== document.body && current !== document.documentElement && depth < 6) {
    const tag = current.tagName.toLowerCase();
    if (current.id && !/^\d/.test(current.id)) {
      parts.unshift(`#${escapeIdent(current.id)}`);
      break;
    }
    const classes = Array.from(current.classList)
      .filter((c) => !c.includes(':') && c.length < 32)
      .slice(0, 2);
    let part = tag;
    if (classes.length > 0) {
      part += `.${classes.map((c) => escapeIdent(c)).join('.')}`;
    }
    if (sameTagSiblings(current) > 1) {
      part += `:nth-of-type(${nthOfType(current)})`;
    }
    parts.unshift(part);
    current = current.parentElement;
    depth++;
  }

  if (current === document.body) parts.unshift('body');
  else if (current === document.documentElement) parts.unshift('html');

  return parts.join(' > ');
}

/**
 * Generates a resilient CSS selector that is safe to pass to querySelector.
 */
export function generateSmartSelector(el: Element): string {
  if (el === document.documentElement) return 'html';
  if (el === document.body) return 'body';

  const testId = el.getAttribute('data-testid');
  if (testId) {
    const candidate = `[data-testid="${escapeAttrValue(testId)}"]`;
    if (isUniqueSelector(candidate, el)) return candidate;
  }

  const dataTest = el.getAttribute('data-test');
  if (dataTest) {
    const candidate = `[data-test="${escapeAttrValue(dataTest)}"]`;
    if (isUniqueSelector(candidate, el)) return candidate;
  }

  if (el.id && !/^\d/.test(el.id)) {
    const candidate = `#${escapeIdent(el.id)}`;
    if (isUniqueSelector(candidate, el)) return candidate;
  }

  const role = el.getAttribute('role');
  const ariaLabel = el.getAttribute('aria-label');
  if (role && ariaLabel) {
    const candidate = `[role="${escapeAttrValue(role)}"][aria-label="${escapeAttrValue(ariaLabel)}"]`;
    if (isUniqueSelector(candidate, el)) return candidate;
  }

  let path = buildCssPath(el);
  if (path && isUniqueSelector(path, el)) return path;

  // Fall back to building a deeper ancestor path from `el` without duplicating intermediate nodes.
  path = '';
  let ancestor: Element | null = el;
  let guard = 0;
  while (ancestor && ancestor !== document.documentElement && guard < 18) {
    const tag = ancestor.tagName.toLowerCase();
    const parent: Element | null = ancestor.parentElement;
    let segment = tag;
    if (ancestor.id && !/^\d/.test(ancestor.id)) {
      segment = `#${escapeIdent(ancestor.id)}`;
      path = path ? `${segment} > ${path}` : segment;
      if (isUniqueSelector(path, el)) return path;
    } else {
      if (parent && sameTagSiblings(ancestor) > 1) {
        segment += `:nth-of-type(${nthOfType(ancestor)})`;
      }
      path = path ? `${segment} > ${path}` : segment;
      if (isUniqueSelector(path, el)) return path;
    }
    ancestor = parent;
    guard++;
  }
  return path || el.tagName.toLowerCase();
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
