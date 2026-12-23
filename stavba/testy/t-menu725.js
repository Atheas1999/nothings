// me725: Everything is in the main menu of the service, on every page, as the last link.
const fs = require('fs');
const ME = (process.env.ME_DIR || '/home/claude/me') + '/';
let zle = 0, pocet = 0; const ok = (x, v) => { pocet++; if (!v) zle++; console.log((v ? 'ok    | ' : 'ROZBITO | ') + x); };
const stranky = fs.readdirSync(ME).filter(f => /\.html$/.test(f) && /<nav class="menu" id="menu"/.test(fs.readFileSync(ME + f, 'utf8')));
ok('there are pages with the main menu', stranky.length >= 19);
const bez = stranky.filter(f => { const s = fs.readFileSync(ME + f, 'utf8'), i = s.indexOf('<nav class="menu" id="menu"'), n = s.slice(i, s.indexOf('</nav>', i)); return !/<a href="\/everything"( class="je-tu" aria-current="page")?>Everything<\/a>\n$/.test(n) || (n.match(/\/everything/g) || []).length !== 1; });
ok('every one of them has Everything once, as the last link of the menu', bez.length === 0); if (bez.length) console.log(bez.join(', '));
ok('on its own page the link is marked as the current one', fs.readFileSync(ME + 'everything.html', 'utf8').includes('<a href="/everything" class="je-tu" aria-current="page">Everything</a>'));
ok('seven links stay on one line on a narrow tablet', stranky.every(f => fs.readFileSync(ME + f, 'utf8').includes('@media (min-width:640px) and (max-width:819px){.lista .menu{gap:4px 13px}.lista .menu a{white-space:nowrap}')));
ok('the bar above the blog has it too', fs.readFileSync(ME + 'js/gallery.js', 'utf8').includes('h("a", { href: U + "everything" }, "Everything")))); // me725'));
console.log('t-menu725: ' + (pocet - zle) + '/' + pocet);
process.exit(zle ? 1 : 0);
