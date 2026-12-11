// me560: e-mail a heslo na /start a /signin: registrace, potvrzení e-mailu, přihlášení, zapomenuté heslo.
// node t-heslo560.js <balík>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const ME = process.env.ME_DIR || process.argv[2];
const html = fs.readFileSync(ME + '/start.html', 'utf8').replace(/<script src=[^>]*><\/script>/g, '').replace(/<link[^>]*>/g, '');
let zle = 0; const ok = (p, c, x) => { console.log((c ? 'ok   ' : 'CHYBA') + ' | ' + p + (c ? '' : '   [' + (x || '') + ']')); if (!c) zle++; };
const run = async ({ path = '/signin', maDenik = true, ucty = {}, overeny = false, posli = false } = {}) => {
  const dom = new JSDOM(html, { url: 'https://nothings.me' + path, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window; let cb; const repl = []; const volani = [];
  const mkU = (email, ver) => { const u = { uid: 'U-' + email, email, emailVerified: ver, providerData: [{ providerId: 'password' }],
    reload: () => { volani.push('reload'); u.emailVerified = u.emailVerified || stav.overeno; return Promise.resolve(); },
    getIdToken: f => { volani.push('getIdToken:' + f); return Promise.resolve('IDT'); },
    sendEmailVerification: nast => { volani.push('verify|' + nast.url); return Promise.resolve(); } }; return u; };
  const stav = { overeno: false };
  const prihlas = u => { auth.currentUser = u; setTimeout(() => cb(u), 0); return Promise.resolve({ user: u }); };
  const auth = { currentUser: null, onAuthStateChanged(f) { volani.push('hlidac'); cb = f; }, signOut() { volani.push('signOut'); auth.currentUser = null; return Promise.resolve(); },
    isSignInWithEmailLink: () => false,
    createUserWithEmailAndPassword: (e, h) => { volani.push('create|' + e); if (ucty[e]) return Promise.reject({ code: 'auth/email-already-in-use' }); ucty[e] = h; return prihlas(mkU(e, false)); },
    signInWithEmailAndPassword: (e, h) => { volani.push('signin|' + e); if (ucty[e] !== h) return Promise.reject({ code: 'auth/invalid-credential' }); return prihlas(mkU(e, overeny)); },
    sendPasswordResetEmail: (e, n) => { volani.push('reset|' + e + '|' + n.url); return Promise.resolve(); },
    signInWithPopup() { return Promise.reject({ code: 'auth/popup-closed-by-user' }); } };
  w.NOTHINGS_CONFIG = { firebase: { apiKey: 'x' } };
  w.fetch = (url, o) => { if (/posli-odkaz/.test(url)) { volani.push('posli:' + o.body + ':' + (o.headers.Authorization || '')); return Promise.resolve({ ok: !!posli, status: posli ? 200 : 503, json: () => Promise.resolve({}) }); } volani.push('fetch:' + url); return Promise.resolve({ ok: true, json: () => Promise.resolve({ token: 'CT' }) }); };
  w.firebase = { initializeApp() {}, auth: Object.assign(() => auth, { GoogleAuthProvider: function () { this.setCustomParameters = () => {}; } }),
    firestore: Object.assign(() => ({ doc: p => ({ get: () => Promise.resolve(p.startsWith('ucty/') ? { exists: maDenik, data: () => ({ jmeno: 'test' }) } : { exists: false, data: () => ({}) }) }), batch() {} }), { FieldValue: { serverTimestamp() {} } }) };
  const src = [...w.document.querySelectorAll('script')].map(s => s.textContent).join('\n').replace(/location\.replace\(/g, 'window.__r(').replace(/location\.reload\(\)/g, '0');
  w.__r = u => repl.push(u);
  w.eval(src);
  const vis = () => [...w.document.querySelectorAll('.krok')].filter(k => !k.hidden).map(k => k.id).join(',');
  const cekej = (ms = 40) => new Promise(r => setTimeout(r, ms));
  const $ = id => w.document.getElementById(id);
  const odesli = (email, heslo) => { $('h-email').value = email; $('h-heslo').value = heslo; $('form-heslo').dispatchEvent(new w.Event('submit', { cancelable: true })); };
  return { w, auth, cb: u => cb(u), repl, volani, vis, cekej, $, odesli, stav };
};
(async () => {
  // registrace
  let t = await run({ path: '/start', maDenik: false });
  t.cb(null); await t.cekej();
  ok('/start: formulář e-mail + heslo, odkaz schovaný', !t.$('form-heslo').hidden && t.$('form-email').hidden);
  ok('/start: tlačítko Create account, nové heslo, bez Forgot password', t.$('tl-heslo').textContent === 'Create account' && t.$('h-heslo').getAttribute('autocomplete') === 'new-password' && t.$('tl-zapomenute').hidden);
  ok('/start: text bez „No password to remember“', !/No password to remember/.test(t.$('text-prihlaseni').textContent) && /e-mail and a password/.test(t.$('text-prihlaseni').textContent));
  t.odesli('ja@example.com', 'kratke'); await t.cekej();
  ok('krátké heslo: hláška, účet nevznikne', /at least 8/.test(t.$('hl-heslo').textContent) && !t.volani.some(v => v.startsWith('create')));
  t.odesli('ja@example.com', 'dlouheheslo1'); await t.cekej(80);
  ok('registrace: účet + e-mail k potvrzení s návratem na /start', t.volani.includes('create|ja@example.com') && t.volani.includes('verify|https://nothings.me/start?overeno'), t.volani.join(' '));
  ok('registrace: krok „Confirm your e-mail“ s adresou', t.vis() === 'krok-potvrdit' && t.$('potvrdit-adresa').textContent === 'ja@example.com', t.vis());
  ok('registrace: heslo z pole smazané', t.$('h-heslo').value === '');
  t.$('tl-potvrzeno').click(); await t.cekej(60);
  ok('ještě nepotvrzeno: hláška, zůstává na kroku', t.vis() === 'krok-potvrdit' && /Not confirmed yet/.test(t.$('hl-potvrdit').textContent));
  t.stav.overeno = true;
  t.$('tl-potvrzeno').click(); await t.cekej(80);
  ok('po potvrzení: obnoví token a jde na volbu adresy', t.volani.includes('getIdToken:true') && t.vis() === 'krok-jmeno', t.vis() + ' ' + t.volani.join(' '));
  // potvrzení si stránka všimne sama (návrat do okna)
  t = await run({ path: '/start', maDenik: false }); t.cb(null); await t.cekej();
  t.odesli('ty@example.com', 'dlouheheslo1'); await t.cekej(80);
  t.stav.overeno = true; t.w.dispatchEvent(new t.w.Event('focus')); await t.cekej(80);
  ok('návrat do okna po potvrzení: pokračuje sám', t.vis() === 'krok-jmeno', t.vis());
  // e-mail už má účet: na /start se rovnou přihlásí
  t = await run({ path: '/start', ucty: { 'stary@example.com': 'heslo12345' }, overeny: true }); t.cb(null); await t.cekej();
  t.odesli('stary@example.com', 'heslo12345'); await t.cekej(80);
  ok('/start, účet už je a heslo sedí: přihlásí a do deníku', t.volani.includes('signin|stary@example.com') && t.repl[0] === 'https://test.nothings.me/#nt=' + encodeURIComponent('C.CT'), t.repl.join(',') + ' ' + t.vis());
  t = await run({ path: '/start', ucty: { 'stary@example.com': 'heslo12345' } }); t.cb(null); await t.cekej();
  t.odesli('stary@example.com', 'jineheslo99'); await t.cekej(80);
  ok('/start, účet už je, jiné heslo: srozumitelná hláška', t.vis() === 'krok-prihlaseni' && /already has an account/.test(t.$('hl-heslo').textContent), t.$('hl-heslo').textContent);
  // přihlášení
  t = await run({ path: '/signin', ucty: { 'ja@example.com': 'dlouheheslo1' }, overeny: true }); t.cb(null); await t.cekej();
  ok('/signin: tlačítko Sign in, current-password, Forgot password', t.$('tl-heslo').textContent === 'Sign in' && t.$('h-heslo').getAttribute('autocomplete') === 'current-password' && !t.$('tl-zapomenute').hidden);
  t.odesli('ja@example.com', 'spatne'); await t.cekej(60);
  ok('/signin: špatné heslo: hláška', /not right/.test(t.$('hl-heslo').textContent) && t.vis() === 'krok-prihlaseni');
  t.odesli('ja@example.com', 'dlouheheslo1'); await t.cekej(80);
  ok('/signin: správné heslo: do deníku přes funkci', t.repl[0] === 'https://test.nothings.me/#nt=' + encodeURIComponent('C.CT'), t.repl.join(','));
  // přihlášení s nepotvrzeným e-mailem
  t = await run({ path: '/signin', ucty: { 'ja@example.com': 'dlouheheslo1' }, overeny: false }); t.cb(null); await t.cekej();
  t.odesli('ja@example.com', 'dlouheheslo1'); await t.cekej(80);
  ok('/signin s nepotvrzeným e-mailem: krok potvrzení, do deníku ne', t.vis() === 'krok-potvrdit' && !t.repl.length, t.vis());
  // zapomenuté heslo
  t = await run({ path: '/signin' }); t.cb(null); await t.cekej();
  t.$('tl-zapomenute').click(); await t.cekej();
  ok('Forgot password bez e-mailu: požádá o e-mail', /Type your e-mail above/.test(t.$('hl-heslo').textContent) && !t.volani.some(v => v.startsWith('reset')));
  t.$('h-email').value = 'ja@example.com'; t.$('tl-zapomenute').click(); await t.cekej();
  ok('Forgot password: odkaz s návratem na /signin, neprozradí, jestli účet je', t.volani.includes('reset|ja@example.com|https://nothings.me/signin') && /If there is an account/.test(t.$('hl-heslo').textContent));
  // přepínání na odkaz
  t.$('tl-chci-odkaz').click(); await t.cekej();
  ok('Email me a link instead: přepne formulář a převezme e-mail', t.$('form-heslo').hidden && !t.$('form-email').hidden && t.$('email').value === 'ja@example.com');
  t.$('tl-chci-heslo').click(); await t.cekej();
  ok('Use a password instead: zpět', !t.$('form-heslo').hidden && t.$('form-email').hidden);
  t.$('tl-ukaz-heslo').click();
  ok('show: heslo je vidět', t.$('h-heslo').type === 'text' && t.$('tl-ukaz-heslo').textContent === 'hide');
  // me587: /signin?odhlasit (Zapomenutý PIN v deníku) nejdřív odhlásí, až pak hlídá přihlášení
  t = await run({ path: '/signin?odhlasit' }); await t.cekej(40);
  ok('?odhlasit: odhlásí dřív, než začne hlídat přihlášení', t.volani.indexOf('signOut') !== -1 && t.volani.indexOf('signOut') < t.volani.indexOf('hlidac'), t.volani.join(' '));
  ok('?odhlasit: z adresy zmizí', t.w.location.search === '' && t.w.location.pathname === '/signin', t.w.location.href);
  t = await run({ path: '/signin' }); await t.cekej(40);
  ok('bez ?odhlasit: neodhlašuje', !t.volani.includes('signOut') && t.volani.includes('hlidac'), t.volani.join(' '));
  console.log(zle ? 'CHYBY: ' + zle : 'vše prošlo');
  process.exit(zle ? 1 : 0);
})();
