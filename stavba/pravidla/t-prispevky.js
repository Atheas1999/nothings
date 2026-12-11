/* nothings.me – LIMITY PŘÍSPĚVKŮ (me500): strop verze, uvolnění místa smazáním,
   denní limit 20 mimo první týden, předplatné, přepočet správcem a pokusy o podvod.
   Pouští se z pust.sh. Datum bety je tu posunuté do minulosti, takže deníky
   jsou ve verzi zdarma (50); beta deník (100) zkouší t-beta.js. */
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { setLogLevel } = require('firebase/app'); setLogLevel('silent');
const { doc, setDoc, getDoc, deleteDoc, writeBatch, Timestamp, serverTimestamp } = require('firebase/firestore');
const SLOZKA = path.join(__dirname, 'pravidla-pod-testem'), DEN = 24 * 3600 * 1000;
let zle = 0, pocet = 0;
const pokus = async (popis, maProjit, akce) => {
  let proslo, chyba = '';
  try { await akce(); proslo = true; } catch (e) { proslo = false; chyba = String(e && (e.code || e.message) || e).slice(0, 80); }
  pocet++; if (proslo !== maProjit) zle++;
  console.log((proslo === maProjit ? 'ok    ' : (proslo ? 'DÍRA  ' : 'ROZBITO')) + ' | ' + (maProjit ? 'má projít ' : 'má odmítnout') + ' | ' + popis + (proslo !== maProjit && chyba ? '  [' + chyba + ']' : ''));
};
const ano = (p, a) => pokus(p, true, a), ne = (p, a) => pokus(p, false, a);
(async () => {
  const env = await initializeTestEnvironment({ projectId: 'demo-nothings', firestore: { rules: fs.readFileSync(path.join(SLOZKA, 'firestore.rules'), 'utf8'), host: '127.0.0.1', port: 8085 } });
  await env.clearFirestore();
  const g = { firebase: { sign_in_provider: 'google.com' } };
  const kdo = (uid, email) => env.authenticatedContext(uid, Object.assign({ email: email, email_verified: true }, g));
  const Z = kdo('uidZ', 'zdarma@example.com'), N = kdo('uidN', 'novacek@example.com'), P = kdo('uidP', 'platici@example.com');
  const M = kdo('uidM', 'mallory@example.com'), SPRAVCE = kdo('uidAdmin', 'admin@example.com');
  const db = c => c.firestore(), ted = Date.now();
  const natvrdo = f => env.withSecurityRulesDisabled(c => f(c.firestore()));
  await natvrdo(async d => {
    for (const [j, u, stari] of [['zdarma', 'uidZ', 30], ['novacek', 'uidN', 2], ['platici', 'uidP', 60], ['mallory', 'uidM', 30]]) {
      await setDoc(doc(d, 'denik', j), { uid: u, createdAt: Timestamp.fromMillis(ted - stari * DEN) });
      await setDoc(doc(d, 'ucty', u), { jmeno: j, email: j + '@example.com', createdAt: ted - stari * DEN });
    }
    await setDoc(doc(d, 'predplatne', 'platici'), { do: Timestamp.fromMillis(ted + 300 * DEN), typ: 'rocni', updatedAt: ted });
    for (const id of ['e1', 'e2', 'e3', 'e4']) await setDoc(doc(d, 'denik', 'zdarma', 'galerie-v2', id), { id: id, title: 'x', notes: '<p>a</p>', deleted: false, updatedAt: ted });
  });
  const zaznam = (id, navic) => Object.assign({ id: id, title: 'nový', notes: '<p>text</p>', deleted: false, updatedAt: Date.now() }, navic || {});
  const stranka = () => ({ slug: 'nova', nazev: 'Nová', html: '<p>x</p>', createdAt: Date.now(), updatedAt: Date.now() });
  const DNES = () => Timestamp.now(), VCERA = () => Timestamp.fromMillis(Date.now() - DEN);
  // Počítadlo nastavené natvrdo (stav před pokusem).
  const stav = (jmeno, c) => natvrdo(d => setDoc(doc(d, 'zaznamy', jmeno), Object.assign({ posledni: 'x' }, c)));
  const precti = async jmeno => { let v = null; await natvrdo(async d => { v = (await getDoc(doc(d, 'zaznamy', jmeno))).data(); }); return v; };
  // Nový dokument s počítadlem, hodnoty přesně podle zadání (čas serveru, pokud není jiný).
  const novy = (c, jmeno, kol, id, poc, data) => {
    const b = writeBatch(db(c));
    b.set(doc(db(c), 'zaznamy', jmeno), Object.assign({ posledni: kol + '/' + id, cas: serverTimestamp() }, poc));
    b.set(doc(db(c), 'denik', jmeno, kol, id), data || zaznam(id));
    return b.commit();
  };
  // Trvalé smazání s ubráním (jak to dělá smazPrispevek v js/core.js).
  const smaz = async (c, jmeno, kol, id, uprav) => {
    const p = await precti(jmeno);
    const b = writeBatch(db(c));
    b.delete(doc(db(c), 'denik', jmeno, kol, id));
    b.set(doc(db(c), 'zaznamy', jmeno), Object.assign({}, p, { posledni: kol + '/' + id, ted: p.ted - 1 }, uprav || {}));
    return b.commit();
  };

  console.log('\n== Strop verze zdarma (50 příspěvků)');
  await stav('zdarma', { pocet: 10, ted: 49 });
  await ano('příspěvek číslo 50 (poslední povolený)', () => novy(Z, 'zdarma', 'galerie-v2', 'p50', { pocet: 11, ted: 50, dnes: 1 }));
  await ne('příspěvek číslo 51', () => novy(Z, 'zdarma', 'galerie-v2', 'p51', { pocet: 12, ted: 51, dnes: 2 }));
  await ne('na stropu: nový koncept (koncepty se počítají)', () => novy(Z, 'zdarma', 'galerie-v2-koncepty', 'k51', { pocet: 12, ted: 51, dnes: 2 }));
  await ne('na stropu: nový dokument rovnou v koši', () => novy(Z, 'zdarma', 'galerie-v2-kos', 'z51', { pocet: 12, ted: 51, dnes: 2 }));
  await ne('na stropu: příspěvek, který počítadlo příspěvků nezvedne', () => novy(Z, 'zdarma', 'galerie-v2', 'p52', { pocet: 12, ted: 50, dnes: 2 }));
  await ano('na stropu: nová stránka (stránky se do příspěvků nepočítají)', async () => { const p = await precti('zdarma'); const b = writeBatch(db(Z)); b.set(doc(db(Z), 'zaznamy', 'zdarma'), Object.assign({}, p, { pocet: p.pocet + 1, posledni: 'stranky-koncepty/s1', stranek: (p.stranek || 0) + 1 })); b.set(doc(db(Z), 'denik', 'zdarma', 'stranky-koncepty', 's1'), stranka()); await b.commit(); });
  await ano('na stropu: úprava existujícího příspěvku', () => setDoc(doc(db(Z), 'denik', 'zdarma', 'galerie-v2', 'e1'), zaznam('e1', { title: 'upraveno' })));
  await ano('na stropu: přesun do koše a zpět', async () => {
    let b = writeBatch(db(Z)); b.set(doc(db(Z), 'denik', 'zdarma', 'galerie-v2-kos', 'e2'), zaznam('e2', { deleted: true })); b.delete(doc(db(Z), 'denik', 'zdarma', 'galerie-v2', 'e2')); await b.commit();
    b = writeBatch(db(Z)); b.set(doc(db(Z), 'denik', 'zdarma', 'galerie-v2', 'e2'), zaznam('e2')); b.delete(doc(db(Z), 'denik', 'zdarma', 'galerie-v2-kos', 'e2')); await b.commit();
  });

  console.log('\n== Smazání uvolní místo, podvody s ubíráním');
  await ano('trvalé smazání příspěvku s ubráním jedné', () => smaz(Z, 'zdarma', 'galerie-v2', 'e1'));
  await ano('na uvolněné místo jde nový příspěvek', async () => { const p = await precti('zdarma'); await novy(Z, 'zdarma', 'galerie-v2', 'p53', { pocet: p.pocet + 1, ted: p.ted + 1, dnes: p.dnes + 1, stranek: p.stranek }); });
  await ne('ubrat bez smazání (příspěvek zůstal)', async () => { const p = await precti('zdarma'); await setDoc(doc(db(Z), 'zaznamy', 'zdarma'), Object.assign({}, p, { posledni: 'galerie-v2/e3', ted: p.ted - 1 })); });
  await ne('ubrat při pouhém přesunu do koše', async () => { const p = await precti('zdarma'); const b = writeBatch(db(Z)); b.set(doc(db(Z), 'denik', 'zdarma', 'galerie-v2-kos', 'e3'), zaznam('e3', { deleted: true })); b.delete(doc(db(Z), 'denik', 'zdarma', 'galerie-v2', 'e3')); b.set(doc(db(Z), 'zaznamy', 'zdarma'), Object.assign({}, p, { posledni: 'galerie-v2/e3', ted: p.ted - 1 })); await b.commit(); });
  await ne('ubrat s odkazem na dokument, který neexistoval', async () => { const p = await precti('zdarma'); await setDoc(doc(db(Z), 'zaznamy', 'zdarma'), Object.assign({}, p, { posledni: 'galerie-v2/nikdy', ted: p.ted - 1 })); });
  await ne('ubrat s odkazem na stránku (stránky se nepočítají)', async () => { const p = await precti('zdarma'); const b = writeBatch(db(Z)); b.delete(doc(db(Z), 'denik', 'zdarma', 'stranky-koncepty', 's1')); b.set(doc(db(Z), 'zaznamy', 'zdarma'), Object.assign({}, p, { posledni: 'stranky-koncepty/s1', ted: p.ted - 1 })); await b.commit(); });
  await ne('smazat jeden a ubrat dva', () => smaz(Z, 'zdarma', 'galerie-v2', 'e3', { ted: (0) }));
  await ne('smazat a zároveň vynulovat dnešní přírůstek', () => smaz(Z, 'zdarma', 'galerie-v2', 'e3', { dnes: 0 }));
  await ne('smazat a zároveň snížit skrytou pojistku (pocet)', async () => { const p = await precti('zdarma'); await smaz(Z, 'zdarma', 'galerie-v2', 'e3', { pocet: p.pocet - 1 }); });
  await ano('smazání bez ubrání jde (uživatel si jen neuvolní místo)', () => deleteDoc(doc(db(Z), 'denik', 'zdarma', 'galerie-v2', 'e4')));
  await ne('cizí člověk ubere v cizím počítadle', async () => { const p = await precti('zdarma'); await setDoc(doc(db(M), 'zaznamy', 'zdarma'), Object.assign({}, p, { posledni: 'galerie-v2/e3', ted: p.ted - 1 })); });

  console.log('\n== Denní limit (200 nových příspěvků, skrytá pojistka, mimo první týden)');
  await stav('zdarma', { pocet: 100, ted: 5, dnes: 200, cas: DNES() });
  await ne('deník starý 30 dní: 201. příspěvek dnes', () => novy(Z, 'zdarma', 'galerie-v2', 'd21', { pocet: 101, ted: 6, dnes: 201 }));
  await ne('deník starý 30 dní: 201. příspěvek s vynulovaným dnešním počtem', () => novy(Z, 'zdarma', 'galerie-v2', 'd22', { pocet: 101, ted: 6, dnes: 1 }));
  await stav('zdarma', { pocet: 100, ted: 5, dnes: 199, cas: DNES() });
  await ano('deník starý 30 dní: 200. příspěvek dnes (poslední povolený)', () => novy(Z, 'zdarma', 'galerie-v2', 'd20', { pocet: 101, ted: 6, dnes: 200 }));
  await stav('zdarma', { pocet: 100, ted: 5, dnes: 200, cas: VCERA() });
  await ne('nový den: dnešní počet musí začít od jedné, ne pokračovat', () => novy(Z, 'zdarma', 'galerie-v2', 'v21', { pocet: 101, ted: 6, dnes: 201 }));
  await ano('nový den: první příspěvek dne', () => novy(Z, 'zdarma', 'galerie-v2', 'v1', { pocet: 101, ted: 6, dnes: 1 }));
  await stav('zdarma', { pocet: 100, ted: 5, dnes: 200, cas: DNES() });
  await ne('čas počítadla z prohlížeče, ne ze serveru', () => novy(Z, 'zdarma', 'galerie-v2', 'c1', { pocet: 101, ted: 6, dnes: 1, cas: VCERA() }));
  await ne('nová stránka, která vynuluje dnešní počet', async () => { const b = writeBatch(db(Z)); b.set(doc(db(Z), 'zaznamy', 'zdarma'), { pocet: 101, posledni: 'stranky/s9', ted: 5, dnes: 0, cas: serverTimestamp() }); b.set(doc(db(Z), 'denik', 'zdarma', 'stranky', 's9'), stranka()); await b.commit(); });
  await ne('jen počítadlo: vynulovat dnešní počet', () => setDoc(doc(db(Z), 'zaznamy', 'zdarma'), { pocet: 101, posledni: 'x', ted: 5, dnes: 0, cas: serverTimestamp() }));
  await stav('novacek', { pocet: 30, ted: 30, dnes: 30, cas: DNES() });
  await ano('první týden (deník starý 2 dny): 31. příspěvek dnes', () => novy(N, 'novacek', 'galerie-v2', 'n31', { pocet: 31, ted: 31, dnes: 31 }));
  await stav('novacek', { pocet: 30, ted: 50, dnes: 30, cas: DNES() });
  await ne('první týden: strop verze zdarma platí od prvního dne', () => novy(N, 'novacek', 'galerie-v2', 'n51', { pocet: 31, ted: 51, dnes: 31 }));

  console.log('\n== Předplatné (3000)');
  await stav('platici', { pocet: 5000, ted: 2999, dnes: 0 });
  await ano('s předplatným: příspěvek číslo 3000', () => novy(P, 'platici', 'galerie-v2', 'p3000', { pocet: 5001, ted: 3000, dnes: 1 }));
  await ne('s předplatným: příspěvek číslo 3001', () => novy(P, 'platici', 'galerie-v2', 'p3001', { pocet: 5002, ted: 3001, dnes: 2 }));
  await stav('platici', { pocet: 5000, ted: 10, dnes: 200, cas: DNES() });
  await ne('s předplatným: denní limit platí taky', () => novy(P, 'platici', 'galerie-v2', 'pd21', { pocet: 5001, ted: 11, dnes: 201 }));

  console.log('\n== Starší počítadlo bez polí příspěvků');
  await stav('mallory', { pocet: 3 });
  await ano('první příspěvek po přechodu (ted od nuly)', () => novy(M, 'mallory', 'galerie-v2', 'm1', { pocet: 4, ted: 1, dnes: 1 }));
  await stav('mallory', { pocet: 3 });
  await ano('stránka po přechodu (pole příspěvků nevzniknou)', async () => { const b = writeBatch(db(M)); b.set(doc(db(M), 'zaznamy', 'mallory'), { pocet: 4, posledni: 'stranky/ms', stranek: 1 }); b.set(doc(db(M), 'denik', 'mallory', 'stranky', 'ms'), stranka()); await b.commit(); });

  console.log('\n== Přepočet správcem');
  await stav('zdarma', { pocet: 200, ted: 9, dnes: 3, cas: DNES() });
  await ano('správce opraví počet příspěvků', async () => { const p = await precti('zdarma'); await setDoc(doc(db(SPRAVCE), 'zaznamy', 'zdarma'), Object.assign({}, p, { ted: 4 })); });
  await ne('správce nesmí měnit skrytou pojistku (pocet)', async () => { const p = await precti('zdarma'); await setDoc(doc(db(SPRAVCE), 'zaznamy', 'zdarma'), Object.assign({}, p, { pocet: 0 })); });
  await ne('vlastník si sám nastaví počet příspěvků', async () => { const p = await precti('zdarma'); await setDoc(doc(db(Z), 'zaznamy', 'zdarma'), Object.assign({}, p, { ted: 0 })); });
  await ne('počítadlo s polem navíc', async () => { const p = await precti('zdarma'); await setDoc(doc(db(SPRAVCE), 'zaznamy', 'zdarma'), Object.assign({}, p, { zlo: 1 })); });

  console.log('\npříspěvky: pokusů ' + pocet + ', nesedí ' + zle);
  await env.cleanup(); process.exit(zle ? 1 : 0);
})().catch(e => { console.error('TEST SPADL:', e); process.exit(2); });
