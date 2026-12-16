'use strict';

const $ = (id) => document.getElementById(id);

const ui = {
  avatar: $('avatar'),
  siteName: $('siteName'),
  pauseBtn: $('pauseBtn'),
  pausedNote: $('pausedNote'),
  maskEnabled: $('maskEnabled'),
  fieldSet: $('fieldSet'),
  fieldInputs: Array.from(document.querySelectorAll('input[data-field]')),
  personaList: $('personaList'),
  personaCard: $('personaCard'),
  newPersona: $('newPersona'),
  scannerEnabled: $('scannerEnabled'),
  guardEnabled: $('guardEnabled'),
  autoRejectCookies: $('autoRejectCookies'),
  stats: $('stats'),
  accessPanel: $('accessPanel'),
  grantAccessBtn: $('grantAccessBtn'),
  status: $('status'),
  optionsBtn: $('optionsBtn'),
  version: $('version')
};

const HOST_ORIGINS = ['<all_urls>'];

let settings = null;
let currentTab = null;
let host = '';
let paused = false;
let statusTimer = 0;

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

async function update(patch, successMessage) {
  try {
    settings = await browser.runtime.sendMessage({ type: 'mask:updateSettings', patch });
    renderAll();
    if (successMessage) setStatus(successMessage);
    return settings;
  } catch (_) {
    setStatus('Could not save settings.', true);
    return settings;
  }
}

function renderToggles() {
  ui.maskEnabled.checked = settings.maskEnabled;
  ui.scannerEnabled.checked = settings.scannerEnabled;
  ui.guardEnabled.checked = settings.guardEnabled;
  ui.autoRejectCookies.checked = settings.autoRejectCookies;
}

function renderFields() {
  for (const input of ui.fieldInputs) {
    const group = input.dataset.field;
    input.checked = settings.fields[group] === true;
    input.disabled = !settings.maskEnabled;
  }
  ui.personaCard.classList.toggle('is-disabled', !settings.maskEnabled);
}

function renderPersona() {
  const p = settings.persona;
  const initials = `${(p.firstName || 'M').charAt(0)}${(p.lastName || '').charAt(0)}`.toUpperCase() || 'M';
  ui.avatar.textContent = initials;

  const rows = [
    ['Name', `${p.firstName} ${p.lastName}`],
    ['Email', p.email],
    ['Phone', p.phone],
    ['Address', `${p.street}${p.street2 ? `, ${p.street2}` : ''}, ${p.city}, ${p.region} ${p.postalCode}, ${p.country}`],
    ['Birthdate', p.birthdate],
    ['Company', p.company]
  ];

  ui.personaList.replaceChildren();
  for (const [label, value] of rows) {
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = value;
    ui.personaList.append(dt, dd);
  }
}

function renderSite() {
  if (!currentTab || !host) {
    ui.siteName.textContent = 'This page';
    ui.pauseBtn.hidden = true;
    ui.pausedNote.hidden = true;
    return;
  }

  ui.siteName.textContent = host;
  ui.siteName.title = host;
  ui.pauseBtn.hidden = false;
  ui.pauseBtn.textContent = paused ? 'Resume here' : 'Pause here';
  ui.pauseBtn.title = paused
    ? 'Resume Mask on this site and reload the page'
    : 'Whitelist this site — pauses Mask here and reloads the page';
  ui.pausedNote.hidden = !paused;
}

async function refreshAccess() {
  try {
    const granted = await browser.permissions.contains({ origins: HOST_ORIGINS });
    ui.accessPanel.hidden = !!granted;
  } catch (_) {
    ui.accessPanel.hidden = false;
  }
}

function renderStats(stats) {
  const s = stats || { mask: 0, zap: 0, popup: 0 };
  const total = (s.mask || 0) + (s.zap || 0) + (s.popup || 0);
  if (!total) {
    ui.stats.textContent = 'No activity on this page yet.';
    return;
  }

  const parts = [];
  if (s.mask) parts.push(`${s.mask} field${s.mask === 1 ? '' : 's'} masked`);
  if (s.zap) parts.push(`${s.zap} popup${s.zap === 1 ? '' : 's'} neutralized`);
  if (s.popup) parts.push(`${s.popup} scripted popup${s.popup === 1 ? '' : 's'} blocked`);
  ui.stats.textContent = parts.join(' · ');
}

function renderAll() {
  if (!settings) return;
  renderToggles();
  renderFields();
  renderPersona();
  renderSite();
}

function bindEvents() {
  ui.maskEnabled.addEventListener('change', () => {
    void update({ maskEnabled: ui.maskEnabled.checked });
  });

  ui.fieldSet.addEventListener('change', (event) => {
    const input = event.target.closest('input[data-field]');
    if (!input) return;
    void update({ fields: { [input.dataset.field]: input.checked } });
  });

  ui.scannerEnabled.addEventListener('change', () => {
    void update({ scannerEnabled: ui.scannerEnabled.checked });
  });

  ui.guardEnabled.addEventListener('change', () => {
    void update({ guardEnabled: ui.guardEnabled.checked });
  });

  ui.autoRejectCookies.addEventListener('change', () => {
    void update({ autoRejectCookies: ui.autoRejectCookies.checked });
  });

  ui.newPersona.addEventListener('click', () => {
    void update({ persona: MaskLib.generatePersona() }, 'New stand-in persona generated.');
  });

  ui.pauseBtn.addEventListener('click', async () => {
    if (!currentTab || !host) return;
    const next = new Set(settings.pausedSites);
    if (paused) next.delete(host);
    else next.add(host);

    try {
      settings = await browser.runtime.sendMessage({
        type: 'mask:updateSettings',
        patch: { pausedSites: [...next] }
      });
      paused = !paused;
      renderSite();
      if (typeof currentTab.id === 'number') {
        await browser.tabs.reload(currentTab.id);
      }
      window.close();
    } catch (_) {
      setStatus('Could not update this site.', true);
    }
  });

  ui.grantAccessBtn.addEventListener('click', async () => {
    let granted = false;
    try {
      granted = await browser.permissions.request({ origins: HOST_ORIGINS });
    } catch (_) {
      setStatus('Firefox could not open the permission prompt.', true);
      return;
    }

    if (granted) {
      ui.accessPanel.hidden = true;
      setStatus('Site access granted. Close this popup and reload the page.');
    } else {
      setStatus('Permission was not granted.', true);
    }
  });

  ui.optionsBtn.addEventListener('click', () => {
    browser.runtime.openOptionsPage();
    window.close();
  });
}

async function init() {
  ui.version.textContent = `v${browser.runtime.getManifest().version}`;

  try {
    const [loaded, tabs] = await Promise.all([
      browser.runtime.sendMessage({ type: 'mask:getSettings' }),
      browser.tabs.query({ active: true, currentWindow: true })
    ]);

    settings = loaded;
    currentTab = tabs && tabs[0] ? tabs[0] : null;
    host = currentTab ? MaskLib.siteFromUrl(currentTab.url || '') : '';
    paused = !!host && settings.pausedSites.includes(host);

    bindEvents();
    renderAll();
    void refreshAccess();

    if (currentTab && typeof currentTab.id === 'number') {
      const stats = await browser.runtime.sendMessage({ type: 'mask:getStats', tabId: currentTab.id });
      renderStats(stats);

      browser.runtime.onMessage.addListener((message) => {
        if (message && message.type === 'mask:statsChanged' && message.tabId === currentTab.id) {
          renderStats(message.stats);
        }
      });
    }
  } catch (_) {
    setStatus('Could not load Mask settings.', true);
  }
}

init();
