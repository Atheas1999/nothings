/* nothings.me – předání přihlášení z nothings.me do deníku (me560).

   Přihlašuje se na nothings.me, deník běží na své subdoméně (jmeno.nothings.me)
   a prohlížeč přihlášení mezi adresami nesdílí. Po přihlášení Googlem šel deníku
   doklad od Googlu, jenže odkaz z e-mailu se dá použít jen jednou a přihlášený
   „z dřívějška“ žádný čerstvý doklad nemá. Proto tahle funkce:
   1) dostane ID token Firebase přihlášeného člověka (hlavička Authorization),
   2) ověří jeho podpis veřejnými klíči Googlu, projekt, platnost, ověřený e-mail
      a to, že je čerstvý (vydaný před chvílí: stránka si ho těsně předtím obnoví),
   3) vrátí custom token Firebase pro STEJNÉ uid, platný 5 minut.
   Deník se jím přihlásí (signInWithCustomToken). Nikdo tak nedostane víc, než už má:
   jen totéž přihlášení na další adrese téhož webu.

   Custom token podepisuje servisní účet z FIREBASE_SA_JSON (stejný jako u
   paddle-webhook). Pravidla se tu nemění: správce služby a správce blogu musí
   být přihlášený Googlem (sign_in_provider 'google.com'), přihlášení touto cestou
   ('custom') jim práva nedá.

   Proměnné prostředí v Netlify:
     FIREBASE_SA_JSON       klíč servisního účtu projektu nothings-me
     FIREBASE_PROJECT_ID    nepovinné, výchozí nothings-me */

const crypto = require('node:crypto');

const PROJEKT = process.env.FIREBASE_PROJECT_ID || 'nothings-me';
const KLICE_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const PUVODY = ['https://nothings.me', 'https://www.nothings.me'];
const CERSTVY_S = 300;       // ID token smí být starý nejvýš 5 minut
const PLATNOST_S = 300;      // custom token platí 5 minut
const AUD_CUSTOM = 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit';

const odpoved = (statusCode, data, puvod) => ({
  statusCode,
  headers: Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  }, puvod ? { 'Access-Control-Allow-Origin': puvod, Vary: 'Origin' } : {}),
  body: JSON.stringify(data)
});

const b64u = b => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const zB64u = s => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');

// ---------- veřejné klíče Googlu pro ID tokeny Firebase ----------
let klicePamet = { klice: null, do: 0 };
async function klice(f, ted) {
  if (klicePamet.klice && klicePamet.do > ted) return klicePamet.klice;
  const r = await f(KLICE_URL);
  if (!r.ok) throw new Error('klice ' + r.status);
  const j = await r.json();
  const cc = (r.headers && r.headers.get && r.headers.get('cache-control')) || '';
  const m = /max-age=(\d+)/.exec(cc);
  klicePamet = { klice: j, do: ted + Math.min(Number(m ? m[1] : 3600), 21600) * 1000 };
  return j;
}

// Vrátí obsah tokenu, nebo null, když token neprojde. Kontroly podle návodu Firebase
// „Verify ID tokens using a third-party JWT library“.
async function overIdToken(idToken, f, ted, moznosti) {
  // me564: posli-odkaz ověřuje i nepotvrzený účet (potvrzovací e-mail), proto volby
  const m = Object.assign({ overeny: true }, moznosti || {});
  if (typeof idToken !== 'string' || idToken.length > 4096) return null;
  const casti = idToken.split('.');
  if (casti.length !== 3) return null;
  let hl, obsah;
  try { hl = JSON.parse(zB64u(casti[0]).toString('utf8')); obsah = JSON.parse(zB64u(casti[1]).toString('utf8')); } catch (e) { return null; }
  if (!hl || hl.alg !== 'RS256' || typeof hl.kid !== 'string') return null;
  const vse = await klice(f, ted);
  const pem = vse && vse[hl.kid];
  if (typeof pem !== 'string') return null;
  let platny = false;
  try {
    const verejny = new crypto.X509Certificate(pem).publicKey;
    platny = crypto.verify('RSA-SHA256', Buffer.from(casti[0] + '.' + casti[1]), verejny, zB64u(casti[2]));
  } catch (e) { platny = false; }
  if (!platny) return null;
  const s = Math.floor(ted / 1000);
  if (obsah.aud !== PROJEKT) return null;
  if (obsah.iss !== 'https://securetoken.google.com/' + PROJEKT) return null;
  if (typeof obsah.sub !== 'string' || !obsah.sub || obsah.sub.length > 128) return null;
  if (!(Number(obsah.exp) > s)) return null;
  if (!(Number(obsah.iat) <= s + 60)) return null;
  if (!(Number(obsah.auth_time) <= s + 60)) return null;
  if (s - Number(obsah.iat) > CERSTVY_S) return null;
  if (m.overeny && obsah.email_verified !== true) return null;
  return obsah;
}

// ---------- custom token ----------
// me587: cerstve = the person signed in on nothings.me within the last 5 minutes (auth_time),
// not just still signed in from before. The journal clears a forgotten app lock only then.
function customToken(uid, ted, cerstve) {
  let sa;
  try { sa = JSON.parse(process.env.FIREBASE_SA_JSON || ''); } catch (e) { sa = null; }
  if (!sa || !sa.client_email || !sa.private_key) throw new Error('chybi FIREBASE_SA_JSON');
  const s = Math.floor(ted / 1000);
  const hl = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const obsah = b64u(JSON.stringify({ iss: sa.client_email, sub: sa.client_email, aud: AUD_CUSTOM, iat: s, exp: s + PLATNOST_S, uid: uid, claims: { cerstve: cerstve === true } }));
  const podpis = b64u(crypto.createSign('RSA-SHA256').update(hl + '.' + obsah).sign(sa.private_key));
  return hl + '.' + obsah + '.' + podpis;
}

exports.handler = async (event, _ctx, f = globalThis.fetch, ted = Date.now()) => {
  const h = event.headers || {};
  const puvod = String(h.origin || h.Origin || '');
  const smi = PUVODY.includes(puvod) ? puvod : '';
  if (event.httpMethod === 'OPTIONS') {
    if (!smi) return odpoved(403, { error: 'origin' });
    const r = odpoved(204, {}, smi);
    r.headers['Access-Control-Allow-Methods'] = 'POST';
    r.headers['Access-Control-Allow-Headers'] = 'Authorization';
    r.body = '';
    return r;
  }
  if (event.httpMethod !== 'POST') return odpoved(405, { error: 'method_not_allowed' });
  // Volá ji jen stránka přihlášení na nothings.me.
  if (!smi) return odpoved(403, { error: 'origin' });
  const auth = String(h.authorization || h.Authorization || '');
  const m = /^Bearer ([A-Za-z0-9_\-.]+)$/.exec(auth);
  if (!m) return odpoved(401, { error: 'no_token' }, smi);
  let obsah;
  try { obsah = await overIdToken(m[1], f, ted); } catch (e) { console.error('predani klice', e && e.message); return odpoved(503, { error: 'unavailable' }, smi); }
  if (!obsah) return odpoved(401, { error: 'bad_token' }, smi);
  try {
    const cerstve = Math.floor(ted / 1000) - Number(obsah.auth_time) <= CERSTVY_S;
    return odpoved(200, { token: customToken(obsah.sub, ted, cerstve) }, smi);
  } catch (e) {
    console.error('predani token', e && e.message);
    return odpoved(503, { error: 'unavailable' }, smi);
  }
};
// pro testy
exports._overIdToken = overIdToken;
exports._customToken = customToken;
