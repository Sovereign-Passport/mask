'use strict';

const SETTINGS_KEY = 'settings';
const STAT_KEYS = ['mask', 'zap', 'popup'];
const HOST_ORIGINS = ['<all_urls>'];

let settingsPromise = null;
const tabStats = new Map();

async function hasHostAccess() {
  try {
    return await browser.permissions.contains({ origins: HOST_ORIGINS });
  } catch (_) {
    return false;
  }
}

function openOnboarding() {
  try {
    browser.tabs.create({ url: browser.runtime.getURL('src/onboarding.html') }).catch(() => {});
  } catch (_) {}
}

async function openOnboardingIfNeeded(details) {
  if (!details || (details.reason !== 'install' && details.reason !== 'update')) return;
  if (await hasHostAccess()) return;
  openOnboarding();
}

function emptyStats() {
  return { mask: 0, zap: 0, popup: 0 };
}

async function loadSettings() {
  const stored = await browser.storage.local.get(SETTINGS_KEY);
  const raw = stored[SETTINGS_KEY];
  const merged = MaskLib.mergeSettings(raw);
  if (!raw) {
    await browser.storage.local.set({ [SETTINGS_KEY]: merged });
  }
  return merged;
}

function getSettings() {
  if (!settingsPromise) {
    settingsPromise = loadSettings().catch((error) => {
      settingsPromise = null;
      throw error;
    });
  }
  return settingsPromise;
}

async function updateSettings(patch) {
  const current = await getSettings();
  const safePatch = patch && typeof patch === 'object' ? patch : {};
  const mergedInput = {
    ...current,
    ...safePatch,
    fields: {
      ...current.fields,
      ...(safePatch.fields && typeof safePatch.fields === 'object' ? safePatch.fields : {})
    },
    persona: {
      ...current.persona,
      ...(safePatch.persona && typeof safePatch.persona === 'object' ? safePatch.persona : {})
    },
    keywords: Array.isArray(safePatch.keywords) ? safePatch.keywords : current.keywords,
    pausedSites: Array.isArray(safePatch.pausedSites) ? safePatch.pausedSites : current.pausedSites
  };
  const next = MaskLib.mergeSettings(mergedInput);
  await browser.storage.local.set({ [SETTINGS_KEY]: next });
  settingsPromise = Promise.resolve(next);
  return next;
}

function statsFor(tabId) {
  const stats = tabStats.get(tabId);
  return stats ? { ...stats } : emptyStats();
}

function updateBadge(tabId) {
  if (typeof tabId !== 'number') return;
  const stats = statsFor(tabId);
  const total = stats.mask + stats.zap + stats.popup;
  const text = total > 99 ? '99+' : (total ? String(total) : '');
  const title = total
    ? `Mask — ${stats.mask} fields masked · ${stats.zap} popups neutralized · ${stats.popup} scripted popups blocked`
    : 'Mask — stand-in persona & popup filter';

  try {
    browser.action.setBadgeText({ tabId, text }).catch(() => {});
    browser.action.setTitle({ tabId, title }).catch(() => {});
  } catch (_) {}
}

function broadcastStats(tabId) {
  if (typeof tabId !== 'number') return;
  try {
    browser.runtime.sendMessage({
      type: 'mask:statsChanged',
      tabId,
      stats: statsFor(tabId)
    }).catch(() => {});
  } catch (_) {}
}

function topHostFromSender(sender) {
  try {
    if (sender && sender.tab && sender.tab.url) {
      return MaskLib.siteFromUrl(sender.tab.url);
    }
  } catch (_) {}
  return '';
}

browser.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes[SETTINGS_KEY]) return;
  settingsPromise = Promise.resolve(MaskLib.mergeSettings(changes[SETTINGS_KEY].newValue));
});

browser.runtime.onInstalled.addListener((details) => {
  settingsPromise = null;
  getSettings().catch(() => {});
  void openOnboardingIfNeeded(details);
});

browser.runtime.onStartup.addListener(() => {
  settingsPromise = null;
  getSettings().catch(() => {});
});

browser.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'loading') {
    tabStats.delete(tabId);
    updateBadge(tabId);
  }
});

browser.tabs.onRemoved.addListener((tabId) => {
  tabStats.delete(tabId);
});

browser.runtime.onMessage.addListener((message, sender) => {
  if (!message || typeof message.type !== 'string') return undefined;

  switch (message.type) {
    case 'mask:getSettings':
      return getSettings();

    case 'mask:getContext':
      return getSettings().then((settings) => ({
        settings,
        topHost: topHostFromSender(sender)
      }));

    case 'mask:updateSettings':
      return updateSettings(message.patch);

    case 'mask:getStats': {
      const tabId = typeof message.tabId === 'number'
        ? message.tabId
        : (sender && sender.tab ? sender.tab.id : undefined);
      return statsFor(tabId);
    }

    case 'mask:clearStats': {
      const tabId = typeof message.tabId === 'number'
        ? message.tabId
        : (sender && sender.tab ? sender.tab.id : undefined);
      if (typeof tabId === 'number') {
        tabStats.delete(tabId);
        updateBadge(tabId);
        broadcastStats(tabId);
      }
      return { ok: true };
    }

    case 'mask:event': {
      const tabId = sender && sender.tab ? sender.tab.id : undefined;
      const kind = message.kind;
      if (typeof tabId === 'number' && STAT_KEYS.includes(kind)) {
        const stats = statsFor(tabId);
        stats[kind] += 1;
        tabStats.set(tabId, stats);
        updateBadge(tabId);
        broadcastStats(tabId);
      }
      return { ok: true };
    }

    default:
      return undefined;
  }
});

try {
  browser.action.setBadgeBackgroundColor({ color: '#6d28d9' }).catch(() => {});
} catch (_) {}

getSettings().catch(() => {});
