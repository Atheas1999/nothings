// me722: everything is a page of the journal (a picture as wide as the text on Features, the whole screen on a phone),
// a row in Edit pages with a place in the menu or the footer, several things open at once and none of them stays.
const fs = require('fs');
const ME = (process.env.ME_DIR || '/home/claude/me') + '/';
const r = f => fs.readFileSync(ME + f, 'utf8');
const core = r('js/core.js'), a = r('js/app.js'), c = r('js/components.js'), ev = r('js/everything.js'), ru = r('firestore.rules'), h = r('app.html');
let zle = 0, pocet = 0; const ok = (p, v) => { pocet++; if (!v) zle++; console.log((v ? 'ok    | ' : 'ROZBITO | ') + p); };
const kde = new Function(core.match(/const cisteEverythingKde = [^\n]*\n/)[0] + '; return cisteEverythingKde;')();
ok('a missing or broken place means nowhere, last', JSON.stringify(kde(null)) === '{"vMenu":false,"vPaticce":false,"poradi":999}' && JSON.stringify(kde({ vMenu: 'yes', poradi: 'x', jine: 1 })) === '{"vMenu":false,"vPaticce":false,"poradi":999}');
ok('a saved place is kept', JSON.stringify(kde({ vMenu: true, vPaticce: false, poradi: 30 })) === '{"vMenu":true,"vPaticce":false,"poradi":30}');
ok('the place is saved to meta and read from it', a.includes('everythingKde: novy, updatedAt: Date.now()') && a.includes('setEverythingKde(cisteEverythingKde(_dd.everythingKde))'));
ok('it is in the menu and footer only while it is on', a.includes("const everythingVidet = FIREBASE_ON && DENIK !== 'blog' && everythingZap && (dostObsahu || jSync === 'load');") && a.includes('.concat(everythingVidet ? [strankaEverything] : [])'));
ok('it counts toward the five places in the menu', /const menuJePlne = krome => verejne\.concat\([^)]*everythingVidet \? \[strankaEverything\] : \[\]\)/.test(a));
ok('the state is declared before the menu that uses it', a.indexOf('const [everythingZap, setEverythingZap]') < a.indexOf('const verejneSeSeznamem') && a.indexOf('const strankaEverything') < a.indexOf('const verejneSeSeznamem'));
ok('Edit pages gets the row only while it is on', a.includes('everything: everythingVidet ? everythingKde : null,') && a.includes('onEverything: saveEverythingKde'));
ok('the row saves its place, is not on the page list and cannot be thrown away', c.includes('if (st.jeEverything) { await onEverything({ vMenu: !!st.vMenu, vPaticce: !!st.vPaticce, poradi: st.poradi }); return; }') && c.includes('!s.jeSeznam && !s.jeEverything && !s.odkaz') && c.includes('!s.jeSeznam && !s.jeEverything && onDoKose'));
ok('the rules take the place: two yes/no and a number, nothing else', ru.includes("'everything', 'everythingKde', 'pismoNadpisu', 'pismoTextu'])") && ru.includes("(!('everythingKde' in z) || platneEverythingKde(nove.everythingKde))") && ru.includes("k.keys().hasOnly(['vMenu', 'vPaticce', 'poradi'])"));
ok('the page has the bar and menu of the journal', a.includes('className: "mym-wrap about-page ev-stranka"') && a.includes('aktivni: EVERYTHING_SLUG'));
ok('the picture is as wide as the text on Features and no longer over the whole screen on a computer', ev.includes('--bw:min(100vw,952px)') && !/\.ev\{position:fixed/.test(ev));
ok('on a phone it takes the whole screen', ev.includes('@media (max-width:700px){.ev-storm{position:fixed;inset:0;'));
ok('the height follows the screen so the row with Stop stays in view', ev.includes('innerHeight - top - bar.offsetHeight - 12'));
ok('nothing stays open: it is taken or buried', ev.includes("Math.random()<.6?take(el):bury(el)") && !/'stay'/.test(ev.replace(/calm\(\)/g, '')));
ok('several can be open, the noise speeds up and a raid takes them all', ev.includes('let bigs=[]') && ev.includes('/(n>1?n*1.5:1))') && ev.includes('function raid()') && ev.includes("EV.force='hole'"));
ok('people who asked for less motion get no raid and no taking', ev.includes('if(calm())return;') && ev.includes('if(stopped||raiding||calm()||bigs.length<2)return;')); // me728: and nobody while it is stopped
ok('me723: the whole journal at once, no months, the noise never waits for an open item (me728 brought Stop back)', ev.includes("return L.length ? [{ label: '', L: L, ph: [], asked: false }] : [];") && !/ev-tabs'\)/.test(ev) && ev.includes('still||stopped||document.hidden?200:'));
ok('me723: the name is written Everything', a.includes("nazev: 'Everything', aliasy") && c.includes('label: "Everything"') && ev.includes("document.title = 'Everything'"));
ok('Settings point to Edit pages', c.includes('Edit pages puts it in the menu.'));
ok('everything.js carries this version', +core.match(/EVERYTHING_JS = '\/js\/everything\.js\?v=\d{8}me(\d+)'/)[1] >= 722);
['core', 'components', 'app'].forEach(n => ok(n + '.js has me722 or newer in app.html', (m => !!m && +m[1] >= 722)(h.match(new RegExp('/js/' + n + '\\.js\\?v=\\d{8}me(\\d+)')))));
console.log('t-everything722: ' + (pocet - zle) + '/' + pocet);
process.exit(zle ? 1 : 0);
