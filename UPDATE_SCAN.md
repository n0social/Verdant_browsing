# Update scan — v0.3.2 (2025-12-13)

Source baseline: Chrome Web Store package **0.3.1** (`demfdaghacholeemjjjndfmcdlilehkb`), synced into this repo.

## Applied in 0.3.2

- **Leave a review** — Options page and toolbar popup link to the [Chrome Web Store reviews page](https://chromewebstore.google.com/detail/demfdaghacholeemjjjndfmcdlilehkb/reviews).
- **Manifest** — Removed `update_url` from the dev/ZIP build (store injects on publish). Version **0.3.2**.
- **Repository** — Full extension tree committed (was policy-only).

## Permissions audit (unchanged; all in use)

| Permission | Use |
| ---------- | --- |
| `storage` | Settings + optional `chrome.storage.sync` |
| `declarativeNetRequest` | Ad/tracker blocking rules |
| `declarativeNetRequestFeedback` | Stats / blocked-request estimates |
| `activeTab` | Popup actions on current tab |

## Optional follow-ups (not in 0.3.2)

- Manifest `host_permissions` documentation for reviewers (content scripts use `<all_urls>` but DNR does not require host permission entry).
- Rename root `Privacy-policy` → `PRIVACY.md` for consistency with other HarborWorks listings.
- Periodic refresh of `rules/rules_ads.json` filter lists.