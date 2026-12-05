/* nothings.me – me554: skrytý strop dokumentů (2000 / 20 000) platí za 30 dní, ne za celou dobu.
   Strop = pocet - obdobiOd. Období se smí začít znovu jen po 30 dnech (nebo když počítadlo
   období nemá), a to časem serveru a od skutečného počtu. Smazání a nové založení deníku
   období nevynuluje. Pouští se z pust.sh. */
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { setLogLevel } = require('firebase/app'); setLogLevel('silent');
const { doc, setDoc, getDoc, writeBatch, Timestamp, serverTimestamp } = require('firebase/firestore');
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
  const ted = Date.now(), db = c => c.firestore();
  const natvrdo = f => env.withSecurityRulesDisabled(c => f(c.firestore()));
  const T = ms => Timestamp.fromMillis(ms);
  const zal = T(ted - 60 * DEN);
  await natvrdo(async d => {
    await setDoc(doc(d, 'nastaveni', 'registrace'), { otevrena: true, updatedAt: ted });
    for (const [j, u] of [['cyril', 'uidC'], ['dana', 'uidD']]) {
      await setDoc(doc(d, 'denik', j), { uid: u, createdAt: zal });
      await setDoc(doc(d, 'ucty', u), { jmeno: j, email: j + '@example.com', createdAt: ted - 60 * DEN });
    }
  });
  const C = kdo('uidC', 'cyril@example.com'), D = kdo('uidD', 'dana@example.com');
  const nastav = (jmeno, c) => natvrdo(d => setDoc(doc(d, 'zaznamy', jmeno), c));
  const precti = async jmeno => { let v = null; await natvrdo(async d => { v = (await getDoc(doc(d, 'zaznamy', jmeno))).data(); }); return v; };
  let n = 0;
  // Nová stránka (koncept) spolu s počítadlem; `obd` = pole období v novém počítadle.
  const stranka = (c, jmeno, pred, obd) => {
    const id = 's' + (++n), b = writeBatch(db(c));
    const po = Object.assign({ pocet: pred.pocet + 1, posledni: 'stranky-koncepty/' + id, ted: pred.ted || 0, dnes: pred.dnes || 0, stranek: (pred.stranek || 0) + 1 }, obd);
    b.set(doc(db(c), 'zaznamy', jmeno), po);
    b.set(doc(db(c), 'denik', jmeno, 'stranky-koncepty', id), { slug: id, nazev: 'Stránka', html: '<p>x</p>', createdAt: Date.now(), updatedAt: Date.now() });
    return b.commit();
  };
  const reset = pred => ({ obdobi: serverTimestamp(), obdobiOd: pred.pocet });
  const beze = pred => { const o = {}; if (pred.obdobi) o.obdobi = pred.obdobi; if (pred.obdobiOd != null) o.obdobiOd = pred.obdobiOd; return o; };

  console.log('\n== Starší počítadlo bez období (doživotně 2000)');
  await nastav('cyril', { pocet: 2000, posledni: 'x', ted: 3, dnes: 0, stranek: 0 });
  let p = await precti('cyril');
  await ne('2001. dokument bez období (jako dřív)', () => stranka(C, 'cyril', p, {}));
  await ne('začít období s vymyšleným časem (před 40 dny)', () => stranka(C, 'cyril', p, { obdobi: T(ted - 40 * DEN), obdobiOd: p.pocet }));
  await ne('začít období od menšího počtu (aby se vešlo víc)', () => stranka(C, 'cyril', p, { obdobi: serverTimestamp(), obdobiOd: 100 }));
  await ne('začít období od většího počtu, než je', () => stranka(C, 'cyril', p, { obdobi: serverTimestamp(), obdobiOd: 2001 }));
  await ano('začít nové období (čas serveru, od skutečného počtu)', () => stranka(C, 'cyril', p, reset(p)));
  p = await precti('cyril');
  const ok1 = p.obdobiOd === 2000 && p.pocet === 2001;
  console.log((ok1 ? 'ok    ' : 'ROZBITO') + ' | po začátku období: pocet 2001, obdobiOd 2000 | ' + p.pocet + ' / ' + p.obdobiOd); pocet++; if (!ok1) zle++;

  console.log('\n== Běžící období');
  await ano('další dokument ve stejném období', () => stranka(C, 'cyril', p, beze(p)));
  p = await precti('cyril');
  await ne('začít období znovu dřív než po 30 dnech', () => stranka(C, 'cyril', p, reset(p)));
  await ne('posunout začátek období na teď bez změny obdobiOd', () => stranka(C, 'cyril', p, { obdobi: serverTimestamp(), obdobiOd: p.obdobiOd }));
  await ne('zvýšit obdobiOd (uvolnit si místo)', () => stranka(C, 'cyril', p, { obdobi: p.obdobi, obdobiOd: p.obdobiOd + 1 }));
  await ne('období z počítadla vypustit (zpět na „bez období“)', () => stranka(C, 'cyril', p, {}));

  console.log('\n== Plné období');
  await nastav('cyril', { pocet: 5000, posledni: 'x', ted: 3, dnes: 0, stranek: 2, obdobi: T(ted - 10 * DEN), obdobiOd: 3000 });
  p = await precti('cyril');
  await ne('2001. dokument za 10 dní', () => stranka(C, 'cyril', p, beze(p)));
  await ne('2001. dokument s novým obdobím (ještě neuběhlo 30 dní)', () => stranka(C, 'cyril', p, reset(p)));
  await nastav('cyril', { pocet: 4999, posledni: 'x', ted: 3, dnes: 0, stranek: 2, obdobi: T(ted - 10 * DEN), obdobiOd: 3000 });
  p = await precti('cyril');
  await ano('2000. dokument v období (poslední povolený)', () => stranka(C, 'cyril', p, beze(p)));

  console.log('\n== Po 30 dnech');
  await nastav('cyril', { pocet: 5000, posledni: 'x', ted: 3, dnes: 0, stranek: 3, obdobi: T(ted - 31 * DEN), obdobiOd: 3000 });
  p = await precti('cyril');
  await ne('pokračovat ve starém plném období', () => stranka(C, 'cyril', p, beze(p)));
  await ano('začít nové období', () => stranka(C, 'cyril', p, reset(p)));
  await nastav('cyril', { pocet: 3100, posledni: 'x', ted: 3, dnes: 0, stranek: 4, obdobi: T(ted - 31 * DEN), obdobiOd: 3000 });
  p = await precti('cyril');
  await ano('po 30 dnech smí pokračovat i ve starém období (přísnější, prohlížeč s rezervou)', () => stranka(C, 'cyril', p, beze(p)));

  console.log('\n== Úbytek a přepisy počítadla');
  await natvrdo(async d => {
    await setDoc(doc(d, 'zaznamy', 'cyril'), { pocet: 3200, posledni: 'x', ted: 3, dnes: 0, stranek: 5, obdobi: T(ted - 5 * DEN), obdobiOd: 3000 });
    await setDoc(doc(d, 'denik', 'cyril', 'stranky', 'smaz'), { slug: 'smaz', nazev: 'S', html: '<p>x</p>', createdAt: ted, updatedAt: ted });
  });
  p = await precti('cyril');
  const smazStr = obd => { const b = writeBatch(db(C)); b.delete(doc(db(C), 'denik', 'cyril', 'stranky', 'smaz')); b.set(doc(db(C), 'zaznamy', 'cyril'), Object.assign({ pocet: p.pocet, posledni: 'stranky/smaz', ted: 3, dnes: 0, stranek: 4 }, obd)); return b.commit(); };
  await ne('smazat stránku a zároveň zvednout obdobiOd', () => smazStr({ obdobi: p.obdobi, obdobiOd: 3150 }));
  await ne('smazat stránku a zároveň začít období', () => smazStr({ obdobi: serverTimestamp(), obdobiOd: p.pocet }));
  await ano('smazat stránku s obdobím beze změny', () => smazStr(beze(p)));
  await ne('přepsat počítadlo bez přírůstku jen s novým obdobím', () => setDoc(doc(db(C), 'zaznamy', 'cyril'), { pocet: p.pocet, posledni: 'x', ted: 3, dnes: 0, stranek: 4, obdobi: serverTimestamp(), obdobiOd: p.pocet }));
  await ne('obdobi jako číslo místo času', () => stranka(C, 'cyril', { pocet: p.pocet, ted: 3, dnes: 0, stranek: 4 }, { obdobi: 123, obdobiOd: p.obdobiOd }));

  console.log('\n== Smazání a nové založení deníku období nevynuluje');
  const obD = T(ted - 5 * DEN);
  await nastav('dana', { pocet: 2500, posledni: 'x', ted: 0, dnes: 0, stranek: 0, obdobi: obD, obdobiOd: 1000 });
  const konec = odchod => { const b = writeBatch(db(D)); b.set(doc(db(D), 'odchody', 'uidD'), Object.assign({ jmeno: 'dana', zalozeno: zal, zaznamu: 2500, prispevku: 0, stranek: 0 }, odchod)); b.set(doc(db(D), 'stara-jmena', 'dana'), { uid: 'uidD' }); b.delete(doc(db(D), 'zaznamy', 'dana')); b.delete(doc(db(D), 'ucty', 'uidD')); b.delete(doc(db(D), 'denik', 'dana')); return b.commit(); };
  await ne('smazat deník bez období ve značce', () => konec({}));
  await ne('smazat deník s jiným obdobiOd ve značce', () => konec({ obdobi: obD, obdobiOd: 2500 }));
  await ano('smazat deník se skutečným obdobím ve značce', () => konec({ obdobi: obD, obdobiOd: 1000 }));
  await ano('založit deník znovu', async () => { const b = writeBatch(db(D)); b.set(doc(db(D), 'denik', 'dana'), { uid: 'uidD', createdAt: zal }); b.set(doc(db(D), 'ucty', 'uidD'), { jmeno: 'dana', email: 'dana@example.com', createdAt: Date.now() }); await b.commit(); });
  const zeZnacky = { pocet: 2500, ted: 0, dnes: 0, stranek: 0 };
  await ne('nové počítadlo s novým obdobím (značka má běžící)', () => stranka(D, 'dana', zeZnacky, reset(zeZnacky)));
  await ne('nové počítadlo bez období', () => stranka(D, 'dana', zeZnacky, {}));
  await ano('nové počítadlo navazuje na období ze značky', () => stranka(D, 'dana', zeZnacky, { obdobi: obD, obdobiOd: 1000 }));

  console.log('\n' + (zle ? 'OBDOBÍ me554: NĚCO NEPROŠLO (' + zle + ' z ' + pocet + ')' : 'období me554: vše prošlo (' + pocet + ')'));
  await env.cleanup();
  process.exit(zle ? 1 : 0);
})().catch(e => { console.error('TEST SPADL:', e); process.exit(2); });
