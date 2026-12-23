# Changelog

All notable changes to **Exile Trade Sums** are documented in this file using the [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format.

## [Unreleased]

## [1.9.0] - 2026-12-23

### Added
- Collapsible right-edge Shadow DOM Sidecard (`sidecard.js`) on `pathofexile.com/trade/*` and `trade2/*` with live two-way sync to the toolbar popup, hidden-stat count badge, `Esc` collapse (including inside inputs), and persisted open/collapsed state (`poe2tt_sidecard_open`).
- Automated DOM test (`sidecard_shadow_dom_toggle_sync_and_xss_safety`) covering Shadow DOM mount, toggle persistence, XSS safety, chip restore, and `Escape` handling.

### Changed
- Rewrote popup and sidecard setting labels with short plain-English descriptions (`Stat totals & open slots`, `Key single stats`, `Merge duplicate mods`, `Attribute warnings`, `Show hidden (faded)`, `Restore all`).
- Hardened `.poe2tt-hide-btn` layout (`display: inline-flex`, `z-index: 2`, `box-sizing: border-box`) against page CSS resets.
- Updated `manifest.json`, `package.py`, `README.md`, `PRIVACY.md`, and `CHROMEWEBSTORE.md` for `v1.9.0`.

## [1.8.0] - 2026-12-23

### Added
- Support for Path of Exile 1 trade (`https://www.pathofexile.com/trade/*`) alongside Path of Exile 2 (`https://www.pathofexile.com/trade2/*`).
- Game-aware attribute scaling for Life and Mana totals: PoE 1 uses `+1` per `2` Str/Int (truncated), PoE 2 uses `+2` per Str/Int.
- Additional PoE 1 stats and mechanics: `Ward`, `Spell Suppression`, `Crit Multi`, `DoT Multi`, `+Level of all … Skill Gems`, `+Level of Socketed … Gems`, `Regenerate #/% per second`, `Cooldown Recovery Rate`, `Accuracy`, `Penetration`, `Damage as Extra`, `Block`, `Recoup`, and `on Kill` / `per Hit`.
- Support for `veiled`, `scourge`, and `crucible` modifiers, `Mirrored` item flags, `Cluster`/`Abyss` jewels (4-mod cap), `Stygian Vise`/`Talisman` jewellery detection, `Str: N` requirement format, and legacy popup pseudo styling.
- Automated DOM tests (`46 passed`) and security/stress tests (`19 passed`) via Edge WebView2 (`tests/run_tests.py`).

### Changed
- Updated `manifest.json`, `README.md`, `PRIVACY.md`, and `CHROMEWEBSTORE.md` for PoE 1 + PoE 2 support and public GitHub hosting.
- Updated repository URLs and support contact in docs to use GitHub Issues without publishing a personal email address.

## [1.7.0] - 2026-12-23

### Added
- Initial public store-prep release renamed to **Exile Trade Sums** with English UI and Sigma icons (`16×16`, `48×48`, `128×128`).
- Stat totals, universal template matching for duplicate modifiers, open modifier slot detection (`Empty Modifiers`), and attribute requirement warnings (`Str`/`Dex`/`Int`).
- Local click-to-sort and weighted Multi-Sort (`Ctrl/Shift + Click` to add/increment weights, `Ctrl/Shift + Right-Click` to remove), plus mainstat sorting on armour/evasion/ES mainstats.
- Hover `×` button to hide individual stats with popup restore chips, `Show all`, and dimmed preview toggle (`Preview hidden stats`).
- Clean packaging script (`package.py`) outputting `dist/exile-trade-sums-v<version>.zip` with only runtime files.

### Security
- Hardened parser, calculator, sorter, and popup storage normalization against XSS (no `innerHTML`/`eval`), prototype key collisions, extreme numbers, ReDoS, control/bidi characters, and observer loops.
- Restricted host matching to HTTPS-only `pathofexile.com/trade*` with minimal `storage` permission (`chrome.storage.local` only, no network requests).
