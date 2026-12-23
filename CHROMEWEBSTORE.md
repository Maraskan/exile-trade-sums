# Chrome Web Store Listing — Exile Trade Sums

> Last Updated: 2026-12-23

## Store Listing

**Extension Name** [REQUIRED]
Exile Trade Sums

**Short Description** [REQUIRED]
Shows stat totals, open modifier slots, requirement warnings, and multi-stat sorting on pathofexile.com/trade & trade2.

*(119 / 132 characters — matches `manifest.json`)*

**Detailed Description** [REQUIRED]
Exile Trade Sums calculates combined item stats, open modifier slots, and attribute requirement warnings directly on the English Path of Exile 1 and Path of Exile 2 trade sites (pathofexile.com/trade and pathofexile.com/trade2). Everything runs locally on your device without external requests or tracking.

KEY FEATURES
• Combined Stat Totals — Sums individual and total Elemental Resistances (including all Elemental Resistances and dual resistances), Chaos Resistance, Life (automatically using +1 per 2 Str in PoE 1 and +2 per Str in PoE 2), Mana (+1 per 2 Int in PoE 1, +2 per Int in PoE 2), Attributes, and jewellery Defences (including Ward) right below native pseudo lines.
• Key Single & Duplicate Stats — Highlights popular stats such as Movement Speed, Item Quantity/Rarity, Spirit, Regeneration, Spell Suppression, max Resistances, Attack/Cast Speed, Critical stats, DoT Multi, +Level of Skills/Gems, Accuracy, Penetration, Damage as Extra, Block, Cooldown Recovery Rate, and Stun Threshold, and combines duplicate modifier lines.
• Open Modifier Slots — Shows remaining open prefix/suffix slots on magic and rare items (including 4-mod jewels & cluster jewels), handles veiled/crafted/fractured/desecrated/scourge/crucible modifiers properly, and marks corrupted and mirrored items.
• Attribute Requirement Warnings — Compares each item's Strength, Dexterity, and Intelligence requirements against your own maximum limits (ignoring the item's own attribute bonuses) and highlights missing stats in red.
• Instant Local Sorting — Click any total line to sort loaded results high-to-low, low-to-high, or back to original order. Hold Ctrl/Shift while clicking our lines, native pseudo lines, or armour/evasion/energy shield/ward mainstats to build a weighted Multi-Sort score; release Ctrl/Shift to sort. Ctrl/Shift+Right-Click removes a stat.
• Hide Clutter — Hover any added line and click × to hide stats you do not care about. Restore individual stats or preview them anytime from the popup or the collapsible right-edge Sidecard.
• Collapsible Sidecard — Access all settings and hidden stats directly from a compact right-edge tab on Trade pages (synced live with the toolbar popup; press Esc to collapse).

HOW TO USE
1. Install Exile Trade Sums and open https://www.pathofexile.com/trade/ or https://www.pathofexile.com/trade2/.
2. Click the toolbar icon to set your maximum Strength, Dexterity, and Intelligence limits (leave empty to disable warnings).
3. Toggle which stat groups to display and restore hidden stats whenever needed.
4. Settings apply immediately to open trade tabs.

LANGUAGE NOTE
Currently supports the English trade sites (www.pathofexile.com/trade/* and www.pathofexile.com/trade2/*). Localized trade subdomains are not yet supported.

PRIVACY
Exile Trade Sums does not collect, transmit, or share any personal data. Your limits, toggles, and hidden stat list stay strictly on your device. No analytics, no ads, no cookies, and no session access.

SUPPORT & FEEDBACK
Found a bug or have a suggestion? Open an issue at https://github.com/Maraskan/exile-trade-sums/issues.

DISCLAIMER
Unofficial fan-made tool. Not affiliated with, endorsed by, or sponsored by Grinding Gear Games. Path of Exile and Path of Exile 2 are trademarks of Grinding Gear Games Limited.

Version 1.9.1 — Fixed live settings/hide-stat persistence, Load More re-sorting, mainstat re-render, PoE 1 parser/stat coverage, Compact alignment, and input validation.

**Category** [REQUIRED]
Search Tools *(alternative: Productivity)*

**Single Purpose** [REQUIRED]
Displays calculated stat totals, open modifier slots, attribute requirement warnings, and client-side sorting directly on the English Path of Exile 1 and Path of Exile 2 trade sites (pathofexile.com/trade and pathofexile.com/trade2).

**Primary Language** [REQUIRED]
English

---

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon [REQUIRED] | 128×128 PNG | ✅ Ready | `icons/icon-128.png` |
| Toolbar Icon | 16×16 PNG | ✅ Ready | `icons/icon-16.png` |
| Extension Page Icon | 48×48 PNG | ✅ Ready | `icons/icon-48.png` |
| Screenshot 1 [REQUIRED] | 1280×800 or 640×400 | ⬜ Not created | |
| Screenshot 2 [RECOMMENDED] | 1280×800 or 640×400 | ⬜ Not created | |
| Small Promo Tile [RECOMMENDED] | 440×280 | ⬜ Not created | |
| Marquee Promo Tile | 1400×560 | ⬜ Not created | |

### Screenshot Notes
- **Screenshot 1 (required):** Live trade search showing stat total lines blended under native pseudo lines, `Empty Modifiers`, and a red requirement warning badge. Export as JPEG or 24-bit PNG without alpha (`1280×800`).
- **Screenshot 2 (recommended):** Active weighted Multi-Sort bar at the bottom with `Score: 3/3 · 88.4%` badges and the open toolbar popup.

---

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| `storage` | permissions | Stores the user's optional max Str/Dex/Int limits, display toggles, and hidden stats locally on the device (`chrome.storage.local`) so preferences persist across browser sessions and apply immediately to open trade tabs. No data is synced or sent off-device. |
| `https://www.pathofexile.com/trade/*`, `https://www.pathofexile.com/trade2/*` | content_scripts.matches | Runs only on the English Path of Exile 1 and Path of Exile 2 trade websites to read visible item stat lines and render calculated totals, open modifier counts, requirement warnings, and local result sorting. No background requests or access to other sites. |

---

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** No

- No personally identifiable info, health, financial, authentication, communications, location, web history, user activity, or website content is collected or transmitted off-device.
- Uses `chrome.storage.local` only (NOT `chrome.storage.sync`).
- Zero `fetch()`, `XMLHttpRequest`, `WebSocket`, analytics, cookies, or session token access.

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

---

## Privacy Policy

**Privacy Policy URL** [REQUIRED]
`https://github.com/Maraskan/exile-trade-sums/blob/main/PRIVACY.md`

Source file: [PRIVACY.md](./PRIVACY.md) (hosted in the public GitHub repository).

---

## Distribution

**Visibility**: Public
**Regions**: All regions

## Developer Info

**Publisher Name** [REQUIRED]: `Maraskan` *(or your Chrome Web Store publisher name)*
**Contact Email** [REQUIRED]: `[Enter privately in Chrome Developer Dashboard]`
**Support URL** [RECOMMENDED]: `https://github.com/Maraskan/exile-trade-sums/issues`
**Homepage URL** [RECOMMENDED]: `https://github.com/Maraskan/exile-trade-sums`
**EU DSA Status**: Non-Trader (if free hobby extension with no monetization/business activity)

---

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 1.9.1 | 2026-12-23 | Fixed live prefs/hide-stat rendering (`getPrefs(null)`), `Load More` re-sorting (excluding `.row.controls`), stale sort cleanup, O(N²) refresh slowdown, `×2` mainstat re-render, PoE 1/2 parser & stat coverage, Compact alignment, and invalid limit feedback | Draft |
| 1.9.0 | 2026-12-23 | Added collapsible right-edge Sidecard synced live with the popup, clearer setting labels with short descriptions, hidden-stat badge count, and hardened hover `×` button styling | Superseded |
| 1.8.0 | 2026-12-23 | Added Path of Exile 1 trade support (`pathofexile.com/trade/*`), PoE 1 Str/Int Life/Mana scaling (`+1 per 2`), Ward, Spell Suppression/Crit Multi/Skill Gems/Regen stats, veiled/scourge/crucible mods, Mirrored items, Stygian Vise/Talisman jewellery, `Str: N` requirements format, and legacy popup pseudo styling | Superseded |
| 1.7.0 | 2026-12-23 | Initial store prep: renamed to Exile Trade Sums, English UI, Sigma icons (16/48/128), hardened parser/calculator/sorter/storage, HTTPS-only match pattern | Superseded |

---

## Packaging & Pre-Submit Checklist

Build the store ZIP with:
```powershell
python package.py
```
Output: `dist/exile-trade-sums-v1.9.1.zip` (excludes `tests/`, `README.md`, `CHROMEWEBSTORE.md`, `PRIVACY.md`, `package.py`, `.git/`, etc.).

- [x] `manifest_version: 3`
- [x] `name` matches `CHROMEWEBSTORE.md` (`Exile Trade Sums`)
- [x] `description` ≤ 132 chars (119 chars)
- [x] Icons exist at exact declared dimensions (`16×16`, `48×48`, `128×128` PNG)
- [x] Minimal permissions (`storage` + `https://www.pathofexile.com/trade/*` + `https://www.pathofexile.com/trade2/*`)
- [x] No remote code, no `eval()`, no `innerHTML`, no obfuscation
- [x] Privacy policy drafted ([PRIVACY.md](./PRIVACY.md))
- [ ] Enter Publisher Name & Contact Email privately in Chrome Developer Dashboard
- [x] Host `PRIVACY.md` at a live public URL (`https://github.com/Maraskan/exile-trade-sums/blob/main/PRIVACY.md`)
- [ ] Capture at least 1 screenshot (`1280×800` or `640×400`, no alpha)
- [ ] Upload `dist/exile-trade-sums-v1.9.1.zip` in Chrome Developer Dashboard
