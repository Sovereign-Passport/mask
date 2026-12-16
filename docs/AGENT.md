# Mask — settings schema and local agent interface

> Status: design note for v0.1.0. There is no remote control surface.

Mask is local-only. A future Sovereign Passport SI agent could manage Mask through the extension's own background message API, with explicit user consent, without adding a server or remote endpoint.

## Storage

`browser.storage.local` key: `settings`

```json
{
  "version": 1,
  "maskEnabled": true,
  "scannerEnabled": true,
  "guardEnabled": true,
  "autoRejectCookies": true,
  "fields": {
    "name": true,
    "email": true,
    "phone": true,
    "address": true,
    "birthdate": true,
    "company": true
  },
  "persona": {
    "firstName": "Alex",
    "lastName": "Moreau",
    "email": "alex.moreau.1234@example.com",
    "phone": "+1 555 0142",
    "street": "42 rue du Masque",
    "street2": "Appartement 0",
    "city": "Sainte-Fiction",
    "region": "QC",
    "postalCode": "H0H 0H0",
    "country": "Canada",
    "birthdate": "1990-01-01",
    "company": "Maison du Masque"
  },
  "keywords": ["accept all", "newsletter", "..."],
  "pausedSites": ["example.com"]
}
```

All boolean options default to `true`; all field groups default to `true`; `pausedSites` defaults to `[]`.

`pausedSites` entries are normalised hostnames (lowercase, no scheme, no path). Pausing is keyed to the top-level hostname of the tab.

## Background messages

Extension pages and content scripts use `browser.runtime.sendMessage` with these message types. A future local agent would use the same contract rather than writing storage directly.

| Message | Payload | Response |
|---|---|---|
| `mask:getSettings` | — | full settings object |
| `mask:getContext` | — (content script only) | `{ settings, topHost }` |
| `mask:updateSettings` | `{ patch }` | updated full settings object |
| `mask:getStats` | `{ tabId? }` | `{ mask, zap, popup }` |
| `mask:clearStats` | `{ tabId? }` | `{ ok: true }` |
| `mask:event` | `{ kind: "mask" \| "zap" \| "popup" }` (content script only) | `{ ok: true }` |
| `mask:statsChanged` | broadcast `{ tabId, stats }` | — |

`mask:updateSettings` deep-merges `fields` and `persona` with the current settings. `keywords` and `pausedSites` are replaced when present. Every patch is passed through `MaskLib.mergeSettings`, so malformed values fall back to safe defaults.

## Guard channel

The page-world script (`guard-main.js`) and the isolated content script (`mask.js`) communicate through `window.postMessage`:

- isolated → page world: `{ __maskGuardSet: true, enabled: boolean }`
- page world → isolated: `{ __maskGuardReady: true }`, `{ __maskGuardReport: "blocked", at: number }`

No page content or personal data crosses this channel; only guard state and a blocked-popup count.

## Future agent constraints

A local SI agent managing Mask should preserve these rules:

1. Stay local; no network calls from the extension.
2. Never request, store, or transmit the user's real personal data.
3. Treat whitelist changes and disabling protection as user-visible decisions.
4. Use the message API and settings schema; do not add parallel storage keys or hidden bypass routes.
5. Ask before changing protection; "the site must ask" applies to agents too.
