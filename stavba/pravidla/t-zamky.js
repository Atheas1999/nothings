/* nothings.me – zámek aplikace (me365). Otisk PINu v zamky/<uid> smí číst,
   měnit a smazat jen majitel účtu. Nikdo nevypíše cizí zámky a nikdo nezapíše
   nic jiného než sůl, otisk, počet iterací a čas. */
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { setLogLevel } = require('firebase/app'); setLogLevel('silent');
const { doc, setDoc, getDoc, getDocs, deleteDoc, collection } = require('firebase/firestore');
const SLOZKA = path.join(__dirname, 'pravidla-pod-testem');
let zle = 0, pocet = 0;
const pokus = async (popis, maProjit, akce) => { let proslo; try { await akce(); proslo = true; } catch (e) { proslo = false; } pocet++; if (proslo !== maProjit) zle++; console.log((proslo === maProjit ? 'ok    | ' : (proslo ? 'DÍRA   | ' : 'ROZBITO | ')) + popis); };
(async () => {
  const pravidla = fs.readFileSync(path.join(SLOZKA, 'firestore.rules'), 'utf8');
  const env = await initializeTestEnvironment({ projectId: 'demo-nothings', firestore: { rules: pravidla, host: '127.0.0.1', port: 8085 } });
  await env.clearFirestore();
  const g = { firebase: { sign_in_provider: 'google.com' } };
  const kdo = (uid, email, over) => env.authenticatedContext(uid, Object.assign({ email: email, email_verified: over !== false }, g));
  const A = kdo('uidA', 'alice@example.com'), M = kdo('uidM', 'mallory@example.com'), N = kdo('uidA', 'alice@example.com', false), ANON = env.unauthenticatedContext();
  const SPRAVCE = kdo('uidS', 'admin@example.com');
  const db = c => c.firestore();
  const z = extra => Object.assign({ sul: 'c29sMTIzNDU2Nzg5MDEyMw==', hash: 'aGFzaGhhc2hoYXNoaGFzaGhhc2hoYXNoaGFzaGhhc2g=', it: 150000, od: Date.now() }, extra || {});

  console.log('\n== ZÁMEK APLIKACE');
  await pokus('majitel zámek zapne', true, () => setDoc(doc(db(A), 'zamky', 'uidA'), z()));
  await pokus('majitel si zámek přečte', true, () => getDoc(doc(db(A), 'zamky', 'uidA')));
  await pokus('majitel změní PIN', true, () => setDoc(doc(db(A), 'zamky', 'uidA'), z({ hash: 'bm92eQ==' })));
  await pokus('cizí přihlášený cizí zámek nepřečte', false, () => getDoc(doc(db(M), 'zamky', 'uidA')));
  await pokus('nepřihlášený zámek nepřečte', false, () => getDoc(doc(db(ANON), 'zamky', 'uidA')));
  await pokus('ani správce služby zámek v aplikaci nepřečte', false, () => getDoc(doc(db(SPRAVCE), 'zamky', 'uidA')));
  await pokus('nikdo nevypíše všechny zámky', false, () => getDocs(collection(db(A), 'zamky')));
  await pokus('cizí přihlášený cizí zámek nepřepíše (podstrčený PIN)', false, () => setDoc(doc(db(M), 'zamky', 'uidA'), z()));
  await pokus('cizí přihlášený cizí zámek nesmaže', false, () => deleteDoc(doc(db(M), 'zamky', 'uidA')));
  await pokus('neověřený e-mail zámek nezapíše', false, () => setDoc(doc(db(N), 'zamky', 'uidA'), z()));
  await pokus('PIN v číslicích navíc neprojde', false, () => setDoc(doc(db(A), 'zamky', 'uidA'), z({ pin: '1234' })));
  await pokus('chybějící sůl neprojde', false, () => setDoc(doc(db(A), 'zamky', 'uidA'), { hash: 'x', it: 150000, od: 1 }));
  await pokus('slabý otisk (málo iterací) neprojde', false, () => setDoc(doc(db(A), 'zamky', 'uidA'), z({ it: 1000 })));
  await pokus('příliš dlouhý otisk neprojde', false, () => setDoc(doc(db(A), 'zamky', 'uidA'), z({ hash: 'x'.repeat(65) })));
  await pokus('majitel zámek vypne', true, () => deleteDoc(doc(db(A), 'zamky', 'uidA')));
  await pokus('smazání neexistujícího zámku projde (mazání deníku)', true, () => deleteDoc(doc(db(A), 'zamky', 'uidA')));

  console.log('zámky: pokusů ' + pocet + ', nesedí ' + zle);
  await env.cleanup();
  if (zle) process.exit(1);
})();
