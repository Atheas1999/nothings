// me560: funkce predani (custom token po ověření ID tokenu). node t-predani560.js <balík>
const crypto = require('crypto'); const path = require('path');
const ME = process.env.ME_DIR || process.argv[2];
let zle = 0; const ok = (p, c) => { console.log((c ? 'ok   ' : 'CHYBA') + ' | ' + p); if (!c) zle++; };
const b64u = b => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
// klíč „Googlu“ (podepisuje ID tokeny) a klíč servisního účtu
const g = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const sa = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.FIREBASE_SA_JSON = JSON.stringify({ client_email: 'sa@nothings-me.iam.gserviceaccount.com', private_key: sa.privateKey.export({ type: 'pkcs8', format: 'pem' }) });
// samopodepsaný certifikát pro veřejný klíč g (openssl)
const fs = require('fs'), os = require('os'), { execSync } = require('child_process');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pred-'));
fs.writeFileSync(dir + '/k.pem', g.privateKey.export({ type: 'pkcs8', format: 'pem' }));
execSync(`openssl req -x509 -new -key ${dir}/k.pem -subj /CN=t -days 2 -out ${dir}/c.pem`, { stdio: 'ignore' });
const CERT = fs.readFileSync(dir + '/c.pem', 'utf8');
const fn = require(path.join(ME, 'netlify/functions/predani.js'));
const ted = Date.now(), s = Math.floor(ted / 1000);
const idToken = (o, kid = 'k1', klic = g.privateKey) => {
  const hl = b64u(JSON.stringify({ alg: 'RS256', kid }));
  const ob = b64u(JSON.stringify(Object.assign({ aud: 'nothings-me', iss: 'https://securetoken.google.com/nothings-me', sub: 'UID1', iat: s - 10, exp: s + 3500, auth_time: s - 86400 * 3, email: 'a@b.c', email_verified: true, firebase: { sign_in_provider: 'password' } }, o)));
  return hl + '.' + ob + '.' + b64u(crypto.createSign('RSA-SHA256').update(hl + '.' + ob).sign(klic));
};
const f = async () => ({ ok: true, headers: { get: () => 'public, max-age=3600' }, json: async () => ({ k1: CERT }) });
const zavolej = (tok, puvod = 'https://nothings.me', metoda = 'POST') => fn.handler({ httpMethod: metoda, headers: Object.assign({ origin: puvod }, tok === null ? {} : { authorization: 'Bearer ' + tok }) }, null, f, ted);
(async () => {
  let r = await zavolej(idToken({}));
  ok('platný čerstvý token -> 200', r.statusCode === 200);
  const t = JSON.parse(r.body).token || '';
  const [h, o, p] = t.split('.');
  const obsah = JSON.parse(Buffer.from(o.replace(/-/g, '+').replace(/_/g, '/'), 'base64'));
  ok('custom token: uid = sub ID tokenu', obsah.uid === 'UID1');
  ok('custom token: aud identitytoolkit, iss = servisní účet', /IdentityToolkit$/.test(obsah.aud) && obsah.iss === 'sa@nothings-me.iam.gserviceaccount.com' && obsah.sub === obsah.iss);
  ok('custom token: platnost 5 minut', obsah.exp - obsah.iat === 300);
  ok('custom token: podpis klíčem servisního účtu', crypto.verify('RSA-SHA256', Buffer.from(h + '.' + o), sa.publicKey, Buffer.from(p.replace(/-/g, '+').replace(/_/g, '/'), 'base64')));
  // me587: přihlášený z dřívějška (auth_time před 3 dny) není čerstvý, právě přihlášený ano
  ok('z dřívějška: claims.cerstve = false', obsah.claims && obsah.claims.cerstve === false);
  const cer = JSON.parse(Buffer.from(JSON.parse((await zavolej(idToken({ auth_time: s - 30 }))).body).token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64'));
  ok('právě přihlášený: claims.cerstve = true', cer.claims && cer.claims.cerstve === true);
  ok('CORS jen pro nothings.me', r.headers['Access-Control-Allow-Origin'] === 'https://nothings.me');
  ok('cizí původ -> 403', (await zavolej(idToken({}), 'https://zlo.example')).statusCode === 403);
  ok('podvrh z deníku (subdoména) -> 403', (await zavolej(idToken({}), 'https://mallory.nothings.me')).statusCode === 403);
  ok('GET -> 405', (await zavolej(idToken({}), 'https://nothings.me', 'GET')).statusCode === 405);
  ok('bez tokenu -> 401', (await zavolej(null)).statusCode === 401);
  ok('cizí podpis -> 401', (await zavolej(idToken({}, 'k1', sa.privateKey))).statusCode === 401);
  ok('neznámý klíč (kid) -> 401', (await zavolej(idToken({}, 'k9'))).statusCode === 401);
  ok('jiný projekt (aud) -> 401', (await zavolej(idToken({ aud: 'jiny' }))).statusCode === 401);
  ok('jiný vydavatel -> 401', (await zavolej(idToken({ iss: 'https://securetoken.google.com/jiny' }))).statusCode === 401);
  ok('prošlý -> 401', (await zavolej(idToken({ exp: s - 1 }))).statusCode === 401);
  ok('starý (vydaný před 10 min) -> 401', (await zavolej(idToken({ iat: s - 600 }))).statusCode === 401);
  ok('neověřený e-mail -> 401', (await zavolej(idToken({ email_verified: false }))).statusCode === 401);
  ok('prázdné uid -> 401', (await zavolej(idToken({ sub: '' }))).statusCode === 401);
  ok('upravený obsah (jiné uid, starý podpis) -> 401', await (async () => { const x = idToken({}).split('.'); x[1] = b64u(JSON.stringify(Object.assign(JSON.parse(Buffer.from(x[1], 'base64')), { sub: 'UID2' }))); return (await zavolej(x.join('.'))).statusCode === 401; })());
  ok('alg none -> 401', await (async () => { const x = idToken({}).split('.'); x[0] = b64u(JSON.stringify({ alg: 'none', kid: 'k1' })); return (await zavolej(x.join('.'))).statusCode === 401; })());
  delete process.env.FIREBASE_SA_JSON;
  ok('bez klíče servisního účtu -> 503', (await zavolej(idToken({}))).statusCode === 503);
  console.log(zle ? 'CHYBY: ' + zle : 'vše prošlo');
  process.exitCode = zle ? 1 : 0;
})();
