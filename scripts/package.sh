#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIST="$ROOT/dist"
VERSION="$(node -pe "JSON.parse(require('fs').readFileSync('$ROOT/manifest.json','utf8')).version")"
OUT="$DIST/verdant-browse-v${VERSION}.zip"
mkdir -p "$DIST"
(
  cd "$ROOT"
  zip -r "$OUT" . \
    -x '*.git/*' -x '.git/*' -x 'dist/*' -x '_metadata/*' -x '*.DS_Store' -q
)
echo "Wrote $OUT"