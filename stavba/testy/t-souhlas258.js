// me258: výběr zdi z paměti záložky se nepoužije pro deník, jehož majitel ukazování vypnul.
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const ME = process.env.ME_DIR;
const dom = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only', url: 'https://nothings.me/' });
const w = dom.window;
let souhlas = { anna: true, blog: false }, cteni = 0, plneNacteni = 0;
w.NOTHINGS_CONFIG = { firebase: { apiKey: 'x' } };
const db = {
  doc: p => ({ get: () => { cteni++; const j = p.split('/')[1]; return Promise.resolve({ exists: !!souhlas[j] }); } }),
  collection: () => { plneNacteni++; const q = { orderBy: () => q, startAt: () => q, endBefore: () => q, limit: () => q, where: () => q, get: () => Promise.resolve({ forEach() {}, docs: [] }) }; return q; }
};
w.firebase = { apps: [{ name: '[DEFAULT]', firestore: () => db }], initializeApp: () => ({ firestore: () => db }), firestore: { FieldPath: { documentId: () => '__name__' } } };
const zdroj = fs.readFileSync(path.join(ME, 'js/sdilene.js'), 'utf8');
// me414: klíč paměti se při změnách zdi přečísluje (me411: nothings-vyrez-5), test ho bere přímo ze sdilene.js
const PAMET = (/PAMET = '(nothings-vyrez-\d+)'/.exec(zdroj) || [])[1];
w.eval(zdroj);
let spatne = 0;
const ok = (c, m) => { console.log((c ? 'ok    ' : 'ŠPATNĚ ') + m); if (!c) spatne++; };
const volby = { deniku: 8, zJednoho: 4, zJinde: 0 };
const karta = (j, id) => ({ id, title: 'x', date: '2026-11-18', cover: 'https://x.test/a.jpg', _adresa: 'https://' + j + '.nothings.me/', _popisek: j + '.nothings.me' });
w.sessionStorage.setItem(PAMET, JSON.stringify({ kdy: Date.now(), v: volby, jmena: ['anna', 'blog'],
  deniky: [{ popisek: 'anna.nothings.me', adresa: 'https://anna.nothings.me/' }, { popisek: 'blog.nothings.me', adresa: 'https://blog.nothings.me/' }],
  zaznamy: [karta('anna', '1'), karta('blog', '2'), karta('blog', '3')] }));
(async () => {
  let r = await w.NothingsVyrez.nacti(volby);
  ok(r.zaznamy.length === 1 && r.zaznamy[0]._adresa === 'https://anna.nothings.me/', 'Deník bez souhlasu se z paměti vyřadí');
  ok(r.deniky.length === 1 && r.deniky[0].popisek === 'anna.nothings.me', 'Ani v seznamu deníků už není');
  ok(plneNacteni === 0, 'Ostatní se berou z paměti, bez nového načítání');
  const p = JSON.parse(w.sessionStorage.getItem(PAMET));
  ok(p && p.jmena.join() === 'anna' && p.zaznamy.length === 1, 'Paměť se opravila');
  souhlas.anna = true; cteni = 0;
  r = await w.NothingsVyrez.nacti(volby);
  ok(r.zaznamy.length === 1 && cteni === 1, 'Platný souhlas: jedno čtení na deník');
  db.doc = () => ({ get: () => Promise.reject(new Error('offline')) });
  r = await w.NothingsVyrez.nacti(volby);
  ok(plneNacteni > 0, 'Když kontrola selže, paměť se nepoužije a načte se znovu');
  console.log('špatně: ' + spatne);
  process.exitCode = spatne ? 1 : 0;
})();
