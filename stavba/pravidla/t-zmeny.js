/* nothings.me – stránka „What changed“ v deníku (me327).
   Zápisy čte kdokoli, píše jen vlastník. Pevné čtyři druhy, text nejvýš 250 znaků,
   adresa = den + pořadí (nejvýš 20 za den), den jen včera až zítra. */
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
  await env.clearFirestore();
  const g = { firebase: { sign_in_provider: 'google.com' } };
  const kdo = (uid, email) => env.authenticatedContext(uid, Object.assign({ email: email, email_verified: true }, g));
  const A = kdo('uidA', 'alice@example.com'), M = kdo('uidM', 'mallory@example.com'), ANON = env.unauthenticatedContext();
  const db = c => c.firestore();
  await env.withSecurityRulesDisabled(async c => {
    const d = c.firestore();
    await setDoc(doc(d, 'denik', 'alice'), { uid: 'uidA', createdAt: Timestamp.fromMillis(Date.now() - 3600 * 1000) });
    await setDoc(doc(d, 'ucty', 'uidA'), { jmeno: 'alice', email: 'alice@example.com', createdAt: Date.now() });
    await setDoc(doc(d, 'denik', 'mallory'), { uid: 'uidM', createdAt: Timestamp.fromMillis(Date.now() - 3600 * 1000) });
    await setDoc(doc(d, 'ucty', 'uidM'), { jmeno: 'mallory', email: 'mallory@example.com', createdAt: Date.now() });
    // starý deník bez předplatného (me500: verze zdarma, psát smí)
    await setDoc(doc(d, 'denik', 'stary'), { uid: 'uidS', createdAt: Timestamp.fromMillis(Date.now() - 400 * 86400000) });
    await setDoc(doc(d, 'denik', 'zablok'), { uid: 'uidZ', createdAt: Timestamp.fromMillis(Date.now() - 3600 * 1000) });
    await setDoc(doc(d, 'denik', 'zablok', 'zmeny', denPred(0) + '-1'), { druh: 'New', text: 'skryté', den: denPred(0), createdAt: Timestamp.now(), updatedAt: Timestamp.now() });
    await setDoc(doc(d, 'blokovane', 'zablok'), { od: Date.now() });
  });
  const S = kdo('uidS', 'stary@example.com');
  const dnes = denPred(0);
  const zapis = (extra) => Object.assign({ druh: 'New', text: 'Started my journal on nothings.me.', den: dnes, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }, extra || {});
  const Z = (c, jmeno, id) => doc(db(c), 'denik', jmeno, 'zmeny', id);

  console.log('\n== WHAT CHANGED: ZÁPIS');
  await pokus('vlastník zapíše New', true, () => setDoc(Z(A, 'alice', dnes + '-1'), zapis()));
  for (const druh of ['Better', 'Fixed', 'Safety']) await pokus('vlastník zapíše ' + druh, true, () => setDoc(Z(A, 'alice', dnes + '-' + (2 + ['Better', 'Fixed', 'Safety'].indexOf(druh))), zapis({ druh: druh })));
  await pokus('vlastník zapíše Noticed (me359)', true, () => setDoc(Z(A, 'alice', dnes + '-18'), zapis({ druh: 'Noticed' })));
  await pokus('vlastník zapíše Tip (me380)', true, () => setDoc(Z(A, 'alice', dnes + '-19'), zapis({ druh: 'Tip' })));
  await pokus('text přesně 250 znaků projde', true, () => setDoc(Z(A, 'alice', dnes + '-5'), zapis({ text: 'x'.repeat(250) })));
  await pokus('text 251 znaků neprojde', false, () => setDoc(Z(A, 'alice', dnes + '-6'), zapis({ text: 'x'.repeat(251) })));
  await pokus('prázdný text neprojde', false, () => setDoc(Z(A, 'alice', dnes + '-6'), zapis({ text: '' })));
  await pokus('vlastní druh (Life) neprojde', false, () => setDoc(Z(A, 'alice', dnes + '-6'), zapis({ druh: 'Life' })));
  await pokus('druh malým písmem (new) neprojde', false, () => setDoc(Z(A, 'alice', dnes + '-6'), zapis({ druh: 'new' })));
  await pokus('bez druhu neprojde', false, () => { const z = zapis(); delete z.druh; return setDoc(Z(A, 'alice', dnes + '-6'), z); });
  await pokus('pole navíc neprojde', false, () => setDoc(Z(A, 'alice', dnes + '-6'), zapis({ html: '<script>' })));
  await pokus('text jako číslo neprojde', false, () => setDoc(Z(A, 'alice', dnes + '-6'), zapis({ text: 12345 })));
  await pokus('21. zápis za den neprojde', false, () => setDoc(Z(A, 'alice', dnes + '-21'), zapis()));
  await pokus('20. zápis za den projde', true, () => setDoc(Z(A, 'alice', dnes + '-20'), zapis()));
  await pokus('pořadí 0 neprojde', false, () => setDoc(Z(A, 'alice', dnes + '-0'), zapis()));
  await pokus('libovolná adresa dokumentu neprojde', false, () => setDoc(Z(A, 'alice', 'abc'), zapis()));
  await pokus('den v poli nesedí s adresou neprojde', false, () => setDoc(Z(A, 'alice', denPred(1) + '-1'), zapis({ den: dnes })));
  await pokus('den jako regulární výraz neprojde', false, () => setDoc(Z(A, 'alice', dnes + '-7'), zapis({ den: '.*' })));
  await pokus('včerejšek projde (jiné časové pásmo)', true, () => setDoc(Z(A, 'alice', denPred(1) + '-1'), zapis({ den: denPred(1) })));
  await pokus('zápis zpětně o týden neprojde', false, () => setDoc(Z(A, 'alice', denPred(7) + '-1'), zapis({ den: denPred(7) })));
  await pokus('zápis o týden dopředu neprojde', false, () => setDoc(Z(A, 'alice', denPred(-7) + '-1'), zapis({ den: denPred(-7) })));
  await pokus('neplatné datum (13. měsíc) neprojde', false, () => setDoc(Z(A, 'alice', '2026-13-01-1'), zapis({ den: '2026-13-01' })));
  // me589: odkazy na slovech
  const O = (t, u) => ({ t: t, u: u });
  await pokus('odkaz na vlastní příspěvek (/slug) projde', true, () => setDoc(Z(A, 'alice', dnes + '-9'), zapis({ odkazy: [O('my journal', '/prvni-den')] })));
  await pokus('tři odkazy (https, /slug, #journal) projdou', true, () => setDoc(Z(A, 'alice', dnes + '-10'), zapis({ odkazy: [O('Started', 'https://example.com/a?b=1'), O('my', '/o-mne'), O('journal', '#journal/abc_12-x')] })));
  await pokus('čtyři odkazy neprojdou', false, () => setDoc(Z(A, 'alice', dnes + '-11'), zapis({ odkazy: [O('a', '/a'), O('b', '/b'), O('c', '/c'), O('d', '/d')] })));
  await pokus('odkaz javascript: neprojde', false, () => setDoc(Z(A, 'alice', dnes + '-11'), zapis({ odkazy: [O('my', 'javascript:alert(1)')] })));
  await pokus('odkaz http:// neprojde', false, () => setDoc(Z(A, 'alice', dnes + '-11'), zapis({ odkazy: [O('my', 'http://example.com')] })));
  await pokus('odkaz s mezerou neprojde', false, () => setDoc(Z(A, 'alice', dnes + '-11'), zapis({ odkazy: [O('my', 'https://a.com/x y')] })));
  await pokus('odkaz //cizi.cz neprojde jako vlastní', false, () => setDoc(Z(A, 'alice', dnes + '-11'), zapis({ odkazy: [O('my', '//cizi.cz')] })));
  await pokus('odkaz s polem navíc neprojde', false, () => setDoc(Z(A, 'alice', dnes + '-11'), zapis({ odkazy: [{ t: 'my', u: '/a', html: 'x' }] })));
  await pokus('odkaz bez slov neprojde', false, () => setDoc(Z(A, 'alice', dnes + '-11'), zapis({ odkazy: [O('', '/a')] })));
  await pokus('adresa delší než 500 znaků neprojde', false, () => setDoc(Z(A, 'alice', dnes + '-11'), zapis({ odkazy: [O('my', 'https://a.com/' + 'x'.repeat(500))] })));
  await pokus('odkazy jako mapa místo seznamu neprojdou', false, () => setDoc(Z(A, 'alice', dnes + '-11'), zapis({ odkazy: { t: 'my', u: '/a' } })));
  await pokus('čas založení z prohlížeče neprojde', false, () => setDoc(Z(A, 'alice', dnes + '-8'), zapis({ createdAt: Timestamp.fromMillis(Date.now() - 86400000 * 30) })));
  await pokus('cizí přihlášený nezapíše do cizího deníku', false, () => setDoc(Z(M, 'alice', dnes + '-9'), zapis()));
  await pokus('nepřihlášený nezapíše', false, () => setDoc(Z(ANON, 'alice', dnes + '-9'), zapis()));
  await pokus('deník starý 30 dní bez předplatného (verze zdarma) zapíše', true, () => setDoc(Z(S, 'stary', dnes + '-1'), zapis()));

  console.log('\n== WHAT CHANGED: ČTENÍ');
  await pokus('nepřihlášený přečte zápis', true, () => getDoc(Z(ANON, 'alice', dnes + '-1')));
  await pokus('nepřihlášený vypíše všechny zápisy', true, () => getDocs(collection(db(ANON), 'denik', 'alice', 'zmeny')));
  await pokus('zablokovaný deník nikdo nepřečte', false, () => getDocs(collection(db(ANON), 'denik', 'zablok', 'zmeny')));

  console.log('\n== WHAT CHANGED: ÚPRAVA A SMAZÁNÍ');
  const puvodni = (await env.withSecurityRulesDisabled(async c => (await getDoc(doc(c.firestore(), 'denik', 'alice', 'zmeny', dnes + '-1'))).data())) || {};
  // me347: stejně jako aplikace (upravZmenu v app.js): update jen druhu, textu a času úpravy
  await pokus('vlastník upraví text a druh', true, () => updateDoc(Z(A, 'alice', dnes + '-1'), { druh: 'Fixed', text: 'Finally repaired the bike.', updatedAt: serverTimestamp() }));
  await pokus('úprava nesmí změnit den', false, () => updateDoc(Z(A, 'alice', dnes + '-1'), { den: denPred(1), updatedAt: serverTimestamp() }));
  await pokus('úprava nesmí změnit čas založení', false, () => setDoc(Z(A, 'alice', dnes + '-1'), { druh: 'Fixed', text: 'x', den: dnes, createdAt: Timestamp.fromMillis(1), updatedAt: serverTimestamp() }));
  await pokus('úprava na 251 znaků neprojde', false, () => setDoc(Z(A, 'alice', dnes + '-1'), { druh: 'Fixed', text: 'x'.repeat(251), den: dnes, createdAt: puvodni.createdAt, updatedAt: serverTimestamp() }));
  await pokus('cizí přihlášený zápis neupraví', false, () => setDoc(Z(M, 'alice', dnes + '-1'), { druh: 'New', text: 'hack', den: dnes, createdAt: puvodni.createdAt, updatedAt: serverTimestamp() }));
  await pokus('cizí přihlášený zápis nesmaže', false, () => deleteDoc(Z(M, 'alice', dnes + '-1')));
  await pokus('nepřihlášený zápis nesmaže', false, () => deleteDoc(Z(ANON, 'alice', dnes + '-1')));
  await pokus('vlastník zápis smaže', true, () => deleteDoc(Z(A, 'alice', dnes + '-1')));

  console.log('zmeny: pokusů ' + pocet + ', nesedí ' + zle);
  await env.cleanup();
  process.exit(zle ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
