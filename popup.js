/* Popup settings UI for Exile Trade Sums. */
(function initPopup() {
  'use strict';

  const STORAGE_KEY = 'poe2tt_prefs';
  const MAX_LIMIT_VALUE = 999999;
  const MAX_HIDDEN_STATS = 200;
  const MAX_KEY_LENGTH = 160;
  const MAX_LABEL_LENGTH = 80;
  const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'hasOwnProperty']);
  const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
  const hasOwn = Object.prototype.hasOwnProperty;

  const DEFAULTS = {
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
  };

  const fields = {
    maxStr: document.getElementById('maxStr'),
    maxDex: document.getElementById('maxDex'),
    maxInt: document.getElementById('maxInt'),
    showTotals: document.getElementById('showTotals'),
    showExtendedStats: document.getElementById('showExtendedStats'),
    groupAllStats: document.getElementById('groupAllStats'),
    showReqWarnings: document.getElementById('showReqWarnings'),
    temporarilyShowHidden: document.getElementById('temporarilyShowHidden'),
  };
  const hiddenStatsListEl = document.getElementById('hiddenStatsList');
  const showAllHiddenBtn = document.getElementById('showAllHiddenBtn');
  const tempShowWrap = document.getElementById('tempShowWrap');
  const resetBtn = document.getElementById('resetBtn');
  const statusEl = document.getElementById('status');

  let currentPrefs = Object.assign({}, DEFAULTS);
  let saveTimer = null;
  let statusTimer = null;

  function showStatus(text, isError) {
    statusEl.textContent = text;
    statusEl.classList.toggle('is-error', Boolean(isError));
    if (statusTimer) clearTimeout(statusTimer);
    statusTimer = setTimeout(() => {
      statusEl.textContent = '';
      statusEl.classList.remove('is-error');
    }, isError ? 2400 : 1500);
  }

  function validateLimitInput(inputEl, snapDecimal) {
    if (!inputEl) return true;
    const raw = (inputEl.value || '').trim();
    if (!raw) {
      inputEl.classList.remove('is-invalid');
      inputEl.removeAttribute('aria-invalid');
      inputEl.removeAttribute('title');
      return true;
    }
    const num = Number(raw);
    const invalid = !Number.isFinite(num) || num < 0 || num > MAX_LIMIT_VALUE;
    inputEl.classList.toggle('is-invalid', invalid);
    if (invalid) {
      inputEl.setAttribute('aria-invalid', 'true');
      inputEl.title = `Enter 0 to ${MAX_LIMIT_VALUE} (ignored while invalid)`;
      return false;
    }
    inputEl.removeAttribute('aria-invalid');
    inputEl.removeAttribute('title');
    if (snapDecimal && !Number.isInteger(num)) {
      inputEl.value = String(Math.floor(num));
    }
    return true;
  }

  function validateAllLimitInputs(snapDecimal) {
    const s = validateLimitInput(fields.maxStr, snapDecimal);
    const d = validateLimitInput(fields.maxDex, snapDecimal);
    const i = validateLimitInput(fields.maxInt, snapDecimal);
    return s && d && i;
  }

  function isPlainObject(val) {
    return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
  }

  function isSafeKey(key) {
    if (typeof key !== 'string') return false;
    const trimmed = key.trim();
    if (!trimmed || trimmed.length > MAX_KEY_LENGTH || UNSAFE_KEYS.has(trimmed)) return false;
    if (CONTROL_CHARS_REGEX.test(trimmed)) {
      CONTROL_CHARS_REGEX.lastIndex = 0;
      return false;
    }
    return true;
  }

  function truncateText(text, maxLen) {
    const clean = String(text || '').replace(CONTROL_CHARS_REGEX, '').replace(/\s+/g, ' ').trim();
    if (clean.length <= maxLen) return clean;
    return `${clean.slice(0, Math.max(1, maxLen - 1)).trimEnd()}\u2026`;
  }

  function sanitizeLimit(raw) {
    if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean') return null;
    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0 || num > MAX_LIMIT_VALUE) return null;
    return Math.floor(num);
  }

  function parseOptionalNumber(inputEl) {
    return sanitizeLimit((inputEl.value || '').trim());
  }

  function normalizePrefs(raw) {
    const src = isPlainObject(raw) ? raw : {};
    const hiddenStats = [];
    const seen = new Set();
    if (Array.isArray(src.hiddenStats)) {
      for (let i = 0; i < src.hiddenStats.length && hiddenStats.length < MAX_HIDDEN_STATS; i++) {
        const key = src.hiddenStats[i];
        if (!isSafeKey(key) || seen.has(key)) continue;
        seen.add(key);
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
      maxStr: hasOwn.call(src, 'maxStr') ? sanitizeLimit(src.maxStr) : DEFAULTS.maxStr,
      maxDex: hasOwn.call(src, 'maxDex') ? sanitizeLimit(src.maxDex) : DEFAULTS.maxDex,
      maxInt: hasOwn.call(src, 'maxInt') ? sanitizeLimit(src.maxInt) : DEFAULTS.maxInt,
      showTotals: hasOwn.call(src, 'showTotals') ? boolOrDefault(src.showTotals, DEFAULTS.showTotals) : DEFAULTS.showTotals,
      showExtendedStats: hasOwn.call(src, 'showExtendedStats') ? boolOrDefault(src.showExtendedStats, DEFAULTS.showExtendedStats) : DEFAULTS.showExtendedStats,
      groupAllStats: hasOwn.call(src, 'groupAllStats') ? boolOrDefault(src.groupAllStats, DEFAULTS.groupAllStats) : DEFAULTS.groupAllStats,
      showReqWarnings: hasOwn.call(src, 'showReqWarnings') ? boolOrDefault(src.showReqWarnings, DEFAULTS.showReqWarnings) : DEFAULTS.showReqWarnings,
      hiddenStats,
      hiddenStatLabels,
      temporarilyShowHidden: hasOwn.call(src, 'temporarilyShowHidden') ? Boolean(src.temporarilyShowHidden) : DEFAULTS.temporarilyShowHidden,
    };
  }

  function clearSaveTimer() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
  }

  function renderHiddenStats(prefs) {
    if (!hiddenStatsListEl) return;
    if (typeof hiddenStatsListEl.replaceChildren === 'function') {
      hiddenStatsListEl.replaceChildren();
    } else {
      hiddenStatsListEl.textContent = '';
    }
    const keys = prefs.hiddenStats || [];
    const hasHidden = keys.length > 0;
    if (showAllHiddenBtn) showAllHiddenBtn.hidden = !hasHidden;
    if (tempShowWrap) tempShowWrap.hidden = !hasHidden;

    if (!hasHidden) {
      const empty = document.createElement('p');
      empty.className = 'hidden-empty';
      empty.textContent = 'Nothing hidden yet. Hover an added stat line on the page and click \u00D7.';
      hiddenStatsListEl.appendChild(empty);
      return;
    }

    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const storedLabel = prefs.hiddenStatLabels && hasOwn.call(prefs.hiddenStatLabels, key)
        ? prefs.hiddenStatLabels[key]
        : '';
      const label = truncateText(storedLabel || key.replace(/^(?:tpl|native):/, ''), MAX_LABEL_LENGTH);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'hidden-chip';
      chip.setAttribute('data-unhide-key', key);
      chip.title = 'Click to restore stat permanently';
      chip.textContent = `${label} \u00D7`;
      chip.addEventListener('click', () => {
        clearSaveTimer();
        const next = readFromForm();
        next.hiddenStats = next.hiddenStats.filter((k) => k !== key);
        delete next.hiddenStatLabels[key];
        if (next.hiddenStats.length === 0) next.temporarilyShowHidden = false;
        currentPrefs = next;
        applyToForm(currentPrefs);
        persist(currentPrefs);
      });
      hiddenStatsListEl.appendChild(chip);
    }
  }

  function applyToForm(prefs) {
    const p = normalizePrefs(prefs);
    currentPrefs = p;
    fields.maxStr.value = p.maxStr === null || p.maxStr === undefined ? '' : String(p.maxStr);
    fields.maxDex.value = p.maxDex === null || p.maxDex === undefined ? '' : String(p.maxDex);
    fields.maxInt.value = p.maxInt === null || p.maxInt === undefined ? '' : String(p.maxInt);
    fields.showTotals.checked = Boolean(p.showTotals);
    fields.showExtendedStats.checked = Boolean(p.showExtendedStats);
    fields.groupAllStats.checked = Boolean(p.groupAllStats);
    fields.showReqWarnings.checked = Boolean(p.showReqWarnings);
    if (fields.temporarilyShowHidden) {
      fields.temporarilyShowHidden.checked = Boolean(p.temporarilyShowHidden);
    }
    validateAllLimitInputs(false);
    renderHiddenStats(p);
  }

  function readFromForm() {
    return Object.assign(normalizePrefs(currentPrefs), {
      maxStr: parseOptionalNumber(fields.maxStr),
      maxDex: parseOptionalNumber(fields.maxDex),
      maxInt: parseOptionalNumber(fields.maxInt),
      showTotals: fields.showTotals.checked,
      showExtendedStats: fields.showExtendedStats.checked,
      groupAllStats: fields.groupAllStats.checked,
      showReqWarnings: fields.showReqWarnings.checked,
      temporarilyShowHidden: fields.temporarilyShowHidden
        ? fields.temporarilyShowHidden.checked
        : false,
    });
  }

  function persist(prefs) {
    const allValid = validateAllLimitInputs(false);
    currentPrefs = normalizePrefs(prefs);
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ [STORAGE_KEY]: currentPrefs }, () => {
          if (chrome.runtime && chrome.runtime.lastError) {
            showStatus('Save failed', true);
          } else if (!allValid) {
            showStatus(`Ignored invalid limit (0\u2013${MAX_LIMIT_VALUE})`, true);
          } else {
            showStatus('Saved', false);
          }
        });
      }
    } catch (_err) {
      showStatus('Save failed', true);
    }
  }

  function flushPendingSave() {
    if (!saveTimer) return;
    clearSaveTimer();
    persist(readFromForm());
  }

  function scheduleSave() {
    clearSaveTimer();
    saveTimer = setTimeout(() => {
      saveTimer = null;
      persist(readFromForm());
    }, 150);
  }

  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get([STORAGE_KEY], (data) => {
        if (chrome.runtime && chrome.runtime.lastError) {
          applyToForm(DEFAULTS);
        } else {
          applyToForm(data && data[STORAGE_KEY] ? data[STORAGE_KEY] : DEFAULTS);
        }
      });
      if (chrome.storage.onChanged) {
        chrome.storage.onChanged.addListener((changes, areaName) => {
          if (areaName !== 'local' || !changes[STORAGE_KEY]) return;
          const incoming = normalizePrefs(changes[STORAGE_KEY].newValue || DEFAULTS);
          const isEditingNumber = document.activeElement
            && (document.activeElement === fields.maxStr || document.activeElement === fields.maxDex || document.activeElement === fields.maxInt);
          if (saveTimer || isEditingNumber) {
            // Preserve active unsaved input values while refreshing hidden-stats chips from external changes.
            currentPrefs.hiddenStats = incoming.hiddenStats;
            currentPrefs.hiddenStatLabels = incoming.hiddenStatLabels;
            if (incoming.hiddenStats.length === 0) {
              currentPrefs.temporarilyShowHidden = false;
              if (fields.temporarilyShowHidden) fields.temporarilyShowHidden.checked = false;
            }
            renderHiddenStats(currentPrefs);
            return;
          }
          applyToForm(incoming);
        });
      }
    } else {
      applyToForm(DEFAULTS);
    }
  } catch (_err) {
    applyToForm(DEFAULTS);
  }

  Object.keys(fields).forEach((k) => {
    const el = fields[k];
    if (!el) return;
    const isNum = k === 'maxStr' || k === 'maxDex' || k === 'maxInt';
    el.addEventListener('input', () => {
      if (isNum) validateLimitInput(el, false);
      scheduleSave();
    });
    el.addEventListener('change', () => {
      if (isNum) validateLimitInput(el, true);
      scheduleSave();
    });
  });

  window.addEventListener('pagehide', flushPendingSave);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPendingSave();
  });

  if (showAllHiddenBtn) {
    showAllHiddenBtn.addEventListener('click', () => {
      clearSaveTimer();
      const next = readFromForm();
      next.hiddenStats = [];
      next.hiddenStatLabels = Object.create(null);
      next.temporarilyShowHidden = false;
      applyToForm(next);
      persist(next);
    });
  }

  resetBtn.addEventListener('click', () => {
    clearSaveTimer();
    const clean = normalizePrefs(DEFAULTS);
    applyToForm(clean);
    persist(clean);
  });
})();
