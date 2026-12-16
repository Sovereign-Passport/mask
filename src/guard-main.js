(() => {
  'use strict';

  if (window.__maskGuardInstalled) return;
  window.__maskGuardInstalled = true;

  const GESTURE_WINDOW_MS = 2000;
  let enabled = true;
  let lastGestureAt = 0;
  let openedForGesture = false;

  function markGesture(event) {
    if (!event || !event.isTrusted) return;
    lastGestureAt = Date.now();
    openedForGesture = false;
  }

  window.addEventListener('pointerdown', markGesture, true);
  window.addEventListener('keydown', (event) => {
    if (!event || !event.isTrusted) return;
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
      markGesture(event);
    }
  }, true);

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.__maskGuardSet !== true) return;
    enabled = data.enabled !== false;
  });

  const nativeOpen = window.open;
  if (typeof nativeOpen === 'function') {
    window.open = function (...args) {
      const freshGesture = (Date.now() - lastGestureAt) < GESTURE_WINDOW_MS && !openedForGesture;
      if (!enabled || freshGesture) {
        if (enabled && freshGesture) openedForGesture = true;
        return nativeOpen.apply(window, args);
      }

      try {
        window.postMessage({ __maskGuardReport: 'blocked', at: Date.now() }, '*');
      } catch (_) {}

      return null;
    };
  }

  try {
    window.postMessage({ __maskGuardReady: true }, '*');
  } catch (_) {}
})();
