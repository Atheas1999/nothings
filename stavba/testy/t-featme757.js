// me757: Features, the Guide and the front page have an eighth topic, Me.
const fs = require('fs');
const ME = (process.env.ME_DIR || '/home/claude/me') + '/';
const cti = f => fs.readFileSync(ME + f, 'utf8');
let zle = 0, pocet = 0; const ok = (p, c) => { pocet++; if (!c) zle++; console.log((c ? 'ok    | ' : 'ROZBITO | ') + p); };
const c = cti('js/core.js'), f = cti('features.html'), s = cti('features-me.html'), i = cti('index.html'), n = cti('netlify.toml'), j = cti('js/jazyk.js');
const main = s.slice(s.indexOf('<main'), s.indexOf('</main>')), text = main.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
ok('the Guide has Me as its last topic', /\{ k: 'me', nazev: 'Me', soubor: '\/features-me\.html', zmena: '[0-9a-z-]+', snimky: '[0-9]+' \}[^\n]*\n\];/.test(c));
ok('the address is served and never kept stale', n.includes('from = "/features/me"\n  to = "/features-me.html"\n  status = 200') && n.includes('for = "/features-me.html"\n  [headers.values]\n    Cache-Control = "public, max-age=0, must-revalidate"'));
ok('the hub shows Me between Links and Pages', f.indexOf('href="/features/links"') < f.indexOf('href="/features/me"') && f.indexOf('href="/features/me"') < f.indexOf('href="/features/pages"'));
ok('the front page says eight and has Me', i.includes('Eight things. Use what you like, leave the rest.') && i.includes('<h3>Me</h3><p>Who is behind the journal. A photo, a few words, and what you are up to.</p>'));
ok('Pages leaves About you to Me', !/About you/.test(i) && !/About you/.test(f) && !/About you, /.test(cti('features-pages.html')));
ok('Me leads on to Pages', main.includes('href="/features/pages">next: pages'));
ok('the limit is the limit of the app', /const ME_TEXT_MAX = 600;/.test(c) && /up to 600 characters/.test(text));
ok('the buttons are called as in the app', main.includes('<b>+&nbsp;Me</b>') && j.includes("'Schovat': 'Hide'") && main.includes('<b>Hide</b>') && main.includes('<b>Show</b>'));
ok('the picture is there and described', fs.existsSync(ME + 'img/f-me-791.webp') && /f-me-791\.webp" width="1600" height="1000"[^>]* alt="[^"]{40,}"/.test(main));
ok('no long dashes, no arrows after links in the text', !/—/.test(main) && !/→/.test(main));
ok('sitemap, llms and /changes know the page', cti('sitemap.xml').includes('/features/me</loc>') && cti('llms-nothings.txt').includes('[Me](https://nothings.me/features/me)') && cti('changes.html').includes('href="/features/me"'));
console.log('t-featme757: ' + (pocet - zle) + '/' + pocet); process.exit(zle ? 1 : 0);
