# Architecture & Data Flow

## Overview

**UI Context Inspector** is built with **Vite + TypeScript + React 19 + Tailwind CSS v4 + Zustand**, packaged as a **Chrome Manifest V3** extension.

To ensure host-page styles never break the extension UI (and vice versa), the entire HUD and overlay render inside an isolated **Shadow DOM** (`#ui-context-inspector-root`).

---

## Data Flow

```mermaid
flowchart LR
  A["Host Page (MAIN World)"] -->|"window.postMessage"| B["Content Script (ISOLATED World)"]
  B -->|"Zustand Store"| C["InspectorHUD (Shadow DOM)"]
  B -->|"Zustand Store"| D["HighlighterOverlay (Shadow DOM)"]
  C -->|"chrome.runtime.sendMessage"| E["Background Service Worker"]
  E -->|"captureVisibleTab"| C
```

1. **Element Picker (`src/ui/hooks/useElementPicker.ts`):**
   - Tracks `mousemove` with `requestAnimationFrame` throttling.
   - Runs DOM, typography, layout, selector, a11y, and asset analyzers in the content script.
   - Sends `UI_CTX_INSPECT_REQUEST` via `window.postMessage` (scoped to `window.location.origin`) to `page-bridge.ts`.
2. **Framework Bridge (`src/content/page-bridge.ts`):**
   - Runs in `"world": "MAIN"` so it can read `__reactFiber$` and `__vueParentComponent`.
   - Uses the **Adapter Pattern** (`ReactAdapter`, `VueAdapter`, `DomAdapter`) to extract component name, source file/line, and serialized props.
   - Posts `UI_CTX_INSPECT_RESPONSE` back to the content script.
3. **Background Service Worker (`src/background/service-worker.ts`):**
   - Handles toolbar icon clicks, `Alt+I` command, and `CAPTURE_ELEMENT_SCREENSHOT` via `chrome.tabs.captureVisibleTab`.

---

## Folder Structure

```text
src/
├── manifest.json                 # Manifest V3 config (content scripts, MAIN bridge, commands)
├── background/
│   └── service-worker.ts         # Toolbar toggle, Alt+I command, tab screenshot capture
├── content/
│   ├── index.tsx                 # Shadow DOM mount & Chrome message listener
│   └── page-bridge.ts            # MAIN world script for React/Vue metadata
├── core/
│   ├── adapters/                 # React, Vue, and DOM fallback adapters
│   ├── analyzers/                # Typography, Layout Doctor, Selector, a11y, Assets, Tokens, Diff
│   └── exporters/                # Tailwind utility mapper
├── store/
│   └── inspector-store.ts        # Zustand state (locked, pinned, grid, re-renders, IDE protocol)
├── ui/
│   ├── components/               # CopyButton, BoxModelDiagram
│   ├── hooks/                    # useElementPicker
│   ├── panels/                   # InspectorHUD, HighlighterOverlay
│   └── styles/                   # Scoped Shadow DOM Tailwind + thin scrollbar
└── utils/                        # DOM clamping, color/px formatters, canvas screenshot cropper
```
