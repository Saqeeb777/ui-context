# UI Context Inspector

[![CI](https://github.com/Saqeeb777/ui-context/actions/workflows/ci.yml/badge.svg)](https://github.com/Saqeeb777/ui-context/actions/workflows/ci.yml)
[![CodeQL](https://github.com/Saqeeb777/ui-context/actions/workflows/codeql.yml/badge.svg)](https://github.com/Saqeeb777/ui-context/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A **zero-DevTools, local-first Manifest V3 browser extension** for frontend developers. Hover any element on a page to inspect its DOM, typography, layout, accessibility, design tokens, and React/Vue component source — then export structured context for AI coding agents or capture a clean screenshot.

Built with **TypeScript, React 19, Tailwind CSS v4, Zustand, and Vite**, and packaged as a Chrome/Edge extension. The repository also contains the marketing and download website under [`website/`](website/).

---

## Table of Contents

- [Why UI Context Inspector?](#why-ui-context-inspector)
- [Features](#features)
- [Installation](#installation)
- [Usage & Shortcuts](#usage--shortcuts)
- [Permissions & Privacy](#permissions--privacy)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Development](#development)
- [Packaging & Release](#packaging--release)
- [Documentation](#documentation)
- [Security](#security)
- [Contributing](#contributing)
- [Code of Conduct](#code-of-conduct)
- [License](#license)

---

## Why UI Context Inspector?

Describing a UI bug in words is slow. UI Context Inspector lets you point at an element and immediately see everything a developer or AI agent needs:

- Its selector, dimensions, spacing, typography, and computed layout.
- Its effective contrast and accessibility warnings.
- Its React/Vue component name, props, and source file/line, with a one-click IDE link.
- Its Tailwind utility equivalents and matching CSS custom properties.
- Cropped PNG screenshots and numbered review notes that can be exported as Markdown/JSON prompts.

Everything stays on your machine. There are no accounts, no analytics, and no external API calls.

---

## Features

### Element tab
- Click-to-lock hover picking with `↑` / `↓` parent/child navigation.
- Smart CSS selectors with `data-testid`, `#id`, ARIA role, and safe fallback paths.
- React and Vue component detection through a dedicated `MAIN`-world bridge.
- IDE deep links for VS Code, Cursor, Windsurf, and Zed.
- Typography, colors, spacing, dimensions, CSS tokens, and Tailwind class mapping.
- WCAG 2.1 contrast calculation plus missing `alt` / `aria-label` warnings.
- Layout Doctor warnings: static `z-index`, sticky/overflow traps, horizontal overflow.
- Preview edits: temporary live text and style tweaks (`font-size`, `padding`, `color`) with reset.
- One-click CSS, Tailwind, and Summary (Markdown) exports.
- Built-in **How to use** guide explaining every tab, tool, and shortcut.

### Spacing tab
- Visual box-model diagram with exact margin, border, and padding values.
- Computed display, position, flex/grid properties, overflow, radius, transitions, and animations.

### Page scan tab
- Scans up to 1,500 DOM nodes for fonts, font sizes, colors, loaded `@font-face` rules, and SVG assets.

### Notes tab
- Shift+Click or **Add note** to attach numbered notes with a type and priority.
- **Add screenshot** tool for clean cropped region captures copied to the clipboard.
- Editable notes list with element re-binding, per-note PNG copy/download, and prompt copy (`AI prompt`, `Short`, `JSON`).
- Annotations persist per URL in `chrome.storage.local` and reload on SPA route changes.

### Overlay Tools & Capture
- Live Tailwind breakpoint badge and viewport width.
- Toggleable responsive 12 / 8 / 4 column grid overlay.
- Figma-style `Alt` distance redlines to the parent element.
- Native eyedropper for picking and copying pixel colors.
- Camera button captures **only the selected element** (extension UI hidden) and saves the PNG to `Downloads/UI-Context-Inspector/`.

### Website
- Static marketing and download site in [`website/`](website/) built with Vite + React.
- Hardened ZIP packaging script that produces the downloadable extension archive and rejects source maps, hidden files, symlinks, and secret-looking files.

---

## Installation

### Prerequisites

- **Node.js 18+** and npm
- **Chrome, Edge, Brave, or another Chromium browser** (Manifest V3, Chrome 111+)
- Git

### Option A — Download the packaged ZIP

1. Download [`website/public/downloads/ui-context-inspector-v0.1.0.zip`](website/public/downloads/ui-context-inspector-v0.1.0.zip).
2. Extract it to a folder on your machine.
3. Open `chrome://extensions` and enable **Developer mode**.
4. Click **Load unpacked** and select the extracted folder.

### Option B — Build from source

```bash
git clone https://github.com/Saqeeb777/ui-context.git
cd ui-context
npm ci
npm run build
```

Then open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select the generated `dist/` folder.

Press `Alt+I` or click the extension toolbar icon on any webpage to toggle the inspector.

---

## Usage & Shortcuts

| Action | Shortcut / Control |
| :--- | :--- |
| Toggle inspector | `Alt + I` or toolbar icon |
| Lock / unlock hovered element | Click |
| Walk to parent / first child | `↑` / `↓` while locked |
| Show distance redlines | Hold `Alt` while locked |
| Add a note | `Shift + Click` or **Add note** |
| Cancel / unlock / close | `Esc` |
| Capture selected element as PNG | Camera button in the HUD |
| Capture a region screenshot | **Add screenshot** (inside a note) |
| Toggle column grid | Grid button in the HUD |
| Pick a pixel color | Pipette button in the HUD |

A typical workflow:

1. Toggle the inspector and hover an element.
2. Click to lock it and explore the **Element**, **Spacing**, and **Page scan** tabs.
3. Copy CSS / Tailwind / Summary, or open the source file in your IDE.
4. For review work, press `Shift + Click` to add notes and snap screenshots.
5. Copy the generated prompt from the **Notes** tab.

---

## Permissions & Privacy

| Permission | Why it is needed |
| :--- | :--- |
| `activeTab` | Toggle the inspector on the active tab and capture screenshots after user action. |
| `storage`, `unlimitedStorage` | Persist annotations, screenshots, and IDE preference locally. |
| `downloads` | Save PNG files into `Downloads/UI-Context-Inspector/`. |

- **No host permissions** are requested.
- **No telemetry, analytics, tracking, or remote code.**
- **No network requests** are made by the extension.
- Page metadata is sanitized before reaching the UI/store.
- See [`docs/PRIVACY.md`](docs/PRIVACY.md) and [`docs/SECURITY.md`](docs/SECURITY.md) for details.

---

## Tech Stack

- **Extension:** TypeScript, React 19, Zustand, Tailwind CSS v4, Vite 6, `@crxjs/vite-plugin`, `javascript-obfuscator`
- **Website:** React 19, Vite 6, Tailwind CSS v4
- **Platform:** Chrome Manifest V3 (service worker + content scripts + `MAIN` world bridge)

---

## Project Structure

```text
.
├── src/                       # Extension source
│   ├── background/            # Service worker (toggle, commands, capture, downloads)
│   ├── content/               # Shadow DOM mount, route watcher, MAIN-world bridge
│   ├── core/
│   │   ├── adapters/          # React, Vue, and DOM metadata adapters
│   │   ├── analyzers/         # Typography, layout, a11y, selectors, tokens, page audit
│   │   └── exporters/         # Tailwind utility mapper
│   ├── store/                 # Zustand state and annotation persistence
│   ├── ui/                    # HUD, overlays, components, hooks, scoped styles
│   ├── utils/                 # DOM, formatting, metadata sanitization, screenshots
│   └── manifest.json          # Manifest V3 configuration
├── public/icons/              # Extension icons
├── docs/                      # Architecture, feature, development, security docs
├── website/                   # Marketing/download site + ZIP packaging
├── dist/                      # Generated extension build (ignored by git)
├── vite.config.ts
├── package.json
└── LICENSE
```

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the runtime data flow and module responsibilities.

---

## Development

```bash
npm install          # Install dependencies
npm run dev          # Vite dev server for the extension
npm run typecheck    # Strict TypeScript check
npm run build        # Typecheck + build + obfuscate into dist/
```

Build and preview the website:

```bash
cd website
npm install
npm run dev
npm run build
```

After changing extension code, reload the unpacked extension from `chrome://extensions` and refresh the target page.

---

## Packaging & Release

The packaging script rebuilds the extension, validates `dist/`, creates the downloadable ZIP, and updates the website's public and built download copies:

```bash
bash website/scripts/package-extension.sh
```

It refuses to package symlinks, hidden files, source maps, source files, or secret-looking files, verifies archive integrity and safe entry paths, and prints the ZIP's SHA-256 hash.

For a full website build:

```bash
cd website && npm run build
```

---

## Documentation

- [Architecture & Data Flow](docs/ARCHITECTURE.md) — runtime contexts, bridge, state, screenshot pipeline, module map.
- [Feature Reference](docs/FEATURES.md) — every tab, tool, export format, and shortcut.
- [Development Guide](docs/DEVELOPMENT.md) — setup, scripts, conventions, adding features, troubleshooting.
- [Security Policy](docs/SECURITY.md) — threat model, permission model, sanitization, reporting vulnerabilities.
- [Privacy Policy](docs/PRIVACY.md) — what data is stored locally and what the website loads.
- [Contributing Guide](docs/CONTRIBUTING.md) — how to report issues, propose changes, and open pull requests.

---

## Security

UI Context Inspector is designed to be local-only and minimal-permission. If you find a security issue, please report it privately as described in [`docs/SECURITY.md`](docs/SECURITY.md) rather than opening a public issue.

---

## Contributing

Contributions are welcome. Please read [`docs/CONTRIBUTING.md`](docs/CONTRIBUTING.md) before opening an issue or pull request. Issue templates and a pull request checklist are provided in `.github/`.

---

## Code of Conduct

This project follows the [Contributor Covenant Code of Conduct](CODE_OF_CONDUCT.md). By participating, you agree to uphold a respectful, harassment-free community.

---

## License

Released under the [MIT License](LICENSE).

Created and maintained by **Saqeeb777** — see [AUTHORS.md](AUTHORS.md).
