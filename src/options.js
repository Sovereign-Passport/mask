'use strict';

const $ = (id) => document.getElementById(id);

const ui = {
  avatar: $('optAvatar'),
  status: $('status'),
  maskEnabled: $('optMaskEnabled'),
  fields: Array.from(document.querySelectorAll('#optFields input[data-field]')),
  personaInputs: Array.from(document.querySelectorAll('#personaForm input[data-persona]')),
  newPersona: $('optNewPersona'),
  scannerEnabled: $('optScannerEnabled'),
  guardEnabled: $('optGuardEnabled'),
  autoRejectCookies: $('optAutoRejectCookies'),
  keywords: $('optKeywords'),
  keywordCount: $('keywordCount'),
  resetKeywords: $('optResetKeywords'),
  pausedList: $('pausedList'),
  pausedEmpty: $('pausedEmpty'),
  pauseRecent: $('pauseRecent'),
  pauseRecentHost: $('pauseRecentHost'),
  pauseRecentBtn: $('pauseRecentBtn'),
  pauseSiteInput: $('pauseSiteInput'),
  pauseSiteBtn: $('pauseSiteBtn'),
  resetAll: $('optResetAll'),
  accessPanel: $('accessPanel'),
  grantAccess: $('optGrantAccess'),
  version: $('version')
};

const HOST_ORIGINS = ['<all_urls>'];

let settings = null;
let statusTimer = 0;
let keywordTimer = 0;
let recentHost = '';

function setStatus(text, isError) {
  clearTimeout(statusTimer);
  ui.status.textContent = text;
  ui.status.hidden = !text;
  ui.status.classList.toggle('error', !!isError);
  if (text) {
    statusTimer = window.setTimeout(() => {
      ui.status.hidden = true;
      ui.status.textContent = '';
    }, 3200);
  }
}

async function sendUpdate(patch) {
  try {
    settings = await browser.runtime.sendMessage({ type: 'mask:updateSettings', patch });
    return settings;
  } catch (_) {
    setStatus('Could not save settings.', true);
    return null;
  }
}

function renderAvatar() {
  const p = settings.persona;
  const initials = `${(p.firstName || 'M').charAt(0)}${(p.lastName || '').charAt(0)}`.toUpperCase() || 'M';
  ui.avatar.textContent = initials;
}

function renderToggles() {
  ui.maskEnabled.checked = settings.maskEnabled;
  ui.scannerEnabled.checked = settings.scannerEnabled;
  ui.guardEnabled.checked = settings.guardEnabled;
  ui.autoRejectCookies.checked = settings.autoRejectCookies;
}

function renderFieldState() {
  for (const input of ui.fields) {
    const group = input.dataset.field;
    input.checked = settings.fields[group] === true;
    input.disabled = !settings.maskEnabled;
  }
}

function renderPersonaInputs() {
  for (const input of ui.personaInputs) {
    const key = input.dataset.persona;
    input.value = settings.persona[key] || '';
  }
}

function renderKeywords() {
  ui.keywords.value = settings.keywords.join('\n');
  updateKeywordCount();
}

function updateKeywordCount() {
  const count = ui.keywords.value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .length;
  ui.keywordCount.textContent = `(${count} phrase${count === 1 ? '' : 's'})`;
}

function renderRecent() {
  if (!recentHost) {
    ui.pauseRecent.hidden = true;
    return;
  }

  const isPaused = settings.pausedSites.includes(recentHost);
  ui.pauseRecent.hidden = false;
  ui.pauseRecentHost.textContent = recentHost;
  ui.pauseRecentHost.title = recentHost;
  ui.pauseRecentBtn.textContent = isPaused ? 'Resume this site' : 'Pause this site';
  ui.pauseRecentBtn.title = isPaused
    ? `Resume Mask on ${recentHost}`
    : `Pause Mask on ${recentHost}`;
}

async function setSitePaused(site, shouldPause) {
  const next = new Set(settings.pausedSites);
  if (shouldPause) next.add(site);
  else next.delete(site);

  const saved = await sendUpdate({ pausedSites: [...next] });
  if (!saved) return false;

  renderPaused();
  renderRecent();
  setStatus(
    shouldPause
      ? `Paused on ${site}. Reload open tabs to apply.`
      : `Resumed on ${site}. Reload open tabs to apply.`
  );
  return true;
}

function renderPaused() {
  ui.pausedList.replaceChildren();
  ui.pausedEmpty.hidden = settings.pausedSites.length > 0;

  for (const site of settings.pausedSites) {
    const row = document.createElement('div');
    row.className = 'paused-row';

    const name = document.createElement('span');
    name.textContent = site;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn small';
    button.textContent = 'Resume';
    button.addEventListener('click', () => {
      void setSitePaused(site, false);
    });

    row.append(name, button);
    ui.pausedList.append(row);
  }
}

function renderAll() {
  renderAvatar();
  renderToggles();
  renderFieldState();
  renderPersonaInputs();
  renderKeywords();
  renderPaused();
  renderRecent();
}

async function refreshAccess() {
  try {
    const granted = await browser.permissions.contains({ origins: HOST_ORIGINS });
    ui.accessPanel.hidden = !!granted;
  } catch (_) {
    ui.accessPanel.hidden = false;
  }
}

async function refreshRecentSite() {
  recentHost = '';

  try {
    const granted = await browser.permissions.contains({ origins: HOST_ORIGINS });
    if (!granted) {
      renderRecent();
      return;
    }

    const tabs = await browser.tabs.query({});
    recentHost = MaskLib.recentSiteFromTabs(tabs);
  } catch (_) {
    recentHost = '';
  }

  renderRecent();
}

async function saveKeywordsNow() {
  clearTimeout(keywordTimer);
  const keywords = ui.keywords.value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const saved = await sendUpdate({ keywords });
  updateKeywordCount();
  if (saved) setStatus('Saved.');
}

async function pauseEnteredSite() {
  const site = MaskLib.normalizeSite(ui.pauseSiteInput.value);
  if (!site) {
    setStatus('Enter a site like example.com.', true);
    ui.pauseSiteInput.focus();
    return;
  }

  if (settings.pausedSites.includes(site)) {
    setStatus(`${site} is already paused.`);
    return;
  }

  const saved = await setSitePaused(site, true);
  if (saved) ui.pauseSiteInput.value = '';
}

function bindEvents() {
  ui.maskEnabled.addEventListener('change', async () => {
    const saved = await sendUpdate({ maskEnabled: ui.maskEnabled.checked });
    if (saved) {
      renderFieldState();
      setStatus('Saved.');
    }
  });

  ui.fields.forEach((input) => {
    input.addEventListener('change', async () => {
      const saved = await sendUpdate({ fields: { [input.dataset.field]: input.checked } });
      if (saved) setStatus('Saved.');
    });
  });

  ui.personaInputs.forEach((input) => {
    input.addEventListener('change', async () => {
      const key = input.dataset.persona;
      const value = input.value.trim();
      if (!value) {
        input.value = settings.persona[key] || '';
        setStatus('Persona fields cannot be empty.', true);
        return;
      }
      const saved = await sendUpdate({ persona: { [key]: value } });
      if (saved) {
        renderAvatar();
        setStatus('Saved.');
      }
    });
  });

  ui.newPersona.addEventListener('click', async () => {
    const saved = await sendUpdate({ persona: MaskLib.generatePersona() });
    if (saved) {
      renderPersonaInputs();
      renderAvatar();
      setStatus('New stand-in persona generated.');
    }
  });

  ui.scannerEnabled.addEventListener('change', async () => {
    const saved = await sendUpdate({ scannerEnabled: ui.scannerEnabled.checked });
    if (saved) setStatus('Saved.');
  });

  ui.guardEnabled.addEventListener('change', async () => {
    const saved = await sendUpdate({ guardEnabled: ui.guardEnabled.checked });
    if (saved) setStatus('Saved.');
  });

  ui.autoRejectCookies.addEventListener('change', async () => {
    const saved = await sendUpdate({ autoRejectCookies: ui.autoRejectCookies.checked });
    if (saved) setStatus('Saved.');
  });

  ui.keywords.addEventListener('input', () => {
    updateKeywordCount();
    clearTimeout(keywordTimer);
    keywordTimer = window.setTimeout(() => {
      void saveKeywordsNow();
    }, 600);
  });

  ui.keywords.addEventListener('change', () => {
    void saveKeywordsNow();
  });

  ui.resetKeywords.addEventListener('click', async () => {
    ui.keywords.value = MaskLib.defaultKeywords().join('\n');
    updateKeywordCount();
    await saveKeywordsNow();
  });

  ui.pauseRecentBtn.addEventListener('click', () => {
    if (!recentHost) return;
    const isPaused = settings.pausedSites.includes(recentHost);
    void setSitePaused(recentHost, !isPaused);
  });

  ui.pauseSiteBtn.addEventListener('click', () => {
    void pauseEnteredSite();
  });

  ui.pauseSiteInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    void pauseEnteredSite();
  });

  ui.resetAll.addEventListener('click', async () => {
    if (!window.confirm('Reset all Mask settings to defaults?')) return;
    const saved = await sendUpdate(MaskLib.defaultSettings());
    if (saved) {
      renderAll();
      setStatus('All settings reset.');
    }
  });

  ui.grantAccess.addEventListener('click', async () => {
    let granted = false;
    try {
      granted = await browser.permissions.request({ origins: HOST_ORIGINS });
    } catch (_) {
      setStatus('Firefox could not open the permission prompt.', true);
      return;
    }

    if (granted) {
      ui.accessPanel.hidden = true;
      setStatus('Site access granted. Reload the page you were testing.');
      void refreshRecentSite();
    } else {
      setStatus('Permission was not granted.', true);
    }
  });
}

async function init() {
  ui.version.textContent = browser.runtime.getManifest().version;

  try {
    settings = await browser.runtime.sendMessage({ type: 'mask:getSettings' });
    bindEvents();
    renderAll();
    void refreshAccess();
    void refreshRecentSite();
  } catch (_) {
    setStatus('Could not load Mask settings.', true);
  }
}

init();
