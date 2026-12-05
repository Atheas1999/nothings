// me285: webhook Paddle zapisuje předplatné deníku.
const path = require('path'), crypto = require('crypto');
const ME = process.env.ME_DIR;
let spatne = 0;
const ok = (c, m) => { console.log((c ? 'ok    ' : 'ŠPATNĚ ') + m); if (!c) spatne++; };
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
Object.assign(process.env, {
  PADDLE_WEBHOOK_SECRET: 'pdl_ntfset_test', PADDLE_CENA_MESICNI: 'pri_mes', PADDLE_CENA_ROCNI: 'pri_rok',
  FIREBASE_SA_JSON: JSON.stringify({ client_email: 'web@nothings-me.iam.gserviceaccount.com', private_key: privateKey })
});
const W = require(path.join(ME, 'netlify/functions/paddle-webhook.js'));
const TED = Date.parse('2026-12-01T10:00:00Z');
const UID = 'AbCdEf1234567890';
const KOREN = 'https://firestore.googleapis.com/v1/projects/nothings-me/databases/(default)/documents';
let db, zapisy, tokeny;
function reset() {
  db = { 'denik/anna': { uid: { stringValue: UID } } };
  zapisy = []; tokeny = 0; W._test.nulujToken();
}
const f = async (url, o = {}) => {
  const res = (st, d) => ({ ok: st < 300, status: st, json: async () => d });
  if (url === 'https://oauth2.googleapis.com/token') {
    tokeny++;
    const jwt = decodeURIComponent(o.body).split('assertion=')[1].split('.');
    const obsah = JSON.parse(Buffer.from(jwt[1], 'base64').toString());
    return obsah.scope === 'https://www.googleapis.com/auth/datastore' && jwt.length === 3 ? res(200, { access_token: 'TOK', expires_in: 3600 }) : res(400, {});
  }
  if ((o.headers || {}).Authorization !== 'Bearer TOK') return res(403, {});
  if (url === KOREN + ':commit') {
    const b = JSON.parse(o.body);
    b.writes.forEach(w => { const c = w.update.name.split('/documents/')[1]; db[c] = w.update.fields; zapisy.push(c); });
    return res(200, {});
  }
  const c = url.slice(KOREN.length + 1);
  return db[c] ? res(200, { fields: db[c] }) : res(404, {});
};
const podepis = (telo, ts = Math.floor(TED / 1000), tajne = 'pdl_ntfset_test') => 'ts=' + ts + ';h1=' + crypto.createHmac('sha256', tajne).update(ts + ':' + telo).digest('hex');
const posli = async (udalost, upravy = {}) => {
  const telo = JSON.stringify(udalost);
  return W.handler({ httpMethod: 'POST', body: upravy.body || telo, headers: { 'paddle-signature': upravy.podpis || podepis(telo) } }, {}, f, TED);
};
const sub = (stav, extra = {}) => Object.assign({ event_id: 'evt_' + Math.random(), event_type: 'subscription.updated', occurred_at: '2026-12-01T09:59:00Z',
  data: Object.assign({ id: 'sub_1', status: stav, customer_id: 'ctm_1', items: [{ price: { id: 'pri_rok' } }], custom_data: { jmeno: 'anna', uid: UID },
    current_billing_period: { starts_at: '2026-12-01T00:00:00Z', ends_at: '2027-12-01T00:00:00Z' } }, extra) }, {});
const ts = c => db[c] && db[c].do && db[c].do.timestampValue;
(async () => {
  reset();
  let r = await posli(sub('active'), { podpis: 'ts=1;h1=00' });
  ok(r.statusCode === 401 && zapisy.length === 0, 'Bez platného podpisu nic');
  const stary = sub('active'); r = await posli(stary, { podpis: podepis(JSON.stringify(stary), Math.floor(TED / 1000) - 600) });
  ok(r.statusCode === 401, 'Podpis starší než 5 minut odmítnut');
  const jiny = sub('active'); r = await posli(jiny, { podpis: podepis(JSON.stringify(jiny), undefined, 'jine') });
  ok(r.statusCode === 401, 'Podpis jiným klíčem odmítnut');
  ok((await W.handler({ httpMethod: 'GET', headers: {} }, {}, f, TED)).statusCode === 405, 'Jen POST');

  r = await posli(sub('active'));
  ok(r.statusCode === 200 && ts('predplatne/anna') === '2027-12-04T00:00:00.000Z', 'Roční předplatné: do konce období + 3 dny');
  ok(db['predplatne/anna'].typ.stringValue === 'rocni' && db['predplatne/anna'].updatedAt.integerValue === String(TED), 'Tvar jako z administrace (do, typ, updatedAt)');
  ok(Object.keys(db['predplatne/anna']).sort().join() === 'do,typ,updatedAt', 'V predplatne nic navíc');
  ok(db['platby/anna'].predplatne.stringValue === 'sub_1' && db['platby/anna'].zakaznik.stringValue === 'ctm_1' && db['platby/anna'].uid.stringValue === UID, 'Údaje Paddle v platby/anna');
  ok(tokeny === 1, 'Přístup servisním účtem (JWT, rozsah datastore)');

  r = await posli(sub('active', {}), {}); // stejné období znovu
  r = await posli(Object.assign(sub('canceled', { canceled_at: '2026-12-01T09:00:00Z', current_billing_period: null }), { occurred_at: '2026-12-01T09:00:00Z' }));
  ok(ts('predplatne/anna') === '2027-12-04T00:00:00.000Z', 'Starší událost (podle occurred_at) se přeskočí');
  r = await posli(Object.assign(sub('canceled', { canceled_at: '2026-12-01T10:00:00Z', current_billing_period: null }), { occurred_at: '2026-12-01T10:00:00Z', event_type: 'subscription.canceled' }));
  ok(ts('predplatne/anna') === '2026-12-15T10:00:00.000Z' && db['platby/anna'].stav.stringValue === 'canceled', 'Zrušení: 14 dní ochranné lhůty');

  reset();
  r = await posli(sub('active', { items: [{ price: { id: 'pri_mes' } }], current_billing_period: { ends_at: '2027-01-01T00:00:00Z' } }));
  ok(db['predplatne/anna'].typ.stringValue === 'mesicni' && ts('predplatne/anna') === '2027-01-04T00:00:00.000Z', 'Měsíční předplatné');
  r = await posli(sub('past_due', { items: [{ price: { id: 'pri_mes' } }], current_billing_period: { ends_at: '2027-01-01T00:00:00Z' } }));
  ok(ts('predplatne/anna') === '2027-01-04T00:00:00.000Z', 'Nezaplacené obnovení: platí do konce období + 3 dny');

  reset();
  const jednou = { event_id: 'evt_j', event_type: 'transaction.completed', occurred_at: '2026-12-01T09:59:00Z', data: { id: 'txn_1', status: 'completed', customer_id: 'ctm_2', items: [{ price: { id: 'pri_jed' } }], custom_data: { jmeno: 'anna', uid: UID } } };
  zapisy = [];
  r = await posli(jednou);
  ok(r.statusCode === 200 && zapisy.length === 0, 'Jednorázová platba se nenabízí, nic se nezapíše');
  db['predplatne/anna'] = { typ: { stringValue: 'dozivotni' }, do: { timestampValue: '2100-01-01T00:00:00Z' } };
  zapisy = [];
  r = await posli(Object.assign(sub('canceled', { canceled_at: '2026-12-01T10:00:00Z' }), { occurred_at: '2026-12-01T10:00:00Z' }));
  ok(zapisy.length === 0 && db['predplatne/anna'].typ.stringValue === 'dozivotni', 'Doživotní deník předplatné nezkrátí');
  zapisy = [];
  r = await posli({ event_type: 'transaction.completed', occurred_at: '2026-12-01T10:00:00Z', data: { id: 'txn_2', subscription_id: 'sub_1', items: [{ price: { id: 'pri_rok' } }], custom_data: { jmeno: 'anna', uid: UID } } });
  ok(zapisy.length === 0, 'Transakce předplatného se řeší přes subscription.*');

  reset();
  r = await posli(sub('active', { custom_data: { jmeno: 'anna', uid: 'JinyUzivatel12345' } }));
  ok(r.statusCode === 200 && zapisy.length === 0, 'Deník jiného účtu se nezmění');
  r = await posli(sub('active', { custom_data: { jmeno: 'neni', uid: UID } }));
  ok(zapisy.length === 0, 'Neexistující deník se nezmění');
  r = await posli(sub('active', { custom_data: { jmeno: '../x', uid: UID } }));
  ok(zapisy.length === 0, 'Nesmyslné jméno se odmítne');
  r = await posli(sub('active', { items: [{ price: { id: 'pri_cizi' } }] }));
  ok(zapisy.length === 0, 'Neznámá cena se ignoruje');
  db['platby/anna'] = { uid: { stringValue: 'StaryMajitel123456' } };
  r = await posli(sub('active'));
  ok(zapisy.length === 0, 'Platby po dřívějším majiteli stejného jména se nepřepíšou');

  reset();
  const zlyF = async (u, o) => u.endsWith(':commit') ? { ok: false, status: 503, json: async () => ({}) } : f(u, o);
  const ev = sub('active'), telo = JSON.stringify(ev);
  r = await W.handler({ httpMethod: 'POST', body: telo, headers: { 'paddle-signature': podepis(telo) } }, {}, zlyF, TED);
  ok(r.statusCode === 500, 'Když zápis selže, 500 (Paddle zkusí znovu)');
  r = await W.handler({ httpMethod: 'POST', isBase64Encoded: true, body: Buffer.from(telo).toString('base64'), headers: { 'Paddle-Signature': podepis(telo) } }, {}, f, TED);
  ok(r.statusCode === 200 && db['predplatne/anna'], 'Tělo v base64 i hlavička s velkými písmeny');
  console.log('špatně: ' + spatne);
  process.exitCode = spatne ? 1 : 0;
})();
