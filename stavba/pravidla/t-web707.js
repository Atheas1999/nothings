/* nothings.me – a link to another site beside the pages (me707).
   A page document with `odkaz`: an http(s) address at most 500 characters, no text and no page type.
   Only the owner writes it; saving it without the address is refused, so an old app cannot turn it into an empty page. */
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { setLogLevel } = require('firebase/app'); setLogLevel('silent');
const { doc, setDoc, getDoc, getDocs, deleteDoc, updateDoc, collection, serverTimestamp, Timestamp, deleteField, writeBatch } = require('firebase/firestore');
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
    await setDoc(doc(d, 'denik', 'alice', 'stranky', 'web1'), strana({ slug: 'site-web1', nazev: 'My shop', vMenu: true, odkaz: 'https://shop.example.com/' }));
    await setDoc(doc(d, 'denik', 'alice', 'odkazy', 'lkoncept', 'radky', 'o1'), { skupina: 'Blogs', nazev: 'tajné', adresa: 'https://example.com/', poradi: 10, createdAt: Timestamp.now(), updatedAt: Timestamp.now() });
  });
  const P = (c, kol, id) => doc(db(c), 'denik', 'alice', kol, id);
  const w = (u, extra) => strana(Object.assign({ slug: 'site-web1', nazev: 'My shop', vMenu: true, odkaz: u }, extra || {}));

  console.log('\n== WEB V MENU: ADRESA');
  await pokus('vlastník změní adresu', true, () => setDoc(P(A, 'stranky', 'web1'), w('https://other.example.com/a?b=c')));
  await pokus('http projde', true, () => setDoc(P(A, 'stranky', 'web1'), w('http://other.example.com')));
  await pokus('změna pořadí projde', true, () => updateDoc(P(A, 'stranky', 'web1'), { poradi: 30, updatedAt: Date.now() }));
  await pokus('500 znaků projde', true, () => setDoc(P(A, 'stranky', 'web1'), w('https://a.cz/' + 'x'.repeat(487))));
  await pokus('501 znaků neprojde', false, () => setDoc(P(A, 'stranky', 'web1'), w('https://a.cz/' + 'x'.repeat(488))));
  for (const u of ['javascript:alert(1)', 'data:text/html,x', '//example.com', 'example.com', '', 'https://a.cz/"onclick', 'https://a.cz/<b>', 'https://a.cz/a b', 'x https://a.cz/'])
    await pokus('adresa ' + JSON.stringify(u) + ' neprojde', false, () => setDoc(P(A, 'stranky', 'web1'), w(u)));
  await pokus('adresa jako číslo neprojde', false, () => setDoc(P(A, 'stranky', 'web1'), w(7)));
  await pokus('adresa jako mapa neprojde', false, () => setDoc(P(A, 'stranky', 'web1'), w({ u: 'https://a.cz' })));

  console.log('\n== WEB V MENU: BEZ TEXTU A TYPU');
  await pokus('odkaz s textem stránky neprojde', false, () => setDoc(P(A, 'stranky', 'web1'), w('https://a.cz', { html: '<p>x</p>' })));
  await pokus('odkaz, který je i Log, neprojde', false, () => setDoc(P(A, 'stranky', 'web1'), w('https://a.cz', { log: { zalozky: [], uvod: '' } })));
  await pokus('odkaz, který je i Links, neprojde', false, () => setDoc(P(A, 'stranky', 'web1'), w('https://a.cz', { links: { skupiny: [] } })));
  await pokus('uložení bez adresy (stará aplikace) neprojde', false, () => setDoc(P(A, 'stranky', 'web1'), strana({ slug: 'site-web1', nazev: 'My shop' })));
  await pokus('adresa null neprojde', false, () => setDoc(P(A, 'stranky', 'web1'), w(null)));

  console.log('\n== WEB V MENU: KOŠ, NOVÝ, CIZÍ');
  const presun = (zKol, doKol, data) => { const b = writeBatch(db(A)); b.set(P(A, doKol, 'web1'), data); b.delete(P(A, zKol, 'web1')); return b.commit(); };
  await pokus('do koše bez adresy neprojde', false, () => presun('stranky', 'stranky-kos', strana({ slug: 'site-web1', nazev: 'My shop' })));
  await pokus('do koše projde', true, () => presun('stranky', 'stranky-kos', w('https://a.cz')));
  await pokus('z koše rovnou zveřejněný projde', true, () => presun('stranky-kos', 'stranky', w('https://a.cz')));
  await pokus('nový bez počítadla neprojde', false, () => setDoc(P(A, 'stranky', 'web2'), w('https://a.cz', { slug: 'site-web2' })));
  await pokus('cizí člověk adresu nezmění', false, () => setDoc(P(M, 'stranky', 'web1'), w('https://evil.example.com')));
  await pokus('nepřihlášený adresu nezmění', false, () => setDoc(P(ANON, 'stranky', 'web1'), w('https://evil.example.com')));
  await pokus('návštěvník odkaz přečte', true, () => getDoc(P(ANON, 'stranky', 'web1')));
  await pokus('obyčejná stránka se uloží jako dřív', true, () => setDoc(P(A, 'stranky', 'obycejna'), strana({ slug: 'about', nazev: 'About', html: '<p>Hi</p>' })));
  console.log('web707: pokusů ' + pocet + ', nesedí ' + zle);
  await env.cleanup();
  process.exit(zle ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
