// me560: přihlášení odkazem z e-mailu na /start a /signin a předání deníku přes funkci predani.
// node t-email560.js <balík>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const ME = process.env.ME_DIR || process.argv[2];
const html = fs.readFileSync(ME + '/start.html', 'utf8').replace(/<script src=[^>]*><\/script>/g, '').replace(/<link[^>]*>/g, '');
let zle = 0; const ok = (p, c, x) => { console.log((c ? 'ok   ' : 'CHYBA') + ' | ' + p + (c ? '' : '   [' + (x || '') + ']')); if (!c) zle++; };
const ODKAZ = '?mode=signIn&oobCode=KOD&apiKey=x&lang=en';
const run = async ({ path = '/signin', maDenik = true, ulozenyEmail = '', predaniOk = true, uzPrihlasen = null, odkazChyba = '', posli = false } = {}) => {
  const dom = new JSDOM(html, { url: 'https://nothings.me' + path, runScripts: 'outside-only' });
  const w = dom.window; let cb; const repl = []; const volani = [];
  if (ulozenyEmail) w.localStorage.setItem('nothings-email-odkaz', ulozenyEmail);
  const mkU = (email, google) => ({ uid: 'U1', email, emailVerified: true, providerData: [{ providerId: google ? 'google.com' : 'password' }], getIdToken: f => { volani.push('getIdToken:' + f); return Promise.resolve('IDT'); } });
  const auth = { currentUser: uzPrihlasen, onAuthStateChanged(f) { cb = f; }, signOut() { return Promise.resolve(); },
    isSignInWithEmailLink: href => /[?&]mode=signIn/.test(href) && /oobCode=/.test(href),
    sendSignInLinkToEmail: (e, nast) => { volani.push(['send', e, nast.url, nast.handleCodeInApp].join('|')); return Promise.resolve(); },
    signInWithEmailLink: (e, href) => {
      volani.push('link:' + e + ':' + (href.indexOf('oobCode=KOD') > 0));
      if (odkazChyba) return Promise.reject({ code: odkazChyba });
      if (e !== 'ja@example.com') return Promise.reject({ code: 'auth/invalid-email' });
      const u = mkU(e, false); auth.currentUser = u; setTimeout(() => cb(u), 0); return Promise.resolve({ user: u });
    },
    signInWithPopup() { return Promise.reject({ code: 'auth/popup-closed-by-user' }); } };
  w.NOTHINGS_CONFIG = { firebase: { apiKey: 'x' } };
  w.fetch = (url, o) => { if (/posli-odkaz/.test(url)) { volani.push('posli:' + o.body); return Promise.resolve({ ok: !!posli, status: posli ? 200 : (posli === 0 ? 429 : 503), json: () => Promise.resolve({}) }); } volani.push('fetch:' + url + ':' + (o.headers.Authorization)); return Promise.resolve(predaniOk ? { ok: true, json: () => Promise.resolve({ token: 'CT' }) } : { ok: false, json: () => Promise.resolve({}) }); };
  w.firebase = { initializeApp() {}, auth: Object.assign(() => auth, { GoogleAuthProvider: function () { this.setCustomParameters = () => {}; } }),
    firestore: Object.assign(() => ({ doc: p => ({ get: () => Promise.resolve(p.startsWith('ucty/') ? { exists: maDenik, data: () => ({ jmeno: 'test' }) } : { exists: false, data: () => ({}) }) }), batch() {} }), { FieldValue: { serverTimestamp() {} } }) };
  const src = [...w.document.querySelectorAll('script')].map(s => s.textContent).join('\n').replace(/location\.replace\(/g, 'window.__r(');
  w.__r = u => repl.push(u);
  w.eval(src);
  const vis = () => [...w.document.querySelectorAll('.krok')].filter(k => !k.hidden).map(k => k.id).join(',');
  const cekej = (ms = 30) => new Promise(r => setTimeout(r, ms));
  const $ = id => w.document.getElementById(id);
  return { w, auth, cb: u => cb(u), repl, volani, vis, cekej, $, mkU };
};
(async () => {
  // 1) poslání odkazu
  let t = await run({ path: '/signin' });
  t.cb(null); await t.cekej();
  ok('/signin: formulář e-mailu je vidět', t.vis() === 'krok-prihlaseni' && !!t.$('form-email'));
  ok('/signin: text zmiňuje Google i e-mail', /Google account or the e-mail/.test(t.$('text-prihlaseni').textContent));
  t.$('email').value = 'neni-email'; t.$('form-email').dispatchEvent(new t.w.Event('submit', { cancelable: true })); await t.cekej();
  ok('špatný e-mail: hláška, nic se neposílá', /does not look like/.test(t.$('hl-email').textContent) && !t.volani.some(v => String(v).startsWith('send')));
  t.$('email').value = ' ja@example.com '; t.$('form-email').dispatchEvent(new t.w.Event('submit', { cancelable: true })); await t.cekej();
  ok('poslání: odkaz zpět na /signin, handleCodeInApp', t.volani.includes('send|ja@example.com|https://nothings.me/signin|true'), t.volani.join(' '));
  ok('poslání: krok „Check your inbox“ s adresou', t.vis() === 'krok-poslano' && t.$('poslano-adresa').textContent === 'ja@example.com');
  ok('poslání: e-mail uložený v prohlížeči', t.w.localStorage.getItem('nothings-email-odkaz') === 'ja@example.com');
  t.$('tl-znovu').click(); await t.cekej();
  ok('znovu hned: počkat, neposílá', t.volani.filter(v => String(v).startsWith('send')).length === 1 && /half a minute/.test(t.$('hl-poslano').textContent));
  t.$('tl-jiny-email').click(); await t.cekej();
  ok('jiný e-mail: zpět na formulář', t.vis() === 'krok-prihlaseni');
  // /start?blog drží ?blog v odkazu
  t = await run({ path: '/start?blog' }); t.cb(null); await t.cekej();
  t.$('email').value = 'ja@example.com'; t.$('form-email').dispatchEvent(new t.w.Event('submit', { cancelable: true })); await t.cekej();
  ok('/start?blog: odkaz zpět na /start?blog', t.volani.includes('send|ja@example.com|https://nothings.me/start?blog|true'), t.volani.join(' '));

  // 2) návrat odkazem, e-mail uložený
  t = await run({ path: '/signin' + ODKAZ, ulozenyEmail: 'ja@example.com' }); t.cb(null); await t.cekej(60);
  ok('návrat: přihlášení odkazem s uloženým e-mailem', t.volani.includes('link:ja@example.com:true'));
  ok('návrat: čerstvý ID token -> funkce predani', t.volani.includes('getIdToken:true') && t.volani.includes('fetch:/.netlify/functions/predani:Bearer IDT'));
  ok('návrat: do deníku s #nt=C.', t.repl[0] === 'https://test.nothings.me/#nt=' + encodeURIComponent('C.CT'), t.repl.join(','));
  ok('návrat: kód smazaný z adresy, e-mail zapomenutý', t.w.location.search === '' && !t.w.localStorage.getItem('nothings-email-odkaz'));
  // 3) jiné zařízení: zeptat se na e-mail
  t = await run({ path: '/signin' + ODKAZ }); t.cb(null); await t.cekej(60);
  ok('jiné zařízení: krok „Confirm your e-mail“', t.vis() === 'krok-overit', t.vis());
  t.$('email-overit').value = 'cizi@example.com'; t.$('form-overit').dispatchEvent(new t.w.Event('submit', { cancelable: true })); await t.cekej(60);
  ok('jiné zařízení: cizí e-mail odmítnut, zůstává na kroku', t.vis() === 'krok-overit' && /not the e-mail/.test(t.$('hl-overit').textContent) && !t.repl.length, t.vis());
  t.$('email-overit').value = 'ja@example.com'; t.$('form-overit').dispatchEvent(new t.w.Event('submit', { cancelable: true })); await t.cekej(60);
  ok('jiné zařízení: správný e-mail -> deník', t.repl[0] === 'https://test.nothings.me/#nt=' + encodeURIComponent('C.CT'), t.repl.join(',') + ' ' + t.vis());
  // přihlášený z dřívějška otevře odkaz bez uloženého e-mailu: krok overit nesmí přebít hlídač
  t = await run({ path: '/signin' + ODKAZ, uzPrihlasen: { uid: 'X' } }); t.cb({ uid: 'X', providerData: [], getIdToken: () => Promise.resolve('I') }); await t.cekej(60);
  ok('jiné zařízení + starší přihlášení: krok overit zůstává', t.vis() === 'krok-overit' && !t.repl.length, t.vis());
  // 4) nový člověk na /start: volba adresy
  t = await run({ path: '/start' + ODKAZ, ulozenyEmail: 'ja@example.com', maDenik: false }); t.cb(null); await t.cekej(60);
  ok('/start odkazem bez deníku: volba adresy', t.vis() === 'krok-jmeno', t.vis());
  // 5) prošlý odkaz
  t = await run({ path: '/signin' + ODKAZ, ulozenyEmail: 'ja@example.com', odkazChyba: 'auth/expired-action-code' }); t.cb(null); await t.cekej(60);
  ok('prošlý odkaz: formulář s hláškou', t.vis() === 'krok-prihlaseni' && /expired or was already used/.test(t.$('hl-email').textContent), t.vis());
  // 6) přihlášený z dřívějška (Google): bez dalšího kliknutí přes funkci
  t = await run({ path: '/signin' }); { const u = t.mkU('g@example.org', true); t.auth.currentUser = u; t.cb(u); } await t.cekej(60);
  ok('z dřívějška (Google): rovnou do deníku přes funkci', t.repl[0] === 'https://test.nothings.me/#nt=' + encodeURIComponent('C.CT'), t.repl.join(','));
  t = await run({ path: '/signin', predaniOk: false }); { const u = t.mkU('g@example.org', true); t.auth.currentUser = u; t.cb(u); } await t.cekej(60);
  ok('z dřívějška (Google), funkce nejde: „One more click“ jako dřív', t.vis() === 'krok-prihlaseni' && /One more click/.test(t.$('text-prihlaseni').textContent) && !t.repl.length);
  t = await run({ path: '/signin', predaniOk: false }); { const u = t.mkU('ja@example.com', false); t.auth.currentUser = u; t.cb(u); } await t.cekej(60);
  ok('z dřívějška (e-mail), funkce nejde: srozumitelná chyba', t.vis() === 'krok-chyba' && !t.repl.length, t.vis());
  console.log(zle ? 'CHYBY: ' + zle : 'vše prošlo');
  process.exitCode = zle ? 1 : 0;
})();
