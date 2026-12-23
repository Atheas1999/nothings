#!/usr/bin/env node
/* nothings.me - the list "In every journal" on the front page (me682).
   The list is built from the topic cards of features.html, so the front page and Features
   always say the same thing: name, sentence and "More about ..." come from there.
   Since me690 the link stands on a line of its own under the sentence.
   Only the grouping (Write, Keep, Yours) lives here.
     node stavba/nastroje/uvod-seznam.js web --zapis   writes the list into index.html
     node stavba/nastroje/uvod-seznam.js web           only checks it is up to date (pust-testy.sh) */
'use strict';
const fs = require('fs'), path = require('path');
const dir = process.argv[2], zapis = process.argv.includes('--zapis');
if (!dir) { console.error('usage: uvod-seznam.js <web> [--zapis]'); process.exit(2); }

const SKUPINY = [
  ['write', 'Write', ['posts', 'log', 'now', 'links', 'me']],
  ['keep', 'Keep', ['collections', 'pages']],
  ['yours', 'Yours', ['settings']]
];
// me785: topics that are only in Features and the Guide; the front page list ends with eight (decided 20 December 2026)
const JEN_FEATURES = ['backlinks'];
const CISLA = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const OD = '<!-- uvod-seznam: from features.html, do not edit by hand (stavba/nastroje/uvod-seznam.js) -->';
const DO = '<!-- uvod-seznam: end -->';

const feat = fs.readFileSync(path.join(dir, 'features.html'), 'utf8');
const temata = {};
const re = /<a class="r-tema" href="\/features\/([a-z]+)">\s*<div>\s*<h2>([\s\S]*?)<\/h2>\s*<p>([\s\S]*?)<\/p>\s*<span class="f-tl">([\s\S]*?)<\/span>/g;
let m;
while ((m = re.exec(feat))) {
  if (JEN_FEATURES.indexOf(m[1]) !== -1) continue;
  const nazev = m[2].replace(/<span class="f-e"[^>]*>[\s\S]*?<\/span>/g, '').replace(/<[^>]+>/g, '').trim();
  temata[m[1]] = { nazev: nazev, veta: m[3].trim(), vic: m[4].replace(/<[^>]+>/g, '').trim() };
}
const vsechna = Object.keys(temata);
const zarazena = [].concat(...SKUPINY.map(s => s[2]));
const chybi = vsechna.filter(k => zarazena.indexOf(k) === -1), navic = zarazena.filter(k => !temata[k]);
if (!vsechna.length || chybi.length || navic.length) {
  console.error('uvod-seznam: BROKEN, topics in features.html and the groups here differ' +
    (chybi.length ? ' (not in a group: ' + chybi.join(', ') + ')' : '') + (navic.length ? ' (not in features.html: ' + navic.join(', ') + ')' : ''));
  process.exit(1);
}
for (const k of vsechna) {
  const t = temata[k];
  if (/<(?!\/?(a|b|i|em|strong)\b)/i.test(t.veta) || /<script|on[a-z]+=/i.test(t.veta)) { console.error('uvod-seznam: unexpected markup in ' + k); process.exit(1); }
}

const radek = k => {
  const t = temata[k];
  return '<div class="us-radek"><h3>' + t.nazev + '</h3><p>' + t.veta + '</p><p class="us-vic"><a href="/features/' + k + '">' + t.vic + '</a></p></div>';
};
const blok = [OD,
  '<p class="us-uvod">' + (CISLA[vsechna.length] || vsechna.length) + ' things. Use what you like, leave the rest.</p>',
  '<nav class="us-zalozky" aria-label="Show" hidden><button type="button" class="on" aria-pressed="true" data-skupina="">All</button>' +
    SKUPINY.map(s => '<button type="button" aria-pressed="false" data-skupina="' + s[0] + '">' + s[1] + '</button>').join('') + '</nav>']
  .concat(SKUPINY.map(s => '<div class="us-skupina" data-skupina="' + s[0] + '"><p class="us-stitek">' + s[1] + '</p>\n' + s[2].map(radek).join('\n') + '\n</div>'))
  .concat([DO]).join('\n');

const p = path.join(dir, 'index.html');
const s = fs.readFileSync(p, 'utf8');
const a = s.indexOf(OD), b = s.indexOf(DO);
if (a === -1 || b === -1 || b < a) { console.error('uvod-seznam: BROKEN, index.html has no place for the list'); process.exit(1); }
const n = s.slice(0, a) + blok + s.slice(b + DO.length);
if (n === s) { console.log('uvod-seznam: ok, the front page list matches features.html'); process.exit(0); }
if (!zapis) { console.error('uvod-seznam: BROKEN, the front page list is out of date (run with --zapis)'); process.exit(1); }
fs.writeFileSync(p, n);
console.log('uvod-seznam: written into index.html');
