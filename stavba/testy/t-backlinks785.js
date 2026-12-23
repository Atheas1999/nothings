// me785: Backlinks, the ninth topic of Features and the Guide; the front page keeps its eight.
const fs = require('fs');
const ME = (process.env.ME_DIR || '/home/claude/me') + '/';
const cti = f => fs.readFileSync(ME + f, 'utf8');
let zle = 0, pocet = 0; const ok = (p, c) => { pocet++; if (!c) zle++; console.log((c ? 'ok    | ' : 'ROZBITO | ') + p); };
const c = cti('js/core.js'), s = cti('features-backlinks.html'), po = cti('features-posts.html'), i = cti('index.html'), n = cti('netlify.toml'), j = cti('js/jazyk.js'), o = cti('js/odkazy.js'), f = cti('features.html');
const main = s.slice(s.indexOf('<main'), s.indexOf('</main>')), text = main.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
ok('the Guide has Backlinks right after Collections', /k: 'collections'[^\n]*\n\s*\{ k: 'backlinks', nazev: 'Backlinks', soubor: '\/features-backlinks\.html', zmena: '[0-9a-z-]+', snimky: '[0-9]+' \}/.test(c));
ok('the address is served and never kept stale', n.includes('from = "/features/backlinks"\n  to = "/features-backlinks.html"\n  status = 200') && n.includes('for = "/features-backlinks.html"\n  [headers.values]\n    Cache-Control = "public, max-age=0, must-revalidate"'));
ok('the hub has it, the front page does not', f.includes('href="/features/backlinks"') && !i.includes('/features/backlinks') && i.includes('Eight things.'));
ok('Posts, Log and /changes lead there', po.includes('href="/features/backlinks">More about backlinks</a>') && cti('features-log.html').includes('href="/features/backlinks"') && cti('changes.html').includes('href="/features/backlinks"'));
ok('Posts keep their anchor and do not repeat the page', po.includes('id="links-between-posts"') && !po.includes('Older links between your posts'));
ok('it leads on to Log', main.includes('href="/features/log">next: log'));
ok('the words are those of the app', j.includes("'Zmíněno v': 'Mentioned in'") && main.includes('<i>Mentioned in</i>') && /T\("koncept"\)/.test(o) && main.includes('<i>draft</i>'));
ok('a note cannot link to a note, as the page says', /a note cannot link to a note/.test(o) && /cannot do is link to another note/.test(text));
ok('both pictures are there and described', ['backlinks', 'mentioned'].every(k => fs.existsSync(ME + 'img/f-' + k + '-785.webp') && new RegExp('f-' + k + '-785\\.webp"[^>]* alt="[^"]{40,}"').test(main)));
ok('no long dashes, no arrows after links in the text', !/—/.test(main) && !/→/.test(main));
ok('sitemap and llms know the page', cti('sitemap.xml').includes('/features/backlinks</loc>') && cti('llms-nothings.txt').includes('[Backlinks](https://nothings.me/features/backlinks)'));
console.log('t-backlinks785: ' + (pocet - zle) + '/' + pocet); process.exit(zle ? 1 : 0);
