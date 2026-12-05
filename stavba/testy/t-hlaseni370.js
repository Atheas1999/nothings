// me370: Netlify funkce hlaseni (Turnstile + zápis servisním účtem). Síť je podstrčená.
const crypto = require('node:crypto');
const ME = process.env.ME_DIR || '/home/claude/me';
let zle = 0;
const ok = (popis, podm) => { if (!podm) zle++; console.log((podm ? 'ok    ' : 'CHYBA ') + popis); };
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.FIREBASE_SA_JSON = JSON.stringify({ client_email: 'sa@x.iam', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
const f = require(ME + '/netlify/functions/hlaseni.js');
const dobre = z => Object.assign({ adresa: 'https://pepa.nothings.me/x', duvod: 'other', popis: 'Tohle sem nepatří.', jmeno: 'Jana', email: 'jana@example.com', vira: true, turnstile: 'tok' }, z || {});
const ev = (telo, h) => ({ httpMethod: 'POST', headers: Object.assign({ origin: 'https://nothings.me' }, h || {}), body: JSON.stringify(telo) });
function sit(ts, zapisOk) {
  const volani = [];
  const fetch = async (url, o) => {
    volani.push({ url, o });
    if (/siteverify/.test(url)) return { ok: true, json: async () => ts };
    if (/oauth2/.test(url)) return { ok: true, json: async () => ({ access_token: 'at', expires_in: 3600 }) };
    if (/:commit$/.test(url)) return { ok: zapisOk !== false, status: zapisOk === false ? 503 : 200, json: async () => ({}) };
    throw new Error('neznama adresa ' + url);
  };
  return { fetch, volani, zapis: () => volani.find(v => /:commit$/.test(v.url)) };
}
(async () => {
  delete process.env.TURNSTILE_SECRET;
  let s = sit({ success: true, hostname: 'nothings.me' });
  ok('bez TURNSTILE_SECRET funkce odmítne (503) a nic nezapíše', (await f.handler(ev(dobre()), {}, s.fetch)).statusCode === 503 && !s.zapis());
  process.env.TURNSTILE_SECRET = 'tajne';
  s = sit({ success: true, hostname: 'nothings.me' });
  const r = await f.handler(ev(dobre()), {}, s.fetch);
  const z = s.zapis(), w = z && JSON.parse(z.o.body).writes[0];
  ok('platné hlášení se zapíše (200)', r.statusCode === 200 && !!w);
  ok('zápis do hlaseni/<id>, jen jako nový dokument', !!w && /\/documents\/hlaseni\/[A-Za-z0-9]{10,}$/.test(w.update.name) && w.currentDocument.exists === false);
  ok('pole jako dřív, čas dává server', !!w && JSON.stringify(Object.keys(w.update.fields).sort()) === JSON.stringify(['adresa', 'duvod', 'email', 'jmeno', 'popis', 'vira']) && w.updateTransforms[0].fieldPath === 'createdAt' && w.updateTransforms[0].setToServerValue === 'REQUEST_TIME');
  ok('token se ověřuje u Cloudflare s tajným klíčem', /secret=tajne/.test(String(s.volani[0].o.body)) && /response=tok/.test(String(s.volani[0].o.body)));
  s = sit({ success: false });
  ok('neplatný Turnstile: 403, nic se nezapíše', (await f.handler(ev(dobre()), {}, s.fetch)).statusCode === 403 && !s.zapis());
  s = sit({ success: true, hostname: 'zlo.example' });
  ok('Turnstile z cizího webu: 403', (await f.handler(ev(dobre()), {}, s.fetch)).statusCode === 403 && !s.zapis());
  s = sit({ success: true, hostname: 'nothings.me' });
  ok('cizí Origin: 403', (await f.handler(ev(dobre(), { origin: 'https://zlo.example' }), {}, s.fetch)).statusCode === 403 && !s.zapis());
  for (const [popis, zmena] of [['bez potvrzení pravdivosti', { vira: false }], ['prázdný popis', { popis: '  ' }], ['popis nad 4000 znaků', { popis: 'x'.repeat(4001) }], ['adresa bez https', { adresa: 'javascript:alert(1)' }], ['adresa nad 600 znaků', { adresa: 'https://a.cz/' + 'x'.repeat(600) }], ['špatný e-mail', { email: 'jana@' }], ['jméno nad 120 znaků', { jmeno: 'x'.repeat(121) }], ['popis jako číslo', { popis: 5 }]]) {
    s = sit({ success: true, hostname: 'nothings.me' });
    ok(popis + ': 400, nic se nezapíše', (await f.handler(ev(dobre(zmena)), {}, s.fetch)).statusCode === 400 && !s.zapis());
  }
  s = sit({ success: true, hostname: 'nothings.me' });
  await f.handler(ev(dobre({ duvod: 'nesmysl', stav: 'vyrizeno', html: '<script>' })), {}, s.fetch);
  const w2 = s.zapis() && JSON.parse(s.zapis().o.body).writes[0];
  ok('pole navíc se nezapíšou, neznámý důvod = other', !!w2 && !w2.update.fields.stav && !w2.update.fields.html && w2.update.fields.duvod.stringValue === 'other');
  s = sit({ success: true, hostname: 'nothings.me' }, false);
  ok('když zápis selže: 500 (formulář nabídne e-mail)', (await f.handler(ev(dobre()), {}, s.fetch)).statusCode === 500);
  ok('GET: 405', (await f.handler({ httpMethod: 'GET' }, {}, sit({}).fetch)).statusCode === 405);
  console.log('špatně: ' + zle);
  process.exit(zle ? 1 : 0);
})().catch(e => { console.error('TEST SPADL', e); process.exit(2); });
