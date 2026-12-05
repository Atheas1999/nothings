// me139: obrázek a mapa se vloží tam, kde stojí kurzor, ne na konec stránky.
// Testuje se samotná část gallery.js, která bloky vkládá (bez Reactu).
const { JSDOM } = require('jsdom');
const fs = require('fs');
const ME = (process.env.ME_DIR || '/home/claude/me') + '/';
const d = new JSDOM('<!doctype html><body><div id="ed" contenteditable></div></body>');
global.window = d.window; global.document = d.window.document;
const src = fs.readFileSync(ME + 'js/gallery.js', 'utf8');
const od = src.indexOf('const BLOK_MEDIA'), po = src.indexOf('/* ---------- Plovoucí nástroje psaní');
if (od < 0 || po < od) { console.log('CHYBA | v gallery.js nenašel část s vkládáním bloků'); process.exit(1); }
eval(src.slice(od, po));

let chyb = 0;
const kontrola = (co, ocek, mam) => {
  const ok = String(ocek) === String(mam);
  if (!ok) chyb++;
  console.log((ok ? 'ok   ' : 'CHYBA') + ' | ' + co + (ok ? '' : '  (čekal ' + ocek + ', je ' + mam + ')'));
};
const ed = document.getElementById('ed');
const kurzorDo = (uzel, pozice) => {
  const r = document.createRange();
  r.setStart(uzel, pozice || 0); r.collapse(true);
  const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
};
const obrazek = zdroj => {
  const b = document.createElement('div'), i = document.createElement('img');
  if (zdroj) i.setAttribute('src', zdroj);
  b.appendChild(i); return b;
};
const tvar = () => Array.prototype.map.call(ed.children, el => el.querySelector('img') ? 'IMG' : ((el.textContent || '').trim() || '-')).join(',');

ed.innerHTML = '<div>jedna</div><div>dva</div><div>tri</div>';
kurzorDo(ed.children[1].firstChild, 1);
vlozBlok(ed, obrazek(), radekSKurzorem(ed));
kontrola('obrázek jde za řádek, na kterém stojí kurzor', 'jedna,dva,IMG,-,tri', tvar());

ed.innerHTML = '<div>jedna</div><div><br></div><div>tri</div>';
kurzorDo(ed.children[1], 0);
vlozBlok(ed, obrazek(), radekSKurzorem(ed));
kontrola('na prázdném řádku nezbude prázdný řádek nad obrázkem', 'jedna,IMG,-,tri', tvar());

ed.innerHTML = '<div>jedna</div><div>dva</div>';
kurzorDo(ed.children[0].firstChild, 1);
let misto = radekSKurzorem(ed);
misto = vlozBlok(ed, obrazek('a'), misto);
vlozBlok(ed, obrazek('b'), misto);
kontrola('víc fotek zachová pořadí', 'a,b', Array.prototype.map.call(ed.querySelectorAll('img'), i => i.getAttribute('src')).join(','));
kontrola('víc fotek jde hned za vybraný řádek', 'jedna,IMG,IMG,-,dva', tvar());

ed.innerHTML = '<div>jedna</div>';
window.getSelection().removeAllRanges();
kontrola('bez kurzoru v editoru není znám řádek', 'null', String(radekSKurzorem(ed)));
vlozBlok(ed, obrazek(), null);
kontrola('bez kurzoru jde obrázek na konec', 'jedna,IMG,-', tvar());

const prazdny = document.createElement('div'); prazdny.appendChild(document.createElement('br'));
kontrola('řádek s jedním zlomem je prázdný', 'true', String(jeRadekPrazdny(prazdny)));
kontrola('nadpis se nepočítá jako prázdný řádek', 'false', String(jeRadekPrazdny(document.createElement('h2'))));
kontrola('řádek s obrázkem není prázdný', 'false', String(jeRadekPrazdny(obrazek())));

// me141: text zabalený v dalším prvku; fotka jde k odstavci, ne na konec celého obalu
ed.innerHTML = '<div><p>jedna</p><p><br></p><p>tri</p></div>';
const obal = ed.firstChild;
kurzorDo(obal.children[1], 0);
kontrola('řádek je vnořený odstavec, ne celý obal', 'P', radekSKurzorem(ed).tagName);
vlozBlok(ed, obrazek('v'), radekSKurzorem(ed));
kontrola('fotka zabere prázdný vnořený řádek', 'jedna,IMG,-,tri', Array.prototype.map.call(obal.children, el => el.querySelector('img') ? 'IMG' : ((el.textContent || '').trim() || '-')).join(','));

ed.innerHTML = '<p>jedna</p><ul><li>a</li><li>b</li></ul><p>dva</p>';
kurzorDo(ed.querySelector('li').firstChild, 1);
kontrola('v seznamu je řádkem celý seznam', 'UL', radekSKurzorem(ed).tagName);
vlozBlok(ed, obrazek(), radekSKurzorem(ed));
kontrola('fotka jde pod seznam, ne do něj', 'jedna,ab,IMG,-,dva', tvar());

console.log('vkládání me139 a me141: kontrol 13, nesedí ' + chyb);
process.exit(chyb ? 1 : 0);
