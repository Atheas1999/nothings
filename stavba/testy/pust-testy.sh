#!/bin/sh
# nothings.me – pustí všechny testy proti hotovému balíku.
#   sh pust-testy.sh <složka s balíkem nothings.me>
# Poprvé si testy samy doinstalují, co potřebují (jsdom, react, dompurify).
set -e
ME_DIR="$(cd "$1" && pwd)"; export ME_DIR
cd "$(dirname "$0")"
[ -d node_modules/jsdom ] || npm i jsdom react@18.3.1 react-dom@18.3.1 dompurify@3 --silent
SPADLO=""
for t in t-denik.js t-app.js t-app2.js t-start.js t-jmeno650.js t-inst.js t-admin.js t-text.js t-bezpecnost.js t-domena86.js t-hlaseni87.js t-vlozeni139.js t-paticka142.js t-zaloha144.js t-karty218.js t-feed221.js t-souhlas258.js t-blog274.js t-rest281.js t-stranka284.js t-paddle285.js t-zamek367.js t-zamek387.js t-hlaseni370.js t-prihlaseni417.js t-pismo418.js t-predem456.js t-stranky513.js t-seo514.js t-seznam516.js t-menu521.js t-predani560.js t-email560.js t-prevzeti560.js t-heslo560.js t-plocha561.js t-posli564.js t-emaily564.js t-kroky566.js t-zamek587.js t-nahledy587.js t-feed599.js t-rychle613.js t-prazdny649.js t-ulozeno654.js t-odkaz614.js t-log620.js t-datum655.js t-prevod621.js t-prazdny622.js t-zacatek624.js t-now627.js t-pruvodce640.js t-kos648.js t-adresa656.js t-nadpis657.js t-menu659.js t-zalozky660.js t-kolekce661.js t-jedenlog663.js t-ukazky664.js t-links672.js t-featlinks673.js t-prazdne685.js t-agenti704.js t-vyhlazeni706.js t-web707.js t-krizek708.js t-everything721.js t-everything722.js t-everything724.js t-menu725.js t-everything727.js t-everything728.js t-everything729.js t-everything730.js t-everything738.js t-papir740.js t-novy-denik744.js t-editor746.js t-me749.js t-me750.js t-now751.js t-sousedi755.js t-featme757.js t-everything758.js t-me762.js t-verze759.js t-domov763.js t-bledn766.js t-fotka776.js t-pisma779.js t-editor781.js t-odkazy784.js t-backlinks785.js t-log786.js t-me790.js; do
  echo "== $t"
  # me587: the test's own exit code counts (a pipe into grep used to hide failures)
  if node "$t" > .vystup-testu 2>&1; then kod=0; else kod=$?; fi
  grep -v "Not implemented" .vystup-testu || true
  if [ "$kod" -ne 0 ]; then SPADLO="$SPADLO $t"; fi
done
rm -f .vystup-testu
if [ -n "$SPADLO" ]; then echo "SPADLO:$SPADLO"; exit 1; fi
echo "== uvod-seznam"
node ../nastroje/uvod-seznam.js "$ME_DIR"
echo "== vlozit-uvod"
node ../nastroje/vlozit-uvod.js "$ME_DIR"
echo "== predvykresli"
node ../nastroje/predvykresli.js "$ME_DIR"
echo "== csp-otisky"
node ../nastroje/csp-otisky.js "$ME_DIR"
