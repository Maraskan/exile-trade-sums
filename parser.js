/* DOM and mod-line parser for PoE 1 & PoE 2 Trade (pathofexile.com/trade & /trade2). */
(function initPoE2TTParser(global) {
  'use strict';

  const MOD_SELECTORS = [
    { selector: '.implicitMod, .item-mod--implicit, [data-field^="stat.implicit."]', kind: 'implicit' },
    { selector: '.enchantMod, .item-mod--enchant, [data-field^="stat.enchant."]', kind: 'enchant' },
    { selector: '.runeMod, .item-mod--rune, [data-field^="stat.rune."]', kind: 'rune' },
    { selector: '.scourgeMod, .item-mod--scourge, [data-field^="stat.scourge."]', kind: 'scourge' },
    { selector: '.crucibleMod, .item-mod--crucible, [data-field^="stat.crucible."]', kind: 'crucible' },
    { selector: '.fracturedMod, .item-mod--fractured, [data-field^="stat.fractured."]', kind: 'fractured' },
    { selector: '.desecratedMod, .item-mod--desecrated, [data-field^="stat.desecrated."]', kind: 'desecrated' },
    { selector: '.craftedMod, .item-mod--crafted, [data-field^="stat.crafted."]', kind: 'crafted' },
    { selector: '.veiledMod, .item-mod--veiled, [data-field^="stat.veiled."]', kind: 'veiled' },
    { selector: '.explicitMod, .item-mod--explicit, [data-field^="stat.explicit."]', kind: 'explicit' },
  ];

  const ALL_MOD_QUERY = '.implicitMod, .enchantMod, .runeMod, .scourgeMod, .crucibleMod, .fracturedMod, .desecratedMod, .craftedMod, .veiledMod, .explicitMod, .item-mod--implicit, .item-mod--enchant, .item-mod--rune, .item-mod--scourge, .item-mod--crucible, .item-mod--fractured, .item-mod--desecrated, .item-mod--crafted, .item-mod--veiled, .item-mod--explicit';
  const PSEUDO_QUERY = '.pseudoMod, .item-mod--pseudo';
  const MAX_REQ_VALUE = 999999;
  const MAX_REQ_TEXT_LENGTH = 512;
  const MAX_MOD_TEXT_LENGTH = 240;
  const MAX_LINES_PER_MOD = 20;
  const MAX_MOD_NODES_PER_CARD = 200;
  const MAX_DOM_SCAN_NODES = 600;
  const MAX_DEFENCE_VALUE = 1e9;

  function parseBoundedInt(raw) {
    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0 || num > MAX_REQ_VALUE) return null;
    return Math.floor(num);
  }

  function isInjected(el) {
    if (!el || el.nodeType !== 1) return false;
    return Boolean(el.closest && el.closest('[data-poe2tt], [data-poe2tt-req-warn]'));
  }

  function detectGame(cardEl, itemBoxEl) {
    const popup = cardEl && cardEl.matches && cardEl.matches('.itemPopupContainer, .item-popup')
      ? cardEl
      : (cardEl && cardEl.querySelector && cardEl.querySelector('.item-popup, .itemPopupContainer')) ||
        (itemBoxEl && itemBoxEl.closest && itemBoxEl.closest('.item-popup, .itemPopupContainer'));

    if (popup && popup.classList) {
      if (popup.classList.contains('item-popup--poe1')) return 'poe1';
      if (popup.classList.contains('item-popup--poe2')) return 'poe2';
    }

    const root = itemBoxEl || cardEl;
    if (root && root.querySelector) {
      if (root.querySelector('.runeMod, .item-mod--rune, .desecratedMod, .item-mod--desecrated, .item-mod--forgemarked')) {
        return 'poe2';
      }
      if (root.querySelector('.scourgeMod, .item-mod--scourge, .crucibleMod, .item-mod--crucible, .veiledMod, .item-mod--veiled')) {
        return 'poe1';
      }
    }

    const pathname = (global.location && typeof global.location.pathname === 'string')
      ? global.location.pathname
      : '';
    if (/^\/trade2(?:\/|$)/i.test(pathname)) return 'poe2';
    if (/^\/trade(?:\/|$)/i.test(pathname)) return 'poe1';

    return 'poe2';
  }

  function detectRarity(cardEl, itemBoxEl) {
    const popup = (cardEl.matches && cardEl.matches('.itemPopupContainer, .item-popup'))
      ? cardEl
      : cardEl.querySelector('.item-popup, .itemPopupContainer') ||
        (itemBoxEl.closest && itemBoxEl.closest('.item-popup, .itemPopupContainer'));

    const checkClasses = (el) => {
      if (!el || !el.classList) return null;
      if (el.classList.contains('uniquePopup') || el.classList.contains('foilPopup') || el.classList.contains('unique') || el.classList.contains('item-popup--unique') || el.classList.contains('item-popup--foil') || el.classList.contains('item-popup__header--unique') || el.classList.contains('item-popup__header--foil')) return 'unique';
      if (el.classList.contains('rarePopup') || el.classList.contains('rare') || el.classList.contains('item-popup--rare') || el.classList.contains('item-popup__header--rare')) return 'rare';
      if (el.classList.contains('magicPopup') || el.classList.contains('magic') || el.classList.contains('item-popup--magic') || el.classList.contains('item-popup__header--magic')) return 'magic';
      if (el.classList.contains('normalPopup') || el.classList.contains('normal') || el.classList.contains('item-popup--normal') || el.classList.contains('item-popup__header--normal')) return 'normal';
      return null;
    };

    return (
      checkClasses(popup) ||
      checkClasses(cardEl.querySelector('.item-popup__header, .itemHeader')) ||
      checkClasses(itemBoxEl.querySelector('.itemHeader')) ||
      'unknown'
    );
  }

  function parseRequiresText(text) {
    const result = { level: null, str: null, dex: null, int: null };
    const clean = String(text || '').slice(0, MAX_REQ_TEXT_LENGTH).replace(/\s+/g, ' ').trim();
    if (!clean) return result;

    const lvlMatch = clean.match(/\bLevel:?\s+(\d+)/i);
    if (lvlMatch) result.level = parseBoundedInt(lvlMatch[1]);

    const strMatch = clean.match(/\b(\d+)\s+(?:\((?:augmented|unmet)\)\s+)?(?:Str|Strength)\b/i) || clean.match(/\b(?:Str|Strength)\s*:\s*(\d+)\b/i);
    if (strMatch) result.str = parseBoundedInt(strMatch[1]);

    const dexMatch = clean.match(/\b(\d+)\s+(?:\((?:augmented|unmet)\)\s+)?(?:Dex|Dexterity)\b/i) || clean.match(/\b(?:Dex|Dexterity)\s*:\s*(\d+)\b/i);
    if (dexMatch) result.dex = parseBoundedInt(dexMatch[1]);

    const intMatch = clean.match(/\b(\d+)\s+(?:\((?:augmented|unmet)\)\s+)?(?:Int|Intelligence)\b/i) || clean.match(/\b(?:Int|Intelligence)\s*:\s*(\d+)\b/i);
    if (intMatch) result.int = parseBoundedInt(intMatch[1]);

    return result;
  }

  function extractRequiresText(el) {
    if (!el) return '';
    if (!el.children || el.children.length === 0) return el.textContent || '';
    const parts = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node;
    let count = 0;
    while ((node = walker.nextNode())) {
      count += 1;
      if (count > 100) break;
      if (node.parentElement && node.parentElement.closest && node.parentElement.closest('[data-poe2tt="req-warning"]')) continue;
      const val = (node.nodeValue || '').trim();
      if (val) parts.push(val);
    }
    return parts.join(' ');
  }

  function findRequiresElement(itemBoxEl) {
    const explicit = itemBoxEl.querySelector('.item-popup__property--requirements, .requirements, .item-requirements');
    if (explicit && !isInjected(explicit)) return explicit;

    const candidates = itemBoxEl.querySelectorAll('div, span, p');
    const limit = Math.min(candidates.length, MAX_DOM_SCAN_NODES);
    for (let i = 0; i < limit; i++) {
      const el = candidates[i];
      if (isInjected(el) || el.children.length > 8) continue;
      const text = extractRequiresText(el).trim();
      if (text.length > MAX_REQ_TEXT_LENGTH) continue;
      if (/^Requires:?\s*(?:Level|\d+|Str|Dex|Int)/i.test(text)) {
        return el;
      }
    }
    return null;
  }

  function detectAffixType(marker, tagEl) {
    if (tagEl && tagEl.classList) {
      if (tagEl.classList.contains('pr')) return 'P';
      if (tagEl.classList.contains('su')) return 'S';
    }
    const clean = String(marker || '').trim();
    if (!clean) return null;
    // Combined multi-affix markers like "P5 + S2" span both pools; do not assign only one side.
    const hasP = /\bP(?:\d+)?\b/i.test(clean);
    const hasS = /\bS(?:\d+)?\b/i.test(clean);
    if (hasP && hasS) return null;
    const m = clean.match(/^([PS])(?:\d+)?\b/i);
    return m ? m[1].toUpperCase() : null;
  }

  function nodeTextWithBreaks(el) {
    const clone = el.cloneNode(true);
    const dropNodes = clone.querySelectorAll('.lc.l, .lc.r, [data-poe2tt], [data-poe2tt-req-warn]');
    for (let i = 0; i < dropNodes.length; i++) {
      dropNodes[i].remove();
    }
    const breaks = clone.querySelectorAll('br');
    for (let i = 0; i < breaks.length; i++) {
      breaks[i].replaceWith(document.createTextNode('\n'));
    }
    return clone.textContent || '';
  }

  function extractModLines(modEl, kind) {
    let affixType = null;
    let raw = '';

    const leftTags = modEl.querySelectorAll('.lc.l');
    for (let i = 0; i < leftTags.length; i++) {
      const tag = leftTags[i];
      if (isInjected(tag)) continue;
      const detected = detectAffixType(tag.textContent, tag);
      if (detected) {
        affixType = detected;
        break;
      }
    }

    const statSpans = modEl.querySelectorAll('.lc.s');
    const validSpans = [];
    for (let i = 0; i < statSpans.length; i++) {
      if (!isInjected(statSpans[i])) validSpans.push(statSpans[i]);
    }
    if (validSpans.length > 0) {
      raw = validSpans.map((sp) => nodeTextWithBreaks(sp)).join('\n');
    } else {
      raw = nodeTextWithBreaks(modEl);
    }

    const parts = raw
      .split(/\r?\n/)
      .map((part) => part.replace(/\s+/g, ' ').trim())
      .filter(Boolean);

    const out = [];
    const partLimit = Math.min(parts.length, MAX_LINES_PER_MOD);
    for (let i = 0; i < partLimit; i++) {
      let text = parts[i];
      if (text.length > MAX_MOD_TEXT_LENGTH) continue;
      // Fallback: strip leading "P4 [187–225] " or "S3 " when plain text is used
      const prefixMatch = text.match(/^([PS])(\d+)?\s*(?:\[[^\]]*\])?\s+(.+)$/i);
      if (prefixMatch) {
        if (!affixType) affixType = prefixMatch[1].toUpperCase();
        text = prefixMatch[3].trim();
      } else {
        text = text.replace(/^\[[^\]]*\]\s*/, '').trim();
      }
      if (!text || text.length > MAX_MOD_TEXT_LENGTH) continue;
      let lineAffixType = affixType;
      if (!lineAffixType && kind === 'veiled') {
        if (/^Veiled Prefix$/i.test(text)) lineAffixType = 'P';
        else if (/^Veiled Suffix$/i.test(text)) lineAffixType = 'S';
      }
      if (i === 0) {
        out.push({ text, kind, affixType: lineAffixType });
      } else {
        out.push({ text, kind, affixType: lineAffixType, countsSlot: false });
      }
    }
    return out;
  }

  function hasExactLine(itemBoxEl, pattern) {
    const els = itemBoxEl.querySelectorAll('.unmet, .textCurrency, div, span');
    const limit = Math.min(els.length, MAX_DOM_SCAN_NODES);
    for (let i = 0; i < limit; i++) {
      const el = els[i];
      if (isInjected(el) || el.children.length > 0) continue;
      if (pattern.test((el.textContent || '').trim())) return true;
    }
    return false;
  }

  function detectCorrupted(itemBoxEl) {
    return hasExactLine(itemBoxEl, /^Corrupted$/i);
  }

  function detectMirrored(itemBoxEl) {
    return hasExactLine(itemBoxEl, /^Mirrored$/i);
  }

  function detectUnidentified(itemBoxEl) {
    return hasExactLine(itemBoxEl, /^Unidentified$/i);
  }

  function getBaseTypeTexts(cardEl, itemBoxEl) {
    const searchRoot = (cardEl.matches && cardEl.matches('.item-popup, .itemPopupContainer'))
      ? cardEl
      : cardEl.querySelector('.item-popup, .itemPopupContainer') || itemBoxEl;

    const typeLines = searchRoot.querySelectorAll('.typeLine');
    if (typeLines.length > 0) {
      const out = [];
      for (let i = 0; i < typeLines.length; i++) {
        if (isInjected(typeLines[i])) continue;
        const txt = (typeLines[i].textContent || '').replace(/\s+/g, ' ').trim();
        if (txt) out.push(txt);
      }
      if (out.length > 0) return out;
    }

    const headerLines = searchRoot.querySelectorAll('.item-popup__header-line');
    if (headerLines.length > 0) {
      const lines = [];
      for (let i = 0; i < headerLines.length; i++) {
        if (isInjected(headerLines[i])) continue;
        const txt = (headerLines[i].textContent || '').replace(/\s+/g, ' ').trim();
        if (txt) lines.push(txt);
      }
      if (lines.length > 0) return [lines[lines.length - 1]];
    }

    const headers = searchRoot.querySelectorAll('.item-popup__header, .itemHeader');
    const out = [];
    for (let i = 0; i < headers.length; i++) {
      if (isInjected(headers[i])) continue;
      const txt = (headers[i].textContent || '').replace(/\s+/g, ' ').trim();
      if (txt) out.push(txt);
    }
    return out;
  }

  function detectIsJewel(cardEl, itemBoxEl) {
    const texts = getBaseTypeTexts(cardEl, itemBoxEl);
    for (let i = 0; i < texts.length; i++) {
      if (/\bJewel\b/i.test(texts[i])) return true;
    }
    return false;
  }

  function detectIsHeistTrinket(cardEl, itemBoxEl) {
    const texts = getBaseTypeTexts(cardEl, itemBoxEl);
    for (let i = 0; i < texts.length; i++) {
      if (/\b(?:Thief's Trinket|(?:Foliate|Silver|Golden|Enamel|Copper) Brooch)\b/i.test(texts[i])) return true;
    }
    return false;
  }

  function detectIsJewellery(cardEl, itemBoxEl) {
    const texts = getBaseTypeTexts(cardEl, itemBoxEl);
    for (let i = 0; i < texts.length; i++) {
      const txt = texts[i];
      if (/\bRing\s+Mail\b/i.test(txt)) continue;
      if (/\b(?:Rings?|Amulets?|Belts?|Jewels?|Talismans?|Stygian Vise)\b/i.test(txt)) return true;
    }
    return false;
  }

  function cleanElementTextSkipInjected(el) {
    if (!el) return '';
    let out = '';
    const nodes = el.childNodes;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.nodeType === 1) {
        if (n.hasAttribute && (n.hasAttribute('data-poe2tt') || n.hasAttribute('data-poe2tt-req-warn'))) continue;
        out += cleanElementTextSkipInjected(n);
      } else {
        out += n.textContent || '';
      }
    }
    return out;
  }

  function parseDefenceNumber(rawNum) {
    const s = String(rawNum || '').trim();
    if (!s) return NaN;
    if (/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(s)) {
      return Number(s.replace(/,/g, ''));
    }
    return Number(s.replace(',', '.'));
  }

  function detectMainDefences(cardEl, itemBoxEl) {
    const local = { armour: false, evasion: false, energyShield: false, ward: false };
    const values = { armour: null, evasion: null, energyShield: null, ward: null };
    const elements = [];
    const seenEls = new Set();
    const searchRoot = cardEl || itemBoxEl;

    const recordValue = (stat, num, el) => {
      local[stat] = true;
      if (Number.isFinite(num) && num >= 0 && num <= MAX_DEFENCE_VALUE && (values[stat] === null || num > values[stat])) {
        values[stat] = num;
      }
      if (el && !seenEls.has(el)) {
        seenEls.add(el);
        elements.push({ stat, el });
      }
    };

    const parseStatFromText = (txt) => {
      const raw = String(txt || '');
      if (raw.length > 120) return null;
      const m = raw.replace(/\s+/g, ' ').trim()
        .match(/^(Armour|Evasion(?:\s+Rating)?|Energy\s+Shield|Ward)(?:\s+at\s+max\s+Quality)?:\s*(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:[.,]\d+)?)(?:\s*\(augmented\))?$/i);
      if (!m) return null;
      const label = m[1].toLowerCase();
      const num = parseDefenceNumber(m[2]);
      if (!Number.isFinite(num) || num < 0 || num > MAX_DEFENCE_VALUE) return null;
      if (label.startsWith('armour')) return { stat: 'armour', num };
      if (label.startsWith('evasion')) return { stat: 'evasion', num };
      if (label.startsWith('energy')) return { stat: 'energyShield', num };
      if (label.startsWith('ward')) return { stat: 'ward', num };
      return null;
    };

    const fieldNodes = searchRoot.querySelectorAll(
      '[data-field="armour"], [data-field="ar"], [data-field="evasion"], [data-field="ev"], [data-field="es"], [data-field="ward"]'
    );
    const fieldLimit = Math.min(fieldNodes.length, MAX_DOM_SCAN_NODES);
    for (let i = 0; i < fieldLimit; i++) {
      const el = fieldNodes[i];
      if (isInjected(el) || (el.closest && el.closest(ALL_MOD_QUERY))) continue;
      const field = (el.getAttribute('data-field') || '').toLowerCase();
      const stat = (field === 'armour' || field === 'ar') ? 'armour'
        : (field === 'evasion' || field === 'ev') ? 'evasion'
          : field === 'ward' ? 'ward'
            : 'energyShield';
      const cleaned = cleanElementTextSkipInjected(el).slice(0, 120).replace(/\s+/g, ' ');
      const numMatch = cleaned.match(/(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:[.,]\d+)?)/);
      const num = numMatch ? parseDefenceNumber(numMatch[1]) : NaN;
      recordValue(stat, num, el);
    }

    // Fallback + bottom/corner Q20 preview box (e.g. "Evasion: 1246", "Armour at max Quality: 1267")
    const candidates = searchRoot.querySelectorAll('.item-popup__property, .item-property, .property, div, span');
    const candLimit = Math.min(candidates.length, MAX_DOM_SCAN_NODES);
    for (let i = 0; i < candLimit; i++) {
      const el = candidates[i];
      if (isInjected(el) || seenEls.has(el)) continue;
      if ((el.matches && el.matches(ALL_MOD_QUERY)) || (el.closest && el.closest(ALL_MOD_QUERY))) continue;
      if (el.closest && el.closest(PSEUDO_QUERY)) continue;
      if (el.children.length > 3) continue;
      const parsed = parseStatFromText(cleanElementTextSkipInjected(el));
      if (!parsed) continue;
      // Avoid tagging an outer wrapper when an inner element already matched the exact text
      let hasChildMatch = false;
      for (let c = 0; c < el.children.length; c++) {
        if (isInjected(el.children[c])) continue;
        if (parseStatFromText(cleanElementTextSkipInjected(el.children[c]))) { hasChildMatch = true; break; }
      }
      if (hasChildMatch) continue;
      recordValue(parsed.stat, parsed.num, el);
    }

    return { local, values, elements };
  }

  function findModKind(modEl) {
    for (let i = 0; i < MOD_SELECTORS.length; i++) {
      if (modEl.matches(MOD_SELECTORS[i].selector)) {
        return MOD_SELECTORS[i].kind;
      }
    }
    return 'explicit';
  }

  function parseItemCard(cardEl) {
    if (!cardEl || cardEl.nodeType !== 1 || isInjected(cardEl)) return null;

    const itemBoxEl = cardEl.matches('.item-popup__content, .itemBoxContent')
      ? cardEl
      : cardEl.querySelector('.item-popup__content, .itemBoxContent') || cardEl;

    const modNodes = itemBoxEl.querySelectorAll(ALL_MOD_QUERY);
    const pseudoNodes = itemBoxEl.querySelectorAll(PSEUDO_QUERY);
    const requiresEl = findRequiresElement(itemBoxEl);

    if (modNodes.length === 0 && pseudoNodes.length === 0 && !requiresEl) {
      return null;
    }

    const modLines = [];
    const modLimit = Math.min(modNodes.length, MAX_MOD_NODES_PER_CARD);
    for (let i = 0; i < modLimit; i++) {
      const node = modNodes[i];
      if (isInjected(node)) continue;
      const lines = extractModLines(node, findModKind(node));
      for (let j = 0; j < lines.length; j++) modLines.push(lines[j]);
    }

    const nativePseudos = [];
    const pseudoLimit = Math.min(pseudoNodes.length, 100);
    for (let i = 0; i < pseudoLimit; i++) {
      const node = pseudoNodes[i];
      if (isInjected(node)) continue;
      const statSpan = node.querySelector('.lc.s');
      const raw = (statSpan ? statSpan.textContent : node.textContent) || '';
      const clean = raw.slice(0, MAX_MOD_TEXT_LENGTH).replace(/\s+/g, ' ').trim();
      if (clean) nativePseudos.push(clean);
    }

    const requires = requiresEl ? parseRequiresText(extractRequiresText(requiresEl)) : {
      level: null,
      str: null,
      dex: null,
      int: null,
    };

    let statsInsertTarget = null;
    for (let i = pseudoNodes.length - 1; i >= 0; i--) {
      if (!isInjected(pseudoNodes[i])) {
        statsInsertTarget = pseudoNodes[i];
        break;
      }
    }
    if (!statsInsertTarget) {
      for (let i = modNodes.length - 1; i >= 0; i--) {
        if (!isInjected(modNodes[i])) {
          statsInsertTarget = modNodes[i];
          break;
        }
      }
    }

    const mainDef = detectMainDefences(cardEl, itemBoxEl);
    const isBemPopup = Boolean(
      (cardEl.matches && cardEl.matches('.item-popup')) ||
      (cardEl.querySelector && cardEl.querySelector('.item-popup'))
    );

    return {
      item: {
        game: detectGame(cardEl, itemBoxEl),
        rarity: detectRarity(cardEl, itemBoxEl),
        corrupted: detectCorrupted(itemBoxEl),
        mirrored: detectMirrored(itemBoxEl),
        unidentified: detectUnidentified(itemBoxEl),
        isJewel: detectIsJewel(cardEl, itemBoxEl),
        isHeistTrinket: detectIsHeistTrinket(cardEl, itemBoxEl),
        isJewellery: detectIsJewellery(cardEl, itemBoxEl),
        localDefences: mainDef.local,
        mainDefences: mainDef.values,
        requires,
        modLines,
        nativePseudos,
      },
      contentEl: cardEl,
      itemBoxEl,
      requiresEl,
      statsInsertTarget,
      hasNativePseudos: nativePseudos.length > 0,
      isBemPopup,
      mainDefenceElements: mainDef.elements,
    };
  }

  global.PoE2TTParser = {
    detectGame,
    parseRequiresText,
    parseItemCard,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
