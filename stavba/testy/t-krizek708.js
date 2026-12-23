// me708: the cross beside the pencil with Undo (Now, Log, Links). The behaviour itself is checked in skripty/pohled708.py.
const fs = require('fs');
const ME = (process.env.ME_DIR || '/home/claude/me') + '/';
const r = f => fs.readFileSync(ME + f, 'utf8');
const z = r('js/zmeny.js'), h = r('app.html'), j = r('js/jazyk.js');
let zle = 0, pocet = 0; const ok = (p, v) => { pocet++; if (!v) zle++; console.log((v ? 'ok    | ' : 'ROZBITO | ') + p); };
const kolik = (s, co) => s.split(co).length - 1;
ok('used by the Log, Now, its photos (me751) and Links', kolik(z, 'const odebrani = useRychleOdebrani();') === 4 && kolik(z, 'canEdit && akceRadku(odebrani,') === 3 && kolik(z, '}, vratkaRadku(odebrani,') === 4);
ok('six seconds for Undo', z.includes('const VRATKA_MS = 6000;'));
ok('leaving the page finishes what waits', /window\.addEventListener\('pagehide', vse\);[^]{0,160}zije\.current = false; vse\(\);/.test(z));
ok('both group crosses have the same look, and still ask', kolik(z, 'zm-tl-tiche zm-krizek-sk') === 2 && kolik(z, 'if (pocet && !window.confirm(') === 2);
ok('no cross without a pointer or on a phone', h.includes('@media (hover: none), (max-width: 639px) { .zm-stranka .zm-krizek { display: none; } }'));
ok('no turning with reduced motion', /prefers-reduced-motion: reduce\) \{ \.zm-stranka \.zm-krizek svg/.test(h));
ok('English words', ["'Odebráno.': 'Removed.'", "'Vrátit zpět': 'Undo'", "'Odebrat se nepodařilo.': 'Not removed. Try again.'"].every(x => j.includes(x)));
ok('Features and the guide say it', ['log', 'now', 'links'].every(t => r('features-' + t + '.html').includes('press the small cross next to the pencil')));
['jazyk', 'core', 'zmeny'].forEach(n => ok(n + '.js has me708 or newer in app.html', (m => !!m && +m[1] >= 708)(h.match(new RegExp('/js/' + n + '\\.js\\?v=\\d{8}me(\\d+)')))));
console.log('t-krizek708: ' + (pocet - zle) + '/' + pocet);
process.exit(zle ? 1 : 0);
