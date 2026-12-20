# Feature Reference

## 1. Inspect Tab
- **Component & IDE Link:** Displays framework badge (`REACT` / `VUE`), component name, and source file/line. Switch between `VS Code`, `Cursor`, `Windsurf`, and `Zed` (`chrome.storage.local` persisted).
- **Layout Doctor:** Automatically warns on:
  - `z-index` applied to `position: static`
  - `position: sticky` blocked by ancestor `overflow: hidden | clip`
  - Element width exceeding viewport width
- **WCAG 2.1 Contrast:** Walks up the DOM to resolve the effective background color and computes `AA` / `AAA` / `Fail` contrast ratios.
- **Live Style Tweaker:** Edit `Font Size`, `Padding`, and `Text Color` (with `<input type="color">`) live on the selected element, **Reset** inline styles, or **Copy CSS**.

## 2. Box & Layout Tab
- **Box-Model Diagram:** Visualizes `margin`, `border`, `padding`, and `width × height`.
- **Computed Layout:** Shows `display`, `position`, `z-index`, `overflow`, `flex-direction`, `gap`, `justify-content` / `align-items`, `border-radius`, `transition`, and `animation`.

## 3. Page Audit Tab
- **Scan Page:** Audits up to 1,500 DOM nodes for unique `font-family` values, `font-size` scale, color swatches, loaded `@font-face` rules, and downloadable `.svg` assets.

## 4. Toolbar & Overlay Controls
- **Breakpoint Badge:** Live Tailwind breakpoint (`xs`–`2xl`) + viewport width.
- **Pipette (Eyedropper):** Pick any pixel color from the screen and copy its hex code.
- **Responsive Column Grid:** Viewport-wide 12 / 8 / 4 column grid overlay with gutters.
- **Camera (PNG button):** Captures only the selected element (extension UI hidden) and saves the cropped PNG to `Downloads/UI-Context-Inspector/`.
- **Resize Handle:** Drag the bottom-right corner of the HUD to resize width (`340px`–`720px`).

## 5. Annotate & Review
- **Annotate Mode / Shift+Click:** Click any element to attach a numbered review note with intent (`fix`, `layout`, `style`, `a11y`, `copy`, `remove`), priority (`blocking`, `major`, `minor`), and optional comment.
- **Snap Region:** Drag a region to capture a clean cropped screenshot (extension UI hidden), copied to the clipboard and attached to the note.
- **Review Tab:** Renumbered annotation list with editable comments, per-note PNG copy/download, element re-bind, and prompt export (`agent`, `concise`, `json`).
- **Persistence:** Notes are saved per page URL in `chrome.storage.local` and reloaded on SPA route changes.

## Permissions
- `activeTab` — toggle the inspector on the current tab and capture screenshots.
- `storage`, `unlimitedStorage` — persist annotations (including snap screenshots) and IDE preference locally.
- `downloads` — save PNG files into `Downloads/UI-Context-Inspector/`.
