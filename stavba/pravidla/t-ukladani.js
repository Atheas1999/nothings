/* nothings.me – zkouška ukládání aplikace proti pravidlům v emulátoru.

   Vezme z js/core.js skutečné funkce zapisZaznam a presunZaznam (ty, které
   volá aplikace) a pustí je s opravdovou knihovnou Firebase proti emulátoru
   se zapnutými pravidly. Ověřuje, že běžná práce s deníkem projde a že
   počítadlo sedí. Spouští ho pust.sh hned po t-pravidla.js. */
const fs = require('fs'), path = require('path');
const { setLogLevel } = require('firebase/app');
setLogLevel('silent');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const SLOZKA = path.join(__dirname, 'pravidla-pod-testem');
const DEN = 24 * 3600 * 1000;
let zle = 0;
const ok = (jmeno, plati, navic) => { if (!plati) zle++; console.log((plati ? 'ok     ' : 'CHYBA  ') + '| ' + jmeno + (navic !== undefined ? '  [' + navic + ']' : '')); };

(async () => {
  const core = fs.readFileSync(path.join(SLOZKA, 'core.js'), 'utf8');
  const a = core.indexOf('const LIMIT_ZAZNAMU = '), b = core.indexOf('let _zaznamHlasen');
  if (a === -1 || b === -1) { console.log('V js/core.js nejsou funkce počítadla, zkouška ukládání se přeskakuje.'); process.exit(0); }
  const blok = core.slice(a, b);
  const env = await initializeTestEnvironment({
    projectId: 'demo-nothings',
    firestore: { rules: fs.readFileSync(path.join(SLOZKA, 'firestore.rules'), 'utf8'), host: '127.0.0.1', port: 8085 }
  });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => {
    const d = c.firestore();
    await d.doc('denik/alice').set({ uid: 'uidA', createdAt: new Date(Date.now() - DEN) });
    await d.doc('ucty/uidA').set({ jmeno: 'alice', email: 'alice@example.com', createdAt: Date.now() });
    await d.doc('denik/alice/galerie-v2/stary').set({ id: 'stary', title: 'založený před počítadlem', deleted: false });
    await d.doc('denik/alice/galerie-v2/jen-live').set({ id: 'jen-live', title: 'x', deleted: false });
  });
  const A = env.authenticatedContext('uidA', { email: 'alice@example.com', email_verified: true, firebase: { sign_in_provider: 'google.com' } });
  const fbDb = A.firestore();
  let stav = 'zdarma';
  // me500: kód počítadla potřebuje firebase.firestore.FieldValue (čas serveru)
  const firebase = require('firebase/compat/app').default; require('firebase/compat/firestore');
  // Funkce z aplikace pustíme přímo tady (ne v odděleném kontextu: knihovna
  // Firebase by objekty z jiného kontextu nebrala jako obyčejná data).
  const vyrob = new Function('fbDb', 'DENIK', 'stavUctu', 'firebase', blok + '\nreturn { zapisZaznam: zapisZaznam, presunZaznam: presunZaznam, smazPrispevek: typeof smazPrispevek === "function" ? smazPrispevek : null };');
  let prvniTyden = true;
  const { zapisZaznam, presunZaznam, smazPrispevek } = vyrob(fbDb, 'alice', () => Promise.resolve({ stav: stav, beta: false, prvniTyden: prvniTyden }), firebase);
  const prispevku = async () => { let n = -1; await env.withSecurityRulesDisabled(async c => { const d = await c.firestore().doc('zaznamy/alice').get(); n = d.exists ? (d.data().ted || 0) : 0; }); return n; };
  const col = k => fbDb.collection('denik/alice/' + k);
  const pocitadlo = async () => { let n = -1; await env.withSecurityRulesDisabled(async c => { const d = await c.firestore().doc('zaznamy/alice').get(); n = d.exists ? d.data().pocet : 0; }); return n; };
  const existuje = async cesta => { let e = false; await env.withSecurityRulesDisabled(async c => { e = (await c.firestore().doc(cesta).get()).exists; }); return e; };
  const zkus = async f => { try { await f(); return 'ok'; } catch (e) { return String(e.code || e.message); } };
  const zaznam = (id, navic) => Object.assign({ id: id, title: 'záznam', notes: '<p>text</p>', deleted: false, updatedAt: Date.now() }, navic || {});

  console.log('\n== Ukládání tak, jak ho dělá aplikace');
  ok('nový záznam se uloží', (await zkus(() => zapisZaznam(col('galerie-v2').doc('n1'), zaznam('n1')))) === 'ok');
  ok('počítadlo je 1', (await pocitadlo()) === 1, await pocitadlo());
  ok('úprava téhož záznamu (psaní) počítadlo nezvedne', (await zkus(() => zapisZaznam(col('galerie-v2').doc('n1'), zaznam('n1', { title: 'upraveno' })))) === 'ok' && (await pocitadlo()) === 1);
  ok('deset úprav za sebou, počítadlo pořád 1', (await zkus(async () => { for (let i = 0; i < 10; i++) await zapisZaznam(col('galerie-v2').doc('n1'), zaznam('n1', { title: 'u' + i })); })) === 'ok' && (await pocitadlo()) === 1);
  ok('úprava záznamu z doby před počítadlem ho nezvedne', (await zkus(() => zapisZaznam(col('galerie-v2').doc('stary'), zaznam('stary')))) === 'ok' && (await pocitadlo()) === 1);
  ok('druhý nový záznam, počítadlo 2', (await zkus(() => zapisZaznam(col('galerie-v2').doc('n2'), zaznam('n2')))) === 'ok' && (await pocitadlo()) === 2);
  ok('tři nové záznamy naráz (souběžně), počítadlo 5', (await zkus(() => Promise.all(['s1', 's2', 's3'].map(id => zapisZaznam(col('galerie-v2').doc(id), zaznam(id)))))) === 'ok' && (await pocitadlo()) === 5, await pocitadlo());
  ok('přesun do koše: v koši je, mezi živými není, počítadlo stejné', (await zkus(() => presunZaznam(col('galerie-v2').doc('n1'), col('galerie-v2-kos').doc('n1'), zaznam('n1', { deleted: true })))) === 'ok'
    && (await existuje('denik/alice/galerie-v2-kos/n1')) && !(await existuje('denik/alice/galerie-v2/n1')) && (await pocitadlo()) === 5);
  ok('obnovení z koše: zpátky mezi živými, počítadlo stejné', (await zkus(() => presunZaznam(col('galerie-v2-kos').doc('n1'), col('galerie-v2').doc('n1'), zaznam('n1')))) === 'ok'
    && (await existuje('denik/alice/galerie-v2/n1')) && !(await existuje('denik/alice/galerie-v2-kos/n1')) && (await pocitadlo()) === 5);
  ok('úprava po obnovení z koše', (await zkus(() => zapisZaznam(col('galerie-v2').doc('n1'), zaznam('n1', { title: 'po obnově' })))) === 'ok' && (await pocitadlo()) === 5);
  ok('do koše záznam, který v cloudu ještě není (uložení nedoběhlo): založí se s počítadlem', (await zkus(() => presunZaznam(col('galerie-v2').doc('nikdy'), col('galerie-v2-kos').doc('nikdy'), zaznam('nikdy', { deleted: true })))) === 'ok'
    && (await existuje('denik/alice/galerie-v2-kos/nikdy')) && (await pocitadlo()) === 6, await pocitadlo());
  // dokument smazaný jinde (jiné zařízení), aplikace si ho pamatuje jako existující
  await env.withSecurityRulesDisabled(c => c.firestore().doc('denik/alice/galerie-v2/n2').delete());
  ok('záznam mezitím smazaný jinde se při uložení založí znovu (s počítadlem)', (await zkus(() => zapisZaznam(col('galerie-v2').doc('n2'), zaznam('n2')))) === 'ok' && (await existuje('denik/alice/galerie-v2/n2')) && (await pocitadlo()) === 7, await pocitadlo());
  ok('nastavení se sloučením (merge) u nového dokumentu', (await zkus(() => zapisZaznam(col('galerie-v2').doc('m1'), zaznam('m1'), { merge: true }))) === 'ok' && (await pocitadlo()) === 8);
  const st = { slug: 'moje', nazev: 'Moje stránka', html: '<p>x</p>', createdAt: Date.now(), updatedAt: Date.now() };
  ok('nový koncept stránky', (await zkus(() => zapisZaznam(col('stranky-koncepty').doc('p1'), st))) === 'ok' && (await pocitadlo()) === 9);
  ok('publikování stránky (koncept -> veřejná)', (await zkus(() => presunZaznam(col('stranky-koncepty').doc('p1'), col('stranky').doc('p1'), st))) === 'ok' && (await existuje('denik/alice/stranky/p1')) && !(await existuje('denik/alice/stranky-koncepty/p1')) && (await pocitadlo()) === 9);
  ok('stránka do koše a zpět do konceptů', (await zkus(async () => { await presunZaznam(col('stranky').doc('p1'), col('stranky-kos').doc('p1'), st); await presunZaznam(col('stranky-kos').doc('p1'), col('stranky-koncepty').doc('p1'), st); })) === 'ok' && (await pocitadlo()) === 9);
  // me549: vzkazník je zrušený, pravidla nový vzkaz odmítnou a počítadlo se nehne
  ok('zrušený vzkazník: nový vzkaz neprojde', (await zkus(() => zapisZaznam(col('vzkazy-nove').doc('v1'), { text: 'ahoj', createdAt: Date.now() }))) !== 'ok' && !(await existuje('denik/alice/vzkazy-nove/v1')) && (await pocitadlo()) === 9, await pocitadlo());

  ok('příspěvků podle počítadla 8 (n1, n2 dvakrát, s1–s3, nikdy, m1; stránky a vzkazy ne)', (await prispevku()) === 8, await prispevku());
  console.log('\n== Trvalé smazání příspěvku (me500)');
  ok('smazání příspěvku z koše ubere jedna', (await zkus(() => smazPrispevek('denik/alice', 'nikdy'))) === 'ok' && !(await existuje('denik/alice/galerie-v2-kos/nikdy')) && (await prispevku()) === 7, await prispevku());
  ok('smazání živého příspěvku ubere jedna', (await zkus(() => smazPrispevek('denik/alice', 's3'))) === 'ok' && !(await existuje('denik/alice/galerie-v2/s3')) && (await prispevku()) === 6, await prispevku());
  ok('smazání neexistujícího nic nezmění', (await zkus(() => smazPrispevek('denik/alice', 'neni'))) === 'ok' && (await prispevku()) === 6, await prispevku());
  ok('smazání záznamu z doby před počítadlem projde', (await zkus(() => smazPrispevek('denik/alice', 'stary'))) === 'ok' && !(await existuje('denik/alice/galerie-v2/stary')), await prispevku());
  ok('tři smazání naráz (vysypání koše) jdou po sobě', (await zkus(() => Promise.all(['s1', 's2', 'm1'].map(id => smazPrispevek('denik/alice', id))))) === 'ok' && (await prispevku()) === 2, await prispevku());

  console.log('\n== Limity verze (me500)');
  await env.withSecurityRulesDisabled(c => c.firestore().doc('zaznamy/alice').set({ pocet: 20, posledni: 'x', ted: 50 }));
  const lp = await zkus(() => zapisZaznam(col('galerie-v2').doc('padesaty-prvni'), zaznam('padesaty-prvni')));
  ok('plný deník zdarma (50): aplikace sama odmítne s hláškou o limitu příspěvků', lp === 'limit-prispevku', lp);
  ok('plný deník: nová stránka pořád jde', (await zkus(() => zapisZaznam(col('stranky').doc('p9'), st))) === 'ok');
  await env.withSecurityRulesDisabled(c => c.firestore().doc('zaznamy/alice').set({ pocet: 20, posledni: 'x', ted: 5, dnes: 200, cas: new Date() }));
  prvniTyden = false;
  const ld = await zkus(() => zapisZaznam(col('galerie-v2').doc('dvacaty-prvni'), zaznam('dvacaty-prvni')));
  ok('po prvním týdnu: 201. příspěvek dnes aplikace odmítne s hláškou o denním limitu', ld === 'limit-den', ld);
  prvniTyden = true;
  ok('první týden: 201. příspěvek dnes projde (deník je den starý)', (await zkus(() => zapisZaznam(col('galerie-v2').doc('dvacaty-prvni'), zaznam('dvacaty-prvni')))) === 'ok' && (await prispevku()) === 6, await prispevku());

  console.log('\n== Stropy');
  // me554: strop platí za 30denní období (pocet - obdobiOd); tady období běží 5 dní a je plné
  await env.withSecurityRulesDisabled(c => c.firestore().doc('zaznamy/alice').set({ pocet: 2000, posledni: 'x', obdobi: new Date(Date.now() - 5 * DEN), obdobiOd: 0 }));
  const v = await zkus(() => zapisZaznam(col('galerie-v2').doc('nad-strop'), zaznam('nad-strop')));
  ok('skrytá pojistka (2000 dokumentů za 30 dní): nový záznam aplikace sama odmítne s hláškou', v === 'limit-zaznamu', v);
  ok('na stropu jde dál upravovat', (await zkus(() => zapisZaznam(col('galerie-v2').doc('n1'), zaznam('n1', { title: 'na stropu' })))) === 'ok');
  ok('na stropu jde dál mazat do koše', (await zkus(() => presunZaznam(col('galerie-v2').doc('jen-live'), col('galerie-v2-kos').doc('jen-live'), zaznam('jen-live', { deleted: true })))) === 'ok');
  stav = 'placeno'; // aplikace si myslí, že má předplatné, ale v databázi žádné není
  const v2 = await zkus(() => zapisZaznam(col('galerie-v2').doc('podvod'), zaznam('podvod')));
  ok('aplikace přesvědčená o předplatném, které není: odmítnou to pravidla', v2 !== 'ok' && !(await existuje('denik/alice/galerie-v2/podvod')), v2);
  await env.withSecurityRulesDisabled(c => c.firestore().doc('predplatne/alice').set({ do: new Date(Date.now() + 100 * DEN), typ: 'rocni', updatedAt: Date.now() }));
  ok('se skutečným předplatným záznam číslo 2001 projde', (await zkus(() => zapisZaznam(col('galerie-v2').doc('placeny'), zaznam('placeny')))) === 'ok' && (await pocitadlo()) === 2001, await pocitadlo());

  console.log('\n== Strop za 30 dní (me554)');
  const cit = async () => { let v = null; await env.withSecurityRulesDisabled(async c => { v = (await c.firestore().doc('zaznamy/alice').get()).data(); }); return v; };
  await env.withSecurityRulesDisabled(c => c.firestore().doc('predplatne/alice').delete());
  stav = 'zdarma';
  await env.withSecurityRulesDisabled(c => c.firestore().doc('zaznamy/alice').set({ pocet: 2000, posledni: 'x', ted: 5, obdobi: new Date(Date.now() - 31 * DEN), obdobiOd: 0 }));
  ok('po 30 dnech: plné období skončilo, nový záznam projde a začne nové období', (await zkus(() => zapisZaznam(col('galerie-v2').doc('nove-obdobi'), zaznam('nove-obdobi')))) === 'ok' && (await cit()).obdobiOd === 2000 && (await cit()).pocet === 2001, JSON.stringify(await cit()));
  ok('další záznam pokračuje v novém období', (await zkus(() => zapisZaznam(col('galerie-v2').doc('nove-obdobi2'), zaznam('nove-obdobi2')))) === 'ok' && (await cit()).obdobiOd === 2000 && (await cit()).pocet === 2002, JSON.stringify(await cit()));
  ok('smazání příspěvku období nezmění', (await zkus(() => smazPrispevek('denik/alice', 'nove-obdobi2'))) === 'ok' && (await cit()).obdobiOd === 2000 && (await cit()).ted === 6, JSON.stringify(await cit()));
  await env.withSecurityRulesDisabled(c => c.firestore().doc('zaznamy/alice').set({ pocet: 2500, posledni: 'x', ted: 5 }));
  ok('starší počítadlo bez období (2500 za celou dobu): nový záznam projde a začne období', (await zkus(() => zapisZaznam(col('galerie-v2').doc('stare-pocitadlo'), zaznam('stare-pocitadlo')))) === 'ok' && (await cit()).obdobiOd === 2500, JSON.stringify(await cit()));
  ok('stránka v témže období', (await zkus(() => zapisZaznam(col('stranky-koncepty').doc('p554'), st))) === 'ok' && (await cit()).obdobiOd === 2500 && (await cit()).pocet === 2502, JSON.stringify(await cit()));

  console.log('\n' + (zle ? 'UKLÁDÁNÍ: NĚCO NEPROŠLO (' + zle + ')' : 'ukládání: vše prošlo'));
  await env.cleanup();
  process.exit(zle ? 1 : 0);
})().catch(e => { console.error('TEST SPADL:', e); process.exit(2); });
