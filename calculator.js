/* Pure calculation engine for Exile Trade Sums. */
(function initPoE2TTCalc(global) {
  'use strict';

  const DEFAULT_PREFS = Object.freeze({
    maxStr: null,
    maxDex: null,
    maxInt: null,
    showTotals: true,
    showExtendedStats: true,
    groupAllStats: true,
    showReqWarnings: true,
    hiddenStats: [],
    hiddenStatLabels: {},
    temporarilyShowHidden: false,
  });

  const MAX_MOD_LINE_LENGTH = 240;
  const MAX_LABEL_LENGTH = 80;
  const MAX_KEY_LENGTH = 160;
  const MAX_HIDDEN_STATS = 200;
  const MAX_LIMIT_VALUE = 999999;
  const MAX_STAT_ABS = 1e12;
  const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'hasOwnProperty']);
  const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

  const hasOwn = Object.prototype.hasOwnProperty;

  function isPlainObject(val) {
    return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
  }

  function isSafeKey(key) {
    if (typeof key !== 'string') return false;
    const trimmed = key.trim();
    if (!trimmed || trimmed.length > MAX_KEY_LENGTH) return false;
    if (UNSAFE_KEYS.has(trimmed)) return false;
    if (CONTROL_CHARS_REGEX.test(trimmed)) {
      CONTROL_CHARS_REGEX.lastIndex = 0;
      return false;
    }
    return true;
  }

  function stripControlChars(text) {
    return String(text || '').replace(CONTROL_CHARS_REGEX, '');
  }

  function truncateText(text, maxLen) {
    const clean = stripControlChars(text).replace(/\s+/g, ' ').trim();
    if (!maxLen || clean.length <= maxLen) return clean;
    return `${clean.slice(0, Math.max(1, maxLen - 1)).trimEnd()}\u2026`;
  }

  function isValidStatNumber(n) {
    return typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= MAX_STAT_ABS;
  }

  function safeAdd(current, delta) {
    if (!isValidStatNumber(delta)) return null;
    const next = current + delta;
    return isValidStatNumber(next) ? next : null;
  }

  function parseLimit(raw) {
    if (raw === null || raw === undefined || raw === '') return null;
    if (typeof raw === 'boolean') return null;
    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0 || num > MAX_LIMIT_VALUE) return null;
    return Math.floor(num);
  }

  function sanitizePrefs(raw) {
    const src = isPlainObject(raw) ? raw : {};
    const hiddenStats = [];
    const seenHidden = new Set();
    if (Array.isArray(src.hiddenStats)) {
      for (let i = 0; i < src.hiddenStats.length && hiddenStats.length < MAX_HIDDEN_STATS; i++) {
        const key = src.hiddenStats[i];
        if (!isSafeKey(key) || seenHidden.has(key)) continue;
        seenHidden.add(key);
        hiddenStats.push(key);
      }
    }

    const hiddenStatLabels = Object.create(null);
    if (isPlainObject(src.hiddenStatLabels)) {
      const keys = Object.keys(src.hiddenStatLabels);
      for (let i = 0; i < keys.length && i < MAX_HIDDEN_STATS * 2; i++) {
        const key = keys[i];
        if (!isSafeKey(key)) continue;
        const val = src.hiddenStatLabels[key];
        if (typeof val !== 'string') continue;
        const cleaned = truncateText(val, MAX_LABEL_LENGTH);
        if (cleaned) hiddenStatLabels[key] = cleaned;
      }
    }

    const boolOrDefault = (val, fallback) => (typeof val === 'boolean' ? val : fallback);

    return {
      maxStr: hasOwn.call(src, 'maxStr') ? parseLimit(src.maxStr) : DEFAULT_PREFS.maxStr,
      maxDex: hasOwn.call(src, 'maxDex') ? parseLimit(src.maxDex) : DEFAULT_PREFS.maxDex,
      maxInt: hasOwn.call(src, 'maxInt') ? parseLimit(src.maxInt) : DEFAULT_PREFS.maxInt,
      showTotals: hasOwn.call(src, 'showTotals') ? boolOrDefault(src.showTotals, DEFAULT_PREFS.showTotals) : DEFAULT_PREFS.showTotals,
      showExtendedStats: hasOwn.call(src, 'showExtendedStats') ? boolOrDefault(src.showExtendedStats, DEFAULT_PREFS.showExtendedStats) : DEFAULT_PREFS.showExtendedStats,
      groupAllStats: hasOwn.call(src, 'groupAllStats') ? boolOrDefault(src.groupAllStats, DEFAULT_PREFS.groupAllStats) : DEFAULT_PREFS.groupAllStats,
      showReqWarnings: hasOwn.call(src, 'showReqWarnings') ? boolOrDefault(src.showReqWarnings, DEFAULT_PREFS.showReqWarnings) : DEFAULT_PREFS.showReqWarnings,
      hiddenStats,
      hiddenStatLabels,
      temporarilyShowHidden: hasOwn.call(src, 'temporarilyShowHidden') ? Boolean(src.temporarilyShowHidden) : DEFAULT_PREFS.temporarilyShowHidden,
    };
  }

  const AFFIX_SLOT_KINDS = new Set(['explicit', 'crafted', 'desecrated', 'fractured', 'veiled']);

  const RES_NAME_MAP = Object.assign(Object.create(null), {
    fire: 'fireRes',
    cold: 'coldRes',
    lightning: 'lightningRes',
    chaos: 'chaosRes',
  });

  const ATTR_NAME_MAP = Object.assign(Object.create(null), {
    strength: 'str',
    dexterity: 'dex',
    intelligence: 'int',
  });

  const CORE_PATTERNS = [
    { key: 'life', regex: /^([+-]?\d+(?:\.\d+)?)\s+to\s+maximum\s+Life$/i },
    { key: 'mana', regex: /^([+-]?\d+(?:\.\d+)?)\s+to\s+maximum\s+Mana$/i },
    { key: 'armour', regex: /^([+-]?\d+(?:\.\d+)?)\s+to\s+Armour$/i },
    { key: 'evasion', regex: /^([+-]?\d+(?:\.\d+)?)\s+to\s+Evasion\s+Rating$/i },
    { key: 'energyShield', regex: /^([+-]?\d+(?:\.\d+)?)\s+to\s+maximum\s+Energy\s+Shield$/i },
    { key: 'ward', regex: /^([+-]?\d+(?:\.\d+)?)\s+to\s+Ward$/i },
  ];

  function formatNumber(value) {
    if (!Number.isFinite(value)) return '0';
    if (Number.isInteger(value)) return String(value);
    return Number(value.toFixed(2)).toString();
  }

  function formatSigned(value, suffix) {
    const safe = Number.isFinite(value) ? value : 0;
    const sign = safe >= 0 ? '+' : '';
    return `${sign}${formatNumber(safe)}${suffix || ''}`;
  }

  function shortStatLabel(text) {
    const cleaned = stripControlChars(text)
      .slice(0, MAX_MOD_LINE_LENGTH)
      .replace(/^\s*[+-]?\d+(?:\.\d+)?%?\s+/, '')
      .replace(/\s*\(total\)\s*/gi, '')
      .replace(/\btotal\s+/gi, '')
      .replace(/^to\s+/i, '')
      .replace(/^maximum\s+/i, 'Max ')
      .replace(/^increased\s+/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    return truncateText(cleaned, MAX_LABEL_LENGTH);
  }

  function normalizePseudoKey(text) {
    return stripControlChars(text)
      .slice(0, MAX_MOD_LINE_LENGTH)
      .toLowerCase()
      .replace(/\([^)]*\)/g, ' ')
      .replace(/[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?%?/g, ' ')
      .replace(/[+-]?\d+(?:\.\d+)?%?/g, ' ')
      .replace(/[^\w\s]/g, ' ')
      .replace(/\bmodifiers\b/g, 'modifier')
      .replace(/\btotal to maximum\b/g, 'total maximum')
      .replace(/\btotal to elemental resistance\b/g, 'total elemental resistance')
      .replace(/\btotal to all attributes\b/g, 'total attributes')
      .replace(/\btotal to attributes\b/g, 'total attributes')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseNumericToken(raw) {
    const s = String(raw || '').trim();
    if (/^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(s)) return Number(s.replace(/,/g, ''));
    return Number(s);
  }

  function extractNumericValue(text) {
    const clean = stripControlChars(text).slice(0, MAX_MOD_LINE_LENGTH).replace(/\s+/g, ' ').trim();
    if (!clean) return null;
    const rangeMatch = clean.match(/^(.*?)([+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?|[+-]?\d+(?:\.\d+)?)\s+(?:to|[–—-])\s+([+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?|[+-]?\d+(?:\.\d+)?)(.*)$/i);
    if (rangeMatch) {
      const a = parseNumericToken(rangeMatch[2]);
      const b = parseNumericToken(rangeMatch[3]);
      if (isValidStatNumber(a) && isValidStatNumber(b)) {
        const avg = (a + b) / 2;
        return isValidStatNumber(avg) ? avg : null;
      }
    }
    const singleMatch = clean.match(/[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?|[+-]?\d+(?:\.\d+)?/);
    if (!singleMatch) return null;
    const val = parseNumericToken(singleMatch[0]);
    return isValidStatNumber(val) ? val : null;
  }

  function parseResistanceLine(text, acc) {
    let m = text.match(/^([+-]?\d+(?:\.\d+)?)%\s+to\s+all\s+Elemental\s+Resistances$/i);
    if (m) {
      const val = Number(m[1]);
      if (!isValidStatNumber(val)) return true;
      const f = safeAdd(acc.fireRes, val);
      const c = safeAdd(acc.coldRes, val);
      const l = safeAdd(acc.lightningRes, val);
      if (f !== null && c !== null && l !== null) {
        acc.fireRes = f;
        acc.coldRes = c;
        acc.lightningRes = l;
      }
      return true;
    }

    m = text.match(/^([+-]?\d+(?:\.\d+)?)%\s+to\s+(Fire|Cold|Lightning|Chaos)\s+and\s+(Fire|Cold|Lightning|Chaos)\s+Resistances$/i);
    if (m) {
      const val = Number(m[1]);
      if (!isValidStatNumber(val)) return true;
      const k1 = RES_NAME_MAP[m[2].toLowerCase()];
      const k2 = RES_NAME_MAP[m[3].toLowerCase()];
      const v1 = safeAdd(acc[k1], val);
      if (v1 !== null) acc[k1] = v1;
      const v2 = safeAdd(acc[k2], val);
      if (v2 !== null) acc[k2] = v2;
      return true;
    }

    m = text.match(/^([+-]?\d+(?:\.\d+)?)%\s+to\s+(Fire|Cold|Lightning|Chaos)\s+Resistance$/i);
    if (m) {
      const val = Number(m[1]);
      if (!isValidStatNumber(val)) return true;
      const k = RES_NAME_MAP[m[2].toLowerCase()];
      const v = safeAdd(acc[k], val);
      if (v !== null) acc[k] = v;
      return true;
    }

    return false;
  }

  function parseAttributeLine(text, acc) {
    let m = text.match(/^([+-]?\d+(?:\.\d+)?)\s+to\s+all\s+Attributes$/i);
    if (m) {
      const val = Number(m[1]);
      if (!isValidStatNumber(val)) return true;
      const s = safeAdd(acc.str, val);
      const d = safeAdd(acc.dex, val);
      const i = safeAdd(acc.int, val);
      if (s !== null && d !== null && i !== null) {
        acc.str = s;
        acc.dex = d;
        acc.int = i;
      }
      return true;
    }

    m = text.match(/^([+-]?\d+(?:\.\d+)?)\s+to\s+(Strength|Dexterity|Intelligence)\s+and\s+(Strength|Dexterity|Intelligence)$/i);
    if (m) {
      const val = Number(m[1]);
      if (!isValidStatNumber(val)) return true;
      const k1 = ATTR_NAME_MAP[m[2].toLowerCase()];
      const k2 = ATTR_NAME_MAP[m[3].toLowerCase()];
      const v1 = safeAdd(acc[k1], val);
      if (v1 !== null) acc[k1] = v1;
      const v2 = safeAdd(acc[k2], val);
      if (v2 !== null) acc[k2] = v2;
      return true;
    }

    m = text.match(/^([+-]?\d+(?:\.\d+)?)\s+to\s+(Strength|Dexterity|Intelligence)$/i);
    if (m) {
      const val = Number(m[1]);
      if (!isValidStatNumber(val)) return true;
      const k = ATTR_NAME_MAP[m[2].toLowerCase()];
      const v = safeAdd(acc[k], val);
      if (v !== null) acc[k] = v;
      return true;
    }

    return false;
  }

  function parseCoreLine(text, acc) {
    for (let i = 0; i < CORE_PATTERNS.length; i++) {
      const entry = CORE_PATTERNS[i];
      const m = text.match(entry.regex);
      if (m) {
        const val = Number(m[1]);
        if (!isValidStatNumber(val)) return true;
        const v = safeAdd(acc[entry.key], val);
        if (v !== null) acc[entry.key] = v;
        return true;
      }
    }
    return false;
  }

  // High-value PoE 1 & PoE 2 stats shown even at 1x when showExtendedStats is enabled
  // and not already provided natively by the trade site.
  const EXTENDED_TEMPLATE_PATTERNS = [
    // Utility & Speed
    /^#% increased Movement Speed$/i,
    /^#% increased Quantity of Items found$/i,
    /^#% increased Rarity of Items found$/i,
    /^\+# to Spirit$/i,
    /^#% increased Spirit$/i,
    /^#% increased (?:Spirit|Mana) Reservation Efficiency of Skills$/i,
    /^#% increased Cooldown Recovery Rate$/i,
    // Sustain
    /^# Life Regeneration per second$/i,
    /^Regenerate # (?:Life|Mana|Energy Shield) per second$/i,
    /^Regenerate #% of (?:Life|Mana|Energy Shield) per second$/i,
    /^#% increased Mana Regeneration Rate$/i,
    /^#% faster start of Energy Shield Recharge$/i,
    /^#% increased Energy Shield Recharge Rate$/i,
    /^Recover #% of maximum (?:Life|Mana) on Kill$/i,
    /^(?:Gain|Grants) # (?:Life|Mana) per Enemy Hit(?: with Attacks)?$/i,
    /^\+# (?:Life|Mana) gained (?:for each Enemy hit by your Attacks|on Kill)$/i,
    /^#% of Damage taken Recouped as (?:Life|Mana|Energy Shield)$/i,
    /^[+-]?# to Total Mana Cost of (?:Non-Channelling )?Skills$/i,
    /^#% increased maximum (?:Life|Mana|Energy Shield)$/i,
    // Defences (%), Block, Suppression & Stun
    /^#% increased Armour$/i,
    /^#% increased Evasion Rating$/i,
    /^#% increased Energy Shield$/i,
    /^#% increased Ward$/i,
    /^#% increased Armour and Evasion$/i,
    /^#% increased Armour and Energy Shield$/i,
    /^#% increased Evasion and Energy Shield$/i,
    /^#% increased Armour, Evasion and Energy Shield$/i,
    /^#% increased Global Defences$/i,
    /^(?:\+#% to|#% increased) Block chance$/i,
    /^\+#% Chance to Block (?:Attack|Spell) Damage$/i,
    /^\+#% to maximum Block chance$/i,
    /^\+#% chance to Suppress Spell Damage$/i,
    /^\+#% to maximum (?:Fire|Cold|Lightning|Chaos|all Elemental) Resistances?$/i,
    /^(?:\+# to|#% increased) Stun Threshold$/i,
    // Offense
    /^#% increased Attack Speed$/i,
    /^#% increased Cast Speed$/i,
    /^#% increased Attack and Cast Speed$/i,
    /^#% increased (?:Global )?Critical (?:Hit|Strike) Chance(?: for (?:Attacks|Spells))?$/i,
    /^(?:#% increased|\+#% to) Critical Damage Bonus(?: for Attack Damage)?$/i,
    /^\+#% to (?:Global )?Critical Strike Multiplier(?: for Spell Damage)?$/i,
    /^\+#% to (?:(?:Fire|Cold|Lightning|Chaos|Physical) )?Damage over Time Multiplier$/i,
    /^#% increased Spell Damage$/i,
    /^#% increased Elemental Damage with Attack Skills$/i,
    /^\+# to Level of all (?:.+ )?(?:Skills|Skill Gems)$/i,
    /^\+# to Level of Socketed (?:.+ )?Gems$/i,
    /^(?:\+# to|#% increased) Accuracy Rating$/i,
    /^Damage Penetrates #% (?:Fire|Cold|Lightning|Elemental) Resistances?$/i,
    /^Gain #% of (?:(?:Physical|Elemental|Non-Chaos) )?Damage as Extra (?:Fire|Cold|Lightning|Chaos) Damage$/i,
    /^#% increased Projectile Speed$/i,
  ];

  const NUMBER_TOKEN_GLOBAL = /[+-]?\d+(?:\.\d+)?/g;
  const RANGE_LINE_REGEX = /^(.*?)([+-]?\d+(?:\.\d+)?)\s+(?:to|[–—-])\s+([+-]?\d+(?:\.\d+)?)(.*)$/i;
  const SINGLE_NUM_REGEX = /^(.*?)([+-]?\d+(?:\.\d+)?)(%)?(.*)$/;
  const LEADING_TOTAL_SUFFIX_REGEX = /^(?:increased|reduced|more|less|faster|slower|chance|additional|life regeneration|mana regeneration|of\b|to\b)/i;

  function isExtendedTemplate(template) {
    for (let i = 0; i < EXTENDED_TEMPLATE_PATTERNS.length; i++) {
      if (EXTENDED_TEMPLATE_PATTERNS[i].test(template)) return true;
    }
    return false;
  }

  function isSuppressedLocalDefenceTemplate(template, item) {
    if (!item || item.isJewellery) return false;
    const ld = item.localDefences;
    if (!ld) return false;
    if (ld.armour && /^#% increased Armour$/i.test(template)) return true;
    if (ld.evasion && /^#% increased Evasion Rating$/i.test(template)) return true;
    if (ld.energyShield && /^#% increased Energy Shield$/i.test(template)) return true;
    if (ld.ward && /^#% increased Ward$/i.test(template)) return true;
    if ((ld.armour || ld.evasion) && /^#% increased Armour and Evasion$/i.test(template)) return true;
    if ((ld.armour || ld.energyShield) && /^#% increased Armour and Energy Shield$/i.test(template)) return true;
    if ((ld.evasion || ld.energyShield) && /^#% increased Evasion and Energy Shield$/i.test(template)) return true;
    if ((ld.armour || ld.evasion || ld.energyShield) && /^#% increased Armour, Evasion and Energy Shield$/i.test(template)) return true;
    return false;
  }

  function formatSingleTemplateLine(entry) {
    const numStr = entry.hasPlus
      ? formatSigned(entry.sum, entry.pct)
      : `${formatNumber(entry.sum)}${entry.pct}`;
    const prefix = entry.prefix;
    const suffix = entry.suffix;

    if (!prefix && suffix) {
      if (LEADING_TOTAL_SUFFIX_REGEX.test(suffix.trimStart()) && !/\btotal\b/i.test(suffix)) {
        return `${numStr} total${suffix}`;
      }
      return `${numStr}${suffix} (total)`;
    }
    return `${prefix}${numStr}${suffix} (total)`;
  }

  function formatRangeTemplateLine(entry) {
    return `${entry.prefix}${formatNumber(entry.minSum)} to ${formatNumber(entry.maxSum)}${entry.suffix} (total)`;
  }

  function parseTemplateLine(text, templateMap) {
    if (!text || text.length > MAX_MOD_LINE_LENGTH) return false;
    // Skip pseudo-style totals (e.g. "+20% total Elemental Resistance", "X (total)")
    // while keeping real mods like "-7 to Total Mana Cost of Skills".
    if (/^\s*[+-]?\d+(?:\.\d+)?%?\s+total\b|\(total\)\s*$/i.test(text)) return false;

    // 1) Range lines: "Adds 12 to 18 Physical Damage", "5 to 12 Lightning Thorns damage", etc.
    const rangeMatch = text.match(RANGE_LINE_REGEX);
    if (rangeMatch) {
      const prefix = rangeMatch[1];
      const minVal = Number(rangeMatch[2]);
      const maxVal = Number(rangeMatch[3]);
      const suffix = rangeMatch[4];
      if (!isValidStatNumber(minVal) || !isValidStatNumber(maxVal)) return false;

      // Guard against non-range "to" phrases (e.g. "2 to 100" when trailing numbers represent thresholds
      // like "per 100" are fine, so we only reject if prefix/suffix contain another stray range).
      const remainingNums = (prefix + ' ' + suffix).match(NUMBER_TOKEN_GLOBAL) || [];
      if (remainingNums.length > 1) return false;

      const template = `${prefix}# to #${suffix}`.replace(/\s+/g, ' ').trim();
      const mapKey = `range:${template.toLowerCase()}`;
      const existing = templateMap.get(mapKey);
      if (existing) {
        const nMin = safeAdd(existing.minSum, minVal);
        const nMax = safeAdd(existing.maxSum, maxVal);
        if (nMin !== null && nMax !== null) {
          existing.minSum = nMin;
          existing.maxSum = nMax;
          existing.count += 1;
        }
      } else {
        templateMap.set(mapKey, {
          kind: 'range',
          key: mapKey,
          template,
          prefix,
          suffix,
          minSum: minVal,
          maxSum: maxVal,
          count: 1,
          isExtended: false,
        });
      }
      return true;
    }

    // 2) Single-number lines (covers ~95% of PoE 2 mods, including Regen/s, % chance, Pen, Extra, etc.)
    const numMatches = text.match(NUMBER_TOKEN_GLOBAL);
    if (!numMatches || numMatches.length !== 1) return false;

    const singleMatch = text.match(SINGLE_NUM_REGEX);
    if (!singleMatch) return false;

    const prefix = singleMatch[1];
    const rawNum = singleMatch[2];
    const val = Number(rawNum);
    const pct = singleMatch[3] || '';
    const suffix = singleMatch[4];
    if (!isValidStatNumber(val)) return false;

    const hasPlus = rawNum.startsWith('+') || prefix.endsWith('+');
    const isNegativeNum = rawNum.startsWith('-');
    const cleanPrefix = prefix.endsWith('+') ? prefix.slice(0, -1) : prefix;
    const displayTemplate = `${cleanPrefix}${hasPlus ? '+' : ''}#${pct}${suffix}`.replace(/\s+/g, ' ').trim();
    // Omit leading "+" from the merge key so "+30%" and "-10%" of the same stat combine properly.
    const mergeTemplate = `${cleanPrefix}#${pct}${suffix}`.replace(/\s+/g, ' ').trim();
    const mapKey = `single:${mergeTemplate.toLowerCase()}`;
    const existing = templateMap.get(mapKey);
    const extendedMatch = isExtendedTemplate(displayTemplate)
      || (isNegativeNum && isExtendedTemplate(`${cleanPrefix}+#${pct}${suffix}`.replace(/\s+/g, ' ').trim()));
    if (existing) {
      const nSum = safeAdd(existing.sum, val);
      if (nSum !== null) {
        existing.sum = nSum;
        existing.count += 1;
        if (hasPlus) existing.hasPlus = true;
        if (extendedMatch) existing.isExtended = true;
      }
    } else {
      templateMap.set(mapKey, {
        kind: 'single',
        key: mapKey,
        template: displayTemplate,
        prefix: cleanPrefix,
        pct,
        suffix,
        hasPlus,
        sum: val,
        count: 1,
        isExtended: extendedMatch,
        isNegativeVerb: /\b(?:reduced|less)\b/i.test(text),
      });
    }
    return true;
  }

  function computeEmptySlots(item, nativeKeys) {
    if (
      item.rarity === 'unique' ||
      item.rarity === 'normal' ||
      item.rarity === 'unknown' ||
      item.unidentified ||
      !item.modLines ||
      item.modLines.length === 0
    ) {
      return null;
    }

    let limits;
    if (item.rarity === 'magic') {
      limits = { total: 2, p: 1, s: 1 };
    } else if (item.isJewel || item.isHeistTrinket) {
      limits = { total: 4, p: 2, s: 2 };
    } else {
      limits = { total: 6, p: 3, s: 3 };
    }

    const affixLines = item.modLines.filter(
      (line) => AFFIX_SLOT_KINDS.has(line.kind) && line.countsSlot !== false
    );
    const totalUsed = affixLines.length;
    const totalOpen = Math.max(0, limits.total - totalUsed);

    let openPrefix = null;
    let openSuffix = null;
    const allTyped = affixLines.every((line) => line.affixType === 'P' || line.affixType === 'S');
    if (allTyped && totalOpen > 0) {
      const usedP = affixLines.filter((line) => line.affixType === 'P').length;
      const usedS = affixLines.filter((line) => line.affixType === 'S').length;
      // Avoid contradictory labels like "1 Empty Modifier (2S)" when split hybrid lines exceed limits.p/s.
      if (usedP <= limits.p && usedS <= limits.s) {
        openPrefix = limits.p - usedP;
        openSuffix = limits.s - usedS;
      }
    }

    const noun = totalOpen === 1 ? 'Empty Modifier' : 'Empty Modifiers';
    let text = `${totalOpen} ${noun}`;
    if (openPrefix !== null && openSuffix !== null) {
      const parts = [];
      if (openPrefix > 0) parts.push(`${openPrefix}P`);
      if (openSuffix > 0) parts.push(`${openSuffix}S`);
      if (parts.length > 0) text += ` (${parts.join(' / ')})`;
    }
    const statusFlags = [];
    if (item.corrupted) statusFlags.push('corrupted');
    if (item.mirrored) statusFlags.push('mirrored');
    if (statusFlags.length > 0) {
      text += ` (${statusFlags.join(', ')})`;
    }

    const hiddenByNative = nativeKeys.has('empty modifier');
    const show = !hiddenByNative && (totalOpen > 0 || statusFlags.length > 0);
    return {
      show,
      total: totalOpen,
      openPrefix,
      openSuffix,
      corrupted: Boolean(item.corrupted),
      mirrored: Boolean(item.mirrored),
      text,
    };
  }

  function checkRequirements(requires, prefs) {
    if (prefs.showReqWarnings === false || !requires) {
      return { exceeded: [], warningText: null };
    }

    const checks = [
      { stat: 'str', label: 'Str', required: requires.str, limit: parseLimit(prefs.maxStr) },
      { stat: 'dex', label: 'Dex', required: requires.dex, limit: parseLimit(prefs.maxDex) },
      { stat: 'int', label: 'Int', required: requires.int, limit: parseLimit(prefs.maxInt) },
    ];

    const exceeded = [];
    for (let i = 0; i < checks.length; i++) {
      const c = checks[i];
      if (c.limit === null || c.required === null || c.required === undefined) continue;
      if (typeof c.required !== 'number' || !Number.isFinite(c.required) || c.required < 0 || c.required > MAX_LIMIT_VALUE) continue;
      if (c.required > c.limit) {
        exceeded.push({
          stat: c.stat,
          label: c.label,
          required: c.required,
          limit: c.limit,
          missing: c.required - c.limit,
        });
      }
    }

    if (exceeded.length === 0) {
      return { exceeded: [], warningText: null };
    }

    const parts = exceeded.map((e) => `${e.missing} ${e.label} (Max: ${e.limit})`);
    return {
      exceeded,
      warningText: `Missing: ${parts.join(' · ')}`,
    };
  }

  function calculateTotals(item, rawPrefs) {
    const safeItem = isPlainObject(item) ? item : {};
    const prefs = sanitizePrefs(rawPrefs);
    const nativeKeys = new Set(
      (Array.isArray(safeItem.nativePseudos) ? safeItem.nativePseudos : [])
        .map((line) => normalizePseudoKey(line))
        .filter(Boolean)
    );

    const acc = {
      fireRes: 0,
      coldRes: 0,
      lightningRes: 0,
      chaosRes: 0,
      str: 0,
      dex: 0,
      int: 0,
      life: 0,
      mana: 0,
      armour: 0,
      evasion: 0,
      energyShield: 0,
      ward: 0,
    };
    const templateMap = new Map();

    const modLines = Array.isArray(safeItem.modLines) ? safeItem.modLines : [];
    for (let i = 0; i < modLines.length && i < 200; i++) {
      const modEntry = modLines[i];
      if (!modEntry) continue;
      const rawText = stripControlChars(modEntry.text)
        .replace(/\s*\((?:implicit|enchant|fractured|crafted|veiled|scourge|crucible|desecrated|augmented)\)\s*$/i, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!rawText || rawText.length > MAX_MOD_LINE_LENGTH) continue;
      if (parseResistanceLine(rawText, acc)) continue;
      if (parseAttributeLine(rawText, acc)) continue;
      if (parseCoreLine(rawText, acc)) continue;
      parseTemplateLine(rawText, templateMap);
    }

    const isPoe1 = safeItem.game === 'poe1';
    const eleRes = acc.fireRes + acc.coldRes + acc.lightningRes;
    const totalAttrs = acc.str + acc.dex + acc.int;
    // PoE 1: +1 Life per 2 Strength, +1 Mana per 2 Intelligence (truncated toward 0).
    // PoE 2: +2 Life per Strength, +2 Mana per Intelligence.
    const lifeFromStr = isPoe1 ? Math.trunc(acc.str / 2) : acc.str * 2;
    const manaFromInt = isPoe1 ? Math.trunc(acc.int / 2) : acc.int * 2;
    const totalLife = acc.life + lifeFromStr;
    const totalMana = acc.mana + manaFromInt;

    const candidates = [];
    const sortValues = Object.create(null);
    const sortLabels = Object.create(null);
    const pseudoKeyMap = Object.create(null);
    const addCoreCandidate = (key, value, text) => {
      if (!isSafeKey(key) || !isValidStatNumber(value)) return;
      sortValues[key] = value;
      sortLabels[key] = shortStatLabel(text);
      const norm = normalizePseudoKey(text);
      if (isSafeKey(norm)) pseudoKeyMap[norm] = key;
      candidates.push({ key, value, text });
    };

    if (acc.fireRes !== 0) addCoreCandidate('fireRes', acc.fireRes, `${formatSigned(acc.fireRes, '%')} total to Fire Resistance`);
    if (acc.coldRes !== 0) addCoreCandidate('coldRes', acc.coldRes, `${formatSigned(acc.coldRes, '%')} total to Cold Resistance`);
    if (acc.lightningRes !== 0) addCoreCandidate('lightningRes', acc.lightningRes, `${formatSigned(acc.lightningRes, '%')} total to Lightning Resistance`);
    if (acc.chaosRes !== 0) addCoreCandidate('chaosRes', acc.chaosRes, `${formatSigned(acc.chaosRes, '%')} total to Chaos Resistance`);
    if (eleRes !== 0) addCoreCandidate('eleRes', eleRes, `${formatSigned(eleRes, '%')} total Elemental Resistance`);
    if (totalLife !== 0) addCoreCandidate('life', totalLife, `${formatSigned(totalLife, '')} total maximum Life`);
    if (totalMana !== 0) addCoreCandidate('mana', totalMana, `${formatSigned(totalMana, '')} total maximum Mana`);
    if (acc.str !== 0) addCoreCandidate('str', acc.str, `${formatSigned(acc.str, '')} total to Strength`);
    if (acc.dex !== 0) addCoreCandidate('dex', acc.dex, `${formatSigned(acc.dex, '')} total to Dexterity`);
    if (acc.int !== 0) addCoreCandidate('int', acc.int, `${formatSigned(acc.int, '')} total to Intelligence`);
    if (totalAttrs !== 0) addCoreCandidate('attrs', totalAttrs, `${formatSigned(totalAttrs, '')} total Attributes`);
    const ld = (!safeItem.isJewellery && safeItem.localDefences) ? safeItem.localDefences : null;
    if (acc.armour !== 0 && !(ld && ld.armour)) addCoreCandidate('armour', acc.armour, `${formatSigned(acc.armour, '')} total to Armour`);
    if (acc.evasion !== 0 && !(ld && ld.evasion)) addCoreCandidate('evasion', acc.evasion, `${formatSigned(acc.evasion, '')} total to Evasion Rating`);
    if (acc.energyShield !== 0 && !(ld && ld.energyShield)) addCoreCandidate('energyShield', acc.energyShield, `${formatSigned(acc.energyShield, '')} total to maximum Energy Shield`);
    if (acc.ward !== 0 && !(ld && ld.ward)) addCoreCandidate('ward', acc.ward, `${formatSigned(acc.ward, '')} total to Ward`);

    const extendedLines = [];
    const groupedLines = [];
    templateMap.forEach((entry) => {
      if (entry.kind === 'range') {
        const rangeKey = `tpl:${entry.key}`;
        if (!isSafeKey(rangeKey)) return;
        const avgVal = (entry.minSum + entry.maxSum) / 2;
        if (!isValidStatNumber(avgVal)) return;
        const rangeText = formatRangeTemplateLine(entry);
        if (entry.minSum !== 0 || entry.maxSum !== 0) {
          sortValues[rangeKey] = avgVal;
          sortLabels[rangeKey] = shortStatLabel(rangeText);
          const norm = normalizePseudoKey(rangeText);
          if (isSafeKey(norm)) pseudoKeyMap[norm] = rangeKey;
        }
        if (prefs.groupAllStats && entry.count >= 2 && (entry.minSum !== 0 || entry.maxSum !== 0)) {
          groupedLines.push({
            key: rangeKey,
            value: avgVal,
            text: rangeText,
          });
        }
        return;
      }

      if (entry.sum === 0 || !isValidStatNumber(entry.sum)) return;
      if (isSuppressedLocalDefenceTemplate(entry.template, safeItem)) return;

      const tplKey = `tpl:${entry.key}`;
      if (!isSafeKey(tplKey)) return;
      const tplText = formatSingleTemplateLine(entry);
      sortValues[tplKey] = entry.sum;
      sortLabels[tplKey] = shortStatLabel(tplText);
      const norm = normalizePseudoKey(tplText);
      if (isSafeKey(norm)) pseudoKeyMap[norm] = tplKey;

      const showAsExtended = Boolean(prefs.showExtendedStats) && entry.isExtended && !entry.isNegativeVerb;
      const showAsGrouped = Boolean(prefs.groupAllStats) && entry.count >= 2;
      if (!showAsExtended && !showAsGrouped) return;

      const itemLine = {
        key: tplKey,
        value: entry.sum,
        text: tplText,
      };
      if (showAsExtended) {
        extendedLines.push(itemLine);
      } else {
        groupedLines.push(itemLine);
      }
    });

    for (let i = 0; i < extendedLines.length; i++) candidates.push(extendedLines[i]);
    for (let i = 0; i < groupedLines.length; i++) candidates.push(groupedLines[i]);

    const hiddenSet = new Set(prefs.hiddenStats);
    const showHiddenPreview = Boolean(prefs.temporarilyShowHidden);

    const totalLines = prefs.showTotals
      ? candidates
        .filter((line) => !nativeKeys.has(normalizePseudoKey(line.text)))
        .filter((line) => showHiddenPreview || !hiddenSet.has(line.key))
        .map((line) => Object.assign({}, line, { isHidden: hiddenSet.has(line.key) }))
      : [];

    const emptySlots = prefs.showTotals ? computeEmptySlots(safeItem, nativeKeys) : null;
    if (emptySlots) {
      sortValues.emptySlots = emptySlots.total;
      sortLabels.emptySlots = 'Empty Modifiers';
      pseudoKeyMap['empty modifier'] = 'emptySlots';
      emptySlots.isHidden = hiddenSet.has('emptySlots');
      if (emptySlots.isHidden && !showHiddenPreview) {
        emptySlots.show = false;
      }
    }

    // Mainstat defences (header / Q20 bottom box, e.g. Armour, Evasion, Energy Shield)
    if (safeItem.mainDefences && !safeItem.isJewellery) {
      if (isValidStatNumber(safeItem.mainDefences.armour)) {
        sortValues.mainArmour = safeItem.mainDefences.armour;
        sortLabels.mainArmour = 'Armour';
      }
      if (isValidStatNumber(safeItem.mainDefences.evasion)) {
        sortValues.mainEvasion = safeItem.mainDefences.evasion;
        sortLabels.mainEvasion = 'Evasion';
      }
      if (isValidStatNumber(safeItem.mainDefences.energyShield)) {
        sortValues.mainEnergyShield = safeItem.mainDefences.energyShield;
        sortLabels.mainEnergyShield = 'Energy Shield';
      }
      if (isValidStatNumber(safeItem.mainDefences.ward)) {
        sortValues.mainWard = safeItem.mainDefences.ward;
        sortLabels.mainWard = 'Ward';
      }
    }

    // Also capture any native pseudo lines not mapped to our core/template keys
    const nativeList = Array.isArray(safeItem.nativePseudos) ? safeItem.nativePseudos : [];
    for (let i = 0; i < nativeList.length && i < 100; i++) {
      const nText = stripControlChars(nativeList[i]).slice(0, MAX_MOD_LINE_LENGTH).trim();
      const nKey = normalizePseudoKey(nText);
      if (!nKey) continue;
      const mappedKey = hasOwn.call(pseudoKeyMap, nKey) ? pseudoKeyMap[nKey] : null;
      const numVal = extractNumericValue(nText);
      if (mappedKey && isSafeKey(mappedKey)) {
        if (!isValidStatNumber(sortValues[mappedKey]) && numVal !== null && isValidStatNumber(numVal)) {
          sortValues[mappedKey] = numVal;
        }
      } else if (numVal !== null && isValidStatNumber(numVal)) {
        const fallbackKey = `native:${nKey}`;
        if (!isSafeKey(fallbackKey)) continue;
        sortValues[fallbackKey] = numVal;
        sortLabels[fallbackKey] = shortStatLabel(nText);
        if (isSafeKey(nKey)) pseudoKeyMap[nKey] = fallbackKey;
      }
    }

    const reqCheck = checkRequirements(safeItem.requires, prefs);

    return { totalLines, emptySlots, reqCheck, sortValues, sortLabels, pseudoKeyMap };
  }

  global.PoE2TTCalc = {
    DEFAULT_PREFS,
    MAX_MOD_LINE_LENGTH,
    MAX_LABEL_LENGTH,
    MAX_KEY_LENGTH,
    MAX_HIDDEN_STATS,
    MAX_LIMIT_VALUE,
    MAX_STAT_ABS,
    isSafeKey,
    stripControlChars,
    truncateText,
    sanitizePrefs,
    normalizePseudoKey,
    extractNumericValue,
    shortStatLabel,
    calculateTotals,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
