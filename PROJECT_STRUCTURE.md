# Browser View Reduction Extension — Project Structure

A Chrome Manifest V3 extension that reduces data usage for streaming, browsing, and media — aimed at users on metered connections or datacaps.

---

## High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         Chrome Browser                          │
├──────────────┬──────────────────────┬───────────────────────────┤
│    Popup     │   Options Page       │   Service Worker (BG)     │
│  (quick UI)  │  (detailed settings) │  declarativeNetRequest,   │
│              │                      │  storage, tab messaging     │
└──────┬───────┴──────────┬───────────┴─────────────┬─────────────┘
       │                  │                         │
       │    chrome.storage / chrome.runtime.sendMessage
       │                  │                         │
       ▼                  ▼                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                     Content Scripts (per tab)                   │
│  DOM: lazy images, autoplay block, YouTube quality override     │
└─────────────────────────────────────────────────────────────────┘
```

| Component | Role |
|-----------|------|
| **Service worker** | Persistent logic: rule updates, settings sync, optional byte estimates, badge state |
| **Content scripts** | Page-level changes: media attributes, lazy loading, site-specific hooks (YouTube) |
| **Popup** | Per-tab or global toggles, quick status, link to options |
| **Options page** | Full settings: block lists, quality caps, per-site overrides |

---

## Folder & File Structure

```
browser_view_reduction_extension/
├── manifest.json                 # MV3 manifest: permissions, scripts, DNR rulesets
├── PROJECT_STRUCTURE.md          # This document
├── README.md                     # Install, dev reload, feature summary (add when coding)
│
├── background/
│   └── service-worker.js         # Settings load, DNR enable/disable, message hub, badge
│
├── content/
│   ├── content-main.js           # Entry: reads settings, applies enabled modules
│   ├── lazy-images.js            # loading="lazy", optional data-src deferral
│   ├── block-autoplay.js         # video/audio autoplay prevention
│   └── youtube-quality.js        # YouTube player quality cap (site-specific)
│
├── popup/
│   ├── popup.html
│   ├── popup.css
│   └── popup.js                  # Master toggle + per-feature toggles, open options
│
├── options/
│   ├── options.html
│   ├── options.css
│   └── options.js                # Persistent settings form, import/export (later)
│
├── rules/
│   ├── rules_ads.json            # declarativeNetRequest static rules (ads/trackers)
│   └── rules_trackers.json       # Optional split for maintainability
│
├── assets/
│   └── icons/                    # 16, 32, 48, 128 px PNGs
│       ├── icon16.png
│       ├── icon48.png
│       └── icon128.png
│
└── lib/
    └── storage.js                # Thin wrapper: chrome.storage.sync defaults + get/set
```

**Optional later (not MVP):**

```
├── content/
│   └── generic-video-cap.js      # Non-YouTube `<video>` max resolution hints
├── background/
│   └── stats.js                  # Rolling byte estimates per domain
└── options/
    └── blocklists/               # User-editable custom domains
```

---

## Feature Breakdown by Phase

### Phase 1 — MVP (1–2 days)

| Feature | What it does | Primary location |
|---------|--------------|------------------|
| **Ad/tracker blocking** | Block known ad & analytics domains via static DNR rules | `rules/`, `background/service-worker.js` |
| **Autoplay block** | Set `autoplay=false`, pause autoplaying media on load | `content/block-autoplay.js` |
| **Image lazy-load** | Force `loading="lazy"` on images; defer offscreen if needed | `content/lazy-images.js` |
| **YouTube quality cap** | Cap playback resolution (e.g. 480p / 360p) on youtube.com | `content/youtube-quality.js` |
| **Toggle UI** | Master on/off + per-feature switches in popup | `popup/`, `lib/storage.js` |

### Phase 2 — Post-MVP

- Per-site allowlist / blocklist UI
- Generic video quality hints on common players (limited effectiveness)
- Data-savings **estimates** (blocked request count × average size — not exact)
- Badge showing “savings today” (approximate)
- `chrome.storage.sync` for settings across devices
- Optional “data saver mode” preset (aggressive defaults)

### Phase 3 — Nice-to-have

- Custom user block rules
- WebRTC / prefetch throttling research
- Firefox port (WebExtensions overlap)
- Export/import settings

---

## MVP Scope Detail

Build these five behaviors first; everything else waits.

1. **Install & enable** — Extension loads with sensible defaults (blocking on, YouTube cap 480p, lazy images on, autoplay block on).
2. **DNR blocking** — Ship a small curated static ruleset (~50–200 rules) for major ad/tracker domains. Toggle enables/disables the ruleset via `updateEnabledRulesets` or dynamic rule IDs.
3. **Content injection** — Single content script bundle runs at `document_idle` on `<all_urls>` (or `*://*/*` excluding `chrome://`). Each module no-ops if disabled in storage.
4. **YouTube cap** — Hook `yt-player` / `movie_player` API or intercept quality menu; set max quality on player ready. Fallback: CSS + periodic check for quality button.
5. **Popup** — Master switch, 4 sub-toggles, “Options” link. Changes persist immediately and notify active tab via `chrome.tabs.sendMessage`.

**Out of scope for MVP:** exact byte metering, DRM stream manipulation, Netflix/Spotify quality control, custom filter list editor.

---

## Chrome APIs by Feature

| Feature | APIs | Notes |
|---------|------|-------|
| Ad/tracker blocking | `declarativeNetRequest`, `declarativeNetRequestFeedback` (optional) | Static rules in `rules/*.json`; `host_permissions` not needed for block-only |
| Settings / toggles | `chrome.storage.local` (MVP), `chrome.storage.sync` (later) | Defaults in service worker on install |
| Popup ↔ page sync | `chrome.runtime.sendMessage`, `chrome.tabs.sendMessage`, `chrome.tabs.query` | Content script listens for `settingsUpdated` |
| Autoplay / lazy images | Content scripts only | No extra permissions |
| YouTube quality | Content scripts + `host_permissions` for `*://*.youtube.com/*` if isolated | Site-specific; fragile to UI changes |
| Badge (later) | `chrome.action.setBadgeText` | Show blocked count or “ON” |
| Install defaults | `chrome.runtime.onInstalled` | Seed storage, enable default rulesets |

**Manifest permissions (MVP minimum):**

```json
{
  "permissions": ["storage", "declarativeNetRequest", "declarativeNetRequestFeedback"],
  "host_permissions": ["*://*.youtube.com/*"],
  "declarative_net_request": {
    "rule_resources": [{ "id": "ads", "enabled": true, "path": "rules/rules_ads.json" }]
  }
}
```

Content scripts typically need no host permission beyond matches in manifest.

---

## Known Limitations

| Limitation | Why |
|------------|-----|
| **DRM (Widevine)** | Encrypted streams (Netflix, Disney+, etc.) cannot be re-encoded or quality-limited by extensions. Browser/player controls only. |
| **Adaptive streaming (DASH/HLS)** | Players choose bitrate dynamically; extension can only nudge (player API, max resolution hints), not guarantee savings. |
| **YouTube fragility** | DOM/API changes break quality-cap scripts; expect occasional maintenance. |
| **Estimated vs exact bytes** | DNR can count blocked requests (`declarativeNetRequestFeedback`) but not precise bytes saved on allowed traffic. True metering needs `webRequest` (limited in MV3) or proxy — overkill for MVP. |
| **First-party ads** | Static block lists miss embedded/sponsored content served from the page’s own domain. |
| **Service worker sleep** | MV3 SW terminates; state must live in `chrome.storage`, not in-memory globals. |
| **CSP / isolated worlds** | Content scripts cannot patch page JS directly; use DOM APIs or injected script tags where allowed. |

**Honest UX copy:** Present savings as “estimated” or “requests blocked,” not “MB saved” unless calibrated.

---

## Data Flow (MVP)

```mermaid
flowchart LR
    subgraph User
        P[Popup toggles]
        O[Options page]
    end

    subgraph Background
        SW[Service Worker]
        ST[(chrome.storage.local)]
        DNR[declarativeNetRequest]
    end

    subgraph Page
        CS[Content Scripts]
        DOM[Page DOM / Media]
    end

    P -->|save settings| ST
    O -->|save settings| ST
    ST --> SW
    SW -->|enable/disable rulesets| DNR
    SW -->|settingsUpdated| CS
    P -->|sendMessage| CS
    DNR -->|block request| NET[Network]
    CS -->|lazy, autoplay, YT cap| DOM
    DNR -.->|optional: blocked count| SW
    SW -->|badge ON/OFF| P
```

**Typical session:**

1. User opens popup → toggles “Block ads” off → `storage` updated → SW disables DNR ruleset.
2. User toggles “YouTube 480p” on → message to YouTube tab → `youtube-quality.js` applies cap.
3. New tab loads → content script reads storage on inject → applies enabled modules.

---

## Implementation Order (Suggested)

1. `manifest.json` + icons + empty service worker
2. `lib/storage.js` + install defaults
3. Popup UI wired to storage
4. DNR rules file + SW toggle
5. Content modules (lazy → autoplay → YouTube)
6. Options page (can mirror popup for MVP)
7. Manual test checklist on YouTube, news site, generic page with images

---

## Success Criteria for MVP

- [ ] Toggle extension off → no content changes, DNR rules disabled
- [ ] Ads/trackers blocked on a test page (verify in DevTools Network)
- [ ] Images use lazy loading on a heavy article page
- [ ] Autoplay videos do not start with sound (or at all)
- [ ] YouTube plays at or below configured cap
- [ ] Settings survive browser restart

---

*Blueprint only — no implementation in this document. Start with `manifest.json` and the service worker shell.*
