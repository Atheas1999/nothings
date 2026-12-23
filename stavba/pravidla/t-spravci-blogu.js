/* nothings.me – me547: správci blogu. Do deníku `blog` smí psát i účty z nastaveni/blog.editori,
   pod svým vlastním přihlášením. Fotky jdou do složky vlastníka blogu. Jinam nesmí nic. */
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { setLogLevel } = require('firebase/app'); setLogLevel('silent');
const { doc, setDoc, getDoc, deleteDoc, writeBatch, serverTimestamp, increment, Timestamp } = require('firebase/firestore');
const { ref, uploadBytes, deleteObject } = require('firebase/storage');
const SLOZKA = path.join(__dirname, 'pravidla-pod-testem');
let zle = 0, pocet = 0;
const pokus = async (popis, maProjit, akce) => { let proslo, chyba = ''; try { await akce(); proslo = true; } catch (e) { proslo = false; chyba = String(e && e.message || e).slice(0, 160); } pocet++; if (proslo !== maProjit) zle++; console.log((proslo === maProjit ? 'ok    | ' : (proslo ? 'DÍRA   | ' : 'ROZBITO | ')) + popis + (proslo !== maProjit && chyba ? '  [' + chyba + ']' : '')); };
const ano = (p, a) => pokus(p, true, a), ne = (p, a) => pokus(p, false, a);
(async () => {
  const pravidla = fs.readFileSync(path.join(SLOZKA, 'firestore.rules'), 'utf8');
  const spravceMail = (/request\.auth\.token\.email in \[\s*'([^']+)'/.exec(pravidla) || [])[1];
  console.log('\n== SPRÁVCI BLOGU (me547)');
  const env = await initializeTestEnvironment({
    projectId: 'demo-nothings',
    firestore: { rules: pravidla, host: '127.0.0.1', port: 8085 },
    storage: { rules: fs.readFileSync(path.join(SLOZKA, 'storage.rules'), 'utf8'), host: '127.0.0.1', port: 9199 }
  });
  await env.clearFirestore();
  const g = { firebase: { sign_in_provider: 'google.com' } };
  const kdo = (uid, email, extra) => env.authenticatedContext(uid, Object.assign({ email: email, email_verified: true }, extra || g));
  const VL = kdo('uidVl', 'vlastnik-blogu@example.com');          // vlastník blogu
  const ED = kdo('uidEd', 'editor@example.com');                  // správce blogu, má vlastní deník „ed“
  const EDH = kdo('uidEdH', 'editor@example.com', { firebase: { sign_in_provider: 'password' } }); // stejný e-mail, ne Google
  const M = kdo('uidM', 'mallory@example.com');                   // cizí, má deník „mallory“
  const SP = kdo('uidSp', spravceMail);
  const ANON = env.unauthenticatedContext();
  const db = c => c.firestore(), st = c => c.storage();
  const ted = Date.now();
  await env.withSecurityRulesDisabled(async c => {
    const d = c.firestore();
    const denik = async (jmeno, uid, email) => {
      await setDoc(doc(d, 'denik', jmeno), { uid: uid, createdAt: Timestamp.fromMillis(ted - 30 * 864e5) });
      await setDoc(doc(d, 'ucty', uid), { jmeno: jmeno, email: email, createdAt: ted });
    };
    await denik('blog', 'uidVl', 'vlastnik-blogu@example.com');
    await denik('ed', 'uidEd', 'editor@example.com');
    await denik('mallory', 'uidM', 'mallory@example.com');
    await setDoc(doc(d, 'predplatne', 'blog'), { do: Timestamp.fromMillis(Date.UTC(2100, 0, 1)), typ: 'dozivotni', updatedAt: ted });
    await setDoc(doc(d, 'zaznamy', 'blog'), { pocet: 1, posledni: 'galerie-v2/p0', ted: 1, dnes: 0 });
    await setDoc(doc(d, 'denik', 'blog', 'galerie-v2', 'p0'), { id: 'p0', title: 'starý', notes: '<p>x</p>', deleted: false, updatedAt: ted });
    await setDoc(doc(d, 'zaznamy', 'mallory'), { pocet: 0, posledni: '', ted: 0, dnes: 0 });
  });
  const cti = async (...cesta) => { let v; await env.withSecurityRulesDisabled(async x => { const d = await getDoc(doc(x.firestore(), ...cesta)); v = d.exists() ? d.data() : undefined; }); return v; };
  const zaznam = id => ({ id: id, title: 'článek', notes: '<p>text</p>', deleted: false, updatedAt: Date.now() });
  const novy = async (c, jmeno, id) => {
    const p = (await cti('zaznamy', jmeno)) || { pocet: 0 };
    const b = writeBatch(db(c));
    b.set(doc(db(c), 'zaznamy', jmeno), { pocet: p.pocet + 1, posledni: 'galerie-v2/' + id, ted: increment(1), dnes: increment(1), cas: serverTimestamp() }, { merge: true });
    b.set(doc(db(c), 'denik', jmeno, 'galerie-v2', id), zaznam(id));
    return b.commit();
  };
  // me701: kdo = who reserved the slot (the app writes it; Storage checks it for editors)
  const rezervuj = async (c, uid, soubor, kdo) => {
    const p = await cti('fotky', uid);
    const b = writeBatch(db(c));
    b.set(doc(db(c), 'fotky', uid), { pocet: p ? p.pocet + 1 : 1, posledni: soubor });
    b.set(doc(db(c), 'fotky', uid, 'soubory', soubor), kdo ? { createdAt: serverTimestamp(), kdo: kdo } : { createdAt: serverTimestamp() });
    return b.commit();
  };
  const jpg = new Uint8Array(2000), meta = { contentType: 'image/jpeg' };

  // Bez nastavení nikdo kromě vlastníka do blogu nepíše.
  await ne('bez nastaveni/blog: editor do blogu nepíše', () => novy(ED, 'blog', 'e0'));
  await ano('bez nastaveni/blog: vlastník blogu píše dál', () => novy(VL, 'blog', 'v1'));
  await ano('bez nastaveni/blog: veřejnost čte blog', () => getDoc(doc(db(ANON), 'denik', 'blog', 'galerie-v2', 'p0')));
  await ano('bez nastaveni/blog: přihlášený cizí čte veřejný článek', () => getDoc(doc(db(M), 'denik', 'blog', 'galerie-v2', 'p0')));

  // Nastavení smí jen správce služby.
  await ne('cizí si nastaví, že je správce blogu', () => setDoc(doc(db(M), 'nastaveni', 'blog'), { editori: ['mallory@example.com'], updatedAt: Date.now() }));
  await ne('editor si sám nastaví seznam', () => setDoc(doc(db(ED), 'nastaveni', 'blog'), { editori: ['editor@example.com'], updatedAt: Date.now() }));
  await ne('správce: víc než 10 e-mailů', () => setDoc(doc(db(SP), 'nastaveni', 'blog'), { editori: Array.from({ length: 11 }, (_, i) => i + '@x.cz'), updatedAt: Date.now() }));
  await ne('správce: pole navíc', () => setDoc(doc(db(SP), 'nastaveni', 'blog'), { editori: [], updatedAt: Date.now(), x: 1 }));
  await ano('správce uloží správce blogu', () => setDoc(doc(db(SP), 'nastaveni', 'blog'), { editori: ['editor@example.com'], updatedAt: Date.now() }));
  // me549 (audit 5. 12.): e-maily správců blogu nejsou veřejné
  await ne('nepřihlášený seznam správců blogu nepřečte', () => getDoc(doc(db(ANON), 'nastaveni', 'blog')));
  await ne('cizí přihlášený seznam správců blogu nepřečte', () => getDoc(doc(db(M), 'nastaveni', 'blog')));
  await ano('správce blogu si seznam přečte (aplikace podle něj pozná, že smí psát)', () => getDoc(doc(db(ED), 'nastaveni', 'blog')));
  await ano('správce služby si seznam přečte', () => getDoc(doc(db(SP), 'nastaveni', 'blog')));
  await ano('ostatní nastavení (registrace) čte dál kdokoli', () => getDoc(doc(db(ANON), 'nastaveni', 'registrace')));

  // Editor v blogu.
  await ano('editor přidá příspěvek do blogu', () => novy(ED, 'blog', 'e1'));
  await ano('editor upraví příspěvek blogu', () => setDoc(doc(db(ED), 'denik', 'blog', 'galerie-v2', 'p0'), Object.assign(zaznam('p0'), { title: 'upravený' })));
  await ano('editor přečte počítadlo blogu', () => getDoc(doc(db(ED), 'zaznamy', 'blog')));
  await ano('editor přečte předplatné blogu', () => getDoc(doc(db(ED), 'predplatne', 'blog')));
  await ano('editor přesune příspěvek do koše', async () => {
    const z = await cti('denik', 'blog', 'galerie-v2', 'e1');
    const b = writeBatch(db(ED));
    b.delete(doc(db(ED), 'denik', 'blog', 'galerie-v2', 'e1'));
    b.set(doc(db(ED), 'denik', 'blog', 'galerie-v2-kos', 'e1'), z);
    return b.commit();
  });
  await ano('editor čte koš blogu', () => getDoc(doc(db(ED), 'denik', 'blog', 'galerie-v2-kos', 'e1')));
  await ano('editor si dál píše do svého deníku', () => novy(ED, 'ed', 'm1'));

  // Co editor nesmí.
  await ne('stejný e-mail přihlášený heslem do blogu nepíše', () => novy(EDH, 'blog', 'h1'));
  await ne('editor nepíše do cizího deníku', () => novy(ED, 'mallory', 'x1'));
  await ne('editor nesmaže celý blog', () => deleteDoc(doc(db(ED), 'denik', 'blog')));
  await ne('editor nezmění předplatné blogu', () => setDoc(doc(db(ED), 'predplatne', 'blog'), { do: Timestamp.fromMillis(Date.UTC(2200, 0, 1)), typ: 'dozivotni', updatedAt: Date.now() }));
  await ne('editor nezapne blogu vyhledávače', () => setDoc(doc(db(ED), 'vyhledavace', 'blog'), { uid: 'uidEd', od: serverTimestamp() }));
  await ne('editor nesmaže počítadlo blogu', () => deleteDoc(doc(db(ED), 'zaznamy', 'blog')));
  await ne('cizí do blogu dál nepíše', () => novy(M, 'blog', 'x2'));

  // Fotky: editor nahrává do složky vlastníka blogu, počítá se blogu.
  await ano('editor rezervuje fotku ve složce vlastníka blogu', () => rezervuj(ED, 'uidVl', 'e1.jpg', 'uidEd'));
  await ano('editor nahraje fotku do složky vlastníka blogu', () => uploadBytes(ref(st(ED), 'u/uidVl/e1.jpg'), jpg, meta));
  await ano('editor smaže fotku blogu', () => deleteObject(ref(st(ED), 'u/uidVl/e1.jpg')));
  await ne('editor nerezervuje fotku v cizí složce', () => rezervuj(ED, 'uidM', 'e2.jpg', 'uidEd'));
  // me701: the slot must name the account that reserved it, and only that account uploads into it
  await ne('editor nezapíše do rezervace cizí jméno', () => rezervuj(ED, 'uidVl', 'e3.jpg', 'uidVl'));
  await ano('vlastník blogu rezervuje bez jména (starší aplikace)', () => rezervuj(VL, 'uidVl', 'v1.jpg'));
  await ne('editor nenahraje do rezervace, kterou neudělal', () => uploadBytes(ref(st(ED), 'u/uidVl/v1.jpg'), jpg, meta));
  await ano('vlastník nahraje do své rezervace bez jména', () => uploadBytes(ref(st(VL), 'u/uidVl/v1.jpg'), jpg, meta));
  await ne('editor nesmaže fotku, kterou nerezervoval', () => deleteObject(ref(st(ED), 'u/uidVl/v1.jpg')));
  await ano('vlastník rezervuje se svým jménem', () => rezervuj(VL, 'uidVl', 'v2.jpg', 'uidVl'));
  await ano('vlastník nahraje do rezervace se svým jménem', () => uploadBytes(ref(st(VL), 'u/uidVl/v2.jpg'), jpg, meta));
  await ne('editor nenahraje do cizí složky', () => uploadBytes(ref(st(ED), 'u/uidM/e2.jpg'), jpg, meta));
  await ne('heslem přihlášený nerezervuje ve složce blogu', () => rezervuj(EDH, 'uidVl', 'h2.jpg', 'uidEdH'));
  await ne('cizí nerezervuje ve složce blogu', () => rezervuj(M, 'uidVl', 'm2.jpg', 'uidM'));
  await ne('cizí nenahraje do složky blogu', () => uploadBytes(ref(st(M), 'u/uidVl/m2.jpg'), jpg, meta));
  await ano('editor dál nahrává do své vlastní složky', async () => { await rezervuj(ED, 'uidEd', 'own.jpg', 'uidEd'); await uploadBytes(ref(st(ED), 'u/uidEd/own.jpg'), jpg, meta); });

  // Zablokovaný blog: editor nepíše.
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'blokovane', 'blog'), { createdAt: Date.now() }));
  await ne('zablokovaný blog: editor nepíše', () => novy(ED, 'blog', 'e9'));
  await ne('zablokovaný blog: editor nenahraje fotku', () => uploadBytes(ref(st(ED), 'u/uidVl/b9.jpg'), jpg, meta));
  await env.withSecurityRulesDisabled(c => deleteDoc(doc(c.firestore(), 'blokovane', 'blog')));

  // Odebraný ze seznamu už nepíše.
  await ano('správce odebere editora', () => setDoc(doc(db(SP), 'nastaveni', 'blog'), { editori: [], updatedAt: Date.now() }));
  await ne('odebraný editor do blogu nepíše', () => novy(ED, 'blog', 'e10'));
  await ne('odebraný editor nerezervuje fotku blogu', () => rezervuj(ED, 'uidVl', 'e10.jpg', 'uidEd'));

  console.log('správci blogu: pokusů ' + pocet + ', nesedí ' + zle);
  await env.cleanup(); process.exit(zle ? 1 : 0);
})().catch(e => { console.error('TEST SPADL:', e); process.exit(2); });
