/* nothings.me – me599: only chosen posts on the shared feed (nothings.me front page and Journals).
   Entry field naNothings (true/false) and meta field feedVyber (true/false). Only the owner sets them,
   only as yes/no, and the public query the wall uses (deleted == false && naNothings == true) is allowed. */
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { setLogLevel } = require('firebase/app'); setLogLevel('silent');
const { doc, setDoc, getDoc, getDocs, collection, query, where, orderBy, limit, writeBatch, Timestamp, increment, serverTimestamp } = require('firebase/firestore');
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
  await env.withSecurityRulesDisabled(async c => {
    const d = c.firestore();
    await setDoc(doc(d, 'denik', 'alice'), { uid: 'uidA', createdAt: Timestamp.fromMillis(Date.now() - 3600 * 1000) });
    await setDoc(doc(d, 'ucty', 'uidA'), { jmeno: 'alice', email: 'alice@example.com', createdAt: Date.now() });
    await setDoc(doc(d, 'denik', 'mallory'), { uid: 'uidM', createdAt: Timestamp.fromMillis(Date.now() - 3600 * 1000) });
    await setDoc(doc(d, 'ucty', 'uidM'), { jmeno: 'mallory', email: 'mallory@example.com', createdAt: Date.now() });
  });
  const G = 'galerie-v2', K = 'galerie-v2-koncepty', KOS = 'galerie-v2-kos';
  const zaznam = (id, extra) => Object.assign({ id: id, date: '2026-12-07', title: 'post ' + id, notes: '<p>text</p>', deleted: false, updatedAt: Date.now() }, extra || {});
  let n = 0;
  const novy = (c, kolekce, id, data) => { const b = writeBatch(db(c)); b.set(doc(db(c), 'zaznamy', 'alice'), { pocet: n + 1, posledni: kolekce + '/' + id, ted: increment(1), dnes: increment(1), cas: serverTimestamp() }, { merge: true }); b.set(doc(db(c), 'denik', 'alice', kolekce, id), data); return b.commit().then(() => { n++; }); };
  const presun = (c, z, kam, id, data) => { const b = writeBatch(db(c)); b.delete(doc(db(c), 'denik', 'alice', z, id)); b.set(doc(db(c), 'denik', 'alice', kam, id), data); return b.commit(); };

  console.log('\n== PŘÍSPĚVEK: naNothings');
  await pokus('vlastník založí příspěvek vybraný na nothings.me', true, () => novy(A, G, 'p1', zaznam('p1', { naNothings: true })));
  await pokus('vlastník založí příspěvek bez výběru', true, () => novy(A, G, 'p2', zaznam('p2')));
  await pokus('vlastník výběr zapne u existujícího příspěvku', true, () => setDoc(doc(db(A), 'denik', 'alice', G, 'p2'), zaznam('p2', { naNothings: true })));
  await pokus('vlastník výběr vypne (false)', true, () => setDoc(doc(db(A), 'denik', 'alice', G, 'p2'), zaznam('p2', { naNothings: false })));
  await pokus('vlastník výběr smaže (null)', true, () => setDoc(doc(db(A), 'denik', 'alice', G, 'p2'), zaznam('p2', { naNothings: null })));
  await pokus('naNothings jako text neprojde', false, () => setDoc(doc(db(A), 'denik', 'alice', G, 'p2'), zaznam('p2', { naNothings: 'ano' })));
  await pokus('naNothings jako číslo neprojde', false, () => setDoc(doc(db(A), 'denik', 'alice', G, 'p2'), zaznam('p2', { naNothings: 1 })));
  await pokus('cizí přihlášený výběr nezapne', false, () => setDoc(doc(db(M), 'denik', 'alice', G, 'p2'), zaznam('p2', { naNothings: true })));
  await pokus('nepřihlášený výběr nezapne', false, () => setDoc(doc(db(ANON), 'denik', 'alice', G, 'p2'), zaznam('p2', { naNothings: true })));
  await pokus('vybraný koncept jde založit', true, () => novy(A, K, 'k1', zaznam('k1', { koncept: true, naNothings: true })));
  await pokus('vybraný koncept jde zveřejnit (přesun)', true, () => presun(A, K, G, 'k1', zaznam('k1', { koncept: false, naNothings: true })));
  await pokus('vybraný příspěvek jde do koše (přesun)', true, () => presun(A, G, KOS, 'k1', zaznam('k1', { deleted: true, naNothings: true })));

  console.log('\n== DOTAZ ZDI (veřejnost)');
  await pokus('nepřihlášený vypíše vybrané (deleted == false, naNothings == true)', true, () => getDocs(query(collection(db(ANON), 'denik', 'alice', G), where('deleted', '==', false), where('naNothings', '==', true))));
  await pokus('totéž s řazením podle data a limitem', true, () => getDocs(query(collection(db(ANON), 'denik', 'alice', G), where('deleted', '==', false), where('naNothings', '==', true), orderBy('date', 'desc'), limit(40))));
  await pokus('bez deleted == false dotaz neprojde', false, () => getDocs(query(collection(db(ANON), 'denik', 'alice', G), where('naNothings', '==', true))));
  await pokus('dotaz na vybrané v koši neprojde', false, () => getDocs(query(collection(db(ANON), 'denik', 'alice', KOS), where('deleted', '==', false), where('naNothings', '==', true))));
  await pokus('dotaz na vybrané koncepty neprojde', false, () => getDocs(query(collection(db(ANON), 'denik', 'alice', K), where('deleted', '==', false), where('naNothings', '==', true))));
  await pokus('dotaz vrátí jen vybraný příspěvek', true, async () => {
    const s = await getDocs(query(collection(db(ANON), 'denik', 'alice', G), where('deleted', '==', false), where('naNothings', '==', true)));
    const ids = s.docs.map(d => d.id).sort().join(',');
    if (ids !== 'p1') throw new Error('vráceno: ' + ids);
  });

  console.log('\n== META: feedVyber');
  await pokus('vlastník zapne Jen vybrané', true, () => setDoc(doc(db(A), 'denik', 'alice', G, 'meta'), { meta: true, feedVyber: true, updatedAt: Date.now() }, { merge: true }));
  await pokus('vlastník vrátí Všechny', true, () => setDoc(doc(db(A), 'denik', 'alice', G, 'meta'), { meta: true, feedVyber: false, updatedAt: Date.now() }, { merge: true }));
  await pokus('feedVyber jako text neprojde', false, () => setDoc(doc(db(A), 'denik', 'alice', G, 'meta'), { meta: true, feedVyber: 'ano' }, { merge: true }));
  await pokus('cizí přihlášený feedVyber nezmění', false, () => setDoc(doc(db(M), 'denik', 'alice', G, 'meta'), { meta: true, feedVyber: false }, { merge: true }));
  await pokus('nepřihlášený feedVyber nezmění', false, () => setDoc(doc(db(ANON), 'denik', 'alice', G, 'meta'), { meta: true, feedVyber: false }, { merge: true }));
  await pokus('nepřihlášený meta s feedVyber přečte (zeď ji potřebuje)', true, () => getDoc(doc(db(ANON), 'denik', 'alice', G, 'meta')));
  console.log('\n== META: everything (me721)');
  await pokus('vlastník zapne everything', true, () => setDoc(doc(db(A), 'denik', 'alice', G, 'meta'), { meta: true, everything: true, updatedAt: Date.now() }, { merge: true }));
  await pokus('vlastník vypne everything', true, () => setDoc(doc(db(A), 'denik', 'alice', G, 'meta'), { meta: true, everything: false }, { merge: true }));
  await pokus('everything jako text neprojde', false, () => setDoc(doc(db(A), 'denik', 'alice', G, 'meta'), { meta: true, everything: 'ano' }, { merge: true }));
  console.log('\n== META: everythingKde (me722)');
  await pokus('vlastník dá everything do menu', true, () => setDoc(doc(db(A), 'denik', 'alice', G, 'meta'), { meta: true, everythingKde: { vMenu: true, vPaticce: false, poradi: 30 }, updatedAt: Date.now() }, { merge: true }));
  await pokus('everythingKde s cizím údajem neprojde', false, () => setDoc(doc(db(A), 'denik', 'alice', G, 'meta'), { meta: true, everythingKde: { vMenu: true, nazev: 'x' } }, { merge: true }));
  await pokus('everythingKde s textem místo ano/ne neprojde', false, () => setDoc(doc(db(A), 'denik', 'alice', G, 'meta'), { meta: true, everythingKde: { vMenu: 'ano' } }, { merge: true }));
  await pokus('everythingKde jako text neprojde', false, () => setDoc(doc(db(A), 'denik', 'alice', G, 'meta'), { meta: true, everythingKde: 'menu' }, { merge: true }));
  await pokus('cizí přihlášený everything do menu nedá', false, () => setDoc(doc(db(M), 'denik', 'alice', G, 'meta'), { meta: true, everythingKde: { vMenu: true } }, { merge: true }));
  await pokus('cizí přihlášený everything nezapne', false, () => setDoc(doc(db(M), 'denik', 'alice', G, 'meta'), { meta: true, everything: true }, { merge: true }));
  console.log('\n== META: písma (me779)');
  const pismo = (c, x) => setDoc(doc(db(c), 'denik', 'alice', G, 'meta'), Object.assign({ meta: true }, x), { merge: true });
  await pokus('vlastník zvolí obě písma', true, () => pismo(A, { pismoNadpisu: 'mono', pismoTextu: 'spectral', updatedAt: Date.now() }));
  await pokus('vlastník je vrátí', true, () => pismo(A, { pismoNadpisu: 'spectral', pismoTextu: 'satoshi' }));
  await pokus('neznámé písmo nadpisů neprojde', false, () => pismo(A, { pismoNadpisu: 'comic' }));
  await pokus('neznámé písmo textu neprojde', false, () => pismo(A, { pismoTextu: 'x; } body { display: none' }));
  await pokus('písmo jako číslo neprojde', false, () => pismo(A, { pismoTextu: 1 }));
  await pokus('cizí přihlášený písmo nezmění', false, () => pismo(M, { pismoNadpisu: 'mono' }));
  await pokus('nepřihlášený písmo nezmění', false, () => pismo(ANON, { pismoTextu: 'mono' }));
  console.log('\n== META: pruvodce (me640)');
  await pokus('vlastník uloží stav průvodce', true, () => setDoc(doc(db(A), 'denik', 'alice', G, 'meta'), { meta: true, pruvodce: { vypnuto: true, posts: '2026-12-12' }, updatedAt: Date.now() }, { merge: true }));
  await pokus('pruvodce jako text neprojde', false, () => setDoc(doc(db(A), 'denik', 'alice', G, 'meta'), { meta: true, pruvodce: 'ano' }, { merge: true }));
  await pokus('pruvodce s 13 klíči neprojde', false, () => setDoc(doc(db(A), 'denik', 'alice', G, 'meta'), { meta: true, pruvodce: Object.fromEntries(Array.from({ length: 13 }, (_, i) => ['k' + i, '2026-12-12'])) }));
  await pokus('cizí přihlášený pruvodce nezmění', false, () => setDoc(doc(db(M), 'denik', 'alice', G, 'meta'), { meta: true, pruvodce: { vypnuto: false } }, { merge: true }));

  console.log('feed599: pokusů ' + pocet + ', nesedí ' + zle);
  await env.cleanup(); process.exit(zle ? 1 : 0);
})().catch(e => { console.error('TEST SPADL:', e); process.exit(2); });
