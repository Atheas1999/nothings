// me673: Features and the Guide have a seventh topic, Links. The Guide's topics stay on one line on a phone.
const fs = require('fs');
const ME = (process.env.ME_DIR || '/home/claude/me') + '/';
const cti = f => fs.readFileSync(ME + f, 'utf8');
const c = cti('js/core.js'), z = cti('js/zmeny.js'), h = cti('app.html'), n = cti('netlify.toml'), f = cti('features.html'), l = cti('features-links.html'), x = cti('js/texty.js');
const lg = cti('features-log.html'), nw = cti('features-now.html'), pg = cti('features-pages.html');
let zle = 0, pocet = 0; const ok = (p, c) => { pocet++; if (!c) zle++; console.log((c ? 'ok    | ' : 'ROZBITO | ') + p); };
const main = l.slice(l.indexOf('<main'), l.indexOf('</main>'));
const text = main.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
ok('the Guide has Links as a topic', /\{ k: 'links', nazev: 'Links', soubor: '\/features-links\.html', zmena: '[0-9a-z-]+'(?:, snimky: '[0-9]+')? \}/.test(c));
ok('the file of the topic exists', fs.existsSync(ME + 'features-links.html'));
ok('the address /features/links is served', n.includes('from = "/features/links"\n  to = "/features-links.html"\n  status = 200'));
ok('the page is never kept stale', n.includes('for = "/features-links.html"\n  [headers.values]\n    Cache-Control = "public, max-age=0, must-revalidate"'));
ok('the hub says nine and shows Links between Now and Pages', f.includes('Nine ways to keep a little of your life.') && f.indexOf('href="/features/now"') < f.indexOf('href="/features/links"') && f.indexOf('href="/features/links"') < f.indexOf('href="/features/pages"') && (f.match(/class="r-tema"/g) || []).length === 9);
ok('the page has its sections', ['what-it-is', 'starting-it', 'groups', 'adding-a-link', 'a-note-under-the-link', 'your-order', 'a-link-in-your-log', 'one-per-journal'].every(id => main.includes('id="' + id + '"')));
ok('Now leads on to Links and Links to Me', nw.includes('href="/features/links">next: links') && main.includes('href="/features/me">next: me'));
// the numbers on the page are the numbers of the app
const cislo = (jm) => +(c.match(new RegExp('const ' + jm + ' = (\\d+);')) || [])[1];
ok('the page says the limits the app keeps: 8 groups, 30 in a group, 200 on the page, a note of 200 characters',
  cislo('LINKS_SKUPIN_MAX') === 8 && /up to eight/.test(text) && cislo('LINKS_VE_SKUPINE') === 30 && /up to 30 links/.test(text) && cislo('LINKS_CELKEM') === 200 && /whole page up to 200/.test(text)
  && cislo('LINKS_POZNAMKA_MAX') === 200 && /up to 200 characters/.test(text) && !/30 days|small dot/.test(main));
ok('the page names the buttons as the app does', main.includes('<b>+ Links</b>') && z.includes("'All'") && cti('js/jazyk.js').includes("'+ Links': '+ Links'"));
ok('the tab row needs two groups, as the page says', z.includes('viditelne.length > 1 && h("nav"') && /Once you have two groups/.test(text));
ok('the picture is there and described', fs.existsSync(ME + 'img/f-links-777.webp') && /<img src="\/img\/f-links-777\.webp" width="1600" height="1000"[^>]* alt="[^"]{40,}"/.test(main));
ok('no long dashes, no arrows after links', !/—/.test(main) && !/→<\/a>/.test(main));
ok('Log, Now and Pages name Links in the Edit pages list', lg.includes('your pages, your Log, your Now page, your Links and your Me page.') && nw.includes('your pages, your Log, your Now page, your Links and your Me page.') && pg.includes('href="/features/links">Links</a> with <b>+ Links</b>') && pg.includes('marked <i>log</i>, <i>now</i>, <i>links</i> and <i>me</i>'));
ok('the Guide marks Pages as updated', (m => !!m && m[1] >= '2026-12-16')(c.match(/features-pages\.html', zmena: '([0-9a-z-]+)'/)));
ok('on a phone the topics of the Guide stay on one line that slides', z.includes('className: "z-filtr pv-temata lg-rada" + radaTemat.trida, ref: radaTemat.ref') && h.includes('.pv-stranka .lg-rada { flex-wrap: nowrap !important; overflow-x: auto;'));
ok('hooks of the Guide are called before anything renders', z.indexOf('const radaTemat = usePosuvRady(') < z.indexOf('className: "mym-wrap about-page zm-stranka pv-stranka"'));
ok('the chosen topic of the Guide slides into view', z.includes("const on = el && el.querySelector('button.on');") && z.includes('el.scrollLeft = Math.max(0, el.scrollLeft + (r.left - o.left) - (o.width - r.width) / 2);'));
ok('sitemap and llms list the page', cti('sitemap.xml').includes('https://nothings.me/features/links') && cti('llms-nothings.txt').includes('[Links](https://nothings.me/features/links)'));
ok('the line on /changes links the page', x.includes('New: [Links](/features/links), a third fixed page beside Log and Now.') && cti('changes.html').includes('href="/features/links"'));
['core', 'zmeny'].forEach(s => ok(s + '.js has the new version number in app.html', (m => !!m && +m[1] >= 673)(h.match(new RegExp('/js/' + s + '\\.js\\?v=\\d{8}me(\\d+)')))));
console.log('t-featlinks673: ' + (pocet - zle) + '/' + pocet);
process.exit(zle ? 1 : 0);
