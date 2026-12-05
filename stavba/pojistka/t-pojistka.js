/* Zkouška pojistky nanečisto: node t-pojistka.js
   API Googlu je nahrazené atrapou, nic se nikam neposílá. */
const Module = require('module'), puv = Module.prototype.require;
Module.prototype.require = function (n) { if (n === '@google-cloud/functions-framework') return { cloudEvent() {}, http() {} }; if (n === 'google-auth-library') return { GoogleAuth: function () {} }; return puv.apply(this, arguments); };
const { rozhodni, zamcenaPravidla } = require('./index.js');
let zle = 0; const ok = (j, p, n) => { if (!p) zle++; console.log((p ? 'ok    ' : 'CHYBA ') + j + (n ? '  [' + n + ']' : '')); };
const atrapa = stavZnacky => { const v = []; const f = async (m, c, t) => { v.push(m + ' ' + c); if (m === 'GET') return { stav: stavZnacky, data: {} }; if (m === 'POST' && /rulesets$/.test(c)) return { stav: 200, data: { name: 'projects/p/rulesets/' + v.length } }; return { stav: 200, data: {} }; }; f.v = v; f.tela = []; return f; };
const env = { PROJEKT: 'p', SPRAVCI: 'a@example.com, b@example.com', KBELIK: 'p.firebasestorage.app', TED: '2026-11-20T10:00:00Z' };
const zpr = (u, r) => ({ costAmount: u, budgetAmount: r, currencyCode: 'CZK', costIntervalStart: '2026-11-01T08:00:00Z' });
(async () => {
  let a = atrapa(404), r = await rozhodni(zpr(120, 500), a, env);
  ok('pod rozpočtem: nic nedělá a nikam nevolá', r.akce === 'nic' && a.v.length === 0, r.duvod);
  a = atrapa(404); r = await rozhodni(zpr(499.99, 500), a, env);
  ok('těsně pod rozpočtem: nic', r.akce === 'nic' && a.v.length === 0);
  a = atrapa(404); r = await rozhodni(zpr(500, 500), a, env);
  ok('na rozpočtu: zamkne Firestore i Storage a zapíše značku', r.akce === 'zamceno' && a.v.join(' | ') === 'GET /projects/p/releases/pojistka-2026-11 | GET /projects/p/releases/cloud.firestore | POST /projects/p/rulesets | PATCH /projects/p/releases/cloud.firestore | POST /projects/p/rulesets | PATCH /projects/p/releases/firebase.storage/p.firebasestorage.app | POST /projects/p/releases', a.v.join(' | '));
  a = atrapa(200); r = await rozhodni(zpr(900, 500), a, env);
  ok('už zamčeno tento měsíc: znovu nezamyká', r.akce === 'nic' && a.v.length === 1, r.duvod);
  a = atrapa(404); r = await rozhodni(zpr(900, 500), a, Object.assign({}, env, { ZKOUSKA: '1' }));
  ok('zkušební režim: jen ohlásí, nic nezveřejní', r.akce === 'zkouska' && a.v.length === 1, r.duvod);
  a = atrapa(500); let chyba = ''; try { await rozhodni(zpr(900, 500), a, env); } catch (e) { chyba = e.message; }
  ok('když nejde zjistit značku, raději skončí chybou (zkusí to příští zpráva)', !!chyba && a.v.length === 1, chyba);
  a = atrapa(404); r = await rozhodni(zpr(900, 500), a, Object.assign({}, env, { NANECISTO: '1' }));
  ok('nanečisto: vše se provede, ale jen pod cvičnými jmény, živých vydání se nedotkne', r.akce === 'nanecisto' && a.v.every(x => !/cloud\.firestore|firebase\.storage/.test(x)) && a.v.filter(x => /pojistka-nanecisto/.test(x)).length === 4, a.v.join(' | '));
  // zamkne se Firestore, Storage selže: musí skončit chybou a BEZ značky, aby to příští zpráva zkusila znovu
  { const v = []; const f = async (m, c) => { v.push(m + ' ' + c); if (m === 'GET') return { stav: 404, data: {} }; if (m === 'POST' && /rulesets$/.test(c)) return { stav: 200, data: { name: 'projects/p/rulesets/' + v.length } }; if (m === 'PATCH' && /firebase\.storage/.test(c)) return { stav: 403, data: {} }; return { stav: 200, data: {} }; };
    let ch = ''; try { await rozhodni(zpr(900, 500), f, env); } catch (e) { ch = e.message; }
    ok('zamkne se jen Firestore, Storage selže: chyba a žádná značka (příští zpráva to zkusí znovu)', /firebase\.storage/.test(ch) && !v.some(x => x === 'POST /projects/p/releases'), ch); }
  { const v = []; const f = async (m, c) => { v.push(m + ' ' + c); if (m === 'GET') return { stav: 404, data: {} }; if (m === 'POST' && /rulesets$/.test(c)) return { stav: 403, data: {} }; return { stav: 200, data: {} }; };
    let ch = ''; try { await rozhodni(zpr(900, 500), f, env); } catch (e) { ch = e.message; }
    ok('nejde uložit ani pravidla Firestore: chyba, nic se nepřepne', /firestore\.rules/.test(ch) && !v.some(x => /^PATCH/.test(x)), ch); }
  chyba = ''; try { await rozhodni(zpr(900, 500), atrapa(404), Object.assign({}, env, { SPRAVCI: '' })); } catch (e) { chyba = e.message; }
  ok('bez seznamu správců nezamkne', /SPRAVCI/.test(chyba));
  r = await rozhodni({ costAmount: 'x' }, atrapa(404), env);
  ok('nečitelná zpráva: nic', r.akce === 'nic');
  a = atrapa(404); r = await rozhodni(zpr(260, 500), a, Object.assign({}, env, { PRAH: '0.5' }));
  ok('práh 0.5: zamkne už na polovině rozpočtu', r.akce === 'zamceno');
  const p = zamcenaPravidla(['a@example.com', "zly'); allow read: if true; //@x.cz"], '2026-11');
  ok('zamčená pravidla: jen správci, e-mail nejde zneužít k vložení pravidla', /allow read, write: if spravce\(\);/.test(p.firestore) && /allow read, write: if spravce\(\);/.test(p.storage) && !/if true/.test(p.firestore) && p.firestore.split("allow ").length === 2, '');
  require('fs').writeFileSync('zamcena-firestore.rules', zamcenaPravidla(['admin@example.com', 'admin2@example.com'], '2026-11').firestore);
  require('fs').writeFileSync('zamcena-storage.rules', zamcenaPravidla(['admin@example.com', 'admin2@example.com'], '2026-11').storage);
  console.log(zle ? '\nNĚCO NEPROŠLO: ' + zle : '\nvše prošlo'); process.exit(zle ? 1 : 0);
})();
