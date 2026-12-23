#!/usr/bin/env node
/* nothings.me – předvykreslení textových stránek (me348).

   Stránky /terms, /privacy, /changes a /refunds dřív měly v HTML prázdný nadpis
   i obsah a všechno doplnil až JavaScript. Nástroje, které JavaScript nespouštějí
   (náhledy odkazů, čtečky, AI asistenti), viděly prázdnou stránku a prohlížeč
   musel na text čekat.

   Tenhle nástroj vezme web/stranka.html a texty z web/js/texty.js a pro každou
   stránku vyrobí hotový soubor web/<stránka>.html s textem přímo v kódu (stejným
   vykreslením jako v prohlížeči, window.nothingsVykresliText). Skript ve stránce
   pak už nic nevykresluje znovu, jen doplní filtr a zvýraznění; verzi upravenou
   v administraci (databáze) dál stáhne a případně vymění jako dřív.

       node stavba/nastroje/predvykresli.js web --zapis   (po každé změně stranka.html nebo texty.js)
       node stavba/nastroje/predvykresli.js web           (jen kontrola, dělá pust-testy.sh)
*/
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { JSDOM } = require(path.join(__dirname, '..', 'testy', 'node_modules', 'jsdom'));

const slozka = process.argv[2];
const zapis = process.argv.includes('--zapis');
if (!slozka) { console.error('použití: node predvykresli.js <složka web> [--zapis]'); process.exit(2); }

const sablona = fs.readFileSync(path.join(slozka, 'stranka.html'), 'utf8');
const textyJs = fs.readFileSync(path.join(slozka, 'js', 'texty.js'), 'utf8');

// texty.js v prázdném okně: dá NOTHINGS_TEXTY a nothingsVykresliText
const okno = new JSDOM('<!DOCTYPE html><div id="k"></div>', { runScripts: 'outside-only' }).window;
okno.eval(textyJs);
const TEXTY = okno.NOTHINGS_TEXTY;

// me413: hlavní skript stránky (ten s nothingsVykresliText). Po vykreslení se pustí i v nástroji, aby
// v HTML byl hotový i filtr na /changes a tučné druhy (New:, Better:…). Dřív je doplnil až prohlížeč po
// stažení skriptů a text pod úvodem při tom sjel dolů.
const hlavniSkript = [...sablona.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes('nothingsVykresliText(kam'));
if (!hlavniSkript) { console.error('predvykresli: v stranka.html chybí hlavní skript'); process.exit(2); }
function doladeno(slug, otiskTextu, obsah) {
  const w = new JSDOM('<!DOCTYPE html><html><body><main><p class="stitek"></p><h1 id="nazev"></h1><div id="text" data-otisk="' + otiskTextu + '">' + obsah + '</div></main></body></html>',
    { runScripts: 'outside-only', url: 'https://nothings.me/' + slug }).window;
  w.eval(textyJs);
  w.eval(hlavniSkript); // bez fetch: zůstane u předvykresleného textu, jen doplní filtr a zvýraznění
  return w.document.getElementById('text').innerHTML;
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Stejný otisk počítá i skript ve stránce (otiskTextu v stranka.html): když nesedí, stránka text vykreslí znovu.
const otisk = t => { let h = 0; for (let i = 0; i < t.length; i++) h = (Math.imul(h, 31) + t.charCodeAt(i)) >>> 0; return h.toString(36); };

let chyb = 0;
for (const slug of Object.keys(TEXTY)) {
  const t = TEXTY[slug];
  const kam = okno.document.getElementById('k');
  okno.nothingsVykresliText(kam, t.text);
  const obsah = kam.innerHTML;
  let html = sablona;
  const nahrad = (co, cim) => { if (html.indexOf(co) === -1) throw new Error(slug + ': v stranka.html chybí ' + co); html = html.replace(co, cim); };
  nahrad('<title>nothings.me</title>', '<title>' + esc(t.nazev) + ': nothings.me</title>');
  nahrad('<html lang="en">', '<html lang="en" data-stranka="' + slug + '">');
  // patička se neschovává, text už na místě je
  nahrad("<script>document.documentElement.classList.add('ceka-text');</script>\n", '');
  if (html.indexOf('<a href="/' + slug + '">') !== -1) html = html.replace('<a href="/' + slug + '">', '<a href="/' + slug + '" class="je-tu" aria-current="page">'); // me725: the page's own link in the menu
  if (t.stitek) nahrad('<p class="stitek">the small print</p>', '<p class="stitek">' + esc(t.stitek) + '</p>');
  nahrad('<h1 id="nazev"></h1>', '<h1 id="nazev">' + esc(t.nazev) + '</h1>');
  nahrad('<div id="text"></div>', '<div id="text" data-otisk="' + otisk(t.text) + '">' + doladeno(slug, otisk(t.text), obsah) + '</div>');
  // me730: a page with obraz (nothings.me/everything) carries the shared Everything above its text; the scripts come only here
  if (t.obraz) {
    nahrad('<div id="text" data-otisk', '<div id="everything-vsech" class="ev-vsech" aria-label="Everything"></div>\n  <div id="text" data-otisk');
    nahrad('<script src="/js/kontakt.js', '<script src="/js/sdilene.js?v=' + t.obraz + '" defer></script>\n<script src="/js/everything.js?v=' + t.obraz + '" defer></script>\n<script src="/js/everything-vsech.js?v=' + t.obraz + '" defer></script>\n<script src="/js/kontakt.js');
  }
  html = html.replace('<!DOCTYPE html>', '<!DOCTYPE html>\n<!-- Vyrobeno nástrojem stavba/nastroje/predvykresli.js ze stranka.html a js/texty.js. Neupravovat ručně. -->');
  const soubor = path.join(slozka, slug + '.html');
  const ted = fs.existsSync(soubor) ? fs.readFileSync(soubor, 'utf8') : '';
  if (ted === html) continue;
  if (zapis) { fs.writeFileSync(soubor, html); console.log('predvykresli: zapsáno ' + slug + '.html'); }
  else { console.log('predvykresli: ' + slug + '.html neodpovídá stranka.html a texty.js, spusť s --zapis'); chyb++; }
}
if (!zapis && !chyb) console.log('predvykresli: ok, předvykreslené stránky odpovídají');
process.exit(chyb ? 1 : 0);
