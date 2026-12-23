// me142: správa patičky v /admin a vykreslení odkazů z nastaveni/paticka na stránkách služby.
const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs');
const ME = process.env.ME_DIR || '/home/claude/me';
const cti = f => fs.readFileSync(ME + '/' + f, 'utf8');
const bezVnejsich = h => h.replace(/<script[^>]*\ssrc=[^>]*><\/script>/g, '').replace(/<link[^>]*>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
let zle = 0, pocet = 0;
const ok = (popis, podm) => { pocet++; if (!podm) zle++; console.log((podm ? 'ok    | ' : 'ROZBITO | ') + popis); };

async function admin(store, odmitniPaticku) {
  const errs = []; const vc = new VirtualConsole(); vc.on('jsdomError', e => errs.push(e.message.slice(0, 160)));
  const html = bezVnejsich(cti('admin.html'));
  const dom = new JSDOM(html, { url: 'https://nothings.me/admin#web', runScripts: 'outside-only', virtualConsole: vc }); const w = dom.window, d = w.document;
  const snap = col => { const o = store[col] || {}; const docs = Object.keys(o).map(id => ({ id, data: () => ({ ...o[id] }) })); return { size: docs.length, empty: !docs.length, docs, forEach(fn) { docs.forEach(fn); }, data: () => ({ count: docs.length }) }; };
  const q = col => { const o = { where() { return o; }, orderBy() { return o; }, limit() { return o; }, count() { return { get: () => Promise.resolve(snap(col)) }; }, get: () => Promise.resolve(snap(col)) }; return o; };
  const db = { collection: q, doc: p => { const c = p.slice(0, p.lastIndexOf('/')), id = p.slice(p.lastIndexOf('/') + 1); return {
    get() { const o = (store[c] || {})[id]; return Promise.resolve({ exists: !!o, data: () => o }); },
    set(x) { if (odmitniPaticku && p === 'nastaveni/paticka') return Promise.reject(Object.assign(new Error('x'), { code: 'permission-denied' })); (store[c] = store[c] || {})[id] = x; return Promise.resolve(); },
    update(x) { Object.assign(store[c][id], x); return Promise.resolve(); }, delete() { delete store[c][id]; return Promise.resolve(); } }; } };
  w.NOTHINGS_CONFIG = { firebase: { apiKey: 'k' } }; w.NOTHINGS_TEXTY = { terms: { nazev: 'T', text: '' }, privacy: { nazev: 'P', text: '' }, refunds: { nazev: 'R', text: '' } };
  w.firebase = { initializeApp() {}, auth: Object.assign(() => ({ onAuthStateChanged(fn) { setTimeout(() => fn({ uid: 'A', email: 'admin@x.cz' }), 0); }, signOut() {} }), { GoogleAuthProvider: function () {} }),
    firestore: Object.assign(() => db, { Timestamp: { fromMillis: ms => ({ toMillis: () => ms }) } }), storage: () => ({ ref: () => ({ listAll: () => Promise.resolve({ items: [] }) }) }) };
  w.eval([...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].pop()[1]);
  await wait(60);
  return { w, d, store, errs };
}
const vstup = (w, el, hodnota) => { el.value = hodnota; el.dispatchEvent(new w.Event('input', { bubbles: true })); };

(async () => {
  console.log('-- patička v HTML stránek');
  const STRANKY = ['index.html', 'features.html', 'journals.html', 'start.html', 'stranka.html', 'report.html'];
  ok('about vede na blog.nothings.me/about na všech stránkách služby', STRANKY.every(x => cti(x).includes('<a href="https://blog.nothings.me/about" style="color: #6b5d4b; padding: 12px 0">about</a>')));
  ok('starý odkaz why-nothings v patičce nezůstal', STRANKY.every(x => !cti(x).includes('why-nothings')));
  ok('nav patičky má značku pro vykreslení odkazů', STRANKY.every(x => cti(x).includes('<nav aria-label="Footer" data-pata-odkazy')));

  console.log('-- administrace, správa patičky');
  let a = await admin({ nastaveni: { kontakt: { popis: '', email: 'info@nothings.me', telefon: '' } } });
  let d = a.d;
  const radky = () => [...d.querySelectorAll('#pata-odkazy .pata-radek')];
  ok('bez uložené patičky jsou předvyplněné výchozí odkazy', radky().map(r => r.querySelectorAll('input')[0].value).join(',') === 'about,terms,privacy,report');
  ok('první výchozí odkaz je about na blogu', radky()[0].querySelectorAll('input')[1].value === 'https://blog.nothings.me/about');
  ok('smazaný popis zůstane prázdný, nevrátí se výchozí věta', d.getElementById('kontakt-popis').value === '');
  ok('náhled ukazuje odkazy a e-mail', d.getElementById('nahled-odkazy').textContent === 'abouttermsprivacyreport' && /info@nothings\.me/.test(d.getElementById('nahled-pravo').textContent));
  d.getElementById('tl-pata-pridat').click(); await wait(5);
  ok('přidá se prázdný řádek', radky().length === 5);
  let r = radky()[4].querySelectorAll('input');
  vstup(a.w, r[0], 'contact'); vstup(a.w, r[1], 'javascript:alert(1)');
  d.getElementById('tl-ulozit-kontakt').click(); await wait(20);
  ok('adresa javascript: se neuloží', !(a.store.nastaveni.paticka) && /nevypadá správně/.test(d.getElementById('hl-kontakt').textContent));
  vstup(a.w, r[1], 'mailto:info@nothings.me');
  radky()[4].querySelectorAll('button')[0].click(); await wait(5);
  ok('šipka nahoru posune odkaz výš', radky()[3].querySelectorAll('input')[0].value === 'contact');
  radky()[0].querySelectorAll('button')[2].click(); await wait(5);
  ok('křížek odkaz odebere', radky().length === 4 && radky()[0].querySelectorAll('input')[0].value === 'terms');
  vstup(a.w, d.getElementById('pata-vlastnik'), 'Zoltán K.');
  d.getElementById('tl-ulozit-kontakt').click(); await wait(20);
  const ul = (a.store.nastaveni.paticka || {});
  ok('uloží se odkazy v pořadí jako řádky „text | adresa"', ul.odkazy === 'terms | /terms\nprivacy | /privacy\ncontact | mailto:info@nothings.me\nreport | /report');
  ok('uloží se jen povolená pole', JSON.stringify(Object.keys(ul).sort()) === '["odkazy","updatedAt","vlastnik"]' && ul.vlastnik === 'Zoltán K.');
  ok('kontakt se uloží s prázdným popisem', a.store.nastaveni.kontakt.popis === '');
  ok('administrace běží bez chyb skriptu', a.errs.length === 0);

  a = await admin({ nastaveni: { paticka: { odkazy: 'blog | https://blog.nothings.me\nterms | /terms', vlastnik: 'X Y', updatedAt: 1 } } }, true);
  d = a.d;
  ok('uložené odkazy se načtou', radky().map(x => x.querySelectorAll('input')[0].value).join(',') === 'blog,terms' && d.getElementById('pata-vlastnik').value === 'X Y');
  d.getElementById('tl-ulozit-kontakt').click(); await wait(20);
  ok('bez nových pravidel řekne, co se neuložilo', /pravidla Firestore/.test(d.getElementById('hl-kontakt').textContent));

  console.log('-- vykreslení na stránce');
  const errs = []; const vc = new VirtualConsole(); vc.on('jsdomError', e => errs.push(e.message));
  const dom = new JSDOM(bezVnejsich(cti('index.html')), { url: 'https://nothings.me/', runScripts: 'outside-only', virtualConsole: vc });
  const w = dom.window;
  w.fetch = u => Promise.resolve({ ok: true, json: () => Promise.resolve(/paticka$/.test(u)
    ? { fields: { odkazy: { stringValue: 'about | https://blog.nothings.me/about\nzlo | javascript:alert(1)\nterms | /terms' }, vlastnik: { stringValue: 'zoli' } } }
    : { fields: { popis: { stringValue: '' }, email: { stringValue: 'info@nothings.me' }, telefon: { stringValue: '' } } }) });
  w.eval(cti('js/kontakt.js'));
  await wait(30);
  const nav = w.document.querySelector('[data-pata-odkazy]');
  ok('patička vykreslí uložené odkazy', [...nav.querySelectorAll('a')].map(x => x.textContent + '=' + x.getAttribute('href')).join(' ') === 'about=https://blog.nothings.me/about terms=/terms');
  ok('odkaz javascript: se na stránce nevykreslí', !/javascript/.test(nav.innerHTML));
  const cp = w.document.querySelector('[data-pata-copyright]');
  ok('copyright má letošní rok a vlastníka (me769: by zoli)', cp.textContent === '© ' + new Date().getFullYear() + ' by zoli');
  ok('me769: jméno deníku vede na deník', (cp.querySelector('a') || {}).href === 'https://zoli.nothings.me/');
  ok('me769: ve výchozím HTML je by zoli s odkazem', cti('index.html').includes('<span data-pata-copyright>© 2026 by <a href="https://zoli.nothings.me/">zoli</a></span>'));
  ok('stránka bez chyb skriptu', errs.length === 0);

  console.log('-- pravidla');
  ok('pravidla pouští do nastaveni/paticka jen odkazy, vlastníka a čas', /co == 'paticka'\s*&& request\.resource\.data\.keys\(\)\.hasOnly\(\['odkazy', 'vlastnik', 'updatedAt'\]\)/.test(cti('firestore.rules')));
  console.log('patička me142: kontrol ' + pocet + ', nesedí ' + zle);
  process.exit(zle ? 1 : 0);
})().catch(e => { console.error('TEST SPADL:', e); process.exit(2); });
