#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

node <<'NODE'
const fs = require('fs');
const path = require('path');

const root = process.cwd();
const manifestPath = path.join(root, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

function die(msg) {
  console.error(`validate-extension: ${msg}`);
  process.exit(1);
}

if (manifest.manifest_version !== 3) die('manifest_version must be 3');

const sw = manifest.background?.service_worker;
if (!sw || !fs.existsSync(path.join(root, sw))) {
  die(`missing service worker: ${sw}`);
}

for (const rel of [manifest.options_page, manifest.action?.default_popup].filter(Boolean)) {
  if (!fs.existsSync(path.join(root, rel))) die(`missing UI file: ${rel}`);
}

for (const size of [16, 48, 128]) {
  const icon = manifest.icons?.[String(size)];
  if (!icon || !fs.existsSync(path.join(root, icon))) die(`missing icon ${size}: ${icon}`);
}

const ruleResources = manifest.declarative_net_request?.rule_resources || [];
const seenRuleIds = new Set();

for (const resource of ruleResources) {
  const rulesPath = path.join(root, resource.path);
  if (!fs.existsSync(rulesPath)) die(`missing rules file: ${resource.path}`);
  const rules = JSON.parse(fs.readFileSync(rulesPath, 'utf8'));
  if (!Array.isArray(rules)) die(`${resource.path} must be a JSON array`);
  for (const rule of rules) {
    const key = `${resource.id}:${rule.id}`;
    if (seenRuleIds.has(key)) die(`duplicate rule id in ruleset ${resource.id}: ${rule.id}`);
    seenRuleIds.add(key);
    if (!rule.action?.type) die(`rule ${rule.id} in ${resource.path} missing action.type`);
  }
}

console.log(`OK manifest v${manifest.version}, ${ruleResources.length} ruleset(s), ${seenRuleIds.size} static rules`);
NODE