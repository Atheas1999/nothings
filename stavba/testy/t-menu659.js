// me659: the owner's menu says what Edit pages holds; the first Log or Now is made only once and shown right away.
const fs = require('fs');
const ME = (process.env.ME_DIR || '/home/claude/me') + '/';
const g = fs.readFileSync(ME + 'js/gallery.js', 'utf8'), a = fs.readFileSync(ME + 'js/app.js', 'utf8'), j = fs.readFileSync(ME + 'js/jazyk.js', 'utf8'), h = fs.readFileSync(ME + 'app.html', 'utf8');
let zle = 0, pocet = 0; const ok = (p, c) => { pocet++; if (!c) zle++; console.log((c ? 'ok    | ' : 'ROZBITO | ') + p); };
const kolik = (s, co) => s.split(co).length - 1;
ok('both menus put the hint on Edit pages (three places: wall menu, page menu active and not)', kolik(g, '"data-dovetek": dovetekStranek()') === 3);
ok('the hint is not part of the text of the button', g.includes('function dovetekStranek() {') && g.includes('return T("stránky, log, Now, Links, Me");') && kolik(g, 'T("Upravit stránky")),') >= 2);
ok('English text of the hint', j.includes("'stránky, log, Now, Links': 'pages, Log, Now, Links'"));
ok('the hint has its style', h.includes('.mym-mobile-menu-pop button[data-dovetek]::after { content: attr(data-dovetek);'));
ok('the start of a journal and Open share one creation', a.includes("await zalozJednou('log');") && a.includes('const nova = await zalozJednou(druh);'));
ok('no other direct creation of the first Log or Now', kolik(a, 'novaStranka({ [druh]: true })') === 1 && kolik(a, 'await novaStranka({ log: true })') === 0);
ok('the new page goes among drafts at once', a.includes('setKoncepty(k => k.some(x => x.id === nova.id) ? k : k.concat([nova]))'));
['jazyk', 'core', 'gallery', 'app'].forEach(f => ok(f + '.js has a version number of me659 or newer in app.html', (m => !!m && +m[1] >= 659)(h.match(new RegExp('/js/' + f + '\\.js\\?v=\\d{8}me(\\d+)')))));
console.log('t-menu659: ' + (pocet - zle) + '/' + pocet);
process.exit(zle ? 1 : 0);
