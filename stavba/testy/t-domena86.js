// me86: deník s vlastní doménou. Zkouší js/domeny.js + js/denik.js + výchozí jazyk.
//   ME_DIR=<balík> node t-domena86.js
const { JSDOM } = require('jsdom'); const fs = require('fs');
const ME = process.env.ME_DIR || '/home/claude/me';
const domeny = fs.readFileSync(ME + '/js/domeny.js', 'utf8');
const denik = fs.readFileSync(ME + '/js/denik.js', 'utf8');
const jazyk = fs.readFileSync(ME + '/js/jazyk.js', 'utf8');
let chyb = 0;
const ok = (co, podm, navic) => { if (!podm) chyb++; console.log((podm ? 'OK   ' : 'FAIL ') + co + (navic && !podm ? ' | ' + navic : '')); };

// ostra = true přepne tabulku na presmerovat: true
function run(url, ostra) {
  const d = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url, runScripts: 'outside-only' });
  const w = d.window;
  let kam = null;
  // jsdom neumí navigovat: zachytíme přesměrování přes náhradní funkci
  // tabulka v souboru může být v kterékoli poloze; zkouška si nastaví tu, kterou potřebuje
  const kod = domeny.replace(/presmerovat: (true|false)/, 'presmerovat: ' + (ostra ? 'true' : 'false'));
  w.eval(kod);
  w.__kam = null;
  w.eval(denik.replace(/location\.replace\(/g, '(function(u){ window.__kam = u; })('));
  w.NOTHINGS_CONFIG = { jazyk: 'en', dvojjazycne: false };
  let jaz = '';
  try { w.eval(jazyk + '\n;window.__jaz = JAZYK_VYCHOZI;'); jaz = w.__jaz; } catch (e) { jaz = 'ERR ' + e.message; }
  const man = w.document.querySelector('link[rel="manifest"]');
  return { denik: w.NOTHINGS_DENIK, zaklad: w.NOTHINGS_DENIK_ZAKLAD, uvod: w.NOTHINGS_UVOD, kam: w.__kam, jaz, man: man ? man.getAttribute('href') : '', w };
}

let r = run('https://nothings.cz/');
ok('nothings.cz: deník zoli, adresy od kořene, úvod služby na nothings.me', r.denik === 'zoli' && r.zaklad === '' && r.uvod === 'https://nothings.me/' && !r.kam, JSON.stringify([r.denik, r.zaklad, r.uvod, r.kam]));
ok('nothings.cz: rozhraní anglicky (me330, přání majitele)', r.jaz === 'en', r.jaz);
ok('nothings.cz: manifest pro deník zoli na kořeni', r.man === '/.netlify/functions/manifest?d=zoli&s=1', r.man);

r = run('https://nothings.cz/nejaky-zapis#journal/abc');
ok('nothings.cz/zapis: pořád deník zoli, bez přesměrování', r.denik === 'zoli' && !r.kam, JSON.stringify([r.denik, r.kam]));

r = run('https://www.nothings.cz/x?y=1#z');
ok('www.nothings.cz: sjednotí se na nothings.cz', r.kam === 'https://nothings.cz/x?y=1#z', String(r.kam));

r = run('https://zoli.nothings.me/x');
ok('chystaná doména: zoli.nothings.me se otevře normálně, anglicky', r.denik === 'zoli' && !r.kam && r.jaz === 'en', JSON.stringify([r.denik, r.kam, r.jaz]));
ok('chystaná doména: odkazy na deník vedou na subdoménu', r.w.nothingsHostDeniku('zoli') === 'zoli.nothings.me', r.w.nothingsHostDeniku('zoli'));

r = run('https://zoli.nothings.me/x?a=1#journal/abc', true);
ok('ostrá doména: zoli.nothings.me jde na nothings.cz (cesta, dotaz i mřížka zůstanou)', r.kam === 'https://nothings.cz/x?a=1#journal/abc', String(r.kam));
ok('ostrá doména: odkazy na deník vedou na nothings.cz', r.w.nothingsHostDeniku('zoli') === 'nothings.cz', r.w.nothingsHostDeniku('zoli'));

r = run('https://test.nothings.me/');
ok('běžný deník: beze změny, anglicky', r.denik === 'test' && !r.kam && r.jaz === 'en' && r.w.nothingsHostDeniku('test') === 'test.nothings.me', JSON.stringify([r.denik, r.kam, r.jaz]));

r = run('https://blog.nothings.me/');
ok('blog služby: beze změny', r.denik === 'blog' && !r.kam, JSON.stringify([r.denik, r.kam]));

r = run('https://nothings.me/test/neco');
ok('stará adresa nothings.me/jmeno: dál přesměruje na subdoménu', r.kam === 'https://test.nothings.me/neco', String(r.kam));

const w = run('https://nothings.me/').w;
ok('původ: z vlastní domény se pozná deník', w.nothingsDenikZAdresy('https://nothings.cz/cokoli') === 'zoli');
ok('původ: z www vlastní domény taky', w.nothingsDenikZAdresy('https://www.nothings.cz/') === 'zoli');
ok('původ: ze subdomény jméno deníku', w.nothingsDenikZAdresy('https://pepa.nothings.me/') === 'pepa');
ok('původ: cizí web nic', w.nothingsDenikZAdresy('https://evil.example/') === '' && w.nothingsDenikZAdresy('https://nothings.cz.evil.example/') === '' && w.nothingsDenikZAdresy('https://xnothings.cz/') === '');
ok('původ: http (nešifrovaně) nic', w.nothingsDenikZAdresy('http://nothings.cz/') === '');
ok('původ: hlavní doména není deník', w.nothingsDenikZAdresy('https://nothings.me/') === '' && w.nothingsDenikZAdresy('https://www.nothings.me/') === '', w.nothingsDenikZAdresy('https://www.nothings.me/'));
ok('doména mimo tabulku není deník', w.nothingsDenikNaDomene('example.cz') === '' && w.nothingsDenikNaDomene('constructor') === '' && w.nothingsVlastniDomena('toString') === null);

// me494: nothings.cz je odpojená. Starý odkaz nothings.cz/#journal/<id> dojde přes Worker
// na nothings.me/#journal/<id> a domeny.js ho pošle do deníku zoli.
function hned(url) {
  const d = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url, runScripts: 'outside-only' });
  d.window.eval(domeny.replace(/location\.replace\(/g, '(function(u){ window.__kam = u; })('));
  return d.window.__kam || null;
}
ok('odpojená: nothings.me/#journal/<id> -> zoli.nothings.me/#journal/<id>', hned('https://nothings.me/#journal/AbC_12-x') === 'https://zoli.nothings.me/#journal/AbC_12-x', String(hned('https://nothings.me/#journal/AbC_12-x')));
ok('odpojená: jiná mřížka ani jiná stránka nothings.me se nepřesměruje', !hned('https://nothings.me/#muj=pepa') && !hned('https://nothings.me/features#journal/abc') && !hned('https://nothings.me/#journal/a"b') && !hned('https://pepa.nothings.me/#journal/abc'));
{
  const d = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: 'https://nothings.me/#journal/abc', runScripts: 'outside-only' });
  d.window.sessionStorage.setItem('nothings-odpojena-skok', String(Date.now() - 5000));
  d.window.eval(domeny.replace(/location\.replace\(/g, '(function(u){ window.__kam = u; })('));
  ok('odpojená: pojistka, podruhé během minuty už nepřesměruje (žádné kolečko)', !d.window.__kam, String(d.window.__kam));
}
ok('odpojená: odkazy na deník zoli vedou na subdoménu', w.nothingsHostDeniku('zoli') === 'zoli.nothings.me', w.nothingsHostDeniku('zoli'));

console.log(chyb ? '\nCHYB: ' + chyb : '\nvše prošlo');
process.exit(chyb ? 1 : 0);
