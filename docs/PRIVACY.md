# Privacy Policy

UI Context Inspector is designed to work entirely on your machine. This document explains what data is handled, where it is stored, and what leaves your device.

---

## Summary

- **No accounts, no telemetry, no analytics, no tracking, no advertising.**
- **No extension data is sent to any server.**
- Inspection data is processed in memory on the current page.
- Annotations and preferences are stored locally in `chrome.storage.local`.
- Screenshots are saved only to your local `Downloads/UI-Context-Inspector/` folder or clipboard when you request it.

---

## What the Extension Processes

While the inspector is active on a page, it reads:

- DOM structure and attributes of the hovered/selected element and nearby ancestors.
- Computed styles, dimensions, colors, typography, and layout values.
- Accessibility attributes (`alt`, ARIA labels) and contrast values.
- React/Vue component metadata exposed by the page's own runtime (component name, props, source file/line).
- SVG markup for selected/audited SVG assets.

This processing happens locally in the content script and Shadow DOM UI. It is not transmitted anywhere.

---

## Local Storage

The extension stores the following in `chrome.storage.local`:

| Key | Contents |
| :--- | :--- |
| `annotations:<origin><pathname><search><hash>` | Review notes for that page: comment, intent, priority, element context snapshot, selector, bounding rect, and optional screenshot data URL. |
| `ideProtocol` | Selected IDE (`vscode`, `cursor`, `windsurf`, `zed`). |

Stored data stays in your browser profile. You can delete it by clearing the extension's storage or removing the extension.

---

## Permissions Explained

- **`activeTab`** — lets the extension respond when you click the toolbar icon or press `Alt+I`, and capture the visible tab for screenshots you request.
- **`storage` / `unlimitedStorage`** — persist annotations (including screenshots) and settings locally.
- **`downloads`** — save PNG captures into `Downloads/UI-Context-Inspector/`.

No host permissions are requested.

---

## Clipboard and Downloads

- **Clipboard:** used only when you click a copy button, pick a color, or use Snap Region (if the browser supports writing images). Data is written to your local clipboard only.
- **Downloads:** PNG captures and SVG downloads are saved to your local filesystem via the browser's download flow.

---

## Website

The project website under `website/` is a static site:

- It does not include analytics, tracking pixels, or third-party scripts.
- It currently loads **Google Fonts** stylesheets from `fonts.googleapis.com` and `fonts.gstatic.com`, which means your browser makes a request to Google when visiting the site. Self-host the fonts if you need zero third-party requests.
- Downloading the extension ZIP is a static file request served from the same website.

No download contents include your personal data, identifiers, or telemetry.
