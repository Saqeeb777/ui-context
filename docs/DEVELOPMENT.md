# Development Guide

This guide covers local setup, build workflows, architecture conventions, and release packaging for UI Context Inspector.

---

## Prerequisites

- **Node.js 18+** (Node 20 LTS recommended)
- npm (bundled with Node)
- Chrome / Chromium 111+ for testing the extension
- Optional: `zip` and `unzip` CLI tools for packaging scripts

---

## Setup

```bash
git clone https://github.com/Saqeeb777/ui-context.git
cd ui-context
npm ci
```

For the website:

```bash
cd website
npm ci
```

---

## Scripts

### Extension (repository root)

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite in development mode for the extension. |
| `npm run typecheck` | Run `tsc --noEmit`. |
| `npm run build` | Typecheck, build into `dist/`, then obfuscate `dist/assets`. |

### Website (`website/`)

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the Vite dev server for the website. |
| `npm run typecheck` | Run `tsc --noEmit`. |
| `npm run build` | Typecheck and build the static site into `website/dist/`. |

### Packaging

```bash
bash website/scripts/package-extension.sh
```

This script:

1. Runs `npm run build`.
2. Verifies `dist/` contains no symlinks, hidden files, `.map` files, source files, or `.env`/key/pem files.
3. Creates `website/public/downloads/ui-context-inspector-v0.1.0.zip`.
4. Verifies ZIP integrity and rejects unsafe entry paths (`..`, absolute paths, backslashes, `.env`, `.git`, `node_modules`).
5. Copies the archive to `website/dist/downloads/`.
6. Prints the SHA-256 checksum.

---

## Loading the Extension

1. Run `npm run build`.
2. Open `chrome://extensions`.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the `dist/` directory.
5. After code changes, click the reload icon on the extension card and refresh the target page.

For `npm run dev`, load the generated development output the same way and keep the terminal running for rebuilds.

---

## Coding Conventions

- **TypeScript strict mode** is enabled; avoid `any` and keep public helpers typed.
- **Path alias:** import from `@/...` instead of long relative paths.
- **Shadow DOM isolation:** never render extension UI into `document.body` directly; render through the Shadow DOM mount.
- **Host page protection:** treat page content as untrusted. Sanitize any metadata crossing the MAIN-world bridge.
- **No network calls:** do not add analytics, remote fonts, or external API requests to the extension.
- **Error handling:** catch failures in bridge, storage, clipboard, and screenshot paths; use toasts for user-visible failures instead of throwing.
- **Styling:** use Tailwind utility classes inside Shadow DOM components; avoid inline styles except for dynamic geometry/colors.
- **Permissions:** do not add new manifest permissions without a clear user-facing reason and documentation update.

### Adding an Analyzer

1. Create `src/core/analyzers/<name>.ts` exporting a pure or DOM-reading function.
2. Attach the result in `analyzeElement` / `useElementPicker` and add the type to the context shape.
3. Render it in the appropriate `InspectorHUD` tab.
4. Update `docs/FEATURES.md` and `docs/ARCHITECTURE.md`.

### Adding a Framework Adapter

1. Implement the adapter interface in `src/core/adapters/`.
2. Register it in the adapter list in `src/content/page-bridge.ts`.
3. Ensure extracted metadata passes through `sanitizeComponentMetadata`.

---

## Manual Test Checklist

No automated test suite is committed yet. Before opening a pull request, verify at least:

- [ ] `npm run typecheck` passes in root and `website/`.
- [ ] `npm run build` succeeds and the extension loads from `dist/`.
- [ ] Hover, click-to-lock, `↑`/`↓`, `Esc`, and `Alt` redlines work on a page with ordinary DOM.
- [ ] React/Vue component metadata appears and IDE link opens (or no unsafe URL is generated).
- [ ] Selector copy, Markdown/Tailwind export, eyedropper, and grid overlay work.
- [ ] PNG capture hides the HUD and saves a cropped image to `Downloads/UI-Context-Inspector/`.
- [ ] Offscreen element PNG capture scrolls into view and crops correctly.
- [ ] Shift+Click annotation save, reload persistence, SPA route change reload, edit, re-bind, delete, and prompt export work.
- [ ] Snap Region capture works and cancels with `Esc`.
- [ ] Storage/bridge/screenshot failure paths show toasts and do not break the host page.
- [ ] Website build succeeds and ZIP download link returns a valid archive with identical public/dist checksums.

---

## Troubleshooting

| Problem | Fix |
| :--- | :--- |
| Toolbar/shortcut does nothing on an already-open tab | Refresh the tab, or reload the extension and refresh. |
| `captureVisibleTab` fails | Ensure the inspector was toggled via toolbar/`Alt+I` (grants `activeTab`) and the page is not a restricted `chrome://` page. |
| No React/Vue metadata | The page may be a production build without source metadata, or the component may not be mounted through Fiber/Vue internals. |
| PNG crop misses part of a large element | Elements larger than the viewport can only be captured in the visible area; scroll and capture again. |
| Annotations: notes show for the wrong page | Notes are keyed by full URL including query and hash; adjust the URL or clear notes for that page. |
| Website ZIP stale | Re-run `bash website/scripts/package-extension.sh`, then `cd website && npm run build`. |

---

## Project Layout

See [`ARCHITECTURE.md`](ARCHITECTURE.md) for the module map and runtime data flow. The extension source lives in `src/`, icons in `public/icons/`, and the website in `website/`.
