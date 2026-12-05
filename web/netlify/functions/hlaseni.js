/* nothings.me – příjem hlášení obsahu z formuláře nothings.me/report (me370).

   Dřív se hlášení zapisovalo z prohlížeče rovnou do Firestore a pravidla ho
   pouštěla komukoli bez brzdy. Teď formulář pošle hlášení sem, funkce ověří
   Cloudflare Turnstile (nenápadné „nejsem robot“), zkontroluje tvar a zapíše
   dokument hlaseni/{id} servisním účtem. Pravidla Firestore zápis z prohlížeče
   už nepouští. Na nový dokument dál reaguje funkce hlaseni-upozorneni (e-mail).

   Proměnné prostředí v Netlify:
     TURNSTILE_SECRET   tajný klíč widgetu Turnstile (nastavuje uživatel)
     FIREBASE_SA_JSON   stejný klíč servisního účtu jako u paddle-webhook
   Bez nich funkce odmítne vše (503) a formulář nabídne poslání e-mailem. */

const crypto = require('node:crypto');

const PROJEKT = process.env.FIREBASE_PROJECT_ID || 'nothings-me';
const FS = 'https://firestore.googleapis.com/v1/projects/' + PROJEKT + '/databases/(default)/documents';
const KOREN = 'projects/' + PROJEKT + '/databases/(default)/documents';
const HOSTITELE = ['nothings.me', 'www.nothings.me'];
const DUVODY = ['illegal', 'copyright', 'intimate', 'child', 'privacy', 'other'];

const odpoved = (statusCode, data) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  body: JSON.stringify(data)
});

// ---------- tvar hlášení (stejná pravidla jako dřív ve firestore.rules) ----------
function zkontroluj(d) {
  if (!d || typeof d !== 'object') return null;
  const s = v => (typeof v === 'string' ? v : '');
  const h = {
    adresa: s(d.adresa).trim(),
    duvod: DUVODY.includes(d.duvod) ? d.duvod : 'other',
    popis: s(d.popis).replace(/\r\n?/g, '\n').trim(),
    jmeno: s(d.jmeno).replace(/\s+/g, ' ').trim(),
    email: s(d.email).trim()
  };
  if (h.adresa.length < 8 || h.adresa.length > 600 || !/^https?:\/\/\S+$/i.test(h.adresa)) return null;
  if (!h.popis || h.popis.length > 4000) return null;
  if (h.jmeno.length > 120 || h.email.length > 160) return null;
  if (h.email && !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(h.email)) return null;
  if (d.vira !== true) return null;
  return h;
}

// ---------- Turnstile ----------
async function overTurnstile(f, token, ip) {
  const tajemstvi = process.env.TURNSTILE_SECRET;
  if (!tajemstvi || !token || typeof token !== 'string' || token.length > 4096) return false;
  const telo = new URLSearchParams({ secret: tajemstvi, response: token });
  if (ip) telo.set('remoteip', ip);
  const r = await f('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: telo });
  if (!r.ok) return false;
  const j = await r.json();
  return !!(j && j.success === true && HOSTITELE.includes(String(j.hostname || '')));
}

// ---------- přístup servisního účtu (stejně jako paddle-webhook.js) ----------
let tokenPamet = { token: '', do: 0 };
const b64u = b => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
async function token(f) {
  if (tokenPamet.token && tokenPamet.do > Date.now() + 60000) return tokenPamet.token;
  let sa;
  try { sa = JSON.parse(process.env.FIREBASE_SA_JSON || ''); } catch (e) { sa = null; }
  if (!sa || !sa.client_email || !sa.private_key) throw new Error('chybi FIREBASE_SA_JSON');
  const ted = Math.floor(Date.now() / 1000);
  const hl = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const obsah = b64u(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: ted, exp: ted + 3600 }));
  const podpis = b64u(crypto.createSign('RSA-SHA256').update(hl + '.' + obsah).sign(sa.private_key));
  const r = await f('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + hl + '.' + obsah + '.' + podpis
  });
  if (!r.ok) throw new Error('token ' + r.status);
  const j = await r.json();
  tokenPamet = { token: j.access_token, do: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
  return tokenPamet.token;
}

async function zapis(f, h) {
  const id = crypto.randomBytes(15).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 20);
  const nazev = KOREN + '/hlaseni/' + id;
  const fields = {};
  for (const k of ['adresa', 'duvod', 'popis', 'jmeno', 'email']) fields[k] = { stringValue: h[k] };
  fields.vira = { booleanValue: true };
  const r = await f(FS + ':commit', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + await token(f), 'Content-Type': 'application/json' },
    body: JSON.stringify({ writes: [{
      update: { name: nazev, fields },
      currentDocument: { exists: false },
      updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }]
    }] })
  });
  if (!r.ok) throw new Error('zapis ' + r.status);
  return id;
}

exports.handler = async (event, _ctx, f = globalThis.fetch) => {
  if (event.httpMethod !== 'POST') return odpoved(405, { error: 'method_not_allowed' });
  if (!process.env.TURNSTILE_SECRET || !process.env.FIREBASE_SA_JSON) return odpoved(503, { error: 'not_configured' });
  const h = event.headers || {};
  const puvod = String(h.origin || h.Origin || '');
  if (puvod && !HOSTITELE.some(x => puvod === 'https://' + x)) return odpoved(403, { error: 'origin' });
  if (String(event.body || '').length > 16000) return odpoved(413, { error: 'too_large' });
  let d;
  try { d = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : String(event.body || '')); } catch (e) { return odpoved(400, { error: 'bad_json' }); }
  const hlaseni = zkontroluj(d);
  if (!hlaseni) return odpoved(400, { error: 'invalid' });
  const ip = String(h['x-nf-client-connection-ip'] || h['cf-connecting-ip'] || '').slice(0, 64);
  try {
    if (!(await overTurnstile(f, d.turnstile, ip))) return odpoved(403, { error: 'turnstile' });
    const id = await zapis(f, hlaseni);
    console.log('hlaseni prijato', id);
    return odpoved(200, { ok: true });
  } catch (e) {
    console.error('hlaseni CHYBA', e.message);
    return odpoved(500, { error: 'server' });
  }
};
exports._test = { zkontroluj, overTurnstile, zapis, nulujToken: () => { tokenPamet = { token: '', do: 0 }; } };
