/* nothings.me – the Links page (me672).
   Links are in denik/<name>/odkazy/<page id>/radky/o1..o200. Public reads only for a published page,
   only the owner writes and only into an existing page (published or draft). A name at most 120 characters,
   an http(s) address at most 500, a note at most 200, a group name at most 30. */
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { setLogLevel } = require('firebase/app'); setLogLevel('silent');
const { doc, setDoc, getDoc, getDocs, deleteDoc, updateDoc, collection, serverTimestamp, Timestamp, deleteField } = require('firebase/firestore');
const SLOZKA = path.join(__dirname, 'pravidla-pod-testem');
let zle = 0, pocet = 0;
const pokus = async (popis, maProjit, akce) => { let proslo; try { await akce(); proslo = true; } catch (e) { proslo = false; } pocet++; if (proslo !== maProjit) zle++; console.log((proslo === maProjit ? 'ok    | ' : (proslo ? 'DÍRA   | ' : 'ROZBITO | ')) + popis); };
(async () => {
  const pravidla = fs.readFileSync(path.join(SLOZKA, 'firestore.rules'), 'utf8');
  const env = await initializeTestEnvironment({ projectId: 'demo-nothings', firestore: { rules: pravidla, host: '127.0.0.1', port: 8085 } });
  for (let i = 0; ; i++) { try { await env.clearFirestore(); break; } catch (e) { if (i >= 4) throw e; await new Promise(r => setTimeout(r, 1000)); } }
  const g = { firebase: { sign_in_provider: 'google.com' } };
  const kdo = (uid, email) => env.authenticatedContext(uid, Object.assign({ email: email, email_verified: true }, g));
  const A = kdo('uidA', 'alice@example.com'), M = kdo('uidM', 'mallory@example.com'), ANON = env.unauthenticatedContext();
  const db = c => c.firestore();
  const strana = (extra) => Object.assign({ slug: 'links', nazev: 'Links', html: '', createdAt: Date.now(), updatedAt: Date.now() }, extra || {});
  await env.withSecurityRulesDisabled(async c => {
    const d = c.firestore();
    await setDoc(doc(d, 'denik', 'alice'), { uid: 'uidA', createdAt: Timestamp.fromMillis(Date.now() - 3600 * 1000) });
    await setDoc(doc(d, 'ucty', 'uidA'), { jmeno: 'alice', email: 'alice@example.com', createdAt: Date.now() });
    await setDoc(doc(d, 'denik', 'mallory'), { uid: 'uidM', createdAt: Timestamp.fromMillis(Date.now() - 3600 * 1000) });
    await setDoc(doc(d, 'ucty', 'uidM'), { jmeno: 'mallory', email: 'mallory@example.com', createdAt: Date.now() });
    await setDoc(doc(d, 'denik', 'alice', 'stranky', 'lverej'), strana({ links: { uvod: '', skupiny: ['Blogs'], log: '' } }));
    await setDoc(doc(d, 'denik', 'alice', 'stranky-koncepty', 'lkoncept'), strana({ slug: 'links-2', links: { skupiny: [] } }));
    await setDoc(doc(d, 'denik', 'alice', 'stranky-kos', 'lkos'), strana({ slug: 'links-old', links: { skupiny: [] } }));
    await setDoc(doc(d, 'denik', 'alice', 'stranky', 'obycejna'), strana({ slug: 'about', nazev: 'About' }));
    await setDoc(doc(d, 'denik', 'alice', 'odkazy', 'lkoncept', 'radky', 'o1'), { skupina: 'Blogs', nazev: 'tajné', adresa: 'https://example.com/', poradi: 10, createdAt: Timestamp.now(), updatedAt: Timestamp.now() });
  });
  const odkaz = (extra) => Object.assign({ skupina: 'Blogs', nazev: 'A quiet notebook', adresa: 'https://example.com/notebook', poradi: 10, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }, extra || {});
  const R = (c, jmeno, stranka, id) => doc(db(c), 'denik', jmeno, 'odkazy', stranka, 'radky', id);
  const P = (c, id) => doc(db(c), 'denik', 'alice', 'stranky', id);

  console.log('\n== LINKS: STRÁNKA');
  await pokus('stránka s links projde', true, () => setDoc(P(A, 'lverej'), strana({ links: { uvod: 'Places I keep coming back to.', skupiny: ['Blogs', 'Tools'], log: 'plog' } })));
  await pokus('8 skupin projde', true, () => setDoc(P(A, 'lverej'), strana({ links: { skupiny: Array.from({ length: 8 }, (_, i) => 'G' + i) } })));
  await pokus('9 skupin neprojde', false, () => setDoc(P(A, 'lverej'), strana({ links: { skupiny: Array.from({ length: 9 }, (_, i) => 'G' + i) } })));
  await pokus('skupina 31 znaků neprojde', false, () => setDoc(P(A, 'lverej'), strana({ links: { skupiny: ['x'.repeat(31)] } })));
  await pokus('prázdný název skupiny neprojde', false, () => setDoc(P(A, 'lverej'), strana({ links: { skupiny: [''] } })));
  await pokus('skupina jako číslo neprojde', false, () => setDoc(P(A, 'lverej'), strana({ links: { skupiny: ['Blogs', 7] } })));
  await pokus('úvod 300 znaků projde', true, () => setDoc(P(A, 'lverej'), strana({ links: { uvod: 'x'.repeat(300), skupiny: [] } })));
  await pokus('úvod 301 znaků neprojde', false, () => setDoc(P(A, 'lverej'), strana({ links: { uvod: 'x'.repeat(301), skupiny: [] } })));
  await pokus('id Logu 41 znaků neprojde', false, () => setDoc(P(A, 'lverej'), strana({ links: { log: 'x'.repeat(41) } })));
  await pokus('pole navíc v links neprojde', false, () => setDoc(P(A, 'lverej'), strana({ links: { skupiny: [], html: '<b>' } })));
  await pokus('links jako text neprojde', false, () => setDoc(P(A, 'lverej'), strana({ links: 'ano' })));
  await pokus('stránka s links vrácená zpět', true, () => setDoc(P(A, 'lverej'), strana({ links: { uvod: '', skupiny: ['Blogs', 'Tools'], log: '' } })));

  console.log('\n== LINKS: TYP STRÁNKY SE NESMAŽE');
  await pokus('uložení Links bez pole links neprojde', false, () => setDoc(P(A, 'lverej'), strana()));
  await pokus('uložení Links s links: null neprojde', false, () => setDoc(P(A, 'lverej'), strana({ links: null })));
  await pokus('update jiného pole Links projde', true, () => updateDoc(P(A, 'lverej'), { vMenu: true, updatedAt: Date.now() }));
  await pokus('obyčejná stránka se dál uloží bez links', true, () => setDoc(P(A, 'obycejna'), strana({ slug: 'about', nazev: 'About', html: '<p>Hi</p>' })));

  console.log('\n== LINKS: ODKAZ');
  await pokus('vlastník přidá odkaz do zveřejněné Links', true, () => setDoc(R(A, 'alice', 'lverej', 'o1'), odkaz()));
  await pokus('vlastník přidá odkaz do konceptu', true, () => setDoc(R(A, 'alice', 'lkoncept', 'o2'), odkaz()));
  await pokus('odkaz do stránky v koši neprojde', false, () => setDoc(R(A, 'alice', 'lkos', 'o1'), odkaz()));
  await pokus('odkaz do neexistující stránky neprojde', false, () => setDoc(R(A, 'alice', 'nic', 'o1'), odkaz()));
  await pokus('id o200 projde', true, () => setDoc(R(A, 'alice', 'lverej', 'o200'), odkaz()));
  await pokus('id o99 projde', true, () => setDoc(R(A, 'alice', 'lverej', 'o99'), odkaz()));
  await pokus('id o201 neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'o201'), odkaz()));
  await pokus('id o0 neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'o0'), odkaz()));
  await pokus('id o01 neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'o01'), odkaz()));
  await pokus('id o1000 neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'o1000'), odkaz()));
  await pokus('id jiného tvaru neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'r1'), odkaz()));
  await pokus('název přesně 120 znaků projde', true, () => setDoc(R(A, 'alice', 'lverej', 'o2'), odkaz({ nazev: 'x'.repeat(120) })));
  await pokus('název 121 znaků neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'o3'), odkaz({ nazev: 'x'.repeat(121) })));
  await pokus('prázdný název neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'o3'), odkaz({ nazev: '' })));
  await pokus('bez názvu neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'o3'), (() => { const r = odkaz(); delete r.nazev; return r; })()));
  await pokus('bez adresy neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'o3'), (() => { const r = odkaz(); delete r.adresa; return r; })()));
  await pokus('adresa http projde', true, () => setDoc(R(A, 'alice', 'lverej', 'o3'), odkaz({ adresa: 'http://example.com/old' })));
  await pokus('adresa javascript: neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'o4'), odkaz({ adresa: 'javascript:alert(1)' })));
  await pokus('adresa data: neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'o4'), odkaz({ adresa: 'data:text/html,<script>alert(1)</script>' })));
  await pokus('adresa bez protokolu neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'o4'), odkaz({ adresa: 'example.com' })));
  await pokus('adresa s mezerou neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'o4'), odkaz({ adresa: 'https://example.com/a b' })));
  await pokus('adresa s uvozovkou neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'o4'), odkaz({ adresa: 'https://example.com/"onmouseover="x' })));
  await pokus('adresa se znakem < neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'o4'), odkaz({ adresa: 'https://example.com/<script>' })));
  await pokus('adresa 501 znaků neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'o4'), odkaz({ adresa: 'https://example.com/' + 'x'.repeat(481) })));
  await pokus('adresa 500 znaků projde', true, () => setDoc(R(A, 'alice', 'lverej', 'o4'), odkaz({ adresa: 'https://example.com/' + 'x'.repeat(480) })));
  await pokus('poznámka přesně 200 znaků projde', true, () => setDoc(R(A, 'alice', 'lverej', 'o5'), odkaz({ poznamka: 'x'.repeat(200) })));
  await pokus('poznámka 201 znaků neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'o6'), odkaz({ poznamka: 'x'.repeat(201) })));
  await pokus('prázdná poznámka neprojde (pole se vynechá)', false, () => setDoc(R(A, 'alice', 'lverej', 'o6'), odkaz({ poznamka: '' })));
  await pokus('poznámka jako číslo neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'o6'), odkaz({ poznamka: 7 })));
  await pokus('skupina 31 znaků neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'o6'), odkaz({ skupina: 'x'.repeat(31) })));
  await pokus('bez skupiny neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'o6'), (() => { const r = odkaz(); delete r.skupina; return r; })()));
  await pokus('pořadí jako text neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'o6'), odkaz({ poradi: '1' })));
  await pokus('čas založení z prohlížeče neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'o6'), odkaz({ createdAt: Timestamp.fromMillis(Date.now() - 86400000 * 300) })));
  await pokus('čas úpravy z prohlížeče neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'o6'), odkaz({ updatedAt: Timestamp.fromMillis(Date.now() - 1000) })));
  await pokus('pole navíc neprojde', false, () => setDoc(R(A, 'alice', 'lverej', 'o6'), odkaz({ html: '<script>' })));
  await pokus('cizí přihlášený nezapíše', false, () => setDoc(R(M, 'alice', 'lverej', 'o7'), odkaz()));
  await pokus('nepřihlášený nezapíše', false, () => setDoc(R(ANON, 'alice', 'lverej', 'o7'), odkaz()));
  await pokus('odkaz do obyčejné stránky cizího deníku neprojde', false, () => setDoc(R(M, 'alice', 'obycejna', 'o1'), odkaz()));

  console.log('\n== LINKS: ÚPRAVA A MAZÁNÍ');
  await pokus('vlastník změní název, adresu a poznámku', true, () => updateDoc(R(A, 'alice', 'lverej', 'o1'), { nazev: 'Changed', adresa: 'https://example.org/', poznamka: 'Why I like it.', updatedAt: serverTimestamp() }));
  await pokus('vlastník odebere poznámku', true, () => updateDoc(R(A, 'alice', 'lverej', 'o1'), { poznamka: deleteField(), updatedAt: serverTimestamp() }));
  await pokus('vlastník přesune odkaz do jiné skupiny', true, () => updateDoc(R(A, 'alice', 'lverej', 'o1'), { skupina: 'Tools', poradi: 20, updatedAt: serverTimestamp() }));
  await pokus('úprava na adresu javascript: neprojde', false, () => updateDoc(R(A, 'alice', 'lverej', 'o1'), { adresa: 'javascript:alert(1)', updatedAt: serverTimestamp() }));
  await pokus('změna createdAt neprojde (odkaz by vypadal jako nový)', false, () => updateDoc(R(A, 'alice', 'lverej', 'o1'), { createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  await pokus('změna createdAt do minulosti neprojde', false, () => updateDoc(R(A, 'alice', 'lverej', 'o1'), { createdAt: Timestamp.fromMillis(1000), updatedAt: serverTimestamp() }));
  await pokus('úprava bez nového updatedAt neprojde', false, () => updateDoc(R(A, 'alice', 'lverej', 'o1'), { nazev: 'x' }));
  await pokus('cizí nezmění', false, () => updateDoc(R(M, 'alice', 'lverej', 'o1'), { nazev: 'x', updatedAt: serverTimestamp() }));
  await pokus('cizí nesmaže', false, () => deleteDoc(R(M, 'alice', 'lverej', 'o1')));
  await pokus('nepřihlášený nesmaže', false, () => deleteDoc(R(ANON, 'alice', 'lverej', 'o1')));

  console.log('\n== LINKS: ČTENÍ');
  await pokus('nepřihlášený vypíše odkazy zveřejněné Links', true, () => getDocs(collection(db(ANON), 'denik', 'alice', 'odkazy', 'lverej', 'radky')));
  await pokus('nepřihlášený nepřečte odkazy konceptu', false, () => getDocs(collection(db(ANON), 'denik', 'alice', 'odkazy', 'lkoncept', 'radky')));
  await pokus('nepřihlášený nepřečte jeden odkaz konceptu', false, () => getDoc(R(ANON, 'alice', 'lkoncept', 'o1')));
  await pokus('cizí přihlášený nepřečte odkazy konceptu', false, () => getDocs(collection(db(M), 'denik', 'alice', 'odkazy', 'lkoncept', 'radky')));
  await pokus('vlastník přečte odkazy konceptu', true, () => getDocs(collection(db(A), 'denik', 'alice', 'odkazy', 'lkoncept', 'radky')));
  await pokus('vlastník smaže svůj odkaz', true, () => deleteDoc(R(A, 'alice', 'lverej', 'o2')));

  console.log('odkazy: pokusů ' + pocet + ', nesedí ' + zle);
  await env.cleanup();
  process.exit(zle ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
