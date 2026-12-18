/*
 * Mask — shared logic.
 *
 * This file is loaded by:
 *   - the background event page
 *   - the content script
 *   - the popup and options pages
 *   - Node's test runner
 *
 * It deliberately has no browser API calls. Everything here is local,
 * deterministic given a random function, and easy to test.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MaskLib = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const FIELD_GROUPS = ['name', 'email', 'phone', 'address', 'birthdate', 'company'];

  const PERSONA_KEYS = [
    'firstName', 'lastName', 'email', 'phone',
    'street', 'street2', 'city', 'region', 'postalCode', 'country',
    'birthdate', 'company'
  ];

  const FIRST_NAMES = [
    'Alex', 'Sam', 'Charlie', 'Morgan', 'Jamie', 'Robin', 'Casey',
    'Taylor', 'Jordan', 'Riley', 'Avery', 'Quinn', 'Rowan', 'Sasha',
    'Emery', 'Finley', 'Harper', 'Kai', 'Marlow', 'Noa'
  ];

  const LAST_NAMES = [
    'Moreau', 'Lavoie', 'Tremblay', 'Gagnon', 'Roy', 'Côté', 'Bouchard',
    'Gauthier', 'Bergeron', 'Fortin', 'Lévesque', 'Pelletier', 'Bélanger',
    'Ouellet', 'Hébert', 'Girard', 'Simard', 'Caron', 'Beaulieu', 'Cloutier'
  ];

  const DEFAULT_KEYWORDS = [
    // English — consent, newsletter, app and push prompts.
    'accept all',
    'accept all cookies',
    'accept cookies',
    'allow all',
    'allow all cookies',
    'allow cookies',
    'we value your privacy',
    'your privacy choices',
    'cookie consent',
    'we use cookies',
    'this site uses cookies',
    'manage cookies',
    'manage cookie preferences',
    'subscribe to our newsletter',
    'join our newsletter',
    'join our mailing list',
    'sign up for our newsletter',
    'get the newsletter',
    'newsletter',
    'download our app',
    'open in the app',
    'enable notifications',
    'allow notifications',
    'turn on notifications',
    'enable push notifications',
    'turn on push notifications',
    'push notifications',
    'before you go',
    "don't miss out",
    'wait! before you leave',
    'unlock your discount',
    'get your discount',

    // Français — même familles de messages.
    'tout accepter',
    'accepter tout',
    'accepter tous les cookies',
    'accepter les cookies',
    'nous respectons votre vie privée',
    'vos choix de confidentialité',
    'gérer les cookies',
    'préférences de cookies',
    'infolettre',
    'abonnez-vous à notre infolettre',
    'recevez notre infolettre',
    'téléchargez l\'application',
    'ouvrir dans l’application',
    'activer les notifications',
    'autoriser les notifications',
    'recevoir des notifications',
    'notifications push',
    'avant de partir',
    'ne partez pas',
    'offre de bienvenue',
    'obtenez 10',

    // Español — consentimiento, boletín, app y notificaciones.
    'aceptar todo',
    'aceptar todas',
    'aceptar todas las cookies',
    'respetamos tu privacidad',
    'tus opciones de privacidad',
    'gestionar cookies',
    'preferencias de cookies',
    'boletín',
    'suscríbete a nuestro boletín',
    'descarga la aplicación',
    'abrir en la aplicación',
    'activar notificaciones',
    'permitir notificaciones',
    'notificaciones push',
    'antes de irte',
    'no te vayas',
    'oferta de bienvenida'
  ];

  const SKIP_HINT = /(password|passcode|passwd|login|log-in|signin|sign-in|username|user name|user-name|search|recherche|buscar|query|cardholder|card holder|card number|card-name|card name|credit[ _-]?card|debit[ _-]?card|cc-[a-z]+|cvv|cvc|expir|carte[ _-]?bancaire|carte[ _-]?de[ _-]?credit|numero[ _-]?de[ _-]?carte|iban|swift|routing|otp|one[- ]?time|verification code|code de verification|promo|coupon|gift card|vat|tax id|invoice|account number|country code|dial code|area code|phone code|price|amount|quantity|event|ticket|reservation|booking|subject|message|comment|feedback|title|url|website|link)/;

  const SKIP_TYPES = new Set([
    'hidden', 'password', 'submit', 'button', 'reset', 'file', 'image',
    'checkbox', 'radio', 'range', 'color', 'search', 'number', 'time',
    'week', 'month', 'datetime-local', 'url'
  ]);

  const AUTOCOMPLETE_MAP = {
    email: 'email',
    tel: 'phone',
    'tel-national': 'phone',
    'tel-local': 'phone',
    'given-name': 'firstName',
    'additional-name': 'firstName',
    'family-name': 'lastName',
    name: 'name',
    'street-address': 'street',
    'address-line1': 'street',
    'address-line2': 'street2',
    'address-level2': 'city',
    'address-level1': 'region',
    'postal-code': 'postalCode',
    country: 'country',
    'country-name': 'country',
    bday: 'birthdate',
    organization: 'company'
  };

  function fold(value) {
    return String(value == null ? '' : value)
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[’‘`´]/g, "'")
      .replace(/[‐‑‒–—]/g, '-')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function slug(value) {
    return fold(value)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'mask';
  }

  function pick(list, rnd) {
    const n = Math.min(list.length - 1, Math.max(0, Math.floor(rnd() * list.length)));
    return list[n];
  }

  function generatePersona(rnd) {
    const random = typeof rnd === 'function' ? rnd : Math.random;
    const firstName = pick(FIRST_NAMES, random);
    const lastName = pick(LAST_NAMES, random);
    const digits = 1000 + Math.floor(random() * 9000);
    const phoneSuffix = String(100 + Math.floor(random() * 100)).slice(-2);
    const streetNumber = 10 + Math.floor(random() * 90);

    return {
      firstName,
      lastName,
      email: `${slug(firstName)}.${slug(lastName)}.${digits}@example.com`,
      phone: `+1 555 01${phoneSuffix}`,
      street: `${streetNumber} rue du Masque`,
      street2: 'Appartement 0',
      city: 'Sainte-Fiction',
      region: 'QC',
      postalCode: 'H0H 0H0',
      country: 'Canada',
      birthdate: '1990-01-01',
      company: 'Maison du Masque'
    };
  }

  function defaultKeywords() {
    return DEFAULT_KEYWORDS.slice();
  }

  function defaultSettings(rnd) {
    return {
      version: 1,
      maskEnabled: true,
      scannerEnabled: true,
      guardEnabled: true,
      autoRejectCookies: true,
      fields: {
        name: true,
        email: true,
        phone: true,
        address: true,
        birthdate: true,
        company: true
      },
      persona: generatePersona(rnd),
      keywords: defaultKeywords(),
      pausedSites: []
    };
  }

  function normalizeSite(value) {
    if (typeof value !== 'string') return '';
    let site = value.trim().toLowerCase();
    if (!site) return '';

    if (site.includes('://')) {
      try {
        site = new URL(site).hostname;
      } catch (_) {
        return '';
      }
    }

    site = site.replace(/^\.+|\.+$/g, '');
    if (!site) return '';
    if (!/^[a-z0-9.-]+$/.test(site)) return '';
    if (site.includes('..')) return '';
    return site;
  }

  function siteFromUrl(url) {
    try {
      const parsed = new URL(String(url));
      if (parsed.protocol === 'file:') return 'file';
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
      return normalizeSite(parsed.hostname);
    } catch (_) {
      return '';
    }
  }

  function recentSiteFromTabs(tabs) {
    if (!Array.isArray(tabs)) return '';
    let bestHost = '';
    let bestAccessed = -1;

    for (const tab of tabs) {
      if (!tab || typeof tab !== 'object') continue;
      const host = siteFromUrl(tab.url || '');
      if (!host) continue;
      const accessed = Number(tab.lastAccessed);
      const stamp = Number.isFinite(accessed) ? accessed : 0;
      if (!bestHost || stamp > bestAccessed) {
        bestHost = host;
        bestAccessed = stamp;
      }
    }

    return bestHost;
  }

  function mergeSettings(raw, rnd) {
    const defaults = defaultSettings(rnd);
    if (!raw || typeof raw !== 'object') return defaults;

    const out = {
      ...defaults,
      fields: { ...defaults.fields },
      persona: { ...defaults.persona },
      keywords: defaults.keywords.slice(),
      pausedSites: []
    };

    for (const key of ['maskEnabled', 'scannerEnabled', 'guardEnabled', 'autoRejectCookies']) {
      if (typeof raw[key] === 'boolean') out[key] = raw[key];
    }

    if (raw.fields && typeof raw.fields === 'object') {
      for (const group of FIELD_GROUPS) {
        if (typeof raw.fields[group] === 'boolean') out.fields[group] = raw.fields[group];
      }
    }

    if (raw.persona && typeof raw.persona === 'object') {
      for (const key of PERSONA_KEYS) {
        const value = raw.persona[key];
        if (typeof value === 'string' && value.trim()) {
          out.persona[key] = value.trim().slice(0, 200);
        }
      }
    }

    if (Array.isArray(raw.keywords)) {
      const seen = new Set();
      out.keywords = [];
      for (const entry of raw.keywords) {
        if (typeof entry !== 'string') continue;
        const value = entry.trim().replace(/\s+/g, ' ');
        const folded = fold(value);
        if (!folded || seen.has(folded)) continue;
        seen.add(folded);
        out.keywords.push(value.slice(0, 120));
      }
    }

    if (Array.isArray(raw.pausedSites)) {
      const sites = new Set();
      for (const entry of raw.pausedSites) {
        const site = normalizeSite(entry);
        if (site) sites.add(site);
      }
      out.pausedSites = [...sites];
    }

    return out;
  }

  function fieldGroup(key) {
    if (key === 'firstName' || key === 'lastName' || key === 'name') return 'name';
    if (key === 'email') return 'email';
    if (key === 'phone') return 'phone';
    if (key === 'birthdate') return 'birthdate';
    if (key === 'company') return 'company';
    if (key === 'street' || key === 'street2' || key === 'city' ||
        key === 'region' || key === 'postalCode' || key === 'country') {
      return 'address';
    }
    return '';
  }

  function isFieldEnabled(settings, key) {
    if (!settings || !settings.maskEnabled) return false;
    const group = fieldGroup(key);
    if (!group) return false;
    return settings.fields && settings.fields[group] === true;
  }

  function valueForField(key, persona) {
    if (!persona) return '';
    const values = {
      name: `${persona.firstName || ''} ${persona.lastName || ''}`.trim(),
      firstName: persona.firstName || '',
      lastName: persona.lastName || '',
      email: persona.email || '',
      phone: persona.phone || '',
      street: persona.street || '',
      street2: persona.street2 || '',
      city: persona.city || '',
      region: persona.region || '',
      postalCode: persona.postalCode || '',
      country: persona.country || '',
      birthdate: persona.birthdate || '',
      company: persona.company || ''
    };
    return values[key] || '';
  }

  function classifyField(desc) {
    if (!desc || typeof desc !== 'object') return null;

    const type = String(desc.type || 'text').toLowerCase();
    if (SKIP_TYPES.has(type)) return null;
    if (String(desc.role || '').toLowerCase() === 'searchbox') return null;

    const hint = fold([
      desc.name,
      desc.id,
      desc.placeholder,
      desc.ariaLabel,
      desc.autocomplete,
      desc.label,
      desc.title
    ].filter(Boolean).join(' '));

    if (!hint) return null;
    if (SKIP_HINT.test(hint)) return null;

    const autocomplete = String(desc.autocomplete || '').toLowerCase();
    for (const token of autocomplete.split(/\s+/)) {
      if (AUTOCOMPLETE_MAP[token]) return AUTOCOMPLETE_MAP[token];
    }

    if (type === 'email') return 'email';
    if (type === 'tel') return 'phone';
    if (type === 'date') {
      return /(birth|bday|birthday|\bdob\b|date of birth|naissance|date de naissance|fecha de nacimiento|nacimiento)/.test(hint)
        ? 'birthdate'
        : null;
    }

    if (/(e-?mail|courriel|correo)/.test(hint)) return 'email';
    if (/(phone|telephone|\btel\b|mobile|cellulaire|cell phone|telefono|whatsapp)/.test(hint)) return 'phone';
    if (/(birth|bday|birthday|\bdob\b|date of birth|naissance|date de naissance|fecha de nacimiento|nacimiento)/.test(hint)) return 'birthdate';
    if (/(zip|postal|postcode|code postal|codigo postal)/.test(hint)) return 'postalCode';
    if (/(street|address|adresse|direccion|\badr\b|address line|appartement|apartment|suite|unit)/.test(hint)) {
      return /(line ?2|appartement|apartment|suite|unit)/.test(hint) ? 'street2' : 'street';
    }
    if (/(city|ville|ciudad|\btown\b|municipalite|municipality)/.test(hint)) return 'city';
    if (/(state|province|region|provincia|estado|territory|territoire)/.test(hint)) return 'region';
    if (/(country|pays|pais)/.test(hint)) return 'country';
    if (/(company|organisation|organization|entreprise|societe|empresa|compagnie|business|employer|employeur)/.test(hint)) return 'company';
    if (/(full ?name|your name|nom complet|nombre completo|display name)/.test(hint)) return 'name';
    if (/(first ?name|given ?name|prenom|firstname|fname|\bnombre\b)/.test(hint)) return 'firstName';
    if (/(last ?name|family ?name|surname|nom de famille|lastname|lname|apellido|\bnom\b)/.test(hint)) return 'lastName';
    if (/\bname\b/.test(hint)) return 'name';

    return null;
  }

  function findKeyword(text, keywords) {
    const haystack = fold(text);
    if (!haystack || !Array.isArray(keywords)) return null;
    for (const keyword of keywords) {
      const needle = fold(keyword);
      if (needle && haystack.includes(needle)) return keyword;
    }
    return null;
  }

  function isRejectLabel(text) {
    const label = fold(text);
    if (!label) return false;

    const hasAccept = /(accept|allow|agree|autoriser|aceptar|permitir)/.test(label);
    const hasReject = /(reject|refuse|decline|deny|rechazar|refuser)/.test(label);
    if (hasAccept && !hasReject) return false;

    return /(reject all|reject|decline all|decline|refuse all|refuse|deny|disagree|only necessary|only essential|necessary only|necessary cookies only|essential only|essential cookies only|strictly necessary|use necessary cookies only|save my choices|tout refuser|refuser|continuer sans accepter|necessaires uniquement|uniquement (les )?necessaires|que les necessaires|rechazar todo|rechazar|denegar|solo (las )?necesarias|solo (los )?necesarios)/.test(label);
  }

  return {
    FIELD_GROUPS,
    PERSONA_KEYS,
    DEFAULT_KEYWORDS,
    fold,
    slug,
    generatePersona,
    defaultKeywords,
    defaultSettings,
    mergeSettings,
    normalizeSite,
    siteFromUrl,
    recentSiteFromTabs,
    fieldGroup,
    isFieldEnabled,
    valueForField,
    classifyField,
    findKeyword,
    isRejectLabel
  };
});
