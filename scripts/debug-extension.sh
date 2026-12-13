#!/usr/bin/env bash
# Quick pre-upload debug: validate manifest, zip integrity, and required paths.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "==> validate-extension"
"$(dirname "$0")/validate-extension.sh"

VERSION="$(node -pe "JSON.parse(require('fs').readFileSync('manifest.json','utf8')).version")"
ZIP="dist/verdant-browse-v${VERSION}.zip"

echo "==> package"
"$(dirname "$0")/package.sh"

if [[ ! -f "$ZIP" ]]; then
  echo "debug: missing $ZIP" >&2
  exit 1
fi

echo "==> zip sanity"
unzip -t "$ZIP" >/dev/null
node <<NODE
const fs = require('fs');
const { execSync } = require('child_process');
const version = JSON.parse(fs.readFileSync('manifest.json', 'utf8')).version;
const zip = \`dist/verdant-browse-v\${version}.zip\`;
const listing = execSync(\`unzip -Z1 \${zip}\`, { encoding: 'utf8' });
const required = [
  'manifest.json',
  'background/service-worker.js',
  'options/options.html',
  'popup/popup.html',
  'rules/rules_ads.json',
  'rules/rules_ads_extended.json',
  'PRIVACY.md'
];
const missing = required.filter((p) => !listing.split('\\n').includes(p));
if (missing.length) {
  console.error('debug: zip missing:', missing.join(', '));
  process.exit(1);
}
const manifestInZip = JSON.parse(
  execSync(\`unzip -p \${zip} manifest.json\`, { encoding: 'utf8' })
);
if (manifestInZip.version !== version) {
  console.error(\`debug: zip manifest version \${manifestInZip.version} != \${version}\`);
  process.exit(1);
}
console.log(\`debug OK v\${version} — \${listing.trim().split('\\n').length} files in zip\`);
NODE

echo "==> done"