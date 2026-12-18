# Firefox Add-ons (AMO) release checklist

This document prepares Mask v0.1.3 for submission to [addons.mozilla.org](https://addons.mozilla.org/). Submitting a listed add-on requires a Mozilla developer account and acceptance of the AMO developer agreement; those steps must be completed by the project owner in the AMO Developer Hub.

## 1. Build and verify the package

From the repository root:

```bash
node --test test/*.test.js
npm run lint
npm run build
```

The package in `web-ext-artifacts/` must contain only:

```text
manifest.json
src/
icons/
```

`manifest.json` must be at the root of the zip. Version must be `0.1.3` and match `package.json`.

## 2. Create the AMO listing

Sign in at <https://addons.mozilla.org/developers/> with the account that should own the add-on (for example, the Sovereign-Passport account), then choose **Submit a New Add-on**.

Recommended listing values:

| Field | Value |
|---|---|
| Add-on name | Mask — stand-in persona & popup filter |
| Suggested slug | `mask` (if available) |
| Summary | Presents a fake persona to personal-data forms and neutralizes unwanted popups. Your real identity stays with you. |
| Category | Privacy & Security |
| License | MIT License |
| Homepage | https://github.com/Sovereign-Passport/mask |
| Support site | https://github.com/Sovereign-Passport/mask/issues |
| Privacy policy | https://github.com/Sovereign-Passport/mask/blob/main/PRIVACY.md |
| Version | 0.1.3 |
| Distribution | **On this site (listed on AMO)** for public availability |

### Long description

> Mask gives websites a fictional stand-in persona instead of your real personal data, and neutralizes popup and overlay noise that matches typical unwanted phrases such as “Accept all”, “Subscribe to our newsletter”, or “Enable notifications”.
>
> Mask is local-only. It makes no network requests, has no telemetry, stores no real identity, and requires no VPN or account.
>
> **Mask** fills personal-data forms — including popups and third-party iframes — with a fictional persona: name, email, phone, address, birthdate, and company. Fictional values use reserved `@example.com` addresses, `555-01xx` numbers, and a fictional address. Mask marks filled fields with a dashed outline; start typing in a field to replace the stand-in and Mask will not refill it. It skips login, password, payment, search, hidden, and already-filled fields, and respects Firefox's autofill.
>
> **Popup filter** looks for popup-like overlays whose text matches an editable keyword list (English, French, and Spanish phrases by default). It prefers “Reject all” buttons on cookie banners, never clicks “Accept all”, hides matching overlays, and releases common page scroll locks. Normal page content is left alone.
>
> **Scripted popup guard** allows `window.open` only after a real click or key press and blocks background popups.
>
> **Whitelist** lets you pause Mask, the popup filter, and the scripted-popup guard on a site from the popup or directly in Settings, then resume it from Settings. Settings also offers a recent-site shortcut and a manual hostname field for Firefox for Android, where the toolbar popup can be hard to reach.
>
> Everything protective is on by default. Settings live only in your Firefox profile. If a site wants the real person, it must ask.

### Permissions justification

- **`storage`** — stores settings, the fictional persona, keywords, and paused sites locally in the Firefox profile. No remote storage.
- **Host access (`<all_urls>`)** — declared as both install-time host access and optional runtime host access. It runs local content scripts on pages and frames to find personal-data fields and popup-like overlays. No data is sent anywhere; there are no network requests. Firefox MV3 treats host access as optional; if it is not granted at install, Mask opens an onboarding page (`src/onboarding.html`) and provides an **Allow site access** button in the popup and Settings. The button calls `browser.permissions.request({ origins: ["<all_urls>"] })` from a user gesture.
- **No other permissions** are requested. The scripted-popup guard is a page-world content script and needs no additional permission.

### Data collection declaration

- Select **This add-on does not collect or transmit any data**.
- The manifest already declares `browser_specific_settings.gecko.data_collection_permissions.required = ["none"]`.

### Notes for reviewers

- No remote code, no `eval`, no network requests, no analytics, no third-party assets.
- Plain source code; there is no build step. The submitted zip is the source.
- `src/guard-main.js` runs in the page's main world and wraps `window.open` to block popups that occur without a recent user gesture.
- `src/onboarding.html` / `src/onboarding.js` explain and request the optional `<all_urls>` host permission from a click. They open automatically after install or update only when that permission is missing. No data leaves the browser.
- `src/mask.js` runs in the isolated content-script world and:
  - fills empty personal fields with the fictional persona, skipping passwords, payment fields, search fields, hidden/offscreen fields, and non-empty fields;
  - scans only popup-like overlays, clicks a reject-style control when present, and hides overlays matching the keyword list.
- Demo test page and manual test steps are in `demo/` and the README:
  `python3 -m http.server 8088 --directory demo`, then open `http://localhost:8088`.
- Source repository: https://github.com/Sovereign-Passport/mask

## 3. Screenshots

AMO listings should include 1–3 screenshots at 1280×800 (PNG or JPEG). Capture them from real Firefox with Mask loaded:

1. The demo page showing the personal form filled with dashed stand-in values and the activity log.
2. The toolbar popup showing the stand-in persona, toggles, activity breakdown, and the whitelist pause button.
3. Optional: the demo cookie banner / newsletter modal being neutralized, or the Settings page.

## 4. Submit and wait for review

1. Upload the zip from `web-ext-artifacts/` for version `0.1.3`.
2. Choose the listed distribution option for public availability on AMO.
3. Complete the listing fields, screenshots, and reviewer notes above.
4. Submit for review. Listed add-ons are reviewed by Mozilla; review can take days. Watch the developer account email and respond to any reviewer questions.
5. Once approved, the public listing will be at `https://addons.mozilla.org/firefox/addon/<slug>/`; add that link to the README and GitHub repository.

## 5. Alternative: immediate self-distributed signed build

If you want a signed build immediately while a listed review is pending:

1. In the AMO Developer Hub, submit the same zip with **On your own site (unlisted)** distribution.
2. Download the signed `.xpi`.
3. Attach it to a GitHub Release and link it from the README.

An unlisted signed `.xpi` installs in regular Firefox, but is not discoverable in AMO search.

## 6. CLI signing with the AMO API

Mozilla's developer API uses JWT credentials generated in the AMO Developer Hub. `web-ext` (version 8 and later; version 10 is current) uses the API v5 submission endpoints and handles the JWT itself. No manual token creation is needed.

### Get your API credentials

1. Create or sign in to an account at <https://addons.mozilla.org/developers/>.
2. Open <https://addons.mozilla.org/en-US/developers/addon/api/key/>. If you are on the new Developer Hub preview and cannot find API keys, switch back to the classic hub; the credentials page remains available there.
3. Accept the API terms if prompted, then generate a new API key.
4. Copy both values:
   - **API key / JWT issuer** — short value such as `user:12345:678`.
   - **API secret / JWT secret** — long value; treat it like a password. If it is lost or exposed, revoke it and generate a new key.
5. Store them outside the repository, for example in `~/.config/mask/amo.env`:

```bash
mkdir -p ~/.config/mask
chmod 700 ~/.config/mask
nano ~/.config/mask/amo.env
chmod 600 ~/.config/mask/amo.env
```

File contents:

```dotenv
AMO_API_KEY=user:12345:678
AMO_API_SECRET=replace-with-the-long-secret
```

Never paste the secret into chat, an issue, or a commit. The repository `.gitignore` excludes `.env` and `*.env` files.

### Sign an unlisted build

Requires `web-ext` 10 (Node.js 22+) or a compatible version 8+. The helper script checks the credential file permissions, loads `~/.config/mask/amo.env`, and signs without putting the secret on the command line:

```bash
./scripts/amo-sign.sh unlisted
```

Manual equivalent:

```bash
set -a
. "$HOME/.config/mask/amo.env"
set +a

web-ext sign \
  --source-dir . \
  --artifacts-dir web-ext-artifacts \
  --channel=unlisted \
  --api-key="$AMO_API_KEY" \
  --api-secret="$AMO_API_SECRET" \
  --ignore-files 'demo' 'demo/**' 'scripts' 'scripts/**' 'test' 'test/**' \
    'README.md' 'PRIVACY.md' 'LICENSE' 'package.json' 'docs' 'docs/**' \
    '.gitignore' 'web-ext-artifacts/**'
```

- On the first run, `web-ext` creates the add-on record under the API-key account if it does not exist yet, using the manifest GUID `mask@sovereign-passport.id`, and uploads the current manifest version (currently `0.1.3`).
- When signing succeeds, the signed `.xpi` is downloaded into `web-ext-artifacts/`. This is the file to attach to a GitHub Release and distribute on your own site.
- An unlisted build installs in regular Firefox but is not searchable on AMO. It is still subject to Mozilla's add-on policies and review.
- The helper waits up to 30 minutes for approval (`AMO_APPROVAL_TIMEOUT` overrides this in milliseconds). If it reports **Approval: timeout exceeded**, the version was already uploaded successfully: **do not upload the same version again**. Open the Developer Hub URL printed in the error, wait for the version to be approved, and download the signed `.xpi` from that page. For a non-blocking upload, use `AMO_APPROVAL_TIMEOUT=0 ./scripts/amo-sign.sh unlisted`; web-ext prints the Developer Hub URL and exits.

### Sign or submit a listed build

`web-ext` 8+ can also submit to the listed channel. Helper: `./scripts/amo-sign.sh listed`. Manual equivalent:

```bash
web-ext sign \
  --source-dir . \
  --artifacts-dir web-ext-artifacts \
  --channel=listed \
  --api-key="$AMO_API_KEY" \
  --api-secret="$AMO_API_SECRET" \
  --ignore-files 'demo' 'demo/**' 'scripts' 'scripts/**' 'test' 'test/**' \
    'README.md' 'PRIVACY.md' 'LICENSE' 'package.json' 'docs' 'docs/**' \
    '.gitignore' 'web-ext-artifacts/**'
```

However, a listed submission requires listing metadata — name, summary, license, categories for each compatible app, and ideally screenshots and support details. For the first public listing it is usually simpler to let `web-ext sign --channel=unlisted` create the add-on record, then complete the listing in the AMO Developer Hub using the values in sections 2–4 (or pass a metadata JSON file with `--amo-metadata`).

The API base URL used by `web-ext` is `https://addons.mozilla.org/api/v5/`. The older signing API v4 is frozen and only needed for legacy automation; `web-ext` 10 uses v5 automatically.

## 7. After publication

- Verify installing the signed build from AMO in a clean Firefox profile.
- Check the toolbar icon placement (`default_area: "navbar"` for new installs).
- Confirm the activity badge appears on the demo page after fields are masked or popups are neutralized.
- Keep the GitHub release and AMO version numbers aligned.
