// me744: funkce novy-denik (e-mail majiteli nothings o novém deníku). node t-novy-denik744.js <balík>
const crypto = require('crypto'); const path = require('path'); const fs = require('fs'), os = require('os'), { execSync } = require('child_process');
const ME = process.env.ME_DIR || process.argv[2];
let zle = 0, pocet = 0; const ok = (p, c, x) => { pocet++; console.log((c ? 'ok    ' : 'ROZBITO') + ' | ' + p + (c ? '' : '   [' + (x || '') + ']')); if (!c) zle++; };
const b64u = b => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const g = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), sa = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'novy-'));
fs.writeFileSync(dir + '/k.pem', g.privateKey.export({ type: 'pkcs8', format: 'pem' }));
execSync(`openssl req -x509 -new -key ${dir}/k.pem -subj /CN=t -days 2 -out ${dir}/c.pem`, { stdio: 'ignore' });
const CERT = fs.readFileSync(dir + '/c.pem', 'utf8');
const ted = Date.now(), s = Math.floor(ted / 1000);
const idToken = o => { const hl = b64u(JSON.stringify({ alg: 'RS256', kid: 'k1' })); const ob = b64u(JSON.stringify(Object.assign({ aud: 'nothings-me', iss: 'https://securetoken.google.com/nothings-me', sub: 'U1', iat: s - 5, exp: s + 3500, auth_time: s - 100, email: 'ja@example.com', email_verified: false, firebase: { sign_in_provider: 'google.com' } }, o))); return hl + '.' + ob + '.' + b64u(crypto.createSign('RSA-SHA256').update(hl + '.' + ob).sign(g.privateKey)); };
process.env.FIREBASE_SA_JSON = JSON.stringify({ client_email: 'sa@x', private_key: sa.privateKey.export({ type: 'pkcs8', format: 'pem' }) });
process.env.RESEND_API_KEY = 're_test';
const fn = require(path.join(ME, 'netlify/functions/novy-denik.js'));
let db = {}, odeslane = [];
const resp = (status, data) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'max-age=3600' }, json: async () => data, text: async () => JSON.stringify(data) });
const f = async (url, o = {}) => {
  if (/oauth2/.test(url)) return resp(200, { access_token: 'AT', expires_in: 3600 });
  if (/x509/.test(url)) return resp(200, { k1: CERT });
  if (/firestore/.test(url)) {
    const cesta = url.split('/documents/')[1].split('?')[0];
    if (o.method === 'PATCH') {
      const ex = new URL(url).searchParams.get('currentDocument.exists');
      if (ex === 'false' && db[cesta]) return resp(409, { error: { status: 'ALREADY_EXISTS' } });
      db[cesta] = JSON.parse(o.body); return resp(200, {});
    }
    return db[cesta] ? resp(200, db[cesta]) : resp(404, {});
  }
  if (/resend/.test(url)) { odeslane.push(JSON.parse(o.body)); return resp(200, { id: 'e1' }); }
  return resp(500, {});
};
const vol = (telo, h = {}, metoda = 'POST') => fn.handler({ httpMethod: metoda, headers: Object.assign({ origin: 'https://nothings.me', host: 'nothings.me', authorization: 'Bearer ' + idToken() }, h), body: JSON.stringify(telo) }, {}, f, ted);
(async () => {
  db['denik/anna'] = { fields: { uid: { stringValue: 'U1' }, createdAt: { timestampValue: new Date(ted - 1000).toISOString() } } };
  db['ucty/U1'] = { fields: { jmeno: { stringValue: 'anna' }, email: { stringValue: 'ja@example.com' }, createdAt: { integerValue: String(ted - 3000) } } };
  let r = await vol({ jmeno: 'anna' });
  ok('nový deník: e-mail odejde majiteli nothings', r.statusCode === 200 && JSON.parse(r.body).poslano === true && odeslane.length === 1 && odeslane[0].to[0] === 'admin@example.com', r.body);
  ok('v e-mailu je jméno, adresa a způsob přihlášení, ne e-mail uživatele', odeslane[0].subject === 'New journal: anna' && odeslane[0].text.includes('https://anna.nothings.me') && odeslane[0].text.includes('Signed in with google') && !odeslane[0].text.includes('ja@example.com') && !odeslane[0].html.includes('ja@example.com'));
  ok('značka upozorneni/anna je zapsaná', !!db['upozorneni/anna']);
  r = await vol({ jmeno: 'anna' });
  ok('druhé volání už nic nepošle', r.statusCode === 200 && JSON.parse(r.body).poslano === false && odeslane.length === 1, r.body);
  db['denik/cizi'] = { fields: { uid: { stringValue: 'U2' } } };
  r = await vol({ jmeno: 'cizi' });
  ok('cizí deník: 403', r.statusCode === 403 && odeslane.length === 1, r.body);
  r = await vol({ jmeno: 'neni' });
  ok('deník, který není: 404', r.statusCode === 404, r.body);
  db['denik/stary'] = { fields: { uid: { stringValue: 'U1' } } };
  db['ucty/U1'].fields.createdAt = { integerValue: String(ted - 3 * 3600 * 1000) };
  r = await vol({ jmeno: 'stary' });
  ok('účet starší než 20 minut: nic se nepošle (jen nové deníky)', r.statusCode === 200 && JSON.parse(r.body).poslano === false && odeslane.length === 1, r.body);
  db['ucty/U1'].fields.createdAt = { integerValue: String(ted - 3000) };
  r = await vol({ jmeno: 'anna' }, { authorization: 'Bearer spatny' });
  ok('špatný token: 401', r.statusCode === 401, r.body);
  r = await vol({ jmeno: 'anna' }, { origin: 'https://zly.example' });
  ok('cizí původ: 403', r.statusCode === 403, r.body);
  r = await vol({ jmeno: 'Anna Nova' });
  ok('špatné jméno: 400', r.statusCode === 400, r.body);
  r = await vol({ jmeno: 'anna' }, {}, 'GET');
  ok('GET: 405', r.statusCode === 405, r.body);
  const start = fs.readFileSync(path.join(ME, 'start.html'), 'utf8');
  ok('/start funkci zavolá hned po založení deníku, bez čekání, s tokenem', start.includes("fetch('/.netlify/functions/novy-denik', { method: 'POST', keepalive: true") && (i => i > 0 && start.indexOf('doDeniku(j);', i) - i < 600)(start.indexOf("fetch('/.netlify/functions/novy-denik'")) && start.includes("Authorization: 'Bearer ' + t"));
  const rules = fs.readFileSync(path.join(ME, 'firestore.rules'), 'utf8');
  ok('kolekci upozorneni pravidla nikomu nepouští (není v nich)', !rules.includes('upozorneni'));
  console.log('t-novy-denik744: ' + (pocet - zle) + '/' + pocet);
  process.exit(zle ? 1 : 0);
})();
