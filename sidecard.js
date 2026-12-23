/* Collapsible right-edge Shadow DOM Sidecard for Exile Trade Sums. */
(function initPoE2TTSidecard(global) {
  'use strict';

  const STORAGE_KEY = 'poe2tt_prefs';
  const OPEN_STATE_KEY = 'poe2tt_sidecard_open';
  const HOST_ATTR = 'data-poe2tt';
  const HOST_VALUE = 'sidecard';
  const MAX_LIMIT_VALUE = 999999;
  const MAX_HIDDEN_STATS = 200;
  const MAX_KEY_LENGTH = 160;
  const MAX_LABEL_LENGTH = 80;
  const SVG_NS = 'http://www.w3.org/2000/svg';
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

  const SIDECARD_CSS = `
    :host {
      all: initial;
      --ets-bg: #12100d;
      --ets-panel: #1b1814;
      --ets-panel-alt: #24201a;
      --ets-input: #0d0b09;
      --ets-border: #3d3426;
      --ets-gold: #d2b47c;
      --ets-gold-soft: rgba(210, 180, 124, 0.16);
      --ets-text: #e8e2d5;
      --ets-muted: #a69c87;
      --ets-ok: #5cd08a;
      --ets-radius-card: 8px;
      --ets-radius-ctrl: 5px;
      --ets-shadow: 0 8px 28px rgba(0, 0, 0, 0.55);
      --ets-ease: cubic-bezier(0.22, 1, 0.36, 1);
      color-scheme: dark;
      font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
      font-size: 13px;
      line-height: 1.35;
      position: fixed;
      top: 0;
      right: 0;
      z-index: 99990;
      pointer-events: none;
    }

    *, *::before, *::after {
      box-sizing: border-box;
    }

    .ets-shell {
      position: fixed;
      right: 0;
      top: 38%;
      transform: translateY(-50%);
      display: flex;
      align-items: center;
      pointer-events: none;
    }

    .ets-shell.is-open {
      top: 50%;
    }

    .ets-tab {
      pointer-events: auto;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 44px;
      padding: 0 8px 0 6px;
      border: 1px solid var(--ets-border);
      border-right: none;
      border-radius: var(--ets-radius-card) 0 0 var(--ets-radius-card);
      background: var(--ets-panel);
      color: var(--ets-gold);
      box-shadow: var(--ets-shadow);
      cursor: pointer;
      transition: background 150ms var(--ets-ease), border-color 150ms var(--ets-ease), color 150ms var(--ets-ease);
    }

    .ets-tab:hover {
      background: var(--ets-panel-alt);
      border-color: var(--ets-gold);
    }

    .ets-tab:focus-visible,
    .ets-icon-btn:focus-visible,
    .ets-link-btn:focus-visible,
    .ets-reset-btn:focus-visible,
    .ets-chip:focus-visible,
    .ets-input:focus-visible,
    .ets-check:focus-visible {
      outline: 2px solid var(--ets-gold);
      outline-offset: 1px;
    }

    .ets-tab-chevron {
      width: 14px;
      height: 14px;
      flex: 0 0 auto;
      transition: transform 180ms var(--ets-ease);
    }

    .ets-shell.is-open .ets-tab-chevron {
      transform: rotate(180deg);
    }

    .ets-tab-logo {
      width: 18px;
      height: 18px;
      flex: 0 0 auto;
    }

    .ets-tab-badge {
      min-width: 16px;
      height: 16px;
      padding: 0 4px;
      border-radius: 999px;
      background: var(--ets-gold-soft);
      border: 1px solid var(--ets-gold);
      color: var(--ets-gold);
      font-size: 10px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      line-height: 1;
    }

    .ets-tab-badge[hidden] {
      display: none;
    }

    .ets-drawer-wrap {
      pointer-events: none;
      width: 0;
      overflow: visible;
      display: flex;
      align-items: center;
      transition: width 200ms var(--ets-ease);
    }

    .ets-shell.is-open .ets-drawer-wrap {
      width: 288px;
      pointer-events: auto;
    }

    .ets-panel {
      width: 288px;
      max-height: 82vh;
      display: flex;
      flex-direction: column;
      background: var(--ets-bg);
      color: var(--ets-text);
      border: 1px solid var(--ets-border);
      border-right: none;
      border-radius: var(--ets-radius-card) 0 0 var(--ets-radius-card);
      box-shadow: var(--ets-shadow);
      overflow: hidden;
      opacity: 0;
      transform: translateX(12px);
      visibility: hidden;
      transition: opacity 160ms var(--ets-ease), transform 200ms var(--ets-ease), visibility 0s linear 200ms;
    }

    .ets-shell.is-open .ets-panel {
      opacity: 1;
      transform: translateX(0);
      visibility: visible;
      transition: opacity 160ms var(--ets-ease), transform 200ms var(--ets-ease), visibility 0s linear 0s;
    }

    .ets-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 10px 12px;
      background: var(--ets-panel);
      border-bottom: 1px solid var(--ets-border);
    }

    .ets-brand {
      display: flex;
      align-items: center;
      gap: 7px;
      min-width: 0;
    }

    .ets-title {
      margin: 0;
      font-size: 13.5px;
      font-weight: 600;
      color: var(--ets-gold);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .ets-icon-btn {
      width: 26px;
      height: 26px;
      padding: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: transparent;
      border: 1px solid transparent;
      border-radius: var(--ets-radius-ctrl);
      color: var(--ets-muted);
      cursor: pointer;
    }

    .ets-icon-btn:hover {
      color: var(--ets-text);
      border-color: var(--ets-border);
      background: var(--ets-panel-alt);
    }

    .ets-body {
      padding: 10px 12px;
      overflow-y: auto;
      display: grid;
      gap: 10px;
      scrollbar-width: thin;
      scrollbar-color: var(--ets-border) transparent;
    }

    .ets-section {
      background: var(--ets-panel);
      border: 1px solid var(--ets-border);
      border-radius: var(--ets-radius-ctrl);
      padding: 9px 10px;
    }

    .ets-section-title {
      margin: 0 0 2px;
      font-size: 11.5px;
      font-weight: 600;
      color: var(--ets-gold);
    }

    .ets-section-hint {
      margin: 0 0 8px;
      font-size: 11px;
      color: var(--ets-muted);
    }

    .ets-attr-grid {
      display: grid;
      gap: 6px;
    }

    .ets-field {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .ets-field-label {
      color: var(--ets-text);
      font-size: 12px;
      font-weight: 500;
    }

    .ets-input {
      width: 88px;
      padding: 4px 7px;
      background: var(--ets-input);
      color: var(--ets-text);
      border: 1px solid var(--ets-border);
      border-radius: 4px;
      font: inherit;
      font-size: 12.5px;
      font-variant-numeric: tabular-nums;
      caret-color: var(--ets-gold);
    }

    .ets-input:focus {
      outline: none;
      border-color: var(--ets-gold);
    }

    .ets-input.is-invalid {
      border-color: #d26868;
    }

    .ets-toggles {
      display: grid;
      gap: 9px;
    }

    .ets-toggle {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      cursor: pointer;
      user-select: none;
    }

    .ets-check {
      accent-color: var(--ets-gold);
      width: 14px;
      height: 14px;
      margin: 2px 0 0;
      flex: 0 0 auto;
      cursor: pointer;
    }

    .ets-toggle-copy {
      display: grid;
      gap: 1px;
      min-width: 0;
    }

    .ets-toggle-title {
      font-size: 12px;
      font-weight: 500;
      color: var(--ets-text);
      line-height: 1.25;
    }

    .ets-toggle-desc {
      font-size: 10.5px;
      color: var(--ets-muted);
      line-height: 1.3;
    }

    .ets-hidden-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 6px;
    }

    .ets-link-btn {
      padding: 2px 7px;
      background: transparent;
      border: 1px solid var(--ets-border);
      border-radius: 4px;
      color: var(--ets-muted);
      font: inherit;
      font-size: 10.5px;
      cursor: pointer;
    }

    .ets-link-btn:hover {
      color: var(--ets-text);
      border-color: var(--ets-gold);
    }

    .ets-link-btn[hidden] {
      display: none;
    }

    .ets-preview-toggle {
      margin-bottom: 8px;
    }

    .ets-preview-toggle[hidden] {
      display: none;
    }

    .ets-chip-list {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }

    .ets-empty {
      margin: 0;
      font-size: 11px;
      color: var(--ets-muted);
      line-height: 1.35;
    }

    .ets-chip {
      padding: 2px 7px;
      border: 1px solid rgba(210, 180, 124, 0.45);
      border-radius: 4px;
      background: rgba(48, 38, 24, 0.85);
      color: #f0dfc0;
      font: inherit;
      font-size: 11px;
      cursor: pointer;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .ets-chip:hover {
      border-color: rgba(92, 208, 138, 0.75);
      background: rgba(24, 68, 42, 0.65);
      color: #dcffe6;
    }

    .ets-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 12px;
      background: var(--ets-panel);
      border-top: 1px solid var(--ets-border);
    }

    .ets-reset-btn {
      padding: 4px 10px;
      background: transparent;
      color: var(--ets-muted);
      border: 1px solid var(--ets-border);
      border-radius: 4px;
      font: inherit;
      font-size: 11.5px;
      cursor: pointer;
    }

    .ets-reset-btn:hover {
      color: var(--ets-text);
      border-color: var(--ets-gold);
    }

    .ets-status {
      font-size: 11px;
      color: var(--ets-ok);
      min-height: 14px;
    }

    .ets-status.is-error {
      color: #f08a8a;
    }

    @media (prefers-reduced-motion: reduce) {
      .ets-tab,
      .ets-tab-chevron,
      .ets-drawer-wrap,
      .ets-panel {
        transition: none;
      }
    }
  `;

  let mountedHost = null;
  let mountedShadow = null;
  let shellEl = null;
  let tabBtn = null;
  let tabBadge = null;
  let fields = null;
  let hiddenListEl = null;
  let showAllBtn = null;
  let previewWrap = null;
  let resetBtn = null;
  let statusEl = null;
  let currentPrefs = Object.assign({}, DEFAULTS);
  let isOpen = false;
  let saveTimer = null;
  let statusTimer = null;
  let storageListener = null;
  let pagehideListener = null;
  let visListener = null;
  let keydownListener = null;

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

  function normalizePrefs(raw) {
    if (global.PoE2TTCalc && typeof global.PoE2TTCalc.sanitizePrefs === 'function') {
      return global.PoE2TTCalc.sanitizePrefs(raw);
    }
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
        if (!isSafeKey(key) || typeof src.hiddenStatLabels[key] !== 'string') continue;
        const cleaned = truncateText(src.hiddenStatLabels[key], MAX_LABEL_LENGTH);
        if (cleaned) hiddenStatLabels[key] = cleaned;
      }
    }
    const boolOrDefault = (v, fb) => (typeof v === 'boolean' ? v : fb);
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

  function createSvg(viewBox, className, children) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', viewBox);
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');
    if (className) svg.setAttribute('class', className);
    for (let i = 0; i < children.length; i++) {
      const spec = children[i];
      const node = document.createElementNS(SVG_NS, spec.tag);
      const attrs = spec.attrs || {};
      const keys = Object.keys(attrs);
      for (let k = 0; k < keys.length; k++) {
        node.setAttribute(keys[k], attrs[keys[k]]);
      }
      svg.appendChild(node);
    }
    return svg;
  }

  function createChevronSvg(className, d) {
    return createSvg('0 0 16 16', className, [
      {
        tag: 'path',
        attrs: {
          d,
          stroke: 'currentColor',
          'stroke-width': '2',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        },
      },
    ]);
  }

  function createSigmaSvg(className) {
    return createSvg('0 0 24 24', className, [
      {
        tag: 'rect',
        attrs: {
          x: '2',
          y: '2',
          width: '20',
          height: '20',
          rx: '5',
          fill: '#1b1814',
          stroke: '#d2b47c',
          'stroke-width': '1.6',
        },
      },
      {
        tag: 'path',
        attrs: {
          d: 'M16.5 7.5H8.5L13.2 12L8.5 16.5H16.5',
          stroke: '#f0d8a2',
          'stroke-width': '2',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        },
      },
    ]);
  }

  function showStatus(text, isError) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.classList.toggle('is-error', Boolean(isError));
    if (statusTimer) clearTimeout(statusTimer);
    statusTimer = setTimeout(() => {
      if (statusEl) {
        statusEl.textContent = '';
        statusEl.classList.remove('is-error');
      }
    }, isError ? 2400 : 1500);
  }

  function clearSaveTimer() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
  }

  function safeSetStorage(payload, onDone) {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set(payload, () => {
          const failed = Boolean(chrome.runtime && chrome.runtime.lastError);
          if (onDone) onDone(!failed);
        });
        return;
      }
    } catch (_err) {
      // Ignore invalidated extension context.
    }
    if (onDone) onDone(false);
  }

  function validateAttrInput(inputEl, snapDecimal) {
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

  function validateAllAttrInputs(snapDecimal) {
    if (!fields) return true;
    const s = validateAttrInput(fields.maxStr, snapDecimal);
    const d = validateAttrInput(fields.maxDex, snapDecimal);
    const i = validateAttrInput(fields.maxInt, snapDecimal);
    return s && d && i;
  }

  function persistPrefs(prefs) {
    const allValid = validateAllAttrInputs(false);
    currentPrefs = normalizePrefs(prefs);
    safeSetStorage({ [STORAGE_KEY]: currentPrefs }, (ok) => {
      if (!ok) {
        showStatus('Save failed', true);
      } else if (!allValid) {
        showStatus(`Ignored invalid limit (0\u2013${MAX_LIMIT_VALUE})`, true);
      } else {
        showStatus('Saved', false);
      }
    });
  }

  function readFromForm() {
    if (!fields) return normalizePrefs(currentPrefs);
    return Object.assign(normalizePrefs(currentPrefs), {
      maxStr: sanitizeLimit((fields.maxStr.value || '').trim()),
      maxDex: sanitizeLimit((fields.maxDex.value || '').trim()),
      maxInt: sanitizeLimit((fields.maxInt.value || '').trim()),
      showTotals: fields.showTotals.checked,
      showExtendedStats: fields.showExtendedStats.checked,
      groupAllStats: fields.groupAllStats.checked,
      showReqWarnings: fields.showReqWarnings.checked,
      temporarilyShowHidden: fields.temporarilyShowHidden.checked,
    });
  }

  function flushPendingSave() {
    if (!saveTimer) return;
    clearSaveTimer();
    persistPrefs(readFromForm());
  }

  function scheduleSave() {
    clearSaveTimer();
    saveTimer = setTimeout(() => {
      saveTimer = null;
      persistPrefs(readFromForm());
    }, 150);
  }

  function renderHiddenStats(prefs) {
    const keys = prefs.hiddenStats || [];
    const hasHidden = keys.length > 0;
    if (tabBadge) {
      tabBadge.hidden = !hasHidden;
      tabBadge.textContent = hasHidden ? String(keys.length) : '';
      tabBadge.setAttribute('aria-label', `${keys.length} hidden stats`);
    }
    if (!hiddenListEl) return;
    if (typeof hiddenListEl.replaceChildren === 'function') {
      hiddenListEl.replaceChildren();
    } else {
      hiddenListEl.textContent = '';
    }
    if (showAllBtn) showAllBtn.hidden = !hasHidden;
    if (previewWrap) previewWrap.hidden = !hasHidden;

    if (!hasHidden) {
      const empty = document.createElement('p');
      empty.className = 'ets-empty';
      empty.textContent = 'Nothing hidden yet. Hover an added stat line on the page and click \u00D7.';
      hiddenListEl.appendChild(empty);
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
      chip.className = 'ets-chip';
      chip.setAttribute('data-unhide-key', key);
      chip.title = 'Click to restore this stat';
      chip.textContent = `${label} \u00D7`;
      chip.addEventListener('click', () => {
        clearSaveTimer();
        const next = readFromForm();
        next.hiddenStats = next.hiddenStats.filter((k) => k !== key);
        delete next.hiddenStatLabels[key];
        if (next.hiddenStats.length === 0) next.temporarilyShowHidden = false;
        applyToForm(next);
        persistPrefs(next);
      });
      hiddenListEl.appendChild(chip);
    }
  }

  function applyToForm(prefs) {
    const p = normalizePrefs(prefs);
    currentPrefs = p;
    if (!fields) return;
    fields.maxStr.value = p.maxStr === null || p.maxStr === undefined ? '' : String(p.maxStr);
    fields.maxDex.value = p.maxDex === null || p.maxDex === undefined ? '' : String(p.maxDex);
    fields.maxInt.value = p.maxInt === null || p.maxInt === undefined ? '' : String(p.maxInt);
    fields.showTotals.checked = Boolean(p.showTotals);
    fields.showExtendedStats.checked = Boolean(p.showExtendedStats);
    fields.groupAllStats.checked = Boolean(p.groupAllStats);
    fields.showReqWarnings.checked = Boolean(p.showReqWarnings);
    fields.temporarilyShowHidden.checked = Boolean(p.temporarilyShowHidden);
    validateAllAttrInputs(false);
    renderHiddenStats(p);
  }

  function setOpen(nextOpen, options) {
    isOpen = Boolean(nextOpen);
    if (shellEl) shellEl.classList.toggle('is-open', isOpen);
    if (tabBtn) {
      tabBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      tabBtn.setAttribute('aria-label', isOpen ? 'Collapse Exile Trade Sums' : 'Expand Exile Trade Sums');
      tabBtn.title = isOpen ? 'Collapse panel (Esc)' : 'Exile Trade Sums settings';
    }
    if (!options || options.persist !== false) {
      safeSetStorage({ [OPEN_STATE_KEY]: isOpen });
    }
  }

  function buildAttrRow(id, labelText, placeholder) {
    const row = document.createElement('label');
    row.className = 'ets-field';
    const label = document.createElement('span');
    label.className = 'ets-field-label';
    label.textContent = labelText;
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '0';
    input.max = String(MAX_LIMIT_VALUE);
    input.step = '1';
    input.placeholder = placeholder;
    input.className = 'ets-input';
    input.setAttribute('data-ets-field', id);
    row.appendChild(label);
    row.appendChild(input);
    return { row, input };
  }

  function buildToggleRow(id, titleText, descText, extraClass) {
    const label = document.createElement('label');
    label.className = extraClass ? `ets-toggle ${extraClass}` : 'ets-toggle';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.className = 'ets-check';
    input.setAttribute('data-ets-field', id);
    const copy = document.createElement('span');
    copy.className = 'ets-toggle-copy';
    const title = document.createElement('span');
    title.className = 'ets-toggle-title';
    title.textContent = titleText;
    const desc = document.createElement('span');
    desc.className = 'ets-toggle-desc';
    desc.textContent = descText;
    copy.appendChild(title);
    copy.appendChild(desc);
    label.appendChild(input);
    label.appendChild(copy);
    return { label, input };
  }

  function buildDom(shadow) {
    const styleEl = document.createElement('style');
    styleEl.textContent = SIDECARD_CSS;
    shadow.appendChild(styleEl);

    shellEl = document.createElement('div');
    shellEl.className = 'ets-shell';

    // Stop page/trade hotkeys & sorter from seeing interactions inside the sidecard.
    ['click', 'contextmenu', 'mousedown', 'keyup', 'input'].forEach((evt) => {
      shellEl.addEventListener(evt, (ev) => ev.stopPropagation());
    });
    shellEl.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && isOpen) {
        setOpen(false);
        if (tabBtn && typeof tabBtn.focus === 'function') tabBtn.focus();
      }
      ev.stopPropagation();
    });

    tabBtn = document.createElement('button');
    tabBtn.type = 'button';
    tabBtn.className = 'ets-tab';
    tabBtn.setAttribute('aria-expanded', 'false');
    tabBtn.setAttribute('aria-controls', 'ets-drawer-panel');
    tabBtn.setAttribute('aria-label', 'Expand Exile Trade Sums');
    tabBtn.title = 'Exile Trade Sums settings';
    tabBtn.appendChild(createChevronSvg('ets-tab-chevron', 'M10 3.5L5.5 8L10 12.5'));
    tabBtn.appendChild(createSigmaSvg('ets-tab-logo'));
    tabBadge = document.createElement('span');
    tabBadge.className = 'ets-tab-badge';
    tabBadge.hidden = true;
    tabBtn.appendChild(tabBadge);
    tabBtn.addEventListener('click', () => setOpen(!isOpen));

    const drawerWrap = document.createElement('div');
    drawerWrap.className = 'ets-drawer-wrap';

    const panel = document.createElement('aside');
    panel.id = 'ets-drawer-panel';
    panel.className = 'ets-panel';
    panel.setAttribute('aria-label', 'Exile Trade Sums settings');

    const header = document.createElement('div');
    header.className = 'ets-header';
    const brand = document.createElement('div');
    brand.className = 'ets-brand';
    brand.appendChild(createSigmaSvg('ets-tab-logo'));
    const hTitle = document.createElement('h2');
    hTitle.className = 'ets-title';
    hTitle.textContent = 'Exile Trade Sums';
    brand.appendChild(hTitle);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ets-icon-btn';
    closeBtn.setAttribute('aria-label', 'Collapse panel');
    closeBtn.title = 'Collapse (Esc)';
    closeBtn.appendChild(createChevronSvg('ets-tab-chevron', 'M6 3.5L10.5 8L6 12.5'));
    closeBtn.addEventListener('click', () => setOpen(false));
    header.appendChild(brand);
    header.appendChild(closeBtn);

    const body = document.createElement('div');
    body.className = 'ets-body';

    // Section 1: Display toggles
    const displaySec = document.createElement('section');
    displaySec.className = 'ets-section';
    const displayTitle = document.createElement('h3');
    displayTitle.className = 'ets-section-title';
    displayTitle.textContent = 'What to show';
    displaySec.appendChild(displayTitle);
    const togglesWrap = document.createElement('div');
    togglesWrap.className = 'ets-toggles';

    const tTotals = buildToggleRow('showTotals', 'Stat totals & open slots', 'Sums resists, life/mana, attributes, defences & open affixes');
    const tExt = buildToggleRow('showExtendedStats', 'Key single stats', 'Speed, rarity, regen, crit, +skills & similar mods');
    const tMerge = buildToggleRow('groupAllStats', 'Merge duplicate mods', 'Combines matching lines into one summed value');
    const tReq = buildToggleRow('showReqWarnings', 'Attribute warnings', 'Flags items above your max Str / Dex / Int');

    togglesWrap.appendChild(tTotals.label);
    togglesWrap.appendChild(tExt.label);
    togglesWrap.appendChild(tMerge.label);
    togglesWrap.appendChild(tReq.label);
    displaySec.appendChild(togglesWrap);

    // Section 2: Max attributes
    const attrSec = document.createElement('section');
    attrSec.className = 'ets-section';
    const attrTitle = document.createElement('h3');
    attrTitle.className = 'ets-section-title';
    attrTitle.textContent = 'Max attributes to equip';
    const attrHint = document.createElement('p');
    attrHint.className = 'ets-section-hint';
    attrHint.textContent = 'Leave empty to turn off warnings.';
    const attrGrid = document.createElement('div');
    attrGrid.className = 'ets-attr-grid';
    const fStr = buildAttrRow('maxStr', 'Strength', 'e.g. 45');
    const fDex = buildAttrRow('maxDex', 'Dexterity', 'e.g. 45');
    const fInt = buildAttrRow('maxInt', 'Intelligence', 'e.g. 45');
    attrGrid.appendChild(fStr.row);
    attrGrid.appendChild(fDex.row);
    attrGrid.appendChild(fInt.row);
    attrSec.appendChild(attrTitle);
    attrSec.appendChild(attrHint);
    attrSec.appendChild(attrGrid);

    // Section 3: Hidden stats
    const hiddenSec = document.createElement('section');
    hiddenSec.className = 'ets-section';
    const hiddenHead = document.createElement('div');
    hiddenHead.className = 'ets-hidden-head';
    const hiddenTitle = document.createElement('h3');
    hiddenTitle.className = 'ets-section-title';
    hiddenTitle.style.margin = '0';
    hiddenTitle.textContent = 'Hidden stats';
    showAllBtn = document.createElement('button');
    showAllBtn.type = 'button';
    showAllBtn.className = 'ets-link-btn';
    showAllBtn.hidden = true;
    showAllBtn.textContent = 'Restore all';
    showAllBtn.addEventListener('click', () => {
      clearSaveTimer();
      const next = readFromForm();
      next.hiddenStats = [];
      next.hiddenStatLabels = Object.create(null);
      next.temporarilyShowHidden = false;
      applyToForm(next);
      persistPrefs(next);
    });
    hiddenHead.appendChild(hiddenTitle);
    hiddenHead.appendChild(showAllBtn);

    const tPreview = buildToggleRow(
      'temporarilyShowHidden',
      'Show hidden (faded)',
      'Reveal hidden lines to restore with \u21BA',
      'ets-preview-toggle'
    );
    previewWrap = tPreview.label;
    previewWrap.hidden = true;

    hiddenListEl = document.createElement('div');
    hiddenListEl.className = 'ets-chip-list';

    hiddenSec.appendChild(hiddenHead);
    hiddenSec.appendChild(previewWrap);
    hiddenSec.appendChild(hiddenListEl);

    body.appendChild(displaySec);
    body.appendChild(attrSec);
    body.appendChild(hiddenSec);

    const footer = document.createElement('div');
    footer.className = 'ets-footer';
    resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'ets-reset-btn';
    resetBtn.textContent = 'Reset';
    resetBtn.addEventListener('click', () => {
      clearSaveTimer();
      const clean = normalizePrefs(DEFAULTS);
      applyToForm(clean);
      persistPrefs(clean);
    });
    statusEl = document.createElement('span');
    statusEl.className = 'ets-status';
    statusEl.setAttribute('aria-live', 'polite');
    footer.appendChild(resetBtn);
    footer.appendChild(statusEl);

    panel.appendChild(header);
    panel.appendChild(body);
    panel.appendChild(footer);
    drawerWrap.appendChild(panel);
    shellEl.appendChild(tabBtn);
    shellEl.appendChild(drawerWrap);
    shadow.appendChild(shellEl);

    fields = {
      maxStr: fStr.input,
      maxDex: fDex.input,
      maxInt: fInt.input,
      showTotals: tTotals.input,
      showExtendedStats: tExt.input,
      groupAllStats: tMerge.input,
      showReqWarnings: tReq.input,
      temporarilyShowHidden: tPreview.input,
    };

    Object.keys(fields).forEach((k) => {
      const el = fields[k];
      el.addEventListener('input', () => {
        if (k === 'maxStr' || k === 'maxDex' || k === 'maxInt') validateAttrInput(el, false);
        scheduleSave();
      });
      el.addEventListener('change', () => {
        if (k === 'maxStr' || k === 'maxDex' || k === 'maxInt') validateAttrInput(el, true);
        scheduleSave();
      });
    });
  }

  function loadInitialState() {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get([STORAGE_KEY, OPEN_STATE_KEY], (data) => {
          if (chrome.runtime && chrome.runtime.lastError) {
            applyToForm(DEFAULTS);
            setOpen(false, { persist: false });
            return;
          }
          const prefs = data && data[STORAGE_KEY] ? data[STORAGE_KEY] : DEFAULTS;
          applyToForm(prefs);
          setOpen(Boolean(data && data[OPEN_STATE_KEY] === true), { persist: false });
        });
        return;
      }
    } catch (_err) {
      // Ignore invalidated extension context.
    }
    applyToForm(DEFAULTS);
    setOpen(false, { persist: false });
  }

  function mount() {
    if (mountedHost || typeof document === 'undefined' || !document.body) return mountedHost;
    const existing = document.querySelector(`[${HOST_ATTR}="${HOST_VALUE}"]`);
    if (existing) existing.remove();

    mountedHost = document.createElement('div');
    mountedHost.setAttribute(HOST_ATTR, HOST_VALUE);
    mountedShadow = mountedHost.attachShadow({ mode: 'open' });
    buildDom(mountedShadow);
    document.body.appendChild(mountedHost);
    loadInitialState();

    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      storageListener = (changes, areaName) => {
        if (areaName !== 'local') return;
        if (changes[OPEN_STATE_KEY]) {
          setOpen(Boolean(changes[OPEN_STATE_KEY].newValue === true), { persist: false });
        }
        if (!changes[STORAGE_KEY]) return;
        const incoming = normalizePrefs(changes[STORAGE_KEY].newValue || DEFAULTS);
        const active = mountedShadow && mountedShadow.activeElement;
        const isEditingNumber = active && fields
          && (active === fields.maxStr || active === fields.maxDex || active === fields.maxInt);
        if (saveTimer || isEditingNumber) {
          currentPrefs.hiddenStats = incoming.hiddenStats;
          currentPrefs.hiddenStatLabels = incoming.hiddenStatLabels;
          if (incoming.hiddenStats.length === 0 && fields) {
            currentPrefs.temporarilyShowHidden = false;
            fields.temporarilyShowHidden.checked = false;
          }
          renderHiddenStats(currentPrefs);
          return;
        }
        applyToForm(incoming);
      };
      chrome.storage.onChanged.addListener(storageListener);
    }

    pagehideListener = flushPendingSave;
    visListener = () => {
      if (document.visibilityState === 'hidden') flushPendingSave();
    };
    keydownListener = (ev) => {
      if (ev.key === 'Escape' && isOpen) setOpen(false);
    };
    window.addEventListener('pagehide', pagehideListener);
    document.addEventListener('visibilitychange', visListener);
    document.addEventListener('keydown', keydownListener);
    return mountedHost;
  }

  function destroy() {
    clearSaveTimer();
    if (statusTimer) {
      clearTimeout(statusTimer);
      statusTimer = null;
    }
    if (storageListener && typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged && chrome.storage.onChanged.removeListener) {
      chrome.storage.onChanged.removeListener(storageListener);
    }
    if (pagehideListener) window.removeEventListener('pagehide', pagehideListener);
    if (visListener) document.removeEventListener('visibilitychange', visListener);
    if (keydownListener) document.removeEventListener('keydown', keydownListener);
    if (mountedHost) mountedHost.remove();
    mountedHost = null;
    mountedShadow = null;
    shellEl = null;
    tabBtn = null;
    tabBadge = null;
    fields = null;
    hiddenListEl = null;
    showAllBtn = null;
    previewWrap = null;
    resetBtn = null;
    statusEl = null;
    storageListener = null;
    pagehideListener = null;
    visListener = null;
    keydownListener = null;
    isOpen = false;
  }

  global.PoE2TTSidecard = {
    mount,
    destroy,
    setOpen,
    toggle: () => setOpen(!isOpen),
    isOpen: () => isOpen,
    getHost: () => mountedHost,
    getShadow: () => mountedShadow,
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', mount, { once: true });
    } else {
      mount();
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
