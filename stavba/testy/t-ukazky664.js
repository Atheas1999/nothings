// me664: pale samples of Log and Now stay in the owner's menu until the page exists; a new Log or Now goes to the menu.
const fs = require('fs');
const ME = (process.env.ME_DIR || '/home/claude/me') + '/';
const a = fs.readFileSync(ME + 'js/app.js', 'utf8'), t = fs.readFileSync(ME + 'js/texty.js', 'utf8'), h = fs.readFileSync(ME + 'app.html', 'utf8');
const fl = fs.readFileSync(ME + 'features-log.html', 'utf8'), fn = fs.readFileSync(ME + 'features-now.html', 'utf8');
let zle = 0, pocet = 0; const ok = (p, v) => { pocet++; if (!v) zle++; console.log((v ? 'ok    | ' : 'ROZBITO | ') + p); };
ok('samples no longer wait for the first steps', !a.includes("prvniKroky && !menuSeZmenami.some(x => x.log)") && !a.includes("prvniKroky && !menuSeZmenami.some(x => x.now)"));
ok('a sample shows until the page is published or in the trash', a.includes('!stranky.some(x => x[druh]) && !strankyKos.some(x => x[druh])') && a.includes('&& strankyNacteno'));
ok('only the owner, never the blog', a.includes("const ukazkaVMenu = druh => FIREBASE_ON && !!user && canEdit && DENIK !== 'blog'"));
ok('both samples use it', a.includes("ukazkaVMenu('now') ? [{ id: '_uk-now'") && a.includes("ukazkaVMenu('log') ? [{ id: '_uk-log'"));
ok('a new Log or Now goes to the menu while there is room', a.includes('if ((v.log || v.now || v.links || v.me) && strankyVMenu.length < NEJVIC_V_MENU) zaklad.vMenu = true;'));
ok('changes: one Log and the pale samples', t.includes('a journal now has one [Log](/features/log)') && t.includes('a pale Log and Now wait in the menu'));
ok('Features Log and Now mention the pale sample', fl.includes('a pale <i>Log</i> waits in your menu') && fn.includes('a pale <i>Now</i> waits in your menu'));
['core', 'app'].forEach(n => ok(n + '.js has me664 or newer in app.html', (m => !!m && +m[1] >= 664)(h.match(new RegExp('/js/' + n + '\\.js\\?v=\\d{8}me(\\d+)')))));
console.log('t-ukazky664: ' + (pocet - zle) + '/' + pocet);
process.exit(zle ? 1 : 0);
