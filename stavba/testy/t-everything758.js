// me758: the photos on Now go into the journal's own Everything, only while a visitor sees them on Now.
const fs = require('fs'), vm = require('vm');
const ME = (process.env.ME_DIR || '/home/claude/me') + '/';
const r = f => fs.readFileSync(ME + f, 'utf8');
const ev = r('js/everything.js'), core = r('js/core.js'), app = r('js/app.js'), vs = r('js/everything-vsech.js');
let zle = 0, pocet = 0; const ok = (x, v) => { pocet++; if (!v) zle++; console.log((v ? 'ok    | ' : 'ROZBITO | ') + x); };
(async () => {
  // the real gather with everything it stands on, from the start of the file to the groups
  const telo = ev.slice(ev.indexOf('const dayOf') > 0 ? ev.lastIndexOf('\n', ev.indexOf('const isDay')) : 0, ev.indexOf('  // Months, newest first.'));
  const gather = vm.runInNewContext('(() => {' + telo + '; return gather; })()', { Date, Object, Promise, String, Array, isFinite, document: { createElement: () => ({ set innerHTML(v) { this.t = v.replace(/<[^>]+>/g, ''); }, get textContent() { return this.t; }, querySelectorAll: () => [] }) } });
  const zive = new Function(core.slice(core.indexOf('const NOW_FOTKA_DNI'), core.indexOf('\n', core.indexOf('const jeZivaFotkaNow'))).replace(/\n\/\/[^\n]*/g, '') + '; return jeZivaFotkaNow;')();
  const DEN = 86400000, ted = Date.now(), F = (u, d) => ({ url: u, kdy: ted - d * DEN });
  const now = { id: 'n', now: { skupiny: ['Reading'], fotky: [F('a.jpg', 0), F('b.jpg', 5), F('old.jpg', 9)] } };
  const db = { collection: () => ({ get: () => Promise.resolve({ docs: [{ data: () => ({ text: 'Stoner.', od: '2026-12-01' }) }] }) }) };
  const zaklad = { posts: [], db, photo: u => 'big:' + u, paths: { now: i => i, log: i => i, links: i => i } };
  const nowPhotos = st => (((st && st.now) || {}).fotky || []).filter(zive);
  let L = await gather(Object.assign({ pages: [now], nowPhotos }, zaklad));
  ok('two living photos and the line come, the one past its week does not', L.filter(e => e.f).map(e => e.f).sort().join() === 'big:a.jpg,big:b.jpg' && L.some(e => e.t === 'Stoner.'));
  ok('each has a day, so it sorts among the rest', L.every(e => /^\d{4}-\d\d-\d\d$/.test(e.day)));
  L = await gather(Object.assign({ pages: [], nowPhotos }, zaklad)); ok('no published Now, nothing from it', L.length === 0);
  L = await gather(Object.assign({ pages: [now] }, zaklad)); ok('a page that does not hand them over works as before', L.length === 1 && !L[0].f);
  L = await gather(Object.assign({ pages: [now, { id: 'x', now: null }], nowPhotos: () => { throw new Error('x'); } }, zaklad)); ok('a mistake in them never stops the picture', L.length === 1);
  L = await gather(Object.assign({ pages: [{ id: 'n', now: { skupiny: [] } }], nowPhotos }, zaklad)); ok('Now without photos is fine', L.filter(e => e.f).length === 0);
  ok('the journal hands over only living photos of published pages', app.includes('.filter(jeZivaFotkaNow), // me758') && app.includes('stranky: verejne,\n    onDomu: goHome'));
  ok('the shared Everything does not know them', !/nowPhotos|jeZivaFotkaNow/.test(vs));
  ok('they do not count towards turning it on', /const dostNaEverything = zaznamy => \(zaznamy \|\| \[\]\)\.filter\(maFotkuProEverything\)/.test(core));
  console.log('t-everything758: ' + (pocet - zle) + '/' + pocet); process.exit(zle ? 1 : 0);
})().catch(e => { console.log('ROZBITO | ' + e.stack); process.exit(1); });
