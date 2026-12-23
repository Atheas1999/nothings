#!/bin/bash
# Útočné testy pravidel: bash pust.sh <složka balíku>
# Potřebuje Javu 17+ a jednou `npm install` v téhle složce.
set -e -o pipefail
cd "$(dirname "$0")"
B="${1:?Zadej složku balíku, např. ../../nothings-me-20261114me32}"
rm -rf pravidla-pod-testem && mkdir pravidla-pod-testem
cp "$B/firestore.rules" "$B/storage.rules" "$B/js/core.js" pravidla-pod-testem/
# BETA: balík má v pravidlech datum konce bety, do kterého smí psát každý deník.
# Hlavní testy potřebují zkoušet vypršení zkušební doby, proto pro ně datum
# posouvám do minulosti. Skutečné datum zkouší t-beta.js na nezměněné kopii.
cp pravidla-pod-testem/firestore.rules pravidla-pod-testem/firestore-beta.rules
sed -i -E 's/timestamp\.date\([0-9]+, [0-9]+, [0-9]+\)/timestamp.date(2020, 1, 1)/' pravidla-pod-testem/firestore.rules
sed -i -E 's/const KONEC_BETY = Date\.UTC\([0-9]+, [0-9]+, [0-9]+\)/const KONEC_BETY = Date.UTC(2020, 0, 1)/' pravidla-pod-testem/core.js
if [ ! -d node_modules ]; then echo "Nejdřív pusť: npm install"; exit 1; fi
NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost ./node_modules/.bin/firebase emulators:exec --only firestore,storage --project demo-nothings "node t-pravidla.js && node t-ukladani.js && node t-smazani.js && node t-smazani-app.js && node t-beta.js && node t-prispevky.js && node t-blog.js && node t-hlaseni.js && node t-koncepty.js && node t-zmeny.js && node t-zamky.js && node t-audit.js && node t-spravci-blogu.js && node t-audit1205.js && node t-obdobi554.js && node t-email560.js && node t-feed599.js && node t-logy.js && node t-nyni.js && node t-odkazy.js && node t-agenti704.js && node t-web707.js && node t-me749.js && node t-now751.js && node t-domov763.js" 2>&1 | grep -v -E "^(i  |⚠  |✔  )|^$|@firebase/firestore|^(evaluation error|false for|Null value error)" 

