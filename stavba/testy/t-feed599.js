// me599: the shared wall (front page, Journals) takes only chosen posts from a journal set to "Only chosen".
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const ME = process.env.ME_DIR;
let spatne = 0;
const ok = (c, m) => { console.log((c ? 'ok    ' : 'ŠPATNĚ ') + m); if (!c) spatne++; };

// Fake Firestore: journals in sdilene, their meta and posts. Records every query.
function svet(nastav) {
  const dom = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only', url: 'https://nothings.me/' });
  const w = dom.window;
  w.NOTHINGS_CONFIG = { firebase: { apiKey: 'x' } };
  const dotazy = [];
  const snap = docs => ({ docs, empty: !docs.length, size: docs.length, forEach: fn => docs.forEach(fn) });
  const dokument = (id, x) => ({ id, exists: true, data: () => JSON.parse(JSON.stringify(x)) });
  function dotaz(cesta, q) {
    const dal = zmena => { const n = Object.assign({ where: [], order: null, limit: 0 }, q); n.where = q.where.slice(); zmena(n); return dotaz(cesta, n); };
    return {
      where: (f, op, v) => dal(n => n.where.push([f, op, v])),
      orderBy: (f, smer) => dal(n => { n.order = [f, smer]; }),
      startAt: () => dal(() => {}), endBefore: () => dal(n => { n.pred = true; }),
      limit: k => dal(n => { n.limit = k; }),
      get: () => {
        dotazy.push({ cesta, where: q.where.map(x => x.join(' ')).join(' && '), order: q.order ? q.order.join(' ') : '', limit: q.limit });
        if (cesta === 'sdilene') return Promise.resolve(snap(q.pred ? [] : Object.keys(nastav.deniky).map(j => dokument(j, { uid: 'u' }))));
        const j = cesta.split('/')[1];
        const d = nastav.deniky[j];
        if (q.order && q.where.some(x => x[0] === 'naNothings') && !nastav.index) { const e = new Error('index'); e.code = 'failed-precondition'; return Promise.reject(e); }
        if (nastav.chybaVyberu && q.where.some(x => x[0] === 'naNothings')) return Promise.reject(new Error('offline'));
        let v = d.posts.filter(p => q.where.every(([f, , val]) => p[f] === val));
        if (q.order) v.sort((a, b) => (a.date < b.date ? 1 : -1));
        if (q.limit) v = v.slice(0, q.limit);
        return Promise.resolve(snap(v.map(p => dokument(p.id, p))));
      }
    };
  }
  const db = {
    collection: c => dotaz(c, { where: [], order: null, limit: 0 }),
    doc: p => ({ get: () => {
      const casti = p.split('/');
      if (casti[0] === 'sdilene') return Promise.resolve({ exists: !!nastav.deniky[casti[1]] });
      const d = nastav.deniky[casti[1]];
      if (nastav.chybaMeta) return Promise.reject(new Error('offline'));
      return Promise.resolve(d.meta ? dokument('meta', d.meta) : { exists: false, data: () => undefined });
    } })
  };
  w.firebase = { apps: [{ name: '[DEFAULT]', firestore: () => db }], initializeApp: () => ({ firestore: () => db }), firestore: { FieldPath: { documentId: () => '__name__' } } };
  w.eval(fs.readFileSync(path.join(ME, 'js/sdilene.js'), 'utf8'));
  return { w, dotazy };
}
const post = (id, date, extra) => Object.assign({ id, date, title: 'post ' + id, notes: '<p>text ' + id + '</p>', deleted: false }, extra || {});
const volby = { deniku: 8, zJednoho: 4, zJinde: 0 };
// 50 posts: the newest 40 hold no chosen post, two chosen ones are old (the wall must still find them)
const mnoho = [];
for (let i = 0; i < 50; i++) mnoho.push(post('p' + i, '2026-11-' + String(30 - Math.floor(i / 2)).padStart(2, '0')));
mnoho[45].naNothings = true; mnoho[48].naNothings = true; mnoho[3].naNothings = false;

(async () => {
  let s = svet({ index: true, deniky: { anna: { meta: { feedVyber: true }, posts: mnoho }, bob: { meta: {}, posts: [post('b1', '2026-12-01'), post('b2', '2026-12-02', { naNothings: true })] } } });
  let r = await s.w.NothingsVyrez.nacti(volby);
  const ann = r.zaznamy.filter(e => /anna/.test(e._adresa)).map(e => e.id).sort();
  const bob = r.zaznamy.filter(e => /bob/.test(e._adresa)).map(e => e.id).sort();
  ok(ann.join() === 'p45,p48', 'Jen vybrané: na zdi jsou jen dva vybrané příspěvky, i když jsou starší než 40 nejnovějších (' + ann.join() + ')');
  ok(bob.join() === 'b1,b2', 'Deník bez volby (Všechny): ukazuje všechno jako dřív (' + bob.join() + ')');
  ok(s.dotazy.some(d => /anna/.test(d.cesta) && /naNothings == true/.test(d.where) && /deleted == false/.test(d.where)), 'Dotaz na vybrané obsahuje deleted == false (pravidla ho jinak odmítnou)');
  ok(!s.dotazy.some(d => /bob/.test(d.cesta) && /naNothings/.test(d.where)), 'Deník bez volby se na vybrané neptá (žádné čtení navíc)');

  s = svet({ index: false, deniky: { anna: { meta: { feedVyber: true }, posts: mnoho } } });
  r = await s.w.NothingsVyrez.nacti(volby);
  ok(r.zaznamy.map(e => e.id).sort().join() === 'p45,p48', 'Bez složeného indexu: dotaz bez řazení, výsledek stejný');

  s = svet({ index: true, chybaVyberu: true, deniky: { anna: { meta: { feedVyber: true }, posts: mnoho } } });
  r = await s.w.NothingsVyrez.nacti(volby);
  ok(r.zaznamy.length === 0, 'Když dotaz na vybrané selže, z deníku se neukáže nic (ne všechno)');

  s = svet({ index: true, chybaMeta: true, deniky: { anna: { meta: { feedVyber: true }, posts: mnoho } } });
  r = await s.w.NothingsVyrez.nacti(volby);
  ok(r.zaznamy.length === 0, 'Když se nepřečte meta deníku, deník se tentokrát vynechá (mohl mít Jen vybrané)');

  const smazany = [post('x1', '2026-12-05', { naNothings: true, deleted: true }), post('x2', '2026-12-04', { naNothings: true, page: 'about' }), post('x3', '2026-12-03', { naNothings: true })];
  s = svet({ index: true, deniky: { anna: { meta: { feedVyber: true }, posts: smazany } } });
  r = await s.w.NothingsVyrez.nacti(volby);
  ok(r.zaznamy.map(e => e.id).join() === 'x3', 'Smazané a stránky nejdou na zeď ani když jsou vybrané');

  const skryta = [post('y1', '2026-12-05', { naNothings: true, tags: ['tajne'] }), post('y2', '2026-12-04', { naNothings: true })];
  s = svet({ index: true, deniky: { anna: { meta: { feedVyber: true, collections: [{ id: 'c', name: 'Jen stránky', tags: ['tajne'], jenStranky: true }] }, posts: skryta } } });
  r = await s.w.NothingsVyrez.nacti(volby);
  ok(r.zaznamy.map(e => e.id).join() === 'y2', 'Kolekce jen na stránkách má přednost před výběrem');

  s = svet({ index: true, deniky: { anna: { meta: { feedVyber: true }, posts: [post('z1', '2026-12-05')] } } });
  r = await s.w.NothingsVyrez.nacti(volby);
  ok(r.zaznamy.length === 0 && r.deniky.length === 0, 'Jen vybrané a nic nevybráno: deník na zdi není vůbec');

  const zdroj = fs.readFileSync(path.join(ME, 'js/sdilene.js'), 'utf8');
  ok(/PAMET = 'nothings-vyrez-(\d+)'/.test(zdroj) && +RegExp.$1 >= 8, 'Paměť záložky má nový klíč (stará paměť z doby před výběrem se nepoužije)');

  // Settings and editor are wired: texts translated, the field written by the editor button.
  const g = fs.readFileSync(path.join(ME, 'js/gallery.js'), 'utf8'), c = fs.readFileSync(path.join(ME, 'js/components.js'), 'utf8'), j = fs.readFileSync(path.join(ME, 'js/jazyk.js'), 'utf8'), a = fs.readFileSync(path.join(ME, 'js/app.js'), 'utf8');
  ok(/onUpdate\(\{ naNothings: !ano \}\)/.test(g), 'Editor zapisuje naNothings');
  ok(/feedVyber: v/.test(a) && /setFeedVyber\(_dd\.feedVyber === true\)/.test(a), 'Aplikace ukládá i čte meta.feedVyber');
  ['Které příspěvky', 'Jen vybrané', 'Ukázat tenhle příspěvek na nothings.me', 'Je na nothings.me. Kliknutím ho odebereš.', 'Na nothings.me'].forEach(t => ok(j.indexOf("'" + t + "':") !== -1 && (c.indexOf(t) !== -1 || g.indexOf(t) !== -1), 'Přeloženo a použito: ' + t));
  const pr = fs.readFileSync(path.join(ME, 'firestore.rules'), 'utf8');
  ok(/'naNothings'\]\)/.test(pr) && /anoNeNeboNic\(nove, 'naNothings'\)/.test(pr), 'Pravidla: naNothings povolené jen jako ano/ne');
  ok(/'feedVyber'(, 'pruvodce')?(, 'everything')?(, 'everythingKde')?(, 'pismoNadpisu', 'pismoTextu')?\]\)/.test(pr) && /anoNeNeboNic\(nove, 'feedVyber'\)/.test(pr), 'Pravidla: feedVyber povolené jen jako ano/ne');
  console.log('špatně: ' + spatne);
  process.exitCode = spatne ? 1 : 0;
})();
