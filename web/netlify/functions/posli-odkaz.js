/* nothings.me – vlastní e-maily k přihlášení (me564).

   Firebase posílá své e-maily (odkaz k přihlášení, potvrzení e-mailu, nové heslo)
   s textem, který se nedá změnit, a Gmail je kvůli němu často dává do spamu.
   Tahle funkce si odkaz nechá vytvořit od Firebase (Identity Toolkit, servisní účet
   s rolí Firebase Authentication Admin), sestaví z něj odkaz na nothings.me a pošle
   vlastní e-mail přes Resend.

   POST JSON { typ, email?, stranka?, blog? }
     typ 'prihlaseni'  odkaz k přihlášení bez hesla (EMAIL_SIGNIN), email povinný
     typ 'heslo'       odkaz na nové heslo (PASSWORD_RESET), email povinný;
                       neexistující účet se neprozradí (odpověď je stejná)
     typ 'overeni'     potvrzení e-mailu přihlášeného účtu (VERIFY_EMAIL);
                       hlavička Authorization: Bearer <ID token Firebase>
   Odpovědi: 200 {ok:true}, 400 špatný vstup, 401 špatný token, 403 cizí původ,
   429 moc e-mailů, 503 nenastaveno (stránka pak použije e-mail od Firebase).

   Brzdy (dokumenty limity-emailu/*, zapisuje jen servisní účet, pravidla je
   klientům nepouští): na jednu adresu 5 e-mailů za hodinu a 10 za den, z jedné IP
   15 za hodinu, celkem 90 za den (Resend zdarma dovolí 100 denně). me587: zápis
   počítadla s podmínkou (souběžné požadavky neprojdou), vyčerpaný denní strop vrací
   503 (stránka pošle e-mail přes Firebase), volat jde jen přímo na nothings.me.

   Proměnné prostředí v Netlify:
     FIREBASE_SA_JSON    klíč servisního účtu (stejný jako u ostatních funkcí)
     RESEND_API_KEY      klíč z Resendu (jen odesílání, doména nothings.me)
     FIREBASE_API_KEY    nepovinné, výchozí veřejný klíč webu (js/config.js) */

const crypto = require('node:crypto');
const { _overIdToken: overIdToken } = require('./predani.js');

const PROJEKT = process.env.FIREBASE_PROJECT_ID || 'nothings-me';
const API_KLIC = process.env.FIREBASE_API_KEY || 'AIzaSyCYWZy-dUQJ_Y4WvMr68QFAjr4tJ2ivMuU';
const FS = 'https://firestore.googleapis.com/v1/projects/' + PROJEKT + '/databases/(default)/documents';
const IDT = 'https://identitytoolkit.googleapis.com/v1/projects/' + PROJEKT + '/accounts:sendOobCode';
const WEB = 'https://nothings.me';
const PUVODY = ['https://nothings.me', 'https://www.nothings.me'];
const TVAR_EMAILU = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;
const HODINA = 3600 * 1000;
const LIMIT_EMAIL = 5, LIMIT_IP = 15, LIMIT_DEN = 90;
const LIMIT_EMAIL_DEN = 10; // me587: one address at most 10 e-mails a day
// me587: only nothings.me itself. Through a journal's address the request comes via the
// Cloudflare Worker (X-Forwarded-Host = jmeno.nothings.me) and Netlify would see Cloudflare's IP.
const HOSTY = ['nothings.me', 'www.nothings.me'];

const odpoved = (statusCode, data, puvod) => ({
  statusCode,
  headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
    puvod ? { 'Access-Control-Allow-Origin': puvod, Vary: 'Origin' } : {}),
  body: JSON.stringify(data)
});

// ---------- přístup servisního účtu ----------
let tokenPamet = { token: '', do: 0 };
const b64u = b => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
async function token(f) {
  if (tokenPamet.token && tokenPamet.do > Date.now() + 60000) return tokenPamet.token;
  let sa;
  try { sa = JSON.parse(process.env.FIREBASE_SA_JSON || ''); } catch (e) { sa = null; }
  if (!sa || !sa.client_email || !sa.private_key) throw new Error('chybi FIREBASE_SA_JSON');
  const ted = Math.floor(Date.now() / 1000);
  const hl = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const obsah = b64u(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/cloud-platform', aud: 'https://oauth2.googleapis.com/token', iat: ted, exp: ted + 3600 }));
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

// ---------- brzdy ----------
const hash = s => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 32);
// me587: the counter is written only if nobody changed it since it was read
// (currentDocument precondition). Before, several requests at once all read the same
// state and all got through. A conflict means: read again (at most 5 times), then refuse.
async function zapocitej(f, id, limit, okno, ted) {
  const cesta = FS + '/limity-emailu/' + id;
  for (let pokus = 0; pokus < 5; pokus++) {
    const H = { Authorization: 'Bearer ' + await token(f) };
    const r = await f(cesta, { headers: H });
    let casy = [], zmeneno = '';
    if (r.ok) {
      const d = await r.json();
      zmeneno = String(d.updateTime || '');
      const v = (((d.fields || {}).casy || {}).arrayValue || {}).values || [];
      casy = v.map(x => Number(x.integerValue)).filter(n => n > ted - okno);
    } else if (r.status !== 404) throw new Error('limit cteni ' + r.status);
    if (casy.length >= limit) return false;
    casy.push(ted);
    const podminka = zmeneno ? '&currentDocument.updateTime=' + encodeURIComponent(zmeneno) : '&currentDocument.exists=false';
    // vyprsi: for a TTL policy in Firestore (old counters can then disappear on their own)
    const w = await f(cesta + '?updateMask.fieldPaths=casy&updateMask.fieldPaths=vyprsi' + podminka, {
      method: 'PATCH', headers: Object.assign({ 'Content-Type': 'application/json' }, H),
      body: JSON.stringify({ fields: {
        casy: { arrayValue: { values: casy.slice(-(limit + 5)).map(n => ({ integerValue: String(n) })) } },
        vyprsi: { timestampValue: new Date(ted + Math.max(okno, 24 * HODINA) + 24 * HODINA).toISOString() }
      } })
    });
    if (w.ok) return true;
    const telo = await w.text().catch(() => '');
    // FAILED_PRECONDITION (changed meanwhile) or ALREADY_EXISTS (created meanwhile): try again
    if (!(w.status === 409 || w.status === 412 || /FAILED_PRECONDITION|ALREADY_EXISTS|ABORTED/.test(telo))) throw new Error('limit zapis ' + w.status);
  }
  return false;
}

// ---------- odkaz od Firebase ----------
async function vytvorOdkaz(f, requestType, email, continueUrl) {
  const telo = { requestType, email, returnOobLink: true, continueUrl };
  if (requestType === 'EMAIL_SIGNIN') telo.canHandleCodeInApp = true;
  const r = await f(IDT, { method: 'POST', headers: { Authorization: 'Bearer ' + await token(f), 'Content-Type': 'application/json' }, body: JSON.stringify(telo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const zprava = String((j.error && j.error.message) || r.status);
    if (/EMAIL_NOT_FOUND|USER_NOT_FOUND/.test(zprava)) return null;
    throw new Error('oob ' + zprava);
  }
  let kod = j.oobCode || '';
  if (!kod && j.oobLink) { try { kod = new URL(j.oobLink).searchParams.get('oobCode') || ''; } catch (e) { kod = ''; } }
  if (!kod) throw new Error('oob bez kodu');
  return kod;
}

// ---------- e-mail ----------
// me565: „nothings&zwnj;.me“, ať z názvu Gmail nedělá modrý odkaz.
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const TEXTY = {
  prihlaseni: { predmet: 'Your sign-in link for nothings', nadpis: 'Here is your link',
    uvod: 'Click the button to sign in to nothings. The link works only once.', tlacitko: 'Sign in to nothings',
    pozn: 'Did not ask for this? Then just ignore this e-mail. Nobody can sign in without the link.' },
  overeni: { predmet: 'Confirm your e-mail for nothings', nadpis: 'One small step',
    uvod: 'Confirm this is your e-mail and you can choose the address of your journal. You only do this once.', tlacitko: 'Confirm my e-mail',
    pozn: 'Did not sign up for nothings? Then just ignore this e-mail.' },
  heslo: { predmet: 'Choose a new password for nothings', nadpis: 'A new password',
    uvod: 'Click the button and choose a new password for nothings. The link works only once.', tlacitko: 'Choose a new password',
    pozn: 'Did not ask for this? Then just ignore this e-mail. Your password stays as it is.' }
};
function sablona(typ, odkaz) {
  const t = TEXTY[typ];
  const html = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + esc(t.predmet) + '</title></head>'
    + '<body style="margin:0;padding:0;background:#fdfbf6;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif;color:#3a2f24">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fdfbf6"><tr><td align="center" style="padding:36px 20px 40px">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:460px">'
    + '<tr><td style="padding:0 0 28px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>'
    + '<td style="vertical-align:middle;padding-right:10px"><img src="' + WEB + '/apple-m-180.png" width="26" height="26" alt="" style="display:block;border:0;border-radius:6px"></td>'
    + '<td style="vertical-align:middle;font-family:Georgia,\'Times New Roman\',serif;font-size:19px;color:#3a2f24">nothings&zwnj;.me</td>'
    + '</tr></table></td></tr>'
    + '<tr><td style="background:#fffdf9;border:1px solid #ede6d8;border-radius:16px;padding:34px 32px 30px">'
    + '<h1 style="margin:0 0 14px;font-family:Georgia,\'Times New Roman\',serif;font-weight:normal;font-size:28px;line-height:1.2;color:#3a2f24">' + esc(t.nadpis) + '</h1>'
    + '<p style="margin:0 0 26px;font-size:16px;line-height:1.65;color:#4f4336">' + esc(t.uvod) + '</p>'
    + '<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:10px;background:#7a5230">'
    + '<a href="' + esc(odkaz) + '" style="display:inline-block;padding:14px 26px;font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px">' + esc(t.tlacitko) + '</a>'
    + '</td></tr></table>'
    + '<p style="margin:22px 0 0;font-size:13px;line-height:1.6;color:#8a7a63">If the button does not work, copy this address into your browser:<br><a href="' + esc(odkaz) + '" style="color:#7a5230;word-break:break-all">' + esc(odkaz) + '</a></p>'
    + '<p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#8a7a63">' + esc(t.pozn) + '</p>'
    + '</td></tr>'
    + '<tr><td style="padding:22px 4px 0;font-family:\'Courier New\',monospace;font-size:12px;line-height:1.7;color:#9a8c78">nothings&zwnj;.me, a quiet personal journal<br>Questions? Just reply, it goes to info@nothings.me</td></tr>'
    + '</table></td></tr></table></body></html>';
  const text = t.nadpis + '\n\n' + t.uvod + '\n\n' + t.tlacitko + ':\n' + odkaz + '\n\n' + t.pozn + '\n\n-- \nnothings.me, a quiet personal journal\nQuestions? Just reply, it goes to info@nothings.me\n';
  return { predmet: t.predmet, html, text };
}
async function posli(f, komu, typ, odkaz) {
  const s = sablona(typ, odkaz);
  const r = await f('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: 'nothings.me <noreply@nothings.me>', to: [komu], reply_to: 'info@nothings.me', subject: s.predmet, html: s.html, text: s.text })
  });
  if (!r.ok) throw new Error('resend ' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 200));
}

// Odkaz na nothings.me: stránka /start nebo /signin ho zpracuje sama (start.html).
function odkazNaWeb(typ, kod, stranka, blog) {
  const s = stranka === 'start' ? 'start' : 'signin';
  const b = blog ? '&blog' : '';
  if (typ === 'prihlaseni') return WEB + '/' + s + '?mode=signIn&oobCode=' + encodeURIComponent(kod) + '&apiKey=' + encodeURIComponent(API_KLIC) + '&lang=en' + b;
  if (typ === 'overeni') return WEB + '/' + s + '?mode=verifyEmail&oobCode=' + encodeURIComponent(kod) + b;
  return WEB + '/signin?mode=resetPassword&oobCode=' + encodeURIComponent(kod);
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
  if (String(event.body || '').length > 2000) return odpoved(413, { error: 'too_large' }, smi);
  let d;
  try { d = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : String(event.body || '')); } catch (e) { return odpoved(400, { error: 'bad_json' }, smi); }
  const typ = d && d.typ;
  if (!TEXTY[typ]) return odpoved(400, { error: 'typ' }, smi);
  const stranka = d.stranka === 'start' ? 'start' : 'signin';
  const blog = d.blog === true;
  let email = '';
  try {
    if (typ === 'overeni') {
      const m = /^Bearer ([A-Za-z0-9_\-.]+)$/.exec(String(h.authorization || h.Authorization || ''));
      const obsah = m ? await overIdToken(m[1], f, ted, { overeny: false }) : null;
      if (!obsah || !obsah.email) return odpoved(401, { error: 'bad_token' }, smi);
      if (obsah.email_verified === true) return odpoved(200, { ok: true, uz: true }, smi);
      email = String(obsah.email);
    } else {
      email = String((d && d.email) || '').trim();
      if (email.length > 160 || !TVAR_EMAILU.test(email)) return odpoved(400, { error: 'email' }, smi);
    }
    const ip = String(h['x-nf-client-connection-ip'] || h['cf-connecting-ip'] || '').slice(0, 64);
    const den = new Date(ted).toISOString().slice(0, 10).replace(/-/g, '');
    const klicEmailu = hash(email.toLowerCase());
    if (!(await zapocitej(f, 'e_' + klicEmailu, LIMIT_EMAIL, HODINA, ted))) return odpoved(429, { error: 'too_many' }, smi);
    if (!(await zapocitej(f, 'ed_' + klicEmailu, LIMIT_EMAIL_DEN, 24 * HODINA, ted))) return odpoved(429, { error: 'too_many' }, smi);
    if (ip && !(await zapocitej(f, 'ip_' + hash(ip), LIMIT_IP, HODINA, ted))) return odpoved(429, { error: 'too_many' }, smi);
    // me587: our own daily cap used up (maybe on purpose): 503, so the page sends the
    // e-mail through Firebase instead of leaving everybody without sign-in links for the day.
    if (!(await zapocitej(f, 'den_' + den, LIMIT_DEN, 2 * 24 * HODINA, ted))) return odpoved(503, { error: 'quota' }, smi);
    const druh = typ === 'prihlaseni' ? 'EMAIL_SIGNIN' : typ === 'overeni' ? 'VERIFY_EMAIL' : 'PASSWORD_RESET';
    const kod = await vytvorOdkaz(f, druh, email, WEB + '/' + stranka);
    if (!kod) return odpoved(200, { ok: true }, smi); // účet neexistuje (nové heslo): neprozrazujeme
    await posli(f, email, typ, odkazNaWeb(typ, kod, stranka, blog));
    console.log('posli-odkaz', typ, 'odeslano');
    return odpoved(200, { ok: true }, smi);
  } catch (e) {
    console.error('posli-odkaz CHYBA', typ, e && e.message);
    return odpoved(503, { error: 'server' }, smi);
  }
};
exports._test = { sablona, odkazNaWeb, nulujToken: () => { tokenPamet = { token: '', do: 0 }; } };
// me587: article.js uses the same service-account access for its daily cap
exports._token = token;
