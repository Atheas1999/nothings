/* nothings.me – me560: přihlášení odkazem z e-mailu (sign_in_provider 'password') a předání
   do deníku custom tokenem z funkce predani ('custom'). Takový účet smí založit a psát do
   svého deníku jako účet Google. Do administrace ani do blogu se tím nedostane nikdo,
   ani se stejným e-mailem, jaký má správce. */
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { setLogLevel } = require('firebase/app'); setLogLevel('silent');
const { doc, setDoc, getDoc, getDocs, collection, writeBatch, serverTimestamp, increment, Timestamp } = require('firebase/firestore');
const { ref, uploadBytes } = require('firebase/storage');
const SLOZKA = path.join(__dirname, 'pravidla-pod-testem');
let zle = 0, pocet = 0;
const pokus = async (popis, maProjit, akce) => { let proslo, chyba = ''; try { await akce(); proslo = true; } catch (e) { proslo = false; chyba = String(e && e.message || e).slice(0, 160); } pocet++; if (proslo !== maProjit) zle++; console.log((proslo === maProjit ? 'ok    | ' : (proslo ? 'DÍRA   | ' : 'ROZBITO | ')) + popis + (proslo !== maProjit && chyba ? '  [' + chyba + ']' : '')); };
const ano = (p, a) => pokus(p, true, a), ne = (p, a) => pokus(p, false, a);
(async () => {
  const pravidla = fs.readFileSync(path.join(SLOZKA, 'firestore.rules'), 'utf8');
  const spravceMail = (/request\.auth\.token\.email in \[\s*'([^']+)'/.exec(pravidla) || [])[1];
  console.log('\n== PŘIHLÁŠENÍ E-MAILEM A PŘEDÁNÍ DO DENÍKU (me560)');
  const env = await initializeTestEnvironment({
    projectId: 'demo-nothings',
    firestore: { rules: pravidla, host: '127.0.0.1', port: 8085 },
    storage: { rules: fs.readFileSync(path.join(SLOZKA, 'storage.rules'), 'utf8'), host: '127.0.0.1', port: 9199 }
  });
  await env.clearFirestore();
  const kdo = (uid, email, zpusob, overeny) => env.authenticatedContext(uid, { email: email, email_verified: overeny !== false, firebase: { sign_in_provider: zpusob } });
  const E = kdo('uidE', 'ja@example.com', 'password');          // přihlášený odkazem z e-mailu
  const C = kdo('uidE', 'ja@example.com', 'custom');            // tentýž účet v deníku po předání
  const EN = kdo('uidEN', 'neover@example.com', 'password', false);
  const SPE = kdo('uidSpE', spravceMail, 'password');           // e-mail správce, ale ne Google
  const SPC = kdo('uidSpC', spravceMail, 'custom');
  const SP = kdo('uidSp', spravceMail, 'google.com');
  const EDE = kdo('uidEdE', 'editor@example.com', 'password');
  const EDC = kdo('uidEdE', 'editor@example.com', 'custom');
  const db = c => c.firestore();
  await env.withSecurityRulesDisabled(async c => {
    const d = c.firestore();
    await setDoc(doc(d, 'nastaveni', 'registrace'), { otevrena: true, updatedAt: Date.now() });
    await setDoc(doc(d, 'denik', 'blog'), { uid: 'uidVl', createdAt: Timestamp.fromMillis(Date.now() - 30 * 864e5) });
    await setDoc(doc(d, 'ucty', 'uidVl'), { jmeno: 'blog', email: 'vl@example.com', createdAt: Date.now() });
    await setDoc(doc(d, 'zaznamy', 'blog'), { pocet: 0, posledni: '', ted: 0, dnes: 0 });
    await setDoc(doc(d, 'nastaveni', 'blog'), { editori: ['editor@example.com'], updatedAt: Date.now() });
  });
  const zaloz = (c, uid, email, jmeno) => { const b = writeBatch(db(c)); b.set(doc(db(c), 'denik', jmeno), { uid: uid, createdAt: serverTimestamp() }); b.set(doc(db(c), 'ucty', uid), { jmeno: jmeno, email: email, createdAt: Date.now() }); return b.commit(); };
  const cti = async (...cesta) => { let v; await env.withSecurityRulesDisabled(async x => { const d = await getDoc(doc(x.firestore(), ...cesta)); v = d.exists() ? d.data() : undefined; }); return v; };
  const novy = async (c, jmeno, id) => {
    const p = (await cti('zaznamy', jmeno)) || { pocet: 0 };
    const b = writeBatch(db(c));
    b.set(doc(db(c), 'zaznamy', jmeno), { pocet: (p.pocet || 0) + 1, posledni: 'galerie-v2/' + id, ted: increment(1), dnes: increment(1), cas: serverTimestamp() }, { merge: true });
    b.set(doc(db(c), 'denik', jmeno, 'galerie-v2', id), { id: id, title: 't', notes: '<p>x</p>', deleted: false, updatedAt: Date.now() });
    return b.commit();
  };

  await ne('neověřený e-mail: založit deník', () => zaloz(EN, 'uidEN', 'neover@example.com', 'neover'));
  await ano('e-mail: založit deník', () => zaloz(E, 'uidE', 'ja@example.com', 'jaemail'));
  await ano('e-mail: svůj účet přečte', () => getDoc(doc(db(E), 'ucty', 'uidE')));
  await ano('e-mail: první příspěvek ve svém deníku', () => novy(E, 'jaemail', 'a1'));
  await ano('po předání (custom): další příspěvek ve svém deníku', () => novy(C, 'jaemail', 'a2'));
  await ano('po předání (custom): čte koncepty svého deníku', () => getDocs(collection(db(C), 'denik', 'jaemail', 'galerie-v2-koncepty')));
  await ano('po předání (custom): rezervuje fotku ve své složce', () => { const b = writeBatch(db(C)); b.set(doc(db(C), 'fotky', 'uidE'), { pocet: 1, posledni: 'f1.jpg' }); b.set(doc(db(C), 'fotky', 'uidE', 'soubory', 'f1.jpg'), { createdAt: serverTimestamp() }); return b.commit(); });
  await ano('po předání (custom): nahraje fotku do své složky', () => uploadBytes(ref(C.storage(), 'u/uidE/f1.jpg'), new Uint8Array(2000), { contentType: 'image/jpeg' }));
  await ne('e-mail: druhý deník pro stejný účet', () => zaloz(E, 'uidE', 'ja@example.com', 'jaemail2'));
  await ne('e-mail se stejnou adresou jako správce: výpis účtů', () => getDocs(collection(db(SPE), 'ucty')));
  await ne('custom se stejnou adresou jako správce: výpis účtů', () => getDocs(collection(db(SPC), 'ucty')));
  await ne('e-mail správce bez Googlu: otevřít registraci', () => setDoc(doc(db(SPE), 'nastaveni', 'registrace'), { otevrena: false, updatedAt: Date.now() }));
  await ne('custom správce: seznam správců blogu', () => setDoc(doc(db(SPC), 'nastaveni', 'blog'), { editori: ['x@example.com'], updatedAt: Date.now() }));
  await ano('správce přes Google: výpis účtů (kontrola)', () => getDocs(collection(db(SP), 'ucty')));
  await ne('e-mail ze seznamu správců blogu, ale ne Google: psát do blogu', () => novy(EDE, 'blog', 'b1'));
  await ne('custom ze seznamu správců blogu: psát do blogu', () => novy(EDC, 'blog', 'b2'));
  await ne('e-mail: psát do cizího deníku (blog)', () => novy(E, 'blog', 'b3'));
  await ne('custom: psát do cizího deníku (blog)', () => novy(C, 'blog', 'b4'));

  console.log((zle ? 'CHYB: ' + zle : 'vše v pořádku') + ' (' + pocet + ' pokusů)');
  await env.cleanup();
  process.exit(zle ? 1 : 0);
})();
