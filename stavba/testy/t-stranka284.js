// me284: stránka služby (/changes, /terms…) čte verzi z administrace přes REST a pamatuje si jen ji.
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const ME = process.env.ME_DIR;
let spatne = 0;
const ok = (c, m) => { console.log((c ? 'ok    ' : 'ŠPATNĚ ') + m); if (!c) spatne++; };
const html = fs.readFileSync(path.join(ME, 'stranka.html'), 'utf8');
ok(!/firebasejs/.test(html), 'Stránka nestahuje knihovnu Firebase');
ok(/html\.ceka-text footer\{visibility:hidden\}/.test(html), 'Patička je skrytá, dokud není text');
const skripty = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const hlavni = skripty.find(s => s.includes('nothingsVykresliText'));
const tridaSkript = skripty.find(s => s.includes("classList.add('ceka-text')"));
function stranka(odpoved, pamet) {
  const dom = new JSDOM('<!doctype html><html><body><main><p class="stitek"></p><h1 id="nazev"></h1><div id="text"></div></main><footer></footer></body></html>', { runScripts: 'outside-only', url: 'https://nothings.me/changes' });
  const w = dom.window;
  if (pamet) for (const k in pamet) w.localStorage.setItem(k, pamet[k]);
  w.NOTHINGS_CONFIG = { firebase: { apiKey: 'x', projectId: 'p1' } };
  w.NOTHINGS_TEXTY = { changes: { nazev: 'What changed', text: 'VYCHOZI' }, terms: { nazev: 'T', text: 'T' } };
  w.vykresleno = [];
  w.nothingsVykresliText = (kam, t) => { w.vykresleno.push(t); kam.textContent = t; };
  w.adresy = [];
  let pust; const ceka = new Promise(r => { pust = r; });
  w.fetch = u => { w.adresy.push(u); return ceka.then(() => odpoved); };
  w.eval(tridaSkript); w.eval(hlavni);
  return { w, pust };
}
const r = (status, data) => ({ ok: status === 200, status, json: () => Promise.resolve(data) });
const tik = () => new Promise(x => setTimeout(x, 10));
(async () => {
  // První návštěva, verze z administrace není
  let { w, pust } = stranka(r(404, {}));
  const tr = () => w.document.documentElement.classList.contains('ceka-text');
  ok(tr() && w.vykresleno.length === 0, 'Napoprvé se čeká na databázi, patička skrytá');
  ok(w.adresy[0] === 'https://firestore.googleapis.com/v1/projects/p1/databases/(default)/documents/web/changes', 'Jeden přímý dotaz na web/changes');
  pust(); await tik();
  ok(w.vykresleno.join() === 'VYCHOZI' && !tr(), 'Bez verze z administrace výchozí text a patička se ukáže');
  ok(w.localStorage.getItem('nothings-text2-changes') === '', 'Zapamatuje si, že vlastní verze není');
  // Další návštěva: výchozí text hned, žádné přepsání
  ({ w, pust } = stranka(r(404, {}), { 'nothings-text2-changes': '', 'nothings-text-changes': 'STARA VERZE' }));
  ok(w.vykresleno.join() === 'VYCHOZI' && !tr(), 'Vracející se návštěvník vidí nový výchozí text hned');
  ok(w.localStorage.getItem('nothings-text-changes') === null, 'Stará paměť celého textu se smaže');
  pust(); await tik();
  ok(w.vykresleno.length === 1, 'Odpověď databáze nic nepřepisuje');
  // Verze z administrace
  ({ w, pust } = stranka(r(200, { fields: { text: { stringValue: 'Z ADMINU' } } })));
  pust(); await tik();
  ok(w.vykresleno.join() === 'Z ADMINU' && w.localStorage.getItem('nothings-text2-changes') === 'Z ADMINU', 'Verze z administrace se ukáže a zapamatuje');
  // Chyba sítě
  ({ w, pust } = stranka(null));
  w.fetch = () => Promise.reject(new Error('offline'));
  ({ w } = (() => { const x = stranka(r(500, {})); x.pust(); return x; })());
  await tik();
  ok(w.vykresleno.join() === 'VYCHOZI' && !tr(), 'Když databáze selže, výchozí text');
  console.log('špatně: ' + spatne);
  process.exitCode = spatne ? 1 : 0;
})();
