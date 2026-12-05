// me87: nahlášení obsahu. Zkouší formulář report.html, záložku Hlášení v admin.html
// a to, že výčty a vyhrazené slovo sedí na všech místech. Firebase je podstrčený.
const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs');
const ME = process.env.ME_DIR || '/home/claude/me';
const cti = f => fs.readFileSync(ME + '/' + f, 'utf8');
const bezVnejsich = h => h.replace(/<script[^>]*\ssrc=[^>]*><\/script>/g, '').replace(/<link[^>]*>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
let zle = 0, pocet = 0;
const ok = (popis, podm) => { pocet++; if (!podm) zle++; console.log((podm ? 'ok    | ' : 'ROZBITO | ') + popis); };
const KLICE = ['adresa', 'duvod', 'email', 'jmeno', 'popis', 'turnstile', 'vira']; // me370: čas dává funkce/server, ne prohlížeč

function formular(adresa, odmitni) {
  const errs = []; const vc = new VirtualConsole(); vc.on('jsdomError', e => errs.push(e.message.slice(0, 160)));
  const dom = new JSDOM(bezVnejsich(cti('report.html')), { url: adresa, runScripts: 'outside-only', virtualConsole: vc });
  const w = dom.window, d = w.document; const zapsano = [];
  // me370: hlášení jde přes Netlify funkci hlaseni s tokenem Turnstile
  w.turnstile = { getResponse: () => 'tok-1', reset() {} };
  w.fetch = (url, o) => { if (odmitni) return Promise.resolve({ ok: false, status: 403 }); zapsano.push({ c: url === '/.netlify/functions/hlaseni' ? 'hlaseni' : url, x: JSON.parse(o.body) }); return Promise.resolve({ ok: true, status: 200 }); };
  [...bezVnejsich(cti('report.html')).matchAll(/<script>([\s\S]*?)<\/script>/g)].forEach(m => w.eval(m[1]));
  const $ = id => d.getElementById(id);
  const posli = async () => { $('form').dispatchEvent(new w.Event('submit', { cancelable: true })); await wait(15); };
  const vypln = o => { for (const k in o) { if (k === 'vira') $('vira').checked = o[k]; else $(k).value = o[k]; } };
  return { w, d, $, posli, vypln, zapsano, errs };
}

(async () => {
  console.log('-- formulář /report');
  let f = formular('https://nothings.me/report?u=' + encodeURIComponent('https://pepa.nothings.me/moje-fotka'));
  ok('adresa se předvyplní z odkazu v patičce deníku', f.$('adresa').value === 'https://pepa.nothings.me/moje-fotka');
  ok('me176: formulář nemá výběr důvodu', !f.$('duvod') && !/<select/.test(cti('report.html')));
  await f.posli(); ok('bez popisu se nic neodešle', f.zapsano.length === 0 && /what is wrong/.test(f.$('hlaska').textContent));
  f.vypln({ popis: '  To jsem já na té fotce.  ', jmeno: 'Jana  Nová', email: 'jana@' }); await f.posli(); ok('špatný e-mail neprojde', f.zapsano.length === 0 && /does not look right/.test(f.$('hlaska').textContent));
  f.vypln({ email: 'jana@example.com' }); await f.posli(); ok('bez zaškrtnutí se nic neodešle', f.zapsano.length === 0 && /tick the box/.test(f.$('hlaska').textContent));
  f.vypln({ vira: true }); await f.posli();
  const z = f.zapsano[0] || { x: {} };
  ok('pak se odešle jedno hlášení na funkci hlaseni', f.zapsano.length === 1 && z.c === 'hlaseni');
  ok('hlášení má přesně pole, která čeká funkce (i token Turnstile)', JSON.stringify(Object.keys(z.x).sort()) === JSON.stringify(KLICE));
  ok('hodnoty jsou očištěné', z.x.adresa === 'https://pepa.nothings.me/moje-fotka' && z.x.duvod === 'other' && z.x.popis === 'To jsem já na té fotce.' && z.x.jmeno === 'Jana Nová' && z.x.email === 'jana@example.com' && z.x.vira === true && z.x.turnstile === 'tok-1');
  ok('po odeslání zmizí formulář a ukáže se poděkování s e-mailem', f.$('ramec-form').hidden && !f.$('ramec-hotovo').hidden && /jana@example\.com/.test(f.$('hotovo-text').textContent));
  ok('formulář běží bez chyb skriptu', f.errs.length === 0);

  f = formular('https://nothings.me/report?u=' + encodeURIComponent('javascript:alert(1)'));
  ok('podvržená adresa (javascript:) se nepředvyplní', f.$('adresa').value === '');
  f.vypln({ adresa: 'pepa', popis: 'x', jmeno: 'J', email: 'j@example.com', vira: true }); await f.posli();
  ok('adresa bez https:// neprojde', f.zapsano.length === 0 && /https:\/\//.test(f.$('hlaska').textContent));

  f = formular('https://nothings.me/report');
  f.vypln({ adresa: 'https://pepa.nothings.me/', popis: 'třetí fotka', vira: true });
  await f.posli(); ok('hlášení jde poslat bez jména a e-mailu', f.zapsano.length === 1 && f.zapsano[0].x.jmeno === '' && f.zapsano[0].x.email === '' && f.zapsano[0].x.duvod === 'other');

  f = formular('https://nothings.me/report');
  f.vypln({ adresa: 'https://pepa.nothings.me/', popis: 'x', jmeno: 'J', email: 'j@example.com', vira: true, web: 'http://spam' }); await f.posli();
  ok('robot, který vyplní skryté pole, nic nezapíše', f.zapsano.length === 0 && !f.$('ramec-hotovo').hidden);

  f = formular('https://nothings.me/report', true);
  f.d.querySelector('footer [data-kontakt]') || f.d.querySelector('footer');
  f.vypln({ adresa: 'https://pepa.nothings.me/', popis: 'moje fotka', jmeno: 'J', email: 'j@example.com', vira: true }); await f.posli();
  const nahr = f.$('hlaska').querySelector('a');
  ok('když funkce hlášení nepřijme, nabídne se e-mail se stejným obsahem', !!nahr && /^mailto:[^?]+\?subject=/.test(nahr.getAttribute('href')) && /moje%20fotka/.test(nahr.getAttribute('href')) && !f.$('tl-poslat').disabled);

  console.log('-- administrace, záložka Hlášení');
  const admin = async (opravneni) => {
    const errs = []; const vc = new VirtualConsole(); vc.on('jsdomError', e => errs.push(e.message.slice(0, 160)));
    const html = bezVnejsich(cti('admin.html'));
    const dom = new JSDOM(html, { url: 'https://nothings.me/admin#hlaseni', runScripts: 'outside-only', virtualConsole: vc }); const w = dom.window, d = w.document;
    const store = { pozvani: {}, denik: { pepa: { uid: 'U2', createdAt: 9 } }, ucty: { U2: { jmeno: 'pepa', email: 'a@b.cz' } }, blokovane: {}, predplatne: {}, sdilene: {},
      hlaseni: { h1: { adresa: 'https://pepa.nothings.me/x', duvod: 'intimate', popis: 'řádek 1\n<img src=x onerror=alert(1)>', jmeno: 'Jana', email: 'jana@example.com', vira: true, createdAt: { toMillis: () => 1800000000000 } },
                 h2: { adresa: 'javascript:alert(1)', duvod: 'other', popis: 'starší', jmeno: '', email: '', vira: true, createdAt: { toMillis: () => 1700000000000 }, stav: 'vyrizeno', vyrizenoAt: 1700000100000 } } };
    const log = [];
    const snap = col => { const o = store[col] || {}; const docs = Object.keys(o).map(id => ({ id, data: () => ({ ...o[id] }) })); return { size: docs.length, empty: !docs.length, docs, forEach(fn) { docs.forEach(fn); }, data: () => ({ count: docs.length }) }; };
    const deny = () => Promise.reject(Object.assign(new Error('x'), { code: 'permission-denied' }));
    const q = col => { const o = { where() { return o; }, orderBy() { return o; }, limit() { return o; }, count() { return { get: () => Promise.resolve(snap(col)) }; }, get: () => (col === 'hlaseni' && !opravneni) ? deny() : Promise.resolve(snap(col)) }; return o; };
    const db = { collection: q, doc: p => { const c = p.slice(0, p.lastIndexOf('/')), id = p.slice(p.lastIndexOf('/') + 1); return {
      get() { const o = (store[c] || {})[id]; return Promise.resolve({ exists: !!o, data: () => o }); },
      set(x) { (store[c] = store[c] || {})[id] = x; return Promise.resolve(); },
      update(x) { log.push('UPDATE ' + p + ' ' + JSON.stringify(Object.keys(x).sort())); Object.assign(store[c][id], x); return Promise.resolve(); },
      delete() { log.push('DELETE ' + p); delete store[c][id]; return Promise.resolve(); } }; } };
    w.NOTHINGS_CONFIG = { firebase: { apiKey: 'k' } }; w.NOTHINGS_TEXTY = { terms: { nazev: 'T', text: '' }, privacy: { nazev: 'P', text: '' }, refunds: { nazev: 'R', text: '' } };
    w.firebase = { initializeApp() {}, auth: Object.assign(() => ({ onAuthStateChanged(fn) { setTimeout(() => fn({ uid: 'A', email: 'admin@x.cz' }), 0); }, signOut() {} }), { GoogleAuthProvider: function () {} }),
      firestore: Object.assign(() => db, { Timestamp: { fromMillis: ms => ({ toMillis: () => ms }) } }), storage: () => ({ ref: () => ({ listAll: () => Promise.resolve({ items: [] }) }) }) };
    w.eval([...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].pop()[1]);
    await wait(60);
    return { w, d, store, log, errs };
  };
  let a = await admin(true); let d = a.d;
  ok('administrace se otevře na záložce Hlášení', !d.getElementById('krok-admin').hidden && !d.querySelector('[data-panel="hlaseni"]').hidden && d.querySelector('[data-panel="deniky"]').hidden);
  ok('u záložky je počet nových hlášení', d.getElementById('z-hlaseni').textContent === '1');
  ok('výchozí pohled ukazuje jen nová', d.querySelectorAll('#t-hlaseni > article').length === 1 && !!d.getElementById('hlaseni-h1'));
  const k1 = d.getElementById('hlaseni-h1');
  ok('karta ukazuje důvod, adresu jako odkaz a kdo hlásí', /intimní snímek/.test(k1.textContent) && k1.querySelector('a.hl-adresa').getAttribute('href') === 'https://pepa.nothings.me/x' && /Jana, jana@example\.com/.test(k1.textContent));
  ok('text hlášení se vypíše jako text, žádný obrázek ani skript', k1.querySelectorAll('img, script').length === 0 && /<img src=x/.test(k1.querySelector('.hl-popis').textContent));
  ok('je tu tlačítko Odpovědět s e-mailem oznamovatele', /^mailto:jana@example\.com\?subject=/.test((k1.querySelector('.akce a') || { getAttribute: () => '' }).getAttribute('href')));
  k1.querySelectorAll('.akce button')[0].click(); await wait(15);
  ok('Označit jako vyřízené změní jen stav a čas', a.log[0] === 'UPDATE hlaseni/h1 ["stav","vyrizenoAt"]' && a.store.hlaseni.h1.stav === 'vyrizeno');
  ok('po vyřízení nezbude žádné nové a počet u záložky zmizí', d.querySelectorAll('#t-hlaseni > article').length === 0 && d.getElementById('z-hlaseni').textContent === '' && !d.getElementById('p-hlaseni').hidden);
  [...d.querySelectorAll('#filtry-hlaseni button')].pop().click(); await wait(5);
  ok('filtr Všechna ukáže obě hlášení', d.querySelectorAll('#t-hlaseni > article').length === 2);
  const k2 = d.getElementById('hlaseni-h2');
  ok('adresa, která není https, se nestane odkazem', !k2.querySelector('a.hl-adresa') && /javascript:alert/.test(k2.querySelector('.hl-adresa').textContent));
  ok('hlášení bez e-mailu nemá Odpovědět', !k2.querySelector('.akce a'));
  const smazat = () => [...d.getElementById('hlaseni-h2').querySelectorAll('.akce button')].pop();
  smazat().click(); await wait(5);
  ok('první klik na Smazat nic nesmaže, jen se zeptá', !!a.store.hlaseni.h2 && smazat().textContent === 'Opravdu smazat');
  smazat().click(); await wait(15);
  ok('druhý klik hlášení smaže', !a.store.hlaseni.h2 && a.log.includes('DELETE hlaseni/h2') && d.querySelectorAll('#t-hlaseni > article').length === 1);
  ok('administrace běží bez chyb skriptu', a.errs.length === 0);

  a = await admin(false); d = a.d;
  ok('bez nových pravidel se administrace otevře i tak a řekne proč hlášení chybí', !d.getElementById('krok-admin').hidden && /pravidla Firestore/.test(d.getElementById('hl-hlaseni').textContent) && d.querySelectorAll('#t-deniky > article').length === 1 && a.errs.length === 0);

  console.log('-- soulad mezi soubory');
  const pravidla = cti('firestore.rules'), rep = cti('report.html'), adm = cti('admin.html'), fce = cti('netlify/functions/hlaseni.js');
  const duvody = "['illegal', 'copyright', 'intimate', 'child', 'privacy', 'other']";
  ok('stejný výčet důvodů ve funkci hlaseni, ve formuláři a pravidla hlášení z prohlížeče nepouští (me370)', fce.includes('const DUVODY = ' + duvody) && rep.includes('var DUVODY = ' + duvody) && /match \/hlaseni\/\{id\} \{[\s\S]*?allow create: if false;/.test(pravidla));
  ok('administrace umí pojmenovat každý důvod', ['illegal', 'copyright', 'intimate', 'child', 'privacy', 'other'].every(x => new RegExp('\\b' + x + ": '").test(adm)));
  ok('pravidla: hlášení čte jen správce a nejde přepsat', /match \/hlaseni\/\{id\} \{\s*allow get, list, delete: if spravce\(\);/.test(pravidla));
  ok("slovo report je vyhrazené na všech třech místech", [pravidla, cti('js/denik.js'), cti('start.html')].every(s => /'well-known', 'report'[,\]]/.test(s)));
  ok('adresa /report vede na report.html', /from = "\/report"\s*\n\s*to = "\/report\.html"/.test(cti('netlify.toml')));
  ok('stránka hlášení se neměří a neposílá odkazující adresu', !/cloudflareinsights/.test(rep) && /name="referrer" content="no-referrer"/.test(rep));
  ok('odkaz report je v patičce všech stránek služby', ['index.html', 'features.html', 'journals.html', 'start.html', 'stranka.html', 'report.html'].every(x => cti(x).includes('<a href="/report"')));
  ok('texty bez dlouhých pomlček', !/—/.test(rep.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '')));
  console.log('hlášení me87: kontrol ' + pocet + ', nesedí ' + zle);
  process.exit(zle ? 1 : 0);
})().catch(e => { console.error('TEST SPADL:', e); process.exit(2); });
