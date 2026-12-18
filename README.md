<p align="center">
  <img src="icons/mask-128.png" width="96" height="96" alt="Mask icon">
</p>

# Mask

**A stand-in persona for the open web.**

Mask is a small, local-only Firefox extension from the Sovereign Passport family. It gives websites a fictional persona instead of your real personal data, and it neutralizes popups and overlays that match typical unwanted phrases such as “Accept all”, “Subscribe to our newsletter”, or “Enable notifications”.

It is **not** a VPN, proxy, ad blocker, or tracker filter. Traffic still goes where it normally goes. No real identity is requested or stored. No network requests are made by the extension.

> Your identity stays with you. If a site wants the real person, it must ask.

---

## Status

- **v0.1.3** — experimental; adds a **Pause a site** control in Settings (recent-site shortcut and manual hostname), for Firefox for Android where the toolbar popup is awkward to reach. Includes v0.1.2’s site-access onboarding for Firefox’s optional MV3 host permissions.
- Targets **Firefox 142+** (Manifest V3, MAIN-world content script support, current data-collection manifest key).
- English interface; popup keyword matching covers English, French, and Spanish phrases.
- Everything is local to the Firefox profile.

---

## What it does

### 1. Mask — the stand-in persona

- Generates a fictional persona: name, email, phone, address, birthdate, company.
- Fills empty personal-data fields in pages, popups, and third-party iframes.
- Marks masked fields with a dashed outline.
- Lets you type over a masked field: your first keystroke clears the stand-in and marks the field as yours. Mask will not refill it.
- Fills on page load, on focus, and when new fields appear in the DOM.

**Fields it recognises**

Name, email, phone, address (street, apartment, city, province/state, postal code, country), birthdate, company.

Each group has a checkbox in the toolbar popup and settings page. All are enabled by default.

**What it deliberately does not fill**

- password fields, or any form containing a password input;
- payment/card forms and any form containing card-number, expiry, CVV/CVC fields;
- search fields;
- hidden, disabled, read-only, off-screen, opacity-zero, or `aria-hidden` fields;
- fields that already have a value — including values filled by Firefox;
- fields Firefox marks as autofilled (`:autofill` / `:-moz-autofill`).

Mask waits briefly after page load before its first fill pass so Firefox’s built-in form helpers get the first chance. It never changes `autocomplete` attributes or password-manager behaviour.

### 2. Popup filter — keyword-driven overlay scanner

- Looks only at popup-like overlays: `<dialog>`, `role="dialog"` / `role="alertdialog"`, `aria-modal="true"`, fixed or sticky elements, and high-z-index absolute modals with popup/cookie/newsletter/consent/notification-style class or ID names.
- Matches overlay text against an editable keyword list (accent-insensitive, case-insensitive, curly-apostrophe-safe).
- If Mask is enabled, fills personal fields inside the popup with the fake persona first.
- If a “Reject all” / “Tout refuser” / “Rechazar todo” style button is visible, clicks it. It never clicks “Accept all”.
- Hides the overlay and releases common page scroll locks (`overflow: hidden`, `modal-open`, etc.).
- Leaves normal page content alone. It skips overlays containing password or payment fields, overlays the user is actively interacting with, and blocks with many paragraphs.

### 3. Scripted popup guard

- Allows `window.open` only within two seconds of a real click or key press, once per gesture.
- Blocks and counts other scripted popups.
- Strict by default; can be disabled globally or paused per site if it breaks a login flow.

### 4. Whitelist / pause per site

- “Pause here” in the toolbar popup adds the current top-level hostname to the whitelist and reloads the page.
- In Settings, **Recent site → Pause this site** pauses the most recently viewed website, and **Add a site** accepts a hostname or URL. This is the fallback when the toolbar popup is not visible, as is often the case on Firefox for Android.
- Whitelisted sites receive no Mask, no popup filtering, and no scripted-popup guard.
- Paused sites are listed in Settings, where each can be resumed.
- Pausing applies to the top-level site, so a paused site’s third-party iframes are also left alone.

### 5. Activity badge

The toolbar badge shows how many fields were masked, popups neutralized, and scripted popups blocked on the current tab. It resets on navigation. The popup shows the breakdown.

---

## Defaults

Everything protective is on by default:

| Option | Default |
|---|---|
| Mask | on |
| Fields: Name / Email / Phone / Address / Birthdate / Company | all on |
| Popup filter | on |
| Prefer “Reject all” on cookie banners | on |
| Block scripted popups without a click | on |
| Whitelist | empty |

---

## Install

### Temporary add-on (development)

1. Open Firefox and go to `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…**.
3. Select `manifest.json` in this folder.
4. Look for the Mask icon in the toolbar. New installs request the main toolbar (`default_area: "navbar"`).

If Firefox placed Mask in the Extensions menu (the puzzle-piece icon) instead, pin it: click the puzzle-piece icon, then click the gear (or right-click **Mask**) and choose **Pin to Toolbar**. Firefox remembers that choice per extension.

The badge is blank while a tab has no activity. On a page where Mask fills fields or neutralizes popups, it shows the total; click the icon to see the breakdown.

Temporary add-ons disappear when Firefox restarts.

### With `web-ext`

```bash
npx web-ext run --source-dir .
```

### Permanent install / publishing

Firefox requires signed add-ons for regular release builds. The release package and AMO submission checklist are in [`docs/AMO_SUBMISSION.md`](docs/AMO_SUBMISSION.md). Release candidates are built with:

```bash
npm run build
```

This repository does not publish to AMO automatically. A developer account at [Firefox Add-on Developer Hub](https://addons.mozilla.org/developers/) is required to sign and list the add-on.

### Site access permission

Firefox MV3 treats host access as optional. If Mask is not granted access to websites, its page scripts cannot run and nothing will be filled or filtered. On install or update, Mask opens a one-time onboarding page explaining this and offering an **Allow site access** button. The same control appears in the toolbar popup and in Settings whenever access is missing. After granting it, reload the page you were testing.

On Firefox for Android, `about:addons` has no gear icon or local install control; use the hidden **Install extension from file** option described below. After installation, accept the site-access prompt or use Mask’s onboarding page, then reload the page. The extension’s action may appear in the Firefox menu rather than as a toolbar icon, and the desktop-style badge is not available on Android. If the action popup is hard to find, open Mask’s Settings and use **Recent site → Pause this site** or **Add a site**.

### Firefox for Android (signed XPI)

1. Copy the signed `.xpi` to the phone’s Downloads folder.
2. In Firefox: **menu → Settings → About Firefox**.
3. Tap the Firefox logo **five times quickly** to enable the debug menu.
4. Go back to **Settings → Install extension from file**, choose the XPI, review permissions, and tap **Add**.
5. If Mask’s onboarding page opens, tap **Allow site access** and then **Close this tab**. If it does not open, open Mask from the Firefox menu or Add-ons list and use **Allow site access** there.
6. Go back to the page and **reload it**. Mask cannot act on a page that was already loaded before access was granted.

Mask is not an ad blocker. On an ad-supported page, only popup-like overlays that match Mask’s keywords are neutralized; the ad itself may remain.

---

## Try the demo page

The `demo/` folder contains a local test bench with:

- a personal-info form;
- a login form that Mask must skip;
- an in-page newsletter card that Mask fills but the popup filter must leave alone;
- an embedded iframe form;
- a cookie banner with Accept all / Reject all;
- a delayed newsletter modal;
- a push-notification pre-prompt;
- a click-triggered popup and a delayed popup.

Run it locally:

```bash
python3 -m http.server 8088 --directory demo
```

Then open <http://localhost:8088> with Mask loaded. What to expect:

- the personal form fills with dashed outlines;
- the login form stays empty;
- the iframe form fills;
- the cookie banner is rejected/hidden automatically, and the activity log records “Reject all was clicked”;
- the newsletter modal and push prompt are neutralized;
- the click-triggered popup opens;
- the delayed popup is blocked;
- “Reveal hidden newsletter popup email” shows the fake persona email that was left inside the hidden popup.

For `file://` pages, enable “Access your data for all websites” / file URL access in the extension’s Firefox permissions; `http://localhost` is simpler.

---

## Privacy and security

See [`PRIVACY.md`](PRIVACY.md) for the public privacy policy.

- **No network requests.** No telemetry, analytics, remote configuration, or remote code.
- **No real data.** Mask never asks for your real name, email, phone, address, or identity.
- **Local storage only.** Settings live in `browser.storage.local` in this Firefox profile.
- **Fake values are reserved:** `@example.com` email addresses, `555-01xx` phone numbers, a fictional address and company.
- **Minimal permissions:** `storage`, plus host access for `<all_urls>` to inspect forms and overlays. Host access can be granted at runtime via the onboarding page, popup, or Settings; it is never used to send data anywhere.
- **No VPN, proxy, or traffic interception.**
- **No inline scripts** in extension pages, no third-party assets.

The `window.open` guard runs in the page’s main world; a hostile page can disable it. It is a nuisance barrier, not a security boundary.

---

## Known limitations

1. **Fake data can break legitimate forms.** Checkout, quote requests, or signups may reject the persona. Pause Mask for that site or type your real data over the field.
2. **Hiding cookie banners is not legal consent.** Mask prefers clicking “Reject all” when a reject button exists, but it is a personal nuisance filter, not a consent manager.
3. **Native browser prompts are out of reach.** Mask can hide page-level “Enable notifications” overlays, but it cannot auto-deny Firefox’s native notification-permission dialog.
4. **Some overlays will be missed or misidentified.** Keywords are editable; per-site whitelist is the escape hatch.
5. **Open shadow DOM content is only partially inspected.** The host element can be hidden, but reject-button detection inside closed or complex shadow roots may not work.
6. **No ad or tracker blocking.** That is a different class of tool.
7. **Stats are per-tab and in-memory.** They reset on navigation and when the background event page restarts. Settings persist.
8. **Mask is not a real-identity vault.** It does not store or autofill your real personal information.

---

## Development

### Tests

Requires Node 20+ (uses the built-in test runner):

```bash
node --test test/*.test.js
```

Tests cover persona generation, default settings, settings merging/validation, field classification, keyword matching, reject-button labels, and site normalisation.

### Icons

The icons are generated without third-party imaging libraries:

```bash
python3 scripts/make-icons.py
```

### Lint and build

```bash
npm run lint
npm run build
```

The build writes a signed-ready zip to `web-ext-artifacts/`. It contains only `manifest.json`, `src/`, and `icons/`.

### File tree

```text
manifest.json            Firefox MV3 manifest
PRIVACY.md               privacy policy for the AMO listing
src/
  lib.js                 pure shared logic (UMD; also loaded by Node tests)
  background.js          settings cache, per-tab stats, badge, message router
  guard-main.js          MAIN-world window.open guard
  mask.js                form masking + overlay scanner
  popup.html/.js         toolbar popup
  options.html/.js       settings page
  onboarding.html/.js   site-access onboarding page
  ui.css                 shared styles for popup, options and onboarding (light/dark)
icons/                   generated 16/32/48/96/128 PNGs
demo/                    manual test bench
test/lib.test.js         unit tests
scripts/make-icons.py    icon generator
scripts/amo-sign.sh      AMO API signing helper (reads ~/.config/mask/amo.env)
docs/AGENT.md            settings schema and message API for a future agent
docs/AMO_SUBMISSION.md   listing metadata and submission checklist
```

### Settings schema and future SI agent

Settings are a plain JSON object stored under `browser.storage.local` key `settings`. See [`docs/AGENT.md`](docs/AGENT.md) for the schema and the background message API. v0 exposes no remote control surface; a future Sovereign Passport agent could manage Mask locally through the same messages, with user consent.

---

## Roadmap

- “Zap this popup” picker: click an unwanted element, hide it, and remember the choice per site.
- Per-site granular overrides (pause only Mask, only the popup filter, or only the scripted-popup guard).
- Import/export settings and persona.
- Additional interface languages.
- A local settings interface for a future Sovereign Passport SI agent.

---

## Sovereign Passport

Mask is a small companion experiment to [Sovereign Passport](https://github.com/Sovereign-Passport/passport): your identity belongs to you, your relationships are yours, and the web should receive a stand-in until you choose to share more.

*At the hearth of your communities.*

MIT License — see [LICENSE](LICENSE).
