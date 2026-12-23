/* Content script: incremental addedNodes observer, chunked queue & idempotent renderer. */
(function initPoE2TTContent(global) {
  'use strict';

  const STORAGE_KEY = 'poe2tt_prefs';
  const DEFAULT_CHUNK_SIZE = 12;

  const pendingQueue = [];
  const pendingSet = new Set();
  const pendingPrefs = new WeakMap();
  let drainScheduled = false;
  let dirtySortRefresh = false;
  let drainResolvers = [];
  let currentPrefs = null;
  let activeObserver = null;
  let layoutClickBound = false;

  function getSortRow(el) {
    if (!el || !el.closest) return null;
    return el.closest('.resultset .row:not(.controls)') || el.closest('.row:not(.controls)');
  }

  function isSafeKey(key) {
    return global.PoE2TTCalc && typeof global.PoE2TTCalc.isSafeKey === 'function'
      ? global.PoE2TTCalc.isSafeKey(key)
      : (typeof key === 'string' && key.length > 0 && key.length <= 160);
  }

  function safeLabel(text, fallback) {
    if (global.PoE2TTCalc && typeof global.PoE2TTCalc.truncateText === 'function') {
      const cleaned = global.PoE2TTCalc.truncateText(text, global.PoE2TTCalc.MAX_LABEL_LENGTH || 80);
      if (cleaned) return cleaned;
    }
    return String(fallback || '').slice(0, 80);
  }

  function safeStorageSet(obj) {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set(obj, () => {
          void (chrome.runtime && chrome.runtime.lastError);
        });
      }
    } catch (_err) {
      // Ignore invalidated extension context after reload/update.
    }
  }

  function getPrefs(override) {
    const raw = (override !== undefined && override !== null) ? override : currentPrefs;
    return global.PoE2TTCalc.sanitizePrefs(raw);
  }

  function persistPrefs(nextPrefs, options) {
    currentPrefs = getPrefs(nextPrefs);
    safeStorageSet({ [STORAGE_KEY]: currentPrefs });
    const skipRerender = Boolean(options && options.rerender === false);
    if (!skipRerender) {
      enqueueCards(collectCandidateCards(document), { chunkSize: DEFAULT_CHUNK_SIZE });
    }
    return currentPrefs;
  }

  function hideStat(key, label, options) {
    if (!isSafeKey(key)) return false;
    const prefs = getPrefs();
    const maxHidden = (global.PoE2TTCalc && global.PoE2TTCalc.MAX_HIDDEN_STATS) || 200;
    if (prefs.hiddenStats.indexOf(key) === -1) {
      if (prefs.hiddenStats.length >= maxHidden) return false;
      prefs.hiddenStats.push(key);
    }
    if (typeof label === 'string' && label.trim()) {
      prefs.hiddenStatLabels[key] = safeLabel(label, key);
    } else if (!prefs.hiddenStatLabels[key]) {
      prefs.hiddenStatLabels[key] = safeLabel(key, key);
    }
    persistPrefs(prefs, options);
    return true;
  }

  function unhideStat(key, options) {
    if (!isSafeKey(key)) return false;
    const prefs = getPrefs();
    const idx = prefs.hiddenStats.indexOf(key);
    if (idx === -1) return false;
    prefs.hiddenStats.splice(idx, 1);
    delete prefs.hiddenStatLabels[key];
    if (prefs.hiddenStats.length === 0) {
      prefs.temporarilyShowHidden = false;
    }
    persistPrefs(prefs, options);
    return true;
  }

  function createHideButton(key, label, isHidden) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = isHidden ? 'poe2tt-hide-btn poe2tt-hide-btn--restore' : 'poe2tt-hide-btn';
    btn.setAttribute('data-poe2tt', 'hide-stat');
    btn.setAttribute('data-poe2tt-hide-key', key);
    btn.setAttribute('data-poe2tt-hide-label', label || key);
    btn.setAttribute('data-poe2tt-hide-action', isHidden ? 'unhide' : 'hide');
    btn.setAttribute('aria-label', isHidden ? `Restore ${label}` : `Hide ${label}`);
    btn.title = isHidden
      ? 'Restore stat permanently'
      : 'Hide stat (restore in popup)';
    btn.textContent = isHidden ? '\u21BA' : '\u00D7';
    btn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
      if (isHidden) {
        unhideStat(key);
      } else {
        hideStat(key, label);
      }
    });
    return btn;
  }

  function isInjectedNode(node) {
    if (!node) return false;
    const el = node.nodeType === 1 ? node : node.parentElement;
    return Boolean(el && el.closest && el.closest('[data-poe2tt], [data-poe2tt-req-warn]'));
  }

  function unwrapRequirementHighlights(requiresEl) {
    if (!requiresEl) return;
    const spans = requiresEl.querySelectorAll('span[data-poe2tt-req-warn]');
    for (let i = 0; i < spans.length; i++) {
      const span = spans[i];
      while (span.firstChild) {
        span.parentNode.insertBefore(span.firstChild, span);
      }
      span.remove();
    }
    requiresEl.normalize();
  }

  function buildTextSegments(rootEl) {
    const segments = [];
    let fullText = '';
    let nodeCount = 0;
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      nodeCount += 1;
      if (nodeCount > 200 || fullText.length > 2048) break;
      if (node.parentElement && node.parentElement.closest && node.parentElement.closest('[data-poe2tt-req-warn]')) continue;
      const val = node.nodeValue || '';
      segments.push({ node, start: fullText.length, end: fullText.length + val.length });
      fullText += val;
    }
    return { segments, fullText };
  }

  function locateBoundary(segments, offset) {
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (offset >= seg.start && offset <= seg.end) {
        return { node: seg.node, offset: offset - seg.start };
      }
    }
    return null;
  }

  function highlightRequirementTokens(requiresEl, exceeded) {
    if (!requiresEl || !exceeded || exceeded.length === 0) return;

    const patterns = [];
    for (let i = 0; i < exceeded.length; i++) {
      const item = exceeded[i];
      if (!Number.isInteger(item.required) || item.required < 0 || item.required > 999999) continue;
      const alt = item.stat === 'str' ? 'Str|Strength'
        : item.stat === 'dex' ? 'Dex|Dexterity'
          : 'Int|Intelligence';
      patterns.push({
        regex: new RegExp(`\\b(${item.required}\\s+(?:${alt})|(?:${alt})\\s*:\\s*${item.required})\\b`, 'i'),
        title: `Missing: ${item.missing} ${item.label} (Max: ${item.limit})`,
      });
    }

    for (let p = 0; p < patterns.length; p++) {
      const { regex, title } = patterns[p];
      const { segments, fullText } = buildTextSegments(requiresEl);
      const match = fullText.match(regex);
      if (!match || match.index === undefined) continue;

      const startPos = locateBoundary(segments, match.index);
      const endPos = locateBoundary(segments, match.index + match[1].length);
      if (!startPos || !endPos) continue;

      const range = document.createRange();
      range.setStart(startPos.node, startPos.offset);
      range.setEnd(endPos.node, endPos.offset);

      const highlight = document.createElement('span');
      highlight.setAttribute('data-poe2tt', 'req-warn-token');
      highlight.setAttribute('data-poe2tt-req-warn', 'true');
      highlight.className = 'poe2tt-req-exceeded';
      highlight.title = title;

      const extracted = range.extractContents();
      highlight.appendChild(extracted);
      range.insertNode(highlight);
      range.detach();
    }
  }

  function removeInjectedBlocks(container) {
    const existingTotals = container.querySelectorAll('[data-poe2tt="totals"]');
    for (let i = 0; i < existingTotals.length; i++) existingTotals[i].remove();

    const existingWarns = container.querySelectorAll('[data-poe2tt="req-warning"]');
    for (let i = 0; i < existingWarns.length; i++) existingWarns[i].remove();
  }

  function isCompactAligned(targetEl) {
    if (!targetEl || targetEl.nodeType !== 1 || typeof global.getComputedStyle !== 'function') return false;
    try {
      const align = (global.getComputedStyle(targetEl).textAlign || '').toLowerCase();
      return align === 'left' || align === 'start';
    } catch (_err) {
      return false;
    }
  }

  function processCard(cardEl, prefsOverride, options) {
    if (!cardEl || cardEl.nodeType !== 1 || isInjectedNode(cardEl)) return false;

    const parsed = global.PoE2TTParser.parseItemCard(cardEl);
    if (!parsed) return false;

    const deferSortRefresh = Boolean(options && options.deferSortRefresh);
    const alignCache = options && options.alignCache ? options.alignCache : null;
    const prefs = getPrefs(prefsOverride);
    const result = global.PoE2TTCalc.calculateTotals(parsed.item, prefs);
    const itemBoxEl = parsed.itemBoxEl;
    const sortRow = getSortRow(cardEl) || cardEl;
    const alignContainer = (cardEl.closest && cardEl.closest('.resultset')) || null;
    let alignLeft = false;
    if (alignCache && alignContainer && alignCache.has(alignContainer)) {
      alignLeft = alignCache.get(alignContainer);
    } else {
      alignLeft = isCompactAligned(parsed.statsInsertTarget);
      if (alignCache && alignContainer) alignCache.set(alignContainer, alignLeft);
    }
    if (global.PoE2TTSorter) {
      global.PoE2TTSorter.registerRowData(sortRow, result);
    }

    // Tag header & bottom Q20 mainstat defence elements (Armour / Evasion / Energy Shield / Ward)
    // as selectable for Multi-Sort (normal click remains native to Trade).
    if (!parsed.item.isJewellery && parsed.mainDefenceElements) {
      const MAIN_KEY_MAP = {
        armour: 'mainArmour',
        evasion: 'mainEvasion',
        energyShield: 'mainEnergyShield',
        ward: 'mainWard',
      };
      for (let i = 0; i < parsed.mainDefenceElements.length; i++) {
        const entry = parsed.mainDefenceElements[i];
        const key = MAIN_KEY_MAP[entry.stat];
        const val = parsed.item.mainDefences && parsed.item.mainDefences[entry.stat];
        if (!key || !entry.el || typeof val !== 'number' || !Number.isFinite(val)) continue;
        entry.el.setAttribute('data-poe2tt-mainstat-key', key);
        entry.el.setAttribute('data-poe2tt-mainstat-value', String(val));
        entry.el.classList.add('poe2tt-mainstat');
        if (!entry.el.hasAttribute('data-poe2tt-orig-title')) {
          entry.el.setAttribute('data-poe2tt-orig-title', entry.el.title || '');
        }
        const origTitle = entry.el.getAttribute('data-poe2tt-orig-title');
        const hint = 'Ctrl/Shift+Click: add/weight · Ctrl/Shift+Right-Click: remove';
        entry.el.title = origTitle ? `${origTitle} — ${hint}` : hint;
      }
    }

    // Reset previous highlights and injected nodes idempotently.
    try {
      removeInjectedBlocks(itemBoxEl);
      unwrapRequirementHighlights(parsed.requiresEl);

      if (result.reqCheck.exceeded.length > 0 && parsed.requiresEl) {
        highlightRequirementTokens(parsed.requiresEl, result.reqCheck.exceeded);

        const badge = document.createElement('div');
        badge.setAttribute('data-poe2tt', 'req-warning');
        badge.className = 'poe2tt-req-warning';
        badge.textContent = `\u26A0 ${result.reqCheck.warningText}`;
        parsed.requiresEl.insertAdjacentElement('afterend', badge);
      }

      const hasTotals = result.totalLines.length > 0;
      const hasEmpty = Boolean(result.emptySlots && result.emptySlots.show);
      if (hasTotals || hasEmpty) {
        const block = document.createElement('div');
        block.setAttribute('data-poe2tt', 'totals');
        const classes = ['poe2tt-totals'];
        if (!parsed.hasNativePseudos) classes.push('poe2tt-totals--separated');
        if (alignLeft) classes.push('poe2tt-totals--left');
        block.className = classes.join(' ');

        const pseudoLineBase = parsed.isBemPopup
          ? 'item-mod item-mod--pseudo'
          : 'pseudoMod item-mod item-mod--pseudo';
        for (let i = 0; i < result.totalLines.length; i++) {
          const lineData = result.totalLines[i];
          const lineEl = document.createElement('div');
          lineEl.className = lineData.isHidden
            ? `${pseudoLineBase} poe2tt-line poe2tt-sortable poe2tt-line--hidden-preview`
            : `${pseudoLineBase} poe2tt-line poe2tt-sortable`;
          lineEl.setAttribute('data-poe2tt-sort-key', lineData.key);
          if (typeof lineData.value === 'number' && Number.isFinite(lineData.value)) {
            lineEl.setAttribute('data-poe2tt-sort-value', String(lineData.value));
          }
          lineEl.title = 'Click: sort (▼/▲/Reset) · Ctrl/Shift+Click: Multi-Sort (+weight) · Ctrl/Shift+Right-Click: remove';
          const lcSpan = document.createElement('span');
          lcSpan.className = 's lc';
          const textSpan = document.createElement('span');
          textSpan.textContent = lineData.text;
          lcSpan.appendChild(textSpan);
          lineEl.appendChild(lcSpan);
          const hideLabel = (result.sortLabels && result.sortLabels[lineData.key]) || lineData.key;
          lineEl.appendChild(createHideButton(lineData.key, hideLabel, Boolean(lineData.isHidden)));
          block.appendChild(lineEl);
        }

        if (hasEmpty) {
          const emptyEl = document.createElement('div');
          const emptyClasses = parsed.isBemPopup
            ? ['item-mod', 'item-mod--pseudo', 'poe2tt-empty', 'poe2tt-sortable']
            : ['pseudoMod', 'item-mod', 'item-mod--pseudo', 'poe2tt-empty', 'poe2tt-sortable'];
          if (result.emptySlots.corrupted) emptyClasses.push('poe2tt-corrupted');
          else if (result.emptySlots.mirrored) emptyClasses.push('poe2tt-mirrored');
          if (result.emptySlots.isHidden) emptyClasses.push('poe2tt-line--hidden-preview');
          emptyEl.className = emptyClasses.join(' ');
          emptyEl.setAttribute('data-poe2tt-sort-key', 'emptySlots');
          emptyEl.setAttribute('data-poe2tt-sort-value', String(result.emptySlots.total));
          emptyEl.title = 'Click: sort by open slots · Ctrl/Shift+Click: Multi-Sort (+weight) · Ctrl/Shift+Right-Click: remove';
          const lcSpan = document.createElement('span');
          lcSpan.className = 's lc';
          const textSpan = document.createElement('span');
          textSpan.textContent = result.emptySlots.text;
          lcSpan.appendChild(textSpan);
          emptyEl.appendChild(lcSpan);
          emptyEl.appendChild(createHideButton('emptySlots', 'Empty Modifiers', Boolean(result.emptySlots.isHidden)));
          block.appendChild(emptyEl);
        }

        if (parsed.statsInsertTarget && parsed.statsInsertTarget.parentNode) {
          parsed.statsInsertTarget.insertAdjacentElement('afterend', block);
        } else {
          itemBoxEl.appendChild(block);
        }

        if (!deferSortRefresh && global.PoE2TTSorter) {
          global.PoE2TTSorter.refreshActiveIndicators(block);
        }
      } else if (!deferSortRefresh && global.PoE2TTSorter) {
        global.PoE2TTSorter.refreshActiveIndicators(itemBoxEl);
      }
    } finally {
      if (activeObserver && typeof activeObserver.takeRecords === 'function') {
        activeObserver.takeRecords();
      }
      if (global.PoE2TTSorter && typeof global.PoE2TTSorter.takeObserverRecords === 'function') {
        global.PoE2TTSorter.takeObserverRecords();
      }
    }

    return true;
  }

  function collectCandidateCards(root) {
    if (!root || !root.querySelectorAll) return [];
    const rows = root.querySelectorAll('.resultset .row:not(.controls)');
    if (rows.length > 0) return Array.from(rows);
    return Array.from(root.querySelectorAll('.item-popup__content, .itemBoxContent'));
  }

  function collectCardsFromNodes(nodes) {
    const out = [];
    const seen = new Set();
    const add = (el) => {
      if (!el || el.nodeType !== 1 || isInjectedNode(el) || seen.has(el)) return;
      if (el.matches && el.matches('.row.controls')) return;
      seen.add(el);
      out.push(el);
    };

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (!node || node.nodeType !== 1 || isInjectedNode(node)) continue;

      if (node.matches && (node.matches('.row:not(.controls)') || node.matches('.item-popup__content, .itemBoxContent'))) {
        add(node);
        continue;
      }

      const nested = node.querySelectorAll
        ? node.querySelectorAll('.resultset .row:not(.controls), .row:not(.controls), .item-popup__content, .itemBoxContent')
        : [];
      let foundNested = false;
      for (let j = 0; j < nested.length; j++) {
        const cand = nested[j];
        if (isInjectedNode(cand)) continue;
        // Prefer .row over inner content container when both exist
        if (cand.matches('.item-popup__content, .itemBoxContent') && cand.closest('.row:not(.controls)')) continue;
        add(cand);
        foundNested = true;
      }

      if (!foundNested && node.closest) {
        const ancestor = node.closest('.row:not(.controls)') || node.closest('.item-popup__content, .itemBoxContent');
        if (ancestor && !isInjectedNode(ancestor)) add(ancestor);
      }
    }

    return out;
  }

  function scheduleChunk(callback) {
    if (typeof global.requestIdleCallback === 'function') {
      global.requestIdleCallback(callback, { timeout: 100 });
    } else {
      global.setTimeout(callback, 0);
    }
  }

  function enqueueCards(cards, options) {
    const opts = options || {};
    const chunkSize = Number.isInteger(opts.chunkSize) && opts.chunkSize > 0
      ? opts.chunkSize
      : DEFAULT_CHUNK_SIZE;
    const hasOverride = opts.prefs !== undefined && opts.prefs !== null;
    const onChunk = typeof opts.onChunk === 'function' ? opts.onChunk : null;

    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      if (!card || card.nodeType !== 1 || isInjectedNode(card)) continue;
      if (hasOverride) {
        pendingPrefs.set(card, opts.prefs);
      } else {
        pendingPrefs.delete(card);
      }
      if (pendingSet.has(card)) continue;
      pendingSet.add(card);
      pendingQueue.push(card);
    }

    return new Promise((resolve) => {
      drainResolvers.push(resolve);
      if (drainScheduled) return;
      drainScheduled = true;

      const drain = () => {
        if (pendingQueue.length === 0) {
          const shouldRefresh = dirtySortRefresh;
          dirtySortRefresh = false;
          drainScheduled = false;
          if (shouldRefresh && global.PoE2TTSorter) {
            if (typeof global.PoE2TTSorter.onCardsUpdated === 'function') {
              global.PoE2TTSorter.onCardsUpdated(null);
            } else {
              global.PoE2TTSorter.refreshActiveIndicators(null);
            }
          }
          const resolvers = drainResolvers.splice(0, drainResolvers.length);
          for (let i = 0; i < resolvers.length; i++) resolvers[i]();
          return;
        }

        const batch = pendingQueue.splice(0, chunkSize);
        const alignCache = new WeakMap();
        let processed = 0;
        for (let i = 0; i < batch.length; i++) {
          const card = batch[i];
          pendingSet.delete(card);
          const cardPrefs = pendingPrefs.has(card) ? pendingPrefs.get(card) : undefined;
          pendingPrefs.delete(card);
          try {
            if (processCard(card, cardPrefs, { deferSortRefresh: true, alignCache })) {
              dirtySortRefresh = true;
            }
          } catch (_err) {
            // Isolate card errors so the remaining queue keeps draining.
          }
          processed += 1;
        }
        if (onChunk && processed > 0) onChunk(processed);

        if (pendingQueue.length > 0) {
          scheduleChunk(drain);
        } else {
          const shouldRefresh = dirtySortRefresh;
          dirtySortRefresh = false;
          drainScheduled = false;
          if (shouldRefresh && global.PoE2TTSorter) {
            if (typeof global.PoE2TTSorter.onCardsUpdated === 'function') {
              global.PoE2TTSorter.onCardsUpdated(null);
            } else {
              global.PoE2TTSorter.refreshActiveIndicators(null);
            }
          }
          const resolvers = drainResolvers.splice(0, drainResolvers.length);
          for (let i = 0; i < resolvers.length; i++) resolvers[i]();
        }
      };

      scheduleChunk(drain);
    });
  }

  function processAll(root, prefsOverride) {
    const cards = collectCandidateCards(root || document);
    const alignCache = new WeakMap();
    let touched = false;
    for (let i = 0; i < cards.length; i++) {
      if (processCard(cards[i], prefsOverride, { deferSortRefresh: true, alignCache })) {
        touched = true;
      }
    }
    if (touched && global.PoE2TTSorter) {
      global.PoE2TTSorter.refreshActiveIndicators(null);
    }
    return cards.length;
  }

  function loadPrefs() {
    return new Promise((resolve) => {
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          chrome.storage.local.get([STORAGE_KEY], (data) => {
            if (chrome.runtime && chrome.runtime.lastError) {
              currentPrefs = global.PoE2TTCalc.sanitizePrefs(null);
            } else {
              currentPrefs = global.PoE2TTCalc.sanitizePrefs(data && data[STORAGE_KEY]);
            }
            resolve(currentPrefs);
          });
          return;
        }
      } catch (_err) {
        // Ignore invalidated extension context.
      }
      currentPrefs = global.PoE2TTCalc.sanitizePrefs(null);
      resolve(currentPrefs);
    });
  }

  function startObserver() {
    if (activeObserver || typeof MutationObserver === 'undefined' || !document.body) return;
    activeObserver = new MutationObserver((mutations) => {
      if (global.PoE2TTSorter && global.PoE2TTSorter.isInReorder()) return;
      const added = [];
      for (let i = 0; i < mutations.length; i++) {
        const rec = mutations[i];
        if (!rec.addedNodes || rec.addedNodes.length === 0) continue;
        for (let j = 0; j < rec.addedNodes.length; j++) {
          const n = rec.addedNodes[j];
          if (n.nodeType === 1 && !isInjectedNode(n)) added.push(n);
        }
      }
      if (added.length === 0) return;
      const cards = collectCardsFromNodes(added);
      if (cards.length > 0) {
        enqueueCards(cards, { chunkSize: DEFAULT_CHUNK_SIZE });
      }
    });
    activeObserver.observe(document.body, { childList: true, subtree: true });
    if (global.PoE2TTSorter) {
      global.PoE2TTSorter.setObserver(activeObserver);
    }
  }

  function bootstrap() {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
      return;
    }
    loadPrefs().then(() => {
      enqueueCards(collectCandidateCards(document), { chunkSize: DEFAULT_CHUNK_SIZE });
      startObserver();
    });

    if (global.PoE2TTSorter) {
      global.PoE2TTSorter.bindGlobalClick();
    }

    if (chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local' || !changes[STORAGE_KEY]) return;
        const nextPrefs = global.PoE2TTCalc.sanitizePrefs(changes[STORAGE_KEY].newValue);
        if (currentPrefs !== null && JSON.stringify(nextPrefs) === JSON.stringify(currentPrefs)) {
          return;
        }
        currentPrefs = nextPrefs;
        enqueueCards(collectCandidateCards(document), { chunkSize: DEFAULT_CHUNK_SIZE });
      });
    }

    if (!layoutClickBound && typeof document !== 'undefined') {
      document.addEventListener('click', (ev) => {
        const target = ev && ev.target;
        if (!target || !target.closest || !target.closest('.layout-btn')) return;
        global.setTimeout(() => {
          enqueueCards(collectCandidateCards(document), { chunkSize: DEFAULT_CHUNK_SIZE });
        }, 80);
      });
      layoutClickBound = true;
    }
  }

  global.PoE2TTContent = {
    DEFAULT_CHUNK_SIZE,
    processCard,
    processAll,
    collectCandidateCards,
    collectCardsFromNodes,
    enqueueCards,
    loadPrefs: loadPrefs,
    getPrefs: getPrefs,
    hideStat,
    unhideStat,
    sortRowsByKey: (c, k) => (global.PoE2TTSorter ? global.PoE2TTSorter.sortRowsByKey(c, k) : false),
    handleSortClick: (e) => (global.PoE2TTSorter ? global.PoE2TTSorter.handleSortClick(e) : false),
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
    } else {
      bootstrap();
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
