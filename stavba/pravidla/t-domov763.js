/* nothings.me – me763: a page as the journal's home (field domov of a page): only true, never on a link to another site, only the owner. */
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { setLogLevel } = require('firebase/app'); setLogLevel('silent');
const { doc, setDoc, getDoc, getDocs, deleteDoc, updateDoc, collection, serverTimestamp, Timestamp, deleteField, writeBatch } = require('firebase/firestore');
const SLOZKA = path.join(__dirname, 'pravidla-pod-testem');
let zle = 0, pocet = 0;
const pokus = async (popis, maProjit, akce) => { let proslo; try { await akce(); proslo = true; } catch (e) { proslo = false; } pocet++; if (proslo !== maProjit) zle++; console.log((proslo === maProjit ? 'ok    | ' : (proslo ? 'DÍRA   | ' : 'ROZBITO | ')) + popis); };
(async () => {
  const pravidla = fs.readFileSync(path.join(SLOZKA, 'firestore.rules'), 'utf8');
  const env = await initializeTestEnvironment({ projectId: 'demo-nothings', firestore: { rules: pravidla, host: '127.0.0.1', port: 8085 } });
  for (let i = 0; ; i++) { try { await env.clearFirestore(); break; } catch (e) { if (i >= 4) throw e; await new Promise(r => setTimeout(r, 1000)); } }
  const g = { firebase: { sign_in_provider: 'google.com' } };
  const kdo = (uid, email) => env.authenticatedContext(uid, Object.assign({ email: email, email_verified: true }, g));
  const A = kdo('uidA', 'alice@example.com'), M = kdo('uidM', 'mallory@example.com');
  const strana = (extra) => Object.assign({ slug: 'now', nazev: 'Now', html: '', createdAt: Date.now(), updatedAt: Date.now() }, extra || {});
  await env.withSecurityRulesDisabled(async c => {
    const d = c.firestore();
    await setDoc(doc(d, 'denik', 'alice'), { uid: 'uidA', createdAt: Timestamp.fromMillis(Date.now() - 3600 * 1000) });
    await setDoc(doc(d, 'ucty', 'uidA'), { jmeno: 'alice', email: 'alice@example.com', createdAt: Date.now() });
    await setDoc(doc(d, 'denik', 'mallory'), { uid: 'uidM', createdAt: Timestamp.fromMillis(Date.now() - 3600 * 1000) });
    await setDoc(doc(d, 'ucty', 'uidM'), { jmeno: 'mallory', email: 'mallory@example.com', createdAt: Date.now() });
    await setDoc(doc(d, 'denik', 'alice', 'stranky', 's1'), strana());
    await setDoc(doc(d, 'denik', 'alice', 'stranky', 'web1'), strana({ slug: 'site-web1', nazev: 'Shop', odkaz: 'https://shop.example.com/' }));
  });
  const P = (c, kol, id) => doc(c.firestore(), 'denik', 'alice', kol, id);
  console.log('\n== HOME (me763)');
  await pokus('the owner makes a page home', true, () => setDoc(P(A, 'stranky', 's1'), strana({ domov: true })));
  await pokus('and takes it back (the field goes away)', true, () => setDoc(P(A, 'stranky', 's1'), strana()));
  await pokus('domov false is not stored', false, () => setDoc(P(A, 'stranky', 's1'), strana({ domov: false })));
  await pokus('domov as text does not pass', false, () => setDoc(P(A, 'stranky', 's1'), strana({ domov: 'yes' })));
  await pokus('a link to another site cannot be home', false, () => setDoc(P(A, 'stranky', 'web1'), strana({ slug: 'site-web1', nazev: 'Shop', odkaz: 'https://shop.example.com/', domov: true })));
  await pokus('a stranger cannot make a page home', false, () => setDoc(P(M, 'stranky', 's1'), strana({ domov: true })));
  console.log('domov763: pokusů ' + pocet + ', nesedí ' + zle);
  await env.cleanup();
  process.exit(zle ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
