# UI Context Inspector

A modern, zero-DevTools **Manifest V3 browser extension** for frontend developers to inspect DOM elements, typography, layout, React/Vue components, source file locations, accessibility contrast, and design tokens—all from a sleek, resizable floating HUD.

---

## Key Features

### Inspect Tab
- **Hover & Lock (`Click` / `Esc`):** Hover any element to inspect; click to lock it so you can interact with the HUD, tweak styles, or walk the DOM tree (`↑` / `↓`).
- **Component & Source Mapping:** Detects **React** (`__reactFiber$`, `_debugSource`, `memoizedProps`) and **Vue** (`__vueParentComponent`, `__file`) components and links directly to your IDE (`vscode://`, `cursor://`, `windsurf://`, `zed://`).
- **Typography & Colors:** Displays tag, ID, classes, dimensions, `font-family`, `px`/`rem` font size, weight, text/background colors, and matched `:root` CSS custom properties (`var(--...)`).
- **Smart Selector & Layout Doctor:** Generates resilient selectors (`data-testid`, `#id`, `getByRole`, or minimal CSS path) and flags `z-index` static traps, `sticky` overflow blockers, and horizontal overflow.
- **WCAG 2.1 Contrast & a11y Audit:** Computes effective background luminance, `AA` / `AAA` / `Fail` badges, and missing `alt` / `aria-label` warnings.
- **Live Style Tweaker:** Edit `Font Size`, `Padding`, and `Text Color` (with native color picker) live on the page, **Reset** inline edits, or copy the CSS diff.
- **Pin & Side-by-Side Diff:** Pin up to 2 elements to compare their dimensions, typography, and differing styles.
- **One-Click Exports:** Copy **CSS**, **Tailwind** utility classes, or **Markdown** context, or capture a cropped **PNG screenshot** of the element.

### Box & Layout Tab
- **Visual Box-Model Diagram:** Interactive Margin → Border → Padding → Content diagram with exact pixel values.
- **Flex/Grid & Motion:** Displays `display`, `position`, `z-index`, `overflow`, `flex-direction`, `gap`, `justify-content` / `align-items`, `border-radius`, `transition`, and `animation`.

### Page Audit Tab
- **One-Click Page Scan:** Reports total DOM nodes, all unique `font-family` and `font-size` values, color swatches, loaded `@font-face` rules, and downloadable `.svg` assets.

### Viewport & Overlay Tools
- **Live Breakpoint Badge:** Shows the current Tailwind breakpoint (`xs`–`2xl`) and viewport width.
- **8px Baseline Grid:** Toggleable page-wide alignment grid.
- **Figma-Style Alt-Measure:** Hold `Alt` while locked on an element to draw distance redlines to its parent container.
- **Re-render Highlighter:** Flash elements when they mutate/re-render.
- **Native Eyedropper:** Pick any pixel color from the screen and copy its hex value.

---

## Installation (Chrome / Edge)

1. Clone and build:
   ```bash
   npm install
   npm run build
   ```
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the `dist/` folder.
4. Press `Alt+I` (or click the extension icon) on any webpage.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Alt + I` | Toggle UI Context Inspector |
| `Click` | Lock / Unlock hovered element |
| `↑` / `↓` | Walk to parent / first child (when locked) |
| `Alt` (hold) | Show Figma-style distance redlines (when locked) |
| `Esc` | Unlock element, or close inspector |

---

## Development

```bash
npm run dev        # Start Vite dev server
npm run typecheck  # Run strict TypeScript check (tsc --noEmit)
npm run build      # Typecheck + build Manifest V3 bundle into dist/
```

---

## Documentation
- [Architecture & Data Flow](docs/ARCHITECTURE.md)
- [Feature Reference](docs/FEATURES.md)
