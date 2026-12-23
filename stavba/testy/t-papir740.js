// me740: the paper of nothings is pure white, page and sheets alike (me739 had #fffefb for an hour). The old creams must not come back
// (a page regenerated from an old source, a new file copied from an old one).
const fs = require('fs'), path = require('path');
const ME = (process.env.ME_DIR || '/home/claude/me') + '/';
let zle = 0, pocet = 0; const ok = (x, v, n) => { pocet++; if (!v) zle++; console.log((v ? 'ok    | ' : 'ROZBITO | ') + x + (v || !n ? '' : ' | ' + n)); };
const soubory = [];
(function jdi(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) { if (!/vendor|node_modules|img|fonts|ukazka/.test(f.name)) jdi(p); } else if (/\.(html|js|css|json|svg)$/.test(f.name)) soubory.push(p); } })(ME);
const STARE = /#fdfbf6|#fffdf9|#fffefb|#fefbf4|rgba\(253, ?251, ?246|rgba\(255, ?253, ?249|rgba\(255, ?254, ?251/i;
// everything.js keeps its own paper among the inks of the picture (the picture is not the page)
const spatne = soubory.filter(p => !/js\/everything\.js$/.test(p) && STARE.test(fs.readFileSync(p, 'utf8'))).map(p => p.slice(ME.length));
ok('no file of the site holds the old cream or the old sheet colour', !spatne.length, spatne.join(', '));
const zdroj = path.join(ME, '..', 'skripty', 'features-podstranky573.py');
ok('the source of the Features pages does not hold them either', !fs.existsSync(zdroj) || !STARE.test(fs.readFileSync(zdroj, 'utf8')));
const r = f => fs.readFileSync(ME + f, 'utf8');
ok('the app: page and sheet colours', r('app.html').includes('--mym-page: #ffffff; --mym-card: #ffffff; --bg: #ffffff; --paper: #ffffff;'));
ok('the pages of the service stand on the same paper', ['index.html', 'journals.html', 'features.html', 'pricing.html', 'start.html', 'stranka.html', 'terms.html', 'everything.html', 'changes.html', 'report.html'].every(f => /background:\s*#ffffff/.test(r(f))));
ok('the picture of Everything keeps its own paper', r('js/everything.js').includes("PAPER = '#fdfbf6'"));
// me742: the cards on the wall take the white of --mym-card; no later rule may paint them with a fixed colour
ok('the cards on the wall and the search field take the sheet colour', !/\.mym-card \{[^}]*background: #/.test(r('app.html')) && /\.mym-card \{[^}]*background: var\(--mym-card\)/.test(r('app.html')) && r('app.html').includes('.mym-search input { background: var(--mym-card, #ffffff);'));
console.log('t-papir740: ' + (pocet - zle) + '/' + pocet);
process.exit(zle ? 1 : 0);
