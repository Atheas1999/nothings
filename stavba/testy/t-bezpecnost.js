/* nothings.me – testy bezpečnostních oprav z me31.
   node t-bezpecnost.js <složka balíku> [cesta k worker.js]
   1) čištění HTML: obrázek vložený přímo do textu (data:) se zahodí,
   2) převzetí přihlášení (#nt=): jen když návštěvník přišel z nothings.me,
   3) Worker: soubory služby na adrese deníku a pravidla databáze. */
const fs = require('fs'), path = require('path'), { JSDOM } = require('jsdom');
const ME = path.resolve(process.argv[2] || process.env.ME_DIR || '.');
const WORKER = path.resolve(process.argv[3] || path.join(__dirname, '..', 'cloudflare', 'worker.js'));
let zle = 0;
const ok = (jmeno, plati, navic) => { if (!plati) zle++; console.log((plati ? 'OK   ' : 'CHYBA ') + jmeno + (navic ? ' | ' + navic : '')); };

// 1) čištění HTML
{
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://test.nothings.me/', runScripts: 'outside-only' });
  dom.window.DOMPurify = require('dompurify')(dom.window);
  dom.window.eval(fs.readFileSync(path.join(ME, 'js/security.js'), 'utf8') + '\nwindow.__s = sanitizeRichHtml;');
  const s = dom.window.__s;
  const png = 'data:image/png;base64,iVBORw0KGgo=';
  ok('data: obrázek se zahodí', s('<p>a<img src="' + png + '"></p>').indexOf('data:') === -1);
  ok('DATA: velkými písmeny se zahodí', s('<img src="DATA:image/png;base64,iVBORw0KGgo=">').toLowerCase().indexOf('data:') === -1);
  ok('data: v záložním náhledu se zahodí', s('<img src="https://a.example/x.png" data-fallback-src="' + png + '">').indexOf('data:') === -1);
  ok('běžná fotka zůstává', s('<img src="https://a.example/x.png">').indexOf('https://a.example/x.png') !== -1);
  ok('javascript: v odkazu se zahodí', s('<a href="javascript:alert(1)">x</a>').indexOf('javascript') === -1);
  ok('onerror se zahodí', s('<img src="https://a.example/x.png" onerror="alert(1)">').indexOf('onerror') === -1);
}

// 2) převzetí přihlášení: vyřízneme blok z core.js a pustíme ho s různým původem návštěvy
{
  const core = fs.readFileSync(path.join(ME, 'js/core.js'), 'utf8');
  const a = core.indexOf("let _prevzatyDoklad = '';"), b = core.indexOf('const prevezmiPrihlaseni');
  const blok = core.slice(a, b);
  const zkus = (referrer, hash) => {
    const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://test.nothings.me/' + hash, referrer: referrer || undefined, runScripts: 'outside-only' });
    dom.window.eval("const AUTH_ZNACKA = 'nothings-byl-prihlasen';\n" + blok + '\nwindow.__d = _prevzatyDoklad;');
    return { doklad: dom.window.__d, hash: dom.window.location.hash, znacka: dom.window.localStorage.getItem('nothings-byl-prihlasen') };
  };
  let r = zkus('https://nothings.me/', '#nt=I.TOKEN');
  ok('z nothings.me se doklad převezme', r.doklad === 'I.TOKEN' && r.hash === '' && r.znacka === '1');
  r = zkus('https://www.nothings.me/', '#nt=I.TOKEN');
  ok('z www.nothings.me se doklad převezme', r.doklad === 'I.TOKEN');
  r = zkus('https://evil.example/', '#nt=I.CIZI');
  ok('z cizího webu se doklad nepřevezme, ale z adresy zmizí', r.doklad === '' && r.hash === '' && r.znacka === null);
  r = zkus('', '#nt=I.CIZI');
  ok('bez původu (odkaz z e-mailu) se doklad nepřevezme', r.doklad === '' && r.hash === '');
  r = zkus('https://utocnik.nothings.me/', '#nt=I.CIZI');
  ok('z cizího deníku se doklad nepřevezme', r.doklad === '');
  r = zkus('https://nothings.me.evil.example/', '#nt=I.CIZI');
  ok('z podvržené domény se doklad nepřevezme', r.doklad === '');
  // me547: majitel deníku, nebo u blogu jeho správce (smiUpravovat)
  ok('po převzetí se ověřuje majitel deníku', /vlastnikDeniku\(\)\.then\(v => smiUpravovat\(u, v\)\)\.then\(smi => \{\s*if \(!smi\) return auth\.signOut\(\);/.test(core)
    && /if \(v\.uid === u\.uid\) return Promise\.resolve\(true\);\s*if \(DENIK !== 'blog'\) return Promise\.resolve\(false\);/.test(core));
}

// 3) Worker
(async () => {
  const src = fs.readFileSync(WORKER, 'utf8').replace('export default', 'globalThis.__w =');
  const volani = [];
  globalThis.fetch = async (req) => { const u = typeof req === 'string' ? req : req.url; volani.push(u); return new Response('obsah', { status: 200 }); };
  (0, eval)(src);
  const jdi = async u => { volani.length = 0; const r = await globalThis.__w.fetch(new Request(u)); return { stav: r.status, kam: r.headers.get('Location') || '', puvod: volani[0] || '' }; };
  let r = await jdi('https://test.nothings.me/');
  ok('deník: / jde na Netlify /test', r.stav === 200 && /netlify\.app\/test$/.test(r.puvod), r.puvod);
  r = await jdi('https://test.nothings.me/js/app.js');
  ok('deník: soubor aplikace z kořene', r.stav === 200 && /netlify\.app\/js\/app\.js$/.test(r.puvod));
  r = await jdi('https://test.nothings.me/app.html');
  ok('deník: app.html se vydá', r.stav === 200);
  for (const [co, kam] of [['/admin.html', '/admin'], ['/start.html', '/start'], ['/ADMIN.HTML', '/admin'], ['/index.html', '/'], ['/signin', '/signin'], ['/features', '/features'], ['/journals', '/journals'], ['/admin', '/admin']]) {
    r = await jdi('https://test.nothings.me' + co);
    ok('deník: ' + co + ' přesměruje na nothings.me' + kam, r.stav === 302 && r.kam === 'https://nothings.me' + kam && !r.puvod, r.kam);
  }
  for (const co of ['/firestore.rules', '/storage.rules', '/netlify.toml', '/netlify/functions/article.js']) {
    r = await jdi('https://test.nothings.me' + co);
    ok('deník: ' + co + ' se nevydá (404)', r.stav === 404 && !r.puvod);
  }
  r = await jdi('https://test.nothings.me/.netlify/functions/manifest?d=test&s=1');
  ok('deník: funkce manifest projde', r.stav === 200 && /\/\.netlify\/functions\/manifest\?d=test&s=1$/.test(r.puvod));
  r = await jdi('https://a_b.nothings.me/');
  ok('neplatné jméno jde na úvod', r.stav === 302 && r.kam === 'https://nothings.me/');
  r = await jdi('https://mail.nothings.me/x');
  ok('služební subdoména se nechává být', r.stav === 200 && r.puvod === 'https://mail.nothings.me/x');
  r = await jdi('https://test.nothings.me//evil.example/x.js');
  ok('cesta s dvojitým lomítkem neopustí Netlify', /^https:\/\/amazing-halva-e761bf\.netlify\.app\//.test(r.puvod), r.puvod);
  console.log(zle ? '\nNĚCO NEPROŠLO: ' + zle : '\nvše prošlo');
  process.exit(zle ? 1 : 0);
})();
