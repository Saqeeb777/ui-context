# Architecture & Data Flow

This document explains how UI Context Inspector is structured, where each piece of code runs, and how data moves between the host page, the extension, and the browser APIs.

---

## Overview

UI Context Inspector is a **Chrome Manifest V3** extension built with:

- **TypeScript** for strict types across modules
- **React 19** for the Shadow DOM UI
- **Zustand** for local extension state
- **Tailwind CSS v4** for scoped styling inside the Shadow DOM
- **Vite 6 + `@crxjs/vite-plugin`** for bundling
- **`javascript-obfuscator`** for production asset obfuscation

The extension never modifies page markup unless the user explicitly uses live editing tools, and it makes no network requests.

To ensure host-page CSS cannot break the extension UI (and vice versa), the HUD, highlighter, popovers, snap overlay, toast, and error boundary all render inside an isolated **Shadow DOM** attached to `#ui-context-inspector-root`.

---

## Runtime Contexts

| Context | Location | Responsibility |
| :--- | :--- | :--- |
| **MAIN world content script** | `src/content/page-bridge.ts` | Reads framework internals (`__reactFiber$`, `__vueParentComponent`) that are only accessible from the page's JavaScript world. Responds to inspection requests with sanitized component metadata. |
| **ISOLATED world content script** | `src/content/index.tsx` | Mounts the Shadow DOM React app, runs DOM/style analyzers, tracks route changes, and listens for toolbar/shortcut toggle messages. |
| **Shadow DOM UI** | `src/ui/**`, `src/store/**` | Renders the HUD, overlays, annotation popover, snap tool, and toast. Owns Zustand state and annotation persistence. |
| **Background service worker** | `src/background/service-worker.ts` | Handles toolbar clicks, the `Alt+I` command, `chrome.tabs.captureVisibleTab`, and `chrome.downloads` with folder-safe PNG filenames. |

---

## High-Level Diagram

```mermaid
flowchart LR
  subgraph Page["Host Page"]
    DOM["DOM / React / Vue"]
    Bridge["page-bridge.ts<br/>(MAIN world)"]
  end

  subgraph Content["Content Script (ISOLATED world)"]
    Picker["useElementPicker"]
    Analyzers["DOM / typography / layout /<br/>a11y / selector / token analyzers"]
    Store["Zustand Store"]
    UI["Shadow DOM UI<br/>(HUD, overlays, toast)"]
  end

  subgraph BG["Service Worker"]
    Toggle["Toolbar / Alt+I toggle"]
    Capture["captureVisibleTab"]
    Download["chrome.downloads"]
  end

  DOM --> Picker
  DOM --> Analyzers
  Analyzers --> Store
  Picker -->|"UI_CTX_INSPECT_REQUEST"| Bridge
  Bridge -->|"UI_CTX_INSPECT_RESPONSE<br/>(sanitized metadata)"| Picker
  Store --> UI
  UI -->|"CAPTURE_ELEMENT_SCREENSHOT"| Capture
  UI -->|"DOWNLOAD_PNG_DATA_URL"| Download
  Toggle -->|"TOGGLE_INSPECTOR"| Store
```

---

## Data Flow

### 1. Element Picking and Analysis

1. `useElementPicker` listens for `mousemove` on the page and throttles updates with `requestAnimationFrame`.
2. Extension UI targets are ignored using `isExtensionElement`.
3. When the hovered target changes, the picker runs analyzers in the content script:
   - `analyzeElement` (`src/core/analyzers/typography.ts`)
   - `analyzeStyles` (`src/core/analyzers/styles-inspector.ts`)
   - `generateSmartSelector` (`src/core/analyzers/selector.ts`)
   - Layout Doctor (`src/core/analyzers/layout-doctor.ts`)
   - Accessibility/contrast (`src/core/analyzers/a11y.ts`)
   - Token resolution (`src/core/analyzers/token-resolver.ts`)
   - Asset inspection (`src/core/analyzers/asset-inspector.ts`)
4. The result is stored in Zustand and rendered by the HUD and highlighter overlay.
5. Clicking locks the element; `↑` / `↓` walks the DOM; `Esc` unlocks or exits.

### 2. Framework Bridge (`page-bridge.ts`)

- Runs in the `MAIN` world so it can read React Fiber and Vue component internals.
- Receives `UI_CTX_INSPECT_REQUEST` messages from the content script, validated by:
  - `event.source === window`
  - a request token pattern (`^[a-zA-Z0-9_-]{8,80}$`)
  - finite numeric coordinates
- Uses the **Adapter Pattern**:
  - `ReactAdapter` — reads `__reactFiber$`, `memoizedProps`, `_debugSource`
  - `VueAdapter` — reads `__vueParentComponent` and `__file`
  - `DomAdapter` — fallback with no framework metadata
- Metadata is sanitized by `sanitizeComponentMetadata` (`src/utils/metadata.ts`) before it reaches the store:
  - control characters stripped, text length capped
  - file paths validated (schemes, quotes, traversal-ish characters rejected)
  - line numbers bounded
  - props limited to 8 safe key/value pairs
- The response is posted back with `getPostMessageTargetOrigin()` (handles opaque origins).

### 3. State and Persistence (`src/store/inspector-store.ts`)

- Single Zustand store holds selection, hover rect, context, HUD position/width, mode, annotations, pending annotation/snap data, toast, and IDE protocol.
- Annotation persistence:
  - Stored per URL under `annotations:<origin><pathname><search><hash>` in `chrome.storage.local`.
  - Write keys are captured at edit time, so a debounced write still lands on the page where the edit happened.
  - Pending writes are flushed before switching pages.
  - Hydration sanitizes stored values (`normalizeContext`, `normalizeProps`, `normalizeAssetInfo`) and rehydrates without crashing on corrupt data.
  - `popstate`, `hashchange`, and the Navigation API's `currententrychange` trigger `switchPage()` for SPA route changes.
  - A mutation counter prevents an in-flight storage read from resurrecting annotations the user explicitly cleared.
- IDE protocol preference is persisted under `ideProtocol`.

### 4. Screenshot Pipeline (`src/utils/screenshot.ts`, service worker)

1. `captureElementScreenshot(element, tag)` ensures the element is connected and scrolls it into view if needed.
2. `captureElementDataUrl(rect)`:
   - Hides `#ui-context-inspector-root` with inline `visibility: hidden !important` so the HUD, overlays, markers, popovers, toast, and snap UI are excluded.
   - Waits two animation frames plus a short compositor delay.
   - Sends `CAPTURE_ELEMENT_SCREENSHOT` to the service worker, which calls `chrome.tabs.captureVisibleTab`.
   - Always restores the host's previous inline visibility in a `finally` block.
3. `cropVisibleTab(dataUrl, rect)`:
   - Uses the captured image dimensions divided by the viewport size to derive the true scale (handles zoom/DPR).
   - Crops exactly to the element's viewport rectangle with no padding or extension UI.
   - Stores a short-lived frame cache (500 ms, keyed by scroll position and viewport size) to respect Chrome's capture rate limits.
4. `downloadPngDataUrl(dataUrl, filename)`:
   - Validates the PNG data URL and sanitizes the filename.
   - Sends `DOWNLOAD_PNG_DATA_URL` to the service worker, which calls `chrome.downloads.download` with:
     - folder `UI-Context-Inspector/`
     - `saveAs: false`
     - `conflictAction: 'uniquify'`
   - Falls back to an anchor download if the extension API is unavailable.

### 5. Overlays and Annotation Notes

- `HighlighterOverlay` renders the margin/padding/element box, grid, distance guides, annotation markers, and hover label.
- `AnnotationPopover` handles note creation (intent, priority, comment, optional screenshot preview) and saves via `addAnnotation`.
- `SnapOverlay` handles drag-to-capture with synchronous drag tracking (pointer events) and copies the result to the clipboard when supported.
- `Review` tab renders saved annotations, supports editing, re-binding to a new element, copying/downloading per-note screenshots, and exporting prompts in `agent`, `concise`, or `json` format.
- `Toast` and `ErrorBoundary` are mounted last so errors/toasts remain visible above all overlays.

---

## Analyzers and Exporters

| Module | Purpose |
| :--- | :--- |
| `analyzers/typography.ts` | Font family/size/weight, line-height, colors, text snippets. |
| `analyzers/styles-inspector.ts` | Display, position, flex/grid, overflow, radius, motion, z-index. |
| `analyzers/layout-doctor.ts` | Static `z-index` trap, sticky overflow blocker, horizontal overflow. |
| `analyzers/a11y.ts` | Effective background detection, WCAG contrast ratio, missing `alt`/`aria-label`. |
| `analyzers/selector.ts` | Stable, CSS-safe selectors (`data-testid`, `#id`, role, fallback path). |
| `analyzers/token-resolver.ts` | Matches computed values to `:root` CSS custom properties. |
| `analyzers/asset-inspector.ts` | `<img>` natural dimensions and capped `<svg>` viewBox/markup. |
| `analyzers/page-audit.ts` | Scans up to 1,500 nodes for fonts, sizes, colors, loaded fonts, and SVG assets. |
| `analyzers/distance-measure.ts` | Parent/child distance guides for `Alt` redlines. |
| `exporters/tailwind-mapper.ts` | Maps computed styles to Tailwind utility classes. |
| `utils/formatters.ts` | CSS/color/px/rem formatting and annotation prompt generation. |
| `utils/metadata.ts` | Sanitization for untrusted bridge metadata and file paths. |

---

## Folder Structure

```text
src/
├── manifest.json                 # MV3 config: permissions, scripts, MAIN bridge, command
├── background/
│   └── service-worker.ts         # Toggle, Alt+I, captureVisibleTab, safe downloads
├── content/
│   ├── index.tsx                 # Shadow DOM mount, route watcher, message listener
│   └── page-bridge.ts            # MAIN-world React/Vue metadata responder
├── core/
│   ├── adapters/                 # ReactAdapter, VueAdapter, DomAdapter, shared types
│   ├── analyzers/                # DOM/style/a11y/selector/token/asset/page analyzers
│   └── exporters/                # Tailwind mapper
├── store/
│   └── inspector-store.ts        # Zustand state, persistence, annotation actions
├── ui/
│   ├── components/               # Toast, ErrorBoundary, CopyButton, BoxModelDiagram,
│   │                             # AnnotationPopover, SnapOverlay
│   ├── hooks/
│   │   └── useElementPicker.ts   # Pointer tracking, click/keys, bridge requests
│   ├── panels/
│   │   ├── InspectorHUD.tsx      # Main tabs, tweaker, audit, review, exports
│   │   └── HighlighterOverlay.tsx# Box model, grid, guides, markers, label
│   └── styles/
│       └── shadow.css            # Scoped Tailwind entry + scrollbar styles
└── utils/
    ├── dom.ts                    # Host/shadow helpers, clipboard, viewport clamping
    ├── formatters.ts             # Formatting + prompt/export builders
    ├── metadata.ts               # Metadata/path sanitizers
    └── screenshot.ts             # Capture, crop, cache, folder download
```

---

## Build Pipeline

1. `tsc -b` validates types.
2. `vite build` uses `@crxjs/vite-plugin` with `src/manifest.json` to emit:
   - `dist/manifest.json`
   - `dist/service-worker-loader.js`
   - `dist/assets/*.js`
   - `dist/icons/*`
   - source maps disabled (`sourcemap: false`)
   - `console`/`debugger` dropped via esbuild
3. `javascript-obfuscator` obfuscates `dist/assets` JS bundles.
4. `website/scripts/package-extension.sh` packages `dist/` into the website's downloadable ZIP with validation checks.

The website is built separately under `website/` with Vite and copies `website/public/` (including the ZIP) into `website/dist/`.
