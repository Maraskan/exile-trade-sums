/* Single-stat & multi-stat client-side sorter for PoE 1 & PoE 2 Trade (100% passive DOM). */
(function initPoE2TTSorter(global) {
  'use strict';

  const MAX_MULTI_WEIGHT = 99;
  const MAX_MULTI_KEYS = 20;
  const MAX_LABEL_REGISTRY = 500;
  const hasOwn = Object.prototype.hasOwnProperty;
  const FALLBACK_UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'hasOwnProperty']);

  const rowSortValuesMap = new WeakMap();
  const rowPseudoKeyMap = new WeakMap();
  const labelRegistry = new Map();
  let nextOrigIdx = 0;
  let isReordering = false;
  let activeObserver = null;
  let clickBound = false;

  const state = {
    mode: null,          // null | 'single' | 'multi'
    singleKey: null,
    singleDir: null,     // 'desc' | 'asc' | null
    multiKeys: [],       // ordered list of selected stat keys
    multiWeights: Object.create(null), // key -> positive integer weight (1..MAX_MULTI_WEIGHT)
    pendingReorder: false,
    container: null,
    containerWasConnected: false,
    lastSortedRows: null,
  };

  function isSafeKey(key) {
    if (global.PoE2TTCalc && typeof global.PoE2TTCalc.isSafeKey === 'function') {
      return global.PoE2TTCalc.isSafeKey(key);
    }
    return typeof key === 'string' && key.trim().length > 0 && key.length <= 160 && !FALLBACK_UNSAFE_KEYS.has(key.trim());
  }

  function safeLabelText(label) {
    if (global.PoE2TTCalc && typeof global.PoE2TTCalc.truncateText === 'function') {
      return global.PoE2TTCalc.truncateText(label, global.PoE2TTCalc.MAX_LABEL_LENGTH || 80);
    }
    return String(label || '').slice(0, 80).trim();
  }

  function setRegistryLabel(key, label) {
    if (!isSafeKey(key) || typeof label !== 'string') return;
    const clean = safeLabelText(label);
    if (!clean) return;
    if (labelRegistry.has(key)) {
      labelRegistry.delete(key);
    } else if (labelRegistry.size >= MAX_LABEL_REGISTRY) {
      const oldestKey = labelRegistry.keys().next().value;
      labelRegistry.delete(oldestKey);
    }
    labelRegistry.set(key, clean);
  }

  function getWeight(key) {
    if (!isSafeKey(key) || !hasOwn.call(state.multiWeights, key)) return 1;
    const w = state.multiWeights[key];
    if (typeof w !== 'number' || !Number.isFinite(w) || w < 1) return 1;
    return Math.min(MAX_MULTI_WEIGHT, Math.floor(w));
  }

  function isInReorder() {
    return isReordering;
  }

  function setObserver(observer) {
    activeObserver = observer || null;
  }

  function getSortRow(el) {
    if (!el || !el.closest) return null;
    return el.closest('.resultset .row:not(.controls)') || el.closest('.row:not(.controls)');
  }

  function stampOriginalIndex(row) {
    if (!row || row.hasAttribute('data-poe2tt-orig-idx')) return;
    row.setAttribute('data-poe2tt-orig-idx', String(nextOrigIdx++));
  }

  function getOriginalIndex(row) {
    const raw = row.getAttribute('data-poe2tt-orig-idx');
    const num = Number(raw);
    return Number.isFinite(num) ? num : Number.MAX_SAFE_INTEGER;
  }

  function isMainStatKey(key) {
    return key === 'mainArmour' || key === 'mainEvasion' || key === 'mainEnergyShield' || key === 'mainWard';
  }

  function getStatLabel(key) {
    if (!isSafeKey(key)) return '';
    if (key === 'emptySlots') return 'Empty Modifiers';
    if (key === 'mainArmour') return 'Armour';
    if (key === 'mainEvasion') return 'Evasion';
    if (key === 'mainEnergyShield') return 'Energy Shield';
    if (key === 'mainWard') return 'Ward';
    if (labelRegistry.has(key)) return labelRegistry.get(key);
    return safeLabelText(key.replace(/^(?:tpl|native):/, ''));
  }

  function registerRowData(row, result) {
    if (!row) return;
    stampOriginalIndex(row);
    const sortValues = Object.create(null);
    const rawValues = (result && result.sortValues && typeof result.sortValues === 'object') ? result.sortValues : {};
    Object.keys(rawValues).forEach((k) => {
      if (isSafeKey(k) && typeof rawValues[k] === 'number' && Number.isFinite(rawValues[k])) {
        sortValues[k] = rawValues[k];
      }
    });

    const rawLabels = (result && result.sortLabels && typeof result.sortLabels === 'object') ? result.sortLabels : {};
    Object.keys(rawLabels).forEach((k) => {
      if (rawLabels[k]) setRegistryLabel(k, rawLabels[k]);
    });

    const pseudoMap = Object.create(null);
    const rawPseudo = (result && result.pseudoKeyMap && typeof result.pseudoKeyMap === 'object') ? result.pseudoKeyMap : {};
    Object.keys(rawPseudo).forEach((k) => {
      const target = rawPseudo[k];
      if (isSafeKey(k) && isSafeKey(target)) pseudoMap[k] = target;
    });

    rowSortValuesMap.set(row, sortValues);
    rowPseudoKeyMap.set(row, pseudoMap);
  }

  function getDirectRows(container) {
    if (!container) return [];
    return Array.from(container.children).filter(
      (el) => el.nodeType === 1 && el.matches && el.matches('.row:not(.controls)')
    );
  }

  function getRowStatValue(row, key) {
    if (!isSafeKey(key)) return null;
    const map = rowSortValuesMap.get(row);
    if (!map || !hasOwn.call(map, key)) return null;
    const v = map[key];
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  }

  function computeMultiScores(rows, keys, weights) {
    const ranges = Object.create(null);
    let totalWeight = 0;
    for (let k = 0; k < keys.length; k++) {
      const key = keys[k];
      if (!isSafeKey(key)) continue;
      const rawW = weights && hasOwn.call(weights, key) ? weights[key] : 1;
      const w = typeof rawW === 'number' && Number.isFinite(rawW) && rawW >= 1
        ? Math.min(MAX_MULTI_WEIGHT, Math.floor(rawW))
        : 1;
      totalWeight += w;
      let min = Infinity;
      let max = -Infinity;
      let count = 0;
      for (let r = 0; r < rows.length; r++) {
        const val = getRowStatValue(rows[r], key);
        if (val === null) continue;
        if (val < min) min = val;
        if (val > max) max = val;
        count += 1;
      }
      ranges[key] = count > 0 ? { min, max } : null;
    }

    const scores = new WeakMap();
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      let matched = 0;
      let normSum = 0;
      for (let k = 0; k < keys.length; k++) {
        const key = keys[k];
        if (!isSafeKey(key)) continue;
        const rawW = weights && hasOwn.call(weights, key) ? weights[key] : 1;
        const w = typeof rawW === 'number' && Number.isFinite(rawW) && rawW >= 1
          ? Math.min(MAX_MULTI_WEIGHT, Math.floor(rawW))
          : 1;
        const val = getRowStatValue(row, key);
        const range = hasOwn.call(ranges, key) ? ranges[key] : null;
        if (val === null || !range) continue;
        matched += 1;
        let normVal = 0;
        if (range.max === range.min) {
          normVal = 1;
        } else if (range.min < 0) {
          const span = range.max - range.min;
          if (Number.isFinite(span) && span > 0) {
            normVal = (val - range.min) / span;
          } else {
            const halfSpan = (range.max / 2) - (range.min / 2);
            normVal = halfSpan > 0 ? ((val / 2) - (range.min / 2)) / halfSpan : 0;
          }
        } else if (range.max > 0) {
          normVal = val / range.max;
        }
        if (!Number.isFinite(normVal)) normVal = 0;
        normSum += Math.max(0, Math.min(1, normVal)) * w;
      }
      const rawScore = totalWeight > 0 && Number.isFinite(normSum)
        ? Math.max(0, Math.min(1, normSum / totalWeight))
        : 0;
      scores.set(row, {
        matched,
        total: keys.length,
        rawScore,
        pctText: (rawScore * 100).toFixed(1),
      });
    }
    return scores;
  }

  function getCleanElementText(el) {
    if (!el) return '';
    let out = '';
    const nodes = el.childNodes;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.nodeType === 1 && n.hasAttribute && n.hasAttribute('data-poe2tt')) continue;
      out += n.nodeType === 1 ? getCleanElementText(n) : (n.textContent || '');
    }
    return out.replace(/\s+/g, ' ').trim();
  }

  function resolveNativePseudoKey(pseudoEl, row) {
    const statSpan = pseudoEl.querySelector('.lc.s');
    const raw = getCleanElementText(statSpan || pseudoEl);
    if (!raw) return null;

    const norm = global.PoE2TTCalc.normalizePseudoKey(raw);
    if (!norm) return null;

    const pseudoMap = rowPseudoKeyMap.get(row);
    const mapped = pseudoMap && hasOwn.call(pseudoMap, norm) ? pseudoMap[norm] : null;
    let key = isSafeKey(mapped) ? mapped : null;
    if (!key) {
      key = norm === 'empty modifier' ? 'emptySlots' : `native:${norm}`;
    }
    if (!isSafeKey(key)) return null;

    // Ensure native value is registered on this row even if parser missed it
    if (getRowStatValue(row, key) === null) {
      const val = global.PoE2TTCalc && typeof global.PoE2TTCalc.extractNumericValue === 'function'
        ? global.PoE2TTCalc.extractNumericValue(raw)
        : (() => {
          const numMatch = raw.replace(/(\d),(\d{3})(?!\d)/g, '$1$2').match(/[+-]?\d+(?:\.\d+)?/);
          return numMatch ? Number(numMatch[0]) : null;
        })();
      const maxAbs = (global.PoE2TTCalc && global.PoE2TTCalc.MAX_STAT_ABS) || 1e12;
      if (val !== null && Number.isFinite(val) && Math.abs(val) <= maxAbs) {
        const map = rowSortValuesMap.get(row) || Object.create(null);
        map[key] = val;
        rowSortValuesMap.set(row, map);
      }
    }

    if (!labelRegistry.has(key)) {
      const lbl = global.PoE2TTCalc.shortStatLabel
        ? global.PoE2TTCalc.shortStatLabel(raw)
        : raw;
      if (lbl) setRegistryLabel(key, lbl);
    }
    if (row && isSafeKey(norm)) {
      const pMap = rowPseudoKeyMap.get(row) || Object.create(null);
      pMap[norm] = key;
      rowPseudoKeyMap.set(row, pMap);
    }
    return key;
  }

  function clearScoreBadges(container) {
    if (!container || !container.querySelectorAll) return;
    const old = container.querySelectorAll('[data-poe2tt="score-badge"]');
    for (let i = 0; i < old.length; i++) old[i].remove();
  }

  function removeSortBar() {
    if (typeof document === 'undefined') return;
    const bar = document.querySelector('[data-poe2tt="sort-bar"]');
    if (bar) bar.remove();
  }

  function renderSortBar(container, rowCount) {
    if (typeof document === 'undefined' || !document.body) return;
    removeSortBar();
    if (state.mode !== 'multi' || state.multiKeys.length === 0) return;

    const bar = document.createElement('div');
    bar.setAttribute('data-poe2tt', 'sort-bar');
    bar.className = 'poe2tt-sort-bar';

    const title = document.createElement('span');
    title.className = 'poe2tt-sort-bar-title';
    title.textContent = state.pendingReorder
      ? 'Multi-Sort (release Ctrl/Shift to sort):'
      : `Multi-Sort (${rowCount}):`;
    bar.appendChild(title);

    for (let i = 0; i < state.multiKeys.length; i++) {
      const key = state.multiKeys[i];
      const weight = getWeight(key);
      const isMain = isMainStatKey(key);
      const chip = document.createElement('button');
      chip.type = 'button';
      const classes = ['poe2tt-sort-chip'];
      if (isMain) classes.push('poe2tt-sort-chip--main');
      if (weight >= 2) classes.push('poe2tt-sort-chip--weighted');
      chip.className = classes.join(' ');
      chip.setAttribute('data-poe2tt-remove-key', key);
      chip.setAttribute('data-poe2tt-weight', String(weight));
      chip.title = isMain
        ? `Mainstat (Q20/Header) \u00B7 Weight ${weight}\u00D7 \u00B7 Click to remove`
        : `Weight ${weight}\u00D7 \u00B7 Click to remove from Multi-Sort`;
      const weightText = weight >= 2 ? ` \u00D7${weight}` : '';
      chip.textContent = isMain
        ? `\u25C6 ${getStatLabel(key)}${weightText} \u00D7`
        : `${getStatLabel(key)}${weightText} \u00D7`;
      chip.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        removeMultiKey(container, key);
      });
      bar.appendChild(chip);
    }

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'poe2tt-sort-reset';
    resetBtn.textContent = 'Reset';
    resetBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      resetSort(container);
    });
    bar.appendChild(resetBtn);

    document.body.appendChild(bar);
  }

  function appendWeightBadge(el, weight) {
    if (weight < 2) {
      el.removeAttribute('data-poe2tt-sort-weight');
      return;
    }
    el.setAttribute('data-poe2tt-sort-weight', String(weight));
    const badge = document.createElement('span');
    badge.setAttribute('data-poe2tt', 'sort-weight');
    badge.className = 'poe2tt-sort-weight';
    badge.textContent = `\u00D7${weight}`;
    el.appendChild(badge);
  }

  function clearContainerIndicators(container) {
    if (!container || !container.querySelectorAll) return;

    const oldArrows = container.querySelectorAll('[data-poe2tt="sort-arrow"]');
    for (let i = 0; i < oldArrows.length; i++) oldArrows[i].remove();

    const oldWeights = container.querySelectorAll('[data-poe2tt="sort-weight"]');
    for (let i = 0; i < oldWeights.length; i++) oldWeights[i].remove();

    const oldWeightAttrs = container.querySelectorAll('[data-poe2tt-sort-weight]');
    for (let i = 0; i < oldWeightAttrs.length; i++) {
      oldWeightAttrs[i].removeAttribute('data-poe2tt-sort-weight');
    }

    const oldActive = container.querySelectorAll('[data-poe2tt-sort-active]');
    for (let i = 0; i < oldActive.length; i++) {
      oldActive[i].removeAttribute('data-poe2tt-sort-active');
    }

    clearScoreBadges(container);
  }

  function updateIndicators(container, scores) {
    if (!container || !container.querySelectorAll) return;

    clearContainerIndicators(container);

    // Highlight our injected lines
    const ourLines = container.querySelectorAll('[data-poe2tt-sort-key]');
    for (let i = 0; i < ourLines.length; i++) {
      const line = ourLines[i];
      const k = line.getAttribute('data-poe2tt-sort-key');
      if (state.mode === 'single' && state.singleDir && k === state.singleKey) {
        line.setAttribute('data-poe2tt-sort-active', state.singleDir);
        const inner = line.querySelector('.s.lc > span') || line;
        const arrow = document.createElement('span');
        arrow.setAttribute('data-poe2tt', 'sort-arrow');
        arrow.className = 'poe2tt-sort-arrow';
        arrow.textContent = state.singleDir === 'desc' ? '\u25BC' : '\u25B2';
        inner.appendChild(arrow);
      } else if (state.mode === 'multi' && state.multiKeys.indexOf(k) !== -1) {
        line.setAttribute('data-poe2tt-sort-active', 'multi');
        appendWeightBadge(line, getWeight(k));
      }
    }

    // Highlight selected mainstat defence lines (header / bottom Q20 box) in multi-sort mode
    if (state.mode === 'multi' && state.multiKeys.length > 0) {
      const mainEls = container.querySelectorAll('[data-poe2tt-mainstat-key]');
      for (let m = 0; m < mainEls.length; m++) {
        const el = mainEls[m];
        const mk = el.getAttribute('data-poe2tt-mainstat-key');
        if (state.multiKeys.indexOf(mk) !== -1) {
          el.setAttribute('data-poe2tt-sort-active', 'multi');
          appendWeightBadge(el, getWeight(mk));
        }
      }
    }

    // Highlight selected native pseudo lines in multi-sort mode
    if (state.mode === 'multi' && state.multiKeys.length > 0) {
      const rows = getDirectRows(container);
      for (let r = 0; r < rows.length; r++) {
        const row = rows[r];
        const pMap = rowPseudoKeyMap.get(row) || {};
        const natives = row.querySelectorAll('.pseudoMod, .item-mod--pseudo');
        for (let n = 0; n < natives.length; n++) {
          const el = natives[n];
          if (el.closest('[data-poe2tt]')) continue;
          const sp = el.querySelector('.lc.s');
          const norm = global.PoE2TTCalc.normalizePseudoKey(getCleanElementText(sp || el));
          const mapped = pMap && hasOwn.call(pMap, norm) ? pMap[norm] : null;
          const mappedKey = isSafeKey(mapped) ? mapped : `native:${norm}`;
          if (isSafeKey(mappedKey) && state.multiKeys.indexOf(mappedKey) !== -1) {
            el.setAttribute('data-poe2tt-sort-active', 'multi');
            appendWeightBadge(el, getWeight(mappedKey));
          }
        }

        if (scores && scores.has(row)) {
          const sc = scores.get(row);
          const badge = document.createElement('div');
          badge.setAttribute('data-poe2tt', 'score-badge');
          badge.className = sc.matched === sc.total
            ? 'poe2tt-score-badge poe2tt-score-full'
            : 'poe2tt-score-badge';
          badge.textContent = `Score: ${sc.matched}/${sc.total} \u00B7 ${sc.pctText}%`;
          const totalsBlock = row.querySelector('[data-poe2tt="totals"]');
          if (totalsBlock) {
            totalsBlock.insertAdjacentElement('beforebegin', badge);
          } else if (natives.length > 0) {
            let lastNative = null;
            for (let i = natives.length - 1; i >= 0; i--) {
              if (!natives[i].closest('[data-poe2tt]')) { lastNative = natives[i]; break; }
            }
            if (lastNative) lastNative.insertAdjacentElement('afterend', badge);
          } else {
            const box = row.querySelector('.item-popup__content, .itemBoxContent') || row;
            box.appendChild(badge);
          }
        }
      }
    }
  }

  function applyOrder(container, sortedRows, scores) {
    if (!container || sortedRows.length === 0) return;
    isReordering = true;
    try {
      // Preserve non-.row siblings above and below the .row block (e.g. header / Load More button).
      const currentRows = getDirectRows(container);
      const lastCurrentRow = currentRows.length > 0 ? currentRows[currentRows.length - 1] : null;
      const afterNode = lastCurrentRow ? lastCurrentRow.nextSibling : null;
      for (let i = 0; i < sortedRows.length; i++) {
        if (afterNode && afterNode.parentNode === container) {
          container.insertBefore(sortedRows[i], afterNode);
        } else {
          container.appendChild(sortedRows[i]);
        }
      }
      if (activeObserver && typeof activeObserver.takeRecords === 'function') {
        activeObserver.takeRecords();
      }
      updateIndicators(container, scores);
      renderSortBar(container, sortedRows.length);
    } finally {
      isReordering = false;
    }
  }

  function isContainerDetached(container) {
    return Boolean(
      container &&
      container === state.container &&
      state.containerWasConnected &&
      container.isConnected === false
    );
  }

  function markSortedRows(rows) {
    const ws = new WeakSet();
    for (let i = 0; i < rows.length; i++) ws.add(rows[i]);
    state.lastSortedRows = ws;
  }

  function checkRowOverlap(rows) {
    if (!state.lastSortedRows) return { hasOverlap: true, hasNewRows: false };
    let hasOverlap = false;
    let hasNewRows = false;
    for (let i = 0; i < rows.length; i++) {
      if (state.lastSortedRows.has(rows[i])) hasOverlap = true;
      else hasNewRows = true;
    }
    return { hasOverlap, hasNewRows };
  }

  function resetSort(container, options) {
    const clearOnly = Boolean(options && options.clearOnly);
    const target = container || state.container;
    const wasDetached = isContainerDetached(target);
    state.mode = null;
    state.singleKey = null;
    state.singleDir = null;
    state.multiKeys = [];
    state.multiWeights = Object.create(null);
    state.pendingReorder = false;
    state.container = null;
    state.containerWasConnected = false;
    state.lastSortedRows = null;
    if (!target || wasDetached) {
      removeSortBar();
      return false;
    }
    if (clearOnly) {
      clearContainerIndicators(target);
      removeSortBar();
      return true;
    }
    const rows = getDirectRows(target);
    for (let i = 0; i < rows.length; i++) stampOriginalIndex(rows[i]);
    rows.sort((a, b) => getOriginalIndex(a) - getOriginalIndex(b));
    if (rows.length > 0) {
      applyOrder(target, rows, null);
    } else {
      clearContainerIndicators(target);
      removeSortBar();
    }
    return true;
  }

  function executeSingleSort(container, rows, key, dir) {
    for (let i = 0; i < rows.length; i++) stampOriginalIndex(rows[i]);
    const sorted = rows.slice().sort((a, b) => {
      const va = getRowStatValue(a, key);
      const vb = getRowStatValue(b, key);
      if (va !== null && vb !== null) {
        if (va !== vb) return dir === 'desc' ? vb - va : va - vb;
        return getOriginalIndex(a) - getOriginalIndex(b);
      }
      if ((va !== null) !== (vb !== null)) return va !== null ? -1 : 1;
      return getOriginalIndex(a) - getOriginalIndex(b);
    });
    markSortedRows(sorted);
    applyOrder(container, sorted, null);
  }

  function executeMultiSort(container, rows) {
    for (let i = 0; i < rows.length; i++) stampOriginalIndex(rows[i]);
    const scores = computeMultiScores(rows, state.multiKeys, state.multiWeights);
    const sorted = rows.slice().sort((a, b) => {
      const sa = scores.get(a);
      const sb = scores.get(b);
      if (sa.matched !== sb.matched) return sb.matched - sa.matched;
      if (Math.abs(sa.rawScore - sb.rawScore) > 1e-9) return sb.rawScore - sa.rawScore;
      return getOriginalIndex(a) - getOriginalIndex(b);
    });
    markSortedRows(sorted);
    applyOrder(container, sorted, scores);
  }

  function sortRowsByKey(container, key) {
    if (!container || !isSafeKey(key)) return false;
    if (isContainerDetached(container)) {
      resetSort(null);
      return false;
    }
    const rows = getDirectRows(container);
    if (rows.length < 2) return false;

    for (let i = 0; i < rows.length; i++) stampOriginalIndex(rows[i]);

    state.multiKeys = [];
    state.multiWeights = Object.create(null);
    state.pendingReorder = false;
    if (state.mode === 'single' && state.container === container && state.singleKey === key) {
      state.singleDir = state.singleDir === 'desc' ? 'asc' : state.singleDir === 'asc' ? null : 'desc';
    } else {
      state.container = container;
      state.containerWasConnected = Boolean(container.isConnected);
      state.singleKey = key;
      state.singleDir = 'desc';
    }

    if (!state.singleDir) {
      return resetSort(container);
    }

    state.mode = 'single';
    executeSingleSort(container, rows, key, state.singleDir);
    return true;
  }

  function flushPendingMultiSort() {
    if (!state.pendingReorder || state.mode !== 'multi' || !state.container) return false;
    if (isContainerDetached(state.container)) {
      resetSort(null);
      return false;
    }
    state.pendingReorder = false;
    if (state.multiKeys.length === 0) {
      return resetSort(state.container);
    }
    const rows = getDirectRows(state.container);
    if (rows.length === 0) {
      resetSort(null);
      return false;
    }
    executeMultiSort(state.container, rows);
    return true;
  }

  function ensureMultiMode(container) {
    if (state.container !== container || state.mode !== 'multi') {
      const seed = state.mode === 'single' && state.container === container && isSafeKey(state.singleKey)
        ? [state.singleKey]
        : [];
      state.multiKeys = seed;
      state.multiWeights = Object.create(null);
      if (seed.length > 0) state.multiWeights[seed[0]] = 1;
      state.mode = 'multi';
      state.singleKey = null;
      state.singleDir = null;
      state.container = container;
      state.containerWasConnected = Boolean(container.isConnected);
    }
  }

  function commitMultiChange(container, rowCount, deferReorder) {
    if (deferReorder) {
      state.pendingReorder = true;
      updateIndicators(container, null);
      renderSortBar(container, rowCount);
      return true;
    }
    state.pendingReorder = true;
    return flushPendingMultiSort();
  }

  function addOrWeightMultiKey(container, key, options) {
    if (!container || !isSafeKey(key)) return false;
    if (isContainerDetached(container)) {
      resetSort(null);
      return false;
    }
    const rows = getDirectRows(container);
    if (rows.length === 0) return false;
    const deferReorder = Boolean(options && options.deferReorder);

    for (let i = 0; i < rows.length; i++) stampOriginalIndex(rows[i]);
    ensureMultiMode(container);

    const idx = state.multiKeys.indexOf(key);
    if (idx >= 0) {
      state.multiWeights[key] = Math.min(MAX_MULTI_WEIGHT, getWeight(key) + 1);
    } else {
      if (state.multiKeys.length >= MAX_MULTI_KEYS) return false;
      state.multiKeys.push(key);
      state.multiWeights[key] = 1;
    }

    return commitMultiChange(container, rows.length, deferReorder);
  }

  function removeMultiKey(container, key, options) {
    if (!container || !key) return false;
    const deferReorder = Boolean(options && options.deferReorder);

    if (state.mode === 'single' && state.container === container && state.singleKey === key) {
      return resetSort(container);
    }
    if (state.mode !== 'multi' || state.container !== container) return false;

    const idx = state.multiKeys.indexOf(key);
    if (idx === -1) return false;

    state.multiKeys.splice(idx, 1);
    delete state.multiWeights[key];

    if (state.multiKeys.length === 0) {
      return resetSort(container);
    }

    const rows = getDirectRows(container);
    return commitMultiChange(container, rows.length, deferReorder);
  }

  function toggleMultiKey(container, key, options) {
    if (!container || !key) return false;
    if (state.mode === 'multi' && state.container === container && state.multiKeys.indexOf(key) !== -1) {
      return removeMultiKey(container, key, options);
    }
    return addOrWeightMultiKey(container, key, options);
  }

  function refreshActiveIndicators(container) {
    if (!state.mode || !state.container) return;
    if (isContainerDetached(state.container)) {
      resetSort(null);
      return;
    }
    if (container && container !== state.container && !state.container.contains(container)) return;
    const rows = getDirectRows(state.container);
    if (rows.length === 0) {
      resetSort(null);
      return;
    }
    if (!state.pendingReorder && !checkRowOverlap(rows).hasOverlap) {
      resetSort(state.container, { clearOnly: true });
      return;
    }
    const scores = state.mode === 'multi' && !state.pendingReorder
      ? computeMultiScores(rows, state.multiKeys, state.multiWeights)
      : null;
    updateIndicators(state.container, scores);
    if (state.mode === 'multi') renderSortBar(state.container, rows.length);
  }

  function onCardsUpdated(container) {
    if (!state.mode || !state.container) return;
    if (isContainerDetached(state.container)) {
      resetSort(null);
      return;
    }
    if (container && container !== state.container && !state.container.contains(container)) return;
    const rows = getDirectRows(state.container);
    if (rows.length === 0) {
      resetSort(null);
      return;
    }
    const overlap = checkRowOverlap(rows);
    if (!state.pendingReorder && !overlap.hasOverlap) {
      resetSort(state.container, { clearOnly: true });
      return;
    }
    if (!state.pendingReorder && overlap.hasNewRows) {
      if (state.mode === 'single' && state.singleKey && state.singleDir && rows.length >= 2) {
        executeSingleSort(state.container, rows, state.singleKey, state.singleDir);
        return;
      }
      if (state.mode === 'multi' && state.multiKeys.length > 0) {
        executeMultiSort(state.container, rows);
        return;
      }
    }
    refreshActiveIndicators(state.container);
  }

  function resolveEventTarget(eventTarget, allowNormalOurLine) {
    if (eventTarget.closest('[data-poe2tt="hide-stat"]')) return null;

    // 1) One of our injected lines (must reside inside our totals block)
    const ourLine = eventTarget.closest('[data-poe2tt-sort-key]');
    if (ourLine) {
      if (!ourLine.closest('[data-poe2tt="totals"]')) return null;
      const key = ourLine.getAttribute('data-poe2tt-sort-key');
      const row = getSortRow(ourLine);
      if (!isSafeKey(key) || !row || !row.parentElement) return null;
      return { kind: 'our', el: ourLine, container: row.parentElement, key };
    }
    if (allowNormalOurLine === false) return null;

    // 2) Mainstat defence element (header or bottom Q20 box)
    const mainEl = eventTarget.closest('[data-poe2tt-mainstat-key]');
    if (mainEl) {
      const key = mainEl.getAttribute('data-poe2tt-mainstat-key');
      const row = getSortRow(mainEl);
      if (!isMainStatKey(key) || !row || !row.parentElement) return null;
      return { kind: 'main', el: mainEl, container: row.parentElement, key };
    }

    // 3) Native PoE 2 Trade pseudo line
    const nativePseudo = eventTarget.closest('.pseudoMod, .item-mod--pseudo');
    if (!nativePseudo || nativePseudo.closest('[data-poe2tt]')) return null;
    const row = getSortRow(nativePseudo);
    if (!row || !row.parentElement) return null;
    const key = resolveNativePseudoKey(nativePseudo, row);
    if (!key) return null;
    return { kind: 'native', el: nativePseudo, container: row.parentElement, key };
  }

  function hasTextSelectionIn(el) {
    if (!el || typeof window === 'undefined' || typeof window.getSelection !== 'function') return false;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !String(sel).trim()) return false;
    return typeof sel.containsNode === 'function' ? sel.containsNode(el, true) : false;
  }

  function stopEvent(event) {
    event.preventDefault();
    event.stopPropagation();
    if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
  }

  function handleSortClick(event) {
    if (!event || !event.target || !event.target.closest) return false;
    if (typeof event.button === 'number' && event.button !== 0) return false;
    const isMultiMod = Boolean(event.ctrlKey || event.metaKey || event.shiftKey);

    const hit = resolveEventTarget(event.target, isMultiMod);
    if (!hit) return false;

    if (!isMultiMod && hasTextSelectionIn(hit.el)) return false;

    stopEvent(event);
    if (isMultiMod) {
      return addOrWeightMultiKey(hit.container, hit.key, { deferReorder: true });
    }
    return hit.kind === 'our' ? sortRowsByKey(hit.container, hit.key) : false;
  }

  function handleContextMenu(event) {
    if (!event || !event.target || !event.target.closest) return false;
    const isMultiMod = Boolean(event.ctrlKey || event.metaKey || event.shiftKey);
    if (!isMultiMod) return false;

    const hit = resolveEventTarget(event.target, true);
    if (!hit) return false;

    const removed = removeMultiKey(hit.container, hit.key, { deferReorder: true });
    if (!removed) return false;

    stopEvent(event);
    return true;
  }

  function handleKeyUp(event) {
    if (!state.pendingReorder) return false;
    if (event && (event.ctrlKey || event.metaKey || event.shiftKey)) return false;
    const k = event && event.key ? event.key : '';
    if (k && k !== 'Control' && k !== 'Shift' && k !== 'Meta') return false;
    return flushPendingMultiSort();
  }

  function bindGlobalClick() {
    if (clickBound || typeof document === 'undefined') return;
    document.addEventListener('click', handleSortClick, true);
    document.addEventListener('contextmenu', handleContextMenu, true);
    if (typeof window !== 'undefined') {
      window.addEventListener('keyup', handleKeyUp, true);
      window.addEventListener('blur', () => {
        if (state.pendingReorder) flushPendingMultiSort();
      });
    }
    clickBound = true;
  }

  global.PoE2TTSorter = {
    MAX_MULTI_WEIGHT,
    isInReorder,
    setObserver,
    takeObserverRecords: () => {
      if (activeObserver && typeof activeObserver.takeRecords === 'function') {
        activeObserver.takeRecords();
      }
    },
    getLabelRegistrySize: () => labelRegistry.size,
    registerRowData,
    sortRowsByKey,
    addOrWeightMultiKey,
    removeMultiKey,
    toggleMultiKey,
    flushPendingMultiSort,
    resetSort,
    refreshActiveIndicators,
    onCardsUpdated,
    handleSortClick,
    handleContextMenu,
    handleKeyUp,
    bindGlobalClick,
    getState: () => ({
      mode: state.mode,
      singleKey: state.singleKey,
      singleDir: state.singleDir,
      multiKeys: state.multiKeys.slice(),
      multiWeights: Object.assign({}, state.multiWeights),
      pendingReorder: state.pendingReorder,
    }),
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
