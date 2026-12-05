#!/bin/sh
# nothings.me – pustí všechny testy proti hotovému balíku.
#   sh pust-testy.sh <složka s balíkem nothings.me>
# Poprvé si testy samy doinstalují, co potřebují (jsdom, react, dompurify).
set -e
ME_DIR="$(cd "$1" && pwd)"; export ME_DIR
cd "$(dirname "$0")"
[ -d node_modules/jsdom ] || npm i jsdom react@18.3.1 react-dom@18.3.1 dompurify@3 --silent
for t in t-denik.js t-app.js t-app2.js t-start.js t-inst.js t-admin.js t-text.js t-bezpecnost.js t-domena86.js t-hlaseni87.js t-vlozeni139.js t-paticka142.js t-zaloha144.js t-karty218.js t-feed221.js t-souhlas258.js t-blog274.js t-rest281.js t-stranka284.js t-paddle285.js t-zamek367.js t-zamek387.js t-hlaseni370.js t-prihlaseni417.js t-pismo418.js t-predem456.js t-stranky513.js t-seo514.js t-seznam516.js t-menu521.js t-predani560.js t-email560.js t-prevzeti560.js t-heslo560.js t-plocha561.js t-posli564.js t-emaily564.js t-kroky566.js; do
  echo "== $t"
  node "$t" 2>&1 | grep -v "Not implemented"
done
echo "== vlozit-uvod"
node ../nastroje/vlozit-uvod.js "$ME_DIR"
echo "== predvykresli"
node ../nastroje/predvykresli.js "$ME_DIR"
echo "== csp-otisky"
node ../nastroje/csp-otisky.js "$ME_DIR"
