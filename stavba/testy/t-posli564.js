// me564: funkce posli-odkaz (vlastní e-maily přes Resend). node t-posli564.js <balík>
const crypto = require('crypto'); const path = require('path'); const fs = require('fs'), os = require('os'), { execSync } = require('child_process');
const ME = process.env.ME_DIR || process.argv[2];
let zle = 0; const ok = (p, c, x) => { console.log((c ? 'ok   ' : 'CHYBA') + ' | ' + p + (c ? '' : '   [' + (x || '') + ']')); if (!c) zle++; };
const b64u = b => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const g = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), sa = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'posli-'));
fs.writeFileSync(dir + '/k.pem', g.privateKey.export({ type: 'pkcs8', format: 'pem' }));
execSync(`openssl req -x509 -new -key ${dir}/k.pem -subj /CN=t -days 2 -out ${dir}/c.pem`, { stdio: 'ignore' });
const CERT = fs.readFileSync(dir + '/c.pem', 'utf8');
const ted = Date.now(), s = Math.floor(ted / 1000);
const idToken = o => { const hl = b64u(JSON.stringify({ alg: 'RS256', kid: 'k1' })); const ob = b64u(JSON.stringify(Object.assign({ aud: 'nothings-me', iss: 'https://securetoken.google.com/nothings-me', sub: 'U1', iat: s - 5, exp: s + 3500, auth_time: s - 100, email: 'ja@example.com', email_verified: false }, o))); return hl + '.' + ob + '.' + b64u(crypto.createSign('RSA-SHA256').update(hl + '.' + ob).sign(g.privateKey)); };
process.env.FIREBASE_SA_JSON = JSON.stringify({ client_email: 'sa@x', private_key: sa.privateKey.export({ type: 'pkcs8', format: 'pem' }) });
process.env.RESEND_API_KEY = 're_test';
const fn = require(path.join(ME, 'netlify/functions/posli-odkaz.js'));
let db = {}, odeslane = [], oob = [], neexistuje = false, zpozdeni = 0, verze = 0;
const resp = (status, data) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'max-age=3600' }, json: async () => data, text: async () => JSON.stringify(data) });
const f = async (url, o = {}) => {
  if (/oauth2/.test(url)) return resp(200, { access_token: 'AT', expires_in: 3600 });
  if (/x509/.test(url)) return resp(200, { k1: CERT });
  if (/firestore/.test(url)) {
    // me587: like Firestore: updateTime on every write, preconditions currentDocument.*
    const id = url.split('/limity-emailu/')[1].split('?')[0];
    await new Promise(k => setTimeout(k, zpozdeni));
    if (o.method === 'PATCH') {
      const q = new URL(url).searchParams;
      const ut = q.get('currentDocument.updateTime'), ex = q.get('currentDocument.exists');
      if (ex === 'false' && db[id]) return resp(409, { error: { status: 'ALREADY_EXISTS' } });
      if (ut && (!db[id] || db[id].updateTime !== ut)) return resp(400, { error: { status: 'FAILED_PRECONDITION' } });
      db[id] = Object.assign(JSON.parse(o.body), { updateTime: 't' + (++verze) });
      return resp(200, {});
    }
    return db[id] ? resp(200, db[id]) : resp(404, {});
  }
  if (/sendOobCode/.test(url)) { const b = JSON.parse(o.body); oob.push(b); if (neexistuje) return resp(400, { error: { message: 'EMAIL_NOT_FOUND' } }); return resp(200, { email: b.email, oobLink: 'https://nothings-me.firebaseapp.com/__/auth/action?mode=x&oobCode=KOD123&apiKey=k' }); }
  if (/resend/.test(url)) { odeslane.push(JSON.parse(o.body)); return resp(200, { id: 'e1' }); }
  return resp(500, {});
};
const vol = (telo, h = {}) => fn.handler({ httpMethod: 'POST', headers: Object.assign({ origin: 'https://nothings.me', 'x-nf-client-connection-ip': '1.2.3.4' }, h), body: JSON.stringify(telo) }, null, f, ted);
(async () => {
  let r = await vol({ typ: 'prihlaseni', email: 'ja@example.com', stranka: 'signin' });
  ok('přihlášení: 200', r.statusCode === 200, r.body);
  ok('přihlášení: Firebase EMAIL_SIGNIN s návratem a canHandleCodeInApp', oob[0] && oob[0].requestType === 'EMAIL_SIGNIN' && oob[0].returnOobLink === true && oob[0].canHandleCodeInApp === true && oob[0].continueUrl === 'https://nothings.me/signin');
  const e = odeslane[0] || {};
  ok('e-mail: od nothings.me, odpověď na info@, komu správně', e.from === 'nothings.me <noreply@nothings.me>' && e.reply_to === 'info@nothings.me' && e.to[0] === 'ja@example.com');
  ok('e-mail: odkaz vede na nothings.me/signin s kódem', /href="https:\/\/nothings\.me\/signin\?mode=signIn&amp;oobCode=KOD123&amp;apiKey=/.test(e.html) && /https:\/\/nothings\.me\/signin\?mode=signIn&oobCode=KOD123/.test(e.text), e.text);
  ok('e-mail: hezký text a předmět, žádná firebaseapp.com', e.subject === 'Your sign-in link for nothings' && /Here is your link/.test(e.html) && !/firebaseapp/.test(e.html + e.text));
  ok('e-mail: bez dlouhých pomlček', !/—/.test(e.html + e.text));
  r = await vol({ typ: 'prihlaseni', email: 'ja@example.com', stranka: 'start', blog: true });
  ok('odkaz na /start s blog', /https:\/\/nothings\.me\/start\?mode=signIn&oobCode=KOD123&apiKey=[^&]+&lang=en&blog/.test(odeslane[1].text));
  // brzda na adresu: 5 za hodinu
  for (let i = 0; i < 3; i++) await vol({ typ: 'prihlaseni', email: 'JA@example.com' });
  r = await vol({ typ: 'prihlaseni', email: 'ja@example.com' });
  ok('brzda: šestý e-mail na stejnou adresu za hodinu → 429', r.statusCode === 429 && odeslane.length === 5, r.statusCode + ' ' + odeslane.length);
  // brzda na IP: 15 za hodinu
  db = {}; odeslane = [];
  for (let i = 0; i < 15; i++) await vol({ typ: 'prihlaseni', email: 'a' + i + '@example.com' });
  r = await vol({ typ: 'prihlaseni', email: 'b@example.com' });
  ok('brzda: šestnáctý e-mail z jedné IP → 429', r.statusCode === 429 && odeslane.length === 15, r.statusCode);
  // me587: 20 požadavků naráz na stejnou adresu: projde nejvýš 5 (dřív všech 20)
  db = {}; odeslane = []; zpozdeni = 3;
  const naraz = await Promise.all(Array.from({ length: 20 }, (_, i) => vol({ typ: 'prihlaseni', email: 'cil@example.com' }, { 'x-nf-client-connection-ip': '9.9.9.' + i })));
  ok('souběžně: na jednu adresu nejvýš 5 e-mailů', odeslane.length <= 5 && odeslane.length >= 1 && naraz.every(r => r.statusCode === 200 || r.statusCode === 429), odeslane.length + ' ' + naraz.map(r => r.statusCode).join(','));
  zpozdeni = 0;
  // me587: jedna adresa nejvýš 10 za den
  db = {}; odeslane = [];
  for (let i = 0; i < 10; i++) { await vol({ typ: 'prihlaseni', email: 'den@example.com' }, { 'x-nf-client-connection-ip': '7.7.7.' + i }); delete db['e_' + crypto.createHash('sha256').update('den@example.com').digest('hex').slice(0, 32)]; }
  r = await vol({ typ: 'prihlaseni', email: 'den@example.com' }, { 'x-nf-client-connection-ip': '7.7.8.1' });
  ok('jedna adresa: jedenáctý e-mail za den → 429', r.statusCode === 429 && odeslane.length === 10, r.statusCode + ' ' + odeslane.length);
  // me587: vyčerpaný denní strop → 503 (stránka pošle e-mail přes Firebase)
  db = {}; odeslane = [];
  const den = new Date(ted).toISOString().slice(0, 10).replace(/-/g, '');
  db['den_' + den] = { fields: { casy: { arrayValue: { values: Array.from({ length: 90 }, () => ({ integerValue: String(ted - 1000) })) } } }, updateTime: 't0' };
  r = await vol({ typ: 'prihlaseni', email: 'pozde@example.com' });
  ok('denní strop vyčerpaný → 503, nic neodejde', r.statusCode === 503 && /quota/.test(r.body) && !odeslane.length, r.statusCode);
  // me587: přes adresu deníku (Worker, X-Forwarded-Host) ne
  db = {}; odeslane = [];
  r = await vol({ typ: 'prihlaseni', email: 'a@b.cz' }, { 'x-forwarded-host': 'mallory.nothings.me', host: 'amazing-halva-e761bf.netlify.app' });
  ok('volání přes subdoménu (Worker) → 403', r.statusCode === 403 && !odeslane.length, r.statusCode);
  r = await vol({ typ: 'prihlaseni', email: 'a@b.cz' }, { host: 'nothings.me' });
  ok('přímo na nothings.me → 200', r.statusCode === 200, r.statusCode);
  // nové heslo neprozradí neexistující účet
  db = {}; odeslane = []; neexistuje = true;
  r = await vol({ typ: 'heslo', email: 'nikdo@example.com' });
  ok('nové heslo, účet neexistuje: 200 a nic neodešle', r.statusCode === 200 && odeslane.length === 0);
  neexistuje = false;
  r = await vol({ typ: 'heslo', email: 'ja@example.com', stranka: 'start' });
  ok('nové heslo: odkaz vždy na /signin?mode=resetPassword', /https:\/\/nothings\.me\/signin\?mode=resetPassword&oobCode=KOD123/.test(odeslane[0].text) && odeslane[0].subject === 'Choose a new password for nothings');
  // potvrzení e-mailu: jen s ID tokenem, e-mail z tokenu (ne z těla)
  odeslane = []; db = {};
  r = await vol({ typ: 'overeni', email: 'cizi@example.com', stranka: 'start' });
  ok('potvrzení bez tokenu → 401', r.statusCode === 401 && !odeslane.length);
  r = await vol({ typ: 'overeni', email: 'cizi@example.com', stranka: 'start' }, { authorization: 'Bearer ' + idToken({}) });
  ok('potvrzení: e-mail z tokenu, ne z těla', r.statusCode === 200 && odeslane[0] && odeslane[0].to[0] === 'ja@example.com', r.body);
  ok('potvrzení: odkaz na /start?mode=verifyEmail', /https:\/\/nothings\.me\/start\?mode=verifyEmail&oobCode=KOD123/.test(odeslane[0].text) && odeslane[0].subject === 'Confirm your e-mail for nothings');
  r = await vol({ typ: 'overeni' }, { authorization: 'Bearer ' + idToken({ email_verified: true }) });
  ok('potvrzení už potvrzeného: nic neposílá', r.statusCode === 200 && odeslane.length === 1);
  // vstupy a původ
  ok('cizí původ → 403', (await vol({ typ: 'prihlaseni', email: 'a@b.cz' }, { origin: 'https://zlo.example' })).statusCode === 403);
  ok('deník (subdoména) → 403', (await vol({ typ: 'prihlaseni', email: 'a@b.cz' }, { origin: 'https://mallory.nothings.me' })).statusCode === 403);
  ok('neznámý typ → 400', (await vol({ typ: 'spam', email: 'a@b.cz' })).statusCode === 400);
  ok('špatný e-mail → 400', (await vol({ typ: 'prihlaseni', email: 'neni<script>' })).statusCode === 400);
  ok('GET → 405', (await fn.handler({ httpMethod: 'GET', headers: { origin: 'https://nothings.me' } }, null, f, ted)).statusCode === 405);
  delete process.env.RESEND_API_KEY;
  ok('bez RESEND_API_KEY → 503 (stránka použije Firebase)', (await vol({ typ: 'prihlaseni', email: 'a@b.cz' })).statusCode === 503);
  console.log(zle ? 'CHYBY: ' + zle : 'vše prošlo');
  process.exit(zle ? 1 : 0);
})();
