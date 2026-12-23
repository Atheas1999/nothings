// me707: a link to another site beside the pages (+ Website). Stored as a page with `odkaz`, without text.
const fs = require('fs');
const ME = (process.env.ME_DIR || '/home/claude/me') + '/';
const r = f => fs.readFileSync(ME + f, 'utf8');
const c = r('js/components.js'), core = r('js/core.js'), a = r('js/app.js'), z = r('js/zmeny.js'), ru = r('firestore.rules'), h = r('app.html');
let zle = 0, pocet = 0; const ok = (p, v) => { pocet++; if (!v) zle++; console.log((v ? 'ok    | ' : 'ROZBITO | ') + p); };
// the address check itself, taken from core.js
const kus = core.match(/const cistaAdresaLinks = v => \{[^]*?\n\};/)[0];
const cista = new Function('LINKS_ADRESA_MAX', kus + '; return cistaAdresaLinks;')(500);
ok('https:// is added', cista('example.com') === 'https://example.com');
ok('javascript:, data: and mailto: are refused', ['javascript:alert(1)', 'data:text/html,x', 'mailto:a@b.cz', 'JAVASCRIPT:x'].every(x => cista(x) === ''));
ok('quotes, brackets, spaces and a missing domain are refused', ['https://a.cz/"x', 'https://a.cz/<b>', 'https://a.cz/a b', 'https://local', ''].every(x => cista(x) === ''));
ok('what comes from the database goes through the same check', core.includes('odkaz: cistaAdresaLinks(d.odkaz),'));
ok('a link is saved without text', core.includes("{ odkaz: cistaAdresaLinks(s.odkaz), html: '' }"));
ok('the rules know the field, its shape and keep it', ru.includes("'links', 'odkaz', 'me', 'domov'])") && ru.includes("d.odkaz.matches('^https?://") && ru.includes("stary.get('odkaz', null) == null"));
ok('not on the list of pages, not among link targets of the Log', z.includes('filter(s => !s.odkaz && s.slug !== SEZNAM_SLUG') && a.includes('st.slug && !st.odkaz && st.slug !== ZMENY_SLUG'));
ok('restoring from the trash does not make a draft', /const obnovStranku = stranka => !stranka\.odkaz \? ulozStranku\(stranka, 'koncept'\)/.test(a));
ok('the backup carries the address', a.includes("if (s.odkaz) telo += "));
ok('+ Website in Edit pages', c.includes('T("+ Web"))') && r('js/jazyk.js').includes("'+ Web': '+ Website'"));
ok('Features speak about it, the picture is new', r('features-pages.html').includes('<b>+ Website</b>') && r('features-pages.html').includes('f-prehled-740.webp') && fs.existsSync(ME + 'img/f-prehled-740.webp'));
ok('the guide marks Pages as updated', (m => !!m && m[1] >= '2026-12-17')(core.match(/features-pages\.html', zmena: '([0-9a-z-]+)'/)));
['jazyk', 'core', 'components', 'gallery', 'zmeny', 'app'].forEach(n => ok(n + '.js has me707 or newer in app.html', (m => !!m && +m[1] >= 707)(h.match(new RegExp('/js/' + n + '\\.js\\?v=\\d{8}me(\\d+)')))));
console.log('t-web707: ' + (pocet - zle) + '/' + pocet);
process.exit(zle ? 1 : 0);
