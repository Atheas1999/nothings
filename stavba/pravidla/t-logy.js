/* nothings.me – stránka typu Log (me620).
   Zápisy jsou v denik/<jméno>/logy/<id stránky>/zapisy/<den-pořadí>. Veřejnost je čte jen
   u zveřejněné stránky, píše jen vlastník a jen do existující stránky (zveřejněné nebo konceptu).
   Text nejvýš 3000 znaků, záložka nejvýš 30, den jen včera až zítra, nejvýš 20 za den. */
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { setLogLevel } = require('firebase/app'); setLogLevel('silent');
const { doc, setDoc, getDoc, getDocs, deleteDoc, updateDoc, collection, serverTimestamp, Timestamp, writeBatch } = require('firebase/firestore');
const SLOZKA = path.join(__dirname, 'pravidla-pod-testem');
let zle = 0, pocet = 0;
const pokus = async (popis, maProjit, akce) => { let proslo; try { await akce(); proslo = true; } catch (e) { proslo = false; } pocet++; if (proslo !== maProjit) zle++; console.log((proslo === maProjit ? 'ok    | ' : (proslo ? 'DÍRA   | ' : 'ROZBITO | ')) + popis); };
const denPred = dni => { const d = new Date(Date.now() - dni * 86400000); return d.toISOString().slice(0, 10); };
(async () => {
  const pravidla = fs.readFileSync(path.join(SLOZKA, 'firestore.rules'), 'utf8');
  const env = await initializeTestEnvironment({ projectId: 'demo-nothings', firestore: { rules: pravidla, host: '127.0.0.1', port: 8085 } });
  // předchozí test občas skončí uprostřed spojení (CANCELLED); vyčištění zkusit znovu
  for (let i = 0; ; i++) { try { await env.clearFirestore(); break; } catch (e) { if (i >= 4) throw e; await new Promise(r => setTimeout(r, 1000)); } }
  const g = { firebase: { sign_in_provider: 'google.com' } };
  const kdo = (uid, email) => env.authenticatedContext(uid, Object.assign({ email: email, email_verified: true }, g));
  const A = kdo('uidA', 'alice@example.com'), M = kdo('uidM', 'mallory@example.com'), ANON = env.unauthenticatedContext();
  const db = c => c.firestore();
  const strana = (extra) => Object.assign({ slug: 'films', nazev: 'Films', html: '', createdAt: Date.now(), updatedAt: Date.now() }, extra || {});
  await env.withSecurityRulesDisabled(async c => {
    const d = c.firestore();
    await setDoc(doc(d, 'denik', 'alice'), { uid: 'uidA', createdAt: Timestamp.fromMillis(Date.now() - 3600 * 1000) });
    await setDoc(doc(d, 'ucty', 'uidA'), { jmeno: 'alice', email: 'alice@example.com', createdAt: Date.now() });
    await setDoc(doc(d, 'denik', 'mallory'), { uid: 'uidM', createdAt: Timestamp.fromMillis(Date.now() - 3600 * 1000) });
    await setDoc(doc(d, 'ucty', 'uidM'), { jmeno: 'mallory', email: 'mallory@example.com', createdAt: Date.now() });
    await setDoc(doc(d, 'denik', 'alice', 'stranky', 'pverej'), strana({ log: { zalozky: ['Watched'], uvod: '' } }));
    await setDoc(doc(d, 'denik', 'alice', 'stranky-koncepty', 'pkoncept'), strana({ slug: 'books', log: { zalozky: [] } }));
    await setDoc(doc(d, 'denik', 'alice', 'stranky-kos', 'pkos'), strana({ slug: 'old', log: { zalozky: [] } }));
    await setDoc(doc(d, 'denik', 'alice', 'logy', 'pkoncept', 'zapisy', denPred(0) + '-1'), { text: 'tajné', den: denPred(0), createdAt: Timestamp.now(), updatedAt: Timestamp.now() });
  });
  const dnes = denPred(0);
  const zapis = (extra) => Object.assign({ zalozka: 'Watched', text: 'Perfect Days. Quiet and kind.', den: dnes, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }, extra || {});
  const Z = (c, jmeno, stranka, id) => doc(db(c), 'denik', jmeno, 'logy', stranka, 'zapisy', id);

  console.log('\n== LOG: STRÁNKA');
  const P = (c, id) => doc(db(c), 'denik', 'alice', 'stranky', id);
  await pokus('stránka s log a záložkami projde', true, () => setDoc(P(A, 'pverej'), strana({ log: { zalozky: ['Watched', 'Rewatch', 'Want to see', 'Loved'], uvod: 'What I watched.' } })));
  await pokus('12 záložek projde', true, () => setDoc(P(A, 'pverej'), strana({ log: { zalozky: Array.from({ length: 12 }, (_, i) => 'T' + i) } })));
  await pokus('13 záložek neprojde', false, () => setDoc(P(A, 'pverej'), strana({ log: { zalozky: Array.from({ length: 13 }, (_, i) => 'T' + i) } })));
  await pokus('záložka 31 znaků neprojde', false, () => setDoc(P(A, 'pverej'), strana({ log: { zalozky: ['x'.repeat(31)] } })));
  await pokus('záložka jako číslo neprojde', false, () => setDoc(P(A, 'pverej'), strana({ log: { zalozky: [5] } })));
  await pokus('úvod 161 znaků neprojde', false, () => setDoc(P(A, 'pverej'), strana({ log: { uvod: 'x'.repeat(161) } })));
  await pokus('pole navíc v log neprojde', false, () => setDoc(P(A, 'pverej'), strana({ log: { zalozky: [], html: '<b>' } })));
  await pokus('Log nejde uložit bez pole log (me632)', false, () => setDoc(P(A, 'pverej'), strana()));
  // me786: Log ze záložky jiného Logu
  await pokus('log se z a tise projde', true, () => setDoc(P(A, 'pverej'), strana({ log: { zalozky: ['Watched'], uvod: '', z: 'pjiny', tise: true } })));
  await pokus('z nejde ztratit', false, () => setDoc(P(A, 'pverej'), strana({ log: { zalozky: ['Watched'], uvod: '' } })));
  await pokus('tise jde vypnout, z zůstává', true, () => setDoc(P(A, 'pverej'), strana({ log: { zalozky: ['Watched'], uvod: '', z: 'pjiny' } })));
  await pokus('z s lomítkem neprojde', false, () => setDoc(P(A, 'pverej'), strana({ log: { zalozky: [], z: '../x' } })));
  await pokus('z jako číslo neprojde', false, () => setDoc(P(A, 'pverej'), strana({ log: { zalozky: [], z: 5 } })));
  await pokus('tise false neprojde', false, () => setDoc(P(A, 'pverej'), strana({ log: { zalozky: [], z: 'pjiny', tise: false } })));
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'denik', 'alice', 'stranky', 'pverej'), strana({ log: { zalozky: ['Watched'] } })));
  await pokus('tise bez z neprojde', false, () => setDoc(P(A, 'pverej'), strana({ log: { zalozky: [], tise: true } })));
  await pokus('stránka s log vrácená zpět', true, () => setDoc(P(A, 'pverej'), strana({ log: { zalozky: ['Watched'] } })));

  console.log('\n== LOG: ZÁPIS');
  await pokus('vlastník zapíše do zveřejněného Logu', true, () => setDoc(Z(A, 'alice', 'pverej', dnes + '-1'), zapis()));
  await pokus('vlastník zapíše do konceptu Logu', true, () => setDoc(Z(A, 'alice', 'pkoncept', dnes + '-2'), zapis()));
  await pokus('zápis do Logu v koši neprojde', false, () => setDoc(Z(A, 'alice', 'pkos', dnes + '-1'), zapis()));
  await pokus('zápis do neexistující stránky neprojde', false, () => setDoc(Z(A, 'alice', 'nic', dnes + '-1'), zapis()));
  await pokus('bez záložky projde', true, () => setDoc(Z(A, 'alice', 'pverej', dnes + '-2'), (() => { const z = zapis(); delete z.zalozka; return z; })()));
  await pokus('text přesně 3000 znaků projde', true, () => setDoc(Z(A, 'alice', 'pverej', dnes + '-3'), zapis({ text: 'x'.repeat(3000) })));
  await pokus('text 3001 znaků neprojde', false, () => setDoc(Z(A, 'alice', 'pverej', dnes + '-4'), zapis({ text: 'x'.repeat(3001) })));
  await pokus('text s novými řádky projde', true, () => setDoc(Z(A, 'alice', 'pverej', dnes + '-4'), zapis({ text: 'one\ntwo' })));
  await pokus('prázdný text neprojde', false, () => setDoc(Z(A, 'alice', 'pverej', dnes + '-5'), zapis({ text: '' })));
  await pokus('záložka 31 znaků neprojde', false, () => setDoc(Z(A, 'alice', 'pverej', dnes + '-5'), zapis({ zalozka: 'x'.repeat(31) })));
  await pokus('pole navíc neprojde', false, () => setDoc(Z(A, 'alice', 'pverej', dnes + '-5'), zapis({ html: '<script>' })));
  await pokus('21. zápis za den neprojde', false, () => setDoc(Z(A, 'alice', 'pverej', dnes + '-21'), zapis()));
  await pokus('zápis zpětně o týden projde (me621)', true, () => setDoc(Z(A, 'alice', 'pverej', denPred(7) + '-1'), zapis({ den: denPred(7) })));
  await pokus('zápis s datem 1970-01-02 projde', true, () => setDoc(Z(A, 'alice', 'pverej', '1970-01-02-1'), zapis({ den: '1970-01-02' })));
  await pokus('zápis s datem 2001-05-04 projde', true, () => setDoc(Z(A, 'alice', 'pverej', '2001-05-04-1'), zapis({ den: '2001-05-04' })));
  await pokus('zápis za týden dopředu neprojde', false, () => setDoc(Z(A, 'alice', 'pverej', denPred(-7) + '-1'), zapis({ den: denPred(-7) })));
  await pokus('zápis z roku 1899 neprojde', false, () => setDoc(Z(A, 'alice', 'pverej', '1899-12-31-1'), zapis({ den: '1899-12-31' })));
  await pokus('čas založení z prohlížeče neprojde', false, () => setDoc(Z(A, 'alice', 'pverej', dnes + '-6'), zapis({ createdAt: Timestamp.fromMillis(Date.now() - 86400000 * 30) })));
  await pokus('odkaz https projde', true, () => setDoc(Z(A, 'alice', 'pverej', dnes + '-7'), zapis({ odkazy: [{ t: 'Perfect Days', u: 'https://letterboxd.com/film/perfect-days/' }] })));
  await pokus('odkaz javascript: neprojde', false, () => setDoc(Z(A, 'alice', 'pverej', dnes + '-8'), zapis({ odkazy: [{ t: 'Perfect', u: 'javascript:alert(1)' }] })));
  await pokus('cizí přihlášený nezapíše', false, () => setDoc(Z(M, 'alice', 'pverej', dnes + '-9'), zapis()));
  await pokus('nepřihlášený nezapíše', false, () => setDoc(Z(ANON, 'alice', 'pverej', dnes + '-9'), zapis()));

  // me786: stěhování záložky zapisuje i maže po dávkách, i se starými dny
  const davka = (n, od) => { const b = writeBatch(db(A)); for (let i = 0; i < n; i++) { const den = denPred(od + i); b.set(Z(A, 'alice', 'pverej', den + '-1'), zapis({ den: den, odkazy: [{ t: 'Perfect Days', u: 'https://example.com/a' }, { t: 'Quiet', u: '/post' }] })); } return b.commit(); };
  await pokus('dávka 100 zápisů projde', true, () => davka(100, 1000));
  await pokus('smazání 200 zápisů v dávce projde', true, async () => { await davka(100, 1100); const b = writeBatch(db(A)); for (let i = 0; i < 200; i++) b.delete(Z(A, 'alice', 'pverej', denPred(1000 + i) + '-1')); await b.commit(); });

  console.log('\n== LOG: ÚPRAVA A MAZÁNÍ');
  await pokus('vlastník změní záložku a text', true, () => updateDoc(Z(A, 'alice', 'pverej', dnes + '-1'), { zalozka: 'Loved', text: 'Changed.', updatedAt: serverTimestamp() }));
  await pokus('změna dne neprojde', false, () => updateDoc(Z(A, 'alice', 'pverej', dnes + '-1'), { den: denPred(1), updatedAt: serverTimestamp() }));
  await pokus('cizí nezmění', false, () => updateDoc(Z(M, 'alice', 'pverej', dnes + '-1'), { text: 'x', updatedAt: serverTimestamp() }));
  await pokus('cizí nesmaže', false, () => deleteDoc(Z(M, 'alice', 'pverej', dnes + '-1')));

  console.log('\n== LOG: ČTENÍ');
  await pokus('nepřihlášený vypíše zápisy zveřejněného Logu', true, () => getDocs(collection(db(ANON), 'denik', 'alice', 'logy', 'pverej', 'zapisy')));
  await pokus('nepřihlášený nepřečte zápisy konceptu', false, () => getDocs(collection(db(ANON), 'denik', 'alice', 'logy', 'pkoncept', 'zapisy')));
  await pokus('nepřihlášený nepřečte jeden zápis konceptu', false, () => getDoc(Z(ANON, 'alice', 'pkoncept', dnes + '-1')));
  await pokus('vlastník přečte zápisy konceptu', true, () => getDocs(collection(db(A), 'denik', 'alice', 'logy', 'pkoncept', 'zapisy')));
  await pokus('vlastník smaže svůj zápis', true, () => deleteDoc(Z(A, 'alice', 'pverej', dnes + '-2')));

  console.log('logy: pokusů ' + pocet + ', nesedí ' + zle);
  await env.cleanup();
  process.exit(zle ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
