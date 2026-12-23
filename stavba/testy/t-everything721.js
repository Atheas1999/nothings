// me721: everything, the opposite of nothings. Its own page at /everything, a warning in front of it,
// off until the owner turns it on, and offered only to a journal with enough in it.
const fs = require('fs');
const ME = (process.env.ME_DIR || '/home/claude/me') + '/';
const r = f => fs.readFileSync(ME + f, 'utf8');
const core = r('js/core.js'), a = r('js/app.js'), c = r('js/components.js'), ev = r('js/everything.js'), ru = r('firestore.rules'), h = r('app.html');
let zle = 0, pocet = 0; const ok = (p, v) => { pocet++; if (!v) zle++; console.log((v ? 'ok    | ' : 'ROZBITO | ') + p); };
// the quantity condition itself, taken from core.js
const kus = core.match(/const EVERYTHING_MIN_FOTEK = \d+;/)[0] + core.match(/const maFotkuProEverything = [^]*?;\nconst dostNaEverything = [^\n]*\n/)[0];
const dost = new Function(kus + '; return { dost: dostNaEverything, min: EVERYTHING_MIN_FOTEK };')();
const foto = i => ({ id: 'p' + i, notes: '<p><img src="https://x.example/' + i + '.jpg"></p>' });
const rada = (n, f) => Array.from({ length: n }, (_, i) => f(i));
ok('enough photos opens it, one fewer does not', dost.dost(rada(dost.min, foto)) && !dost.dost(rada(dost.min - 1, foto)));
ok('a preview photo counts too', dost.dost(rada(dost.min, i => ({ id: 'c' + i, cover: 'https://x.example/c' + i + '.jpg', notes: '' }))));
ok('drafts, the trash and text-only posts do not count', !dost.dost(rada(40, i => Object.assign(foto(i), i % 2 ? { koncept: true } : { deleted: true })).concat(rada(40, i => ({ id: 't' + i, notes: '<p>words</p>' })))));
ok('a favicon of a link is not a photo', !dost.dost(rada(40, i => ({ id: 'f' + i, notes: '<img class="lc-fav" src="https://www.google.com/s2/favicons?domain=a.cz">' }))));
ok('no post and no page can take the address', /SLUG_VYHRAZENE = \[[^\]]*'everything'\]/.test(core) && /REZERVOVANE_SLUGY = \[[^\]]*'everything'/.test(core));
ok('the switch is saved to meta and read from it', a.includes("everything: v, updatedAt: Date.now()") && a.includes("setEverythingZap(_dd.everything === true)"));
ok('the rules know the field and take only yes or no', ru.includes("'feedVyber', 'pruvodce', 'everything'") && ru.includes("(!('everything' in z) || anoNeNeboNic(nove, 'everything'))"));
ok('the row is offered only with enough content, or when it is already on', a.includes("metaNacteno && (dostObsahu || everythingZap)"));
ok('the page exists only while it is on and there is enough', a.includes("const zobrazEverything = naEverything && !cekamNaEverything && everythingZap && dostObsahu;"));
ok('not on the service blog', /const naEverything = FIREBASE_ON && DENIK !== 'blog'/.test(a));
ok('Settings say it is the opposite and show no number', c.includes('"The opposite of nothings. Your photos and your words, all at once and loud,') && !/EVERYTHING_MIN_FOTEK/.test(c));
ok('the script is fetched only at the page, not with the journal', !/\/js\/everything\.js/.test(h) && a.includes('s.src = EVERYTHING_JS'));
ok('it gets published posts and pages only', a.includes('stranky: verejne,') && ev.includes("if (!e || e.deleted || e.purged || e.koncept || e.meta || e.page || !isDay(e.date)) return;"));
ok('me729: no warning stands in front of it; the picture starts by itself', !ev.includes("'Let me in'") && !ev.includes('If flickering images can harm you') && ev.includes('it starts by itself'));
ok('a spot is left alone for 480 ms before it may change again', ev.includes('t-hot[k]<480'));
ok('it stands still for people who asked for less motion', ev.includes("still = matchMedia('(prefers-reduced-motion:reduce)').matches") && ev.includes('@media (prefers-reduced-motion:reduce){.ev *'));
ok('search engines are told to stay out', ev.includes("robots.content = 'noindex'"));
ok('words go in order, nothing is picked', ev.includes('at++') && !/shuffle|sort\(\(\)=>r\(\)-\.5\)[^;]*words/.test(ev));
ok('nothing is counted or shown as a number', !/\.length\s*\+\s*' (words|photos|posts)/.test(ev));
ok('everything.js carries this version', new RegExp("EVERYTHING_JS = '/js/everything\\.js\\?v=\\d{8}me(\\d+)'").test(core) && +core.match(/EVERYTHING_JS = '\/js\/everything\.js\?v=\d{8}me(\d+)'/)[1] >= 721);
['core', 'components', 'app'].forEach(n => ok(n + '.js has me721 or newer in app.html', (m => !!m && +m[1] >= 721)(h.match(new RegExp('/js/' + n + '\\.js\\?v=\\d{8}me(\\d+)')))));
console.log('t-everything721: ' + (pocet - zle) + '/' + pocet);
process.exit(zle ? 1 : 0);
