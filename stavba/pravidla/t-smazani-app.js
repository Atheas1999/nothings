/* nothings.me – skutečná funkce smazCelyDenik z js/core.js proti emulátoru se zapnutými
   pravidly (databáze i úložiště). Ověřuje, že po ní nic z deníku nezbude a zůstane jen to, co má. */
const fs = require('fs'), path = require('path');
const { setLogLevel } = require('firebase/app'); setLogLevel('silent');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const SLOZKA = path.join(__dirname, 'pravidla-pod-testem'), DEN = 24 * 3600 * 1000;
let zle = 0;
const ok = (j, p, n) => { if (!p) zle++; console.log((p ? 'ok     ' : 'CHYBA  ') + '| ' + j + (n !== undefined ? '  [' + n + ']' : '')); };
(async () => {
  const core = fs.readFileSync(path.join(SLOZKA, 'core.js'), 'utf8');
  const a = core.indexOf('const PODKOLEKCE_DENIKU = '), b = core.indexOf('const STORAGE_SKRIPT = ');
  if (a === -1 || b === -1 || b < a) { console.log('V js/core.js není smazCelyDenik, zkouška se přeskakuje.'); process.exit(0); }
  const env = await initializeTestEnvironment({ projectId: 'demo-nothings',
    firestore: { rules: fs.readFileSync(path.join(SLOZKA, 'firestore.rules'), 'utf8'), host: '127.0.0.1', port: 8085 },
    storage: { rules: fs.readFileSync(path.join(SLOZKA, 'storage.rules'), 'utf8'), host: '127.0.0.1', port: 9199 } });
  await env.clearFirestore(); await env.clearStorage();
  const zalozeno = new Date(Date.now() - 3 * DEN);
  await env.withSecurityRulesDisabled(async c => {
    const d = c.firestore(), ted = Date.now();
    await d.doc('denik/zdenek').set({ uid: 'uidZ', createdAt: zalozeno });
    await d.doc('ucty/uidZ').set({ jmeno: 'zdenek', email: 'z@example.com', createdAt: ted });
    for (let i = 0; i < 7; i++) await d.doc('denik/zdenek/galerie-v2/e' + i).set({ id: 'e' + i, title: 't', deleted: false, updatedAt: ted });
    await d.doc('denik/zdenek/galerie-v2/meta').set({ x: 1 });
    await d.doc('denik/zdenek/galerie-v2-kos/k1').set({ id: 'k1', deleted: true });
    await d.doc('denik/zdenek/stranky/s1').set({ slug: 'o-mne', nazev: 'O mně', html: '<p>x</p>', createdAt: ted, updatedAt: ted });
    await d.doc('denik/zdenek/stranky-koncepty/s2').set({ slug: 'k', nazev: 'K', html: '', createdAt: ted, updatedAt: ted });
    await d.doc('denik/zdenek/stranky-kos/s3').set({ slug: 'p', nazev: 'P', html: '', createdAt: ted, updatedAt: ted });
    await d.doc('denik/zdenek/vzkazy/v1').set({ text: 'ahoj', createdAt: ted });
    await d.doc('denik/zdenek/vzkazy-nove/v2').set({ text: 'ahoj', createdAt: ted });
    await d.doc('nastaveni/registrace').set({ otevrena: true, updatedAt: ted });
    await d.doc('zaznamy/zdenek').set({ pocet: 12, posledni: 'galerie-v2/e6', obdobi: new Date(ted - 2 * DEN), obdobiOd: 2 }); // me554: běžící období
    await d.doc('sdilene/zdenek').set({ uid: 'uidZ', od: new Date() });
    await d.doc('fotky/uidZ').set({ pocet: 2, posledni: 'b.jpg' });
    await d.doc('fotky/uidZ/soubory/a.jpg').set({ createdAt: new Date() });
    await d.doc('fotky/uidZ/soubory/b.jpg').set({ createdAt: new Date() });
    // cizí deník, kterého se mazání nesmí dotknout
    await d.doc('denik/jina').set({ uid: 'uidJ', createdAt: zalozeno });
    await d.doc('ucty/uidJ').set({ jmeno: 'jina', email: 'j@example.com', createdAt: ted });
    await d.doc('denik/jina/galerie-v2/e1').set({ id: 'e1', title: 'cizí', deleted: false, updatedAt: ted });
    const st = c.storage();
    for (const p of ['u/uidZ/a.jpg', 'u/uidZ/b.jpg', 'u/uidJ/c.jpg']) await st.ref(p).put(Buffer.from([255, 216, 255, 217]), { contentType: 'image/jpeg' });
  });
  const Z = env.authenticatedContext('uidZ', { email: 'z@example.com', email_verified: true, firebase: { sign_in_provider: 'google.com' } });
  const fbDb = Z.firestore(), ulozeni = Z.storage();
  let odhlaseno = false; const kroky = [];
  // me550: smazCelyDenik maže příspěvky a stránky po jednom přes smazPrispevek a smazStranku,
  // proto se přibalí i blok s počítadlem (od LIMIT_ZAZNAMU po _zaznamHlasen).
  const c1 = core.indexOf('const LIMIT_ZAZNAMU = '), c2 = core.indexOf('let _zaznamHlasen');
  const pomocne = (c1 !== -1 && c2 > c1) ? core.slice(c1, c2) : '';
  const vyrob = new Function('fbDb', 'fbAuth', 'FIREBASE_ON', 'DENIK', 'zajistiStorage', 'localStorage', pomocne + core.slice(a, b) + '\nreturn smazCelyDenik;');
  const smaz = jmeno => vyrob(fbDb, { currentUser: { uid: 'uidZ' }, signOut: async () => { odhlaseno = true; } }, true, jmeno, async () => ulozeni, {})(k => kroky.push(k));
  const je = async cesta => { let e = false; await env.withSecurityRulesDisabled(async c => { e = (await c.firestore().doc(cesta).get()).exists; }); return e; };
  const kolik = async cesta => { let n = -1; await env.withSecurityRulesDisabled(async c => { n = (await c.firestore().collection(cesta).get()).size; }); return n; };
  const fotek = async uid => { let n = -1; await env.withSecurityRulesDisabled(async c => { n = (await c.storage().ref('u/' + uid).listAll()).items.length; }); return n; };

  console.log('\n== Smazání deníku skutečnou funkcí aplikace');
  let chyba = ''; try { await smaz('jina'); } catch (e) { chyba = e.code || e.message; }
  ok('cizí deník funkce smazat odmítne dřív, než cokoli smaže', chyba === 'neni-vlastnik' && (await je('denik/jina')) && (await fotek('uidJ')) === 1, chyba);
  chyba = ''; try { await smaz('zdenek'); } catch (e) { chyba = String(e.code || e.message); }
  ok('smazání vlastního deníku doběhne', chyba === '', chyba);
  ok('průběh hlásí fotky, záznamy, účet', kroky.join(',') === 'fotky,zaznamy,ucet', kroky.join(','));
  let zbytky = 0; for (const k of ['galerie-v2', 'galerie-v2-kos', 'stranky', 'stranky-koncepty', 'stranky-kos', 'vzkazy', 'vzkazy-nove']) zbytky += await kolik('denik/zdenek/' + k);
  ok('v deníku nezbyl žádný záznam, stránka, koncept, koš ani vzkaz', zbytky === 0, zbytky);
  ok('fotky v úložišti jsou pryč', (await fotek('uidZ')) === 0, await fotek('uidZ'));
  ok('deník, účet, počítadlo záznamů a souhlas se sdílením jsou pryč', !(await je('denik/zdenek')) && !(await je('ucty/uidZ')) && !(await je('zaznamy/zdenek')) && !(await je('sdilene/zdenek')));
  ok('zůstala značka odchodu, zámek adresy a počítadlo fotek', (await je('odchody/uidZ')) && (await je('stara-jmena/zdenek')) && (await je('fotky/uidZ')));
  ok('uživatel je odhlášený', odhlaseno);
  // me554: značka si odnese i běžící období stropu dokumentů
  let zn = null; await env.withSecurityRulesDisabled(async c => { zn = (await c.firestore().doc('odchody/uidZ').get()).data(); });
  ok('značka odchodu nese období (obdobiOd 2, čas začátku)', zn.obdobiOd === 2 && !!zn.obdobi && typeof zn.obdobi.toMillis === 'function', JSON.stringify(zn));
  ok('cizího deníku a cizích fotek se mazání nedotklo', (await je('denik/jina')) && (await je('ucty/uidJ')) && (await je('denik/jina/galerie-v2/e1')) && (await fotek('uidJ')) === 1);
  // znovu založit s původním datem a smazat podruhé
  let datum = null; await env.withSecurityRulesDisabled(async c => { datum = (await c.firestore().doc('odchody/uidZ').get()).data().zalozeno; });
  chyba = ''; try { const d = fbDb.batch(); d.set(fbDb.doc('denik/zdenek'), { uid: 'uidZ', createdAt: datum }); d.set(fbDb.doc('ucty/uidZ'), { jmeno: 'zdenek', email: 'z@example.com', createdAt: Date.now() }); await d.commit(); await smaz('zdenek'); } catch (e) { chyba = String(e.code || e.message); }
  ok('znovu založit s původním datem a smazat podruhé', chyba === '' && !(await je('denik/zdenek')), chyba);
  console.log(zle ? 'smazání aplikací: NĚCO NEPROŠLO (' + zle + ')' : 'smazání aplikací: vše prošlo');
  await env.cleanup(); process.exit(zle ? 1 : 0);
})().catch(e => { console.error('TEST SPADL:', e); process.exit(2); });
