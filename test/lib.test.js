'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const MaskLib = require('../src/lib.js');

test('generatePersona produces a complete fictional persona', () => {
  const persona = MaskLib.generatePersona(() => 0.25);
  for (const key of MaskLib.PERSONA_KEYS) {
    assert.equal(typeof persona[key], 'string', `${key} should be a string`);
    assert.ok(persona[key].trim().length > 0, `${key} should not be empty`);
  }
  assert.match(persona.email, /^[a-z0-9.-]+@example\.com$/);
  assert.match(persona.phone, /^\+1 555 01\d{2}$/);
  assert.equal(persona.postalCode, 'H0H 0H0');
  assert.equal(persona.country, 'Canada');
});

test('generatePersona is deterministic with a fixed random function', () => {
  const a = MaskLib.generatePersona(() => 0.25);
  const b = MaskLib.generatePersona(() => 0.25);
  assert.deepEqual(a, b);
});

test('defaults enable every protection and every field', () => {
  const settings = MaskLib.defaultSettings(() => 0.5);
  assert.equal(settings.maskEnabled, true);
  assert.equal(settings.scannerEnabled, true);
  assert.equal(settings.guardEnabled, true);
  assert.equal(settings.autoRejectCookies, true);
  assert.deepEqual(settings.fields, {
    name: true,
    email: true,
    phone: true,
    address: true,
    birthdate: true,
    company: true
  });
  assert.deepEqual(settings.pausedSites, []);
  assert.ok(settings.keywords.includes('accept all'));
  assert.ok(settings.keywords.includes('tout accepter'));
  assert.ok(settings.keywords.includes('aceptar todo'));
});

test('default keywords contain no folded duplicates', () => {
  const folded = MaskLib.defaultKeywords().map(MaskLib.fold);
  assert.equal(new Set(folded).size, folded.length);
});

test('mergeSettings keeps custom values, dedupes keywords, normalizes sites and fills gaps', () => {
  const merged = MaskLib.mergeSettings({
    maskEnabled: false,
    autoRejectCookies: false,
    fields: { email: false },
    persona: { firstName: 'Test', email: 'x@example.com' },
    keywords: ['  Foo  ', 'foo', 'Bar'],
    pausedSites: ['HTTPS://Example.com/path', 'EXAMPLE.com', 'bad site!']
  }, () => 0.5);

  assert.equal(merged.maskEnabled, false);
  assert.equal(merged.autoRejectCookies, false);
  assert.equal(merged.fields.email, false);
  assert.equal(merged.fields.name, true);
  assert.equal(merged.persona.firstName, 'Test');
  assert.equal(merged.persona.email, 'x@example.com');
  assert.ok(merged.persona.lastName.length > 0);
  assert.deepEqual(merged.keywords, ['Foo', 'Bar']);
  assert.deepEqual(merged.pausedSites, ['example.com']);
});

test('mergeSettings tolerates malformed values', () => {
  const merged = MaskLib.mergeSettings({
    maskEnabled: 'yes',
    fields: { email: 'sure' },
    persona: { firstName: '' },
    keywords: 'not-an-array',
    pausedSites: 'not-an-array'
  }, () => 0.5);

  assert.equal(merged.maskEnabled, true);
  assert.equal(merged.fields.email, true);
  assert.ok(merged.persona.firstName.length > 0);
  assert.ok(Array.isArray(merged.keywords));
  assert.deepEqual(merged.pausedSites, []);
});

test('classifyField detects common English, French and Spanish fields', () => {
  const cases = [
    [{ type: 'email', name: 'newsletter' }, 'email'],
    [{ type: 'tel', name: 'phone' }, 'phone'],
    [{ type: 'text', label: 'First name' }, 'firstName'],
    [{ type: 'text', label: 'Prénom' }, 'firstName'],
    [{ type: 'text', label: 'Last name' }, 'lastName'],
    [{ type: 'text', label: 'Nom de famille' }, 'lastName'],
    [{ type: 'text', label: 'Nom' }, 'lastName'],
    [{ type: 'text', label: 'Full name' }, 'name'],
    [{ type: 'text', label: 'Nom complet' }, 'name'],
    [{ type: 'text', label: 'Nombre completo' }, 'name'],
    [{ type: 'text', label: 'Nombre' }, 'firstName'],
    [{ type: 'text', label: 'Apellido' }, 'lastName'],
    [{ type: 'text', label: 'Correo electrónico' }, 'email'],
    [{ type: 'text', label: 'Teléfono' }, 'phone'],
    [{ type: 'text', name: 'street_address', autocomplete: 'street-address' }, 'street'],
    [{ type: 'text', label: 'Adresse' }, 'street'],
    [{ type: 'text', label: 'Ville' }, 'city'],
    [{ type: 'text', label: 'Code postal' }, 'postalCode'],
    [{ type: 'text', label: 'Province' }, 'region'],
    [{ type: 'text', label: 'Pays' }, 'country'],
    [{ type: 'date', label: 'Date de naissance' }, 'birthdate'],
    [{ type: 'date', name: 'event_date' }, null],
    [{ type: 'text', label: 'Entreprise' }, 'company'],
    [{ type: 'text', name: 'addr2', autocomplete: 'address-line2' }, 'street2'],
    [{ type: 'email', name: 'newsletter_card_email' }, 'email']
  ];

  for (const [descriptor, expected] of cases) {
    assert.equal(MaskLib.classifyField(descriptor), expected, JSON.stringify(descriptor));
  }
});

test('classifyField skips sensitive, search, payment and non-personal fields', () => {
  const cases = [
    { type: 'password', name: 'password' },
    { type: 'hidden', name: 'email' },
    { type: 'search', name: 'q' },
    { type: 'number', name: 'phone' },
    { type: 'email', name: 'login_email' },
    { type: 'text', name: 'username' },
    { type: 'text', label: 'Cardholder name' },
    { type: 'text', name: 'card_number' },
    { type: 'text', name: 'credit_card' },
    { type: 'text', label: 'Numéro de carte bancaire' },
    { type: 'text', label: 'CVV' },
    { type: 'text', label: 'Message' },
    { type: 'text', label: 'Event name' },
    { type: 'text', label: 'Coupon code' },
    { type: 'text', label: 'Username' },
    { type: 'text', label: 'Search' }
  ];

  for (const descriptor of cases) {
    assert.equal(MaskLib.classifyField(descriptor), null, JSON.stringify(descriptor));
  }
});

test('field groups map subfields and honour the field checkbox', () => {
  assert.equal(MaskLib.fieldGroup('firstName'), 'name');
  assert.equal(MaskLib.fieldGroup('street2'), 'address');
  assert.equal(MaskLib.fieldGroup('postalCode'), 'address');
  assert.equal(MaskLib.fieldGroup('company'), 'company');

  const settings = MaskLib.defaultSettings(() => 0.5);
  settings.fields.email = false;
  assert.equal(MaskLib.isFieldEnabled(settings, 'email'), false);
  assert.equal(MaskLib.isFieldEnabled(settings, 'firstName'), true);
  settings.maskEnabled = false;
  assert.equal(MaskLib.isFieldEnabled(settings, 'firstName'), false);
});

test('valueForField builds the expected values', () => {
  const persona = MaskLib.generatePersona(() => 0.25);
  assert.equal(MaskLib.valueForField('name', persona), `${persona.firstName} ${persona.lastName}`);
  assert.equal(MaskLib.valueForField('email', persona), persona.email);
  assert.equal(MaskLib.valueForField('postalCode', persona), persona.postalCode);
  assert.equal(MaskLib.valueForField('unknown', persona), '');
});

test('findKeyword ignores case, accents, curly apostrophes and spacing', () => {
  assert.equal(MaskLib.findKeyword('We value your privacy — accept all cookies', ['accept all']), 'accept all');
  assert.equal(MaskLib.findKeyword('Tout accepter', ['tout accepter']), 'tout accepter');
  assert.equal(MaskLib.findKeyword('Téléchargez l’application', ["téléchargez l'application"]), "téléchargez l'application");
  assert.equal(MaskLib.findKeyword('Confidentialité', ['confidentialite']), 'confidentialite');
  assert.equal(MaskLib.findKeyword('Just normal page text', ['accept all', 'newsletter']), null);
  assert.equal(MaskLib.findKeyword('', ['accept all']), null);
});

test('isRejectLabel recognises reject controls and refuses accept controls', () => {
  for (const label of ['Reject all', 'Decline', 'Only necessary', 'Necessary cookies only', 'Essential cookies only', 'Save my choices', 'Tout refuser', 'Nécessaires uniquement', 'Uniquement les nécessaires', 'Rechazar todo', 'Solo necesarias', 'Solo las necesarias']) {
    assert.equal(MaskLib.isRejectLabel(label), true, label);
  }
  for (const label of ['Accept all', 'Allow cookies', 'Aceptar solo necesarias', 'Manage cookies', 'Tout accepter', '']) {
    assert.equal(MaskLib.isRejectLabel(label), false, label);
  }
});

test('site helpers normalize hosts and recognise file pages', () => {
  assert.equal(MaskLib.siteFromUrl('https://www.Example.com:8443/path?q=1'), 'www.example.com');
  assert.equal(MaskLib.siteFromUrl('file:///tmp/page.html'), 'file');
  assert.equal(MaskLib.siteFromUrl('about:blank'), '');
  assert.equal(MaskLib.siteFromUrl('not a url'), '');
  assert.equal(MaskLib.normalizeSite('https://Example.com/x'), 'example.com');
  assert.equal(MaskLib.normalizeSite('bad site!'), '');
  assert.equal(MaskLib.normalizeSite('..example.com..'), 'example.com');
});

test('recentSiteFromTabs picks the most recently accessed web tab', () => {
  const site = MaskLib.recentSiteFromTabs([
    { url: 'moz-extension://test/src/options.html', lastAccessed: 9999 },
    { url: 'about:addons', lastAccessed: 9998 },
    { url: 'https://older.example/page', lastAccessed: 100 },
    { url: 'https://WWW.Example.com/path', lastAccessed: 300 }
  ]);

  assert.equal(site, 'www.example.com');
  assert.equal(MaskLib.recentSiteFromTabs([]), '');
  assert.equal(MaskLib.recentSiteFromTabs('nope'), '');
  assert.equal(MaskLib.recentSiteFromTabs([{ url: 'about:newtab', lastAccessed: 50 }]), '');
});
