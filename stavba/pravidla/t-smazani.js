/* nothings.me – smazání celého deníku vlastníkem: útočné testy pravidel.
   Pouští se z pust.sh. Poslední zápis (účet, deník, počítadla, značky) je tu složený
   stejně jako ve funkci smazCelyDenik v js/core.js. */
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { setLogLevel } = require('firebase/app'); setLogLevel('silent');
const { doc, setDoc, getDoc, deleteDoc, updateDoc, writeBatch, serverTimestamp, Timestamp } = require('firebase/firestore');
const { ref, listAll, uploadBytes } = require('firebase/storage');
const SLOZKA = path.join(__dirname, 'pravidla-pod-testem'), DEN = 24 * 3600 * 1000;
let zle = 0, pocet = 0;
const pokus = async (popis, maProjit, akce) => { let proslo, ch = ''; try { await akce(); proslo = true; } catch (e) { proslo = false; ch = String(e && (e.code || e.message) || e).slice(0, 50); } pocet++; if (proslo !== maProjit) zle++; console.log((proslo === maProjit ? 'ok    ' : (proslo ? 'DÍRA  ' : 'ROZBITO')) + ' | ' + (maProjit ? 'má projít ' : 'má odmítnout') + ' | ' + popis + (proslo !== maProjit && ch ? '  [' + ch + ']' : '')); };
const ano = (p, a) => pokus(p, true, a), ne = (p, a) => pokus(p, false, a);
(async () => {
  const env = await initializeTestEnvironment({ projectId: 'demo-nothings',
    firestore: { rules: fs.readFileSync(path.join(SLOZKA, 'firestore.rules'), 'utf8'), host: '127.0.0.1', port: 8085 },
    storage: { rules: fs.readFileSync(path.join(SLOZKA, 'storage.rules'), 'utf8'), host: '127.0.0.1', port: 9199 } });
  await env.clearFirestore();
  const g = { firebase: { sign_in_provider: 'google.com' } };
  const kdo = (uid, email) => env.authenticatedContext(uid, Object.assign({ email: email, email_verified: true }, g));
  const A = kdo('uidA', 'alice@example.com'), M = kdo('uidM', 'mallory@example.com'), N = kdo('uidN', 'novy@example.com'), B = kdo('uidB', 'blok@example.com'), P = kdo('uidP', 'platici@example.com');
  const db = c => c.firestore(), ted = Date.now();
  const zalozeniA = Timestamp.fromMillis(ted - 5 * DEN);
  await env.withSecurityRulesDisabled(async c => {
    const d = c.firestore();
    const denik = async (j, u, e, kdy) => { await setDoc(doc(d, 'denik', j), { uid: u, createdAt: kdy }); await setDoc(doc(d, 'ucty', u), { jmeno: j, email: e, createdAt: ted }); await setDoc(doc(d, 'denik', j, 'galerie-v2', 'e1'), { id: 'e1', title: 'x', notes: '<p>a</p>', deleted: false, updatedAt: ted }); await setDoc(doc(d, 'zaznamy', j), { pocet: 1, posledni: 'galerie-v2/e1' }); };
    await denik('alice', 'uidA', 'alice@example.com', zalozeniA);
    await denik('mallory', 'uidM', 'mallory@example.com', Timestamp.fromMillis(ted - DEN));
    await denik('blok', 'uidB', 'blok@example.com', Timestamp.fromMillis(ted - DEN));
    await denik('platici', 'uidP', 'platici@example.com', Timestamp.fromMillis(ted - 60 * DEN));
    await setDoc(doc(d, 'blokovane', 'blok'), { createdAt: ted });
    await setDoc(doc(d, 'predplatne', 'platici'), { do: Timestamp.fromMillis(ted + 300 * DEN), typ: 'rocni', updatedAt: ted });
    await setDoc(doc(d, 'sdilene', 'alice'), { uid: 'uidA', od: Timestamp.now() });
    await setDoc(doc(d, 'fotky', 'uidA'), { pocet: 7, posledni: 'a7.jpg' });
    await setDoc(doc(d, 'nastaveni', 'registrace'), { otevrena: true, updatedAt: ted });
  });
  // poslední zápis přesně jako v aplikaci; volby dovolují vynechat nebo změnit kus
  const posledni = async (c, uid, jmeno, zalozeno, v) => {
    v = v || {}; const b = writeBatch(db(c));
    if (!v.bezOdchodu) b.set(doc(db(c), 'odchody', v.cizíUid || uid), { jmeno: jmeno, zalozeno: zalozeno, zaznamu: v.zaznamu === undefined ? 1 : v.zaznamu });
    if (!v.bezZamku) b.set(doc(db(c), 'stara-jmena', jmeno), { uid: uid });
    b.delete(doc(db(c), 'sdilene', jmeno)); b.delete(doc(db(c), 'zaznamy', jmeno)); b.delete(doc(db(c), 'predplatne', jmeno));
    if (!v.bezUctu) b.delete(doc(db(c), 'ucty', uid));
    b.delete(doc(db(c), 'denik', jmeno));
    await b.commit();
  };
  const zaloz = async (c, uid, email, jmeno, kdy) => { const b = writeBatch(db(c)); b.set(doc(db(c), 'denik', jmeno), { uid: uid, createdAt: kdy }); b.set(doc(db(c), 'ucty', uid), { jmeno: jmeno, email: email, createdAt: Date.now() }); await b.commit(); };

  console.log('\n== Smazání deníku vlastníkem: co nesmí jít samostatně');
  await ne('vlastník: smazat jen dokument deníku', () => deleteDoc(doc(db(A), 'denik', 'alice')));
  await ne('vlastník: smazat jen svůj účet', () => deleteDoc(doc(db(A), 'ucty', 'uidA')));
  await ne('vlastník: vynulovat si počítadlo záznamů (deník nechat)', () => deleteDoc(doc(db(A), 'zaznamy', 'alice')));
  await ne('platící: smazat si předplatné (deník nechat)', () => deleteDoc(doc(db(P), 'predplatne', 'platici')));
  await ne('vlastník: smazat si počítadlo fotek', () => deleteDoc(doc(db(A), 'fotky', 'uidA')));
  await ne('vlastník: značka odchodu s posunutým datem založení', () => setDoc(doc(db(A), 'odchody', 'uidA'), { jmeno: 'alice', zalozeno: Timestamp.fromMillis(ted + 300 * DEN) }));
  await ne('vlastník: značka odchodu s cizím jménem deníku', () => setDoc(doc(db(A), 'odchody', 'uidA'), { jmeno: 'mallory', zalozeno: zalozeniA }));
  await ne('cizí: značka odchodu za někoho jiného', () => setDoc(doc(db(M), 'odchody', 'uidA'), { jmeno: 'alice', zalozeno: zalozeniA }));
  await ne('cizí: zamknout cizí adresu', () => setDoc(doc(db(M), 'stara-jmena', 'alice'), { uid: 'uidM' }));
  await ne('vlastník: zámek adresy na cizí uid', () => setDoc(doc(db(A), 'stara-jmena', 'alice'), { uid: 'uidM' }));
  await ne('smazání bez značky odchodu', () => posledni(A, 'uidA', 'alice', zalozeniA, { bezOdchodu: true }));
  await ne('smazání bez zámku adresy', () => posledni(A, 'uidA', 'alice', zalozeniA, { bezZamku: true }));
  await ne('smazání deníku, ale účet nechat', () => posledni(A, 'uidA', 'alice', zalozeniA, { bezUctu: true }));
  await ne('smazání se značkou bez počtu záznamů (me369)', () => posledni(A, 'uidA', 'alice', zalozeniA, { zaznamu: null }));
  await ne('smazání se sníženým počtem záznamů ve značce (me369)', () => posledni(A, 'uidA', 'alice', zalozeniA, { zaznamu: 0 }));
  await ne('smazání s posunutým datem ve značce', () => posledni(A, 'uidA', 'alice', Timestamp.now()));
  await ne('cizí: smazat cizí deník celým zápisem', () => posledni(M, 'uidM', 'alice', zalozeniA));
  await ne('zablokovaný vlastník: smazat si deník (řeší správce)', () => posledni(B, 'uidB', 'blok', Timestamp.fromMillis(ted - DEN)));

  console.log('\n== Smazání deníku vlastníkem: správný postup');
  await ano('vlastník: smazat záznam v deníku', () => deleteDoc(doc(db(A), 'denik', 'alice', 'galerie-v2', 'e1')));
  await ano('vlastník: vypsat svou složku fotek v úložišti', () => listAll(ref(A.storage(), 'u/uidA')));
  await ne('cizí: vypsat cizí složku fotek', () => listAll(ref(M.storage(), 'u/uidA')));
  await ano('vlastník: celé smazání jedním zápisem', () => posledni(A, 'uidA', 'alice', zalozeniA));
  const zbylo = {}; await env.withSecurityRulesDisabled(async c => { const d = c.firestore(); for (const p of ['denik/alice', 'ucty/uidA', 'zaznamy/alice', 'sdilene/alice', 'odchody/uidA', 'stara-jmena/alice', 'fotky/uidA']) zbylo[p] = (await getDoc(doc(d, p))).exists(); });
  await ano('po smazání: deník, účet, počítadlo záznamů a souhlas jsou pryč; značka, zámek a počítadlo fotek zůstaly', async () => { if (zbylo['denik/alice'] || zbylo['ucty/uidA'] || zbylo['zaznamy/alice'] || zbylo['sdilene/alice'] || !zbylo['odchody/uidA'] || !zbylo['stara-jmena/alice'] || !zbylo['fotky/uidA']) throw new Error(JSON.stringify(zbylo)); });

  console.log('\n== Po smazání: adresa, zkušební doba, značky');
  await ne('cizí nový člověk: zabrat uvolněnou adresu', () => zaloz(N, 'uidN', 'novy@example.com', 'alice', serverTimestamp()));
  await ne('původní vlastník: založit znovu s novým datem (nová zkušební doba)', () => zaloz(A, 'uidA', 'alice@example.com', 'alice', serverTimestamp()));
  await ne('původní vlastník: posunout datum ve značce', () => updateDoc(doc(db(A), 'odchody', 'uidA'), { zalozeno: Timestamp.now() }));
  await ne('původní vlastník: smazat značku odchodu', () => deleteDoc(doc(db(A), 'odchody', 'uidA')));
  await ne('původní vlastník: smazat zámek adresy', () => deleteDoc(doc(db(A), 'stara-jmena', 'alice')));
  await ano('původní vlastník: založit znovu s původním datem a původní adresou', () => zaloz(A, 'uidA', 'alice@example.com', 'alice', zalozeniA));
  await ano('původní vlastník: smazat podruhé (značka drží původní datum)', () => posledni(A, 'uidA', 'alice', zalozeniA));
  await ano('původní vlastník: začít znovu pod jinou adresou, s původním datem', () => zaloz(A, 'uidA', 'alice@example.com', 'alice-nova', zalozeniA));
  await ne('vlastník deníku na jiné adrese: přepsat zámek cizí staré adresy', () => setDoc(doc(db(M), 'stara-jmena', 'alice'), { uid: 'uidM' }));
  await ne('cizí nový člověk: stará adresa je pořád zamčená', () => zaloz(N, 'uidN', 'novy@example.com', 'alice', serverTimestamp()));
  await ano('cizí nový člověk: jiná volná adresa jde založit normálně', () => zaloz(N, 'uidN', 'novy@example.com', 'novacek', serverTimestamp()));
  console.log('smazání: pokusů ' + pocet + ', nesedí ' + zle);
  await env.cleanup(); process.exit(zle ? 1 : 0);
})().catch(e => { console.error('TEST SPADL:', e); process.exit(2); });
