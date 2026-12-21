# Feature Reference

This document lists every feature exposed by UI Context Inspector, including controls, supported formats, and edge-case behavior.

---

## 1. Element Tab

### Component & Source Mapping
- Detects **React** and **Vue** components through the MAIN-world bridge.
- Shows framework badge (`REACT` / `VUE` / `DOM`), component name, serialized props (up to 8), and source file/line.
- Opens the source location in the selected IDE:
  - VS Code (`vscode://`)
  - Cursor (`cursor://`)
  - Windsurf (`windsurf://`)
  - Zed (`zed://`)
- IDE preference is persisted in `chrome.storage.local`.
- Paths with unsupported schemes or unsafe characters are rejected; POSIX and Windows paths are normalized before building the IDE link.

### Element Summary
- Tag, ID, classes, dimensions, breadcrumb, text snippet, and stable selector.
- Typography: `font-family`, `font-size` (px + rem), weight, line-height, text/background colors.
- Matches computed values against `:root` CSS custom properties (`var(--...)`).
- Generates CSS-safe selectors using `data-testid`, `data-test`, `#id`, `getByRole`-style attributes, and a minimal fallback path.
- Highlights extension-owned UI so it never interferes with picking.

### Layout Checks
Automatically warns when:
- `z-index` is applied to a `position: static` element.
- `position: sticky` is blocked by an ancestor with `overflow: hidden | clip`.
- Element width exceeds the viewport width.

### WCAG 2.1 Contrast & Accessibility
- Walks up the DOM to resolve the effective background color (handles transparency).
- Computes contrast ratio and displays `AA`, `AAA`, or `Fail`.
- Flags missing `alt` on images and missing accessible labels on interactive elements.

### Preview Edits (Live Style Preview)
- Edit `font-size`, `padding`, and `color` live on the selected element.
- Native `<input type="color">` support.
- **Reset** restores original inline styles and live text.
- **Copy CSS** copies the tweaked declarations.
- Live text editing supports up to 8 text nodes and restores originals when selection changes or the HUD closes.

### Exports
- **Copy CSS** — computed/tweaked styles.
- **Copy Tailwind** — mapped utility classes.
- **Copy Summary** — structured element context as Markdown for AI agents.
- **Copy SVG** — available when the selected element is an SVG.
- **PNG** — captures only the selected element (no HUD/overlays) and saves to `Downloads/UI-Context-Inspector/ui-context-<tag>-<timestamp>.png`.

---

## 2. Spacing Tab

- **Box-Model Diagram:** Visualizes margin → border → padding → content with exact values.
- **Computed Layout:** Shows `display`, `position`, `z-index`, `overflow`, `flex-direction`, `flex-wrap`, `gap`, `justify-content`, `align-items`, `border-radius`, `transition`, and `animation`.

---

## 3. Page Scan Tab

- Scans up to **1,500 DOM nodes**.
- Reports:
  - total DOM node count
  - unique `font-family` values (up to 12)
  - font-size scale (up to 16)
  - color swatches (up to 18)
  - loaded `@font-face` rules (up to 10)
  - SVG assets (up to 12, markup capped at 100 KB each) with safe one-click `.svg` download
- SVG download sanitizes the filename, appends/clicks/removes the temporary link, and revokes the blob URL after a delay.

---

## 4. Toolbar & Overlay Controls

- **Breakpoint Badge:** Live Tailwind breakpoint (`xs`–`2xl`) and viewport width.
- **Pick a Color (Eyedropper):** Uses the native EyeDropper API where supported; copies the picked hex value. Shows a toast when unsupported.
- **Layout Grid:** 12 / 8 / 4 column overlay with responsive gutters and margins.
- **Camera (PNG button):**
  - Hides the entire extension host during capture.
  - Auto-scrolls offscreen elements into view.
  - Crops exactly to the element's viewport rect, accounting for zoom/DPR.
  - Saves via `chrome.downloads` into `Downloads/UI-Context-Inspector/`.
  - Reuses a recent capture for 500 ms when the page has not changed (to respect Chrome's `captureVisibleTab` rate limit).
  - Restores extension visibility even when capture fails.
- **Collapse Panel:** Shrinks the panel to a draggable pill; click to reopen.
- **How to Use (Help):** Built-in guide explaining every tab, tool, and shortcut in plain language.
- **Resize Handle:** Drag the bottom-right corner to adjust HUD width (`340px`–`720px`).
- **Draggable HUD:** Drag the header to reposition; position is clamped inside the viewport.

---

## 5. Notes

### Creating Notes
- Shortcut: `Shift + Click` any element.
- Or click **Add note** in the panel header bar.
- Fields:
  - **Type of note:** Fix bug, Layout, Style, Accessibility, Content, Remove
  - **Priority:** `blocking`, `major`, `minor`
  - **Comment:** free text (supports `Shift+Enter` for newline; `Enter` saves; IME composition is ignored)
- Optional screenshot preview via **Add screenshot**.

### Add Screenshot (Region Capture)
- Drag a region on the page to capture a clean cropped PNG.
- Extension UI is hidden during capture.
- Result is copied to the clipboard when `ClipboardItem`/`navigator.clipboard.write` are available, otherwise shows a toast to copy from the Notes tab.
- Cancels with `Esc`.

### Notes Tab
- Numbered annotation list with intent color markers and priority badges.
- Click a marker or list item to focus it.
- Edit comments inline.
- Re-bind an existing note to a different element.
- Copy or download per-note PNG screenshots.
- Copy all notes as a prompt:
  - **AI prompt** (`agent`) — detailed Markdown for coding agents
  - **Short** (`concise`) — compact summary
  - **JSON** (`json`) — structured JSON
- Clear all notes (persisted as empty for the current URL).

### Persistence
- Annotations are saved per URL (`origin + pathname + search + hash`) in `chrome.storage.local`.
- Includes comment, intent, priority, context snapshot, selector, rect, and optional screenshot.
- Reloaded on page load and SPA route changes (`popstate`, `hashchange`, Navigation API).
- Stored data is sanitized on hydrate; malformed entries are skipped.
- Storage failures show a non-blocking toast.

---

## 6. Error Handling

- `ErrorBoundary` catches React rendering errors inside the Shadow DOM and renders a recoverable fallback.
- `Toast` is mounted above all overlays (top-center, `role="status"`, `aria-live="polite"`).
- Bridge, storage, clipboard, and screenshot failures fail gracefully without crashing the host page.

---

## 7. Permissions

| Permission | Purpose |
| :--- | :--- |
| `activeTab` | Toggle the inspector and capture the visible tab after user action. |
| `storage` | Persist IDE preference and annotations. |
| `unlimitedStorage` | Allow screenshot-heavy annotation persistence. |
| `downloads` | Save PNGs into `Downloads/UI-Context-Inspector/`. |

No host permissions, analytics, remote code, or external API calls are used.

---

## 8. Known Limitations

- Toolbar/shortcut toggles rely on the content script already being injected; tabs opened before an extension reload may need a refresh.
- PNG capture can only include the visible portion of an element larger than the viewport (Chrome `captureVisibleTab` limitation).
- React/Vue source metadata availability depends on the page's dev build and bundler (`_debugSource`, `__file`, etc.).
- Contrast estimation composites background colors only; `background-image`/gradients and element `opacity` are not included in the calculation.
- Elements inside a page's Shadow DOM are inspected at their shadow host, not their internal nodes.
- The website loads Google Fonts from Google's CDN.
