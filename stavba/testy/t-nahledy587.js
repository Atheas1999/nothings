// me587: denní strop náhledů odkazů na účet (article.js). node t-nahledy587.js <balík>
const crypto = require('crypto'); const path = require('path');
const ME = process.env.ME_DIR || process.argv[2];
let zle = 0; const ok = (p, c, x) => { console.log((c ? 'ok   ' : 'CHYBA') + ' | ' + p + (c ? '' : '   [' + (x || '') + ']')); if (!c) zle++; };
const sa = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const fn = require(path.join(ME, 'netlify/functions/article.js'));
const resp = (status, data) => ({ ok: status >= 200 && status < 300, status, json: async () => data, text: async () => JSON.stringify(data) });
let pocty = {}, posledni = null, rozbite = false;
const f = async (url, o = {}) => {
  if (/oauth2/.test(url)) return resp(200, { access_token: 'AT', expires_in: 3600 });
  if (/:commit$/.test(url)) {
    if (rozbite) return resp(500, {});
    const w = JSON.parse(o.body).writes[0]; posledni = w;
    const id = w.update.name.split('/limity-nahledu/')[1];
    pocty[id] = (pocty[id] || 0) + Number(w.updateTransforms[0].increment.integerValue);
    return resp(200, { writeResults: [{ transformResults: [{ integerValue: String(pocty[id]) }] }] });
  }
  return resp(500, {});
};
(async () => {
  const L = fn._vejdeSeDoLimitu;
  ok('bez servisního účtu se nepočítá (projde)', await L('U1', f) === true && !posledni);
  process.env.FIREBASE_SA_JSON = JSON.stringify({ client_email: 'sa@x', private_key: sa.privateKey.export({ type: 'pkcs8', format: 'pem' }) });
  let vse = true; for (let i = 0; i < 300; i++) vse = vse && await L('U1', f);
  ok('300 náhledů za den projde', vse);
  ok('301. ten den ne', await L('U1', f) === false);
  ok('jiný účet počítá zvlášť', await L('U2', f) === true);
  ok('druhý den znovu', await L('U1', f, Date.now() + 86400000) === true);
  ok('zápis: atomické přičtení a pole vyprsi pro TTL', posledni.updateTransforms[0].fieldPath === 'pocet' && posledni.updateMask.fieldPaths[0] === 'vyprsi' && /^\d{4}-/.test(posledni.update.fields.vyprsi.timestampValue));
  ok('divné uid se nepočítá (a nezapíše)', await L('a/b', f) === true);
  rozbite = true;
  ok('počítadlo nejde: náhled stejně projde', await L('U3', f) === true);
  console.log(zle ? 'CHYBY: ' + zle : 'vše prošlo');
  process.exit(zle ? 1 : 0);
})();
