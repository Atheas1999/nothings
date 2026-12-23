// me779: two fonts of a journal, Headings and Text. The head script of app.html, the rules, Settings and the font files.
const fs = require('fs'), vm = require('vm');
const ME = (process.env.ME_DIR || '/home/claude/me') + '/';
const r = f => fs.readFileSync(ME + f, 'utf8');
const a = r('app.html'), app = r('js/app.js'), k = r('js/components.js'), ru = r('firestore.rules'), j = r('js/jazyk.js');
let zle = 0, pocet = 0; const ok = (x, v) => { pocet++; if (!v) zle++; console.log((v ? 'ok    | ' : 'ROZBITO | ') + x); };
const skript = a.match(/<script>\s*\/\* me779:[\s\S]*?<\/script>/)[0].replace(/^<script>|<\/script>$/g, '');
const pust = pamet => { const at = {}; const w = { NOTHINGS_DENIK: 'anna' };
  const c = { window: w, setTimeout, Promise, localStorage: { getItem: x => x in pamet ? pamet[x] : null, setItem: (x, v) => { pamet[x] = v; } },
    document: { documentElement: { setAttribute: (n, v) => { at[n] = v; }, removeAttribute: n => { delete at[n]; }, getAttribute: n => n in at ? at[n] : null }, fonts: { load: () => Promise.resolve([1]) } } };
  vm.runInNewContext(skript, c); return { at, w, pamet }; };
let x = pust({}); ok('a first visit starts with the default', !x.at['data-nadpisy'] && !x.at['data-text'] && x.w.ntPisma.minule === false);
x.w.ntPisma.nastav({ pismoNadpisu: 'mono', pismoTextu: 'spectral' }); ok('the choice goes on <html>', x.at['data-nadpisy'] === 'mono' && x.at['data-text'] === 'spectral');
let y = pust(x.pamet); ok('the next visit has it before anything is drawn', y.at['data-nadpisy'] === 'mono' && y.at['data-text'] === 'spectral' && y.w.ntPisma.minule === true);
y.w.ntPisma.nastav({}); ok('no choice in the journal takes the old one away', !y.at['data-nadpisy'] && !y.at['data-text']);
y.w.ntPisma.nastav({ pismoNadpisu: 'x" onload="', pismoTextu: 'satoshi' }); ok('an unknown font means the default', !y.at['data-nadpisy'] && !y.at['data-text']);
const soubory = [...a.slice(a.indexOf('/* ===== me779')).matchAll(/url\(\/fonts\/([^)?]+)/g)].map(m => m[1]);
ok('every font file exists', soubory.length > 15 && soubory.every(f => fs.existsSync(ME + 'fonts/' + f)));
const vlozene = (a.match(/@font-face \{ font-family: '(Nt [^']+)'/g) || []).map(m => m.split("'")[1]);
ok('every font named in the choices is defined', [...a.matchAll(/--pismo-[a-z-]+: '(Nt [^']+)'/g)].every(m => vlozene.includes(m[1])));
ok('the rules know three fonts and nothing else', ["pismoNadpisu", "pismoTextu"].every(p => ru.includes("nove." + p + " in ['spectral', 'satoshi', 'mono']")));
ok('Settings has both rows, only for the owner', k.includes('React.createElement(PismaDeniku, pisma)') && app.includes('pisma: canEdit ? { hodnota: pisma, zmen: savePisma } : null'));
ok('a page waits for the fonts, never longer than 2.5 s', app.includes('(!pismaZnama || cekamNaSeznam') && app.includes('setTimeout(ano, 2500)'));
ok('English words', j.includes("'Nadpisy': 'Headings'"));
console.log('Pisma me779: kontrol ' + pocet + ', nesedí ' + zle); process.exit(zle ? 1 : 0);
