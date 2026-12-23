# Changelog

All notable changes to **Exile Trade Sums** are documented in this file using the [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format.

## [Unreleased]

## [1.9.1] - 2026-12-23

### Fixed
- **Preferences & Hidden Stats (`content.js`):** Fixed `getPrefs(null)` / `enqueueCards` passing `null` instead of `undefined`, which silently reset all live renders to `DEFAULT_PREFS` (ignoring `Max Str/Dex/Int`, toggles, and hidden stats). Also prevented duplicate re-renders on `chrome.storage.onChanged` echoes.
- **Sorting & `Load More` (`sorter.js`, `content.js`):** Excluded `.row.controls` (`Load More` button row) from item sorting; re-applied active single/multi-sort when `Load More` appends/prepends rows; auto-cleared stale sort state & indicators when a new search replaces rows inside a reused `.resultset`; eliminated the O(N²) `refreshActiveIndicators` cascade and per-card `getComputedStyle` thrashing (`13×` faster on 200-card re-renders).
- **Mainstat Re-Render & PoE 1 Defences (`parser.js`, `content.js`):** Ignored injected `[data-poe2tt]` badges (e.g. `×2` weight tags) when parsing defences so re-rendering no longer loses `localDefences` or drops Multi-Sort scores; added `at max Quality:` preview parsing and thousands-comma handling; preserved native element `title` attributes.
- **PoE 1 / PoE 2 Parser & Calculator Parity (`parser.js`, `calculator.js`):** Merged `+` and `-` template lines of the same stat (e.g. Kalandra/Reflected/Scourge); added `+Level of all Skill Gems`, `+Level of Socketed Gems`, `Elemental as Extra Chaos`, `ES Regen/s`, `maximum Life/Mana/ES %`, and `Total Mana Cost of Skills`; allowed `4–8` span `Requires` wrappers with `(augmented)`/`(unmet)`; skipped range-only `.lc.l` tags before `P`/`S` and cleared ambiguous combined tags (`P5 + S2`); narrowed Jewel/Jewellery/Heist Trinket detection to base-type lines (guarding `Ring Mail` and property lines mentioning `Jewel`); prevented contradictory `Empty Modifier` splits (e.g. `1 Empty Modifier (2S)`) from split hybrid lines; extracted range midpoints on native pseudo lines and normalized variant pseudo wording; stripped inline `(crafted)`/`(implicit)` tags.
- **Compact Layout & Input Feedback (`styles.css`, `popup.js`, `popup.css`, `sidecard.js`):** Added left-aligned `.poe2tt-totals--left` matching PoE 1 Compact / Compact Two-Columned views (auto-refreshed on `.layout-btn` toggle); wrapped long lines instead of overflowing narrow boxes; capped `.poe2tt-sort-bar` height (`max-height: min(35vh, 220px)`); added red `.is-invalid` & status feedback for out-of-range numeric limits (`0–999999`).
- **Regression Tests (`tests/test_runner.html`):** Added 4 PoE 1 / PoE 2 regression tests (`51 passed, 0 failed`; `security_stress_runner.html`: `19 passed, 0 failed`).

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
