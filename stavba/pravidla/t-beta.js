/* nothings.me – BETA DENÍK (skutečné datum konce bety, jak je v balíku), me500.
   Pouští se z pust.sh po hlavních testech. Hlavní testy běží s datem bety posunutým
   do minulosti (jejich deníky jsou ve verzi zdarma). Tady se zkouší deník založený
   před koncem bety: má trvale strop 100 příspěvků a 300 fotek, psát smí i po letech. */
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { setLogLevel } = require('firebase/app'); setLogLevel('silent');
const { doc, setDoc, writeBatch, Timestamp, serverTimestamp } = require('firebase/firestore');
const SLOZKA = path.join(__dirname, 'pravidla-pod-testem'), DEN = 24 * 3600 * 1000;
let zle = 0, pocet = 0;
const pokus = async (popis, maProjit, akce) => { let proslo; try { await akce(); proslo = true; } catch (e) { proslo = false; } pocet++; if (proslo !== maProjit) zle++; console.log((proslo === maProjit ? 'ok    ' : (proslo ? 'DÍRA  ' : 'ROZBITO')) + ' | ' + (maProjit ? 'má projít ' : 'má odmítnout') + ' | ' + popis); };
(async () => {
  const pravidla = fs.readFileSync(path.join(SLOZKA, 'firestore-beta.rules'), 'utf8');
  const m = /timestamp\.date\((\d+), (\d+), (\d+)\)/.exec(pravidla);
  const konec = m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : 0;
  console.log('\n== BETA DENÍK: konec bety v pravidlech ' + (m ? m[1] + '-' + m[2] + '-' + m[3] : 'NENALEZEN'));
  if (!m) { console.log('ROZBITO | v pravidlech chybí datum konce bety'); process.exit(1); }
  const env = await initializeTestEnvironment({ projectId: 'demo-nothings', firestore: { rules: pravidla, host: '127.0.0.1', port: 8085 } });
  await env.clearFirestore();
  const g = { firebase: { sign_in_provider: 'google.com' } };
  const kdo = (uid, email) => env.authenticatedContext(uid, Object.assign({ email: email, email_verified: true }, g));
  const S = kdo('uidS', 'stary@example.com'), B = kdo('uidB', 'blok@example.com'), M = kdo('uidM', 'mallory@example.com');
  const db = c => c.firestore(), ted = Date.now();
  // Deník založený 10 dní před koncem bety (a aspoň 8 dní zpátky, ať neplatí první týden).
  const zalozeno = Math.min(konec - 10 * DEN, ted - 8 * DEN);
  await env.withSecurityRulesDisabled(async c => {
    const d = c.firestore();
    for (const [j, u] of [['stary', 'uidS'], ['blok', 'uidB']]) {
      await setDoc(doc(d, 'denik', j), { uid: u, createdAt: Timestamp.fromMillis(zalozeno) });
      await setDoc(doc(d, 'ucty', u), { jmeno: j, email: j + '@example.com', createdAt: zalozeno });
      await setDoc(doc(d, 'denik', j, 'galerie-v2', 'e1'), { id: 'e1', title: 'x', notes: '<p>a</p>', deleted: false, updatedAt: ted });
    }
    await setDoc(doc(d, 'blokovane', 'blok'), { createdAt: ted });
  });
  const natvrdo = f => env.withSecurityRulesDisabled(c => f(c.firestore()));
  const zaznam = id => ({ id: id, title: 'nový', notes: '<p>text</p>', deleted: false, updatedAt: Date.now() });
  const novy = async (c, jmeno, id, n, t, dn) => { const b = writeBatch(db(c)); b.set(doc(db(c), 'zaznamy', jmeno), { pocet: n, posledni: 'galerie-v2/' + id, ted: t, dnes: dn || 1, cas: serverTimestamp() }); b.set(doc(db(c), 'denik', jmeno, 'galerie-v2', id), zaznam(id)); await b.commit(); };
  const rezervuj = async (c, uid, soubor, n) => { const b = writeBatch(db(c)); b.set(doc(db(c), 'fotky', uid), { pocet: n, posledni: soubor }); b.set(doc(db(c), 'fotky', uid, 'soubory', soubor), { createdAt: serverTimestamp() }); await b.commit(); };
  await pokus('beta deník bez předplatného přepíše záznam', true, () => setDoc(doc(db(S), 'denik', 'stary', 'galerie-v2', 'e1'), zaznam('e1')));
  await pokus('beta deník přidá nový příspěvek (s počítadlem)', true, () => novy(S, 'stary', 'n1', 1, 1));
  await pokus('nový příspěvek bez počítadla pořád nejde', false, () => setDoc(doc(db(S), 'denik', 'stary', 'galerie-v2', 'n2'), zaznam('n2')));
  await natvrdo(d => setDoc(doc(d, 'zaznamy', 'stary'), { pocet: 120, posledni: 'x', ted: 99 }));
  await pokus('beta deník: příspěvek číslo 100 (poslední povolený)', true, () => novy(S, 'stary', 'n3', 121, 100));
  await pokus('beta deník: příspěvek číslo 101', false, () => novy(S, 'stary', 'n4', 122, 101, 2));
  await natvrdo(d => setDoc(doc(d, 'fotky', 'uidS'), { pocet: 299, posledni: 'x.jpg' }));
  await pokus('beta deník: fotka číslo 300 (poslední povolená)', true, () => rezervuj(S, 'uidS', 's300.jpg', 300));
  await pokus('beta deník: fotka číslo 301', false, () => rezervuj(S, 'uidS', 's301.jpg', 301));
  await pokus('zablokovaný deník psát nesmí', false, () => setDoc(doc(db(B), 'denik', 'blok', 'galerie-v2', 'e1'), zaznam('e1')));
  await pokus('cizí člověk do deníku psát nesmí', false, () => setDoc(doc(db(M), 'denik', 'stary', 'galerie-v2', 'e1'), zaznam('e1')));
  await pokus('vlastník si nezapíše předplatné', false, () => setDoc(doc(db(S), 'predplatne', 'stary'), { do: Timestamp.fromMillis(ted + 999 * DEN), typ: 'dozivotni' }));
  console.log('beta: pokusů ' + pocet + ', nesedí ' + zle);
  await env.cleanup(); process.exit(zle ? 1 : 0);
})().catch(e => { console.error('TEST SPADL:', e); process.exit(2); });
