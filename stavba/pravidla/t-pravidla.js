/* nothings.me – útočné testy pravidel proti emulátoru Firebase.

   Spuštění (ve složce stavba/pravidla, po `npm install`):
     bash pust.sh <složka balíku>
   Skript zkopíruje firestore.rules a storage.rules z balíku, pustí emulátor
   a tenhle soubor. Každý řádek je jeden pokus: co se zkouší, co se čekalo
   a jak to dopadlo. „DÍRA" znamená, že pravidla pustila něco, co pustit
   neměla; „ROZBITO", že nepustila něco, co aplikace potřebuje. */
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const { setLogLevel } = require('firebase/app');
setLogLevel('silent');
const { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where, writeBatch, serverTimestamp, Timestamp, collectionGroup, increment } = require('firebase/firestore');
const { ref, uploadBytes, getBytes, listAll, deleteObject } = require('firebase/storage');

const SLOZKA = path.join(__dirname, 'pravidla-pod-testem');
const DEN = 24 * 3600 * 1000;
let dobre = 0, diry = 0, rozbito = 0;
const vysledky = [];

async function pokus(popis, maProjit, akce) {
  let proslo, chyba = '';
  try { await akce(); proslo = true; } catch (e) { proslo = false; chyba = String(e && (e.code || e.message) || e).slice(0, 60); }
  const sedi = proslo === maProjit;
  if (sedi) dobre++; else if (proslo) diry++; else rozbito++;
  const stav = sedi ? 'ok    ' : (proslo ? 'DÍRA  ' : 'ROZBITO');
  const radek = stav + ' | ' + (maProjit ? 'má projít ' : 'má odmítnout') + ' | ' + (proslo ? 'prošlo   ' : 'odmítnuto') + ' | ' + popis + (!sedi && chyba ? '  [' + chyba + ']' : '');
  vysledky.push({ sedi, radek });
  console.log(radek);
}
const ano = (popis, akce) => pokus(popis, true, akce);
const ne = (popis, akce) => pokus(popis, false, akce);
const nadpis = t => console.log('\n== ' + t);

(async () => {
  const env = await initializeTestEnvironment({
    projectId: 'demo-nothings',
    firestore: { rules: fs.readFileSync(path.join(SLOZKA, 'firestore.rules'), 'utf8'), host: '127.0.0.1', port: 8085 },
    storage: { rules: fs.readFileSync(path.join(SLOZKA, 'storage.rules'), 'utf8'), host: '127.0.0.1', port: 9199 }
  });
  const maPocitadlo = /match \/zaznamy\//.test(fs.readFileSync(path.join(SLOZKA, 'firestore.rules'), 'utf8'));
  const google = { firebase: { sign_in_provider: 'google.com' } };
  const kdo = (uid, email, navic) => env.authenticatedContext(uid, Object.assign({ email: email, email_verified: true }, google, navic || {}));
  const A = kdo('uidA', 'alice@example.com'), M = kdo('uidM', 'mallory@example.com');
  const S = kdo('uidS', 'stary@example.com'), P = kdo('uidP', 'platici@example.com'), B = kdo('uidB', 'blok@example.com');
  const N = kdo('uidN', 'novy@example.com'), N2 = kdo('uidN2', 'novy2@example.com');
  const NEOVERENY = env.authenticatedContext('uidU', { email: 'u@example.com', email_verified: false, firebase: { sign_in_provider: 'password' } });
  const SPRAVCE = kdo('uidAdmin', 'admin@example.com');
  const FALESNY = env.authenticatedContext('uidF', { email: 'admin@example.com', email_verified: true, firebase: { sign_in_provider: 'password' } });
  const FALESNY2 = env.authenticatedContext('uidF2', { email: 'admin@example.com', email_verified: false, firebase: { sign_in_provider: 'google.com' } });
  const ANON = env.unauthenticatedContext();
  const db = c => c.firestore(), st = c => c.storage();

  const zaklad = async () => {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async c => {
      const d = c.firestore(), ted = Date.now();
      const denik = async (jmeno, uid, email, stariDni) => {
        await setDoc(doc(d, 'denik', jmeno), { uid: uid, createdAt: Timestamp.fromMillis(ted - stariDni * DEN) });
        await setDoc(doc(d, 'ucty', uid), { jmeno: jmeno, email: email, createdAt: ted - stariDni * DEN });
      };
      await denik('alice', 'uidA', 'alice@example.com', 1);
      await denik('stary', 'uidS', 'stary@example.com', 30);
      await denik('platici', 'uidP', 'platici@example.com', 60);
      await denik('blok', 'uidB', 'blok@example.com', 1);
      await setDoc(doc(d, 'predplatne', 'platici'), { do: Timestamp.fromMillis(ted + 300 * DEN), typ: 'rocni', updatedAt: ted });
      await setDoc(doc(d, 'blokovane', 'blok'), { createdAt: ted });
      await setDoc(doc(d, 'nastaveni', 'registrace'), { otevrena: true, updatedAt: ted });
      await setDoc(doc(d, 'pozvani', 'pozvany@example.com'), { createdAt: ted });
      for (const j of ['alice', 'stary', 'platici', 'blok']) {
        await setDoc(doc(d, 'denik', j, 'galerie-v2', 'e1'), { id: 'e1', title: 'veřejný', notes: '<p>ahoj</p>', deleted: false, updatedAt: ted });
        await setDoc(doc(d, 'denik', j, 'galerie-v2-kos', 'k1'), { id: 'k1', title: 'v koši', deleted: true });
      }
      await setDoc(doc(d, 'denik', 'alice', 'galerie-v2', 'e2'), { id: 'e2', title: 'starý smazaný', deleted: true });
      await setDoc(doc(d, 'denik', 'alice', 'stranky-koncepty', 's1'), { slug: 'koncept', nazev: 'Koncept', html: '<p>tajné</p>', createdAt: ted, updatedAt: ted });
      await setDoc(doc(d, 'denik', 'alice', 'stranky', 's2'), { slug: 'verejna', nazev: 'Veřejná', html: '<p>x</p>', createdAt: ted, updatedAt: ted });
    });
  };
  const natvrdo = f => env.withSecurityRulesDisabled(c => f(c.firestore()));
  const zaznam = (id, navic) => Object.assign({ id: id, title: 'nový', notes: '<p>text</p>', deleted: false, updatedAt: Date.now() }, navic || {});
  const stranka = navic => Object.assign({ slug: 'nova', nazev: 'Nová', html: '<p>x</p>', createdAt: Date.now(), updatedAt: Date.now() }, navic || {});
  // nový dokument tak, jak to dělá aplikace: počítadlo + dokument jedním zápisem
  const sPocitadlem = async (c, jmeno, kolekce, id, data, pocet) => {
    const b = writeBatch(db(c));
    // me500: u příspěvku stoupá i ted a dnes (čas serveru); ostatní pole počítadla zůstávají (merge)
    const prispevek = ['galerie-v2', 'galerie-v2-koncepty', 'galerie-v2-kos'].includes(kolekce);
    b.set(doc(db(c), 'zaznamy', jmeno), Object.assign({ pocet: pocet, posledni: kolekce + '/' + id },
      prispevek ? { ted: increment(1), dnes: increment(1), cas: serverTimestamp() }
        // me550: u stránky stoupá počet stránek
        : (['stranky', 'stranky-koncepty', 'stranky-kos'].includes(kolekce) ? { stranek: increment(1) } : {})), { merge: true });
    b.set(doc(db(c), 'denik', jmeno, kolekce, id), data);
    await b.commit();
  };

  await zaklad();
  nadpis('Čtení: co vidí nepřihlášený a cizí člověk');
  await ne('nepřihlášený: výpis všech účtů (e-maily)', () => getDocs(collection(db(ANON), 'ucty')));
  await ne('nepřihlášený: cizí účet (e-mail)', () => getDoc(doc(db(ANON), 'ucty', 'uidA')));
  await ne('cizí přihlášený: cizí účet (e-mail)', () => getDoc(doc(db(M), 'ucty', 'uidA')));
  await ano('vlastník: svůj účet', () => getDoc(doc(db(A), 'ucty', 'uidA')));
  await ne('nepřihlášený: výpis všech deníků', () => getDocs(collection(db(ANON), 'denik')));
  await ne('nepřihlášený: výpis pozvánek', () => getDocs(collection(db(ANON), 'pozvani')));
  await ne('nepřihlášený: cizí předplatné', () => getDoc(doc(db(ANON), 'predplatne', 'platici')));
  await ne('cizí přihlášený: cizí předplatné', () => getDoc(doc(db(M), 'predplatne', 'platici')));
  await ne('cizí přihlášený: cizí počítadlo fotek', () => getDoc(doc(db(M), 'fotky', 'uidA')));
  await ano('nepřihlášený: veřejný záznam', () => getDoc(doc(db(ANON), 'denik', 'alice', 'galerie-v2', 'e1')));
  await ano('nepřihlášený: dotaz na nesmazané záznamy', () => getDocs(query(collection(db(ANON), 'denik', 'alice', 'galerie-v2'), where('deleted', '==', false))));
  await ne('nepřihlášený: záznam označený jako smazaný', () => getDoc(doc(db(ANON), 'denik', 'alice', 'galerie-v2', 'e2')));
  await ne('nepřihlášený: dotaz na smazané záznamy', () => getDocs(query(collection(db(ANON), 'denik', 'alice', 'galerie-v2'), where('deleted', '==', true))));
  await ne('nepřihlášený: výpis záznamů bez filtru', () => getDocs(collection(db(ANON), 'denik', 'alice', 'galerie-v2')));
  await ne('nepřihlášený: koš', () => getDocs(collection(db(ANON), 'denik', 'alice', 'galerie-v2-kos')));
  await ne('cizí přihlášený: koš', () => getDoc(doc(db(M), 'denik', 'alice', 'galerie-v2-kos', 'k1')));
  await ne('nepřihlášený: koncepty stránek', () => getDocs(collection(db(ANON), 'denik', 'alice', 'stranky-koncepty')));
  await ne('cizí přihlášený: koncept stránky', () => getDoc(doc(db(M), 'denik', 'alice', 'stranky-koncepty', 's1')));
  await ano('nepřihlášený: publikovaná stránka', () => getDoc(doc(db(ANON), 'denik', 'alice', 'stranky', 's2')));
  await ne('nepřihlášený: záznam zablokovaného deníku', () => getDoc(doc(db(ANON), 'denik', 'blok', 'galerie-v2', 'e1')));
  await ne('nepřihlášený: dotaz přes všechny deníky najednou', () => getDocs(query(collectionGroup(db(ANON), 'galerie-v2'), where('deleted', '==', false))));
  await ano('vlastník: svůj koš', () => getDocs(collection(db(A), 'denik', 'alice', 'galerie-v2-kos')));

  nadpis('Cizí deník: zápis, přepis, mazání');
  await ne('nepřihlášený: nový záznam do cizího deníku', () => setDoc(doc(db(ANON), 'denik', 'alice', 'galerie-v2', 'x1'), zaznam('x1')));
  await ne('cizí přihlášený: nový záznam do cizího deníku', () => setDoc(doc(db(M), 'denik', 'alice', 'galerie-v2', 'x1'), zaznam('x1')));
  if (maPocitadlo) await ne('cizí přihlášený: nový záznam do cizího deníku i s počítadlem', () => sPocitadlem(M, 'alice', 'galerie-v2', 'x1', zaznam('x1'), 1));
  await ne('cizí přihlášený: přepis cizího záznamu', () => setDoc(doc(db(M), 'denik', 'alice', 'galerie-v2', 'e1'), zaznam('e1', { title: 'hacked' })));
  await ne('cizí přihlášený: smazání cizího záznamu', () => deleteDoc(doc(db(M), 'denik', 'alice', 'galerie-v2', 'e1')));
  await ne('cizí přihlášený: přepis cizího nastavení deníku (meta)', () => setDoc(doc(db(M), 'denik', 'alice', 'galerie-v2', 'meta'), { meta: true, credo: 'x' }));
  await ne('cizí přihlášený: přepis cizí stránky', () => setDoc(doc(db(M), 'denik', 'alice', 'stranky', 's2'), stranka()));
  await ne('neověřený e-mail: zápis kamkoli', () => setDoc(doc(db(NEOVERENY), 'denik', 'alice', 'galerie-v2', 'x2'), zaznam('x2')));

  nadpis('Předplatné, verze zdarma (nic se nezamyká), blokace');
  await ne('vlastník: zapsat si sám předplatné', () => setDoc(doc(db(A), 'predplatne', 'alice'), { do: Timestamp.fromMillis(Date.now() + 9999 * DEN), typ: 'dozivotni', updatedAt: Date.now() }));
  await ne('vlastník: prodloužit si existující předplatné', () => updateDoc(doc(db(P), 'predplatne', 'platici'), { do: Timestamp.fromMillis(Date.now() + 9999 * DEN) }));
  await ne('vlastník: posunout datum založení deníku', () => updateDoc(doc(db(S), 'denik', 'stary'), { createdAt: Timestamp.now() }));
  await ne('vlastník: smazat svůj deník jen tak (bez značky odchodu)', () => deleteDoc(doc(db(S), 'denik', 'stary')));
  await ne('vlastník: smazat svůj účet', () => deleteDoc(doc(db(S), 'ucty', 'uidS')));
  await ne('vlastník: změnit datum v účtu', () => updateDoc(doc(db(S), 'ucty', 'uidS'), { createdAt: Date.now() }));
  // me500: zkušební doba skončila, deník bez předplatného je ve verzi zdarma a psát smí dál
  await ano('verze zdarma, deník starý 30 dní: přepsat záznam', () => setDoc(doc(db(S), 'denik', 'stary', 'galerie-v2', 'e1'), zaznam('e1')));
  await ano('verze zdarma, deník starý 30 dní: nový záznam s počítadlem', () => sPocitadlem(S, 'stary', 'galerie-v2', 'n1', zaznam('n1'), 1));
  await ne('verze zdarma: nový záznam bez počítadla', () => setDoc(doc(db(S), 'denik', 'stary', 'galerie-v2', 'n2'), zaznam('n2')));
  await ano('verze zdarma: číst vlastní záznamy', () => getDoc(doc(db(S), 'denik', 'stary', 'galerie-v2', 'e1')));
  await ano('verze zdarma: smazat vlastní záznam', () => deleteDoc(doc(db(S), 'denik', 'stary', 'galerie-v2', 'e1')));
  await ano('s předplatným: přepsat záznam', () => setDoc(doc(db(P), 'denik', 'platici', 'galerie-v2', 'e1'), zaznam('e1')));
  await ne('zablokovaný vlastník: přepsat záznam', () => setDoc(doc(db(B), 'denik', 'blok', 'galerie-v2', 'e1'), zaznam('e1')));
  await ne('zablokovaný vlastník: odblokovat se', () => deleteDoc(doc(db(B), 'blokovane', 'blok')));
  await ne('kdokoli: zablokovat cizí deník', () => setDoc(doc(db(M), 'blokovane', 'alice'), { createdAt: Date.now() }));
  await ne('kdokoli: zavřít nebo otevřít registraci', () => setDoc(doc(db(M), 'nastaveni', 'registrace'), { otevrena: false, updatedAt: Date.now() }));
  await ne('kdokoli: přepsat texty podmínek', () => setDoc(doc(db(M), 'web', 'terms'), { text: 'x', updatedAt: Date.now() }));

  nadpis('Správce');
  await ano('správce (Google, ověřený): zapsat předplatné', () => setDoc(doc(db(SPRAVCE), 'predplatne', 'alice'), { do: Timestamp.fromMillis(Date.now() + 30 * DEN), typ: 'beta', updatedAt: Date.now() }));
  await ano('správce: výpis účtů', () => getDocs(collection(db(SPRAVCE), 'ucty')));
  await ne('e-mail správce, ale přihlášení heslem: zapsat předplatné', () => setDoc(doc(db(FALESNY), 'predplatne', 'stary'), { do: Timestamp.fromMillis(Date.now() + 30 * DEN), typ: 'beta', updatedAt: Date.now() }));
  await ne('e-mail správce, ale neověřený: výpis účtů', () => getDocs(collection(db(FALESNY2), 'ucty')));
  await natvrdo(d => deleteDoc(doc(d, 'predplatne', 'alice')));

  nadpis('Registrace a jména');
  const zaloz = async (c, uid, email, jmeno, navicDenik, navicUcet) => {
    const b = writeBatch(db(c));
    b.set(doc(db(c), 'denik', jmeno), Object.assign({ uid: uid, createdAt: serverTimestamp() }, navicDenik || {}));
    b.set(doc(db(c), 'ucty', uid), Object.assign({ jmeno: jmeno, email: email, createdAt: Date.now() }, navicUcet || {}));
    await b.commit();
  };
  await ne('zabrat existující jméno', () => zaloz(N, 'uidN', 'novy@example.com', 'alice'));
  await ne('vyhrazené jméno admin', () => zaloz(N, 'uidN', 'novy@example.com', 'admin'));
  await pokus('vyhrazené jméno billing (nové v me31)', false, () => zaloz(N, 'uidN', 'novy@example.com', 'billing'));
  await ne('jméno s tečkou', () => zaloz(N, 'uidN', 'novy@example.com', 'a.b.c'));
  await ne('jméno velkými písmeny', () => zaloz(N, 'uidN', 'novy@example.com', 'Novy'));
  await ne('deník bez účtu', () => setDoc(doc(db(N), 'denik', 'novy'), { uid: 'uidN', createdAt: serverTimestamp() }));
  await ne('deník s datem založení v budoucnu (delší zkouška)', () => zaloz(N, 'uidN', 'novy@example.com', 'novy', { createdAt: Timestamp.fromMillis(Date.now() + 365 * DEN) }));
  await ne('deník na cizí účet', () => zaloz(N, 'uidM', 'mallory@example.com', 'novy'));
  await ne('účet s cizím e-mailem', () => zaloz(N, 'uidN', 'nekdo-jiny@example.com', 'novy'));
  await ano('řádná registrace', () => zaloz(N, 'uidN', 'novy@example.com', 'novy'));
  await ne('druhý deník na stejný účet', () => zaloz(N, 'uidN', 'novy@example.com', 'novy-dva'));
  await natvrdo(d => setDoc(doc(d, 'nastaveni', 'registrace'), { otevrena: false, updatedAt: Date.now() }));
  await ne('registrace zavřená: nepozvaný', () => zaloz(N2, 'uidN2', 'novy2@example.com', 'novy2'));
  await ano('registrace zavřená: pozvaný', () => zaloz(kdo('uidPz', 'pozvany@example.com'), 'uidPz', 'pozvany@example.com', 'pozvany'));
  await natvrdo(d => setDoc(doc(d, 'nastaveni', 'registrace'), { otevrena: true, updatedAt: Date.now() }));

  nadpis('Počet záznamů (nahnání účtu, obejití limitu)');
  await pokus('vlastník: nový záznam BEZ počítadla (přímý zápis skriptem)', !maPocitadlo ? true : false, () => setDoc(doc(db(A), 'denik', 'alice', 'galerie-v2', 'p1'), zaznam('p1')));
  if (!maPocitadlo) {
    console.log('       ^ tahle pravidla počítadlo nemají: řádek výše je díra z auditu (neomezený počet záznamů).');
    diry++; dobre--;
  } else {
    await ano('vlastník: nový záznam s počítadlem (tak ukládá aplikace)', () => sPocitadlem(A, 'alice', 'galerie-v2', 'p2', zaznam('p2'), 1));
    await ano('vlastník: druhý nový záznam, počítadlo 2', () => sPocitadlem(A, 'alice', 'galerie-v2', 'p3', zaznam('p3'), 2));
    await ne('dva nové záznamy na jedno zvýšení počítadla', async () => {
      const b = writeBatch(db(A));
      b.set(doc(db(A), 'zaznamy', 'alice'), { pocet: 3, posledni: 'galerie-v2/q1' });
      b.set(doc(db(A), 'denik', 'alice', 'galerie-v2', 'q1'), zaznam('q1'));
      b.set(doc(db(A), 'denik', 'alice', 'galerie-v2', 'q2'), zaznam('q2'));
      await b.commit();
    });
    await ne('nový záznam, počítadlo ukazuje na jiný dokument', async () => {
      const b = writeBatch(db(A));
      b.set(doc(db(A), 'zaznamy', 'alice'), { pocet: 3, posledni: 'galerie-v2/neco-jineho' });
      b.set(doc(db(A), 'denik', 'alice', 'galerie-v2', 'q3'), zaznam('q3'));
      await b.commit();
    });
    await ne('nový záznam, počítadlo ukazuje na stejné id v jiné kolekci', async () => {
      const b = writeBatch(db(A));
      b.set(doc(db(A), 'zaznamy', 'alice'), { pocet: 3, posledni: 'stranky/q4' });
      b.set(doc(db(A), 'denik', 'alice', 'galerie-v2', 'q4'), zaznam('q4'));
      await b.commit();
    });
    await ne('nový záznam bez zvýšení počítadla (jen přepsané posledni)', async () => {
      const b = writeBatch(db(A));
      b.set(doc(db(A), 'zaznamy', 'alice'), { pocet: 2, posledni: 'galerie-v2/q5' });
      b.set(doc(db(A), 'denik', 'alice', 'galerie-v2', 'q5'), zaznam('q5'));
      await b.commit();
    });
    await ne('snížit počítadlo', () => setDoc(doc(db(A), 'zaznamy', 'alice'), { pocet: 1, posledni: 'x' }));
    await ne('skočit počítadlem o víc než jedna', () => setDoc(doc(db(A), 'zaznamy', 'alice'), { pocet: 9, posledni: 'x' }));
    await ne('smazat počítadlo', () => deleteDoc(doc(db(A), 'zaznamy', 'alice')));
    await ne('cizí člověk: zvýšit cizí počítadlo (vyčerpat limit)', () => setDoc(doc(db(M), 'zaznamy', 'alice'), { pocet: 3, posledni: 'x' }));
    await ne('cizí člověk: přečíst cizí počítadlo', () => getDoc(doc(db(M), 'zaznamy', 'alice')));
    await ano('vlastník: přečíst své počítadlo', () => getDoc(doc(db(A), 'zaznamy', 'alice')));
    await ne('počítadlo s polem navíc', () => setDoc(doc(db(A), 'zaznamy', 'alice'), { pocet: 3, posledni: 'x', data: 'x'.repeat(1000) }));
    await ano('přepsat existující záznam obyčejným zápisem (psaní poznámky)', () => setDoc(doc(db(A), 'denik', 'alice', 'galerie-v2', 'p2'), zaznam('p2', { title: 'upraveno' })));
    await ne('poznámka delší než 200 000 znaků', () => setDoc(doc(db(A), 'denik', 'alice', 'galerie-v2', 'p2'), zaznam('p2', { notes: 'x'.repeat(200001) })));
    await ano('nastavení deníku (meta) bez počítadla', () => setDoc(doc(db(A), 'denik', 'alice', 'galerie-v2', 'meta'), { meta: true, credo: 'citát', updatedAt: Date.now() }, { merge: true }));

    // koš
    await ano('přesun do koše jedním zápisem (bez počítadla)', async () => {
      const b = writeBatch(db(A));
      b.set(doc(db(A), 'denik', 'alice', 'galerie-v2-kos', 'p2'), zaznam('p2', { deleted: true }));
      b.delete(doc(db(A), 'denik', 'alice', 'galerie-v2', 'p2'));
      await b.commit();
    });
    await ano('obnovení z koše jedním zápisem (bez počítadla)', async () => {
      const b = writeBatch(db(A));
      b.set(doc(db(A), 'denik', 'alice', 'galerie-v2', 'p2'), zaznam('p2'));
      b.delete(doc(db(A), 'denik', 'alice', 'galerie-v2-kos', 'p2'));
      await b.commit();
    });
    await ne('nový dokument rovnou do koše bez počítadla', () => setDoc(doc(db(A), 'denik', 'alice', 'galerie-v2-kos', 'z1'), zaznam('z1', { deleted: true })));
    await ne('„přesun" do koše, ale originál nesmazán (kopie zdarma)', async () => {
      const b = writeBatch(db(A));
      b.set(doc(db(A), 'denik', 'alice', 'galerie-v2-kos', 'p3'), zaznam('p3', { deleted: true }));
      b.set(doc(db(A), 'denik', 'alice', 'galerie-v2', 'p3'), zaznam('p3', { title: 'pořád tady' }));
      await b.commit();
    });
    await ne('„přesun" z neexistujícího originálu', async () => {
      const b = writeBatch(db(A));
      b.set(doc(db(A), 'denik', 'alice', 'galerie-v2-kos', 'z2'), zaznam('z2', { deleted: true }));
      b.delete(doc(db(A), 'denik', 'alice', 'galerie-v2', 'z2'));
      await b.commit();
    });

    // stránky
    await ne('nový koncept stránky bez počítadla', () => setDoc(doc(db(A), 'denik', 'alice', 'stranky-koncepty', 'st1'), stranka()));
    await ano('nový koncept stránky s počítadlem', () => sPocitadlem(A, 'alice', 'stranky-koncepty', 'st1', stranka(), 3));
    await ano('publikování konceptu (přesun) bez počítadla', async () => {
      const b = writeBatch(db(A));
      b.set(doc(db(A), 'denik', 'alice', 'stranky', 'st1'), stranka());
      b.delete(doc(db(A), 'denik', 'alice', 'stranky-koncepty', 'st1'));
      await b.commit();
    });
    await ano('uložení existující stránky', () => setDoc(doc(db(A), 'denik', 'alice', 'stranky', 'st1'), stranka({ nazev: 'Jinak' })));
    await ne('stránka s polem navíc', () => setDoc(doc(db(A), 'denik', 'alice', 'stranky', 'st1'), stranka({ zlo: 'x' })));
    await ne('stránka s HTML nad 700 000 znaků', () => setDoc(doc(db(A), 'denik', 'alice', 'stranky', 'st1'), stranka({ html: 'x'.repeat(700001) })));
    await ne('nový vzkaz bez počítadla', () => setDoc(doc(db(A), 'denik', 'alice', 'vzkazy', 'v1'), { text: 'x', createdAt: Date.now() }));
    await ne('nepřihlášený: vzkaz do cizího deníku', () => setDoc(doc(db(ANON), 'denik', 'alice', 'vzkazy-nove', 'v2'), { text: 'spam', createdAt: Date.now() }));

    // stropy
    await natvrdo(d => setDoc(doc(d, 'zaznamy', 'alice'), { pocet: 2000, posledni: 'x' }));
    await ne('verze zdarma: dokument číslo 2001 (skrytá pojistka)', () => sPocitadlem(A, 'alice', 'galerie-v2', 'l1', zaznam('l1'), 2001));
    await ano('na stropu: přepis existujícího záznamu pořád jde', () => setDoc(doc(db(A), 'denik', 'alice', 'galerie-v2', 'p3'), zaznam('p3', { title: 'pořád jde' })));
    await ano('na stropu: přesun do koše pořád jde', async () => {
      const b = writeBatch(db(A));
      b.set(doc(db(A), 'denik', 'alice', 'galerie-v2-kos', 'p3'), zaznam('p3', { deleted: true }));
      b.delete(doc(db(A), 'denik', 'alice', 'galerie-v2', 'p3'));
      await b.commit();
    });
    await natvrdo(d => setDoc(doc(d, 'zaznamy', 'alice'), { pocet: 1999, posledni: 'x' }));
    await ano('verze zdarma: dokument číslo 2000 (poslední povolený)', () => sPocitadlem(A, 'alice', 'galerie-v2', 'l2', zaznam('l2'), 2000));
    await natvrdo(d => setDoc(doc(d, 'zaznamy', 'platici'), { pocet: 2000, posledni: 'x' }));
    await ano('s předplatným: záznam číslo 2001', () => sPocitadlem(P, 'platici', 'galerie-v2', 'l1', zaznam('l1'), 2001));
    await natvrdo(d => setDoc(doc(d, 'zaznamy', 'platici'), { pocet: 20000, posledni: 'x' }));
    await ne('s předplatným: záznam číslo 20 001', () => sPocitadlem(P, 'platici', 'galerie-v2', 'l2', zaznam('l2'), 20001));
  }

  nadpis('Výřez na úvodní stránce (sdilene)');
  await ne('cizí člověk: dát souhlas za cizí deník', () => setDoc(doc(db(M), 'sdilene', 'alice'), { uid: 'uidM', od: serverTimestamp() }));
  await ne('vlastník: souhlas s cizím uid', () => setDoc(doc(db(A), 'sdilene', 'alice'), { uid: 'uidM', od: serverTimestamp() }));
  await ne('vlastník: souhlas s polem navíc', () => setDoc(doc(db(A), 'sdilene', 'alice'), { uid: 'uidA', od: serverTimestamp(), text: 'reklama' }));
  await ano('vlastník: řádný souhlas', () => setDoc(doc(db(A), 'sdilene', 'alice'), { uid: 'uidA', od: serverTimestamp() }));
  await ne('zablokovaný vlastník: souhlas', () => setDoc(doc(db(B), 'sdilene', 'blok'), { uid: 'uidB', od: serverTimestamp() }));
  await ne('cizí člověk: zrušit cizí souhlas', () => deleteDoc(doc(db(M), 'sdilene', 'alice')));
  await ano('vlastník: zrušit svůj souhlas', () => deleteDoc(doc(db(A), 'sdilene', 'alice')));
  // me464: správce smí deník vrátit do feedu, ale jen s uid vlastníka a ne zablokovaný
  await ne('správce: souhlas s cizím uid', () => setDoc(doc(db(SPRAVCE), 'sdilene', 'alice'), { uid: 'uidAdmin', od: serverTimestamp() }));
  await ne('správce: souhlas s polem navíc', () => setDoc(doc(db(SPRAVCE), 'sdilene', 'alice'), { uid: 'uidA', od: serverTimestamp(), text: 'x' }));
  await ne('správce: souhlas pro neexistující deník', () => setDoc(doc(db(SPRAVCE), 'sdilene', 'nikdo'), { uid: 'uidA', od: serverTimestamp() }));
  await ne('správce: souhlas pro zablokovaný deník', () => setDoc(doc(db(SPRAVCE), 'sdilene', 'blok'), { uid: 'uidB', od: serverTimestamp() }));
  await ne('falešný správce (heslo): vrátit do feedu', () => setDoc(doc(db(FALESNY), 'sdilene', 'alice'), { uid: 'uidA', od: serverTimestamp() }));
  await ano('správce: vrátit deník do feedu', () => setDoc(doc(db(SPRAVCE), 'sdilene', 'alice'), { uid: 'uidA', od: serverTimestamp() }));
  await ne('správce: přepsat existující souhlas', () => setDoc(doc(db(SPRAVCE), 'sdilene', 'alice'), { uid: 'uidA', od: serverTimestamp() }));
  await ano('správce: zrušit souhlas', () => deleteDoc(doc(db(SPRAVCE), 'sdilene', 'alice')));

  nadpis('Společné Everything na nothings.me (sdilene-everything, me730)');
  await ne('vlastník: druhý souhlas bez prvního (není na zdi)', () => setDoc(doc(db(A), 'sdilene-everything', 'alice'), { uid: 'uidA', od: serverTimestamp() }));
  await ano('vlastník: první souhlas (zeď)', () => setDoc(doc(db(A), 'sdilene', 'alice'), { uid: 'uidA', od: serverTimestamp() }));
  await ne('cizí člověk: druhý souhlas za cizí deník', () => setDoc(doc(db(M), 'sdilene-everything', 'alice'), { uid: 'uidM', od: serverTimestamp() }));
  await ne('vlastník: druhý souhlas s cizím uid', () => setDoc(doc(db(A), 'sdilene-everything', 'alice'), { uid: 'uidM', od: serverTimestamp() }));
  await ne('vlastník: druhý souhlas s polem navíc', () => setDoc(doc(db(A), 'sdilene-everything', 'alice'), { uid: 'uidA', od: serverTimestamp(), text: 'x' }));
  await ne('správce: druhý souhlas za majitele', () => setDoc(doc(db(SPRAVCE), 'sdilene-everything', 'alice'), { uid: 'uidA', od: serverTimestamp() }));
  await ano('vlastník: řádný druhý souhlas', () => setDoc(doc(db(A), 'sdilene-everything', 'alice'), { uid: 'uidA', od: serverTimestamp() }));
  await ne('vlastník: přepsat druhý souhlas', () => setDoc(doc(db(A), 'sdilene-everything', 'alice'), { uid: 'uidA', od: serverTimestamp() }));
  await ano('kdokoli: přečíst seznam (stránka ho čte)', () => getDocs(collection(db(M), 'sdilene-everything')));
  await ne('cizí člověk: zrušit cizí druhý souhlas', () => deleteDoc(doc(db(M), 'sdilene-everything', 'alice')));
  await ano('vlastník: zrušit druhý souhlas', () => deleteDoc(doc(db(A), 'sdilene-everything', 'alice')));
  await ano('vlastník: znovu druhý souhlas', () => setDoc(doc(db(A), 'sdilene-everything', 'alice'), { uid: 'uidA', od: serverTimestamp() }));
  await ano('správce: zrušit druhý souhlas', () => deleteDoc(doc(db(SPRAVCE), 'sdilene-everything', 'alice')));
  await ano('vlastník: zrušit první souhlas', () => deleteDoc(doc(db(A), 'sdilene', 'alice')));

  nadpis('Limit fotek (rezervace v databázi)');
  const rezervuj = async (c, uid, soubor, pocet) => {
    const b = writeBatch(db(c));
    b.set(doc(db(c), 'fotky', uid), { pocet: pocet, posledni: soubor });
    b.set(doc(db(c), 'fotky', uid, 'soubory', soubor), { createdAt: serverTimestamp() });
    await b.commit();
  };
  await ne('rezervace bez počítadla fotek', () => setDoc(doc(db(A), 'fotky', 'uidA', 'soubory', 'a1.jpg'), { createdAt: serverTimestamp() }));
  await ne('počítadlo fotek bez rezervace', () => setDoc(doc(db(A), 'fotky', 'uidA'), { pocet: 1, posledni: 'a1.jpg' }));
  await ano('řádná rezervace první fotky', () => rezervuj(A, 'uidA', 'a1.jpg', 1));
  await ne('dvě rezervace na jedno zvýšení', async () => {
    const b = writeBatch(db(A));
    b.set(doc(db(A), 'fotky', 'uidA'), { pocet: 2, posledni: 'a2.jpg' });
    b.set(doc(db(A), 'fotky', 'uidA', 'soubory', 'a2.jpg'), { createdAt: serverTimestamp() });
    b.set(doc(db(A), 'fotky', 'uidA', 'soubory', 'a3.jpg'), { createdAt: serverTimestamp() });
    await b.commit();
  });
  await ne('snížit počítadlo fotek', () => setDoc(doc(db(A), 'fotky', 'uidA'), { pocet: 0, posledni: 'a1.jpg' }));
  await ne('smazat počítadlo fotek', () => deleteDoc(doc(db(A), 'fotky', 'uidA')));
  await ne('smazat rezervaci (a uvolnit si místo)', () => deleteDoc(doc(db(A), 'fotky', 'uidA', 'soubory', 'a1.jpg')));
  await ne('rezervace v cizí složce', () => rezervuj(M, 'uidA', 'm1.jpg', 2));
  await ne('rezervace souboru s jinou příponou', () => rezervuj(A, 'uidA', 'a4.html', 2));
  await ne('rezervace s cestou v názvu', () => rezervuj(A, 'uidA', '../x.jpg', 2));
  // me500: skrytý strop fotek: zdarma 200, beta deník 300 (t-prispevky.js), s předplatným 10 000
  await natvrdo(d => setDoc(doc(d, 'fotky', 'uidA'), { pocet: 199, posledni: 'a1.jpg' }));
  await ano('verze zdarma: fotka číslo 200 (poslední povolená)', () => rezervuj(A, 'uidA', 'a200.jpg', 200));
  await ne('verze zdarma: fotka číslo 201', () => rezervuj(A, 'uidA', 'a201.jpg', 201));
  await natvrdo(d => setDoc(doc(d, 'fotky', 'uidP'), { pocet: 3000, posledni: 'x.jpg' }));
  await ano('s předplatným: fotka číslo 3001', () => rezervuj(P, 'uidP', 'p3001.jpg', 3001));
  await natvrdo(d => setDoc(doc(d, 'fotky', 'uidP'), { pocet: 10000, posledni: 'x.jpg' }));
  await ne('s předplatným: fotka číslo 10 001', () => rezervuj(P, 'uidP', 'p10001.jpg', 10001));
  await ano('verze zdarma, deník starý 30 dní: rezervace fotky', () => rezervuj(S, 'uidS', 's1.jpg', 1));

  nadpis('Úložiště fotek');
  const jpg = new Uint8Array(2000), velky = new Uint8Array(1600 * 1024);
  const meta = { contentType: 'image/jpeg' };
  await ne('nahrání bez rezervace', () => uploadBytes(ref(st(A), 'u/uidA/bez_rezervace.jpg'), jpg, meta));
  await ano('nahrání s rezervací', () => uploadBytes(ref(st(A), 'u/uidA/a1.jpg'), jpg, meta));
  await ne('přepis už nahrané fotky', () => uploadBytes(ref(st(A), 'u/uidA/a1.jpg'), jpg, meta));
  await natvrdo(d => setDoc(doc(d, 'fotky', 'uidA', 'soubory', 'velky.jpg'), { createdAt: Timestamp.now() }));
  await ne('soubor nad 1,5 MB', () => uploadBytes(ref(st(A), 'u/uidA/velky.jpg'), velky, meta));
  await natvrdo(d => setDoc(doc(d, 'fotky', 'uidA', 'soubory', 'stranka.jpg'), { createdAt: Timestamp.now() }));
  await ne('soubor hlášený jako HTML', () => uploadBytes(ref(st(A), 'u/uidA/stranka.jpg'), jpg, { contentType: 'text/html' }));
  await ne('soubor hlášený jako SVG', () => uploadBytes(ref(st(A), 'u/uidA/stranka.jpg'), jpg, { contentType: 'image/svg+xml' }));
  await ne('cizí člověk: nahrání do cizí složky s cizí rezervací', () => uploadBytes(ref(st(M), 'u/uidA/stranka.jpg'), jpg, meta));
  await ne('nepřihlášený: nahrání', () => uploadBytes(ref(st(ANON), 'u/uidA/stranka.jpg'), jpg, meta));
  await ne('nahrání mimo složku u/', () => uploadBytes(ref(st(A), 'jinde/a1.jpg'), jpg, meta));
  await ano('nepřihlášený: zobrazení jedné fotky', () => getBytes(ref(st(ANON), 'u/uidA/a1.jpg')));
  await ne('nepřihlášený: výpis cizí složky', () => listAll(ref(st(ANON), 'u/uidA')));
  await ne('cizí člověk: výpis cizí složky', () => listAll(ref(st(M), 'u/uidA')));
  await ne('cizí člověk: smazání cizí fotky', () => deleteObject(ref(st(M), 'u/uidA/a1.jpg')));
  await ano('vlastník: smazání své fotky', () => deleteObject(ref(st(A), 'u/uidA/a1.jpg')));

  console.log('\n=====================================================');
  console.log('pokusů: ' + (dobre + diry + rozbito) + ' | v pořádku: ' + dobre + ' | DÍRY: ' + diry + ' | ROZBITO: ' + rozbito);
  if (diry || rozbito) { console.log('\nCo nesedí:'); vysledky.filter(v => !v.sedi).forEach(v => console.log('  ' + v.radek)); }
  await env.cleanup();
  process.exit(diry || rozbito ? 1 : 0);
})().catch(e => { console.error('TEST SPADL:', e); process.exit(2); });
