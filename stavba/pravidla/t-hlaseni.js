/* nothings.me – hlášení obsahu (me87, kolekce hlaseni).
   Poslat hlášení smí kdokoli, i bez účtu, ale jen v daném tvaru.
   Číst, vyřizovat a mazat ho smí jen správce. */
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { setLogLevel } = require('firebase/app'); setLogLevel('silent');
const { doc, setDoc, getDoc, getDocs, addDoc, updateDoc, deleteDoc, collection, serverTimestamp } = require('firebase/firestore');
const SLOZKA = path.join(__dirname, 'pravidla-pod-testem');
let zle = 0, pocet = 0;
const pokus = async (popis, maProjit, akce) => { let proslo; try { await akce(); proslo = true; } catch (e) { proslo = false; } pocet++; if (proslo !== maProjit) zle++; console.log((proslo === maProjit ? 'ok    | ' : 'ROZBITO | ') + popis); };
(async () => {
  const pravidla = fs.readFileSync(path.join(SLOZKA, 'firestore.rules'), 'utf8');
  const spravceMail = (/request\.auth\.token\.email in \[\s*'([^']+)'/.exec(pravidla) || [])[1];
  console.log('\n== HLÁŠENÍ OBSAHU');
  if (!spravceMail) { console.log('ROZBITO | v pravidlech jsem nenašel správce'); process.exit(1); }
  const env = await initializeTestEnvironment({ projectId: 'demo-nothings', firestore: { rules: pravidla, host: '127.0.0.1', port: 8085 } });
  await env.clearFirestore();
  const g = { firebase: { sign_in_provider: 'google.com' } };
  const kdo = (uid, email, extra) => env.authenticatedContext(uid, Object.assign({ email: email, email_verified: true }, extra || g));
  const A = kdo('uidA', spravceMail), M = kdo('uidM', 'mallory@example.com'), H = kdo('uidH', spravceMail, { firebase: { sign_in_provider: 'password' } });
  const N = env.unauthenticatedContext();
  const db = c => c.firestore();
  const dobre = (zmena) => Object.assign({ adresa: 'https://pepa.nothings.me/neco', duvod: 'illegal', popis: 'Tohle sem nepatří.', jmeno: 'Jana', email: 'jana@example.com', vira: true, createdAt: serverTimestamp() }, zmena || {});
  const posli = (c, data) => addDoc(collection(db(c), 'hlaseni'), data);
  const bez = (klic) => { const d = dobre(); delete d[klic]; return d; };

  await pokus('nepřihlášený pošle hlášení' + ' (me370: z prohlížeče už ne, jen přes funkci)', false, () => posli(N, dobre()));
  await pokus('přihlášený cizí člověk pošle hlášení' + ' (me370: z prohlížeče už ne, jen přes funkci)', false, () => posli(M, dobre()));
  await pokus('hlášení o dítěti projde i bez jména a e-mailu' + ' (me370: z prohlížeče už ne, jen přes funkci)', false, () => posli(N, dobre({ duvod: 'child', jmeno: '', email: '' })));
  for (const d of ['illegal', 'copyright', 'intimate', 'child', 'privacy', 'other']) await pokus('důvod ' + d + ' z prohlížeče neprojde (me370)', false, () => posli(N, dobre({ duvod: d })));
  await pokus('neznámý důvod neprojde', false, () => posli(N, dobre({ duvod: 'spam' })));
  await pokus('pole navíc neprojde', false, () => posli(N, dobre({ stav: 'vyrizeno' })));
  await pokus('pole navíc (cokoli) neprojde', false, () => posli(N, dobre({ html: '<script>' })));
  for (const k of ['adresa', 'duvod', 'popis', 'jmeno', 'email', 'vira', 'createdAt']) await pokus('bez pole ' + k + ' neprojde', false, () => posli(N, bez(k)));
  await pokus('čas z prohlížeče místo času serveru neprojde', false, () => posli(N, dobre({ createdAt: Date.now() })));
  await pokus('bez potvrzení pravdivosti neprojde', false, () => posli(N, dobre({ vira: false })));
  await pokus('prázdný popis neprojde', false, () => posli(N, dobre({ popis: '' })));
  await pokus('popis delší než 4000 znaků neprojde', false, () => posli(N, dobre({ popis: 'x'.repeat(4001) })));
  await pokus('popis 4000 znaků projde' + ' (me370: z prohlížeče už ne, jen přes funkci)', false, () => posli(N, dobre({ popis: 'x'.repeat(4000) })));
  await pokus('adresa delší než 600 znaků neprojde', false, () => posli(N, dobre({ adresa: 'https://a.cz/' + 'x'.repeat(600) })));
  await pokus('příliš krátká adresa neprojde', false, () => posli(N, dobre({ adresa: 'x' })));
  await pokus('jméno delší než 120 znaků neprojde', false, () => posli(N, dobre({ jmeno: 'x'.repeat(121) })));
  await pokus('e-mail delší než 160 znaků neprojde', false, () => posli(N, dobre({ email: 'x'.repeat(161) })));
  await pokus('popis jako číslo neprojde', false, () => posli(N, dobre({ popis: 5 })));

  // jedno hlášení se známým ID pro další pokusy
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'hlaseni', 'h1'), { adresa: 'https://pepa.nothings.me/', duvod: 'privacy', popis: 'p', jmeno: 'J', email: 'j@example.com', vira: true, createdAt: new Date() }));
  const h1 = c => doc(db(c), 'hlaseni', 'h1');
  await pokus('nepřihlášený hlášení nepřečte', false, () => getDoc(h1(N)));
  await pokus('nepřihlášený seznam hlášení nevypíše', false, () => getDocs(collection(db(N), 'hlaseni')));
  await pokus('cizí přihlášený hlášení nepřečte', false, () => getDoc(h1(M)));
  await pokus('cizí přihlášený seznam nevypíše', false, () => getDocs(collection(db(M), 'hlaseni')));
  await pokus('stejný e-mail jako správce, ale přihlášení heslem: nepřečte', false, () => getDoc(h1(H)));
  await pokus('nikdo cizí hlášení nepřepíše', false, () => setDoc(h1(N), dobre()));
  await pokus('cizí přihlášený hlášení neoznačí jako vyřízené', false, () => updateDoc(h1(M), { stav: 'vyrizeno', vyrizenoAt: Date.now() }));
  await pokus('cizí přihlášený hlášení nesmaže', false, () => deleteDoc(h1(M)));
  await pokus('správce hlášení přečte', true, () => getDoc(h1(A)));
  await pokus('správce seznam vypíše', true, () => getDocs(collection(db(A), 'hlaseni')));
  await pokus('správce označí jako vyřízené', true, () => updateDoc(h1(A), { stav: 'vyrizeno', vyrizenoAt: Date.now() }));
  await pokus('správce vrátí mezi nová', true, () => updateDoc(h1(A), { stav: 'nove', vyrizenoAt: Date.now() }));
  await pokus('správce nepřepíše text hlášení', false, () => updateDoc(h1(A), { popis: 'jinak' }));
  await pokus('správce nenastaví neznámý stav', false, () => updateDoc(h1(A), { stav: 'cokoli', vyrizenoAt: Date.now() }));
  await pokus('správce hlášení smaže', true, () => deleteDoc(h1(A)));
  console.log('hlášení: pokusů ' + pocet + ', nesedí ' + zle);
  await env.cleanup(); process.exit(zle ? 1 : 0);
})().catch(e => { console.error('TEST SPADL:', e); process.exit(2); });
