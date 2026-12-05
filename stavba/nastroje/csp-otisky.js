#!/usr/bin/env node
/* nothings.me – otisky (SHA-256) skriptů vložených přímo do stránek, pro CSP.

   Od me230 pravidlo CSP nepovoluje 'unsafe-inline' u skriptů. Prohlížeč spustí
   vložený <script> jen tehdy, když otisk jeho textu stojí ve script-src.
   Kdo změní byť jediný znak ve vloženém skriptu, musí otisky obnovit:

       node stavba/nastroje/csp-otisky.js web --zapis

   Bez --zapis jen kontroluje (to dělá pust-testy.sh) a skončí chybou, když
   otisky v netlify.toml neodpovídají stránkám. Když je v netlify.toml
   zkušební hlavička Content-Security-Policy-Report-Only, pracuje jen s ní
   (ostré pravidlo se zatím nemění); jinak s ostrou Content-Security-Policy.

   Počítá se z přesného textu mezi <script> a </script> v kódování UTF-8.
   Skripty s src= a type="application/ld+json" (data, ne kód) se přeskakují. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const slozka = process.argv[2];
const zapis = process.argv.includes('--zapis');
if (!slozka) { console.error('použití: node csp-otisky.js <složka web> [--zapis]'); process.exit(2); }

const SPUSTITELNE = /^(|text\/javascript|application\/javascript|module)$/i;

function otiskyStranek() {
  const vysledek = new Map(); // otisk -> [soubory]
  const stranky = fs.readdirSync(slozka).filter(f => f.endsWith('.html')).sort();
  for (const f of stranky) {
    const html = fs.readFileSync(path.join(slozka, f), 'utf8');
    for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
      const atributy = m[1];
      if (/\ssrc\s*=/i.test(atributy)) continue;
      const typ = (atributy.match(/\stype\s*=\s*["']?([^"'\s>]+)/i) || [, ''])[1];
      if (!SPUSTITELNE.test(typ)) continue;
      const otisk = "'sha256-" + crypto.createHash('sha256').update(m[2], 'utf8').digest('base64') + "'";
      if (!vysledek.has(otisk)) vysledek.set(otisk, []);
      vysledek.get(otisk).push(f);
    }
  }
  return vysledek;
}

const otisky = otiskyStranek();
const seznam = [...otisky.keys()];
const tomlCesta = path.join(slozka, 'netlify.toml');
let toml = fs.readFileSync(tomlCesta, 'utf8');

const zkusebni = /^\s*Content-Security-Policy-Report-Only\s*=/m.test(toml);
const HLAVICKA = zkusebni
  ? /^(\s*Content-Security-Policy-Report-Only\s*=\s*")([^"]*)(")/gm
  : /^(\s*Content-Security-Policy\s*=\s*")([^"]*)(")/gm;
let nalezeno = 0, chyby = [];
const novy = toml.replace(HLAVICKA, (cele, pred, pravidlo, za) => {
  nalezeno++;
  const casti = pravidlo.split(';').map(s => s.trim()).filter(Boolean);
  const i = casti.findIndex(c => /^script-src\s/.test(c));
  if (i < 0) { chyby.push('chybí script-src'); return cele; }
  const slova = casti[i].split(/\s+/);
  const ted = slova.filter(s => /^'sha(256|384|512)-/.test(s));
  if (slova.includes("'unsafe-inline'")) chyby.push("script-src obsahuje 'unsafe-inline'");
  const chybi = seznam.filter(o => !ted.includes(o));
  const navic = ted.filter(o => !seznam.includes(o));
  if (chybi.length) chyby.push('v pravidle chybí ' + chybi.length + ' otisk(ů): ' + chybi.map(o => o + ' (' + otisky.get(o).join(', ') + ')').join(', '));
  if (navic.length) chyby.push('v pravidle je ' + navic.length + ' starých otisků');
  const zbytek = slova.filter(s => !/^'sha(256|384|512)-/.test(s) && s !== "'unsafe-inline'");
  // 'self' a zdroje nechat, otisky dát hned za 'self'
  const kam = zbytek.indexOf("'self'") + 1 || 1;
  casti[i] = [...zbytek.slice(0, kam), ...seznam, ...zbytek.slice(kam)].join(' ');
  return pred + casti.join('; ') + za;
});

if (!nalezeno) { console.error('csp-otisky: v netlify.toml není hlavička Content-Security-Policy'); process.exit(1); }

if (zapis) {
  if (novy !== toml) { fs.writeFileSync(tomlCesta, novy); console.log('csp-otisky: zapsáno ' + seznam.length + ' otisků do netlify.toml'); }
  else console.log('csp-otisky: beze změny (' + seznam.length + ' otisků)');
  process.exit(0);
}
if (chyby.length) {
  console.log('csp-otisky: CHYBA – ' + [...new Set(chyby)].join('; '));
  console.log('  oprava: node stavba/nastroje/csp-otisky.js web --zapis');
  process.exit(1);
}
console.log('csp-otisky: ok, ' + seznam.length + ' vložených skriptů má otisk v pravidle (' + nalezeno + ' hlavička/y)');
