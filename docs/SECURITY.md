# Security Policy

UI Context Inspector is designed to be local-first, minimal-permission, and safe to run on untrusted web pages. This document explains the threat model, the security controls in place, and how to report vulnerabilities.

---

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `0.1.x` | Yes |

---

## Reporting a Vulnerability

Please **do not open a public GitHub issue** for security vulnerabilities.

Instead, report privately using GitHub's **Security Advisories** feature on the repository:

1. Open `https://github.com/Saqeeb777/ui-context/security/advisories/new`
2. Include:
   - a description of the issue and impact
   - reproduction steps or a proof of concept
   - affected version/commit and browser version
   - any suggested fix

Please avoid including real secrets or personal data in reports.

---

## Threat Model

### What the extension trusts

- **Trusted:** Extension source, bundled assets, `chrome.*` APIs, and local storage data after validation.
- **Untrusted:** The host page, its DOM, framework internals, messages posted on `window`, stored values read back from disk, and component metadata (names, props, file paths).

### What the extension does not do

- No network requests, analytics, telemetry, or crash reporting.
- No remote code loading or dynamic script injection.
- No background reading of page content: content scripts only mount a Shadow DOM and act when the user toggles/interacts with the inspector.
- No host permissions (`<all_urls>` is used only for content script match patterns, not host API access).

---

## Security Controls

### Permissions

| Permission | Reason |
| :--- | :--- |
| `activeTab` | Toggle the inspector on the active tab and take screenshots only after explicit user action. |
| `storage`, `unlimitedStorage` | Store annotations and preferences locally. |
| `downloads` | Save PNGs into `Downloads/UI-Context-Inspector/`. |

No optional or host permissions are requested.

### UI Isolation

- All extension UI renders in a **closed Shadow DOM** host (`#ui-context-inspector-root`).
- Host elements are protected from page CSS with `all: initial !important` and explicit theme overrides.
- Extension clicks/keys are separated from page handlers, and extension targets are ignored by the picker.

### Framework Bridge

`src/content/page-bridge.ts` runs in the page's MAIN world, so all data it returns is treated as untrusted:

- Requests must come from `window`, use the expected message type, include a valid token matching `^[a-zA-Z0-9_-]{8,80}$`, and provide finite coordinates.
- Responses are posted with a concrete target origin where possible.
- `sanitizeComponentMetadata` (`src/utils/metadata.ts`):
  - strips control characters and caps lengths
  - validates file paths and rejects unsupported schemes, quotes, and suspicious characters
  - bounds line numbers
  - limits props to 8 sanitized string entries

### DOM Interpolation and Exports

- The UI uses React text interpolation; no `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`, or `document.write`.
- Exported Markdown/JSON prompts treat page text as data; newlines and control characters are normalized before display/export.
- SVG asset markup is copied or downloaded as a Blob, never injected into the page or extension DOM.
- SVG asset and page-audit markup sizes are capped to prevent memory/persistence abuse.

### Storage and Persistence

- Annotations are stored per URL in `chrome.storage.local` and sanitized on hydration (`normalizeContext`, `normalizeProps`, `normalizeAssetInfo`, `hydrateAnnotation`).
- Corrupt or malformed entries are skipped.
- A mutation generation counter prevents stale async loads from restoring notes the user cleared.

### Screenshot and Download Safety

- Extension host visibility is hidden during capture and restored in `finally`, including on failure.
- PNG crop uses the actual captured image dimensions to handle zoom/DPR.
- Screen capture uses `chrome.tabs.captureVisibleTab`; nothing is uploaded.
- PNG downloads validate `data:image/png;base64,` URLs, cap payload size (64 MB), and sanitize filenames in both the content script and service worker.
- Service worker paths use fixed previews (`Downloads/UI-Context-Inspector/`), flatten slashes/dots, truncate long names, and enforce `saveAs: false` + `uniquify`.
- Downloads are limited to a single folder and reject non-PNG data URLs.

### Website and Distribution

- The website download link is a static same-origin file with a hardcoded filename.
- The website has no dynamic download generation, no user-input interpolation, and no `dangerouslySetInnerHTML`.
- Packaging (`website/scripts/package-extension.sh`) verifies:
  - no symlinks, hidden files, source maps, source files, or secret-looking files in `dist/`
  - ZIP integrity
  - no unsafe paths (`..`, absolute paths, backslashes, `.env`, `.git`, `node_modules`)
- Production builds disable source maps and drop `console`/`debugger` statements.
- Extension JS assets are obfuscated as an additional casual-reading deterrent, not as a security boundary.

---

## Known Limitations and Hardening Notes

- Tabs opened before an extension reload may not receive toolbar/shortcut toggles until refreshed; this is a content-script lifecycle limitation, not a permission bypass.
- The extension is distributed as an unpacked/self-hosted ZIP and is not signed by the Chrome Web Store; users should download it only from the trusted repository/website.
- Website hosting should use HTTPS and standard security headers such as `X-Content-Type-Options: nosniff`, a Content Security Policy, and `Content-Type: application/zip` for the download.
- The website currently loads Google Fonts from Google's CDN; self-host fonts if the site itself must make zero third-party requests.
- Report suspected permission, bridge, sanitization, or download issues privately using the process above.
