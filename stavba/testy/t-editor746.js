// me746: a calmer editor: 6 px corners, no rules above tags and colour, lighter tag, quiet Cover image,
// square swatches, tags and colour in one row on a computer, the state in words, Unpublish between the trash and Save.
const fs = require('fs');
const ME = (process.env.ME_DIR || '/home/claude/me') + '/';
const r = f => fs.readFileSync(ME + f, 'utf8');
const a = r('app.html'), g = r('js/gallery.js'), j = r('js/jazyk.js');
let zle = 0, pocet = 0; const ok = (x, v) => { pocet++; if (!v) zle++; console.log((v ? 'ok    | ' : 'ROZBITO | ') + x); };
const b = a.slice(a.indexOf('/* me746: a calmer editor'), a.indexOf('/* ===== me779', a.indexOf('/* me746: a calmer editor')));
ok('the me746 block ends the style sheet, only the fonts of me779 come after it', b.length > 500 && b.length < 6000);
ok('sheet of the post and of the page: 6 px corners, on a phone too', b.includes('.jrn-body, .se-papir { border-radius: 6px; }') && b.includes('@media (max-width: 639px) { .jrn-body, .se-papir { border-radius: 6px; } }'));
ok('toolbar: 6 px corners, buttons inside 4 px', b.includes('.pz-nastroje:not(.je-volna) { border-radius: 6px; }') && /\.pz-nastroje:not\(\.je-volna\) button[^{]*\{ border-radius: 4px !important; \}/.test(b));
ok('no rule above the tags and above the colour', b.includes('.jrn-editor > .jrn-foot.jrn-foot2 { border-top: 0;') && b.includes('.jrn-foot2 .jrn-vzhled { border-top: 0;'));
ok('the rule under the date and the one above Address stay', /\.jrn-datum-obal \{[^}]*border-bottom: 1px solid/.test(a) && /\.jrn-seo \{[^}]*border-top: 1px solid/.test(a) && !/jrn-datum-obal|jrn-seo/.test(b));
ok('tag under the text in weight 500', b.includes('.jrn-zarazeni .jrn-tagchip { font-weight: 500; }'));
ok('Cover image: underlined text, no box, no icon', /\.jrn-nahled-pridat \{[^}]*border: 0;[^}]*text-decoration: underline/.test(b) && b.includes('.jrn-nahled-pridat svg { display: none; }'));
ok('colour swatches are squares', b.includes('.jrn-barva { border-radius: 4px; }'));
ok('one row only on a computer and only without the two small cards', b.includes('@media (min-width: 860px)') && b.includes('.jrn-editor > .jrn-foot.jrn-foot2:not(:has(.jrn-volba)) { display: flex;'));
ok('state word: quiet mono, hidden on a phone', /\.jrn-stav \{[^}]*Courier Prime/.test(b) && b.includes('@media (max-width: 639px) { .jrn-stav { display: none; } }'));
ok('both editors say the state', (g.match(/className: "jrn-stav"/g) || []).length === 2 && g.includes('entry.koncept ? T("koncept") : T("zveřejněno")') && g.includes("s.stav === 'koncept' ? T(\"koncept\") : T(\"zveřejněno\")"));
ok('no crossed eye in the top bars', !g.includes('"aria-label": T("Vrátit do konceptů")'));
const kos = g.indexOf('className: "jrn-ikona jrn-smazat"'), un = g.indexOf('T("Zrušit zveřejnění")'), ul = g.indexOf('onClick: ulozAZavri');
ok('post editor: trash, then Unpublish, then Save', kos > 0 && kos < un && un < ul);
const s2 = g.indexOf('className: "se-lista jrn-lista"'), kos2 = g.indexOf('T("Smazat stránku")', s2), un2 = g.indexOf('T("Zrušit zveřejnění")', s2), ul2 = g.indexOf('className: "jrn-ulozit"', s2);
ok('page editor: trash, then Unpublish, then Save', s2 > 0 && kos2 > s2 && kos2 < un2 && un2 < ul2);
ok('English words', j.includes("'zveřejněno': 'published'") && j.includes("'Zrušit zveřejnění': 'Unpublish'") && j.includes("'koncept': 'draft'"));
ok('no long dashes', !/\u2014/.test(b));
console.log('t-editor746: ' + (pocet - zle) + '/' + pocet);
process.exit(zle ? 1 : 0);
