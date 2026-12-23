/* nothings.me – útočné pokusy z bezpečnostního auditu 20. 11. 2026 (me369).
   "má odmítnout" = tak to má být; DÍRA = prošlo, co nemá. Řádky "info" a "vědomě"
   popisují známá omezení, která pravidla neřeší (viz zpráva z auditu). */
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { setLogLevel } = require('firebase/app'); setLogLevel('silent');
const { doc, setDoc, getDoc, getDocs, deleteDoc, collection, query, where, writeBatch, Timestamp, increment, serverTimestamp } = require('firebase/firestore');
const { ref, uploadBytes, deleteObject } = require('firebase/storage');
const SLOZKA = path.join(__dirname, 'pravidla-pod-testem');
let zle = 0, pocet = 0;
const pokus = async (popis, maProjit, akce) => { let proslo, ch = ''; try { await akce(); proslo = true; } catch (e) { proslo = false; ch = String(e && (e.code || e.message) || e).slice(0, 60); } pocet++; if (proslo !== maProjit) zle++; console.log((proslo === maProjit ? 'ok     ' : (proslo ? 'DÍRA   ' : 'ROZBITO')) + ' | ' + (maProjit ? 'má projít   ' : 'má odmítnout') + ' | ' + popis + (proslo !== maProjit && ch ? '  [' + ch + ']' : '')); };
const ano = (p, a) => pokus(p, true, a), ne = (p, a) => pokus(p, false, a);
(async () => {
  const env = await initializeTestEnvironment({ projectId: 'demo-nothings',
    firestore: { rules: fs.readFileSync(path.join(SLOZKA, 'firestore.rules'), 'utf8'), host: '127.0.0.1', port: 8085 },
    storage: { rules: fs.readFileSync(path.join(SLOZKA, 'storage.rules'), 'utf8'), host: '127.0.0.1', port: 9199 } });
  await env.clearFirestore(); await env.clearStorage();
  const g = { firebase: { sign_in_provider: 'google.com' } };
  const kdo = (uid, email, over) => env.authenticatedContext(uid, Object.assign({ email: email, email_verified: over !== false }, g));
  const A = kdo('uidA', 'alice@example.com'), M = kdo('uidM', 'mallory@example.com'), U = kdo('uidU', 'neover@example.com', false), ANON = env.unauthenticatedContext();
  const db = c => c.firestore(), ted = Date.now(), DEN = 864e5;
  const zalozeno = Timestamp.fromMillis(ted - DEN);
  await env.withSecurityRulesDisabled(async c => {
    const d = c.firestore();
    await setDoc(doc(d, 'nastaveni', 'registrace'), { otevrena: true, updatedAt: ted });
    for (const [j, u, e] of [['alice', 'uidA', 'alice@example.com'], ['mallory', 'uidM', 'mallory@example.com']]) {
      await setDoc(doc(d, 'denik', j), { uid: u, createdAt: zalozeno });
      await setDoc(doc(d, 'ucty', u), { jmeno: j, email: e, createdAt: ted });
    }
    await setDoc(doc(d, 'zamky', 'uidA'), { sul: 's', hash: 'h', it: 150000, od: ted });
    await setDoc(doc(d, 'platby', 'alice'), { uid: 'uidA', zakaznik: 'ctm_1' });
    await setDoc(doc(d, 'denik', 'alice', 'stranky-koncepty', 'p1'), { slug: 'tajne', nazev: 'Tajné', html: '<p>x</p>', createdAt: ted, updatedAt: ted });
  });
  const zaznam = (id, extra) => Object.assign({ id: id, title: 't', notes: '<p>a</p>', deleted: false, date: '2026-11-20', updatedAt: ted }, extra || {});
  // nový záznam se zvýšením počítadla, jak to dělá aplikace
  const pocty = { alice: 0 };
  // me550: bez počítadla (znovu založený deník) začíná počet příspěvků tím, co si odnesla značka odchodu
  const cti = async cesta => { let v = null; await env.withSecurityRulesDisabled(async c => { const x = await getDoc(doc(c.firestore(), cesta)); v = x.exists() ? x.data() : null; }); return v; };
  const novy = async (c, jmeno, id, data) => {
    const citac = await cti('zaznamy/' + jmeno), odchod = citac ? null : await cti('odchody/uid' + jmeno.charAt(0).toUpperCase());
    const ted = citac ? increment(1) : ((odchod && odchod.prispevku) || 0) + 1;
    const b = writeBatch(db(c)); b.set(doc(db(c), 'zaznamy', jmeno), { pocet: pocty[jmeno] + 1, posledni: 'galerie-v2/' + id, ted: ted, dnes: increment(1), cas: serverTimestamp() }, { merge: true }); b.set(doc(db(c), 'denik', jmeno, 'galerie-v2', id), data); return b.commit().then(() => { pocty[jmeno]++; }); };

  console.log('\n== 1. Velikost a tvar záznamu (me499: známá pole se stropem, nic navíc)');
  const velke = 'x'.repeat(900 * 1024);
  const G = (c, id) => doc(db(c), 'denik', 'alice', 'galerie-v2', id);
  await ne('nový záznam s polem title 900 kB', () => novy(A, 'alice', 'v1', zaznam('v1', { title: velke })));
  await ne('nový záznam s vymyšleným polem', () => novy(A, 'alice', 'v1', zaznam('v1', { neco: 'x' })));
  await ano('běžný nový záznam e0', () => novy(A, 'alice', 'e0', zaznam('e0')));
  await ne('úprava záznamu e0: vymyšlené pole 900 kB', () => setDoc(G(A, 'e0'), zaznam('e0', { neco: velke })));
  await ne('úprava záznamu e0: title 900 kB', () => setDoc(G(A, 'e0'), zaznam('e0', { title: velke })));
  await ne('úprava záznamu e0: createdAt jako dlouhý text', () => setDoc(G(A, 'e0'), zaznam('e0', { createdAt: velke })));
  await ne('úprava záznamu e0: notes nad 200 000 znaků', () => setDoc(G(A, 'e0'), zaznam('e0', { notes: 'x'.repeat(200001) })));
  await ne('úprava záznamu e0: 101 štítků', () => setDoc(G(A, 'e0'), zaznam('e0', { tags: Array.from({ length: 101 }, (_, i) => 't' + i) })));
  await ne('úprava záznamu e0: jeden štítek 900 kB', () => setDoc(G(A, 'e0'), zaznam('e0', { tags: [velke] })));
  await ne('úprava záznamu e0: poznámka ke zvýraznění 900 kB', () => setDoc(G(A, 'e0'), zaznam('e0', { hlnotes: { h1: velke } })));
  await ne('úprava záznamu e0: článek s polem navíc', () => setDoc(G(A, 'e0'), zaznam('e0', { article: { title: 'a', html: '<p>x</p>', url: 'https://a.example', smeti: velke } })));
  await ne('úprava záznamu e0: text článku 900 kB', () => setDoc(G(A, 'e0'), zaznam('e0', { article: { title: 'a', html: velke, url: 'https://a.example' } })));
  await ano('úprava záznamu e0 se vším, co aplikace zapisuje', () => setDoc(G(A, 'e0'), zaznam('e0', {
    createdAt: ted, koncept: null, tags: ['cesty', 'léto'], cover: 'https://firebasestorage.googleapis.com/v0/b/x/o/a.jpg?alt=media', ar: 1.333,
    thumb: 'https://firebasestorage.googleapis.com/v0/b/x/o/t.jpg?alt=media', titleUrl: 'https://example.com', slug: 'muj-zaznam', hl: 'zluta', pinned: true,
    kartaText: null, seoTitulek: 'Titulek', seoPopis: 'Popis', recoveredAt: ted,
    article: { title: 'Článek', byline: 'Autor', image: 'https://example.com/a.jpg', html: '<p>' + 'x'.repeat(50000) + '</p>', url: 'https://example.com/a', savedAt: ted },
    hlnotes: { h1: 'poznámka', h2: 'další' }, notes: '<p>' + 'x'.repeat(150000) + '</p>' })));
  await ano('starší dokument s neznámým polem jde dál upravovat (pole zůstane)', async () => {
    await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'denik', 'alice', 'galerie-v2', 'stary'), zaznam('stary', { stare: 'z minula' })));
    await setDoc(G(A, 'stary'), zaznam('stary', { stare: 'z minula', title: 'nový název' }));
  });
  await ano('starší dokument: neznámé pole jde i odebrat', () => setDoc(G(A, 'stary'), zaznam('stary', { title: 'bez starého pole' })));
  await ano('přesun e0 do koše (jak to dělá aplikace)', () => { const b = writeBatch(db(A)); b.set(doc(db(A), 'denik', 'alice', 'galerie-v2-kos', 'e0'), zaznam('e0', { deleted: true, deletedAt: ted })); b.delete(G(A, 'e0')); return b.commit(); });
  await ano('obnova e0 z koše', () => { const b = writeBatch(db(A)); b.set(G(A, 'e0'), zaznam('e0')); b.delete(doc(db(A), 'denik', 'alice', 'galerie-v2-kos', 'e0')); return b.commit(); });
  await ne('přesun do koše s polem 900 kB navíc', () => { const b = writeBatch(db(A)); b.set(doc(db(A), 'denik', 'alice', 'galerie-v2-kos', 'e0'), zaznam('e0', { deleted: true, neco: velke })); b.delete(G(A, 'e0')); return b.commit(); });
  await ne('úprava v koši: pole 900 kB', async () => {
    await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'denik', 'alice', 'galerie-v2-kos', 'k1'), zaznam('k1', { deleted: true })));
    await setDoc(doc(db(A), 'denik', 'alice', 'galerie-v2-kos', 'k1'), zaznam('k1', { deleted: true, title: velke }));
  });
  await ano('stránka About (pevný dokument)', () => setDoc(G(A, 'about'), { meta: true, page: 'about', deleted: false, title: 'O mně', html: '<p>ahoj</p>', seoTitle: 'T', seoDescription: 'P', updatedAt: ted }, { merge: true }));
  await ne('stránka About: html 900 kB', () => setDoc(G(A, 'about'), { html: velke }, { merge: true }));
  await ano('meta deníku: citát, kolekce, nastavení What changed', async () => {
    const M1 = G(A, 'meta');
    await setDoc(M1, { meta: true, credo: 'Motto', author: 'Já', updatedAt: ted }, { merge: true });
    await setDoc(M1, { meta: true, collections: [{ id: 'c1', name: 'Léto', emoji: '☀️', items: ['e0'] }], updatedAt: ted }, { merge: true });
    await setDoc(M1, { meta: true, zmenyStranka: true, zmenyUvod: 'Úvod', zmenyNazev: 'Changes', kartyText: true, updatedAt: ted }, { merge: true });
  });
  await ne('meta deníku: vymyšlené pole 900 kB', () => setDoc(G(A, 'meta'), { meta: true, smeti: velke }, { merge: true }));
  await ne('meta deníku: citát 900 kB', () => setDoc(G(A, 'meta'), { credo: velke }, { merge: true }));

  console.log('\n== 2. Smazání deníku bez obsahu a nové založení: počítadlo záznamů od nuly');
  await ano('alice má záznam e1', () => novy(A, 'alice', 'e1', zaznam('e1')));
  const smaz = async (zaznamu) => { const z = (await cti('zaznamy/alice')) || {}; const b = writeBatch(db(A));
    b.set(doc(db(A), 'odchody', 'uidA'), { jmeno: 'alice', zalozeno: zalozeno, zaznamu: zaznamu, prispevku: z.ted || 0, stranek: z.stranek || 0 });
    b.set(doc(db(A), 'stara-jmena', 'alice'), { uid: 'uidA' });
    b.delete(doc(db(A), 'zaznamy', 'alice')); b.delete(doc(db(A), 'ucty', 'uidA')); b.delete(doc(db(A), 'denik', 'alice'));
    return b.commit(); };
  await ne('smazat deník se značkou, která počet záznamů vynuluje', () => smaz(0));
  await ano('vědomě: smazat deník a nechat v něm záznamy (pravidla obsah podsložek nevidí)', () => smaz(pocty.alice));
  await ne('po „smazání“ jdou zbylé záznamy číst bez přihlášení', () => getDocs(query(collection(db(ANON), 'denik', 'alice', 'galerie-v2'), where('deleted', '==', false))).then(s => { if (!s.size) throw new Error('prazdne'); }));
  await ano('založit deník alice znovu (stejné datum založení)', () => { const b = writeBatch(db(A)); b.set(doc(db(A), 'denik', 'alice'), { uid: 'uidA', createdAt: zalozeno }); b.set(doc(db(A), 'ucty', 'uidA'), { jmeno: 'alice', email: 'alice@example.com', createdAt: ted }); return b.commit(); });
  const drive = pocty.alice;
  pocty.alice = 0;
  await ne('nový záznam s počítadlem od 1 (vynulovaný strop)', () => novy(A, 'alice', 'e2', zaznam('e2')));
  pocty.alice = drive;
  await ne('počítadlo založené znovu od 1 samo o sobě', () => setDoc(doc(db(A), 'zaznamy', 'alice'), { pocet: 1, posledni: 'galerie-v2/x' }));
  await ano('nový záznam pokračuje v počítání účtu', () => novy(A, 'alice', 'e2', zaznam('e2')));

  console.log('\n== 3. Nová místa (zámek, platby, koncepty stránek, patička, vyhrazená jména)');
  await ne('cizí přihlášený přečte zamky/uidA', () => getDoc(doc(db(M), 'zamky', 'uidA')));
  await ne('nepřihlášený přečte zamky/uidA', () => getDoc(doc(db(ANON), 'zamky', 'uidA')));
  await ne('cizí přepíše zámek alice', () => setDoc(doc(db(M), 'zamky', 'uidA'), { sul: 's', hash: 'h', it: 150000, od: ted }));
  await ne('vlastník přidá do zámku pole navíc', () => setDoc(doc(db(A), 'zamky', 'uidA'), { sul: 's', hash: 'h', it: 150000, od: ted, x: 1 }));
  await ne('vlastník si přečte platby/alice', () => getDoc(doc(db(A), 'platby', 'alice')));
  await ne('vlastník si zapíše platby/alice', () => setDoc(doc(db(A), 'platby', 'alice'), { uid: 'uidA' }));
  await ne('vlastník si zapíše předplatné', () => setDoc(doc(db(A), 'predplatne', 'alice'), { do: Timestamp.fromMillis(ted + 365 * DEN), typ: 'rocni', updatedAt: ted }));
  await ne('nepřihlášený přečte koncept stránky', () => getDoc(doc(db(ANON), 'denik', 'alice', 'stranky-koncepty', 'p1')));
  await ne('cizí vypíše koncepty stránek', () => getDocs(collection(db(M), 'denik', 'alice', 'stranky-koncepty')));
  await ne('nesprávce zapíše nastaveni/paticka', () => setDoc(doc(db(A), 'nastaveni', 'paticka'), { odkazy: 'x | https://zlo.example', vlastnik: 'x', updatedAt: ted }));
  await ne('neověřený e-mail založí deník', () => { const b = writeBatch(db(U)); b.set(doc(db(U), 'denik', 'neover'), { uid: 'uidU', createdAt: Timestamp.now() }); b.set(doc(db(U), 'ucty', 'uidU'), { jmeno: 'neover', email: 'neover@example.com', createdAt: ted }); return b.commit(); });
  const zabrat = (j) => { const N = kdo('uid-' + j, j + '@example.com'); const b = writeBatch(db(N)); b.set(doc(db(N), 'denik', j), { uid: 'uid-' + j, createdAt: Timestamp.now() }); b.set(doc(db(N), 'ucty', 'uid-' + j), { jmeno: j, email: j + '@example.com', createdAt: ted }); return b.commit(); };
  for (const j of ['changes', 'blog', 'admin', 'paddle', 'everything']) await ne('zabrat vyhrazené jméno ' + j, () => zabrat(j));
  await ne('cizí zapíše „What changed“ do deníku mallory', () => setDoc(doc(db(A), 'denik', 'mallory', 'zmeny', '2026-11-20-1'), { druh: 'New', text: 'x', den: '2026-11-20', createdAt: Timestamp.now(), updatedAt: Timestamp.now() }));
  await ne('nepřihlášený vypíše všechny účty', () => getDocs(collection(db(ANON), 'ucty')));
  await ne('nepřihlášený vypíše všechny deníky', () => getDocs(collection(db(ANON), 'denik')));

  console.log('\n== 4. Hlášení obsahu: bez účtu a bez brzdy');
  let hl = 0;
  for (let i = 0; i < 30; i++) { try { await setDoc(doc(db(ANON), 'hlaseni', 'h' + i), { adresa: 'https://x.nothings.me/' + i, duvod: 'other', popis: 'y'.repeat(4000), jmeno: '', email: '', vira: true, createdAt: require('firebase/firestore').serverTimestamp() }); hl++; } catch (e) {} }
  console.log('info    | nepřihlášený odeslal ' + hl + ' z 30 hlášení po 4 kB hned za sebou (pravidla počet neomezují)');

  console.log('\n== 5. Úložiště: smazat fotku a nahrát jinou pod stejnou rezervací');
  await env.withSecurityRulesDisabled(async c => {
    await setDoc(doc(c.firestore(), 'denik', 'mallory', 'galerie-v2', 'z'), zaznam('z'));
    await setDoc(doc(c.firestore(), 'fotky', 'uidM'), { pocet: 1, posledni: 'f1.jpg' });
    await setDoc(doc(c.firestore(), 'fotky', 'uidM', 'soubory', 'f1.jpg'), { createdAt: Timestamp.now() });
  });
  const st = c => c.storage(), obr = new Uint8Array(1000), typ = { contentType: 'image/jpeg' };
  await ano('mallory nahraje f1.jpg s rezervací', () => uploadBytes(ref(st(M), 'u/uidM/f1.jpg'), obr, typ));
  await ano('mallory f1.jpg smaže', () => deleteObject(ref(st(M), 'u/uidM/f1.jpg')));
  await ne('nahrát HTML jako obrázek přes typ text/html', () => uploadBytes(ref(st(M), 'u/uidM/f1.jpg'), obr, { contentType: 'text/html' }));
  await ano('vědomě: mallory nahraje pod stejnou rezervaci jiný soubor (počet ani velikost se nemění)', () => uploadBytes(ref(st(M), 'u/uidM/f1.jpg'), obr, typ));
  await ne('nahrát soubor bez rezervace', () => uploadBytes(ref(st(M), 'u/uidM/f2.jpg'), obr, typ));
  await ne('nahrát do cizí složky', () => uploadBytes(ref(st(A), 'u/uidM/f1.jpg'), obr, typ));

  console.log('\naudit: pokusů ' + pocet + ', nesedí ' + zle + ' (DÍRA = prošlo, co by nemělo)');
  await env.cleanup(); process.exit(zle ? 1 : 0);
})().catch(e => { console.error('TEST SPADL:', e); process.exit(2); });
