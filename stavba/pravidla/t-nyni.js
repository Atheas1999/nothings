/* nothings.me – the Now page (me627).
   Lines are in denik/<name>/nyni/<page id>/radky/r1..r30. Public reads only for a published page,
   only the owner writes and only into an existing page (published or draft). Text at most 200 characters,
   group name at most 30, start day not in the future, zmeneno only "now" or unchanged. */
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { setLogLevel } = require('firebase/app'); setLogLevel('silent');
const { doc, setDoc, getDoc, getDocs, deleteDoc, updateDoc, collection, serverTimestamp, Timestamp } = require('firebase/firestore');
const SLOZKA = path.join(__dirname, 'pravidla-pod-testem');
let zle = 0, pocet = 0;
const pokus = async (popis, maProjit, akce) => { let proslo; try { await akce(); proslo = true; } catch (e) { proslo = false; } pocet++; if (proslo !== maProjit) zle++; console.log((proslo === maProjit ? 'ok    | ' : (proslo ? 'DÍRA   | ' : 'ROZBITO | ')) + popis); };
const denPred = dni => { const d = new Date(Date.now() - dni * 86400000); return d.toISOString().slice(0, 10); };
(async () => {
  const pravidla = fs.readFileSync(path.join(SLOZKA, 'firestore.rules'), 'utf8');
  const env = await initializeTestEnvironment({ projectId: 'demo-nothings', firestore: { rules: pravidla, host: '127.0.0.1', port: 8085 } });
  for (let i = 0; ; i++) { try { await env.clearFirestore(); break; } catch (e) { if (i >= 4) throw e; await new Promise(r => setTimeout(r, 1000)); } }
  const g = { firebase: { sign_in_provider: 'google.com' } };
  const kdo = (uid, email) => env.authenticatedContext(uid, Object.assign({ email: email, email_verified: true }, g));
  const A = kdo('uidA', 'alice@example.com'), M = kdo('uidM', 'mallory@example.com'), ANON = env.unauthenticatedContext();
  const db = c => c.firestore();
  const strana = (extra) => Object.assign({ slug: 'now', nazev: 'Now', html: '', createdAt: Date.now(), updatedAt: Date.now() }, extra || {});
  await env.withSecurityRulesDisabled(async c => {
    const d = c.firestore();
    await setDoc(doc(d, 'denik', 'alice'), { uid: 'uidA', createdAt: Timestamp.fromMillis(Date.now() - 3600 * 1000) });
    await setDoc(doc(d, 'ucty', 'uidA'), { jmeno: 'alice', email: 'alice@example.com', createdAt: Date.now() });
    await setDoc(doc(d, 'denik', 'mallory'), { uid: 'uidM', createdAt: Timestamp.fromMillis(Date.now() - 3600 * 1000) });
    await setDoc(doc(d, 'ucty', 'uidM'), { jmeno: 'mallory', email: 'mallory@example.com', createdAt: Date.now() });
    await setDoc(doc(d, 'denik', 'alice', 'stranky', 'nverej'), strana({ now: { uvod: '', skupiny: ['Focused on'], log: '' } }));
    await setDoc(doc(d, 'denik', 'alice', 'stranky-koncepty', 'nkoncept'), strana({ slug: 'now-2', now: { skupiny: [] } }));
    await setDoc(doc(d, 'denik', 'alice', 'stranky-kos', 'nkos'), strana({ slug: 'now-old', now: { skupiny: [] } }));
    await setDoc(doc(d, 'denik', 'alice', 'nyni', 'nkoncept', 'radky', 'r1'), { skupina: 'Reading', text: 'tajné', od: denPred(0), poradi: 10, createdAt: Timestamp.now(), updatedAt: Timestamp.now(), zmeneno: Timestamp.now() });
  });
  const dnes = denPred(0);
  const radek = (extra) => Object.assign({ skupina: 'Reading', text: 'Stoner by John Williams.', od: dnes, poradi: 10, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), zmeneno: serverTimestamp() }, extra || {});
  const R = (c, jmeno, stranka, id) => doc(db(c), 'denik', jmeno, 'nyni', stranka, 'radky', id);
  const P = (c, id) => doc(db(c), 'denik', 'alice', 'stranky', id);

  console.log('\n== NOW: STRÁNKA');
  await pokus('stránka s now projde', true, () => setDoc(P(A, 'nverej'), strana({ now: { uvod: 'Winter.', skupiny: ['Focused on', 'Reading'], log: 'plog' } })));
  await pokus('6 skupin projde', true, () => setDoc(P(A, 'nverej'), strana({ now: { skupiny: Array.from({ length: 6 }, (_, i) => 'G' + i) } })));
  await pokus('7 skupin neprojde', false, () => setDoc(P(A, 'nverej'), strana({ now: { skupiny: Array.from({ length: 7 }, (_, i) => 'G' + i) } })));
  await pokus('skupina 31 znaků neprojde', false, () => setDoc(P(A, 'nverej'), strana({ now: { skupiny: ['x'.repeat(31)] } })));
  await pokus('úvod 300 znaků projde (me633)', true, () => setDoc(P(A, 'nverej'), strana({ now: { uvod: 'x'.repeat(300), skupiny: [] } })));
  await pokus('úvod 301 znaků neprojde', false, () => setDoc(P(A, 'nverej'), strana({ now: { uvod: 'x'.repeat(301), skupiny: [] } })));
  await pokus('id Logu 41 znaků neprojde', false, () => setDoc(P(A, 'nverej'), strana({ now: { log: 'x'.repeat(41) } })));
  await pokus('pole navíc v now neprojde', false, () => setDoc(P(A, 'nverej'), strana({ now: { skupiny: [], html: '<b>' } })));
  await pokus('stránka s now vrácená zpět', true, () => setDoc(P(A, 'nverej'), strana({ now: { uvod: '', skupiny: ['Focused on', 'Reading'], log: '' } })));

  console.log('\n== NOW: TYP STRÁNKY SE NESMAŽE (me632)');
  await pokus('uložení Now bez pole now neprojde', false, () => setDoc(P(A, 'nverej'), strana()));
  await pokus('uložení Now s now: null neprojde', false, () => setDoc(P(A, 'nverej'), strana({ now: null })));
  await pokus('uložení Now s now projde', true, () => setDoc(P(A, 'nverej'), strana({ now: { uvod: '', skupiny: ['Focused on', 'Reading'], log: '' } })));
  await pokus('update jiného pole Now projde', true, () => updateDoc(P(A, 'nverej'), { vMenu: true, updatedAt: Date.now() }));
  console.log('\n== NOW: ŘÁDEK');
  await pokus('vlastník přidá řádek do zveřejněné Now', true, () => setDoc(R(A, 'alice', 'nverej', 'r1'), radek()));
  await pokus('vlastník přidá řádek do konceptu', true, () => setDoc(R(A, 'alice', 'nkoncept', 'r2'), radek()));
  await pokus('řádek do stránky v koši neprojde', false, () => setDoc(R(A, 'alice', 'nkos', 'r1'), radek()));
  await pokus('řádek do neexistující stránky neprojde', false, () => setDoc(R(A, 'alice', 'nic', 'r1'), radek()));
  await pokus('id r30 projde', true, () => setDoc(R(A, 'alice', 'nverej', 'r30'), radek()));
  await pokus('id r31 neprojde', false, () => setDoc(R(A, 'alice', 'nverej', 'r31'), radek()));
  await pokus('id r0 neprojde', false, () => setDoc(R(A, 'alice', 'nverej', 'r0'), radek()));
  await pokus('id jiného tvaru neprojde', false, () => setDoc(R(A, 'alice', 'nverej', 'xyz'), radek()));
  await pokus('text přesně 200 znaků projde', true, () => setDoc(R(A, 'alice', 'nverej', 'r2'), radek({ text: 'x'.repeat(200) })));
  await pokus('text 201 znaků neprojde', false, () => setDoc(R(A, 'alice', 'nverej', 'r3'), radek({ text: 'x'.repeat(201) })));
  await pokus('prázdný text neprojde', false, () => setDoc(R(A, 'alice', 'nverej', 'r3'), radek({ text: '' })));
  await pokus('skupina 31 znaků neprojde', false, () => setDoc(R(A, 'alice', 'nverej', 'r3'), radek({ skupina: 'x'.repeat(31) })));
  await pokus('bez skupiny neprojde', false, () => setDoc(R(A, 'alice', 'nverej', 'r3'), (() => { const r = radek(); delete r.skupina; return r; })()));
  await pokus('začátek před rokem projde', true, () => setDoc(R(A, 'alice', 'nverej', 'r3'), radek({ od: denPred(365) })));
  await pokus('začátek 1970-01-02 projde', true, () => setDoc(R(A, 'alice', 'nverej', 'r4'), radek({ od: '1970-01-02' })));
  await pokus('začátek za týden neprojde', false, () => setDoc(R(A, 'alice', 'nverej', 'r5'), radek({ od: denPred(-7) })));
  await pokus('začátek 1899 neprojde', false, () => setDoc(R(A, 'alice', 'nverej', 'r5'), radek({ od: '1899-12-31' })));
  await pokus('začátek jiného tvaru neprojde', false, () => setDoc(R(A, 'alice', 'nverej', 'r5'), radek({ od: 'yesterday' })));
  await pokus('pořadí jako text neprojde', false, () => setDoc(R(A, 'alice', 'nverej', 'r5'), radek({ poradi: '1' })));
  await pokus('zmeneno z prohlížeče (starý čas) neprojde', false, () => setDoc(R(A, 'alice', 'nverej', 'r5'), radek({ zmeneno: Timestamp.fromMillis(Date.now() + 86400000 * 30) })));
  await pokus('čas založení z prohlížeče neprojde', false, () => setDoc(R(A, 'alice', 'nverej', 'r5'), radek({ createdAt: Timestamp.fromMillis(Date.now() - 86400000 * 30) })));
  await pokus('pole navíc neprojde', false, () => setDoc(R(A, 'alice', 'nverej', 'r5'), radek({ html: '<script>' })));
  await pokus('odkaz https projde', true, () => setDoc(R(A, 'alice', 'nverej', 'r5'), radek({ odkazy: [{ t: 'Stoner', u: 'https://example.com/stoner' }] })));
  await pokus('odkaz javascript: neprojde', false, () => setDoc(R(A, 'alice', 'nverej', 'r6'), radek({ odkazy: [{ t: 'Stoner', u: 'javascript:alert(1)' }] })));
  await pokus('4 odkazy neprojdou', false, () => setDoc(R(A, 'alice', 'nverej', 'r6'), radek({ odkazy: [1, 2, 3, 4].map(i => ({ t: 'S', u: 'https://example.com/' + i })) })));
  await pokus('cizí přihlášený nezapíše', false, () => setDoc(R(M, 'alice', 'nverej', 'r7'), radek()));
  await pokus('nepřihlášený nezapíše', false, () => setDoc(R(ANON, 'alice', 'nverej', 'r7'), radek()));

  console.log('\n== NOW: ÚPRAVA A MAZÁNÍ');
  await pokus('vlastník změní text a zmeneno', true, () => updateDoc(R(A, 'alice', 'nverej', 'r1'), { text: 'Changed.', zmeneno: serverTimestamp(), updatedAt: serverTimestamp() }));
  await pokus('vlastník změní jen pořadí (zmeneno zůstane)', true, () => updateDoc(R(A, 'alice', 'nverej', 'r1'), { poradi: 30, updatedAt: serverTimestamp() }));
  await pokus('zmeneno do budoucna neprojde', false, () => updateDoc(R(A, 'alice', 'nverej', 'r1'), { zmeneno: Timestamp.fromMillis(Date.now() + 86400000 * 365), updatedAt: serverTimestamp() }));
  await pokus('zmeneno do minulosti neprojde', false, () => updateDoc(R(A, 'alice', 'nverej', 'r1'), { zmeneno: Timestamp.fromMillis(Date.now() - 86400000 * 365), updatedAt: serverTimestamp() }));
  await pokus('změna createdAt neprojde', false, () => updateDoc(R(A, 'alice', 'nverej', 'r1'), { createdAt: Timestamp.fromMillis(1000), updatedAt: serverTimestamp() }));
  await pokus('cizí nezmění', false, () => updateDoc(R(M, 'alice', 'nverej', 'r1'), { text: 'x', updatedAt: serverTimestamp() }));
  await pokus('cizí nesmaže', false, () => deleteDoc(R(M, 'alice', 'nverej', 'r1')));

  console.log('\n== NOW: ČTENÍ');
  await pokus('nepřihlášený vypíše řádky zveřejněné Now', true, () => getDocs(collection(db(ANON), 'denik', 'alice', 'nyni', 'nverej', 'radky')));
  await pokus('nepřihlášený nepřečte řádky konceptu', false, () => getDocs(collection(db(ANON), 'denik', 'alice', 'nyni', 'nkoncept', 'radky')));
  await pokus('nepřihlášený nepřečte jeden řádek konceptu', false, () => getDoc(R(ANON, 'alice', 'nkoncept', 'r1')));
  await pokus('vlastník přečte řádky konceptu', true, () => getDocs(collection(db(A), 'denik', 'alice', 'nyni', 'nkoncept', 'radky')));
  await pokus('vlastník smaže svůj řádek', true, () => deleteDoc(R(A, 'alice', 'nverej', 'r2')));

  console.log('nyni: pokusů ' + pocet + ', nesedí ' + zle);
  await env.cleanup();
  process.exit(zle ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
