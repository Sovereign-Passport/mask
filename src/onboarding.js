'use strict';

const HOST_ORIGINS = ['<all_urls>'];
const $ = (id) => document.getElementById(id);

const grantPanel = $('grantPanel');
const grantedPanel = $('grantedPanel');
const grantAccess = $('grantAccess');
const closeTab = $('closeTab');
const status = $('status');
const version = $('version');

let statusTimer = 0;

function setStatus(text, isError) {
  clearTimeout(statusTimer);
  status.textContent = text;
  status.hidden = !text;
  status.classList.toggle('error', !!isError);
  if (text) {
    statusTimer = window.setTimeout(() => {
      status.hidden = true;
      status.textContent = '';
    }, 5000);
  }
}

async function hasAccess() {
  try {
    return await browser.permissions.contains({ origins: HOST_ORIGINS });
  } catch (_) {
    return false;
  }
}

function showGranted() {
  grantPanel.hidden = true;
  grantedPanel.hidden = false;
}

function showGrant() {
  grantPanel.hidden = false;
  grantedPanel.hidden = true;
}

async function refresh() {
  if (await hasAccess()) showGranted();
  else showGrant();
}

async function closeCurrentTab() {
  try {
    const tab = await browser.tabs.getCurrent();
    if (tab && typeof tab.id === 'number') {
      await browser.tabs.remove(tab.id);
      return;
    }
  } catch (_) {}
  window.close();
}

grantAccess.addEventListener('click', async () => {
  setStatus('');
  let granted = false;
  try {
    const request = browser.permissions.request({ origins: HOST_ORIGINS });
    granted = await request;
  } catch (_) {
    setStatus('Firefox could not open the permission prompt. Open Mask from the toolbar or Add-ons and try again.', true);
    return;
  }

  if (granted) {
    showGranted();
    setStatus('Site access granted. Reload the page you were testing.', false);
  } else {
    setStatus('Permission was not granted. Mask cannot read or fill pages without it.', true);
  }
});

closeTab.addEventListener('click', () => {
  void closeCurrentTab();
});

try {
  browser.permissions.onAdded.addListener(() => { void refresh(); });
  browser.permissions.onRemoved.addListener(() => { void refresh(); });
} catch (_) {}

if (version) version.textContent = browser.runtime.getManifest().version;
void refresh();
