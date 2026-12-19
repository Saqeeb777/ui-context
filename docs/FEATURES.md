# Feature Reference

## 1. Inspect Tab
- **Component & IDE Link:** Displays framework badge (`REACT` / `VUE`), component name, and source file/line. Switch between `VS Code`, `Cursor`, `Windsurf`, and `Zed` (`chrome.storage.local` persisted).
- **Layout Doctor:** Automatically warns on:
  - `z-index` applied to `position: static`
  - `position: sticky` blocked by ancestor `overflow: hidden | clip`
  - Element width exceeding viewport width
- **WCAG 2.1 Contrast:** Walks up the DOM to resolve the effective background color and computes `AA` / `AAA` / `Fail` contrast ratios.
- **Live Style Tweaker:** Edit `Font Size`, `Padding`, and `Text Color` (with `<input type="color">`) live on the selected element, **Reset** inline styles, or **Copy CSS**.
- **Pin & Diff:** Pin 2 elements to see a live diff of differing dimensions, fonts, colors, padding, and margin.

## 2. Box & Layout Tab
- **Box-Model Diagram:** Visualizes `margin`, `border`, `padding`, and `width × height`.
- **Computed Layout:** Shows `display`, `position`, `z-index`, `overflow`, `flex-direction`, `gap`, `justify-content` / `align-items`, `border-radius`, `transition`, and `animation`.

## 3. Page Audit Tab
- **Scan Page:** Audits up to 1,500 DOM nodes for unique `font-family` values, `font-size` scale, color swatches, loaded `@font-face` rules, and downloadable `.svg` assets.

## 4. Toolbar & Overlay Controls
- **Breakpoint Badge:** Live Tailwind breakpoint (`xs`–`2xl`) + viewport width.
- **Pipette (Eyedropper):** Pick any pixel color from the screen and copy its hex code.
- **Re-render Highlighter:** `MutationObserver` flashes elements when they update.
- **8px Baseline Grid:** Viewport-wide `8px` alignment grid.
- **Camera:** Captures and downloads a cropped PNG of the selected element.
- **Resize Handle:** Drag the bottom-right corner of the HUD to resize width (`340px`–`720px`).
