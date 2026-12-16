#!/usr/bin/env bash
# Sign Mask for Firefox Add-ons through the AMO Submission API.
# Usage: scripts/amo-sign.sh [unlisted|listed]
set -euo pipefail

channel="${1:-unlisted}"
if [[ "$channel" != "unlisted" && "$channel" != "listed" ]]; then
  echo "Usage: $0 [unlisted|listed]" >&2
  exit 2
fi
# AMO review can take longer than a few minutes. Set to 0 to upload and return
# immediately; the printed Developer Hub URL can be used to download later.
approval_timeout="${AMO_APPROVAL_TIMEOUT:-1800000}"

repo_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
env_file="${AMO_ENV_FILE:-$HOME/.config/mask/amo.env}"

if [[ ! -f "$env_file" ]]; then
  echo "Missing AMO credential file: $env_file" >&2
  echo "Create it with AMO_API_KEY and AMO_API_SECRET, then run: chmod 600 $env_file" >&2
  exit 1
fi

if stat -c '%a' "$env_file" >/dev/null 2>&1; then
  mode="$(stat -c '%a' "$env_file")"
else
  mode="$(stat -f '%Lp' "$env_file")"
fi
if [[ "$mode" != "600" && "$mode" != "400" ]]; then
  echo "Refusing: $env_file has permissions $mode; run: chmod 600 $env_file" >&2
  exit 1
fi

amo_key=""
amo_secret=""
while IFS= read -r line || [[ -n "$line" ]]; do
  line="${line%$'\r'}"
  [[ -z "$line" || "$line" == \#* ]] && continue
  key="${line%%=*}"
  value="${line#*=}"
  case "$key" in
    AMO_API_KEY) amo_key="$value" ;;
    AMO_API_SECRET) amo_secret="$value" ;;
    *) echo "Ignoring unknown key in $env_file: $key" >&2 ;;
  esac
done < "$env_file"

if [[ -z "$amo_key" || -z "$amo_secret" ]]; then
  echo "Missing AMO_API_KEY or AMO_API_SECRET in $env_file" >&2
  exit 1
fi

if command -v web-ext >/dev/null 2>&1; then
  web_ext=(web-ext)
elif command -v npx >/dev/null 2>&1; then
  web_ext=(npx --yes web-ext@10)
else
  echo "web-ext not found. Install Node.js 22+ and web-ext 10, or make npx available." >&2
  exit 1
fi

if command -v node >/dev/null 2>&1; then
  node_major="$(node -p 'process.versions.node.split(".")[0]')"
  if (( node_major < 22 )); then
    echo "web-ext 10 requires Node.js 22+ (current: $(node --version))." >&2
    exit 1
  fi
fi

cd "$repo_dir"
version="unknown"
if command -v node >/dev/null 2>&1; then
  version="$(node -p "require('./manifest.json').version" 2>/dev/null || echo unknown)"
fi
echo "Signing Mask ${version} for the ${channel} channel..."
if [[ "$channel" == "listed" ]]; then
  echo "Note: listed submission needs the AMO listing metadata; see docs/AMO_SUBMISSION.md."
fi

WEB_EXT_API_KEY="$amo_key" WEB_EXT_API_SECRET="$amo_secret" \
  "${web_ext[@]}" sign \
  --source-dir . \
  --artifacts-dir web-ext-artifacts \
  --channel="$channel" \
  --approval-timeout="$approval_timeout" \
  --ignore-files \
    'demo' 'demo/**' \
    'scripts' 'scripts/**' \
    'test' 'test/**' \
    'README.md' 'PRIVACY.md' 'LICENSE' 'package.json' \
    'docs' 'docs/**' \
    '.gitignore' 'web-ext-artifacts/**'
