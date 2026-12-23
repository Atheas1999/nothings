/* nothings.me – e-mail majiteli služby o novém deníku (me744, položka B029).

   Stránka /start zavolá tuhle funkci hned po založení deníku. Funkce ověří přihlášení
   (ID token Firebase), přečte servisním účtem denik/<jmeno> a ucty/<uid>, zkontroluje,
   že deník patří tomu, kdo volá, a že účet vznikl před chvílí, a pošle přes Resend
   jeden e-mail na adresu KOMU. Pojistka: dokument upozorneni/<jmeno> (zapisuje jen
   servisní účet, pravidla ho klientům nepouští); druhé volání už nic nepošle.

   POST JSON { jmeno }, hlavička Authorization: Bearer <ID token Firebase>
   Odpovědi: 200 {ok:true, posláno:true|false}, 400 špatný vstup, 401 špatný token,
   403 cizí původ nebo cizí deník, 404 deník není, 503 nenastaveno.
   Selhání nikdy nezastaví založení deníku: stránka na odpověď nečeká.

   V e-mailu je jméno deníku, adresa, kdy vznikl a jak se člověk přihlásil. Jeho
   e-mailová adresa se neposílá; je v /admin.

   Proměnné prostředí v Netlify: FIREBASE_SA_JSON, RESEND_API_KEY (jako u posli-odkaz). */

const { _overIdToken: overIdToken } = require('./predani.js');
const { _token: token } = require('./posli-odkaz.js');

const PROJEKT = process.env.FIREBASE_PROJECT_ID || 'nothings-me';
const FS = 'https://firestore.googleapis.com/v1/projects/' + PROJEKT + '/databases/(default)/documents';
const PUVODY = ['https://nothings.me', 'https://www.nothings.me'];
const HOSTY = ['nothings.me', 'www.nothings.me'];
const KOMU = 'admin@example.com';
const TVAR = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;
const CERSTVY_MS = 20 * 60 * 1000;

const odpoved = (statusCode, data, puvod) => ({
  statusCode,
  headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    puvod ? { 'Access-Control-Allow-Origin': puvod, Vary: 'Origin' } : {}),
  body: JSON.stringify(data)
});

const pole = (d, k) => ((d && d.fields) || {})[k] || {};
const cas = v => v.timestampValue ? Date.parse(v.timestampValue) : v.integerValue ? Number(v.integerValue) : v.doubleValue ? Number(v.doubleValue) : 0;

async function cti(f, cesta) {
  const r = await f(FS + '/' + cesta, { headers: { Authorization: 'Bearer ' + await token(f) } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('cteni ' + r.status);
  return r.json();
}

// The marker is written only if it is not there yet (currentDocument.exists=false): one journal, one e-mail.
async function oznac(f, jmeno, ted) {
  const r = await f(FS + '/upozorneni/' + jmeno + '?currentDocument.exists=false', {
    method: 'PATCH', headers: { Authorization: 'Bearer ' + await token(f), 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { kdy: { integerValue: String(ted) } } })
  });
  if (r.status === 400 || r.status === 409 || r.status === 412) return false;
  if (!r.ok) throw new Error('znacka ' + r.status);
  return true;
}

function sablona(jmeno, kdy, jak) {
  const adresa = 'https://' + jmeno + '.nothings.me';
  const datum = new Date(kdy).toLocaleString('en-GB', { timeZone: 'Europe/Prague', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const text = 'New journal: ' + jmeno + '\n\n' + adresa + '\n' + datum + ' (Prague)\nSigned in with ' + jak + '\n\nhttps://nothings.me/admin\n';
  const html = '<!doctype html><html><body style="margin:0;background:#f7f4ee"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f7f4ee"><tr><td align="center" style="padding:40px 16px">'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px">'
    + '<tr><td style="padding:0 4px 16px;font-family:Georgia,serif;font-size:26px;line-height:1.25;color:#2b2520">New journal: ' + jmeno + '</td></tr>'
    + '<tr><td style="padding:0 4px 10px;font-family:Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#3a332c"><a href="' + adresa + '" style="color:#8a5a34">' + adresa + '</a></td></tr>'
    + '<tr><td style="padding:0 4px 10px;font-family:Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#3a332c">' + datum + ' (Prague)<br>Signed in with ' + jak + '</td></tr>'
    + '<tr><td style="padding:22px 4px 0;font-family:\'Courier New\',monospace;font-size:12px;line-height:1.7;color:#9a8c78"><a href="https://nothings.me/admin" style="color:#9a8c78">nothings.me/admin</a></td></tr>'
    + '</table></td></tr></table></body></html>';
  return { predmet: 'New journal: ' + jmeno, html, text };
}

async function posli(f, jmeno, kdy, jak) {
  const s = sablona(jmeno, kdy, jak);
  const r = await f('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: 'nothings.me <noreply@nothings.me>', to: [KOMU], subject: s.predmet, html: s.html, text: s.text })
  });
  if (!r.ok) throw new Error('resend ' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 200));
}

exports.handler = async (event, _ctx, f = globalThis.fetch, ted = Date.now()) => {
  const h = event.headers || {};
  const puvod = String(h.origin || h.Origin || '');
  const smi = PUVODY.includes(puvod) ? puvod : '';
  if (event.httpMethod !== 'POST') return odpoved(405, { error: 'method_not_allowed' });
  if (!smi) return odpoved(403, { error: 'origin' });
  const host = String(h['x-forwarded-host'] || h['X-Forwarded-Host'] || h.host || h.Host || '').toLowerCase().split(':')[0];
  if (host && !HOSTY.includes(host)) return odpoved(403, { error: 'host' }, smi);
  if (!process.env.RESEND_API_KEY || !process.env.FIREBASE_SA_JSON) return odpoved(503, { error: 'not_configured' }, smi);
  if (String(event.body || '').length > 500) return odpoved(413, { error: 'too_large' }, smi);
  let d;
  try { d = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : String(event.body || '')); } catch (e) { return odpoved(400, { error: 'bad_json' }, smi); }
  const jmeno = d && typeof d.jmeno === 'string' ? d.jmeno.trim().toLowerCase() : '';
  if (!TVAR.test(jmeno)) return odpoved(400, { error: 'jmeno' }, smi);
  const auth = String(h.authorization || h.Authorization || '');
  const tok = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  // overeny: false, a journal can be founded by a Google account whose token has no email_verified; the journal document is the proof
  const kdo = await overIdToken(tok, f, ted, { overeny: false });
  if (!kdo) return odpoved(401, { error: 'token' }, smi);
  try {
    const denik = await cti(f, 'denik/' + jmeno);
    if (!denik) return odpoved(404, { error: 'denik' }, smi);
    if (pole(denik, 'uid').stringValue !== kdo.sub) return odpoved(403, { error: 'cizi' }, smi);
    const ucet = await cti(f, 'ucty/' + kdo.sub);
    const vznik = ucet ? cas(pole(ucet, 'createdAt')) : 0;
    if (!vznik || Math.abs(ted - vznik) > CERSTVY_MS) return odpoved(200, { ok: true, poslano: false, duvod: 'stary' }, smi);
    if (!(await oznac(f, jmeno, ted))) return odpoved(200, { ok: true, poslano: false, duvod: 'uz' }, smi);
    const jak = ((kdo.firebase || {}).sign_in_provider || 'unknown').replace('.com', '');
    await posli(f, jmeno, vznik, jak);
    return odpoved(200, { ok: true, poslano: true }, smi);
  } catch (e) {
    return odpoved(500, { error: 'chyba', detail: String(e && e.message || e).slice(0, 120) }, smi);
  }
};

exports._test = { sablona };
