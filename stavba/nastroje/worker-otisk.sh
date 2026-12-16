#!/bin/sh
# nothings.me - the Cloudflare Worker, made small always the same way, with its fingerprint (me693).
#
# The Worker (floral-wind-9457) is not deployed from GitHub: the small form of
# stavba/cloudflare/worker.js is pasted into the Cloudflare editor by hand. This script makes
# that small form with a pinned esbuild and fixed switches, so the same source always gives the
# same bytes, and says whether it is what stavba/cloudflare/NASAZENO.txt records as live.
#
#   sh stavba/nastroje/worker-otisk.sh            prints size and fingerprint, compares with NASAZENO.txt
#   sh stavba/nastroje/worker-otisk.sh <file>     also writes the small form into <file> (to paste)
#
# No --charset=utf8: letters with accents are written as \xNN, so the text survives the clipboard.
# After a deploy, put the new line into NASAZENO.txt (version id from Cloudflare, date, fingerprint, bytes, commit).
set -e
cd "$(dirname "$0")/../cloudflare"
ESBUILD="esbuild@0.24.2"
TMP="$(mktemp)"; trap 'rm -f "$TMP"' EXIT
npx -y "$ESBUILD" worker.js --minify --format=esm --log-level=error > "$TMP"
BAJTU=$(wc -c < "$TMP" | tr -d ' ')
OTISK=$(sha256sum "$TMP" | cut -c1-16)
echo "worker.js small form: $BAJTU bytes, sha256 starts $OTISK ($ESBUILD --minify --format=esm)"
[ -n "$1" ] && cp "$TMP" "$1" && echo "written into $1"
ZIVE=$(grep -v '^#' NASAZENO.txt | grep . | tail -1)
ZIVY_OTISK=$(echo "$ZIVE" | awk '{print $3}')
if [ "$OTISK" = "$ZIVY_OTISK" ]; then
  echo "ok: the same as the live version ($ZIVE)"
else
  echo "DIFFERENT from the live version ($ZIVE): worker.js changed since the last deploy, or NASAZENO.txt is out of date"
  exit 1
fi
