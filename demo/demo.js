'use strict';

(() => {
  const activity = document.getElementById('activity');
  const lines = [];

  function log(message) {
    const now = new Date();
    const stamp = now.toTimeString().slice(0, 8);
    lines.unshift(`[${stamp}] ${message}`);
    if (lines.length > 14) lines.length = 14;
    activity.textContent = lines.join('\n');
  }

  function collect(container) {
    const data = {};
    for (const input of container.querySelectorAll('input')) {
      if (input.name) data[input.name] = input.value;
    }
    return data;
  }

  document.getElementById('showForm').addEventListener('click', () => {
    document.getElementById('formOutput').textContent =
      JSON.stringify(collect(document.getElementById('personForm')), null, 2);
  });

  document.getElementById('showLogin').addEventListener('click', () => {
    document.getElementById('loginOutput').textContent =
      'Login values: ' + JSON.stringify(collect(document.getElementById('loginForm')));
  });

  const cookieBanner = document.getElementById('cookieBanner');
  document.getElementById('cookieAccept').addEventListener('click', () => {
    log('Cookie banner: Accept all was clicked (should not happen automatically).');
    cookieBanner.remove();
  });
  document.getElementById('cookieReject').addEventListener('click', () => {
    log('Cookie banner: Reject all was clicked.');
    cookieBanner.remove();
  });

  const newsletterModal = document.getElementById('newsletterModal');
  window.setTimeout(() => {
    newsletterModal.hidden = false;
    log('Newsletter popup opened.');
  }, 1600);

  document.getElementById('newsletterClose').addEventListener('click', () => {
    newsletterModal.hidden = true;
    log('Newsletter popup closed by its own button.');
  });

  document.getElementById('newsletterSubscribe').addEventListener('click', () => {
    const email = document.getElementById('newsletterEmail').value;
    log(`Newsletter subscribe clicked with: ${email || '(empty)'}`);
    newsletterModal.hidden = true;
  });

  const pushPrompt = document.getElementById('pushPrompt');
  window.setTimeout(() => {
    pushPrompt.hidden = false;
    log('Push notification pre-prompt opened.');
  }, 3000);

  document.getElementById('pushAllow').addEventListener('click', () => {
    log('Push prompt: Allow notifications was clicked (should not happen automatically).');
    pushPrompt.remove();
  });
  document.getElementById('pushDismiss').addEventListener('click', () => {
    log('Push prompt: Not now was clicked.');
    pushPrompt.remove();
  });

  document.getElementById('openNow').addEventListener('click', () => {
    const popup = window.open('', '_blank', 'width=340,height=220');
    log(`Click popup: ${popup ? 'opened' : 'blocked'}.`);
  });

  document.getElementById('openLater').addEventListener('click', () => {
    log('Delayed popup scheduled in 3 seconds…');
    window.setTimeout(() => {
      const popup = window.open('', '_blank', 'width=340,height=220');
      log(`Delayed popup: ${popup ? 'opened' : 'blocked'}.`);
    }, 3000);
  });

  document.getElementById('inspectNewsletter').addEventListener('click', () => {
    const value = document.getElementById('newsletterEmail').value;
    document.getElementById('maskProof').textContent = value || '(empty)';
  });

  log('Test page ready.');
})();
