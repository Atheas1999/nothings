/* nothings.me – blog služby (blog.nothings.me). Jméno „blog" je vyhrazené:
   založit ho smí jen správce, pak se chová jako každý jiný deník. */
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { setLogLevel } = require('firebase/app'); setLogLevel('silent');
const { doc, setDoc, getDoc, deleteDoc, writeBatch, serverTimestamp, increment } = require('firebase/firestore');
const SLOZKA = path.join(__dirname, 'pravidla-pod-testem');
let zle = 0, pocet = 0;
const pokus = async (popis, maProjit, akce) => { let proslo; try { await akce(); proslo = true; } catch (e) { proslo = false; } pocet++; if (proslo !== maProjit) zle++; console.log((proslo === maProjit ? 'ok    | ' : 'ROZBITO | ') + popis); };
(async () => {
  const pravidla = fs.readFileSync(path.join(SLOZKA, 'firestore.rules'), 'utf8');
  const spravceMail = (/request\.auth\.token\.email in \[\s*'([^']+)'/.exec(pravidla) || [])[1];
  console.log('\n== BLOG SLUŽBY');
  if (!spravceMail) { console.log('ROZBITO | v pravidlech jsem nenašel správce'); process.exit(1); }
  const env = await initializeTestEnvironment({ projectId: 'demo-nothings', firestore: { rules: pravidla, host: '127.0.0.1', port: 8085 } });
  await env.clearFirestore();
  const g = { firebase: { sign_in_provider: 'google.com' } };
  const kdo = (uid, email, extra) => env.authenticatedContext(uid, Object.assign({ email: email, email_verified: true }, extra || g));
  const A = kdo('uidA', spravceMail), M = kdo('uidM', 'mallory@example.com'), H = kdo('uidH', spravceMail, { firebase: { sign_in_provider: 'password' } });
  const db = c => c.firestore();
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'nastaveni', 'registrace'), { otevrena: true, updatedAt: Date.now() }));
  const zaloz = (c, uid, email, jmeno) => { const b = writeBatch(db(c)); b.set(doc(db(c), 'denik', jmeno), { uid: uid, createdAt: serverTimestamp() }); b.set(doc(db(c), 'ucty', uid), { jmeno: jmeno, email: email, createdAt: Date.now() }); return b.commit(); };
  const zaznam = id => ({ id: id, title: 'první', notes: '<p>text</p>', deleted: false, updatedAt: Date.now() });
  const novy = (c, jmeno, id, n) => { const b = writeBatch(db(c)); b.set(doc(db(c), 'zaznamy', jmeno), { pocet: n, posledni: 'galerie-v2/' + id, ted: increment(1), dnes: increment(1), cas: serverTimestamp() }, { merge: true }); b.set(doc(db(c), 'denik', jmeno, 'galerie-v2', id), zaznam(id)); return b.commit(); };
  await pokus('cizí člověk si blog nezaloží (registrace otevřená)', false, () => zaloz(M, 'uidM', 'mallory@example.com', 'blog'));
  await pokus('stejný e-mail jako správce, ale přihlášení heslem: blog nezaloží', false, () => zaloz(H, 'uidH', spravceMail, 'blog'));
  await pokus('ani správce si nezaloží jiné vyhrazené jméno (admin)', false, () => zaloz(A, 'uidA', spravceMail, 'admin'));
  await pokus('ani správce si nezaloží vyhrazené jméno nothings', false, () => zaloz(A, 'uidA', spravceMail, 'nothings'));
  await pokus('správce blog založí', true, () => zaloz(A, 'uidA', spravceMail, 'blog'));
  await pokus('správce do blogu přidá záznam', true, () => novy(A, 'blog', 'e1', 1));
  await pokus('kdokoli si záznam blogu přečte', true, () => getDoc(doc(db(env.unauthenticatedContext()), 'denik', 'blog', 'galerie-v2', 'e1')));
  await pokus('cizí člověk do blogu nepíše', false, () => setDoc(doc(db(M), 'denik', 'blog', 'galerie-v2', 'e1'), zaznam('e1')));
  await pokus('založený blog nejde založit podruhé jiným účtem', false, () => zaloz(M, 'uidM', 'mallory@example.com', 'blog'));
  await pokus('cizí člověk si dál založí obyčejný deník', true, () => zaloz(M, 'uidM', 'mallory@example.com', 'mallory'));
  console.log('\n== VYHLEDÁVAČE');
  const souhlas = (c, uid, jmeno) => setDoc(doc(db(c), 'vyhledavace', jmeno), { uid: uid, od: serverTimestamp() });
  await pokus('vlastník zapne vyhledávače pro svůj deník', true, () => souhlas(M, 'uidM', 'mallory'));
  await pokus('cizí člověk je nezapne cizímu deníku', false, () => souhlas(M, 'uidM', 'blog'));
  await pokus('souhlas si přečte kdokoli (Worker)', true, () => getDoc(doc(db(env.unauthenticatedContext()), 'vyhledavace', 'mallory')));
  await pokus('vlastník je zase vypne', true, () => deleteDoc(doc(db(M), 'vyhledavace', 'mallory')));
  await pokus('správce uloží titulek a popis úvodní stránky', true, () => setDoc(doc(db(A), 'nastaveni', 'seo'), { titulek: 'nothings.me', popis: 'A quiet place.', updatedAt: Date.now() }));
  await pokus('příliš dlouhý titulek neprojde', false, () => setDoc(doc(db(A), 'nastaveni', 'seo'), { titulek: 'x'.repeat(71), popis: '', updatedAt: Date.now() }));
  await pokus('cizí člověk nastavení služby nezmění', false, () => setDoc(doc(db(M), 'nastaveni', 'seo'), { titulek: 'hack', popis: '', updatedAt: Date.now() }));
  await pokus('správce dál přepne registraci', true, () => setDoc(doc(db(A), 'nastaveni', 'registrace'), { otevrena: true, updatedAt: Date.now() }));
  await pokus('titulek úvodní stránky si přečte kdokoli', true, () => getDoc(doc(db(env.unauthenticatedContext()), 'nastaveni', 'seo')));
  console.log('blog: pokusů ' + pocet + ', nesedí ' + zle);
  await env.cleanup(); process.exit(zle ? 1 : 0);
})().catch(e => { console.error('TEST SPADL:', e); process.exit(2); });
