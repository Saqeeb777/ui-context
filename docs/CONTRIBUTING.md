# Contributing to UI Context Inspector

Thanks for your interest in improving UI Context Inspector! This guide explains how to report issues, propose changes, and submit pull requests.

---

## Before You Start

- Search existing issues and pull requests to avoid duplicates.
- For security vulnerabilities, follow [`SECURITY.md`](SECURITY.md) instead of opening a public issue.
- For large features or architectural changes, open an issue first to discuss the approach.

---

## Development Setup

See [`DEVELOPMENT.md`](DEVELOPMENT.md) for prerequisites, scripts, loading the unpacked extension, and manual testing.

Quick start:

```bash
npm ci
npm run typecheck
npm run build
```

---

## Reporting Bugs

Please include:

- meaningful title and clear description
- steps to reproduce
- expected vs actual behavior
- Chrome/Edge version and extension version
- host page details (framework, dev/prod build) if relevant
- screenshots or console output (redact personal data)

---

## Proposing Features

Open an issue describing:

- the problem or workflow gap
- the proposed behavior
- alternatives considered
- any new permissions or security considerations

---

## Pull Request Process

1. Fork the repository and create a branch from `main`:
   ```bash
   git checkout -b feat/short-description
   ```
2. Keep changes focused and consistent with the existing code style.
3. Update documentation when behavior, permissions, files, or workflows change:
   - `README.md`
   - `docs/FEATURES.md`
   - `docs/ARCHITECTURE.md`
   - `docs/DEVELOPMENT.md`
   - `docs/SECURITY.md` / `docs/PRIVACY.md` if data handling changes
4. Run verification:
   ```bash
   npm run typecheck
   npm run build
   (cd website && npm run typecheck && npm run build)
   ```
5. If you change packaged files or the website download, run:
   ```bash
   bash website/scripts/package-extension.sh
   ```
6. Complete the manual test checklist in [`DEVELOPMENT.md`](DEVELOPMENT.md).
7. Commit with a clear message and open a pull request explaining what changed and why.

---

## Commit Style

Use concise, imperative commit messages with a short prefix when helpful:

- `feat: add ...`
- `fix: handle ...`
- `docs: update ...`
- `refactor: simplify ...`
- `chore: ...`

---

## Coding Guidelines

- Follow strict TypeScript types; avoid `any`.
- Use the `@/` path alias for source imports.
- Keep extension UI inside the Shadow DOM.
- Treat host-page data as untrusted; sanitize everything from the MAIN-world bridge.
- Do not add network calls, telemetry, remote code, or unnecessary permissions.
- Handle storage, bridge, clipboard, and screenshot failures gracefully with toasts/fallbacks.
- Preserve accessibility: semantic buttons, visible focus, ARIA labels/live regions.
- Update docs for any user-visible behavior or permission change.

---

## Code of Conduct

This project follows the [Contributor Covenant Code of Conduct](../CODE_OF_CONDUCT.md). Be respectful and constructive. Harassment, discrimination, or personal attacks are not tolerated in issues, pull requests, or discussions. Report unacceptable behavior to the maintainer listed there.

---

## License

By contributing, you agree that your contributions are licensed under the project's [MIT License](../LICENSE).
