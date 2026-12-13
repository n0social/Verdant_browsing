# Test Report — Verdant Browse v0.3.3

**Date:** 2025-12-13  
**Scope:** Phase 1 + Phase 2 static verification, automated checks, code review  
**Browser runtime testing:** Not performed (see [Browser testing limitations](#browser-testing-limitations))

---

## Overall status

**Ready to test manually in Chrome** — core architecture is sound and manifest/file references validate. Two code bugs were fixed during this review; remaining items are known limitations or require manual verification in `chrome://extensions`.

---

## Automated checks

| Check | Result |
|-------|--------|
| `manifest.json` parses | Pass |
| `rules/rules_ads.json` parses | Pass |
| All manifest-referenced files exist | Pass |
| DNR static rule IDs unique (essential + extended rulesets) | Pass — see `scripts/validate-extension.sh` |
| CI validate + package workflow | Pass — `.github/workflows/validate.yml` |
| Static rule IDs vs dynamic range (10000+) | Pass — no overlap |
| Global symbol references (storage, sites, content modules) | Pass |
| ES modules / broken imports in manifest script lists | Pass — all classic scripts |

---

## Feature checklist (static / code review)

| Feature | Static review | Runtime (manual) |
|---------|---------------|------------------|
| Master toggle off → no content changes | Pass — `isFeatureEnabled` gates all modules | Manual |
| Master toggle off → DNR disabled | Pass — `applyRulesets` disables `ads` ruleset | Manual |
| Ads/trackers blocked | Pass — 7 static DNR rules, ~70 domains | Manual (DevTools Network) |
| Lazy images | Pass — `loading="lazy"` + MutationObserver | Manual |
| Autoplay block | Pass — pause + user-play tracking | Manual |
| YouTube quality cap | Pass (fragile) — page-context script injection | Manual on youtube.com |
| Settings persist | Pass — `chrome.storage.local` + optional sync | Manual (restart Chrome) |
| **Phase 2:** Site allowlist (content) | Pass — hostname match skips features | Manual |
| **Phase 2:** Site allowlist (DNR) | **Fixed** — was using wrong DNR condition | Manual |
| **Phase 2:** Custom blocklist | Pass — dynamic block rules via `requestDomains` | Manual |
| **Phase 2:** Stats / badge | Pass — `onRuleMatchedDebug` + local stats | Manual (dev/unpacked) |
| **Phase 2:** Presets | Pass — balanced / aggressive in storage + UI | Manual |
| **Phase 2:** Sync settings | Pass — merge local + sync when enabled | Manual (2 Chrome profiles) |
| **Phase 2:** Generic video cap | Pass — CSS max-height + `preload=metadata` | Manual |

---

## Issues found

### Critical (fixed)

1. **Site allowlist did not disable ad blocking on exempted sites**  
   - **Cause:** Dynamic allow rules used `requestDomains` (allows requests *to* the listed domain) instead of `initiatorDomains` (exempts requests *from* pages on that domain).  
   - **Symptom:** Popup “Disable on this site” skipped content features but DNR still blocked ads/trackers.  
   - **Fix:** Changed allow rules to `initiatorDomains` in `background/service-worker.js`.

### Minor (fixed)

2. **Content script init race**  
   - **Cause:** `init()` always applied storage settings after async read, potentially overwriting a fresher `settingsUpdated` message received during load.  
   - **Fix:** `init()` now applies storage only if no settings were applied yet (`activeSettings === null`) in `content/content-main.js`.

### Minor (open — no fix applied)

3. **YouTube quality cap depends on inline script injection**  
   - Injected `<script>` runs in page context; YouTube CSP or player API changes can break capping. Documented in README/PROJECT_STRUCTURE.

4. **Generic video cap is display-only**  
   - Sets `maxHeight`, `preload="metadata"` — does not reduce adaptive stream bitrate. Expected per README.

5. **Stats are estimates only**  
   - `onRuleMatchedDebug` is most reliable in unpacked/dev mode; production stats may under-count.

6. **Dynamic rule limit (5000)**  
   - Large allow/block lists could hit Chrome DNR dynamic rule caps. Unlikely for normal use.

7. **YouTube `stop()` does not tear down page script**  
   - Disabling the cap clears the content-script interval but leaves the injected page script running. Low impact.

---

## Manifest MV3 review

| Item | Status |
|------|--------|
| `manifest_version: 3` | OK |
| Service worker background | OK |
| Permissions: `storage`, `declarativeNetRequest`, `declarativeNetRequestFeedback`, `activeTab` | OK |
| `host_permissions`: `*://*.youtube.com/*` | OK |
| DNR rule resource `ads` → `rules/rules_ads.json` | OK |
| Content scripts: 7 files, `document_idle`, `<all_urls>` | OK |
| Icons 16/48/128 referenced | OK (files present) |

---

## Browser testing limitations

The Cursor IDE browser MCP **cannot load unpacked Chrome extensions**. Extension APIs (`declarativeNetRequest`, `chrome.storage.sync`, badge, `onRuleMatchedDebug`, content script injection into real profiles) require manual testing in Chrome via `chrome://extensions` → Load unpacked.

What was **not** runtime-verified:

- DNR block/allow behavior on live pages  
- YouTube player quality API  
- Badge text updates  
- Cross-device sync  
- Popup/options UI in a real toolbar context  

---

## Manual test steps

### Setup

1. Open `chrome://extensions`, enable **Developer mode**.  
2. **Load unpacked** → select this project folder.  
3. Confirm no errors on the extension card.  
4. Pin the **Data Saver** icon.

### Phase 1

1. **Master off:** Turn off “Data saver enabled” in popup → reload a news site → images should not be forced lazy, autoplay not blocked, Network tab shows ad domains **not** blocked (e.g. `googletagmanager.com` loads). Badge should be empty.  
2. **Master on, block ads:** Enable master + “Block ads” → reload → ad/tracker requests show `(blocked:other)` or fail in Network.  
3. **Lazy images:** On an image-heavy article, inspect `<img>` elements → `loading="lazy"`.  
4. **Autoplay:** Visit a site with autoplay video → video should pause until you click play.  
5. **YouTube cap:** Enable cap, set 480p → play a video → Settings → Quality should stay at or below 480p (may take a few seconds).  
6. **Persistence:** Change toggles, restart Chrome, reopen popup → settings unchanged.

### Phase 2

1. **Allowlist:** On any site, popup → **Disable on this site** → reload → no lazy/autoplay/YT cap; ad requests should also be allowed (verify in Network). Click **Enable on this site** to restore.  
2. **Blocklist:** Options → add a test domain (e.g. a tracker you control) → reload a page that loads it → request blocked.  
3. **Presets:** Options → **Aggressive** → YouTube max 360p, generic video cap on. **Balanced** → 480p, generic cap off.  
4. **Stats / badge:** Browse ad-heavy sites → badge shows `ON`, count, or `~XM`; Options shows matching summary. **Reset today's stats** clears counts.  
5. **Sync:** Enable sync in Options on one Chrome profile → verify keys appear in `chrome.storage.sync` via extension service worker DevTools, or repeat on a second signed-in device.

### Service worker debugging

1. Extension card → **Service worker** → Inspect.  
2. Toggle settings in popup; confirm no console errors.  
3. Run: `chrome.declarativeNetRequest.getDynamicRules()` after adding allow/block domains.

---

## Fixes applied in this review

| File | Change |
|------|--------|
| `background/service-worker.js` | Allowlist DNR rules: `requestDomains` → `initiatorDomains` |
| `content/content-main.js` | Guard init against overwriting concurrent `settingsUpdated` |

---

## Files reviewed

- `manifest.json`
- `background/service-worker.js`, `background/stats.js`
- `lib/storage.js`, `lib/sites.js`
- `content/content-main.js`, `lazy-images.js`, `block-autoplay.js`, `youtube-quality.js`, `generic-video-cap.js`
- `popup/popup.html`, `popup/popup.js`
- `options/options.html`, `options/options.js`
- `rules/rules_ads.json`
