// me281: úvodní stránka bez knihovny Firebase čte zeď přes REST API Firestore.
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const ME = process.env.ME_DIR;
let spatne = 0;
const ok = (c, m) => { console.log((c ? 'ok    ' : 'ŠPATNĚ ') + m); if (!c) spatne++; };
const html = fs.readFileSync(path.join(ME, 'index.html'), 'utf8');
ok(!/firebasejs/.test(html), 'Úvodní stránka nestahuje knihovnu Firebase');
ok(/preconnect" href="https:\/\/firestore\.googleapis\.com" crossorigin/.test(html), 'Úvod se předem spojí s Firestore');
ok(/V\.karta\(bez, true, karty\.length < 4\)/.test(html), 'První čtyři fotky zdi mají přednost');

const KOREN = 'https://firestore.googleapis.com/v1/projects/p1/databases/(default)/documents';
const s = v => ({ stringValue: v }), b = v => ({ booleanValue: v });
const zaznam = (j, id, datum) => ({ document: { name: 'projects/p1/databases/(default)/documents/denik/' + j + '/galerie-v2/' + id,
  fields: { title: s('T' + id), date: s(datum), deleted: b(false), cover: s('https://x.test/' + id + '.jpg'), createdAt: { integerValue: '5' }, tags: { arrayValue: { values: [s('a')] } } } } });
let volani = [], bezIndexu = false, souhlas = { anna: true };
function odpoved(stav, data) { return Promise.resolve({ ok: stav >= 200 && stav < 300, status: stav, json: () => Promise.resolve(data) }); }
function fetchMock(url, o) {
  const body = o && o.body ? JSON.parse(o.body) : null;
  volani.push({ url, body });
  if (url === KOREN + ':runQuery') {
    const q = body.structuredQuery;
    if (q.from[0].collectionId !== 'sdilene') return odpoved(400, {});
    const zac = q.startAt ? q.startAt.values[0].referenceValue : null;
    return odpoved(200, zac ? [{ document: { name: 'projects/p1/databases/(default)/documents/sdilene/anna', fields: {} } }, { readTime: 'x' }] : [{ readTime: 'x' }]);
  }
  if (url === KOREN + '/denik/anna:runQuery') {
    if (bezIndexu && body.structuredQuery.orderBy) return odpoved(400, { error: { status: 'FAILED_PRECONDITION', message: 'index' } });
    return odpoved(200, [zaznam('anna', 'a1', '2026-11-10'), zaznam('anna', 'a2', '2026-11-12')]);
  }
  if (url === KOREN + '/denik/anna/galerie-v2/meta') return odpoved(200, { name: '.../meta', fields: { kartyText: b(true) } });
  if (url.startsWith(KOREN + '/sdilene/')) return souhlas[url.split('/').pop()] ? odpoved(200, { name: url, fields: {} }) : odpoved(404, { error: { status: 'NOT_FOUND' } });
  return odpoved(404, {});
}
function stranka() {
  const dom = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only', url: 'https://nothings.me/' });
  const w = dom.window;
  w.NOTHINGS_CONFIG = { firebase: { apiKey: 'x', projectId: 'p1' } };
  w.fetch = fetchMock;
  w.eval(fs.readFileSync(path.join(ME, 'js/sdilene.js'), 'utf8'));
  return w;
}
(async () => {
  let w = stranka();
  ok(typeof w.firebase === 'undefined', 'Na stránce není knihovna Firebase');
  let r = await w.NothingsVyrez.nacti({ deniku: 8, zJednoho: 4, zJinde: 0 });
  ok(r.zaznamy.length === 2 && r.zaznamy[0].id === 'a2', 'Záznamy deníku se načtou a seřadí podle data');
  ok(r.zaznamy[0]._adresa === 'https://anna.nothings.me/' && r.zaznamy[0]._kartyText === true, 'Adresa deníku a volba Text na kartách z meta');
  ok(r.zaznamy[0].createdAt === 5 && Array.isArray(r.zaznamy[0].tags), 'Čísla a seznamy se převedou z REST tvaru');
  const qz = volani.find(v => v.url.endsWith('/denik/anna:runQuery')).body.structuredQuery;
  ok(qz.from[0].collectionId === 'galerie-v2' && qz.where.fieldFilter.field.fieldPath === 'deleted' && qz.where.fieldFilter.value.booleanValue === false, 'Dotaz jen na nesmazané záznamy');
  ok(qz.orderBy[0].direction === 'DESCENDING' && qz.limit === 40, 'Nejnovějších 40 podle data');
  const qs = volani.find(v => v.url === KOREN + ':runQuery').body.structuredQuery;
  ok(qs.orderBy[0].field.fieldPath === '__name__' && /\/documents\/sdilene\/[a-z0-9]{2}$/.test(qs.startAt.values[0].referenceValue) && qs.startAt.before === true, 'Náhodný začátek v seznamu deníků (odkaz na dokument)');
  ok(volani.some(v => v.body && v.body.structuredQuery.endAt && v.body.structuredQuery.endAt.before === true), 'Dobrání od začátku (endBefore)');
  ok(!volani.some(v => /[?&]key=/.test(v.url)), 'Dotazy nenesou klíč v adrese');

  // Z paměti záložky: souhlas se ověří přes REST, deník bez souhlasu zmizí
  volani = []; souhlas.anna = false;
  r = await w.NothingsVyrez.nacti({ deniku: 8, zJednoho: 4, zJinde: 0 });
  ok(volani.some(v => v.url === KOREN + '/sdilene/anna'), 'Souhlas z paměti se ověří čtením sdilene/anna');
  ok(!r.zaznamy.some(e => e._adresa === 'https://anna.nothings.me/'), 'Deník bez souhlasu se neukáže');
  souhlas.anna = true;

  // Chybějící index: náhradní dotaz bez řazení
  w = stranka(); bezIndexu = true; volani = [];
  r = await w.NothingsVyrez.nacti({ deniku: 8, zJednoho: 4, zJinde: 0 });
  ok(r.zaznamy.length === 2 && volani.filter(v => v.url.endsWith('/denik/anna:runQuery')).length === 2, 'Bez indexu se použije dotaz bez řazení');
  bezIndexu = false;

  // Výpadek sítě: zeď se vzdá tiše
  w = stranka(); w.fetch = () => Promise.reject(new Error('offline'));
  r = await w.NothingsVyrez.nacti({ deniku: 8, zJednoho: 4, zJinde: 0 });
  ok(r.zaznamy.length === 0, 'Bez sítě prázdný výběr, žádná chyba');

  // Karta s předností
  const k = w.NothingsVyrez.karta({ id: '1', title: 'x', date: '2026-11-18', cover: 'https://x.test/a.jpg' }, true, true);
  const k2 = w.NothingsVyrez.karta({ id: '2', title: 'x', date: '2026-11-18', cover: 'https://x.test/b.jpg' }, true);
  ok(k.querySelector('img').getAttribute('fetchpriority') === 'high' && !k2.querySelector('img').hasAttribute('fetchpriority'), 'fetchpriority jen u karet s předností');
  console.log('špatně: ' + spatne);
  process.exitCode = spatne ? 1 : 0;
})();
