#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PUBLIC_ZIP="$ROOT_DIR/website/public/downloads/ui-context-inspector-v0.1.0.zip"
DIST_ZIP="$ROOT_DIR/website/dist/downloads/ui-context-inspector-v0.1.0.zip"

cd "$ROOT_DIR"
npm run build

# Refuse to package anything that could leak local files or dev artifacts.
if find dist -type l | grep -q .; then
  echo "Refusing to package: dist contains symlinks" >&2
  exit 1
fi
if find dist -name '.*' | grep -q .; then
  echo "Refusing to package: dist contains hidden files" >&2
  exit 1
fi
if find dist -type f \( -name '*.map' -o -name '*.ts' -o -name '*.tsx' -o -name '*.env*' -o -name '*.pem' -o -name '*.key' \) | grep -q .; then
  echo "Refusing to package: dist contains source/dev/secret-looking files" >&2
  find dist -type f \( -name '*.map' -o -name '*.ts' -o -name '*.tsx' -o -name '*.env*' -o -name '*.pem' -o -name '*.key' \) >&2
  exit 1
fi

mkdir -p "$(dirname "$PUBLIC_ZIP")" "$(dirname "$DIST_ZIP")"
rm -f "$PUBLIC_ZIP" "$DIST_ZIP"
(cd dist && zip -rq "$PUBLIC_ZIP" .)

# Verify archive integrity and reject unsafe entry paths.
unzip -tq "$PUBLIC_ZIP" >/dev/null
if unzip -Z1 "$PUBLIC_ZIP" | grep -Eq '(^/|(^|/)\.\.(/|$)|\\|^~|\.env|\.git|node_modules)'; then
  echo "Refusing to publish: zip contains unsafe paths" >&2
  rm -f "$PUBLIC_ZIP"
  exit 1
fi

cp "$PUBLIC_ZIP" "$DIST_ZIP"
echo "Packaged extension -> $PUBLIC_ZIP"
sha256sum "$PUBLIC_ZIP"
