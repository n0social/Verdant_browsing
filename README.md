# Verdant Browse — Chrome Extension

**Browse lighter. Waste less data.**

Verdant Browse is an alternative to heavy, ad-filled browsing — it trims wasted downloads so you use less mobile data, stay inside datacaps, and put less strain on your connection. Block ads, defer heavy media, and cap video quality without changing how you use the web.

## Features

- **Block ads & trackers** — Curated rules for major ad and analytics domains
- **Block autoplay media** — Videos and audio wait until you choose to play
- **Lazy-load images** — Offscreen images load only when needed
- **YouTube quality cap** — Limits playback to 360p or 480p on youtube.com
- **Estimated savings** — Tracks blocked requests and approximate data trimmed
- **Presets** — Balanced and Light browsing modes
- **Per-site controls** — Skip lighter browsing on trusted sites

## Install (development)

1. Open Chrome and go to `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select this repository folder (contains `manifest.json`).

**Release ZIP (v0.3.2):** [dist/verdant-browse-v0.3.2.zip](dist/verdant-browse-v0.3.2.zip)  
Raw download: `https://github.com/n0social/Verdant_browsing/raw/main/dist/verdant-browse-v0.3.2.zip`

## Usage

Click the Verdant Browse icon in the toolbar. Toggle **Lighter browsing** on, pick **Balanced** or **Light** mode, or customize individual features.

On YouTube, use **Apply YouTube quality now** in the popup if quality did not set automatically.

Open **Options** (extension menu → Options) for full controls, allowlists, and **Leave a review**.

## Reload after changes

After editing code, reload the extension at `chrome://extensions`.

## Limitations

- Savings are estimated, not exact byte counts
- YouTube quality capping uses the player settings menu once per video
- DRM streams (Netflix, etc.) cannot be limited by extensions
- Ad blocking is relaxed on youtube.com so playback stays reliable
