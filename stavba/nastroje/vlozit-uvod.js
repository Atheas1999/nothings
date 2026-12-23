#!/usr/bin/env node
/* nothings.me – vložení malých souborů přímo do úvodní stránky (me245), do deníku (me390, app.html: domeny.js a denik.js)
   a do ostatních stránek služby (me698: domeny.js).
   Kvůli rychlosti prvního vykreslení (PageSpeed) je úvod nestahuje zvlášť:
     - js/domeny.js       → <script data-vlozeno="domeny.js">…</script>
     - fonts/fonts.css    → <style data-vlozeno="fonts.css">…</style>  (jen písma, která úvod používá)
   Zdrojem pravdy zůstávají soubory v web/. Po jejich změně:
     node stavba/nastroje/vlozit-uvod.js web --zapis   (a pak csp-otisky.js web --zapis)
   Bez --zapis jen zkontroluje, že vložené kopie odpovídají souborům (spouští pust-testy.sh). */
'use strict';
const fs = require('fs'), path = require('path');
const dir = process.argv[2], zapis = process.argv.includes('--zapis');
if (!dir) { console.error('použití: vlozit-uvod.js <web> [--zapis]'); process.exit(2); }
// me247: bez Schibsted Grotesk. Na úvodu je jen záložním písmem za Satoshi, a protože se Satoshi načítá
// až po vykreslení (me244), prohlížeč by ho zbytečně stahoval (kolem 50 KiB). Záloha je tu systémové písmo.
const RODINY = ['Spectral', 'Courier Prime', 'Satoshi']; // me398: Satoshi z vlastní domény

const domeny = fs.readFileSync(path.join(dir, 'js/domeny.js'), 'utf8').trim();
const css = fs.readFileSync(path.join(dir, 'fonts/fonts.css'), 'utf8');
const pisma = (css.match(/@font-face\s*\{[^}]*\}/g) || [])
  .filter(b => RODINY.some(r => b.includes("font-family: '" + r + "'")))
  .map(b => b.replace(/\s+/g, ' ')).join('\n');
if (/<\/script/i.test(domeny) || /<\/style/i.test(pisma)) { console.error('vlozit-uvod: obsah nejde vložit'); process.exit(1); }

const nScript = '<script data-vlozeno="domeny.js">\n' + domeny + '\n</script>';
const nStyle = '<style data-vlozeno="fonts.css">\n' + pisma + '\n</style>';
// me390: deník (app.html) si oba malé skripty, které běží jako první, taky nese v sobě.
// Dřív blokovaly vykreslení každého deníku (PageSpeed: kolem 500 ms na mobilu).
const denik = fs.readFileSync(path.join(dir, 'js/denik.js'), 'utf8').trim();
if (/<\/script/i.test(denik)) { console.error('vlozit-uvod: denik.js nejde vložit'); process.exit(1); }
const vloz = (jmeno, obsah) => '<script data-vlozeno="' + jmeno + '">\n' + obsah + '\n</script>';
const vzor = jmeno => new RegExp('<script data-vlozeno="' + jmeno.replace('.', '\\.') + '">[\\s\\S]*?<\\/script>|<script src="\\/js\\/' + jmeno.replace('.', '\\.') + '\\?v=[^"]*"><\\/script>');

const zmeny = [];
let spatne = false;
const zpracuj = (soubor, uprav, kontrola) => {
  const p = path.join(dir, soubor);
  const s = fs.readFileSync(p, 'utf8');
  const n = uprav(s);
  if (!kontrola(n)) { console.error('vlozit-uvod: v ' + soubor + ' chybí místo pro vložení'); process.exit(1); }
  if (n === s) return;
  if (!zapis) { console.error('vlozit-uvod: ŠPATNĚ, ' + soubor + ' má zastaralou kopii (spusť s --zapis)'); spatne = true; return; }
  fs.writeFileSync(p, n); zmeny.push(soubor);
};
// me720: journals.html too
for (const soubor of ['index.html', 'journals.html']) zpracuj(soubor,
  s => s.replace(/<script data-vlozeno="domeny\.js">[\s\S]*?<\/script>|<script src="\/js\/domeny\.js\?v=[^"]*"><\/script>/, () => nScript)
        .replace(/<style data-vlozeno="fonts\.css">[\s\S]*?<\/style>|<link rel="stylesheet" href="\/fonts\/fonts\.css\?v=[^"]*">/, () => nStyle),
  n => n.includes(nScript) && n.includes(nStyle));
const aDomeny = vloz('domeny.js', domeny), aDenik = vloz('denik.js', denik);
zpracuj('app.html',
  s => s.replace(vzor('domeny.js'), () => aDomeny).replace(vzor('denik.js'), () => aDenik),
  n => n.includes(aDomeny) && n.includes(aDenik));
// me698: the other pages of the site carry domeny.js inside too. As a separate file it was fetched again on every
// click (the /js/ files are revalidated each time) and held back the first paint by about a quarter of a second.
// The Features subpages and terms, privacy, changes, refunds are generated from features.html and stranka.html.
for (const soubor of ['features.html', 'pricing.html', 'stranka.html', 'start.html', 'report.html']) {
  zpracuj(soubor, s => s.replace(vzor('domeny.js'), () => aDomeny), n => n.includes(aDomeny));
}
if (spatne) process.exit(1);
console.log(zmeny.length ? 'vlozit-uvod: zapsáno do ' + zmeny.join(', ') : 'vlozit-uvod: ok, vložené kopie odpovídají souborům');
