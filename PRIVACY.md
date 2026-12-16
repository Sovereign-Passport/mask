# Mask privacy policy

**Last updated: 2026-12-16**

Mask is a Firefox add-on that presents a fictional stand-in persona to personal-data forms and neutralizes unwanted popups. It is designed to work entirely inside your browser.

## What Mask does not do

- Mask does **not** collect, transmit, sell, share, or rent personal data.
- Mask does **not** operate any server, account system, analytics, telemetry, or advertising.
- Mask does **not** make network requests.
- Mask does **not** download or execute remote code.
- Mask does **not** ask for, store, or autofill your real personal information.

## What is stored locally

Mask stores the following in your Firefox profile using `browser.storage.local`:

- your settings (which protections are enabled);
- the fictional stand-in persona (name, email, phone, address, birthdate, company);
- your popup keyword list;
- the hostnames you have paused/whitelisted.

Per-tab activity counts (fields masked, popups neutralized, scripted popups blocked) are kept in memory only and reset on navigation or when Firefox restarts.

This local data never leaves your browser and is not visible to the Mask project or anyone else. Removing the add-on removes its local storage according to Firefox's normal extension-removal behavior.

## Permissions

- **`storage`** — save your settings, fictional persona, keywords, and paused-site list locally.
- **Host access for all sites (`<all_urls>`)** — let Mask's local content scripts inspect forms and popup-like overlays on pages and embedded frames so it can fill fields with the stand-in persona and hide matching overlays. Firefox treats this as an optional permission: Mask asks for it at install, or later through its onboarding page, popup, or Settings if it was not granted. Mask does not read or transmit page content anywhere.

## Fictional data

Mask uses reserved fictional values such as `@example.com` email addresses, `555-01xx` phone numbers, and a fictional street address and company. If you submit a form containing Mask's stand-in values, those fictional values are sent to that website by the browser just like any other form submission. Mask itself does not send them.

If you replace a stand-in value with your real information, that information is handled by the website you are using under that website's own privacy policy. Mask does not store or transmit it.

## Changes

If this policy changes, the updated version will be published in the project repository:

https://github.com/Sovereign-Passport/mask

## Contact

Questions or concerns can be raised through the public issue tracker:

https://github.com/Sovereign-Passport/mask/issues
