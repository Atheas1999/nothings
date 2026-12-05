/* nothings.me – opravy z auditu 5. 12. 2026 (me549):
   - smazání pevných dokumentů (about, jinde, meta) není důkaz úbytku příspěvku,
   - zrušený vzkazník: nic nového se nezapíše, staré vzkazy jde smazat,
   - otisk PINu (zamky) smí smazat i správce, cizí ne,
   - souhlas s vyhledávači smí při mazání deníku smazat vlastník i správce,
   - me550: strop 30 stránek, smazání deníku bez obsahu nevynuluje počty příspěvků a stránek.
   E-maily správců blogu hlídá t-spravci-blogu.js. Pouští se z pust.sh. */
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
  const A = kdo('uidA', 'alice@example.com'), M = kdo('uidM', 'mallory@example.com'), SP = kdo('uidAdmin', 'admin@example.com');
  const db = c => c.firestore(), ted = Date.now();
  const natvrdo = f => env.withSecurityRulesDisabled(c => f(c.firestore()));
  const precti = async () => { let v = null; await natvrdo(async d => { v = (await getDoc(doc(d, 'zaznamy', 'alice'))).data(); }); return v; };
  await natvrdo(async d => {
    for (const [j, u] of [['alice', 'uidA'], ['mallory', 'uidM']]) {
      await setDoc(doc(d, 'denik', j), { uid: u, createdAt: Timestamp.fromMillis(ted - 30 * DEN) });
      await setDoc(doc(d, 'ucty', u), { jmeno: j, email: j + '@example.com', createdAt: ted - 30 * DEN });
    }
    await setDoc(doc(d, 'denik', 'alice', 'galerie-v2', 'about'), { html: '<p>o mně</p>', updatedAt: ted });
    await setDoc(doc(d, 'denik', 'alice', 'galerie-v2', 'jinde'), { html: '', updatedAt: ted });
    await setDoc(doc(d, 'denik', 'alice', 'galerie-v2', 'meta'), { credo: 'x', updatedAt: ted });
    await setDoc(doc(d, 'denik', 'alice', 'galerie-v2', 'p1'), { id: 'p1', title: 'x', notes: '<p>a</p>', deleted: false, updatedAt: ted });
    await setDoc(doc(d, 'zaznamy', 'alice'), { pocet: 10, posledni: 'galerie-v2/p1', ted: 5, dnes: 0 });
    await setDoc(doc(d, 'denik', 'alice', 'vzkazy', 'v1'), { text: 'starý vzkaz', createdAt: ted });
    await setDoc(doc(d, 'denik', 'alice', 'vzkazy-nove', 'v2'), { text: 'starý čekající', createdAt: ted });
    await setDoc(doc(d, 'zamky', 'uidA'), { sul: 'aa', hash: 'bb', it: 200000, od: ted });
    await setDoc(doc(d, 'vyhledavace', 'alice'), { uid: 'uidA', od: Timestamp.now() });
    await setDoc(doc(d, 'vyhledavace', 'mallory'), { uid: 'uidM', od: Timestamp.now() });
  });
  // Smazání dokumentu spolu s ubráním příspěvku (přesně jako smazPrispevek v js/core.js).
  const smazSUbranim = async (c, id) => {
    const p = await precti();
    const b = writeBatch(db(c));
    b.delete(doc(db(c), 'denik', 'alice', 'galerie-v2', id));
    b.set(doc(db(c), 'zaznamy', 'alice'), Object.assign({}, p, { posledni: 'galerie-v2/' + id, ted: p.ted - 1 }));
    return b.commit();
  };

  console.log('\n== Pevné dokumenty nejsou příspěvky (nález 2a)');
  await ne('smazat about a ubrat příspěvek', () => smazSUbranim(A, 'about'));
  await ne('smazat jinde a ubrat příspěvek', () => smazSUbranim(A, 'jinde'));
  await ne('smazat meta a ubrat příspěvek', () => smazSUbranim(A, 'meta'));
  await ano('about jde smazat i bez ubrání (počet se nemění)', () => deleteDoc(doc(db(A), 'denik', 'alice', 'galerie-v2', 'about')));
  await ano('about jde založit znovu', () => setDoc(doc(db(A), 'denik', 'alice', 'galerie-v2', 'about'), { html: '<p>znovu</p>', updatedAt: Date.now() }));
  await ano('skutečný příspěvek: smazání s ubráním dál projde', () => smazSUbranim(A, 'p1'));
  const po = await precti();
  console.log((po.ted === 4 ? 'ok    ' : 'ROZBITO') + ' | počet příspěvků po všem 4 (ubral jen skutečný příspěvek) | ' + po.ted);
  pocet++; if (po.ted !== 4) zle++;

  console.log('\n== Zrušený vzkazník (nález 5)');
  await ne('vlastník: nový vzkaz', () => setDoc(doc(db(A), 'denik', 'alice', 'vzkazy', 'v9'), { text: 'x', createdAt: Date.now() }));
  await ne('vlastník: nový čekající vzkaz', () => setDoc(doc(db(A), 'denik', 'alice', 'vzkazy-nove', 'v9'), { text: 'x', createdAt: Date.now() }));
  await ne('vlastník: přepsat starý vzkaz (třeba na 900 kB)', () => setDoc(doc(db(A), 'denik', 'alice', 'vzkazy', 'v1'), { text: 'x'.repeat(900000) }));
  await ne('vlastník: přepsat starý čekající vzkaz', () => setDoc(doc(db(A), 'denik', 'alice', 'vzkazy-nove', 'v2'), { text: 'y' }));
  await ne('nepřihlášený: vzkaz do cizího deníku', () => setDoc(doc(db(env.unauthenticatedContext()), 'denik', 'alice', 'vzkazy-nove', 'v8'), { text: 'spam' }));
  await ano('vlastník: smazat starý vzkaz', () => deleteDoc(doc(db(A), 'denik', 'alice', 'vzkazy', 'v1')));
  await ano('vlastník: smazat starý čekající vzkaz', () => deleteDoc(doc(db(A), 'denik', 'alice', 'vzkazy-nove', 'v2')));

  console.log('\n== Otisk PINu a souhlas s vyhledávači při mazání (nálezy 3 a 7)');
  await ne('cizí: smazat cizí otisk PINu', () => deleteDoc(doc(db(M), 'zamky', 'uidA')));
  await ne('správce: otisk PINu přečíst', () => getDoc(doc(db(SP), 'zamky', 'uidA')));
  await ano('správce: otisk PINu smazat (mazání deníku v /admin)', () => deleteDoc(doc(db(SP), 'zamky', 'uidA')));
  await ano('vlastník: svůj otisk PINu smazat dál smí', () => deleteDoc(doc(db(A), 'zamky', 'uidA')));
  await ne('cizí: smazat souhlas s vyhledávači cizího deníku', () => deleteDoc(doc(db(M), 'vyhledavace', 'alice')));
  await ano('správce: smazat souhlas s vyhledávači', () => deleteDoc(doc(db(SP), 'vyhledavace', 'alice')));
  await ano('vlastník: smazat svůj souhlas s vyhledávači', () => deleteDoc(doc(db(M), 'vyhledavace', 'mallory')));

  console.log('\n== Strop stránek 30 (me550)');
  const str = slug => ({ slug: slug, nazev: 'Stránka', html: '<p>x</p>', createdAt: Date.now(), updatedAt: Date.now() });
  const novaS = (c, jmeno, kol, id, poc) => { const b = writeBatch(db(c)); b.set(doc(db(c), 'zaznamy', jmeno), Object.assign({ posledni: kol + '/' + id }, poc)); b.set(doc(db(c), 'denik', jmeno, kol, id), str(id)); return b.commit(); };
  await natvrdo(d => setDoc(doc(d, 'zaznamy', 'mallory'), { pocet: 100, posledni: 'x', ted: 3, dnes: 0, stranek: 29 }));
  await ano('stránka číslo 30 (poslední povolená)', () => novaS(M, 'mallory', 'stranky-koncepty', 's30', { pocet: 101, ted: 3, dnes: 0, stranek: 30 }));
  await ne('stránka číslo 31', () => novaS(M, 'mallory', 'stranky-koncepty', 's31', { pocet: 102, ted: 3, dnes: 0, stranek: 31 }));
  await ne('stránka číslo 31 bez zvýšení počtu stránek', () => novaS(M, 'mallory', 'stranky', 's31', { pocet: 102, ted: 3, dnes: 0, stranek: 30 }));
  await ne('stránka číslo 31 se zvýšením počtu příspěvků místo stránek', () => novaS(M, 'mallory', 'stranky', 's31', { pocet: 102, ted: 4, dnes: 0, stranek: 30 }));
  await ano('na stropu: stránku jde upravit', () => setDoc(doc(db(M), 'denik', 'mallory', 'stranky-koncepty', 's30'), str('s30-uprava')));
  await ano('na stropu: stránku jde zveřejnit (přesun se nepočítá)', async () => { const b = writeBatch(db(M)); b.set(doc(db(M), 'denik', 'mallory', 'stranky', 's30'), str('s30')); b.delete(doc(db(M), 'denik', 'mallory', 'stranky-koncepty', 's30')); await b.commit(); });
  const smazS = (c, jmeno, kol, id, poc) => { const b = writeBatch(db(c)); b.delete(doc(db(c), 'denik', jmeno, kol, id)); b.set(doc(db(c), 'zaznamy', jmeno), Object.assign({ pocet: 101, posledni: kol + '/' + id, ted: 3, dnes: 0 }, poc)); return b.commit(); };
  await ne('ubrat stránku bez jejího smazání', async () => { const b = writeBatch(db(M)); b.set(doc(db(M), 'zaznamy', 'mallory'), { pocet: 101, posledni: 'stranky/s30', ted: 3, dnes: 0, stranek: 29 }); await b.commit(); });
  await ne('smazat stránku a ubrat příspěvek místo stránky', () => smazS(M, 'mallory', 'stranky', 's30', { ted: 2, stranek: 30 }));
  await ano('trvalé smazání stránky s ubráním', () => smazS(M, 'mallory', 'stranky', 's30', { stranek: 29 }));
  await ano('pak zase nová stránka', () => novaS(M, 'mallory', 'stranky-koncepty', 's32', { pocet: 102, ted: 3, dnes: 0, stranek: 30 }));

  console.log('\n== Smazání deníku bez obsahu nevynuluje počty (nález 2b, me550)');
  await natvrdo(async d => {
    await setDoc(doc(d, 'denik', 'bob'), { uid: 'uidBob', createdAt: Timestamp.fromMillis(ted - 30 * DEN) });
    await setDoc(doc(d, 'ucty', 'uidBob'), { jmeno: 'bob', email: 'bob@example.com', createdAt: ted });
    await setDoc(doc(d, 'zaznamy', 'bob'), { pocet: 60, posledni: 'x', ted: 50, dnes: 0, stranek: 7 });
    await setDoc(doc(d, 'denik', 'bob', 'galerie-v2', 'b1'), { id: 'b1', title: 'x', notes: '<p>a</p>', deleted: false, updatedAt: ted });
  });
  const BOB = kdo('uidBob', 'bob@example.com'), zalB = Timestamp.fromMillis(ted - 30 * DEN);
  const konec = (c, odchod) => { const b = writeBatch(db(c)); b.set(doc(db(c), 'odchody', 'uidBob'), Object.assign({ jmeno: 'bob', zalozeno: zalB, zaznamu: 60 }, odchod)); b.set(doc(db(c), 'stara-jmena', 'bob'), { uid: 'uidBob' }); b.delete(doc(db(c), 'zaznamy', 'bob')); b.delete(doc(db(c), 'ucty', 'uidBob')); b.delete(doc(db(c), 'denik', 'bob')); return b.commit(); };
  await ne('smazat deník a ve značce zapsat 0 příspěvků', () => konec(BOB, { prispevku: 0, stranek: 7 }));
  await ne('smazat deník a ve značce zapsat 0 stránek', () => konec(BOB, { prispevku: 50, stranek: 0 }));
  await ne('smazat deník bez počtů ve značce', () => konec(BOB, {}));
  await ano('smazat deník se skutečnými počty ve značce', () => konec(BOB, { prispevku: 50, stranek: 7 }));
  const zalozB = () => { const b = writeBatch(db(BOB)); b.set(doc(db(BOB), 'denik', 'bob'), { uid: 'uidBob', createdAt: zalB }); b.set(doc(db(BOB), 'ucty', 'uidBob'), { jmeno: 'bob', email: 'bob@example.com', createdAt: Date.now() }); return b.commit(); };
  await natvrdo(d => setDoc(doc(d, 'nastaveni', 'registrace'), { otevrena: true, updatedAt: ted }));
  await ano('založit deník znovu (původní datum)', () => zalozB());
  await ne('nové počítadlo od nuly příspěvků (jako dřív)', () => novaS(BOB, 'bob', 'stranky-koncepty', 'z1', { pocet: 61, ted: 0, dnes: 0, stranek: 8 }));
  await ne('nové počítadlo od nuly stránek', () => novaS(BOB, 'bob', 'stranky-koncepty', 'z1', { pocet: 61, ted: 50, dnes: 0, stranek: 1 }));
  await ano('nové počítadlo navazuje na značku (50 příspěvků, 8. stránka)', () => novaS(BOB, 'bob', 'stranky-koncepty', 'z1', { pocet: 61, ted: 50, dnes: 0, stranek: 8 }));
  const pB = async () => { let v = null; await natvrdo(async d => { v = (await getDoc(doc(d, 'zaznamy', 'bob'))).data(); }); return v; };
  const zB = await pB();
  await ne('Free deník s 50 příspěvky po novém založení: 51. příspěvek', async () => { const b = writeBatch(db(BOB)); b.set(doc(db(BOB), 'zaznamy', 'bob'), { pocet: zB.pocet + 1, posledni: 'galerie-v2/n51', ted: 51, dnes: 1, stranek: 8, cas: serverTimestamp() }); b.set(doc(db(BOB), 'denik', 'bob', 'galerie-v2', 'n51'), { id: 'n51', title: 'x', notes: '<p>a</p>', deleted: false, updatedAt: Date.now() }); await b.commit(); });

  console.log('\n' + (zle ? 'AUDIT 5. 12.: NĚCO NEPROŠLO (' + zle + ' z ' + pocet + ')' : 'audit 5. 12.: vše prošlo (' + pocet + ')'));
  await env.cleanup();
  process.exit(zle ? 1 : 0);
})().catch(e => { console.error('TEST SPADL:', e); process.exit(2); });
