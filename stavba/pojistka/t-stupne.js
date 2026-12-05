/* Zkouška dvou stupňů pojistky: node t-stupne.js. Atrapa si pamatuje vydání jako skutečné API. */
const Module = require('module'), puv = Module.prototype.require;
Module.prototype.require = function (n) { if (n === '@google-cloud/functions-framework') return { cloudEvent() {}, http() {} }; if (n === 'google-auth-library') return { GoogleAuth: function () {} }; return puv.apply(this, arguments); };
const { rozhodni } = require('./index.js');
let zle = 0; const ok = (j, p, n) => { if (!p) zle++; console.log((p ? 'ok    ' : 'CHYBA ') + j + (n ? '  [' + n + ']' : '')); };
const svet = () => {
  const vyd = { 'cloud.firestore': 'rs/puvodni-f', 'firebase.storage/k': 'rs/puvodni-s' }; let n = 0; const s = { vyd, zamceni: 0, selzi: null };
  s.volani = async (m, c, t) => {
    if (s.selzi && s.selzi(m, c)) return { stav: 403, data: {} };
    const j = c.replace(/^\/projects\/p\/releases\/?/, '');
    if (m === 'GET' && /^\/rs\//.test(c)) return { stav: 200, data: { source: { files: [{ content: /zamcena/.test(c) ? "rules_version = '2';\n// POJISTKA 2026-11: ..." : 'service cloud.firestore {}' }] } } };
    if (m === 'GET') return vyd[j] ? { stav: 200, data: { rulesetName: vyd[j] } } : { stav: 404, data: {} };
    if (m === 'POST' && /rulesets$/.test(c)) return { stav: 200, data: { name: 'rs/zamcena-' + (++n) } };
    if (m === 'PATCH') { if (!vyd[j]) return { stav: 404, data: {} }; vyd[j] = t.release.rulesetName; if (j === 'cloud.firestore') s.zamceni++; return { stav: 200, data: {} }; }
    if (m === 'POST') { const k = t.name.replace('projects/p/releases/', ''); if (vyd[k]) return { stav: 409, data: {} }; vyd[k] = t.rulesetName; return { stav: 200, data: {} }; }
    return { stav: 400, data: {} };
  };
  s.zamceno = () => /zamcena/.test(vyd['cloud.firestore']) && /zamcena/.test(vyd['firebase.storage/k']);
  s.odemkni = () => { vyd['cloud.firestore'] = 'rs/puvodni-f'; vyd['firebase.storage/k'] = 'rs/puvodni-s'; };
  return s;
};
const env = { PROJEKT: 'p', SPRAVCI: 'a@example.com', KBELIK: 'k', TED: '2026-11-20T10:00:00Z' };
const zpr = (u, mesic) => ({ costAmount: u, budgetAmount: 500, currencyCode: 'CZK', costIntervalStart: (mesic || '2026-11') + '-01T08:00:00Z' });
const posli = async (s, u, mesic) => (await rozhodni(zpr(u, mesic), s.volani, env)).akce;
(async () => {
  let s = svet(), a = [];
  for (const u of [100, 480, 520, 560, 700]) a.push(await posli(s, u));
  ok('běžný průběh: zamkne jednou na 500, další zprávy pod 1000 nic', a.join(',') === 'nic,nic,zamceno,nic,nic' && s.zamceni === 1 && s.zamceno(), a.join(','));
  s.odemkni(); a = [];
  for (const u of [700, 560, 990]) a.push(await posli(s, u));
  ok('po ručním odemčení: zprávy pod 1000 (i staré, mimo pořadí) znovu nezamknou', a.join(',') === 'nic,nic,nic' && !s.zamceno(), a.join(','));
  a = []; for (const u of [1010, 1010, 800, 1500]) a.push(await posli(s, u));
  ok('po odemčení útrata dojde na 1000: zamkne podruhé, a to jen jednou (opakované a staré zprávy nic)', a.join(',') === 'zamceno,nic,nic,nic' && s.zamceni === 2 && s.zamceno(), a.join(','));
  s.odemkni(); a = []; for (const u of [1500, 520, 3000]) a.push(await posli(s, u));
  ok('po druhém odemčení už ten měsíc nezamkne nic', a.join(',') === 'nic,nic,nic' && !s.zamceno() && s.zamceni === 2, a.join(','));

  s = svet(); a = []; for (const u of [1200, 1200, 600, 1300]) a.push(await posli(s, u));
  ok('první zpráva už nad 1000: zamkne jednou a odškrtne oba stupně', a.join(',') === 'zamceno,nic,nic,nic' && s.zamceni === 1 && !!s.vyd['pojistka-2026-11'] && !!s.vyd['pojistka-2026-11-2'], a.join(','));
  s.odemkni(); a = []; for (const u of [1200, 1400]) a.push(await posli(s, u));
  ok('...a po ručním odemčení už nezamkne (žádné překvapení ze staré zprávy)', a.join(',') === 'nic,nic' && !s.zamceno(), a.join(','));

  s = svet(); a = []; for (const u of [520, 1050, 1100]) a.push(await posli(s, u));
  ok('web ještě zamčený z 1. zásahu a útrata přeleze 1000: nic nepřepisuje, jen odškrtne 2. stupeň', a.join(',') === 'zamceno,nic,nic' && s.zamceni === 1 && !!s.vyd['pojistka-2026-11-2'], a.join(','));
  s.odemkni(); ok('...a po odemčení pak už nezamkne', (await posli(s, 1100)) === 'nic' && !s.zamceno());

  s = svet(); await posli(s, 520); s.odemkni(); const prosinec = Object.assign({}, env, { TED: '2026-12-03T10:00:00Z' });
  a = [(await rozhodni(zpr(1100, '2026-11'), s.volani, prosinec)).akce, (await rozhodni(zpr(300, '2026-12'), s.volani, prosinec)).akce, (await rozhodni(zpr(510, '2026-12'), s.volani, prosinec)).akce];
  ok('nový měsíc: opožděná zpráva za minulý měsíc nezamkne, nový měsíc se počítá od nuly', a.join(',') === 'nic,nic,zamceno', a.join(','));

  s = svet(); s.selzi = (m, c) => m === 'PATCH' && /firebase\.storage/.test(c); let ch = ''; try { await posli(s, 520); } catch (e) { ch = e.message; }
  ok('1. stupeň, Storage selže: chyba, žádná značka', !!ch && !s.vyd['pojistka-2026-11'] && !s.zamceno(), ch);
  s.selzi = null; ok('...příští zpráva dozamkne obojí', (await posli(s, 520)) === 'zamceno' && s.zamceno() && !!s.vyd['pojistka-2026-11']);

  s = svet(); await posli(s, 520); s.odemkni(); s.selzi = (m, c) => m === 'PATCH' && /firebase\.storage/.test(c); ch = ''; try { await posli(s, 1010); } catch (e) { ch = e.message; }
  ok('2. stupeň, Storage selže: chyba, 2. značka se nezapíše', !!ch && !s.vyd['pojistka-2026-11-2'], ch);
  s.selzi = null; ok('...příští zpráva dozamkne obojí a odškrtne', (await posli(s, 1010)) === 'zamceno' && s.zamceno() && !!s.vyd['pojistka-2026-11-2']);

  s = svet(); const r = await rozhodni(zpr(1010), s.volani, Object.assign({}, env, { ZKOUSKA: '1' }));
  ok('zkušební režim na 2. stupni: nic nezapisuje', r.akce === 'zkouska' && Object.keys(s.vyd).length === 2, r.duvod);

  // PŘELOM MĚSÍCE V PACIFICKÉM ČASE (Google počítá rozpočtový měsíc v America/Los_Angeles)
  const { mesicLA } = require('./index.js');
  ok('mesicLA: 1. 12. 03:00 UTC je v Los Angeles ještě listopad, 1. 12. 09:00 UTC už prosinec; léto i zima', mesicLA(new Date('2026-12-01T03:00:00Z')) === '2026-11' && mesicLA(new Date('2026-12-01T09:00:00Z')) === '2026-12' && mesicLA(new Date('2026-07-01T06:30:00Z')) === '2026-06' && mesicLA(new Date('2026-07-01T07:00:00Z')) === '2026-07');
  s = svet(); let rr = await rozhodni(zpr(520, '2026-11'), s.volani, Object.assign({}, env, { TED: '2026-12-01T03:00:00Z' }));
  ok('přelom: listopadová zpráva 1. 12. ve 03:00 UTC (v LA ještě 30. 11.) platí a zamkne', rr.akce === 'zamceno' && !!s.vyd['pojistka-2026-11'], rr.duvod);
  s = svet(); rr = await rozhodni(zpr(520, '2026-11'), s.volani, Object.assign({}, env, { TED: '2026-12-01T09:00:00Z' }));
  ok('přelom: stejná zpráva v 09:00 UTC (v LA už 1. 12.) je stará a nezamkne', rr.akce === 'nic' && !s.zamceno(), rr.duvod);
  s = svet(); rr = await rozhodni(zpr(520, '2026-12'), s.volani, Object.assign({}, env, { TED: '2026-12-01T09:00:00Z' }));
  ok('přelom: prosincová zpráva hned po půlnoci LA se počítá do prosince', rr.akce === 'zamceno' && !!s.vyd['pojistka-2026-12'] && !s.vyd['pojistka-2026-11'], rr.duvod);
  s = svet(); rr = await rozhodni({ costAmount: 520, budgetAmount: 500, costIntervalStart: '2026-07-01T07:00:00Z' }, s.volani, Object.assign({}, env, { TED: '2026-07-15T12:00:00Z' }));
  ok('letní čas: začátek období 07:00 UTC je správně červenec', rr.akce === 'zamceno' && !!s.vyd['pojistka-2026-07'], rr.duvod);

  // SELHÁNÍ PŘI UKLÁDÁNÍ ZNAČKY
  const znackaNejde = (m, c) => m === 'POST' && /releases$/.test(c);
  s = svet(); s.selzi = znackaNejde; ch = ''; try { await posli(s, 520); } catch (e) { ch = e.message; }
  ok('značka nejde zapsat (3 pokusy): web je zamčený, běh skončí chybou, aby to Pub/Sub zkusil znovu', !!ch && s.zamceno() && s.zamceni === 1 && !s.vyd['pojistka-2026-11'], ch);
  ch = ''; try { await posli(s, 530); } catch (e) { ch = e.message; }
  ok('...opakovaná zpráva při trvající poruše: nezamyká podruhé (historie pravidel se nezaplní)', !!ch && s.zamceni === 1);
  s.selzi = null; rr = await rozhodni(zpr(540), s.volani, env);
  ok('...až zápis zase jde: jen doplní značku, nic nepřepisuje', rr.akce === 'nic' && s.zamceni === 1 && !!s.vyd['pojistka-2026-11'], rr.duvod);
  s.odemkni(); ok('...a po ručním odemčení už stará zpráva nezamkne', (await posli(s, 560)) === 'nic' && !s.zamceno());
  s = svet(); let pokusu = 0; s.selzi = (m, c) => m === 'POST' && /releases$/.test(c) && ++pokusu < 3;
  ok('značka se povede až na třetí pokus: zamčeno a značka zapsaná, bez chyby', (await posli(s, 520)) === 'zamceno' && !!s.vyd['pojistka-2026-11'] && pokusu === 3);
  s = svet(); await posli(s, 520); s.odemkni(); s.selzi = znackaNejde; ch = ''; try { await posli(s, 1010); } catch (e) { ch = e.message; }
  ok('2. stupeň, značka nejde zapsat: zamčeno podruhé, chyba', !!ch && s.zamceni === 2 && !s.vyd['pojistka-2026-11-2'], ch);
  s.selzi = null; ok('...příští zpráva jen doplní 2. značku', (await posli(s, 1010)) === 'nic' && s.zamceni === 2 && !!s.vyd['pojistka-2026-11-2']);
  s = svet(); s.selzi = (m, c) => m === 'PATCH' && /firebase\.storage/.test(c); try { await posli(s, 520); } catch (e) {} s.selzi = null;
  ok('zamčená jen databáze (fotky selhaly): příští zpráva nepovažuje web za zamčený a dozamkne obojí', (await posli(s, 520)) === 'zamceno' && s.zamceno());


  // ZPRÁVA BEZ PLATNÉHO DATA
  s = svet(); let vol = 0; const pocitej = async (m, c, x) => { vol++; return s.volani(m, c, x); };
  rr = await rozhodni({ costAmount: 900, budgetAmount: 500 }, pocitej, env);
  ok('zpráva bez data období: nezpracuje se, ohlásí chybu, nikam nevolá', rr.akce === 'chyba' && /^CHYBA/.test(rr.duvod) && vol === 0 && !s.zamceno(), rr.duvod);
  rr = await rozhodni({ costAmount: 900, budgetAmount: 500, costIntervalStart: 'nesmysl' }, pocitej, env);
  ok('zpráva s nečitelným datem: totéž', rr.akce === 'chyba' && vol === 0 && !s.zamceno());
  rr = await rozhodni({ costAmount: 100, budgetAmount: 500 }, pocitej, env);
  ok('i zpráva pod rozpočtem bez data se ohlásí jako chyba (ať se o vadných zprávách ví)', rr.akce === 'chyba' && vol === 0);

  // CHYBA PŘI ČTENÍ ŽIVÝCH PRAVIDEL
  const cteniNejde = (m, c) => m === 'GET' && (/cloud\.firestore$/.test(c) || /^\/rs\//.test(c));
  s = svet(); await posli(s, 520); s.odemkni(); s.selzi = cteniNejde; a = [await posli(s, 560), await posli(s, 700), await posli(s, 520)];
  ok('čtení pravidel nejde, web ručně odemčený, zprávy pod 1000: nezamkne (rozhodne značka, pravidla se vůbec nečtou)', a.join(',') === 'nic,nic,nic' && !s.zamceno() && s.zamceni === 1, a.join(','));
  a = [await posli(s, 1010), await posli(s, 1010)];
  ok('...útrata dojde na 1000: zamkne podruhé (to je zamýšlený 2. stupeň, ne následek chyby čtení), a jen jednou', a.join(',') === 'zamceno,nic' && s.zamceni === 2, a.join(','));
  s.odemkni(); ok('...a po druhém odemčení už nezamkne ani při chybě čtení', (await posli(s, 1500)) === 'nic' && !s.zamceno());
  s = svet(); await posli(s, 520); s.selzi = cteniNejde; rr = await rozhodni(zpr(1010), s.volani, env);
  ok('čtení nejde a web je ještě zamčený z 1. zásahu: zamkne znovu (verze navíc v historii), web byl zamčený tak jako tak', rr.akce === 'zamceno' && s.zamceni === 2 && !!s.vyd['pojistka-2026-11-2'], rr.duvod);
  s.selzi = null; s.odemkni(); ok('...po odemčení pak nezamkne', (await posli(s, 1100)) === 'nic' && !s.zamceno());

  console.log(zle ? '\nNĚCO NEPROŠLO: ' + zle : '\nvše prošlo'); process.exit(zle ? 1 : 0);
})();
