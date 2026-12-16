// me685: empty journals in the admin (Terms: Empty journals). The list is read only after a click,
// trash and untouched first-step drafts do not count, anything else keeps a journal out of the list,
// and a journal that got content in the meantime is not deleted.
const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync((process.env.ME_DIR || '/home/claude/me') + '/admin.html', 'utf8').replace(/<script src=[^>]*><\/script>/g, '').replace(/<link[^>]*>/g, '');
let zle = 0, pocet = 0; const ok = (p, c) => { pocet++; if (!c) zle++; console.log((c ? 'ok    | ' : 'ROZBITO | ') + p); };
const DEN = 86400000;
(async () => {
  const errs = []; const vc = new VirtualConsole(); vc.on('jsdomError', e => errs.push(e.message.slice(0, 160)));
  const dom = new JSDOM(html, { url: 'https://nothings.me/admin', runScripts: 'outside-only', virtualConsole: vc }); const w = dom.window;
  // The page's clock stands at 10 Jan 2027 noon (UTC): a journal started on 11 Dec 2026 is 30 days old,
  // journals started before 11 Dec 2026 still have until the end of 10 Jan 2027.
  const ted = Date.UTC(2027, 0, 10, 12); w.Date.now = () => ted;
  const stary = Date.UTC(2026, 10, 1), novy = ted - 3 * DEN, davno = Date.UTC(2026, 11, 11, 0, 30);
  const OSNOVA = '<p>Hi, I am … Write a few sentences about yourself here.</p><p>What you do, what you like, and where people can find you elsewhere.</p>';
  const jm = ['zoli', 'seznam', 'plny', 'koncept', 'stranka', 'logzapis', 'nowradek', 'linksodkaz', 'placeny', 'nic', 'prvnikroky', 'jenkos', 'zavreny', 'cerstvy', 'pozdeji', 'bezpole'];
  const store = { denik: {}, ucty: {}, blokovane: {}, predplatne: { placeny: { typ: 'rocni', do: ted + 100 * DEN } } };
  jm.forEach((j, i) => { store.denik[j] = { uid: 'U' + i, createdAt: davno, credo: j === 'nic' ? 'My quote' : '' }; store.ucty['U' + i] = { jmeno: j, email: j + '@example.com' }; });
  store.denik.cerstvy.createdAt = novy;         // younger than 30 days
  store.denik.pozdeji.createdAt = stary;        // started before 11 Dec 2026: until 10 Jan 2027
  const d = (cesta, obsah) => { store['denik/' + cesta] = obsah; };
  d('zoli/galerie-v2', {}); d('seznam/galerie-v2', {});
  d('plny/galerie-v2', { meta: {}, p1: { deleted: false, title: 'Hello' } });
  d('koncept/galerie-v2-koncepty', { k1: { koncept: true, deleted: false, title: '', notes: '<p>one word</p>' } });
  d('stranka/stranky-koncepty', { s1: { nazev: 'About', html: '<p>I am Pepa.</p>' } });
  d('logzapis/stranky-koncepty', { l1: { nazev: 'Log', html: '', log: { uvod: '' } } }); d('logzapis/logy/l1/zapisy', { z1: { text: 'x' } });
  d('nowradek/stranky-koncepty', { n1: { nazev: 'Now', html: '', now: { skupiny: ['Reading'] } } }); d('nowradek/nyni/n1/radky', { r1: { text: 'x' } });
  d('linksodkaz/stranky-koncepty', { o1: { nazev: 'Links', html: '', links: { skupiny: ['Blogs'] } } }); d('linksodkaz/odkazy/o1/radky', { o1: { nazev: 'x' } });
  d('placeny/galerie-v2', {});
  d('nic/galerie-v2', { meta: {} });
  d('prvnikroky/stranky-koncepty', { a: { nazev: 'About', html: OSNOVA }, l: { nazev: 'Log', html: '', log: { uvod: 'Small changes in my life. Newest first.' } }, n: { nazev: 'Now', html: '', now: {} }, o: { nazev: 'Links', html: '', links: {} }, b: { nazev: 'About me', html: '<p><br></p>' } });
  d('jenkos/galerie-v2-kos', { a: { title: 'Old' }, b: { title: 'Older' } }); d('jenkos/stranky-kos', { s: { nazev: 'Gone', html: '<p>text</p>' } }); d('jenkos/galerie-v2', { x: { deleted: true, title: 'soft deleted' } });
  d('zavreny/galerie-v2-koncepty', { k: { koncept: true, deleted: false, title: '', notes: '<p><br></p>', tags: [], date: '2026-11-01' } });
  d('bezpole/galerie-v2', { p: { title: 'A post without the deleted field' } });
  const cteni = [], zapisy = [];
  const snap = docs => ({ size: docs.length, empty: !docs.length, docs, forEach(f) { docs.forEach(f); }, data: () => ({ count: docs.length }) });
  const q = (col, filtry = [], lim = 0) => {
    const najdi = () => { cteni.push(col); const o = store[col] || {}; let docs = Object.keys(o).map(id => ({ id, data: () => ({ ...o[id] }), ref: { cesta: col + '/' + id } })); filtry.forEach(f => { docs = docs.filter(x => x.data()[f[0]] === f[1]); }); if (lim) docs = docs.slice(0, lim); return Promise.resolve(snap(docs)); };
    return { where: (pole, op, hodnota) => q(col, filtry.concat([[pole, hodnota]]), lim), orderBy: () => q(col, filtry, lim), limit: n => q(col, filtry, n), count: () => ({ get: najdi }), get: najdi };
  };
  const smazDoc = p => { const c = p.slice(0, p.lastIndexOf('/')), i = p.slice(p.lastIndexOf('/') + 1); if (store[c]) delete store[c][i]; };
  const db = {
    collection: c => q(c),
    doc: p => { const c = p.slice(0, p.lastIndexOf('/')), i = p.slice(p.lastIndexOf('/') + 1); return { get() { const o = (store[c] || {})[i]; return Promise.resolve({ exists: !!o, data: () => o }); }, set(v) { zapisy.push('SET ' + p); (store[c] = store[c] || {})[i] = v; return Promise.resolve(); }, delete() { zapisy.push('DEL ' + p); smazDoc(p); return Promise.resolve(); } }; },
    batch: () => { const ops = []; return { delete(r) { ops.push(r.cesta || r); }, commit() { ops.forEach(o => { if (typeof o === 'string') { zapisy.push('BDEL ' + o); smazDoc(o); } }); return Promise.resolve(); } }; }
  };
  const docPuvodni = db.doc; db.doc = p => { const r = docPuvodni(p); r.cesta = p; return r; };
  w.NOTHINGS_CONFIG = { firebase: { apiKey: 'k' } };
  w.firebase = { initializeApp() { }, auth: Object.assign(() => ({ onAuthStateChanged(f) { setTimeout(() => f({ uid: 'A', email: 'admin@x.cz' }), 0); }, signOut() { } }), { GoogleAuthProvider: function () { } }), firestore: Object.assign(() => db, { Timestamp: { fromMillis: ms => ({ toMillis: () => ms }) } }), storage: () => ({ ref: () => ({ listAll: () => Promise.resolve({ items: [] }) }) }) };
  w.eval([...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].pop()[1]);
  const doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)), $ = id => doc.getElementById(id);
  await wait(80);
  ok('before the click nothing inside journals is read', !cteni.some(c => /koncepty|\/logy\/|\/nyni\/|\/odkazy\/|-kos$/.test(c)));
  ok('before the click the table is hidden', $('prazdne-obal').hidden);
  $('tl-prazdne-najit').click(); await wait(150);
  const radky = () => [...doc.querySelectorAll('#t-prazdne tr')];
  const jmena = () => radky().map(r => r.getAttribute('data-jmeno'));
  const radek = j => radky().find(r => r.getAttribute('data-jmeno') === j);
  const txt = j => [...radek(j).children].map(c => c.textContent).join(' | ');
  const tl = j => radek(j).querySelector('button');
  ok('the list holds exactly the empty journals: ' + jmena().join(','), JSON.stringify(jmena().slice().sort()) === JSON.stringify(['cerstvy', 'jenkos', 'nic', 'pozdeji', 'prvnikroky', 'zavreny']));
  ok('the owner\'s own journals are never listed', !jmena().includes('zoli') && !jmena().includes('seznam'));
  ok('a paid journal is never listed', !jmena().includes('placeny'));
  ok('a journal with one post is not empty', !jmena().includes('plny'));
  ok('a post without the deleted field still counts as a post', !jmena().includes('bezpole'));
  ok('a draft post with one word is not empty', !jmena().includes('koncept'));
  ok('a draft page with text is not empty', !jmena().includes('stranka'));
  ok('a Log with one note is not empty', !jmena().includes('logzapis'));
  ok('a Now page with one line is not empty', !jmena().includes('nowradek'));
  ok('a Links page with one link is not empty', !jmena().includes('linksodkaz'));
  ok('a quote alone does not count: ' + txt('nic'), /\| nic \|/.test(txt('nic')));
  ok('untouched first-step drafts are named: ' + txt('prvnikroky'), /nedotčený koncept: /.test(txt('prvnikroky')) && /Log/.test(txt('prvnikroky')) && /Links/.test(txt('prvnikroky')));
  ok('trash does not count and is shown: ' + txt('jenkos'), /v koši: 4/.test(txt('jenkos')));
  ok('a post opened and closed without writing does not count: ' + txt('zavreny'), /prázdný koncept příspěvku: 1/.test(txt('zavreny')));
  ok('the row shows the e-mail of the owner', /nic@example\.com/.test(txt('nic')));
  ok('after 30 days Delete is enabled', !tl('nic').disabled && /\| teď \|/.test(txt('nic')));
  ok('younger than 30 days: Delete is disabled and the date is shown', tl('cerstvy').disabled && /\| od \d/.test(txt('cerstvy')));
    ok('started before 11 Dec 2026: not before 11 Jan 2027 (' + txt('pozdeji') + ')', tl('pozdeji').disabled && /od 11\. 1\. 2027/.test(txt('pozdeji')));
  ok('the note says how many were found', /Prázdných deníků: 6/.test($('hl-prazdne').textContent));
  ok('searching writes nothing', zapisy.length === 0);

  // Delete goes through the same typed confirmation; an empty journal is deleted and leaves the list
  tl('nic').click(); await wait(60);
  ok('Delete opens the usual confirmation with the name', !$('smaz').hidden && /nic\.nothings\.me/.test($('smaz-jmeno').textContent) && $('tl-smazat').disabled);
  ok('nothing is written before the name is typed', zapisy.length === 0);
  $('smaz-potvrzeni').value = 'nic'; $('smaz-potvrzeni').dispatchEvent(new w.Event('input'));
  ok('typing the name enables the button', !$('tl-smazat').disabled);
  $('form-smazat').dispatchEvent(new w.Event('submit', { cancelable: true })); await wait(200);
  ok('the empty journal is deleted (document, account link, block)', !store.denik.nic && !store.ucty.U9 && !store.blokovane.nic);
  ok('its row leaves the list', !jmena().includes('nic'));

  // The owner writes something between the list and the confirmation: nothing is deleted, the block is lifted
  tl('prvnikroky').click(); await wait(60);
  ok('second journal: confirmation open', !$('smaz').hidden && /prvnikroky/.test($('smaz-jmeno').textContent));
  d('prvnikroky/galerie-v2', { p: { deleted: false, title: 'First post after all' } });
  $('smaz-potvrzeni').value = 'prvnikroky'; $('smaz-potvrzeni').dispatchEvent(new w.Event('input'));
  const pred = zapisy.length;
  $('form-smazat').dispatchEvent(new w.Event('submit', { cancelable: true })); await wait(200);
  ok('a journal that got a post in the meantime is NOT deleted', !!store.denik.prvnikroky && !!store.ucty.U10 && !!store['denik/prvnikroky/galerie-v2'].p);
  ok('its block is lifted again', !store.blokovane.prvnikroky);
  ok('only the block was written and removed: ' + zapisy.slice(pred).join(', '), zapisy.slice(pred).every(z => /blokovane\/prvnikroky$/.test(z)));
  ok('the message says why', /není prázdný/.test($('hl-smazat').textContent) && /Nic se nesmazalo/.test($('hl-smazat').textContent));

  // The same check on the Delete button in the list
  doc.getElementById('tl-nesmazat').click();
  d('zavreny/galerie-v2-koncepty', { k: { koncept: true, deleted: false, title: 'Now it has a title', notes: '' } });
  tl('zavreny').click(); await wait(60);
  ok('a journal that is no longer empty does not even open the confirmation', $('smaz').hidden && !jmena().includes('zavreny') && /už prázdný není/.test($('hl-prazdne').textContent));

  // Deleting from the ordinary journal list is unchanged (no emptiness check)
  ok('no script errors ' + errs.join(';'), errs.length === 0);
  console.log('t-prazdne685: ' + (pocet - zle) + '/' + pocet); process.exit(zle ? 1 : 0);
})();
