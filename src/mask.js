(() => {
  'use strict';

  if (window.__maskContentInstalled) return;
  window.__maskContentInstalled = true;

  const Lib = globalThis.MaskLib;
  if (!Lib) return;

  const state = {
    settings: null,
    topHost: '',
    paused: false,
    engineStarted: false,
    observer: null,
    fillTimer: 0,
    scanTimer: 0,
    intervalId: 0,
    edited: new WeakSet(),
    filledValues: new WeakMap(),
    originalOutline: new WeakMap(),
    hidden: new Map(),
    rejectClicked: new WeakSet(),
    lastInteraction: 0,
    stats: { mask: 0, zap: 0, popup: 0 }
  };

  const CANDIDATE_SELECTOR = [
    'dialog',
    '[role="dialog"]',
    '[role="alertdialog"]',
    '[aria-modal="true"]',
    '[id*="cookie" i]',
    '[class*="cookie" i]',
    '[id*="consent" i]',
    '[class*="consent" i]',
    '[id*="gdpr" i]',
    '[class*="gdpr" i]',
    '[id*="ccpa" i]',
    '[class*="ccpa" i]',
    '[id*="popup" i]',
    '[class*="popup" i]',
    '[id*="modal" i]',
    '[class*="modal" i]',
    '[id*="overlay" i]',
    '[class*="overlay" i]',
    '[id*="lightbox" i]',
    '[class*="lightbox" i]',
    '[id*="newsletter" i]',
    '[class*="newsletter" i]',
    '[id*="subscribe" i]',
    '[class*="subscribe" i]',
    '[id*="notification" i]',
    '[class*="notification" i]',
    '[id*="push" i]',
    '[class*="push" i]',
    '[id*="interstitial" i]',
    '[class*="interstitial" i]',
    '[id*="popunder" i]',
    '[class*="popunder" i]'
  ].join(',');

  function send(message) {
    try {
      return browser.runtime.sendMessage(message).catch(() => null);
    } catch (_) {
      return Promise.resolve(null);
    }
  }

  function count(kind) {
    if (!(kind in state.stats)) return;
    state.stats[kind] += 1;
    void send({ type: 'mask:event', kind });
  }

  function guardEnabled() {
    return !!(state.settings && !state.paused && state.settings.guardEnabled);
  }

  function postGuard(enabled) {
    try {
      window.postMessage({ __maskGuardSet: true, enabled: !!enabled }, '*');
    } catch (_) {}
  }

  function onWindowMessage(event) {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || typeof data !== 'object') return;

    if (data.__maskGuardReady === true) {
      postGuard(guardEnabled());
      return;
    }

    if (data.__maskGuardReport === 'blocked') {
      count('popup');
    }
  }

  function applySettings(next) {
    const previous = state.settings;
    const wasPaused = state.paused;

    state.settings = next;
    state.paused = next.pausedSites.includes(state.topHost);
    postGuard(guardEnabled());

    if (state.paused) {
      if (!wasPaused) {
        clearMaskedFields();
        restoreZapped();
      }
      stopEngine();
      return;
    }

    if (previous && previous.maskEnabled && !next.maskEnabled) clearMaskedFields();
    if (previous && previous.scannerEnabled && !next.scannerEnabled) restoreZapped();

    if (!next.maskEnabled && !next.scannerEnabled) {
      stopEngine();
      return;
    }

    startEngine();

    if (next.maskEnabled) scheduleFill(previous ? 250 : 700);
    if (next.scannerEnabled) scheduleScan(previous ? 250 : 900);
  }

  function startEngine() {
    if (state.engineStarted) return;
    if (!document.documentElement) {
      document.addEventListener('DOMContentLoaded', startEngine, { once: true });
      return;
    }

    state.engineStarted = true;
    state.observer = new MutationObserver(onMutations);
    state.observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'hidden', 'open', 'aria-hidden']
    });

    state.intervalId = window.setInterval(() => {
      if (document.hidden || !state.settings || state.paused) return;
      if (state.settings.maskEnabled) fillAll();
      if (state.settings.scannerEnabled) scan();
    }, 2500);

    const onReady = () => {
      if (!state.settings || state.paused) return;
      if (state.settings.maskEnabled) scheduleFill(400);
      if (state.settings.scannerEnabled) scheduleScan(600);
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', onReady, { once: true });
    } else {
      onReady();
    }
  }

  function stopEngine() {
    if (state.observer) {
      state.observer.disconnect();
      state.observer = null;
    }
    if (state.intervalId) {
      clearInterval(state.intervalId);
      state.intervalId = 0;
    }
    if (state.fillTimer) {
      clearTimeout(state.fillTimer);
      state.fillTimer = 0;
    }
    if (state.scanTimer) {
      clearTimeout(state.scanTimer);
      state.scanTimer = 0;
    }
    state.engineStarted = false;
  }

  function onMutations(mutations) {
    if (!state.settings || state.paused) return;

    let relevant = false;
    for (const mutation of mutations) {
      if (mutation.type === 'attributes') {
        const target = mutation.target;
        if (!(target instanceof Element)) continue;
        if (
          target === document.body ||
          target === document.documentElement ||
          target.matches(CANDIDATE_SELECTOR) ||
          target.closest(CANDIDATE_SELECTOR)
        ) {
          relevant = true;
          break;
        }
      } else {
        relevant = true;
        break;
      }
    }
    if (!relevant) return;

    if (state.settings.maskEnabled) scheduleFill();
    if (state.settings.scannerEnabled) scheduleScan();
  }

  function scheduleFill(delay = 350) {
    if (state.fillTimer) return;
    state.fillTimer = window.setTimeout(() => {
      state.fillTimer = 0;
      if (state.settings && !state.paused && state.settings.maskEnabled) fillAll();
    }, delay);
  }

  function scheduleScan(delay = 450) {
    if (state.scanTimer) return;
    state.scanTimer = window.setTimeout(() => {
      state.scanTimer = 0;
      if (state.settings && !state.paused && state.settings.scannerEnabled) scan();
    }, delay);
  }

  function markInteraction(event) {
    if (event && event.isTrusted) state.lastInteraction = Date.now();
  }

  function isFirefoxAutofilled(el) {
    try {
      if (el.matches(':autofill') || el.matches(':-moz-autofill')) return true;
    } catch (_) {}
    return false;
  }

  function isUsable(el) {
    if (el.hidden) return false;
    if (el.getAttribute('aria-hidden') === 'true') return false;
    if (el.closest('[hidden], [aria-hidden="true"]')) return false;

    if (typeof el.checkVisibility === 'function') {
      try {
        if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
      } catch (_) {}
    }

    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') return false;
    if (Number(style.opacity) === 0) return false;

    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return false;
    if (rect.right <= 0 || rect.bottom <= 0) return false;
    if (rect.left > window.innerWidth * 4) return false;
    return true;
  }

  function isVisible(el) {
    if (!(el instanceof Element) || !el.isConnected) return false;
    if (el.hidden) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') return false;
    if (Number(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    return rect.width >= 2 && rect.height >= 2;
  }

  function labelTextFor(el) {
    const bits = [];
    if (el.labels && el.labels.length) {
      for (const label of el.labels) bits.push(label.innerText || label.textContent || '');
    }
    const labelledBy = el.getAttribute('aria-labelledby');
    if (labelledBy) {
      for (const id of labelledBy.split(/\s+/)) {
        const node = document.getElementById(id);
        if (node) bits.push(node.innerText || node.textContent || '');
      }
    }
    return bits.join(' ').replace(/\s+/g, ' ').trim().slice(0, 300);
  }

  function buildDescriptor(el) {
    let type = 'text';
    if (el instanceof HTMLSelectElement) {
      type = el.multiple ? 'select-multiple' : 'select-one';
    } else if (el instanceof HTMLTextAreaElement) {
      type = 'textarea';
    } else {
      type = el.type || 'text';
    }

    return {
      type,
      name: el.getAttribute('name') || '',
      id: el.id || '',
      placeholder: el.getAttribute('placeholder') || '',
      ariaLabel: el.getAttribute('aria-label') || '',
      autocomplete: el.getAttribute('autocomplete') || '',
      label: labelTextFor(el),
      title: el.getAttribute('title') || '',
      role: el.getAttribute('role') || ''
    };
  }

  function hasPaymentFields(scope) {
    try {
      return !!scope.querySelector(
        'input[autocomplete^="cc-"], ' +
        'input[name*="card" i], input[name*="cvv" i], input[name*="cvc" i], input[name*="expir" i], ' +
        'input[id*="card" i], input[id*="cvv" i], input[id*="cvc" i], input[id*="expir" i]'
      );
    } catch (_) {
      return false;
    }
  }

  function inSensitiveForm(el) {
    const form = el.form || el.closest('form');
    if (!form) return false;
    try {
      if (form.querySelector('input[type="password"]')) return true;
    } catch (_) {}
    return hasPaymentFields(form);
  }

  function setNativeValue(el, value) {
    const proto = el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor && descriptor.set) descriptor.set.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function markMasked(el, key, value) {
    state.filledValues.set(el, value);
    state.originalOutline.set(el, {
      outline: el.style.getPropertyValue('outline'),
      outlinePriority: el.style.getPropertyPriority('outline'),
      offset: el.style.getPropertyValue('outline-offset'),
      offsetPriority: el.style.getPropertyPriority('outline-offset')
    });
    el.dataset.spidMask = key;
    el.style.setProperty('outline', '1px dashed rgba(139, 92, 246, 0.9)', 'important');
    el.style.setProperty('outline-offset', '1px', 'important');
  }

  function removeMaskMark(el) {
    if (!el.dataset) return;
    delete el.dataset.spidMask;
    state.filledValues.delete(el);
    const original = state.originalOutline.get(el);
    if (!original) return;
    if (original.outline) el.style.setProperty('outline', original.outline, original.outlinePriority);
    else el.style.removeProperty('outline');
    if (original.offset) el.style.setProperty('outline-offset', original.offset, original.offsetPriority);
    else el.style.removeProperty('outline-offset');
    state.originalOutline.delete(el);
  }

  function fillSelect(el, key) {
    if (el.multiple) return false;
    const wanted = Lib.valueForField(key, state.settings.persona).toLowerCase();
    if (!wanted) return false;

    let match = null;
    for (const option of el.options) {
      if (option.disabled) continue;
      const text = (option.textContent || '').trim().toLowerCase();
      const value = (option.value || '').trim().toLowerCase();
      if (text === wanted || value === wanted) {
        match = option;
        break;
      }
    }
    if (!match) return false;

    const descriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    if (descriptor && descriptor.set) descriptor.set.call(el, match.value);
    else el.value = match.value;

    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    markMasked(el, key, el.value);
    count('mask');
    return true;
  }

  function tryFill(el) {
    if (!state.settings || state.paused || !state.settings.maskEnabled) return false;
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) return false;
    if (el.disabled || el.readOnly) return false;
    if (el.dataset.spidMask || el.dataset.spidUserEdited === '1' || state.edited.has(el)) return false;
    if (el instanceof HTMLInputElement && (el.type === 'hidden' || el.type === 'password')) return false;
    if (isFirefoxAutofilled(el)) return false;
    if (!isUsable(el)) return false;
    if (inSensitiveForm(el)) return false;
    if (el.value && el.value.trim()) return false;

    const key = Lib.classifyField(buildDescriptor(el));
    if (!key) return false;
    if (!Lib.isFieldEnabled(state.settings, key)) return false;

    if (el instanceof HTMLSelectElement) return fillSelect(el, key);

    const value = Lib.valueForField(key, state.settings.persona);
    if (!value) return false;

    setNativeValue(el, value);
    markMasked(el, key, value);
    count('mask');
    return true;
  }

  function fillAll(root) {
    if (!state.settings || state.paused || !state.settings.maskEnabled) return 0;
    if (!document.documentElement) return 0;

    const scope = root && typeof root.querySelectorAll === 'function' ? root : document;
    let nodes;
    try {
      nodes = scope.querySelectorAll('input, textarea, select');
    } catch (_) {
      return 0;
    }

    let examined = 0;
    let filled = 0;

    for (const el of nodes) {
      if (examined >= 400) break;
      examined += 1;
      if (!(el instanceof HTMLElement)) continue;

      if (el.dataset.spidMask) {
        const standIn = state.filledValues.get(el);
        if (standIn !== undefined && el.value !== standIn) {
          state.edited.add(el);
          el.dataset.spidUserEdited = '1';
          removeMaskMark(el);
        }
        continue;
      }

      if (state.edited.has(el) || el.dataset.spidUserEdited === '1') continue;
      if (tryFill(el)) filled += 1;
    }

    return filled;
  }

  function clearMaskedFields() {
    let nodes = [];
    try {
      nodes = document.querySelectorAll('[data-spid-mask]');
    } catch (_) {
      return;
    }

    for (const el of nodes) {
      if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) {
        removeMaskMark(el);
        continue;
      }

      const standIn = state.filledValues.get(el);
      if (!state.edited.has(el) && (standIn === undefined || el.value === standIn)) {
        if (el instanceof HTMLSelectElement) {
          try {
            el.selectedIndex = 0;
            el.dispatchEvent(new Event('change', { bubbles: true }));
          } catch (_) {}
        } else {
          setNativeValue(el, '');
        }
      }
      removeMaskMark(el);
    }
  }

  function onBeforeInput(event) {
    if (!event.isTrusted) return;
    const el = event.target;
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) return;
    if (!el.dataset || !el.dataset.spidMask) return;

    state.edited.add(el);
    el.dataset.spidUserEdited = '1';

    if (el instanceof HTMLSelectElement) {
      removeMaskMark(el);
      return;
    }

    const standIn = state.filledValues.get(el);
    if (standIn === undefined || el.value === standIn) {
      setNativeValue(el, '');
    }
    removeMaskMark(el);
  }

  function onTrustedEdit(event) {
    if (!event.isTrusted) return;
    const el = event.target;
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) return;
    if (!el.dataset || !el.dataset.spidMask) return;

    state.edited.add(el);
    el.dataset.spidUserEdited = '1';
    removeMaskMark(el);
  }

  function onFocusIn(event) {
    if (!state.settings || state.paused || !state.settings.maskEnabled) return;
    const el = event.target;
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) return;
    if (!(el instanceof HTMLSelectElement) && el.type === 'password') return;
    tryFill(el);
  }

  function overlayText(el) {
    const bits = [];
    const text = (el.innerText || el.textContent || '').trim();
    if (text) bits.push(text.slice(0, 4000));
    const aria = el.getAttribute('aria-label');
    if (aria) bits.push(aria);
    if (el.shadowRoot) {
      const shadowText = (el.shadowRoot.textContent || '').trim();
      if (shadowText) bits.push(shadowText.slice(0, 2000));
    }
    try {
      const controls = el.querySelectorAll('button, [role="button"], a, input[type="button"], input[type="submit"]');
      for (const control of controls) {
        const label = control.innerText || control.textContent || control.value || control.getAttribute('aria-label') || '';
        if (label) bits.push(label);
      }
    } catch (_) {}
    return bits.join(' ').replace(/\s+/g, ' ').slice(0, 5000);
  }

  function isOverlayLike(el) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'dialog') return true;
    const role = (el.getAttribute('role') || '').toLowerCase();
    if (role === 'dialog' || role === 'alertdialog') return true;
    if (el.getAttribute('aria-modal') === 'true') return true;

    const style = window.getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    if (style.position === 'fixed' || style.position === 'sticky') {
      return rect.width >= 120 && rect.height >= 30;
    }
    if (style.position === 'absolute') {
      const zIndex = Number.parseInt(style.zIndex, 10);
      if (Number.isFinite(zIndex) && zIndex >= 1000 && rect.width >= 200 && rect.height >= 100) return true;
    }
    return false;
  }

  function findRejectControl(el) {
    let nodes = [];
    try {
      nodes = el.querySelectorAll('button, [role="button"], a, input[type="button"], input[type="submit"]');
    } catch (_) {
      return null;
    }

    for (const node of nodes) {
      const label = (node.innerText || node.textContent || node.value || node.getAttribute('aria-label') || node.getAttribute('title') || '').trim();
      if (!label || !Lib.isRejectLabel(label)) continue;
      if (node.disabled || !isVisible(node)) continue;
      return node;
    }
    return null;
  }

  function unlockScroll() {
    for (const node of [document.documentElement, document.body]) {
      if (!node) continue;
      if (node.style.getPropertyValue('overflow') === 'hidden') {
        node.style.removeProperty('overflow');
        node.style.removeProperty('overflow-y');
      }
    }
    if (document.body) {
      for (const cls of ['modal-open', 'no-scroll', 'noscroll', 'overflow-hidden', 'scroll-lock', 'body-scroll-lock']) {
        document.body.classList.remove(cls);
      }
    }
  }

  function hideOverlay(el) {
    const already = el.dataset.spidZapped === '1';
    if (!already) {
      state.hidden.set(el, {
        display: el.style.getPropertyValue('display'),
        priority: el.style.getPropertyPriority('display')
      });
    }
    el.style.setProperty('display', 'none', 'important');
    el.dataset.spidZapped = '1';
    if (!already) count('zap');
    unlockScroll();
  }

  function restoreZapped() {
    for (const [el, original] of state.hidden) {
      if (!el.isConnected) continue;
      if (original.display) el.style.setProperty('display', original.display, original.priority);
      else el.style.removeProperty('display');
      delete el.dataset.spidZapped;
    }
    state.hidden.clear();
  }

  function examineOverlay(el) {
    if (!(el instanceof Element)) return;
    if (el === document.documentElement || el === document.body) return;
    if (el.matches('html, body, main, article')) return;

    if (el.parentElement && el.parentElement.closest('[data-spid-zapped]')) return;
    if (el.dataset.spidZapped === '1' && !isVisible(el)) return;

    if (!isOverlayLike(el)) return;
    if (!isVisible(el)) return;

    const active = document.activeElement;
    if (
      active && active !== document.body && el.contains(active) &&
      (Date.now() - state.lastInteraction) < 4000
    ) {
      return;
    }

    if (el.querySelector('main, article')) return;
    if (el.querySelectorAll('p').length > 10) return;
    if (el.querySelector('input[type="password"]')) return;
    if (hasPaymentFields(el)) return;

    const text = overlayText(el);
    const keyword = Lib.findKeyword(text, state.settings.keywords);
    if (!keyword) return;

    let controls = [];
    try {
      controls = el.querySelectorAll('button, [role="button"], a, input[type="button"], input[type="submit"], input[type="email"], input[type="text"]');
    } catch (_) {}
    if (!controls.length && text.length < 40) return;

    if (state.settings.maskEnabled) fillAll(el);

    if (state.settings.autoRejectCookies) {
      const reject = findRejectControl(el);
      if (reject && !state.rejectClicked.has(reject)) {
        state.rejectClicked.add(reject);
        try {
          reject.click();
        } catch (_) {}
      }
    }

    hideOverlay(el);
  }

  function scan() {
    if (!state.settings || state.paused || !state.settings.scannerEnabled) return;
    let candidates;
    try {
      candidates = document.querySelectorAll(CANDIDATE_SELECTOR);
    } catch (_) {
      return;
    }

    let examined = 0;
    for (const el of candidates) {
      if (examined >= 80) break;
      examined += 1;
      examineOverlay(el);
    }
  }

  async function init() {
    let context = await send({ type: 'mask:getContext' });

    if (!context || !context.settings) {
      try {
        const stored = await browser.storage.local.get('settings');
        context = {
          settings: Lib.mergeSettings(stored.settings),
          topHost: Lib.siteFromUrl(location.href) || location.hostname || ''
        };
      } catch (_) {
        return;
      }
    }

    const fallbackHost = Lib.siteFromUrl(location.href) ||
      (location.protocol === 'file:' ? 'file' : '') ||
      location.hostname || '';
    state.topHost = context.topHost || fallbackHost;

    document.addEventListener('beforeinput', onBeforeInput, true);
    document.addEventListener('input', onTrustedEdit, true);
    document.addEventListener('change', onTrustedEdit, true);
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('pointerdown', markInteraction, true);
    document.addEventListener('keydown', markInteraction, true);
    window.addEventListener('message', onWindowMessage, false);

    try {
      browser.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local' || !changes.settings) return;
        applySettings(Lib.mergeSettings(changes.settings.newValue));
      });
    } catch (_) {}

    applySettings(context.settings);
  }

  init();
})();
