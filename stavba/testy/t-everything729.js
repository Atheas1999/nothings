// me729: no warning in front of Everything. The page opens straight into the picture; a few quiet words under it say what it is.
const fs = require('fs');
const ME = (process.env.ME_DIR || '/home/claude/me') + '/';
const r = f => fs.readFileSync(ME + f, 'utf8');
const ev = r('js/everything.js'), core = r('js/core.js'), h = r('app.html'), texty = r('js/texty.js'), comp = r('js/components.js');
let zle = 0, pocet = 0; const ok = (x, v) => { pocet++; if (!v) zle++; console.log((v ? 'ok    | ' : 'ROZBITO | ') + x); };
ok('there is no warning screen, no Let me in and no Back to nothings', !ev.includes("'ev-warn'") && !ev.includes("'Let me in'") && !ev.includes("'Back to nothings'") && !ev.includes('.ev-warn{'));
ok('the storm is shown from the start and starts by itself', !ev.includes('storm.hidden = true; storm.setAttribute') && /\(async \(\) => \{\n\s*fit\(\);[\s\S]*?pick\(0\);\n\s*\}\)\(\);/.test(ev));
ok('the page holds only the storm and the quiet end', ev.includes('root.append(storm, quiet);'));
// me741: the words under the picture are gone again (the owner's decision)
ok('nothing is written under the picture in a journal', !ev.includes('ev-about') && !ev.includes('The other side of this journal.') && !ev.includes('o.about'));
ok('the words under the picture are not the ones on nothings.me', !texty.includes('The other side of this journal.'));
ok('people who asked for less motion still get a picture that stands', ev.includes("still = matchMedia('(prefers-reduced-motion:reduce)').matches") && ev.includes('@media (prefers-reduced-motion:reduce){.ev *'));
ok('nothings and Stop are still the way out', ev.includes("out = h('button', 'ev-out', 'nothings')") && ev.includes("run = h('button', 'ev-run', 'Stop')") && ev.includes("out.onclick = leave;"));
ok('nothings.me, Settings and What changed no longer promise a warning', !texty.includes('There is a warning in front of it') && texty.includes('It opens straight into the picture, nothing stands in front of it.') && !texty.includes('behind a warning') && texty.includes('Better: Everything opens straight into the picture.') && !comp.includes('with a warning in front of it') && comp.includes('all at once and loud, on a page of its own.'));
ok('everything.js, core.js and components.js carry this version', +core.match(/EVERYTHING_JS = '\/js\/everything\.js\?v=\d{8}me(\d+)'/)[1] >= 729 && (m => !!m && +m[1] >= 729)(h.match(/\/js\/core\.js\?v=\d{8}me(\d+)/)) && (m => !!m && +m[1] >= 729)(h.match(/\/js\/components\.js\?v=\d{8}me(\d+)/)));
console.log('t-everything729: ' + (pocet - zle) + '/' + pocet);
process.exit(zle ? 1 : 0);
