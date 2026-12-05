/* nothings.me – příjem plateb z Paddle (Paddle Billing, webhook)

   Paddle pošle po každé změně (nové předplatné, obnovení, zrušení, jednorázová
   platba) událost na /.netlify/functions/paddle-webhook. Funkce:
   1) ověří podpis (hlavička Paddle-Signature: ts=…;h1=HMAC-SHA256(ts:tělo)),
      starší než 5 minut odmítne,
   2) z custom_data vezme jméno deníku a uid, které tam dala stránka s pokladnou,
      a ověří, že deník existuje a patří tomu uid,
   3) zapíše predplatne/{jmeno} ({ do, typ, updatedAt }, stejný tvar jako
      z administrace, podle něj pravidla Firestore pouští psaní)
      a platby/{jmeno} (údaje Paddle, jen pro server, klient je nevidí).

   Zapisuje se servisním účtem Google (pravidla Firestore se ho netýkají),
   proto pravidla nepotřebují žádnou změnu.

   Proměnné prostředí v Netlify (Site configuration → Environment variables):
     PADDLE_WEBHOOK_SECRET   tajný klíč cíle oznámení (pdl_ntfset_…)
     PADDLE_CENA_MESICNI     ID ceny pri_… měsíčního předplatného
     PADDLE_CENA_ROCNI       ID ceny pri_… ročního předplatného
     FIREBASE_SA_JSON        klíč servisního účtu (celý JSON) s rolí Cloud Datastore User
     FIREBASE_PROJECT_ID     nepovinné, výchozí nothings-me

   Pravidla:
   - Předplatné platí do konce zaplaceného období + 3 dny (Paddle mezitím zkouší
     neúspěšnou platbu znovu).
   - Zrušené předplatné: 14 dní ochranné lhůty od zrušení (ceník).
   - Jednorázová platba se nenabízí (jen Free, měsíčně, ročně). Doživotní deník
     (nastavený ručně v administraci) žádná událost předplatného nezkrátí.
   - Starší událost, než jaká už je zapsaná, se přeskočí (Paddle neručí za pořadí).
   - Deník, který mezitím patří někomu jinému (smazán a založen znovu), se nezmění. */

const crypto = require('node:crypto');

const PROJEKT = process.env.FIREBASE_PROJECT_ID || 'nothings-me';
const FS = 'https://firestore.googleapis.com/v1/projects/' + PROJEKT + '/databases/(default)/documents';
const KOREN = 'projects/' + PROJEKT + '/databases/(default)/documents';
const TVAR = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;
const DEN = 24 * 3600 * 1000;
const NAVIC_PO_OBDOBI = 3 * DEN;
const OCHRANNA_LHUTA = 14 * DEN;
const STARI_PODPISU_S = 300;

const odpoved = (statusCode, data) => ({ statusCode, headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(data) });

// ---------- podpis ----------
function overPodpis(hlavicka, telo, tajemstvi, ted) {
  if (!hlavicka || !tajemstvi) return false;
  let ts = '', h1 = [];
  String(hlavicka).split(';').forEach(cast => {
    const i = cast.indexOf('='); if (i < 0) return;
    const k = cast.slice(0, i).trim(), v = cast.slice(i + 1).trim();
    if (k === 'ts') ts = v; else if (k === 'h1') h1.push(v);
  });
  if (!/^\d+$/.test(ts) || !h1.length) return false;
  if (Math.abs((ted || Date.now()) / 1000 - Number(ts)) > STARI_PODPISU_S) return false;
  const ocekavany = crypto.createHmac('sha256', tajemstvi).update(ts + ':' + telo).digest();
  return h1.some(h => /^[0-9a-f]{64}$/i.test(h) && crypto.timingSafeEqual(Buffer.from(h, 'hex'), ocekavany));
}

// ---------- přístup servisního účtu ----------
let tokenPamet = { token: '', do: 0 }, tokenCeka = null;
const b64u = b => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
function token(f) {
  if (tokenPamet.token && tokenPamet.do > Date.now() + 60000) return Promise.resolve(tokenPamet.token);
  // souběžná čtení si nevyžádají každé svůj token
  if (!tokenCeka) tokenCeka = novyToken(f).finally(() => { tokenCeka = null; });
  return tokenCeka;
}
async function novyToken(f) {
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

// ---------- Firestore REST ----------
function hodnota(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  return null;
}
async function cti(f, cesta) {
  const r = await f(FS + '/' + cesta, { headers: { Authorization: 'Bearer ' + await token(f) } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('cteni ' + cesta + ' ' + r.status);
  const d = await r.json(), o = {};
  for (const k in (d.fields || {})) o[k] = hodnota(d.fields[k]);
  return o;
}
function pole(o) {
  const f = {};
  for (const k in o) {
    const v = o[k];
    if (v === null || v === undefined) continue;
    if (v instanceof Date) f[k] = { timestampValue: v.toISOString() };
    else if (typeof v === 'number') f[k] = Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    else if (typeof v === 'boolean') f[k] = { booleanValue: v };
    else f[k] = { stringValue: String(v) };
  }
  return f;
}
async function zapis(f, zapisy) {
  const r = await f(FS + ':commit', {
    method: 'POST', headers: { Authorization: 'Bearer ' + await token(f), 'Content-Type': 'application/json' },
    body: JSON.stringify({ writes: zapisy.map(z => ({ update: { name: KOREN + '/' + z.cesta, fields: pole(z.data) } })) })
  });
  if (!r.ok) throw new Error('zapis ' + r.status);
}

// ---------- výpočet ----------
function typZCeny(idCeny) {
  if (!idCeny) return '';
  if (idCeny === process.env.PADDLE_CENA_MESICNI) return 'mesicni';
  if (idCeny === process.env.PADDLE_CENA_ROCNI) return 'rocni';
  return '';
}
function cenaZ(data) {
  const p = (data.items || [])[0];
  return (p && (p.price && p.price.id || p.price_id)) || '';
}
// Vrátí { do: Date, typ, stav } nebo null (událost nic nemění).
function spocitej(udalost, data, ted) {
  const typ = typZCeny(cenaZ(data));
  if (!typ) return null;
  // jen předplatné (měsíčně, ročně); transakce se řeší přes události subscription.*
  if (!/^subscription\./.test(udalost)) return null;
  const stav = String(data.status || '');
  if (stav === 'canceled') {
    const od = Date.parse(data.canceled_at || '') || ted;
    return { do: new Date(od + OCHRANNA_LHUTA), typ, stav };
  }
  if (stav === 'paused') return { do: new Date(ted + OCHRANNA_LHUTA), typ, stav };
  const konec = data.current_billing_period && Date.parse(data.current_billing_period.ends_at || '');
  if ((stav === 'active' || stav === 'trialing' || stav === 'past_due') && konec) return { do: new Date(konec + NAVIC_PO_OBDOBI), typ, stav };
  return null;
}

// ---------- obsluha ----------
async function zpracuj(udalostCela, f, ted) {
  const udalost = String(udalostCela.event_type || '');
  const data = udalostCela.data || {};
  const cd = data.custom_data || {};
  const jmeno = String(cd.jmeno || ''), uid = String(cd.uid || '');
  if (!TVAR.test(jmeno) || !/^[A-Za-z0-9]{10,128}$/.test(uid)) return { stav: 'preskoceno', proc: 'bez deniku v custom_data' };
  const novy = spocitej(udalost, data, ted);
  if (!novy) return { stav: 'preskoceno', proc: 'udalost nic nemeni' };
  const kdy = String(udalostCela.occurred_at || '');

  const [denik, predplatne, platby] = await Promise.all([cti(f, 'denik/' + jmeno), cti(f, 'predplatne/' + jmeno), cti(f, 'platby/' + jmeno)]);
  if (!denik || denik.uid !== uid) return { stav: 'preskoceno', proc: 'denik neexistuje nebo patri jinemu uctu' };
  if (platby && platby.uid && platby.uid !== uid) return { stav: 'preskoceno', proc: 'platby patri jinemu uctu' };
  if (platby && platby.posledni && kdy && kdy < platby.posledni) return { stav: 'preskoceno', proc: 'starsi udalost' };
  if (predplatne && predplatne.typ === 'dozivotni' && novy.typ !== 'dozivotni') return { stav: 'preskoceno', proc: 'denik je dozivotni' };

  await zapis(f, [
    { cesta: 'predplatne/' + jmeno, data: { do: novy.do, typ: novy.typ, updatedAt: ted } },
    { cesta: 'platby/' + jmeno, data: {
      uid, zdroj: 'paddle', typ: novy.typ, stav: novy.stav, do: novy.do,
      zakaznik: data.customer_id || (platby && platby.zakaznik) || '',
      predplatne: data.subscription_id || (/^subscription\./.test(udalost) ? data.id : '') || (platby && platby.predplatne) || '',
      transakce: /^transaction\./.test(udalost) ? data.id : (platby && platby.transakce) || '',
      udalost: udalostCela.event_id || '', posledni: kdy || (platby && platby.posledni) || '', updatedAt: ted
    } }
  ]);
  return { stav: 'zapsano', jmeno, typ: novy.typ, do: novy.do.toISOString() };
}

exports.handler = async (event, _ctx, f = globalThis.fetch, ted = Date.now()) => {
  if (event.httpMethod !== 'POST') return odpoved(405, { error: 'method_not_allowed' });
  const telo = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : String(event.body || '');
  const h = event.headers || {};
  const podpis = h['paddle-signature'] || h['Paddle-Signature'] || '';
  if (!overPodpis(podpis, telo, process.env.PADDLE_WEBHOOK_SECRET, ted)) return odpoved(401, { error: 'bad_signature' });
  let udalost;
  try { udalost = JSON.parse(telo); } catch (e) { return odpoved(400, { error: 'bad_json' }); }
  try {
    const v = await zpracuj(udalost, f, ted);
    console.log('paddle', udalost.event_type, udalost.event_id, JSON.stringify(v));
    return odpoved(200, { ok: true, stav: v.stav, proc: v.proc || undefined });
  } catch (e) {
    // 500 = Paddle to zkusí znovu
    console.error('paddle CHYBA', udalost && udalost.event_type, udalost && udalost.event_id, e.message);
    return odpoved(500, { error: 'server' });
  }
};
exports._test = { overPodpis, spocitej, zpracuj, nulujToken: () => { tokenPamet = { token: '', do: 0 }; tokenCeka = null; } };
