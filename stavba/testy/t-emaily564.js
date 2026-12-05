// me564: vlastní e-maily (funkce posli-odkaz) a odkazy, které vedou rovnou na nothings.me:
// potvrzení e-mailu (i v jiném okně s jiným účtem), nové heslo, návrat ?overeno.
// node t-emaily564.js <balík>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const ME = process.env.ME_DIR || process.argv[2];
const html = fs.readFileSync(ME + '/start.html', 'utf8').replace(/<script src=[^>]*><\/script>/g, '').replace(/<link[^>]*>/g, '');
let zle = 0; const ok = (p, c, x) => { console.log((c ? 'ok   ' : 'CHYBA') + ' | ' + p + (c ? '' : '   [' + (x || '') + ']')); if (!c) zle++; };
const run = async ({ path = '/signin', maDenik = true, ucty = {}, posli = 200, prihlasen = null, kodEmail = 'ja@example.com', kodPlati = true } = {}) => {
  const dom = new JSDOM(html, { url: 'https://nothings.me' + path, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window; let cb; const repl = []; const volani = [];
  const mkU = (email, ver, google) => { const u = { uid: 'U-' + email, email, emailVerified: ver, providerData: [{ providerId: google ? 'google.com' : 'password' }],
    reload: () => { volani.push('reload'); if (stav.overeno && u.email === kodEmail) u.emailVerified = true; return Promise.resolve(); },
    getIdToken: f => { volani.push('getIdToken:' + f); return Promise.resolve('IDT'); },
    sendEmailVerification: nast => { volani.push('verify|' + nast.url); return Promise.resolve(); } }; return u; };
  const stav = { overeno: false };
  const prihlas = u => { auth.currentUser = u; setTimeout(() => cb(u), 0); return Promise.resolve({ user: u }); };
  const auth = { currentUser: prihlasen ? mkU(prihlasen.email, prihlasen.overeny, prihlasen.google) : null,
    onAuthStateChanged(f) { cb = f; }, signOut() { volani.push('signOut'); auth.currentUser = null; return Promise.resolve(); },
    isSignInWithEmailLink: () => false,
    createUserWithEmailAndPassword: (e, h) => { volani.push('create|' + e); ucty[e] = h; return prihlas(mkU(e, false)); },
    signInWithEmailAndPassword: (e, h) => { volani.push('signin|' + e + '|' + h); if (ucty[e] !== h) return Promise.reject({ code: 'auth/invalid-credential' }); return prihlas(mkU(e, true)); },
    sendPasswordResetEmail: (e) => { volani.push('fbreset|' + e); return Promise.resolve(); },
    sendSignInLinkToEmail: (e) => { volani.push('fblink|' + e); return Promise.resolve(); },
    checkActionCode: k => kodPlati ? Promise.resolve({ data: { email: kodEmail } }) : Promise.reject({ code: 'auth/invalid-action-code' }),
    applyActionCode: k => { volani.push('apply|' + k); if (!kodPlati) return Promise.reject({ code: 'auth/invalid-action-code' }); stav.overeno = true; return Promise.resolve(); },
    verifyPasswordResetCode: k => kodPlati ? Promise.resolve(kodEmail) : Promise.reject({ code: 'auth/expired-action-code' }),
    confirmPasswordReset: (k, h) => { volani.push('confirm|' + k + '|' + h); ucty[kodEmail] = h; return Promise.resolve(); },
    signInWithPopup() { return Promise.reject({ code: 'auth/popup-closed-by-user' }); } };
  w.NOTHINGS_CONFIG = { firebase: { apiKey: 'x' } };
  w.fetch = (url, o) => {
    if (/posli-odkaz/.test(url)) { volani.push('posli:' + o.body + ':' + (o.headers.Authorization || '')); return Promise.resolve({ ok: posli === 200, status: posli, json: () => Promise.resolve({}) }); }
    volani.push('fetch:' + url); return Promise.resolve({ ok: true, json: () => Promise.resolve({ token: 'CT' }) });
  };
  w.firebase = { initializeApp() {}, auth: Object.assign(() => auth, { GoogleAuthProvider: function () { this.setCustomParameters = () => {}; } }),
    firestore: Object.assign(() => ({ doc: p => ({ get: () => Promise.resolve(p.startsWith('ucty/') ? { exists: maDenik, data: () => ({ jmeno: 'test' }) } : { exists: false, data: () => ({}) }) }), batch() {} }), { FieldValue: { serverTimestamp() {} } }) };
  const src = [...w.document.querySelectorAll('script')].map(s => s.textContent).join('\n').replace(/location\.replace\(/g, 'window.__r(').replace(/location\.reload\(\)/g, '0');
  w.__r = u => repl.push(u);
  w.eval(src);
  const vis = () => [...w.document.querySelectorAll('.krok')].filter(k => !k.hidden).map(k => k.id).join(',');
  const cekej = (ms = 60) => new Promise(r => setTimeout(r, ms));
  const $ = id => w.document.getElementById(id);
  const submit = id => $(id).dispatchEvent(new w.Event('submit', { cancelable: true }));
  return { w, auth, cb: u => cb(u === undefined ? auth.currentUser : u), repl, volani, vis, cekej, $, submit };
};
const posliTela = t => t.volani.filter(v => v.startsWith('posli:'));
(async () => {
  // odkaz k přihlášení přes naši funkci
  let t = await run({ path: '/signin' }); t.cb(null); await t.cekej();
  t.$('tl-chci-odkaz').click(); t.$('email').value = 'ja@example.com'; t.submit('form-email'); await t.cekej();
  ok('odkaz: pošle naše funkce (typ, e-mail, stránka)', posliTela(t)[0] && /"typ":"prihlaseni","email":"ja@example.com","stranka":"signin","blog":false/.test(posliTela(t)[0]), t.volani.join(' '));
  ok('odkaz: Firebase nic neposílá', !t.volani.some(v => v.startsWith('fblink')));
  ok('odkaz: krok Check your inbox, e-mail uložený', t.vis() === 'krok-poslano' && t.w.localStorage.getItem('nothings-email-odkaz') === 'ja@example.com');
  t = await run({ path: '/signin', posli: 503 }); t.cb(null); await t.cekej();
  t.$('tl-chci-odkaz').click(); t.$('email').value = 'ja@example.com'; t.submit('form-email'); await t.cekej();
  ok('odkaz: funkce nejde (503) → záloha přes Firebase', t.volani.some(v => v === 'fblink|ja@example.com') && t.vis() === 'krok-poslano');
  t = await run({ path: '/signin', posli: 429 }); t.cb(null); await t.cekej();
  t.$('tl-chci-odkaz').click(); t.$('email').value = 'ja@example.com'; t.submit('form-email'); await t.cekej();
  ok('odkaz: moc e-mailů (429) → hláška, Firebase nic', /Too many e-mails/.test(t.$('hl-email').textContent) && !t.volani.some(v => v.startsWith('fblink')));
  // registrace: potvrzovací e-mail přes funkci s ID tokenem
  t = await run({ path: '/start', maDenik: false }); t.cb(null); await t.cekej();
  t.$('h-email').value = 'ja@example.com'; t.$('h-heslo').value = 'dlouheheslo1'; t.submit('form-heslo'); await t.cekej(100);
  ok('registrace: potvrzení pošle funkce s ID tokenem, Firebase ne', posliTela(t).some(v => /"typ":"overeni"/.test(v) && /Bearer IDT$/.test(v)) && !t.volani.some(v => v.startsWith('verify|')), t.volani.join(' '));
  ok('registrace: krok Confirm your e-mail', t.vis() === 'krok-potvrdit');
  // zapomenuté heslo přes funkci
  t = await run({ path: '/signin' }); t.cb(null); await t.cekej();
  t.$('h-email').value = 'ja@example.com'; t.$('tl-zapomenute').click(); await t.cekej();
  ok('nové heslo: pošle funkce, Firebase ne, hláška neprozradí účet', posliTela(t).some(v => /"typ":"heslo","email":"ja@example.com"/.test(v)) && !t.volani.some(v => v.startsWith('fbreset')) && /If there is an account/.test(t.$('hl-heslo').textContent));

  // potvrzovací odkaz ve STEJNÉM okně (přihlášený je ten, kdo potvrzuje): rovnou volba adresy
  t = await run({ path: '/start?mode=verifyEmail&oobCode=K1', maDenik: false, prihlasen: { email: 'ja@example.com', overeny: false } }); t.cb(); await t.cekej(120);
  ok('potvrzení, stejný účet: applyActionCode, adresa vyčištěná, volba adresy', t.volani.includes('apply|K1') && t.w.location.search === '' && t.vis() === 'krok-jmeno', t.vis() + ' ' + t.volani.join(' '));
  // v JINÉM okně, kde je přihlášený jiný účet s deníkem (chyba z 5. 12.: hodilo to do cizího deníku)
  t = await run({ path: '/start?mode=verifyEmail&oobCode=K2', prihlasen: { email: 'admin@example.com', overeny: true, google: true } }); t.cb(); await t.cekej(120);
  ok('potvrzení, jiný účet v okně: do cizího deníku NE, ukáže „confirmed“', !t.repl.length && t.vis() === 'krok-potvrzeno', t.repl.join(',') + ' ' + t.vis());
  t.$('tl-potvrzeno-dal').click(); await t.cekej(80);
  ok('… Continue here: odhlásí cizí účet a nabídne přihlášení s vyplněným e-mailem', t.volani.includes('signOut') && t.vis() === 'krok-prihlaseni' && t.$('h-email').value === 'ja@example.com' && !t.repl.length, t.vis());
  // v okně, kde není nikdo přihlášený
  t = await run({ path: '/start?mode=verifyEmail&oobCode=K3' }); t.cb(null); await t.cekej(120);
  ok('potvrzení, nikdo přihlášený: „confirmed“', t.vis() === 'krok-potvrzeno' && !t.repl.length, t.vis());
  // prošlý odkaz
  t = await run({ path: '/start?mode=verifyEmail&oobCode=K4', kodPlati: false }); t.cb(null); await t.cekej(120);
  ok('potvrzení, prošlý odkaz: přihlášení s hláškou', t.vis() === 'krok-prihlaseni' && /expired or was already used/.test(t.$('hl-heslo').textContent), t.vis());

  // nové heslo z odkazu
  t = await run({ path: '/signin?mode=resetPassword&oobCode=R1', ucty: { 'ja@example.com': 'stare' } }); t.cb(null); await t.cekej(100);
  ok('nové heslo: formulář s e-mailem', t.vis() === 'krok-noveheslo' && t.$('noveheslo-adresa').textContent === 'ja@example.com', t.vis());
  t.$('noveheslo-pole').value = 'kratke'; t.submit('form-noveheslo'); await t.cekej();
  ok('nové heslo: krátké odmítne', /at least 8/.test(t.$('hl-noveheslo').textContent) && !t.volani.some(v => v.startsWith('confirm')));
  t.$('noveheslo-pole').value = 'noveheslo99'; t.submit('form-noveheslo'); await t.cekej(120);
  ok('nové heslo: uloží, přihlásí a do deníku', t.volani.includes('confirm|R1|noveheslo99') && t.volani.includes('signin|ja@example.com|noveheslo99') && t.repl[0] === 'https://test.nothings.me/#nt=' + encodeURIComponent('C.CT'), t.repl.join(',') + ' ' + t.volani.join(' '));
  t = await run({ path: '/signin?mode=resetPassword&oobCode=R2', kodPlati: false }); t.cb(null); await t.cekej(100);
  ok('nové heslo, prošlý odkaz: hláška', t.vis() === 'krok-prihlaseni' && /Forgot password/.test(t.$('hl-heslo').textContent));

  // záloha přes Firebase: návrat ?overeno v jiném okně s Google účtem
  t = await run({ path: '/start?overeno', prihlasen: { email: 'admin@example.com', overeny: true, google: true } }); t.cb(); await t.cekej(120);
  ok('?overeno, jiný účet: do cizího deníku NE', !t.repl.length && t.vis() === 'krok-potvrzeno', t.vis());
  console.log(zle ? 'CHYBY: ' + zle : 'vše prošlo');
  process.exit(zle ? 1 : 0);
})();
