# Exile Trade Sums (Chrome / Edge / Opera)

Manifest V3 browser extension for `https://www.pathofexile.com/trade/*` (Path of Exile 1) and `https://www.pathofexile.com/trade2/*` (Path of Exile 2), English trade sites — **100% passive DOM reading**, no API requests, no tracking, no cookies or session access.

> Unofficial fan-made tool. Not affiliated with or endorsed by Grinding Gear Games. Path of Exile and Path of Exile 2 are trademarks of Grinding Gear Games Limited.

## Features
- **Stat totals (styled like native pseudo lines):**
  - Individual resistances (`Fire`, `Cold`, `Lightning`, `Chaos`) + `total Elemental Resistance` (splits dual resistances, multiplies `all Elemental Resistances` ×3, includes runes/implicits/enchants/fractured/desecrated)
  - `total maximum Life` & `total maximum Mana` (automatically uses **PoE 1:** `+1` per `2` Str/Int truncated, **PoE 2:** `+2` per Str/Int)
  - Attributes (`Strength`, `Dexterity`, `Intelligence`, `total Attributes` incl. `all Attributes`)
  - Defences (`Armour`, `Evasion Rating`, `maximum Energy Shield`, `Ward`, `% Armour/Evasion/ES/Ward` incl. hybrids) — automatically hidden on armour pieces that already show a local value, kept on **rings, amulets, belts, talismans, Stygian Vises & jewels**.
- **Click-to-sort & weighted Multi-Sort (100% local):**
  - **Click** any injected line (incl. `Empty Modifiers`) to sort loaded results (`▼` high → `▲` low → original order).
  - **Ctrl/Shift + Click** on injected lines, native pseudo lines, or armour/evasion/ES/Ward mainstats (`◆`) adds a stat with weight `×1` (repeat to increment `×2`, `×3`, … up to `×99`). Release Ctrl/Shift to sort by matched count (`3/3` before `2/3`) + weighted score (`0–100.0%`).
  - **Ctrl/Shift + Right-Click** (or clicking a chip in the bottom bar) removes a stat from Multi-Sort.
- **Key single stats & duplicate combiner (toggleable in popup):** `Movement Speed`, `Item Quantity/Rarity`, `Spirit`, `Life/Mana/ES Regen` (`Regenerate #/% per second` & PoE 2 wording), `ES Recharge`, `maximum Life/Mana/ES %`, `Total Mana Cost of Skills`, `Spell Suppression`, `max Resistances`, `Attack/Cast Speed`, `Crit` / `Crit Multi` / `DoT Multi`, `+Level of all … Skills/Skill Gems`, `+Level of Socketed … Gems`, `Accuracy`, `Penetration`, `Damage as Extra`, `% Defences`, `Block`, `Stun Threshold`, `Recoup`, `on Kill` / `per Hit`, `Cooldown Recovery Rate`, plus universal template matching for duplicate lines.
- **Open modifier slots:** `X Empty Modifiers (YP / ZS)` (hidden on uniques/foil uniques; corrupted & mirrored items flagged; Cluster/Abyss/regular jewels capped at 4 mods; includes `veiled`/`crafted`/`fractured`/`desecrated` and ignores `implicit`/`enchant`/`rune`/`scourge`/`crucible`).
- **Attribute requirement warnings:** Compares `Requires:` against your configured **Max Strength / Dexterity / Intelligence** limits (item's own `+Str/Dex/Int` mods are *not* counted). Exceeded values are highlighted red with a `Missing: ...` badge.
- **Hide individual stats:** Hover any injected line and click `×` to hide it across all items (sort values remain available). Restore or preview hidden stats from the popup or the collapsible right-edge Sidecard on Trade pages.
- **Collapsible in-page Sidecard:** Docked right-edge `<` tab (Shadow DOM isolated, zero extra permissions) that expands into the same settings & hidden-stats controls synced live with the toolbar popup (`Esc` collapses).

## Language Support
- Extension UI and store listing: **English**
- Supported trade sites: **English only** (`https://www.pathofexile.com/trade/*` and `https://www.pathofexile.com/trade2/*`). Localized subdomains (`de.`, `fr.`, `ru.`, etc.) are not currently supported.

## Load Unpacked (Chrome / Edge / Opera)
1. Open `chrome://extensions` (`edge://extensions` / `opera://extensions`).
2. Enable **Developer mode**.
3. Click **Load unpacked** and select this folder.
4. Click the toolbar icon and enter your **Max Strength / Dexterity / Intelligence** limits. Changes apply immediately to open trade tabs.

## Tests & Packaging
From the repository root (DOM tests require `pywebview` on Windows / Edge WebView2):
```powershell
python tests/run_tests.py
python tests/run_tests.py security_stress_runner.html
python package.py
```
`package.py` validates `manifest.json` and icon PNG dimensions and outputs `dist/exile-trade-sums-v<version>.zip` with only runtime files.

## Links
- **Changelog:** [CHANGELOG.md](./CHANGELOG.md)
- **Privacy Policy:** [PRIVACY.md](./PRIVACY.md) (`https://github.com/Maraskan/exile-trade-sums/blob/main/PRIVACY.md`)
- **Store Listing & Submission Notes:** [CHROMEWEBSTORE.md](./CHROMEWEBSTORE.md)
- **Bugs & Suggestions:** https://github.com/Maraskan/exile-trade-sums/issues
- **License:** [MIT](./LICENSE)
