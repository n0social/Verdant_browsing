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

## Applied in 0.3.3

- **Extended ad list** — Second static ruleset `rules_ads_extended.json` + Options toggle (Light preset enables it).
- **Privacy** — `PRIVACY.md` + link on Options; Options open in a full tab (`options_ui.open_in_tab`).
- **Review prompt** — Soft banner after 7 days or ~5 MB estimated savings; “Not now” snoozes 30 days.
- **Performance** — Content scripts registered only when lighter browsing is on; debounced tab notifications; lazy-image observer batched with `requestAnimationFrame`.
- **UX** — Domain list validation, dynamic list size warning, sync explanation, popup “Full settings → Options”, YouTube cap failure hint + debug toggle.
- **Engineering** — `scripts/validate-extension.sh`, GitHub Actions workflow, `tabs` + `scripting` permissions.

## Optional follow-ups

- Manifest `host_permissions` documentation for reviewers.
- Periodic refresh of static filter lists.