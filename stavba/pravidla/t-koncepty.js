/* nothings.me – koncepty příspěvků (me184) a volby deníku v meta (me218).
   Koncept vidí jen vlastník; veřejnost ani cizí přihlášený do něj nesmí nahlédnout,
   ani dotazem na celou kolekci. Zveřejnění a návrat do konceptů je přesun jedním zápisem. */
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { setLogLevel } = require('firebase/app'); setLogLevel('silent');
const { doc, setDoc, getDoc, getDocs, deleteDoc, collection, query, where, writeBatch, Timestamp, increment, serverTimestamp } = require('firebase/firestore');
const SLOZKA = path.join(__dirname, 'pravidla-pod-testem');
let zle = 0, pocet = 0;
const pokus = async (popis, maProjit, akce) => { let proslo; try { await akce(); proslo = true; } catch (e) { proslo = false; } pocet++; if (proslo !== maProjit) zle++; console.log((proslo === maProjit ? 'ok    | ' : (proslo ? 'DÍRA   | ' : 'ROZBITO | ')) + popis); };
(async () => {
  const pravidla = fs.readFileSync(path.join(SLOZKA, 'firestore.rules'), 'utf8');
  const env = await initializeTestEnvironment({ projectId: 'demo-nothings', firestore: { rules: pravidla, host: '127.0.0.1', port: 8085 } });
  await env.clearFirestore();
  const g = { firebase: { sign_in_provider: 'google.com' } };
  const kdo = (uid, email) => env.authenticatedContext(uid, Object.assign({ email: email, email_verified: true }, g));
  const A = kdo('uidA', 'alice@example.com'), M = kdo('uidM', 'mallory@example.com'), ANON = env.unauthenticatedContext();
  const db = c => c.firestore();
  // Čerstvý deník ve zkušební době (smí psát), počítadlo záznamů na nule.
  await env.withSecurityRulesDisabled(async c => {
    const d = c.firestore();
    await setDoc(doc(d, 'denik', 'alice'), { uid: 'uidA', createdAt: Timestamp.fromMillis(Date.now() - 3600 * 1000) });
    await setDoc(doc(d, 'ucty', 'uidA'), { jmeno: 'alice', email: 'alice@example.com', createdAt: Date.now() });
    await setDoc(doc(d, 'denik', 'mallory'), { uid: 'uidM', createdAt: Timestamp.fromMillis(Date.now() - 3600 * 1000) });
    await setDoc(doc(d, 'ucty', 'uidM'), { jmeno: 'mallory', email: 'mallory@example.com', createdAt: Date.now() });
  });
  const zaznam = (id, extra) => Object.assign({ id: id, title: 'tajný koncept', notes: '<p>ještě není hotové</p>', deleted: false, koncept: true, updatedAt: Date.now() }, extra || {});
  let n = 0;
  const novy = (c, kolekce, id, data) => { const b = writeBatch(db(c)); b.set(doc(db(c), 'zaznamy', 'alice'), { pocet: n + 1, posledni: kolekce + '/' + id, ted: increment(1), dnes: increment(1), cas: serverTimestamp() }, { merge: true }); b.set(doc(db(c), 'denik', 'alice', kolekce, id), data); return b.commit().then(() => { n++; }); };
  const presun = (c, z, kam, id, data) => { const b = writeBatch(db(c)); b.delete(doc(db(c), 'denik', 'alice', z, id)); b.set(doc(db(c), 'denik', 'alice', kam, id), data); return b.commit(); };
  const K = 'galerie-v2-koncepty', G = 'galerie-v2';

  console.log('\n== KONCEPTY PŘÍSPĚVKŮ');
  await pokus('vlastník založí nový koncept', true, () => novy(A, K, 'k1', zaznam('k1')));
  await pokus('vlastník si koncept přečte', true, () => getDoc(doc(db(A), 'denik', 'alice', K, 'k1')));
  await pokus('nepřihlášený koncept nepřečte', false, () => getDoc(doc(db(ANON), 'denik', 'alice', K, 'k1')));
  await pokus('nepřihlášený nevypíše koncepty dotazem', false, () => getDocs(collection(db(ANON), 'denik', 'alice', K)));
  await pokus('nepřihlášený nevypíše koncepty ani s deleted == false', false, () => getDocs(query(collection(db(ANON), 'denik', 'alice', K), where('deleted', '==', false))));
  await pokus('cizí přihlášený koncept nepřečte', false, () => getDoc(doc(db(M), 'denik', 'alice', K, 'k1')));
  await pokus('cizí přihlášený koncept nepřepíše', false, () => setDoc(doc(db(M), 'denik', 'alice', K, 'k1'), zaznam('k1', { title: 'hack' })));
  await pokus('cizí přihlášený koncept nesmaže', false, () => deleteDoc(doc(db(M), 'denik', 'alice', K, 'k1')));
  await pokus('cizí přihlášený nezaloží koncept v cizím deníku', false, () => setDoc(doc(db(M), 'denik', 'alice', K, 'k2'), zaznam('k2')));
  await pokus('vlastník koncept upraví', true, () => setDoc(doc(db(A), 'denik', 'alice', K, 'k1'), zaznam('k1', { title: 'upravený' })));
  await pokus('příliš dlouhý text konceptu neprojde', false, () => setDoc(doc(db(A), 'denik', 'alice', K, 'k1'), zaznam('k1', { notes: 'x'.repeat(200001) })));
  await pokus('zveřejněný příspěvek nejde zkopírovat bez počítadla (obejití limitu)', false, () => setDoc(doc(db(A), 'denik', 'alice', G, 'k1'), zaznam('k1', { koncept: false })));
  await pokus('vlastník koncept zveřejní (přesun jedním zápisem)', true, () => presun(A, K, G, 'k1', zaznam('k1', { koncept: false })));
  await pokus('po zveřejnění ho přečte kdokoli', true, () => getDoc(doc(db(ANON), 'denik', 'alice', G, 'k1')));
  await pokus('vlastník ho vrátí do konceptů', true, () => presun(A, G, K, 'k1', zaznam('k1')));
  await pokus('po vrácení ho nepřihlášený nepřečte', false, () => getDoc(doc(db(ANON), 'denik', 'alice', K, 'k1')));
  await pokus('po vrácení není ve veřejné kolekci', true, async () => { const s = await getDoc(doc(db(A), 'denik', 'alice', G, 'k1')); if (s.exists()) throw new Error('zůstal'); });
  await pokus('koncept jde do koše', true, () => presun(A, K, 'galerie-v2-kos', 'k1', zaznam('k1', { deleted: true })));
  await pokus('cizí přihlášený nepřesune svůj záznam do cizích konceptů', false, () => presun(M, G, K, 'zz', zaznam('zz')));

  console.log('\n== VOLBY DENÍKU V META');
  await pokus('vlastník uloží Text na kartách', true, () => setDoc(doc(db(A), 'denik', 'alice', G, 'meta'), { meta: true, kartyText: true, updatedAt: Date.now() }, { merge: true }));
  await pokus('nepřihlášený meta přečte (deník ji potřebuje)', true, () => getDoc(doc(db(ANON), 'denik', 'alice', G, 'meta')));
  await pokus('vlastník uloží seznam stránek (me516)', true, () => setDoc(doc(db(A), 'denik', 'alice', G, 'meta'), { meta: true, strankySeznam: { zapnuto: true, uvod: '', nazev: '', vMenu: false, vPaticce: true, poradi: 40, skupiny: { s1: 'Shop' }, naSeznamu: { s2: true } }, updatedAt: Date.now() }, { merge: true }));
  await pokus('seznam stránek s cizím polem neprojde', false, () => setDoc(doc(db(A), 'denik', 'alice', G, 'meta'), { meta: true, strankySeznam: { zapnuto: true, html: '<b>x</b>' }, updatedAt: Date.now() }, { merge: true }));
  await pokus('seznam stránek se špatným typem neprojde', false, () => setDoc(doc(db(A), 'denik', 'alice', G, 'meta'), { meta: true, strankySeznam: 'ano', updatedAt: Date.now() }, { merge: true }));
  await pokus('cizí přihlášený seznam stránek nezmění', false, () => setDoc(doc(db(M), 'denik', 'alice', G, 'meta'), { meta: true, strankySeznam: { zapnuto: false } }, { merge: true }));
  await pokus('cizí přihlášený meta nezmění', false, () => setDoc(doc(db(M), 'denik', 'alice', G, 'meta'), { meta: true, kartyText: false }, { merge: true }));
  await pokus('nepřihlášený meta nezmění', false, () => setDoc(doc(db(ANON), 'denik', 'alice', G, 'meta'), { meta: true, kartyText: false }, { merge: true }));

  console.log('koncepty: pokusů ' + pocet + ', nesedí ' + zle);
  await env.cleanup(); process.exit(zle ? 1 : 0);
})().catch(e => { console.error('TEST SPADL:', e); process.exit(2); });
