// me786: a tab of a Log becomes a Log of its own (Make a log) and goes back; nothing is lost when a step fails.
const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs');
const { falesnaDatabaze } = require('./falesna-databaze.js');
const ME = (process.env.ME_DIR || '/home/claude/me') + '/', read = f => fs.readFileSync(f, 'utf8');
const html = read(ME + 'app.html').replace(/<script[^>]*\ssrc=[^>]*>\s*<\/script>/g, '').replace(/<link[^>]*>/g, '');
const w8 = ms => new Promise(k => setTimeout(k, ms));
let zle = 0, pocet = 0; const ok = (p, v, info) => { pocet++; if (!v) zle++; console.log((v ? 'ok    | ' : 'ROZBITO | ') + p + (v || info === undefined ? '' : ' ' + JSON.stringify(info))); };
const D = 'denik/mercatino/', H = 'https://mercatino.nothings.me', L = id => D + 'logy/' + id + '/zapisy/';
const strana = x => Object.assign({ html: '', aliasy: [], vMenu: true, vPaticce: false, poradi: 10, createdAt: 1, updatedAt: 1 }, x);
const zapis = (id, zalozka, text, k) => Object.assign({ text, den: id.slice(0, 10), createdAt: 1, updatedAt: 1 }, zalozka ? { zalozka } : {}, k);
const zaklad = () => {
  const d = {};
  d['denik/mercatino'] = { uid: 'U1', createdAt: Date.now() - 86400000 };
  d['zaznamy/mercatino'] = { pocet: 5, ted: 1, stranek: 3 };
  d[D + 'stranky/plog'] = strana({ nazev: 'Notes', slug: 'notes', aliasy: ['zapisky'], log: { zalozky: ['Insights', 'Movies', 'Joy'], uvod: 'What I keep.' } });
  d[D + 'stranky/pnow'] = strana({ nazev: 'Now', slug: 'now', poradi: 20, now: { uvod: '', skupiny: ['Reading'], log: 'plog' } });
  d[D + 'stranky/pabout'] = strana({ nazev: 'About', slug: 'about', poradi: 30, html: '<p>See <a class="jlink" data-jid="s-plog" href="' + H + '/notes#Movies">my films</a> and <a class="jlink" data-jid="s-plog" href="' + H + '/notes#Joy">joy</a>.</p>' });
  d[L('plog') + '2026-12-11-1'] = zapis('2026-12-11-1', 'Movies', 'Perfect Days.\nQuiet and kind.', { odkazy: [{ t: 'Perfect Days', u: 'https://example.com/pd' }] });
  d[L('plog') + '2026-12-11-2'] = zapis('2026-12-11-2', 'Insights', 'Something I learned.');
  d[L('plog') + '2026-12-11-3'] = zapis('2026-12-11-3', 'Movies', 'Columbus.');
  d[L('plog') + '2001-05-04-1'] = zapis('2001-05-04-1', 'Movies', 'An old one.');
  d[L('plog') + '2026-12-20-1'] = zapis('2026-12-20-1', '', 'No tab at all.');
  d[D + 'galerie-v2/post1'] = { id: 'post1', date: '2026-12-12', title: 'Post', slug: 'post', tags: [], createdAt: 1, updatedAt: 1, deleted: false,
    notes: '<p><a class="jlink" data-jid="z-plog-2026-12-11-3" href="' + H + '/notes#2026-12-11-3">Columbus</a>, <a href="' + H + '/notes#2026-12-11-1">typed by hand</a>, <a class="jlink" data-jid="z-plog-2026-12-11-2" href="' + H + '/notes#2026-12-11-2">learned</a></p>' };
  return d;
};
async function okno(cesta, data, uid) {
  const errs = [], vc = new VirtualConsole();
  vc.on('jsdomError', e => { if (!/Not implemented/.test(e.message)) errs.push('JSDOM ' + e.message.slice(0, 200)); });
  vc.on('error', (...a) => errs.push('error ' + String(a[0]).slice(0, 200)));
  const w = new JSDOM(html, { url: H + cesta, runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc }).window;
  w.fetch = () => Promise.reject(new TypeError('Failed to fetch')); w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  w.scrollTo = () => {}; w.IntersectionObserver = w.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} };
  w.confirm = () => true; w.alert = () => {};
  falesnaDatabaze(w, data, uid);
  const ev = c => { try { w.eval(c); } catch (e) { errs.push('EVAL ' + e.message); } };
  ev(read(ME + 'js/denik.js'));
  ['node_modules/react/umd/react.production.min.js', 'node_modules/react-dom/umd/react-dom.production.min.js', 'node_modules/dompurify/dist/purify.min.js'].forEach(f => ev(read(f)));
  ev(read(ME + 'js/config.js').replace(/PASTE_API_KEY/, 'k').replace(/"PASTE/g, '"x'));
  ['jazyk', 'security', 'core', 'emoji', 'components', 'gallery', 'zmeny', 'odkazy', 'app'].forEach(n => { const s = w.document.createElement('script'); s.textContent = read(ME + 'js/' + n + '.js'); w.document.body.appendChild(s); });
  w.document.dispatchEvent(new w.Event('DOMContentLoaded')); await w8(900);
  const d = w.document, tl = (t, kde) => [...(kde || d).querySelectorAll('button,a')].find(b => b.textContent.trim() === t);
  const klik = async (t, kde, cekej = 120) => { const b = tl(t, kde); if (!b) { errs.push('chybí tlačítko ' + t); return; } b.click(); await w8(cekej); };
  return { w, d, db: w.__db, errs, tl, klik, zapisy: id => Object.keys(w.__db).filter(k => k.indexOf(L(id)) === 0).map(k => k.split('/').pop()).sort(), stranky: () => Object.keys(w.__db).filter(k => /\/stranky(-koncepty)?\//.test(k)) };
}
const make = async (o, cekej) => { await o.klik('Edit tabs'); const li = [...o.d.querySelectorAll('.lg-zu-seznam li')].find(x => x.querySelector('input').value === 'Movies'); await o.klik('Make a log', li); await o.klik('Move to Movies', null, cekej || 700); };
const dite = db => Object.keys(db).find(k => /\/stranky(-koncepty)?\//.test(k) && (db[k].log || {}).z === 'plog');
(async () => {
  let o = await okno('/notes', zaklad(), 'U1');
  await o.klik('Edit tabs');
  let nabidky = [...o.d.querySelectorAll('.lg-zu-seznam li')].filter(li => o.tl('Make a log', li)).map(li => li.querySelector('input').value).join();
  ok('Make a log only at tabs that hold notes', nabidky === 'Insights,Movies', nabidky);
  const pz = JSON.stringify(o.db);
  await o.klik('Make a log', [...o.d.querySelectorAll('.lg-zu-seznam li')][1]);
  const ot = (o.d.querySelector('.lg-stehovani') || { textContent: '' }).textContent;
  ok('the question names the tab and the address', /Make Movies its own log\?/.test(ot) && /mercatino\.nothings\.me\/movies/.test(ot), ot);
  await o.klik('Cancel'); ok('Cancel changes nothing', JSON.stringify(o.db) === pz && !!o.d.querySelector('.lg-zu-seznam'));
  await o.klik('Cancel');
  await make(o);
  let k = dite(o.db), id = k && k.split('/').pop(), s = k && o.db[k];
  ok('a published page Movies at /movies, out of the menu', !!s && /\/stranky\//.test(k) && s.nazev === 'Movies' && s.slug === 'movies' && s.vMenu === false, s);
  ok('its notes keep their ids', o.zapisy(id).join() === '2001-05-04-1,2026-12-11-1,2026-12-11-3', o.zapisy(id));
  const n = o.db[L(id) + '2026-12-11-1'];
  ok('with the text, the day and the link, without a tab', n && n.text === 'Perfect Days.\nQuiet and kind.' && n.den === '2026-12-11' && n.odkazy[0].u === 'https://example.com/pd' && !('zalozka' in n), n);
  ok('the rest stays in Notes', o.zapisy('plog').join() === '2026-12-11-2,2026-12-20-1', o.zapisy('plog'));
  ok('the tab is gone, the others and the intro stay', JSON.stringify(o.db[D + 'stranky/plog'].log) === JSON.stringify({ zalozky: ['Insights', 'Joy'], uvod: 'What I keep.' }), o.db[D + 'stranky/plog'].log);
  ok('the new Log opens', o.w.location.pathname === '/movies' && (o.d.querySelector('.zm-nadpis') || {}).textContent.indexOf('Movies') === 0 && o.d.querySelectorAll('.lg-radek').length === 3, [o.w.location.pathname, o.d.querySelectorAll('.lg-radek').length]);
  let t = o.db[D + 'galerie-v2/post1'].notes;
  ok('links to moved notes follow, others stay', t.includes('data-jid="z-' + id + '-2026-12-11-3"') && t.includes('/movies#2026-12-11-3') && t.includes('/movies#2026-12-11-1') && t.includes('data-jid="z-plog-2026-12-11-2"') && t.includes('/notes#2026-12-11-2'), t);
  t = o.db[D + 'stranky/pabout'].html;
  ok('a link to the tab leads to the Log', t.includes('data-jid="s-' + id + '"') && /\/movies"/.test(t) && t.includes('/notes#Joy'), t);
  ok('no errors', !o.errs.length, o.errs);
  const po = JSON.parse(JSON.stringify(o.db));
  // tabs of its own
  ok('the way back is offered', !!o.tl('Move back to Notes'));

  // visitor
  o = await okno('/notes', JSON.parse(JSON.stringify(po)));
  ok('Notes say where the films are', (o.d.querySelector('.lg-vlastni') || {}).textContent === 'Movies has its own log.', (o.d.querySelector('.lg-vlastni') || {}).textContent);
  await o.klik('Movies', o.d.querySelector('.lg-vlastni'), 300);
  ok('and lead there; a visitor sees no way back', o.w.location.pathname === '/movies' && !o.d.querySelector('.lg-vratit') && !o.d.querySelector('.lg-uprav-zal'));
  ok('no errors (visitor)', !o.errs.length, o.errs);
  o = await okno('/notes#2026-12-11-3', JSON.parse(JSON.stringify(po))); await w8(300);
  ok('an old shared link to a moved note finds it', o.w.location.pathname + o.w.location.hash === '/movies#2026-12-11-3' && /Columbus/.test((o.d.querySelector('.je-cil') || {}).textContent || ''), o.w.location.href);
  o = await okno('/notes#Movies', JSON.parse(JSON.stringify(po))); await w8(300);
  ok('and so does one to the tab', o.w.location.pathname === '/movies' && !o.w.location.hash, o.w.location.href);
  o = await okno('/notes#2026-12-11-2', JSON.parse(JSON.stringify(po)));
  ok('a note that stayed opens in Notes', o.w.location.pathname === '/notes' && /learned/.test((o.d.querySelector('.je-cil') || {}).textContent || ''));

  // hide the sentence and show it again
  o = await okno('/notes', JSON.parse(JSON.stringify(po)), 'U1');
  await o.klik('Edit tabs'); await o.klik('Hide', o.d.querySelector('.lg-zalozky-uprava')); ok('Hide', o.db[k].log.tise === true && o.db[k].log.z === 'plog');
  await o.klik('Show', o.d.querySelector('.lg-zalozky-uprava')); ok('Show', !('tise' in o.db[k].log));

  // back: a note of the same day was added to Notes meanwhile and took the free id
  const zpet = JSON.parse(JSON.stringify(po));
  zpet[L('plog') + '2026-12-11-1'] = zapis('2026-12-11-1', 'Joy', 'Written later.');
  zpet[D + 'stranky/pnow'].now.log = id; zpet[k].log.zalozky = ['Cinema']; zpet[L(id) + '2026-12-11-3'].zalozka = 'Cinema';
  o = await okno('/movies', zpet, 'U1');
  await o.klik('Move back to Notes'); ok('the question warns about the tabs', /under the tab Movies\. The tabs and the intro/.test(o.d.querySelector('.lg-vratit').textContent), o.d.querySelector('.lg-vratit').textContent);
  await o.klik('Move back to Notes', null, 800);
  ok('all notes are back, nothing overwritten', o.zapisy('plog').join() === '2001-05-04-1,2026-12-11-1,2026-12-11-2,2026-12-11-3,2026-12-11-4,2026-12-20-1' && o.db[L('plog') + '2026-12-11-1'].text === 'Written later.' && /Perfect Days/.test(o.db[L('plog') + '2026-12-11-4'].text), o.zapisy('plog'));
  ok('under the tab Movies', o.db[L('plog') + '2026-12-11-3'].zalozka === 'Movies' && o.db[D + 'stranky/plog'].log.zalozky.join() === 'Insights,Joy,Movies');
  ok('the page and its notes are gone, its address leads to Notes', !dite(o.db) && !o.zapisy(id).length && o.db[D + 'stranky/plog'].aliasy.join() === 'movies,zapisky', o.db[D + 'stranky/plog'].aliasy);
  ok('Now writes finished lines to Notes again', o.db[D + 'stranky/pnow'].now.log === 'plog');
  t = o.db[D + 'galerie-v2/post1'].notes; ok('links follow, also to the new id', t.includes('/notes#2026-12-11-3') && t.includes('/notes#2026-12-11-4') && !t.includes('/movies'), t);
  t = o.db[D + 'stranky/pabout'].html; ok('and to the tab', t.includes('/notes#Movies') && t.includes('data-jid="s-plog"'), t);
  ok('no errors (back)', !o.errs.length && o.w.location.pathname === '/notes', o.errs);
  // once more: the address /movies is free again for it
  await make(o); ok('made again at the same address', (o.db[dite(o.db)] || {}).slug === 'movies' && o.db[D + 'stranky/plog'].aliasy.join() === 'zapisky', o.db[D + 'stranky/plog'].aliasy);

  // failures
  const text = db => Object.keys(db).filter(x => /\/zapisy\//.test(x)).map(x => db[x].text).sort().join('|');
  const pred = text(zaklad());
  for (const [popis, kdy] of [['writing the copy', (d, p) => d === 'set' && /zapisy/.test(p)], ['reading the copy back', (() => { let c = 0; return (d, p) => d === 'get' && /zapisy$/.test(p) && ++c > 2; })()]]) {
    o = await okno('/notes', zaklad(), 'U1'); o.w.__selhat = kdy;
    await make(o);
    ok('fails while ' + popis + ': Notes are untouched, no page is left', text(o.db) === pred && o.zapisy('plog').length === 5 && !dite(o.db) && /Nothing is lost/.test((o.d.querySelector('.zm-chyba') || {}).textContent || ''), [o.zapisy('plog'), dite(o.db)]);
  }
  o = await okno('/notes', zaklad(), 'U1'); o.w.__selhat = (d, p) => d === 'delete' && /logy\/plog/.test(p);
  await make(o); ok('fails while deleting: every note still exists', o.zapisy('plog').length === 5 && o.zapisy(dite(o.db).split('/').pop()).length === 3);
  o.w.__selhat = null; await o.klik('Move to Movies', null, 700);
  ok('the second try finishes, without doubles', o.stranky().filter(x => (o.db[x].log || {}).z).length === 1 && text(o.db) === pred && o.zapisy('plog').length === 2, [o.zapisy('plog'), text(o.db)]);

  // full journal, taken address, many notes
  let v = zaklad(); v['zaznamy/mercatino'].stranek = 30; o = await okno('/notes', v, 'U1'); await make(o);
  ok('30 pages: says so, changes nothing', /most pages/.test((o.d.querySelector('.zm-chyba') || {}).textContent || '') && !dite(o.db) && text(o.db) === pred, (o.d.querySelector('.zm-chyba') || {}).textContent);
  v = zaklad(); v[D + 'galerie-v2/post1'].slug = 'movies'; for (let i = 1; i <= 240; i++) { const den = new Date(Date.UTC(2020, 0, i)).toISOString().slice(0, 10); v[L('plog') + den + '-1'] = zapis(den + '-1', 'Movies', 'Film ' + i); }
  o = await okno('/notes', v, 'U1'); await make(o, 1500); k = dite(o.db);
  ok('a post has the address: movies-2; 243 notes move', k && o.db[k].slug === 'movies-2' && o.zapisy(k.split('/').pop()).length === 243 && o.zapisy('plog').length === 2, k && [o.db[k].slug, o.zapisy(k.split('/').pop()).length]);
  // a draft Log
  v = zaklad(); v[D + 'stranky-koncepty/plog'] = v[D + 'stranky/plog']; delete v[D + 'stranky/plog'];
  o = await okno('/notes', v, 'U1'); await make(o); ok('from a draft comes a draft', /stranky-koncepty/.test(dite(o.db) || ''), dite(o.db));
  console.log('t-log786: ' + (pocet - zle) + '/' + pocet); process.exit(zle ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
