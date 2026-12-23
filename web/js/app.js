/* ============================================================
   GALERIE – hlavní komponenta
   Po úklidu (2026-07): odstraněn mrtvý kód plánovače úkolů (Lumen),
   zůstala jen galerie. Data: Firestore kolekce GALLERY_COL
   ('galerie-v2', viz js/core.js) + meta dokument 'meta'
   (credo + kolekce/alba). Vzhled a chování galerie beze změny.
   ============================================================ */
/* ---------- listování mezi záznamy v detailu (jako Instagram) ---------- */
// s86: šipka je kreslená (SVG), ne znak ‹ ›. Znak sedí v písmu pod středem řádku,
// takže v kroužku vypadal posunutý dolů.
const _jnavSipka = d => /*#__PURE__*/React.createElement("svg", { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: d }));
const JournalNav = ({ onPrev, onNext }) => /*#__PURE__*/React.createElement(React.Fragment, null,
  onPrev && /*#__PURE__*/React.createElement("button", { className: "jnav jnav-l", title: T("Novější záznam (←)"), "aria-label": T("Novější záznam"), onClick: onPrev }, _jnavSipka("M15.5 5l-7 7 7 7")),
  onNext && /*#__PURE__*/React.createElement("button", { className: "jnav jnav-r", title: T("Starší záznam (→)"), "aria-label": T("Starší záznam"), onClick: onNext }, _jnavSipka("M8.5 5l7 7-7 7")));

const DEFAULT_SEO_TITLE = T('nothings · osobní vizuální žurnál');
const DEFAULT_SEO_DESCRIPTION = T('Osobní vizuální žurnál o místech, knihách, hudbě, cestách a věcech, které stojí za zapamatování.');
const cleanSeoText = (value, fallback, max) => String(value || fallback || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, max) || fallback;

/* ---------- ZIP bez knihovny (metoda „uložit", fotky jsou už komprimované) ---------- */
const _crcTab = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
const _crc32 = buf => { let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = _crcTab[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
// soubory: [{ jmeno, data: Uint8Array }] → Blob se ZIPem
const _makeZip = soubory => {
  const enc = new TextEncoder();
  const casti = [], stred = [];
  let offset = 0;
  // datum a čas ve formátu, kterému rozumí ZIP (jinak Finder ukazuje rok 1980)
  const d = new Date();
  const dosCas = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF;
  const dosDatum = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
  soubory.forEach(f => {
    const jmeno = enc.encode(f.jmeno);
    const crc = _crc32(f.data);
    const lok = new DataView(new ArrayBuffer(30));
    lok.setUint32(0, 0x04034b50, true); lok.setUint16(4, 20, true); lok.setUint16(6, 0x0800, true);
    lok.setUint16(8, 0, true); lok.setUint16(10, dosCas, true); lok.setUint16(12, dosDatum, true);
    lok.setUint32(14, crc, true); lok.setUint32(18, f.data.length, true); lok.setUint32(22, f.data.length, true);
    lok.setUint16(26, jmeno.length, true); lok.setUint16(28, 0, true);
    casti.push(new Uint8Array(lok.buffer), jmeno, f.data);
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true);
    cd.setUint16(8, 0x0800, true); cd.setUint16(10, 0, true); cd.setUint16(12, dosCas, true); cd.setUint16(14, dosDatum, true);
    cd.setUint32(16, crc, true); cd.setUint32(20, f.data.length, true); cd.setUint32(24, f.data.length, true);
    cd.setUint16(28, jmeno.length, true); cd.setUint16(30, 0, true); cd.setUint16(32, 0, true);
    cd.setUint16(34, 0, true); cd.setUint16(36, 0, true); cd.setUint32(38, 0, true); cd.setUint32(42, offset, true);
    stred.push(new Uint8Array(cd.buffer), jmeno);
    offset += 30 + jmeno.length + f.data.length;
  });
  const velikostStredu = stred.reduce((a, b) => a + b.length, 0);
  const konec = new DataView(new ArrayBuffer(22));
  konec.setUint32(0, 0x06054b50, true); konec.setUint16(8, soubory.length, true); konec.setUint16(10, soubory.length, true);
  konec.setUint32(12, velikostStredu, true); konec.setUint32(16, offset, true); konec.setUint16(20, 0, true);
  return new Blob([...casti, ...stred, new Uint8Array(konec.buffer)], { type: 'application/zip' });
};

/* ---------- me144: záloha jako jeden ZIP, který se dá i číst ----------
   me581: názvy souborů a složek jsou anglicky pro všechny deníky.
   Uvnitř: index.html a stránky záznamů k otevření v prohlížeči (i bez internetu),
   fotky jako soubory ve složce photos/, stránky deníku, style.css, README.txt
   a backup.json se vším pro budoucí obnovu. Fotka, kterou se nepodaří stáhnout,
   zůstane v HTML jako odkaz na internet a je vypsaná v README.txt. */
const _zEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const _zJmeno = (s, nahradni) => (String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70)) || nahradni;
const _zAdresyFotek = text => (String(text || '').match(/https:\/\/firebasestorage\.googleapis\.com[^"'\s)<>]*/gi) || []).map(u => u.replace(/&amp;/g, '&'));
const _zStyl = [
  'body{margin:0;background:#ffffff;color:#3a2f24;font:17px/1.7 Georgia,"Times New Roman",serif}',
  'main{max-width:720px;margin:0 auto;padding:48px 22px 96px}',
  'a{color:#7a5230}',
  'h1{font-weight:500;font-size:40px;line-height:1.15;margin:0 0 8px}',
  'h2{font-weight:500;font-size:26px;line-height:1.25;margin:2em 0 .5em}',
  '.meta,.zpet,.pozn{font:13px/1.6 "Courier New",monospace;color:#8a7a66}',
  '.zpet{display:inline-block;margin-bottom:28px}',
  '.credo{font-style:italic;color:#6b5d4b;margin:0 0 36px}',
  '.seznam{list-style:none;padding:0;margin:0}',
  '.seznam li{display:flex;gap:16px;align-items:center;padding:14px 0;border-top:1px solid #ede6d8}',
  '.seznam img{width:84px;height:64px;object-fit:cover;border-radius:6px;flex:none;background:#f1ebdf}',
  '.seznam a{text-decoration:none;color:#3a2f24;font-size:19px}',
  'img{max-width:100%;height:auto;border-radius:8px}',
  '.obal-fotky{margin:20px 0}',
  '.stitky span{margin-right:10px}',
  '.clanek{border:1px solid #ede6d8;border-radius:10px;padding:14px 16px;margin:20px 0}',
  'blockquote{margin:1.2em 0;padding-left:1em;border-left:3px solid #e3d9c9;color:#6b5d4b}',
  '.rte-gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px}',
  'iframe{max-width:100%}'
].join('\n');
const _zStranka = (titulek, telo, styl) => '<!DOCTYPE html>\n<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<title>' + _zEsc(titulek) + '</title><link rel="stylesheet" href="' + styl + '"></head><body><main>\n' + telo + '\n</main></body></html>\n';

/* me721: the gate to everything (js/everything.js). The script is fetched only here, at /everything,
   so the journal itself stays as light as before. It gets what is published and nothing else.
   me722: it is a page of the journal now, with the journal's bar and menu above it. */
function EverythingStranka({ zaznamy, stranky, onDomu, vlastnik = null, user = null, onSignIn = null, onSignOut = null, menuStranky = [], onStranka = null, jazyk = 'cs', onJazyk = null }) {
  const ref = useRef(null);
  const data = useRef(null);
  data.current = { zaznamy: zaznamy, stranky: stranky, onDomu: onDomu };
  useEffect(() => {
    let zrus = null, pryc = false;
    const pust = () => {
      if (pryc || !ref.current || !window.NothingsEverything) return;
      zrus = window.NothingsEverything.mount(ref.current, {
        get posts() { return data.current.zaznamy; },
        get pages() { return data.current.stranky; },
        db: fbDb, photo: detailImg,
        nowPhotos: st => (((st && st.now) || {}).fotky || []).filter(jeZivaFotkaNow), // me758
        paths: { log: LOG_ZAPISY_COL, now: NOW_RADKY_COL, links: LINKS_RADKY_COL },
        onLeave: () => data.current.onDomu()
      });
    };
    if (window.NothingsEverything) pust();
    else {
      const s = document.createElement('script');
      s.src = EVERYTHING_JS; s.onload = pust; s.onerror = () => data.current.onDomu();
      document.head.appendChild(s);
    }
    return () => { pryc = true; if (zrus) zrus(); };
  }, []);
  const h = React.createElement;
  return h("div", { className: "mym-wrap about-page ev-stranka" },
    VYPIS_JEN_TEXT && !user && h(SluzbaLista, {}),
    (!VYPIS_JEN_TEXT || user) && h("div", { className: "mym-head" },
      h("div", { className: "mym-head-in" },
        znackaVlevo("mym-brandlink flex items-center gap-2 text-[14px] sm:text-[15px] font-bold tracking-[0.2em] text-accent hover:opacity-80 transition-opacity"),
        h("button", { onClick: onDomu, title: TITULEK_UPROSTRED, className: "mym-wordmark-pub" }, napisZnacky()),
        h("div", { className: "mym-page-actions flex items-center gap-2" + (vlastnik ? " ma-vlastnika" : "") },
          h(MenuStranek, { stranky: menuStranky, aktivni: EVERYTHING_SLUG, onStranka: onStranka, navic: [user && !vlastnik && { text: T("Odhlásit"), akce: onSignOut }, (!user && onSignIn && ukazPrihlaseni()) && { text: T("Přihlásit"), akce: onSignIn }] }),
          h(PrepinacJazyka, { jazyk: jazyk, onZmena: onJazyk }),
          vlastnik ? h(MenuVlastnika, { vlastnik: vlastnik, stranky: menuStranky, onStranka: onStranka }) :
          user && h("button", { onClick: onSignOut, title: T("Odhlásit správce"), className: "mym-odhlasit h-9 px-3.5 rounded-full border border-line text-faint hover:text-accent hover:border-accent text-[13px] font-semibold transition-colors" }, T("Odhlásit"))))),
    h("div", { ref: ref }));
}

function App() {
  const [prefs, setPrefs] = useState(loadPrefs);
  const [showPrefs, setShowPrefs] = useState(false);
  // me513: přehled stránek. me525: otevřený přehled přežije obnovení stránky (pamatuje si ho karta prohlížeče)
  const PREHLED_KLIC = 'nothings-prehled-stranek';
  const [showStranky, setShowStrankyRaw] = useState(() => { try { return sessionStorage.getItem(PREHLED_KLIC) === '1'; } catch (e) { return false; } });
  const setShowStranky = v => { setShowStrankyRaw(v); try { if (v) sessionStorage.setItem(PREHLED_KLIC, '1'); else sessionStorage.removeItem(PREHLED_KLIC); } catch (e) {} };
  const [zPrehledu, setZPrehledu] = useState(null); // me539: id stránky otevřené z přehledu stránek (po úpravách zpět do přehledu)
  const [kosZJineStranky, setKosZJineStranky] = useState(false); // me521: Koš z menu na stránce deníku
  const [dialog, setDialog] = useState(null);
  const [user, setUser] = useState(null); // přihlášený správce (Firebase)
  // Místní data načti jednou jako nouzovou zálohu, ale na veřejnosti je bez
  // potvrzení správce nezobrazuj ani automaticky neposílej zpět do cloudu.
  const localBackupRef = useRef(null);
  if (localBackupRef.current === null) localBackupRef.current = loadJournal();
  // Je-li zapnutý Firestore, nezačínej starou lokální kopií. Veřejný web tak
  // nikdy krátce neukáže kartu, která už byla v cloudu smazaná.
  const [journal, setJournal] = useState(() => FIREBASE_ON ? [] : localBackupRef.current);
  const recoveryPoolRef = useRef([]);
  const localBackupProtectedRef = useRef(FIREBASE_ON && localBackupRef.current.length > 0);
  const legacyRecoveryCheckedRef = useRef(false);
  const [recoveryCount, setRecoveryCount] = useState(0);
  const [journalEdit, setJournalEdit] = useState(null); // id otevřeného záznamu
  // Otevřená podstránka se pozná z adresy; která stránka to je, se dohledá
  // podle slugu (nebo staré adresy) v načtených stránkách.
  const [cesta, setCesta] = useState(() => cestaDeniku());
  // Jazyk rozhraní. Mění ho přepínač v hlavičce (když je v config.js dvojjazycne).
  const [jazyk, setJazyk] = useState(() => (typeof jazykAktualni === 'function' ? jazykAktualni() : 'cs'));
  const zmenJazyk = j => { if (typeof nastavJazyk === 'function') setJazyk(nastavJazyk(j)); };
  const [reader, setReader] = useState(null); // id čteného článku
  const [readerBusy, setReaderBusy] = useState(null); // id záznamu, u kterého se stahuje článek
  const [readerErr, setReaderErr] = useState(null); // id záznamu, kde se čtení nepovedlo
  const jTimers = useRef({}); // debounce zápisů do cloudu
  const pendingWritesRef = useRef(new Map()); // lokální změny čekající na potvrzení Firestore
  const predemMetaRef = useRef(false); // me456: meta už dorazila (REST nebo knihovna)
  const cloudReadyRef = useRef(!FIREBASE_ON); // ne přepisovat lokální zálohu prázdným stavem před prvním snímkem
  const [jSync, setJSync] = useState(FIREBASE_ON ? 'load' : 'off'); // load | off | ok | error
  // Kdo tu byl minule přihlášený, tomu se záznamy začnou číst až ve chvíli, kdy je jasné, jestli
  // je přihlášený i teď. Jinak se nejdřív vykreslí pohled návštěvníka a hned nato pohled
  // vlastníka, takže karty po obnovení stránky probliknou. Ostatní nečekají na nic.
  const [prihlaseniZname, setPrihlaseniZname] = useState(() => !FIREBASE_ON || !bylPrihlasen());
  // Když se první snímek z Firestore loudá, ukaž „Načítám…" místo „Zatím žádný záznam"
  // (jinak to vypadá, že je galerie prázdná / smazaná).
  const [jSyncErr, setJSyncErr] = useState('');
  // me605: dorazil už seznam příspěvků ze serveru? První snímek může přijít z mezipaměti
  // knihovny jen s tím, co už načetl jiný posluchač (meta), tedy bez příspěvků.
  const [jZeServeru, setJZeServeru] = useState(false);
  // me654: totéž pro koncepty. Nabídka obnovy z místní zálohy se ukáže, až když ze serveru dorazily
  // příspěvky i koncepty; do té doby se neví, jestli deník opravdu nic nemá.
  const [konceptyZeServeru, setKonceptyZeServeru] = useState(false);
  const [jTick, setJTick] = useState(0); // po chybě zkusíme připojení znovu
  const journalRef = useRef(journal);
  journalRef.current = journal;

  // ids natrvalo smazaných záznamů – aby je synchronizace znovu nevzkřísila na tomto zařízení
  const PURGED_KEY = 'galerie-purged-v1';
  const purgedRef = useRef(null);
  if (purgedRef.current === null) {
    try { purgedRef.current = new Set(JSON.parse(localStorage.getItem(PURGED_KEY) || '[]')); }
    catch (e) { purgedRef.current = new Set(); }
  }
  const rememberPurged = id => {
    purgedRef.current.add(id);
    try { localStorage.setItem(PURGED_KEY, JSON.stringify([...purgedRef.current])); } catch (e) {}
  };
  // ——— Pojistky proti zacyklení ———
  // Zápis ani mazání se nikdy nesmí spouštět opakovaně ze snímku z Firestore:
  // každý zápis vyvolá nový snímek, a když ten zase zapíše, běží to donekonečna
  // (25.–26. 8. to takhle udělalo 108 000 smazání za hodinu).
  const healedRef = useRef(new Set()); // dokumenty, které už se v této relaci samoopravily
  const purgeDoneRef = useRef(new Set()); // dokumenty, které už se v této relaci smazaly
  const autoOpsRef = useRef(0); // tvrdý strop automatických operací na relaci
  const AUTO_OPS_MAX = 300;
  const autoOpAllowed = () => {
    if (autoOpsRef.current >= AUTO_OPS_MAX) {
      if (autoOpsRef.current === AUTO_OPS_MAX) {
        autoOpsRef.current++;
        console.warn(T('Galerie: dosažen strop automatických zápisů (') + AUTO_OPS_MAX + T('). Další se v této relaci neprovedou.'));
      }
      return false;
    }
    autoOpsRef.current++;
    return true;
  };

  /* ---------- credo (motto v hlavičce) ---------- */
  // nothings.me: žádný výchozí citát. Původní (z nothings.cz) by v novém deníku
  // na okamžik problikl, než dorazí data, a majitel by ho musel mazat.
  const DEFAULT_CREDO = "";
  const DEFAULT_CREDO_AUTHOR = "";
  const CREDO_META_ID = 'meta';
  const ABOUT_META_ID = 'about';
  const [credo, setCredo] = useState(() => { try { const v = localStorage.getItem('galerie-credo'); return v ? v : DEFAULT_CREDO; } catch (e) { return DEFAULT_CREDO; } });
  const [credoAuthor, setCredoAuthor] = useState(() => { try { const v = localStorage.getItem('galerie-credo-author'); return v != null ? v : DEFAULT_CREDO_AUTHOR; } catch (e) { return DEFAULT_CREDO_AUTHOR; } });
  const [aboutTitle, setAboutTitle] = useState(() => { try { return localStorage.getItem('galerie-about-title') || 'O nothings'; } catch (e) { return 'O nothings'; } });
  const [aboutHtml, setAboutHtml] = useState(() => { try { return sanitizeRichHtml(localStorage.getItem('galerie-about-html') || ''); } catch (e) { return ''; } });
  const [seoTitle, setSeoTitle] = useState(() => { try { return cleanSeoText(localStorage.getItem('galerie-seo-title'), DEFAULT_SEO_TITLE, 70); } catch (e) { return DEFAULT_SEO_TITLE; } });
  const [seoDescription, setSeoDescription] = useState(() => { try { return cleanSeoText(localStorage.getItem('galerie-seo-description'), DEFAULT_SEO_DESCRIPTION, 180); } catch (e) { return DEFAULT_SEO_DESCRIPTION; } });
  // me568: links to the owner's profiles elsewhere (Mastodon…), published as rel="me" by the Worker
  const [profily, setProfily] = useState('');
  const saveProfily = text => {
    const cisty = vycistiProfily(text);
    setProfily(cisty);
    if (!FIREBASE_ON || !fbDb) return Promise.resolve();
    if (!user) return Promise.reject(new Error(T('Nejdřív se přihlas jako správce.')));
    return journalCol().doc(ABOUT_META_ID).set({ meta: true, page: 'about', deleted: false, profily: cisty, updatedAt: Date.now() }, { merge: true });
  };
  // me603: citát nemá autora. Uložený autor zůstává v databázi a v záloze, jen se už neukazuje ani nemění.
  const saveCredo = text => {
    text = (text || '').trim();
    setCredo(text);
    try { localStorage.setItem('galerie-credo', text); } catch (e) {}
    if (FIREBASE_ON && fbDb && user) journalCol().doc(CREDO_META_ID).set({ meta: true, credo: text, updatedAt: Date.now() }, { merge: true }).catch(() => {});
  };
  const saveAbout = (title, html, nextSeoTitle, nextSeoDescription) => {
    const safeTitle = String(title || 'O nothings').replace(/\s+/g, ' ').trim().slice(0, 120) || 'O nothings';
    const safeHtml = sanitizeRichHtml(html || '');
    const safeSeoTitle = cleanSeoText(nextSeoTitle, DEFAULT_SEO_TITLE, 70);
    const safeSeoDescription = cleanSeoText(nextSeoDescription, DEFAULT_SEO_DESCRIPTION, 180);
    if (safeHtml.length > 700000) return Promise.reject(new Error(T('Obsah stránky je příliš velký. Zkus odebrat část textu nebo obrázků.')));
    setAboutTitle(safeTitle);
    setAboutHtml(safeHtml);
    setSeoTitle(safeSeoTitle);
    setSeoDescription(safeSeoDescription);
    try {
      localStorage.setItem('galerie-about-title', safeTitle);
      localStorage.setItem('galerie-about-html', safeHtml);
      localStorage.setItem('galerie-seo-title', safeSeoTitle);
      localStorage.setItem('galerie-seo-description', safeSeoDescription);
    } catch (e) {}
    if (!FIREBASE_ON || !fbDb) return Promise.resolve();
    if (!user) return Promise.reject(new Error(T('Nejdřív se přihlas jako správce.')));
    return journalCol().doc(ABOUT_META_ID).set({
      meta: true,
      page: 'about',
      deleted: false,
      title: safeTitle,
      html: safeHtml,
      seoTitle: safeSeoTitle,
      seoDescription: safeSeoDescription,
      updatedAt: Date.now()
    }, { merge: true });
  };

  /* ---------- vlastní stránky ---------- */
  // Publikované čte kdokoli, koncepty a koš jen správce – proto tři kolekce.
  const strankyCol = () => fbDb.collection(STRANKY_COL);
  const konceptyCol = () => fbDb.collection(STRANKY_KONCEPTY_COL);
  const strankyKosCol = () => fbDb.collection(STRANKY_KOS_COL);
  const [stranky, setStranky] = useState([]);          // publikované
  const [koncepty, setKoncepty] = useState([]);        // rozepsané (jen správce)
  const [strankyKos, setStrankyKos] = useState([]);    // smazané (jen správce)
  const [strankyNacteno, setStrankyNacteno] = useState(false);
  const [strankyChyba, setStrankyChyba] = useState('');

  // Publikované stránky posloucháme vždy (i nepřihlášený návštěvník).
  useEffect(() => {
    if (!FIREBASE_ON || !fbDb) { setStrankyNacteno(true); return; }
    const unsub = strankyCol().onSnapshot(
      snap => {
        // nothings.me: pevná stránka „O projektu" se nezakládá. Deníkům, kterým ji starší
        // verze založila a zůstala prázdná, ji neukazujeme (vyplněnou necháváme, je to jejich text).
        setStranky(snap.docs.map(d => normalizujStranku(d.id, d.data(), 'publikovano')).filter(jeKUkazani));
        setStrankyNacteno(true);
      },
      err => {
        console.warn(T('Stránky se nepodařilo načíst'), err);
        setStrankyNacteno(true);
        setStrankyChyba(T('Stránky se teď nepodařilo načíst.'));
      }
    );
    return () => unsub();
  }, []);

  // Koncepty a koš jen pro přihlášeného správce.
  useEffect(() => {
    if (!FIREBASE_ON || !fbDb || !user) { setKoncepty([]); setStrankyKos([]); return; }
    const unsubK = konceptyCol().onSnapshot(
      snap => setKoncepty(snap.docs.map(d => normalizujStranku(d.id, d.data(), 'koncept')).filter(jeKUkazani)),
      err => console.warn(T('Koncepty se nepodařilo načíst'), err)
    );
    const unsubT = strankyKosCol().onSnapshot(
      snap => setStrankyKos(snap.docs.map(d => normalizujStranku(d.id, d.data(), 'kos'))),
      err => console.warn(T('Koš stránek se nepodařilo načíst'), err)
    );
    return () => { unsubK(); unsubT(); };
  }, [user]);

  // Všechny stránky, které smí aktuální návštěvník vidět.
  const strankyVse = [].concat(stranky, user ? koncepty : []);
  const verejne = stranky;
  const podlePoradi = (a, b) => a.poradi - b.poradi || a.nazev.localeCompare(b.nazev, 'cs');
  // me721: everything, the opposite of nothings; off until the owner turns it on
  const [everythingZap, setEverythingZap] = useState(false);
  const saveEverything = v => {
    const puvodni = everythingZap;
    setEverythingZap(v);
    if (FIREBASE_ON && fbDb && user) journalCol().doc(CREDO_META_ID).set({ meta: true, everything: v, updatedAt: Date.now() }, { merge: true })
      .catch(() => { setEverythingZap(puvodni); alert(T('Změna se nepovedla. Zkus to prosím znovu.')); });
  };
  /* me722: everything is a row among the pages (Edit pages): it can go to the menu or the footer and be put in order,
     like the page list. Where it sits is kept in meta.everythingKde { vMenu, vPaticce, poradi }; after it is turned on
     it is nowhere until the owner puts it there. */
  const [everythingKde, setEverythingKde] = useState({ vMenu: false, vPaticce: false, poradi: 999 });
  const saveEverythingKde = patch => {
    const puvodni = everythingKde;
    const novy = cisteEverythingKde({ ...everythingKde, ...patch });
    setEverythingKde(novy);
    if (!(FIREBASE_ON && fbDb && user)) return Promise.resolve();
    return journalCol().doc(CREDO_META_ID).set({ meta: true, everythingKde: novy, updatedAt: Date.now() }, { merge: true })
      .catch(() => { setEverythingKde(puvodni); throw new Error(T('Uložení se nepodařilo.')); });
  };
  const dostObsahu = dostNaEverything(journal);
  // while the posts are still loading the row stays where it is, so the menu does not jump
  const everythingVidet = FIREBASE_ON && DENIK !== 'blog' && everythingZap && (dostObsahu || jSync === 'load');
  const strankaEverything = { id: '_everything', slug: EVERYTHING_SLUG, nazev: 'Everything', aliasy: [], vMenu: everythingKde.vMenu, vPaticce: everythingKde.vPaticce, poradi: everythingKde.poradi, stav: 'publikovano', html: '' };
  const [seznamMeta, setSeznamMeta] = useState({ zapnuto: false, uvod: '', nazev: '', vMenu: false, vPaticce: false, poradi: 999, skupiny: {}, naSeznamu: {} });
  // me516: seznam stránek se v menu a patičce chová jako stránka (stránka deníku s adresou /pages má přednost)
  const vlastniStrankaSeznamu = stranky.some(st => st.slug === SEZNAM_SLUG || (st.aliasy || []).indexOf(SEZNAM_SLUG) !== -1);
  const ukazSeznam = seznamMeta.zapnuto && !vlastniStrankaSeznamu;
  const strankaSeznamu = { id: '_seznam', slug: SEZNAM_SLUG, nazev: nazevSeznamuVMenu(seznamMeta.nazev), aliasy: [], vMenu: seznamMeta.vMenu, vPaticce: seznamMeta.vPaticce, poradi: seznamMeta.poradi, stav: 'publikovano', html: '' };
  // me622: návštěvník prázdný seznam stránek v menu ani patičce nevidí (majitel ano, aby věděl, kde je)
  const seznamNeniPrazdny = verejne.some(st => !st.odkaz && st.slug !== SEZNAM_SLUG && (st.vMenu || st.vPaticce || (seznamMeta.naSeznamu || {})[st.id] === true));
  const verejneSeSeznamem = (ukazSeznam && (!FIREBASE_ON || !!user || seznamNeniPrazdny) ? verejne.concat([strankaSeznamu]) : verejne).concat(everythingVidet ? [strankaEverything] : []); // me722
  /* me763: one published page can be the journal's home: the address yourname.nothings.me opens it and the wall
     moves to /wall, with its own place in the menu right after the home page (not counted in the five).
     A home page that is gone, a draft or a link to another site leaves the wall at home. */
  const domovska = DENIK === 'blog' ? null : stranky.find(s => s.domov === true && !s.odkaz && s.stav !== 'koncept') || null;
  const strankaZdi = { id: '_zed', slug: ZED_SLUG, nazev: 'Wall', aliasy: [], vMenu: true, vPaticce: false, poradi: 0, stav: 'publikovano', html: '', jeZed: true };
  const strankyVMenu = (() => {
    const rada = verejneSeSeznamem.filter(s => s.vMenu).sort(podlePoradi).slice(0, NEJVIC_V_MENU);
    if (!domovska) return rada;
    const i = rada.findIndex(s => s.id === domovska.id);
    return rada.slice(0, i + 1).concat([strankaZdi], rada.slice(i + 1));
  })();

  const [metaNacteno, setMetaNacteno] = useState(false);
  /* me621: stránka What changed v denících je zrušená, nahradil ji Log (stránka se záložkami).
     Staré zápisy denik/<jméno>/zmeny se převedly do Logu; tady zůstaly jen cíle odkazů pro Log. */
  const cileOdkazuZmen = () => {
    const prispevky = (journal || []).filter(e => e && !e.deleted && !e.koncept)
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
      .map(e => ({ typ: 'prispevek', nazev: String(e.title || '').trim() || popisZeZaznamu(e, 60) || String(e.date || ''), u: e.slug ? '/' + e.slug : '#journal/' + e.id }))
      .filter(c => platnaAdresaZmeny(c.u));
    const str = (verejne || []).filter(st => st && st.slug && !st.odkaz && st.slug !== ZMENY_SLUG)
      .map(st => ({ typ: 'stranka', nazev: String(st.nazev || st.slug), u: '/' + st.slug }))
      .filter(c => platnaAdresaZmeny(c.u));
    return str.concat(prispevky);
  };
  /* ---------- me784: links inside the journal (odkazy.js) ----------
     Posts and pages are here with their whole text anyway. Notes of a Log are fetched only when needed, once per visit:
     the owner gets all of them when an editor opens, a visitor at a post or a page only those that carry a link. */
  const [zapisyLogu, setZapisyLogu] = useState({});
  const zapisyStav = useRef({}); // Log id -> 'odkazy' | 'vse'
  const nactiZapisyLogu = vse => {
    if (!FIREBASE_ON || !fbDb) return;
    verejne.filter(s => s.log).forEach(s => {
      const mam = zapisyStav.current[s.id];
      if (mam === 'vse' || (mam && !vse)) return;
      zapisyStav.current[s.id] = vse ? 'vse' : 'odkazy';
      const kol = fbDb.collection(LOG_ZAPISY_COL(s.id));
      (vse ? kol : kol.orderBy('odkazy').limit(300)).get().then(snap => {
        if (!vse && zapisyStav.current[s.id] === 'vse') return;
        setZapisyLogu(z => ({ ...z, [s.id]: snap.docs.map(zapisLoguZDokumentu).filter(x => x.text) }));
      }).catch(err => { if (vse) delete zapisyStav.current[s.id]; console.warn('log', err); });
    });
  };
  const ctxOdkazu = React.useMemo(() => ({ zaznamy: journal, stranky: stranky, koncepty: user ? koncepty : [], zapisy: zapisyLogu, pripraveno: jZeServeru && strankyNacteno }), [journal, stranky, koncepty, zapisyLogu, user, jZeServeru, strankyNacteno]);
  const otevriCil = c => {
    if (c.druh === 'prispevek') { setZeStranky(null); goJournalEntry(c.zaznam.id); window.scrollTo(0, 0); return; }
    if (c.druh !== 'zapis' && !c.cast) { goStranka(c.stranka.slug); return; }
    const cil = adresaCile(c);
    if (location.pathname + location.hash !== cil) history.pushState(null, '', cil);
    setJournalEdit(null); setCesta('/' + c.stranka.slug);
    window.dispatchEvent(new Event('nt-zapis'));
  };
  // pages in the order of the menu, the rest after them by name
  const polozkyOdkazu = (bez, zapisyVen) => {
    const vMenu = strankyVMenu.map(s => s.id), kde = s => { const i = vMenu.indexOf(s.id); return i < 0 ? 999 : i; };
    return polozkyLomitka({ ...ctxOdkazu, stranky: stranky.slice().sort((a, b) => kde(a) - kde(b) || String(a.nazev).localeCompare(String(b.nazev), 'cs')) }, bez, zapisyVen);
  };
  // the object changes only with the data; the functions behind it are always today's
  const odkazyRef = useRef({}); odkazyRef.current = { otevriCil, polozkyOdkazu, nactiZapisyLogu };
  const odkazyDeniku = React.useMemo(() => ({ ctx: ctxOdkazu, onCil: c => odkazyRef.current.otevriCil(c), polozky: bez => odkazyRef.current.polozkyOdkazu(bez), nactiZapisy: () => odkazyRef.current.nactiZapisyLogu(true) }), [ctxOdkazu]);
  // A note moved to another day or deleted: links to it in posts and pages follow, or become plain words.
  const opravOdkazyNaZapis = (idLogu, stare, nove) => {
    const log = stranky.find(s => s.id === idLogu);
    if (!log) return;
    (journalRef.current || []).forEach(e => { if (!e || e.deleted || e.purged) return; const n = prepisOdkazyNaZapis(e.notes, log, stare, nove, ctxOdkazu); if (n !== null) upsertJournal({ ...e, notes: n }); });
    strankyVse.forEach(s => { if (s.odkaz) return; const n = prepisOdkazyNaZapis(s.html, log, stare, nove, ctxOdkazu); if (n !== null) ulozStranku({ ...s, html: n }).catch(err => console.warn('link', err)); });
  };
  const menuSeZmenami = strankyVMenu; // me621: bez What changed, jméno zůstalo kvůli mnoha místům
  /* me755: which pages stand before and after this one in the menu. Only for a page that is in the menu itself.
     Everything is left out (it starts at once and nobody should fall into it while reading), and so is a link to
     another website; the order is the order of the menu. Not on the blog. */
  const sousediVMenu = slug => {
    const rada = strankyVMenu.filter(s => s.id !== '_everything' && !s.odkaz); // me765: Wall too, in its place from the menu
    const i = DENIK === 'blog' ? -1 : rada.findIndex(s => s.slug === slug);
    return i < 0 ? {} : { predchozi: rada[i - 1] || null, dalsi: rada[i + 1] || null };
  };
  const strankyVPaticce = verejneSeSeznamem.filter(s => s.vPaticce).sort(podlePoradi);

  // Která stránka je právě otevřená.
  const otevrenaStranka = (() => {
    const hledany = cleanPageSlug(String(cesta || '').replace(/^\/+|\/+$/g, ''));
    if (!hledany) return journalEdit ? null : domovska; // me763; me770: an open post (/#journal/<id>) is not the home page
    if (domovska && hledany === ZED_SLUG) return null;
    return strankyVse.find(s => s.slug === hledany)
      || strankyVse.find(s => s.aliasy.indexOf(hledany) !== -1)
      || null;
  })();

  // me707: a link to another site has no page here; whoever opens its inner address goes straight to the site
  const venZeStranky = otevrenaStranka ? otevrenaStranka.odkaz || '' : '';
  useEffect(() => { if (venZeStranky) location.replace(venZeStranky); }, [venZeStranky]);

  /* ---------- me620: Log (stránka typu Log) ---------- */
  // Zápisy otevřeného Logu se poslouchají jen na jeho stránce (denik/<jméno>/logy/<id>/zapisy).
  const logId = otevrenaStranka && otevrenaStranka.log ? otevrenaStranka.id : '';
  const [logZapisy, setLogZapisy] = useState([]);
  const [logNacteno, setLogNacteno] = useState(false);
  useEffect(() => {
    setLogZapisy([]); setLogNacteno(false);
    if (!logId || !FIREBASE_ON || !fbDb) { setLogNacteno(true); return; }
    const unsub = fbDb.collection(LOG_ZAPISY_COL(logId)).onSnapshot(snap => {
      const z = snap.docs.map(zapisLoguZDokumentu).filter(z => z.text);
      setLogZapisy(z); setLogNacteno(true);
      zapisyStav.current[logId] = 'vse'; setZapisyLogu(v => ({ ...v, [logId]: z })); // me784
    }, err => { console.warn('log', err); setLogNacteno(true); });
    return () => unsub();
  }, [logId]);
  // me627: a note into any Log of the journal (the Now page writes finished lines there)
  const pridejDoLoguId = async (idLogu, text, odkazy, zvolenyDen, zalozka = '', obsazene = []) => {
    // me621: zápis může mít starší datum (ne budoucí)
    const den = /^\d{4}-\d{2}-\d{2}$/.test(zvolenyDen || '') && zvolenyDen <= dnesniDen() ? zvolenyDen : dnesniDen();
    const cas = firebase.firestore.FieldValue.serverTimestamp();
    for (let n = 1; n <= ZMENY_ZA_DEN; n++) {
      if (obsazene.indexOf(n) !== -1) continue;
      const ref = fbDb.collection(LOG_ZAPISY_COL(idLogu)).doc(den + '-' + n);
      const uz = await ref.get();
      if (uz.exists) continue;
      const t = String(text).slice(0, LOG_TEXT_MAX);
      const o = cisteOdkazyZmeny(odkazy, t);
      await ref.set(Object.assign({ text: t, den: den, createdAt: cas, updatedAt: cas }, zalozka ? { zalozka: cistaZalozka(zalozka) } : {}, o.length ? { odkazy: o } : {}));
      return;
    }
    throw new Error(T('Za jeden den jde do jednoho logu zapsat nejvýš 20 zápisů.'));
  };
  const pridejDoLogu = async (zalozka, text, odkazy, zvolenyDen) => {
    if (!FIREBASE_ON || !fbDb || !user || !logId) throw new Error(T('Nejdřív se přihlas jako správce.'));
    const den = /^\d{4}-\d{2}-\d{2}$/.test(zvolenyDen || '') && zvolenyDen <= dnesniDen() ? zvolenyDen : dnesniDen();
    return pridejDoLoguId(logId, text, odkazy, den, zalozka, logZapisy.filter(z => z.den === den).map(poradiZmeny));
  };
  const upravVLogu = async (z, zalozka, text, odkazy, zvolenyDen) => {
    if (!FIREBASE_ON || !fbDb || !user || !logId) throw new Error(T('Nejdřív se přihlas jako správce.'));
    const t = String(text).slice(0, LOG_TEXT_MAX);
    const o = cisteOdkazyZmeny(odkazy, t);
    // me655: jiný den = zápis se přestěhuje. Den je součást adresy zápisu (2026-12-01-3) a pravidla
    // ho při úpravě nedovolí změnit, proto se v jedné dávce založí nový zápis a starý smaže.
    if (platnyDenZapisu(zvolenyDen) && zvolenyDen !== z.den) {
      const cas = firebase.firestore.FieldValue.serverTimestamp();
      const obsazene = logZapisy.filter(x => x.den === zvolenyDen).map(poradiZmeny);
      for (let n = 1; n <= ZMENY_ZA_DEN; n++) {
        if (obsazene.indexOf(n) !== -1) continue;
        const ref = fbDb.collection(LOG_ZAPISY_COL(logId)).doc(zvolenyDen + '-' + n);
        if ((await ref.get()).exists) continue;
        const d = fbDb.batch();
        d.set(ref, Object.assign({ text: t, den: zvolenyDen, createdAt: cas, updatedAt: cas }, zalozka ? { zalozka: cistaZalozka(zalozka) } : {}, o.length ? { odkazy: o } : {}));
        d.delete(fbDb.collection(LOG_ZAPISY_COL(logId)).doc(z.id));
        return d.commit().then(() => opravOdkazyNaZapis(logId, z.id, zvolenyDen + '-' + n)); // me784
      }
      throw new Error(T('Za jeden den jde do jednoho logu zapsat nejvýš 20 zápisů.'));
    }
    const del = firebase.firestore.FieldValue.delete();
    return fbDb.collection(LOG_ZAPISY_COL(logId)).doc(z.id).update({ text: t, zalozka: zalozka ? cistaZalozka(zalozka) : del, odkazy: o.length ? o : del, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
  };
  const smazZLogu = z => {
    if (!FIREBASE_ON || !fbDb || !user || !logId) return Promise.reject(new Error(T('Nejdřív se přihlas jako správce.')));
    const log = logId;
    return fbDb.collection(LOG_ZAPISY_COL(log)).doc(z.id).delete().then(() => opravOdkazyNaZapis(log, z.id, '')); // me784
  };
  /* ---------- me627: Now ---------- */
  // Lines of the open Now page (denik/<name>/nyni/<id>/radky), listened to only on that page.
  const nowId = otevrenaStranka && otevrenaStranka.now ? otevrenaStranka.id : '';
  const [nowRadky, setNowRadky] = useState([]);
  const [nowNacteno, setNowNacteno] = useState(false);
  useEffect(() => {
    setNowRadky([]); setNowNacteno(false);
    if (!nowId || !FIREBASE_ON || !fbDb) { setNowNacteno(true); return; }
    const unsub = fbDb.collection(NOW_RADKY_COL(nowId)).onSnapshot(snap => {
      setNowRadky(snap.docs.map(radekNowZDokumentu)); setNowNacteno(true);
    }, err => { console.warn('now', err); setNowNacteno(true); });
    return () => unsub();
  }, [nowId]);
  // me786: the journal's own Log first, Logs made from its tabs after it
  const logyDeniku = strankyVse.filter(s => s.log).sort((a, b) => (a.log.z ? 1 : 0) - (b.log.z ? 1 : 0)).map(s => ({ id: s.id, nazev: s.nazev, slug: s.slug, stav: s.stav }));
  const nowPrihlasen = () => { if (!FIREBASE_ON || !fbDb || !user || !nowId) throw new Error(T('Nejdřív se přihlas jako správce.')); };
  const pridejRadekNow = async (skupina, v) => {
    nowPrihlasen();
    const vSkupine = nowRadky.filter(r => r.text && r.skupina === skupina);
    if (vSkupine.length >= NOW_RADKU_MAX) throw new Error(T('Nejvýš 5 řádků ve skupině.'));
    const obsazene = nowRadky.map(r => r.id);
    let id = '';
    for (let n = 1; n <= NOW_RADKU_CELKEM && !id; n++) if (obsazene.indexOf('r' + n) === -1) id = 'r' + n;
    if (!id) throw new Error(T('Stránka Now je plná.'));
    const t = String(v.text || '').replace(/\s+/g, ' ').trim().slice(0, NOW_TEXT_MAX);
    const o = cisteOdkazyZmeny(v.odkazy, t);
    const cas = firebase.firestore.FieldValue.serverTimestamp();
    const poradi = vSkupine.reduce((m, r) => Math.max(m, r.poradi || 0), 0) + 10;
    await fbDb.collection(NOW_RADKY_COL(nowId)).doc(id).set(Object.assign({ skupina: cistaSkupinaNow(skupina), text: t, od: v.od || dnesniDen(), poradi: poradi, createdAt: cas, updatedAt: cas, zmeneno: cas }, o.length ? { odkazy: o } : {}));
  };
  const upravRadekNow = async (r, v) => {
    nowPrihlasen();
    const t = String(v.text || '').replace(/\s+/g, ' ').trim().slice(0, NOW_TEXT_MAX);
    const o = cisteOdkazyZmeny(v.odkazy, t);
    const fv = firebase.firestore.FieldValue;
    const zmenaTextu = t !== r.text || JSON.stringify(o) !== JSON.stringify(r.odkazy || []);
    // the line fades by the time since its words changed; a new start date alone does not refresh it
    await fbDb.collection(NOW_RADKY_COL(nowId)).doc(r.id).update(Object.assign({ text: t, od: v.od || r.od, odkazy: o.length ? o : fv.delete(), updatedAt: fv.serverTimestamp() }, zmenaTextu ? { zmeneno: fv.serverTimestamp() } : {}));
  };
  const smazRadekNow = async r => { nowPrihlasen(); await fbDb.collection(NOW_RADKY_COL(nowId)).doc(r.id).delete(); };
  // Done: the line leaves the page; with a Log picked it is written there first (with its start).
  const hotovoNow = async r => {
    nowPrihlasen();
    const cil = otevrenaStranka.now.log && logyDeniku.find(l => l.id === otevrenaStranka.now.log);
    if (cil) {
      const fmt = den => { try { return new Date(den + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return den; } };
      const navic = r.od && r.od < dnesniDen() ? ' (' + fmt(r.od) + ' to ' + fmt(dnesniDen()) + ')' : '';
      await pridejDoLoguId(cil.id, r.text + navic, r.odkazy, dnesniDen());
    }
    await fbDb.collection(NOW_RADKY_COL(nowId)).doc(r.id).delete();
  };
  const poradiNow = async ids => {
    nowPrihlasen();
    const d = fbDb.batch();
    const cas = firebase.firestore.FieldValue.serverTimestamp();
    ids.forEach((id, i) => d.update(fbDb.collection(NOW_RADKY_COL(nowId)).doc(id), { poradi: (i + 1) * 10, updatedAt: cas }));
    await d.commit();
  };
  // Groups: new list, renames {old: new} (rewritten in the lines too) and removed groups (their lines go).
  const ulozSkupinyNow = async (seznam, prejmenovat, smazane) => {
    nowPrihlasen();
    await ulozOtevrenou({ now: { ...otevrenaStranka.now, skupiny: seznam.slice(0, NOW_SKUPIN_MAX) } });
    const stare = Object.keys(prejmenovat || {});
    const pryc = smazane || [];
    const dotcene = nowRadky.filter(r => stare.indexOf(r.skupina) !== -1 || pryc.indexOf(r.skupina) !== -1);
    if (!dotcene.length) return;
    const d = fbDb.batch();
    const cas = firebase.firestore.FieldValue.serverTimestamp();
    dotcene.forEach(r => {
      const ref = fbDb.collection(NOW_RADKY_COL(nowId)).doc(r.id);
      if (pryc.indexOf(r.skupina) !== -1) d.delete(ref); else d.update(ref, { skupina: prejmenovat[r.skupina], updatedAt: cas });
    });
    await d.commit();
  };
  const ulozUvodNow = v => ulozOtevrenou({ now: { ...otevrenaStranka.now, uvod: String(v || '').slice(0, NOW_UVOD_MAX) } });
  // me751: photos on Now. They live in the page itself (now.fotky), always saved over the newest version of the page,
  // because an upload takes a while and the page may change meanwhile.
  const strankyVseRef = useRef([]); strankyVseRef.current = strankyVse;
  const ulozFotkyNow = (id, uprav) => {
    const s = strankyVseRef.current.find(x => x.id === id);
    if (!s || !s.now) return Promise.reject(new Error(T('Uložení se nepodařilo.')));
    return ulozStranku({ ...s, now: { ...s.now, fotky: uprav(s.now.fotky || []) } });
  };
  const smazSouborNow = url => { if (!(journalRef.current || []).some(e => JSON.stringify(e).indexOf(url) !== -1)) _deleteStorageFor({ cover: url }); };
  // Resolves with {vrat}: undo puts back the photo that had to make room; its file is deleted only after that.
  const pridejFotkuNow = (id, soubor) => new Promise((ok, zle) => {
    const nejde = () => zle(new Error(T('Fotku se nepodařilo nahrát.')));
    uploadImageGetUrl(soubor, url => {
      if (!cistaFotkaMe(url)) { nejde(); return; }
      let nahrazena = null;
      ulozFotkyNow(id, l => {
        let zbyle = l;
        if (l.length >= NOW_FOTEK_MAX) { nahrazena = l.slice().sort((a, b) => a.kdy - b.kdy)[0]; /* me760: the oldest, faded or not */ zbyle = l.filter(f => f !== nahrazena); }
        return [{ url: url, kdy: Date.now() }].concat(zbyle);
      }).then(() => {
        const t = nahrazena && setTimeout(() => smazSouborNow(nahrazena.url), 9000);
        ok({ vrat: () => { clearTimeout(t); return ulozFotkyNow(id, l => l.filter(f => f.url !== url).concat(nahrazena ? [nahrazena] : [])).then(() => smazSouborNow(url)); } });
      }).catch(e => { smazSouborNow(url); zle(e); });
    }, nejde);
  });
  const odeberFotkuNow = (id, url) => ulozFotkyNow(id, l => l.filter(f => f.url !== url)).then(() => smazSouborNow(url));
  // Keep: the photo becomes the picture of a new post (a draft, opened in the editor) and leaves Now; the file stays.
  const nechejFotkuNow = (id, url) => { createJournalEntry('', true, '', { cover: url }); return ulozFotkyNow(id, l => l.filter(f => f.url !== url)); };
  const ulozLogNow = id => ulozOtevrenou({ now: { ...otevrenaStranka.now, log: logyDeniku.some(l => l.id === id) ? id : '' } });

  /* ---------- me672: Links ---------- */
  // Links of the open Links page (denik/<name>/odkazy/<id>/radky), listened to only on that page.
  const linksId = otevrenaStranka && otevrenaStranka.links ? otevrenaStranka.id : '';
  const [linksOdkazy, setLinksOdkazy] = useState([]);
  const [linksNacteno, setLinksNacteno] = useState(false);
  useEffect(() => {
    setLinksOdkazy([]); setLinksNacteno(false);
    if (!linksId || !FIREBASE_ON || !fbDb) { setLinksNacteno(true); return; }
    const unsub = fbDb.collection(LINKS_RADKY_COL(linksId)).onSnapshot(snap => {
      setLinksOdkazy(snap.docs.map(odkazLinksZDokumentu).filter(o => o.adresa)); setLinksNacteno(true);
    }, err => { console.warn('links', err); setLinksNacteno(true); });
    return () => unsub();
  }, [linksId]);
  const linksPrihlasen = () => { if (!FIREBASE_ON || !fbDb || !user || !linksId) throw new Error(T('Nejdřív se přihlas jako správce.')); };
  // The name of a pasted address: the page's own title (the same service that names link posts), within 5 s;
  // otherwise the domain. The owner can rewrite it at once.
  const nazevZAdresy = adresa => {
    const zaloha = domenaOdkazu(adresa) || adresa;
    const cisty = t => String(t || '').replace(/\s+/g, ' ').trim().slice(0, LINKS_NAZEV_MAX);
    return Promise.race([
      fetchArticleApi(adresa, true).then(j => (j && !j.error && cisty(decodeEntities(j.title))) || zaloha).catch(() => zaloha),
      new Promise(hotovo => setTimeout(() => hotovo(zaloha), 5000))
    ]);
  };
  const pridejOdkazLinks = async (skupina, zadana) => {
    linksPrihlasen();
    const adresa = cistaAdresaLinks(zadana);
    if (!adresa) throw new Error(T('Tohle nevypadá jako adresa stránky.'));
    const g = cistaSkupinaLinks(skupina);
    if (linksOdkazy.some(o => o.adresa === adresa && o.skupina === g)) throw new Error(T('Tenhle odkaz už ve skupině je.'));
    const plnaSkupina = () => linksOdkazy.filter(o => o.skupina === g).length >= LINKS_VE_SKUPINE;
    if (plnaSkupina()) throw new Error(T('Nejvýš 30 odkazů ve skupině.'));
    const nazev = await nazevZAdresy(adresa);
    const obsazene = linksOdkazy.map(o => o.id);
    let id = '';
    for (let n = 1; n <= LINKS_CELKEM && !id; n++) if (obsazene.indexOf('o' + n) === -1) id = 'o' + n;
    if (!id) throw new Error(T('Stránka Links je plná (200 odkazů).'));
    const cas = firebase.firestore.FieldValue.serverTimestamp();
    const poradi = linksOdkazy.filter(o => o.skupina === g).reduce((m, o) => Math.max(m, o.poradi || 0), 0) + 10;
    await fbDb.collection(LINKS_RADKY_COL(linksId)).doc(id).set({ skupina: g, nazev: nazev, adresa: adresa, poradi: poradi, createdAt: cas, updatedAt: cas });
    // me674: nothing is written to the Log here; the owner sends a link there by hand (posliOdkazDoLogu)
  };
  // me674: one link into the Log, on the owner's tap. Only from a published Links page into a published Log.
  const posliOdkazDoLogu = async (o, idLogu) => {
    linksPrihlasen();
    if (otevrenaStranka.stav === 'koncept' || otevrenaStranka.stav === 'kos') throw new Error(T('Nejdřív stránku zveřejni.'));
    const cil = logyDeniku.find(l => l.id === idLogu && (l.stav || 'publikovano') === 'publikovano');
    if (!cil) throw new Error(T('Deník nemá zveřejněný Log.'));
    const text = 'Added to ' + (otevrenaStranka.nazev || 'Links') + ': ' + o.nazev;
    await pridejDoLoguId(cil.id, text, platnaAdresaZmeny(o.adresa) ? [{ t: o.nazev, u: o.adresa }] : [], dnesniDen());
  };
  const upravOdkazLinks = async (o, v) => {
    linksPrihlasen();
    const adresa = cistaAdresaLinks(v.adresa);
    if (!adresa) throw new Error(T('Tohle nevypadá jako adresa stránky.'));
    const nazev = String(v.nazev || '').replace(/\s+/g, ' ').trim().slice(0, LINKS_NAZEV_MAX);
    if (!nazev) throw new Error(T('Odkaz potřebuje název.'));
    const poznamka = String(v.poznamka || '').replace(/\s+/g, ' ').trim().slice(0, LINKS_POZNAMKA_MAX);
    const fv = firebase.firestore.FieldValue;
    const zmena = { nazev: nazev, adresa: adresa, poznamka: poznamka || fv.delete(), updatedAt: fv.serverTimestamp() };
    const g = cistaSkupinaLinks(v.skupina);
    // moved to another group: it goes to the end of that group
    if (g && g !== o.skupina && (otevrenaStranka.links.skupiny || []).indexOf(g) !== -1) {
      const tam = linksOdkazy.filter(x => x.skupina === g);
      if (tam.length >= LINKS_VE_SKUPINE) throw new Error(T('Nejvýš 30 odkazů ve skupině.'));
      zmena.skupina = g;
      zmena.poradi = tam.reduce((m, x) => Math.max(m, x.poradi || 0), 0) + 10;
    }
    await fbDb.collection(LINKS_RADKY_COL(linksId)).doc(o.id).update(zmena);
  };
  const smazOdkazLinks = async o => { linksPrihlasen(); await fbDb.collection(LINKS_RADKY_COL(linksId)).doc(o.id).delete(); };
  const poradiLinks = async ids => {
    linksPrihlasen();
    const d = fbDb.batch();
    const cas = firebase.firestore.FieldValue.serverTimestamp();
    ids.forEach((id, i) => d.update(fbDb.collection(LINKS_RADKY_COL(linksId)).doc(id), { poradi: (i + 1) * 10, updatedAt: cas }));
    await d.commit();
  };
  // Groups: new list, renames {old: new} (rewritten in the links too) and removed groups (their links go).
  const ulozSkupinyLinks = async (seznam, prejmenovat, smazane) => {
    linksPrihlasen();
    await ulozOtevrenou({ links: { ...otevrenaStranka.links, skupiny: seznam.slice(0, LINKS_SKUPIN_MAX) } });
    const stare = Object.keys(prejmenovat || {});
    const pryc = smazane || [];
    const dotcene = linksOdkazy.filter(o => stare.indexOf(o.skupina) !== -1 || pryc.indexOf(o.skupina) !== -1);
    const cas = firebase.firestore.FieldValue.serverTimestamp();
    // a batch holds 500 writes, a page at most 200 links
    for (let i = 0; i < dotcene.length; i += 400) {
      const d = fbDb.batch();
      dotcene.slice(i, i + 400).forEach(o => {
        const ref = fbDb.collection(LINKS_RADKY_COL(linksId)).doc(o.id);
        if (pryc.indexOf(o.skupina) !== -1) d.delete(ref); else d.update(ref, { skupina: prejmenovat[o.skupina], updatedAt: cas });
      });
      await d.commit();
    }
  };
  const ulozUvodLinks = v => ulozOtevrenou({ links: { ...otevrenaStranka.links, uvod: String(v || '').slice(0, LINKS_UVOD_MAX) } });
  // A new name of the Links page. While it is a draft the address follows the name; a published page keeps its address.
  const prejmenujLinks = v => {
    const nazev = String(v || '').replace(/\s+/g, ' ').trim().slice(0, ZMENY_NAZEV_MAX) || 'Links';
    const zmeny = { nazev: nazev };
    if (otevrenaStranka.stav === 'koncept') {
      const zaklad = slugZNazvu(nazev);
      let slug = zaklad, i = 2;
      while (!zkontrolujSlug(slug, otevrenaStranka.id).ok && i < 50) { slug = zaklad + '-' + i; i++; }
      if (zkontrolujSlug(slug, otevrenaStranka.id).ok) { zmeny.slug = slug; zmeny.aliasy = []; }
    }
    return ulozStranku({ ...otevrenaStranka, ...zmeny }).then(ulozena => {
      if (ulozena.slug !== otevrenaStranka.slug) { history.replaceState(null, '', adresaDeniku('/' + ulozena.slug)); setCesta('/' + ulozena.slug); }
      return ulozena;
    });
  };

  // Uložení otevřené stránky (stejně jako z editoru stránky): změněná adresa jde do aliasů a do adresního řádku.
  const ulozOtevrenou = (zmeny, novyStav) => ulozStranku({ ...otevrenaStranka, ...zmeny,
    aliasy: zmeny.slug !== undefined && cleanPageSlug(zmeny.slug) !== otevrenaStranka.slug
      ? [otevrenaStranka.slug].concat(otevrenaStranka.aliasy)
      : otevrenaStranka.aliasy
  }, novyStav).then(ulozena => {
    if (ulozena.slug !== otevrenaStranka.slug) {
      history.replaceState(null, '', adresaDeniku('/' + ulozena.slug));
      setCesta('/' + ulozena.slug);
    }
    return ulozena;
  });
  /* ---------- me748: Me ---------- */
  // The text and the photo live in the page itself (field me). The rest (me749) is read once when the page opens:
  // the first line of each Now group, the newest Log entry and the Links groups that hold a link. Only published
  // pages, and only what a visitor could read on those pages anyway.
  const meId = otevrenaStranka && otevrenaStranka.me ? otevrenaStranka.id : '';
  const meNow = strankyVse.find(s => s.now && s.stav === 'publikovano');
  const meLog = strankyVse.find(s => s.log && !s.log.z && s.stav === 'publikovano') || strankyVse.find(s => s.log && s.stav === 'publikovano');
  const meLinks = strankyVse.find(s => s.links && s.stav === 'publikovano');
  const [slozeneMe, setSlozeneMe] = useState({});
  useEffect(() => {
    setSlozeneMe({});
    if (!meId || !FIREBASE_ON || !fbDb) return;
    let pryc = false;
    const nacti = (st, kol) => st ? fbDb.collection(kol(st.id)).get().then(sn => sn.docs).catch(() => []) : Promise.resolve([]);
    Promise.all([nacti(meNow, NOW_RADKY_COL), nacti(meLog, LOG_ZAPISY_COL), nacti(meLinks, LINKS_RADKY_COL)]).then(([n, l, k]) => {
      if (pryc) return;
      const v = {};
      if (meNow) {
        const radky = n.map(radekNowZDokumentu).filter(r => r.text);
        v.now = { nazev: meNow.nazev, slug: meNow.slug, radky: ((meNow.now && meNow.now.skupiny) || [])
          .map(g => radky.filter(r => r.skupina === g).sort((a, b) => a.poradi - b.poradi || String(a.id).localeCompare(String(b.id)))[0]).filter(Boolean) };
      }
      if (meLog) v.log = { nazev: meLog.nazev, slug: meLog.slug, zapis: seradZmeny(l.map(zapisLoguZDokumentu).filter(z => z.text))[0] || null };
      if (meLinks) {
        const o = k.map(odkazLinksZDokumentu).filter(x => x.adresa);
        v.links = { nazev: meLinks.nazev, slug: meLinks.slug, skupiny: ((meLinks.links && meLinks.links.skupiny) || []).filter(g => o.some(x => x.skupina === g)) };
      }
      setSlozeneMe(v);
    });
    return () => { pryc = true; };
  }, [meId, meNow && meNow.id, meLog && meLog.id, meLinks && meLinks.id]);
  // From Me straight into one Links group: /links#Blogs (the Links page picks the group up from the address).
  const otevriZMe = v => {
    if (typeof v === 'string' && v.indexOf('#') > 0) {
      const sl = v.slice(0, v.indexOf('#')), hs = v.slice(v.indexOf('#'));
      goStranka(sl); history.replaceState(null, '', adresaDeniku('/' + cleanPageSlug(sl)) + hs); return;
    }
    otevriZNabidky(v);
  };
  const ulozMe = zmena => {
    if (!FIREBASE_ON || !fbDb || !user || !meId) return Promise.reject(new Error(T('Nejdřív se přihlas jako správce.')));
    return ulozOtevrenou({ me: cistyMe({ ...otevrenaStranka.me, ...zmena }) });
  };
  const nahrajFotkuMe = soubor => new Promise((ok, zle) => {
    uploadImageGetUrl(soubor, url => {
      if (!cistaFotkaMe(url)) { zle(new Error(T('Fotku se nepodařilo nahrát.'))); return; }
      ulozMe({ foto: url }).then(ok, zle);
    });
    setTimeout(() => zle(new Error(T('Fotku se nepodařilo nahrát.'))), 95000);
  });
  // A new name of the Me page. While it is a draft the address follows the name; a published page keeps its address.
  const prejmenujMe = v => {
    const nazev = String(v || '').replace(/\s+/g, ' ').trim().slice(0, ZMENY_NAZEV_MAX) || 'Me';
    const zmeny = { nazev: nazev };
    if (otevrenaStranka.stav === 'koncept') {
      const zaklad = slugZNazvu(nazev);
      let slug = zaklad, i = 2;
      while (!zkontrolujSlug(slug, otevrenaStranka.id).ok && i < 50) { slug = zaklad + '-' + i; i++; }
      if (zkontrolujSlug(slug, otevrenaStranka.id).ok) { zmeny.slug = slug; zmeny.aliasy = []; }
    }
    return ulozStranku({ ...otevrenaStranka, ...zmeny }).then(ulozena => {
      if (ulozena.slug !== otevrenaStranka.slug) { history.replaceState(null, '', adresaDeniku('/' + ulozena.slug)); setCesta('/' + ulozena.slug); }
      return ulozena;
    });
  };
  // Nový název Logu. Dokud je koncept, adresa jde s názvem (Films → /films); zveřejněný adresu drží.
  const prejmenujLog = v => {
    const nazev = String(v || '').replace(/\s+/g, ' ').trim().slice(0, ZMENY_NAZEV_MAX) || 'Log';
    const zmeny = { nazev: nazev };
    if (otevrenaStranka.stav === 'koncept') {
      const zaklad = slugZNazvu(nazev);
      let slug = zaklad, i = 2;
      while (!zkontrolujSlug(slug, otevrenaStranka.id).ok && i < 50) { slug = zaklad + '-' + i; i++; }
      if (zkontrolujSlug(slug, otevrenaStranka.id).ok) { zmeny.slug = slug; zmeny.aliasy = []; }
    }
    return ulozStranku({ ...otevrenaStranka, ...zmeny }).then(ulozena => {
      if (ulozena.slug !== otevrenaStranka.slug) { history.replaceState(null, '', adresaDeniku('/' + ulozena.slug)); setCesta('/' + ulozena.slug); }
      return ulozena;
    });
  };
  // me656: address of a published Log, changed on the Log itself. The old address stays as an alias, so shared links keep working.
  const zmenAdresuLogu = v => {
    const chci = cleanPageSlug(v);
    if (!chci || chci === otevrenaStranka.slug) return Promise.resolve(otevrenaStranka);
    const k = zkontrolujSlug(chci, otevrenaStranka.id);
    if (!k.ok) return Promise.reject(new Error(k.chyba));
    return ulozOtevrenou({ slug: k.slug });
  };
  const ulozUvodLogu = v => ulozOtevrenou({ log: { ...otevrenaStranka.log, uvod: String(v || '').slice(0, LOG_UVOD_MAX) } });
  // Záložky: nový seznam a přejmenování {staré: nové}. Přejmenované záložky se přepíšou i v zápisech.
  const ulozZalozkyLogu = async (seznam, prejmenovat) => {
    await ulozOtevrenou({ log: { ...otevrenaStranka.log, zalozky: seznam } });
    const stare = Object.keys(prejmenovat || {});
    if (!stare.length) return;
    const k = logZapisy.filter(z => stare.indexOf(z.zalozka) !== -1);
    for (let i = 0; i < k.length; i += 200) {
      const d = fbDb.batch();
      k.slice(i, i + 200).forEach(z => d.update(fbDb.collection(LOG_ZAPISY_COL(logId)).doc(z.id), { zalozka: prejmenovat[z.zalozka], updatedAt: firebase.firestore.FieldValue.serverTimestamp() }));
      await d.commit();
    }
  };

  /* ---------- me786: a tab becomes a Log of its own (Make a log), and back ----------
     Nothing is deleted before the copy is read back from the server and compared. The days and the links stay;
     a note keeps its id whenever it is free in the other Log. When something fails, what was newly written is removed
     and the notes stay where they were; a second try goes on with what is already there. */
  const zapisyZeServeru = id => fbDb.collection(LOG_ZAPISY_COL(id)).get({ source: 'server' })
    .then(s => s.docs.map(d => ({ id: d.id, d: d.data() || {} })));
  // Copies notes (vyber: note data -> true) and returns { stare: [ids], mapa: { old id: new id } }.
  const zkopirujZapisy = async (odkud, kam, vyber, zalozka) => {
    const [vse, tam] = await Promise.all([zapisyZeServeru(odkud), zapisyZeServeru(kam)]);
    const k = vse.filter(z => vyber(z.d)), mapa = {}, obsazene = {}, psat = [];
    const stejny = (a, b) => a.text === b.text && a.den === b.den && (b.zalozka || '') === zalozka && JSON.stringify(cisteOdkazyZmeny(a.odkazy, a.text)) === JSON.stringify(cisteOdkazyZmeny(b.odkazy, b.text));
    tam.forEach(z => { obsazene[z.id] = z; });
    const pouzite = {};
    k.forEach(z => { // already there from an interrupted try
      const u = (obsazene[z.id] && !pouzite[z.id] && stejny(z.d, obsazene[z.id].d)) ? obsazene[z.id] : tam.find(t => !pouzite[t.id] && stejny(z.d, t.d));
      if (u) { mapa[z.id] = u.id; pouzite[u.id] = 1; }
    });
    k.filter(z => !mapa[z.id] && !obsazene[z.id]).forEach(z => { mapa[z.id] = z.id; obsazene[z.id] = z; psat.push(z); });
    k.filter(z => !mapa[z.id]).forEach(z => {
      let n = 1; while (n <= ZMENY_ZA_DEN && obsazene[z.d.den + '-' + n]) n++;
      if (n > ZMENY_ZA_DEN) throw new Error(T('Za jeden den jde do jednoho logu zapsat nejvýš 20 zápisů.'));
      mapa[z.id] = z.d.den + '-' + n; obsazene[mapa[z.id]] = z; psat.push(z);
    });
    const cil = id => fbDb.collection(LOG_ZAPISY_COL(kam)).doc(id);
    const cas = firebase.firestore.FieldValue.serverTimestamp();
    const zapsane = [];
    try {
      for (let i = 0; i < psat.length; i += 100) {
        const d = fbDb.batch(), kus = psat.slice(i, i + 100);
        kus.forEach(z => {
          const o = cisteOdkazyZmeny(z.d.odkazy, z.d.text);
          d.set(cil(mapa[z.id]), Object.assign({ text: z.d.text, den: z.d.den, createdAt: cas, updatedAt: cas }, zalozka ? { zalozka: zalozka } : {}, o.length ? { odkazy: o } : {}));
        });
        await d.commit();
        kus.forEach(z => zapsane.push(mapa[z.id]));
      }
      const po = {};
      (await zapisyZeServeru(kam)).forEach(z => { po[z.id] = z; });
      if (!k.every(z => po[mapa[z.id]] && stejny(z.d, po[mapa[z.id]].d))) throw new Error('copy');
    } catch (e) {
      for (let i = 0; i < zapsane.length; i += 200) { const d = fbDb.batch(); zapsane.slice(i, i + 200).forEach(id => d.delete(cil(id))); await d.commit().catch(() => {}); }
      throw e;
    }
    return { stare: k.map(z => z.id), mapa: mapa };
  };
  const smazZapisy = async (log, ids) => {
    for (let i = 0; i < ids.length; i += 200) { const d = fbDb.batch(); ids.slice(i, i + 200).forEach(id => d.delete(fbDb.collection(LOG_ZAPISY_COL(log)).doc(id))); await d.commit(); }
  };
  // Links to moved notes and to the tab, in posts and pages (each is saved at most once).
  const prepisOdkazyPoPresunu = kam => {
    (journalRef.current || []).forEach(e => { if (!e || e.deleted || e.purged) return; const n = prepisPresunuteOdkazy(e.notes, kam, ctxOdkazu); if (n !== null) upsertJournal({ ...e, notes: n }); });
    strankyVse.forEach(s => { if (s.odkaz || s.log) return; const n = prepisPresunuteOdkazy(s.html, kam, ctxOdkazu); if (n !== null) ulozStranku({ ...s, html: n }).catch(err => console.warn('link', err)); });
  };
  const chybaPresunu = e => {
    console.warn('log', e);
    if (e && e.code === 'limit-stranek') return new Error(T('Deník má nejvyšší počet stránek. Nejdřív nějakou smaž, i z koše.'));
    return new Error(e && /nejvýš 20|at most 20/i.test(e.message || '') ? e.message : T('Přestěhování se nepodařilo dokončit. O nic jsi nepřišel, zkus to prosím znovu.'));
  };
  // The address the new Log will get. An address this Log only keeps from before (a Log moved back) may be used again.
  const adresaLoguZeZalozky = zalozka => {
    const zaklad = slugZNazvu(zalozka), moje = (otevrenaStranka && otevrenaStranka.aliasy) || [];
    const jinde = [].concat(stranky, koncepty, strankyKos).filter(s => s.id !== logId);
    const jde = s => s && !jeRezervovanySlug(s) && s !== otevrenaStranka.slug && !jinde.some(x => x.slug === s || x.aliasy.indexOf(s) !== -1)
      && !(journalRef.current || []).some(e => e && !e.purged && e.slug === s) && (moje.indexOf(s) === -1 || s === zaklad);
    let slug = zaklad, i = 2;
    while (!jde(slug) && i < 50) { slug = zaklad + '-' + i; i++; }
    return slug;
  };
  const logZeZalozky = zalozka => strankyVse.find(s => s.log && s.log.z === logId && s.nazev === zalozka) || null;
  const udelejLog = async zalozka => {
    if (!FIREBASE_ON || !fbDb || !user || !logId) throw new Error(T('Nejdřív se přihlas jako správce.'));
    const rodic = otevrenaStranka;
    let dite = logZeZalozky(zalozka), nove = false;
    try {
      if (!dite) {
        dite = await zalozStrankuSAdresou({
          id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), slug: adresaLoguZeZalozky(zalozka), aliasy: [], nazev: zalozka, html: '',
          seoTitulek: '', seoPopis: '', vMenu: false, vPaticce: false, poradi: 100, systemova: '', createdAt: Date.now(), updatedAt: Date.now(), log: { zalozky: [], uvod: '', z: rodic.id }
        });
        nove = true;
      }
      let k;
      try { k = await zkopirujZapisy(rodic.id, dite.id, d => d.zalozka === zalozka, ''); }
      catch (e) { if (nove) await smazStrankuNatrvalo(dite).catch(() => {}); throw e; }
      if (rodic.stav === 'publikovano' && dite.stav === 'koncept') { await presunZaznam(konceptyCol().doc(dite.id), strankyCol().doc(dite.id), strankaKZapisu(dite)); dite = { ...dite, stav: 'publikovano' }; }
      prepisOdkazyPoPresunu(c => c.stranka.id !== rodic.id ? null
        : c.druh === 'zapis' ? (k.mapa[c.zapis] ? cilStranky(dite, k.mapa[c.zapis]) : null)
        : c.cast === zalozka ? cilStranky(dite) : null);
      await smazZapisy(rodic.id, k.stare);
      const ted = strankyVseRef.current.find(s => s.id === rodic.id) || rodic;
      await ulozStranku({ ...ted, aliasy: ted.aliasy.filter(a => a !== dite.slug), log: { ...ted.log, zalozky: ted.log.zalozky.filter(z => z !== zalozka) } });
    } catch (e) { throw chybaPresunu(e); }
    goStranka(dite.slug);
  };
  const rodicLogu = otevrenaStranka && otevrenaStranka.log && otevrenaStranka.log.z ? strankyVse.find(s => s.id === otevrenaStranka.log.z && s.log && s.id !== logId) || null : null;
  const vratLog = async () => {
    if (!FIREBASE_ON || !fbDb || !user || !logId || !rodicLogu) throw new Error(T('Nejdřív se přihlas jako správce.'));
    const dite = otevrenaStranka, rodic = rodicLogu, zalozka = cistaZalozka(dite.nazev);
    const nova = rodic.log.zalozky.indexOf(zalozka) === -1;
    if (nova && rodic.log.zalozky.length >= LOG_ZALOZEK_MAX) throw new Error(T('Log může mít nejvýš 12 záložek.'));
    try {
      const k = await zkopirujZapisy(dite.id, rodic.id, () => true, zalozka);
      await ulozStranku({ ...rodic, aliasy: [dite.slug].concat(dite.aliasy, rodic.aliasy).filter((a, i, l) => a !== rodic.slug && l.indexOf(a) === i), log: { ...rodic.log, zalozky: nova ? rodic.log.zalozky.concat([zalozka]) : rodic.log.zalozky } });
      prepisOdkazyPoPresunu(c => c.stranka.id !== dite.id ? null
        : c.druh === 'zapis' && k.mapa[c.zapis] ? cilStranky(rodic, k.mapa[c.zapis]) : Object.assign(cilStranky(rodic), { cast: zalozka }));
      // Now and Links that write into this Log go on with the other one; Logs made from its tabs belong there too
      for (const s of strankyVse) {
        if (s.now && s.now.log === dite.id) await ulozStranku({ ...s, now: { ...s.now, log: rodic.id } });
        else if (s.links && s.links.log === dite.id) await ulozStranku({ ...s, links: { ...s.links, log: rodic.id } });
        else if (s.log && s.log.z === dite.id) await ulozStranku({ ...s, log: { ...s.log, z: rodic.id } });
      }
      await smazStrankuNatrvalo(dite);
    } catch (e) { throw chybaPresunu(e); }
    goStranka(rodic.slug);
  };
  // Published Logs made from the tabs of the open one. A shared link to a note or a tab that moved finds them too.
  const logyZeZalozek = logId ? stranky.filter(s => s.log && s.log.z === logId).sort(podlePoradi) : [];
  const najdiPresunute = async hash => {
    const z = HASH_ZAPISU.exec(hash || '');
    let cil = null;
    if (z) { for (const s of logyZeZalozek) { const d = await fbDb.collection(LOG_ZAPISY_COL(s.id)).doc(z[1]).get().catch(() => null); if (d && d.exists) { cil = cilStranky(s, z[1]); break; } } }
    else { let n = ''; try { n = decodeURIComponent(String(hash || '').slice(1)); } catch (e) {} const s = n && logyZeZalozek.find(x => x.nazev === n); if (s) cil = cilStranky(s); }
    if (!cil || location.hash !== hash) return;
    history.replaceState(null, '', adresaCile(cil));
    setCesta('/' + cil.stranka.slug);
  };
  const ukazLogTady = (id, ano) => {
    const s = stranky.find(x => x.id === id);
    if (!s || !s.log) return Promise.resolve();
    const log = { ...s.log }; if (ano) delete log.tise; else log.tise = true;
    return ulozStranku({ ...s, log: log });
  };

  // Patičku vykresluje inline skript v index.html (visí pod všemi pohledy).
  // Odkazy na stránky do ní doplníme podle toho, co má správce zapnuté.
  // me768: the journal's name in the footer leads to its published Me, otherwise home
  const meVPaticce = DENIK === 'blog' ? null : stranky.find(s => s.me && !s.odkaz && s.stav !== 'koncept') || null;
  const paticka = strankyVPaticce.map(s => s.nazev + '|' + s.slug + '|' + (s.odkaz || '')).join(',') + '|' + jazyk + '|' + (user ? 1 : 0) + '|' + (meVPaticce ? meVPaticce.slug : '');
  useEffect(() => {
    const vykresli = () => {
      const autor = document.getElementById('mym-footer-autor');
      if (autor && DENIK !== 'blog') {
        if (!autor.dataset.hotovo) {
          autor.dataset.hotovo = '1';
          autor.addEventListener('click', ev => {
            if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button) return;
            ev.preventDefault();
            // through popstate, so the handler never holds an old render (it is added once)
            history.pushState(null, '', adresaDeniku('/' + (autor.dataset.slug || '')));
            window.dispatchEvent(new PopStateEvent('popstate'));
            window.scrollTo(0, 0);
          });
        }
        autor.dataset.slug = meVPaticce ? meVPaticce.slug : '';
        autor.href = adresaDeniku('/' + (meVPaticce ? meVPaticce.slug : ''));
      }
      const misto = document.getElementById('mym-footer-stranky');
      if (!misto) return;
      misto.textContent = '';
      strankyVPaticce.forEach((st, i) => {
        if (i) misto.appendChild(document.createTextNode(' \u00b7 '));
        const a = document.createElement('a');
        a.href = adresaDeniku('/' + st.slug);
        a.textContent = st.nazev;
        a.style.cssText = 'color:inherit;text-decoration:underline;text-underline-offset:2px;';
        if (st.odkaz) {
          a.href = st.odkaz; // statická stránka, otevře se normálně
        } else {
          a.addEventListener('click', ev => {
            if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button) return;
            ev.preventDefault();
            goStranka(st.slug);
          });
        }
        misto.appendChild(a);
      });
      // Přihlášení správce je tichý odkaz až v patičce. Návštěvníkovi v hlavičce
      // nepřekáží a správce ho najde. Po přihlášení zmizí (Odhlásit je v nabídce).
      const stare = document.getElementById('mym-footer-prihlasit');
      if (stare) stare.remove();
      const pata = document.getElementById('mym-footer');
      // me87: nahlášení obsahu. Odkaz vede na formulář služby a nese adresu,
      // na které návštěvník právě je (počítá se až při kliknutí, deník adresu mění bez načtení).
      const stareN = document.getElementById('mym-footer-nahlasit');
      if (stareN) stareN.remove();
      // me568: visible link to the journal's RSS feed (the Worker serves /feed.xml)
      const stareR = document.getElementById('mym-footer-rss');
      if (stareR) stareR.remove();
      if (pata && FIREBASE_ON && DENIK !== 'blog') {
        const r = document.createElement('span');
        r.id = 'mym-footer-rss';
        r.appendChild(document.createTextNode(' \u00a0\u00b7\u00a0 '));
        const ra = document.createElement('a');
        ra.href = '/feed.xml';
        ra.type = 'application/rss+xml';
        ra.textContent = 'RSS';
        ra.title = T('Odebírat deník ve čtečce RSS');
        ra.style.cssText = 'color:inherit;text-decoration:underline;text-underline-offset:2px;';
        r.appendChild(ra);
        pata.appendChild(r);
      }
      // me276: blog služby má patičku nothings.me s vlastním odkazem „report“
      if (pata && DENIK !== 'blog') {
        const n = document.createElement('span');
        n.id = 'mym-footer-nahlasit';
        n.appendChild(document.createTextNode(' \u00a0\u00b7\u00a0 '));
        const o = document.createElement('a');
        const adresaHlaseni = () => 'https://nothings.me/report?u=' + encodeURIComponent(String(window.location.href).replace(/#(nt|muj)=.*$/, '').slice(0, 500));
        o.href = adresaHlaseni();
        o.rel = 'nofollow';
        o.textContent = T('Nahlásit');
        o.title = T('Nahlásit obsah tohoto deníku');
        o.style.cssText = 'color:inherit;text-decoration:underline;text-underline-offset:2px;';
        ['pointerdown', 'focus', 'click'].forEach(u => o.addEventListener(u, () => { o.href = adresaHlaseni(); }));
        n.appendChild(o);
        pata.appendChild(n);
      }
      // me362: blog služby má patičku jako stránky nothings.me, tedy bez Přihlásit. Správce blogu
      // má Přihlásit v hlavičce (značka po prvním přihlášení), na novém zařízení adresou #prihlasit.
      if (pata && FIREBASE_ON && !user && DENIK !== 'blog') {
        const p = document.createElement('span');
        p.id = 'mym-footer-prihlasit';
        p.appendChild(document.createTextNode(' \u00a0\u00b7\u00a0 '));
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = T('Přihlásit');
        b.title = T('Přihlásit jako správce');
        b.style.cssText = 'font:inherit;color:inherit;background:none;border:0;padding:.35rem .15rem;margin:-.35rem 0;cursor:pointer;text-decoration:underline;text-underline-offset:2px;';
        b.addEventListener('pointerenter', () => pripravPrihlaseni());
        b.addEventListener('focus', () => pripravPrihlaseni());
        b.addEventListener('click', () => signIn());
        p.appendChild(b);
        (document.getElementById('mym-footer-cil') || pata).appendChild(p);
      }
      // me768: the quiet word nothings stays the last thing in the footer
      const znacka = document.getElementById('mym-footer-znacka');
      if (pata && znacka) pata.appendChild(znacka);
    };
    vykresli();
    const t = setTimeout(vykresli, 0);
    return () => clearTimeout(t);
  }, [paticka]);

  const najdiStranku = cesta => {
    if (!cesta) return null;
    const hledany = cleanPageSlug(String(cesta).replace(/^\/+|\/+$/g, ''));
    if (!hledany) return null;
    return strankyVse.find(s => s.slug === hledany)
      || strankyVse.find(s => s.aliasy.indexOf(hledany) !== -1)
      || null;
  };

  const obsazeneSlugy = krome => {
    const set = {};
    [].concat(stranky, koncepty, strankyKos).forEach(s => {
      if (s.id === krome) return;
      set[s.slug] = true;
      s.aliasy.forEach(a => { set[a] = true; });
    });
    return set;
  };

  // Ověření adresy: prázdná ne, rezervovaná ne, obsazená ne.
  const zkontrolujSlug = (slug, kromeId) => {
    const cisty = cleanPageSlug(slug);
    if (!cisty) return { ok: false, chyba: T('Napiš prosím adresu stránky, například „odkazy“.') };
    if (jeRezervovanySlug(cisty)) return { ok: false, chyba: T('Tato adresa je vyhrazená pro appku. Zvol prosím jinou.') };
    if (obsazeneSlugy(kromeId)[cisty]) return { ok: false, chyba: T('Tuhle adresu už jiná stránka používá.') };
    return { ok: true, slug: cisty };
  };

  const kolekceStavu = stav => stav === 'kos' ? strankyKosCol() : stav === 'koncept' ? konceptyCol() : strankyCol();

  // Uložení stránky. Když se mění stav (koncept ↔ publikováno ↔ koš), zapíšeme
  // nejdřív do cílové kolekce a teprve pak smažeme ze zdrojové – kdyby druhý
  // krok selhal, stránka existuje dvakrát, ale neztratí se.
  const ulozStranku = async (stranka, novyStav) => {
    if (!FIREBASE_ON || !fbDb) throw new Error(T('Cloud není zapnutý.'));
    if (!user) throw new Error(T('Nejdřív se přihlas jako správce.'));
    const puvodniStav = stranka.stav || 'koncept';
    const cil = novyStav || puvodniStav;
    const kontrola = zkontrolujSlug(stranka.slug, stranka.id);
    if (!kontrola.ok) throw new Error(kontrola.chyba);
    const html = sanitizeRichHtml(stranka.html || '');
    if (html.length > STRANKA_HTML_MAX) throw new Error(T('Obsah stránky je příliš velký. Zkus odebrat část textu nebo obrázků.'));
    const data = strankaKZapisu({ ...stranka, slug: kontrola.slug, html: html });
    if (cil !== puvodniStav) await presunZaznam(kolekceStavu(puvodniStav).doc(stranka.id), kolekceStavu(cil).doc(stranka.id), data);
    else await zapisZaznam(kolekceStavu(cil).doc(stranka.id), data);
    return { ...normalizujStranku(stranka.id, data, cil) };
  };

  // me786: a draft whose address was chosen beforehand (it may still stand among the old addresses of the Log it comes from)
  const zalozStrankuSAdresou = async stranka => {
    const data = strankaKZapisu(stranka);
    await zapisZaznam(konceptyCol().doc(stranka.id), data);
    return normalizujStranku(stranka.id, data, 'koncept');
  };
  // me568: optional name and address (the first-steps list creates an "About" page)
  const novaStranka = async (volby) => {
    const v = volby && typeof volby === 'object' ? volby : {};
    const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const zaklad = {
      id: id, slug: '', aliasy: [], nazev: v.nazev || (v.log ? 'Log' : T('Nová stránka')), html: '',
      seoTitulek: '', seoPopis: '', vMenu: false, vPaticce: false,
      poradi: 100, systemova: '', createdAt: Date.now(), updatedAt: Date.now(), stav: 'koncept'
    };
    if (v.log) zaklad.log = { zalozky: [], uvod: '' }; // me620
    // me664: a new Log or Now goes straight to the menu (shown once published), while the menu has room
    if ((v.log || v.now || v.links || v.me) && strankyVMenu.length < NEJVIC_V_MENU) zaklad.vMenu = true; // me672: Links too; me748: Me too
    // me627: the Now page starts with one group, Focused on
    if (v.now) { zaklad.nazev = 'Now'; zaklad.now = { uvod: '', skupiny: ['Focused on'], log: '' }; }
    // me672: the Links page starts without a group; the owner picks the first one from the suggestions
    if (v.links) { zaklad.nazev = 'Links'; zaklad.links = { uvod: '', skupiny: [], log: '' }; }
    // me748: the Me page starts empty: no photo, no text, no answers
    if (v.me) { zaklad.nazev = 'Me'; zaklad.me = { jmeno: '', text: '', foto: '', skryt: [], email: '', odkazy: [] }; }
    const zakladSlugu = cleanPageSlug(v.slug || '') || (v.log ? 'log' : v.now ? NOW_SLUG : v.links ? LINKS_SLUG : v.me ? ME_SLUG : 'nova-stranka');
    let slug = zakladSlugu;
    let i = 2;
    while (!zkontrolujSlug(slug, id).ok) { slug = zakladSlugu + '-' + i; i++; if (i > 50) break; }
    return ulozStranku({ ...zaklad, slug: slug }, 'koncept');
  };

  /* me707: a link to another site (a second blog, a shop) beside the pages. It is stored as a page without text
     and with `odkaz`, so the order, the menu, the footer and the trash work the same. It has no draft: it is added
     at once, last in the menu, or in the footer when the menu is full. */
  const menuJePlne = krome => verejne.concat(ukazSeznam ? [strankaSeznamu] : [], everythingVidet ? [strankaEverything] : []).filter(s => s.vMenu && s.id !== krome).length >= NEJVIC_V_MENU;
  const novyWeb = async ({ nazev, odkaz }) => {
    const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const plne = menuJePlne(id);
    const posledni = [].concat(stranky, koncepty, ukazSeznam ? [strankaSeznamu] : [], everythingVidet ? [strankaEverything] : []).reduce((m, s) => Math.max(m, s.poradi || 0), 0);
    return ulozStranku({
      id: id, slug: 'site-' + id, aliasy: [], nazev: nazev, html: '', odkaz: odkaz, seoTitulek: '', seoPopis: '',
      vMenu: !plne, vPaticce: plne, poradi: posledni + 10, systemova: '', createdAt: Date.now(), updatedAt: Date.now(), stav: 'publikovano'
    }, 'publikovano');
  };

  const doKoseStranku = stranka => ulozStranku({ ...stranka, domov: false }, 'kos'); // me763: the home goes back to the wall
  const obnovStranku = stranka => !stranka.odkaz ? ulozStranku(stranka, 'koncept')
    : ulozStranku(stranka.vMenu && menuJePlne(stranka.id) ? { ...stranka, vMenu: false, vPaticce: true } : stranka, 'publikovano'); // me707: no draft for a link
  const smazStrankuNatrvalo = async stranka => {
    if (!user || !fbDb) return;
    await smazStranku(DENIK_DATA.replace(/\/$/, ''), stranka.id); // me550: s ubráním počtu stránek
  };

  /* ---------- kolekce (alba) ---------- */
  // me218: text na kartách fotek (false = schovaný uvnitř, jen fotka a značka; true = nadpis a začátek textu pod fotkou)
  const [kartyText, setKartyText] = useState(false);
  // me516: seznam stránek (jmeno.nothings.me/pages). Vše v meta.strankySeznam:
  // { zapnuto, uvod, nazev, vMenu, vPaticce, poradi, skupiny: { idStranky: 'název skupiny' } }.
  // Skupiny jsou v meta, protože pravidla u stránek povolují jen dané údaje. Prázdný název = bez skupiny.
  const saveSeznam = patch => {
    const puvodni = seznamMeta;
    const novy = { ...seznamMeta, ...patch, skupiny: { ...(seznamMeta.skupiny || {}), ...(patch.skupiny || {}) }, naSeznamu: { ...(seznamMeta.naSeznamu || {}), ...(patch.naSeznamu || {}) } };
    setSeznamMeta(novy);
    if (!(FIREBASE_ON && fbDb && user)) return Promise.resolve();
    return journalCol().doc(CREDO_META_ID).set({ meta: true, strankySeznam: novy, updatedAt: Date.now() }, { merge: true })
      .catch(() => { setSeznamMeta(puvodni); throw new Error(T('Uložení se nepodařilo.')); });
  };
  // me526: přejmenování skupiny stránek. Skupina je jen název u stránek, proto se přepíše u všech, které ho mají.
  const prejmenujSkupinu = (stary, novy) => {
    const cisty = String(novy || '').replace(/\s+/g, ' ').trim().slice(0, SKUPINA_MAX);
    if (!cisty || cisty === stary) return Promise.resolve();
    const sk = seznamMeta.skupiny || {};
    const patch = {};
    Object.keys(sk).forEach(id => { if (sk[id] === stary) patch[id] = cisty; });
    return Object.keys(patch).length ? saveSeznam({ skupiny: patch }) : Promise.resolve();
  };
  /* me640: průvodce nothings (Features uvnitř deníku majitele). Stav v meta.pruvodce:
     { vypnuto: true|false, <tema>: 'YYYY-MM-DD' kdy ho majitel naposledy viděl }. Záloha v localStorage,
     kdyby zápis do meta neprošel (např. než se zveřejní pravidla). */
  const PRUVODCE_KLIC = 'nothings-pruvodce-' + DENIK;
  const [pruvodceStav, setPruvodceStav] = useState(() => { try { return JSON.parse(localStorage.getItem(PRUVODCE_KLIC) || '{}') || {}; } catch (e) { return {}; } });
  const savePruvodce = patch => {
    const novy = { ...pruvodceStav, ...patch };
    setPruvodceStav(novy);
    try { localStorage.setItem(PRUVODCE_KLIC, JSON.stringify(novy)); } catch (e) {}
    if (FIREBASE_ON && fbDb && user) journalCol().doc(CREDO_META_ID).set({ meta: true, pruvodce: novy, updatedAt: Date.now() }, { merge: true })
      .catch(e => console.warn('me640 průvodce', e));
  };
  const saveKartyText = v => {
    const puvodni = kartyText;
    setKartyText(v);
    if (FIREBASE_ON && fbDb && user) journalCol().doc(CREDO_META_ID).set({ meta: true, kartyText: v, updatedAt: Date.now() }, { merge: true })
      .catch(() => { setKartyText(puvodni); alert(T('Změna se nepovedla. Zkus to prosím znovu.')); });
  };
  /* me779: the fonts of the headings and of the text (meta.pismoNadpisu, meta.pismoTextu), see window.ntPisma in app.html.
     pismaZnama: a page waits with its words until the choice is known, so that no letters change under the reader's eyes. */
  const cistaPisma = m => ({
    nadpisy: m && (m.pismoNadpisu === 'satoshi' || m.pismoNadpisu === 'mono') ? m.pismoNadpisu : 'spectral',
    text: m && (m.pismoTextu === 'spectral' || m.pismoTextu === 'mono') ? m.pismoTextu : 'satoshi'
  });
  const [pisma, setPisma] = useState(() => cistaPisma(null));
  const [pismaZnama, setPismaZnama] = useState(() => !FIREBASE_ON || !window.ntPisma || window.ntPisma.minule || DENIK === 'blog');
  useEffect(() => {
    if (pismaZnama) return;
    const ano = () => setPismaZnama(true);
    if (window.ntPisma.znama) window.ntPisma.znama.then(ano);
    const t = setTimeout(ano, 2500); // never keep the page empty because of a font
    return () => clearTimeout(t);
  }, []);
  const pismaZMeta = m => {
    setPisma(cistaPisma(m));
    if (window.ntPisma) window.ntPisma.nastav(m).then(() => setPismaZnama(true));
  };
  const savePisma = patch => {
    const puvodni = pisma, nova = { ...pisma, ...patch };
    const doMeta = p => ({ pismoNadpisu: p.nadpisy, pismoTextu: p.text });
    pismaZMeta(doMeta(nova));
    if (FIREBASE_ON && fbDb && user) journalCol().doc(CREDO_META_ID).set({ meta: true, ...doMeta(nova), updatedAt: Date.now() }, { merge: true })
      .catch(() => { pismaZMeta(doMeta(puvodni)); alert(T('Změna se nepovedla. Zkus to prosím znovu.')); });
  };
  // me599: which posts go to the shared feed (nothings.me front page and Journals).
  // sdileno = the journal is shown there at all (document sdilene/<name>), read once for the owner.
  // feedVyber (meta) = only posts the owner picked (entry field naNothings: true), otherwise all posts.
  const [sdileno, setSdileno] = useState(null);
  const [feedVyber, setFeedVyber] = useState(false);
  useEffect(() => {
    if (!FIREBASE_ON || !fbDb || !user || !DENIK) { setSdileno(null); return; }
    let zije = true;
    fbDb.doc('sdilene/' + DENIK).get().then(d => { if (zije) setSdileno(d.exists); }).catch(() => {});
    return () => { zije = false; };
  }, [user]);
  const saveFeedVyber = v => {
    const puvodni = feedVyber;
    setFeedVyber(v);
    if (FIREBASE_ON && fbDb && user) journalCol().doc(CREDO_META_ID).set({ meta: true, feedVyber: v, updatedAt: Date.now() }, { merge: true })
      .catch(() => { setFeedVyber(puvodni); alert(T('Změna se nepovedla. Zkus to prosím znovu.')); });
  };
  const [collections, setCollections] = useState(() => {
    try {
      const v = localStorage.getItem(COLLECTIONS_KEY);
      if (v) return JSON.parse(v) || [];
      // fallback: kolekce ze starého úložiště (teuxdeux-data-v3)
      const old = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return Array.isArray(old.collections) ? old.collections : [];
    } catch (e) { return []; }
  });
  // me790: Me also shows the newest photos from the wall. Everything waits for the posts, so the page does not jump when they come.
  const fotkyMe = React.useMemo(() => meId ? fotkyZeZdi(journal, collections) : [], [meId, journal, collections]);
  const castiMe = jSync === 'load' ? {} : { ...slozeneMe, wall: { slug: domovska ? ZED_SLUG : '', fotky: fotkyMe } };
  // the wall is up on the page already, so the bottom does not lead there a second time
  const zedNaMe = !!meId && ((otevrenaStranka.me.skryt || []).indexOf('wall') < 0) && (jSync === 'load' || fotkyMe.length > 0);
  const collectionsRef = useRef(collections);
  collectionsRef.current = collections;
  useEffect(() => {
    try { localStorage.setItem(COLLECTIONS_KEY, JSON.stringify(collections)); } catch (e) {}
  }, [collections]);
  const saveCollections = cols => {
    setCollections(cols);
    if (FIREBASE_ON && fbDb && user) journalCol().doc(CREDO_META_ID).set({ meta: true, collections: cols, updatedAt: Date.now() }, { merge: true }).catch(() => {});
  };
  // po přihlášení správce nahraj lokální kolekce do cloudu (aby je viděla i veřejnost);
  // nejvýš jednou za relaci a jen když to už neudělal posluchač meta dokumentu
  useEffect(() => {
    if (!FIREBASE_ON || !fbDb || !user) return;
    const cols = collectionsRef.current || [];
    if (!cols.length || healedRef.current.has('__meta_collections')) return;
    healedRef.current.add('__meta_collections');
    if (autoOpAllowed()) journalCol().doc(CREDO_META_ID).set({ meta: true, collections: cols, updatedAt: Date.now() }, { merge: true }).catch(() => {});
  }, [user]);

  /* ---------- jednorázová optimalizace: malé náhledy karet do Storage ---------- */
  // tichy = true: automatický běh na pozadí. Na nic se neptá, nic nehlásí
  // a v jednom běhu udělá jen pár náhledů, ať nezdržuje práci s deníkem.
  const genThumbsBezi = useRef(false);
  const genThumbs = async tichy => {
    tichy = tichy === true;
    if (genThumbsBezi.current) return;
    genThumbsBezi.current = true;
    try { await genThumbsJadro(tichy); } finally { genThumbsBezi.current = false; }
  };
  const genThumbsJadro = async tichy => {
    await zajistiAuth();
    if (!FIREBASE_ON || !fbAuth || !fbAuth.currentUser) { if (!tichy) alert(T('Nejdřív se přihlas jako správce.')); return; }
    if (!(await zajistiStorage())) { if (!tichy) alert(T('Nejdřív se přihlas jako správce.')); return; }
    const thumbSrc = (u, w) => 'https://wsrv.nl/?url=' + encodeURIComponent(u) + '&w=' + (w || 600) + '&q=78&output=jpg&we';
    const work = [];
    (journal || []).forEach(e => {
      if (e.deleted || e.thumb) return;
      const div = rozeberHtml(e.notes || '');
      // me608: ze snímku stránky (mshots) se zmenšenina nedělá, mohl by to být zástupný obrázek
      const im = Array.from(div.querySelectorAll('img')).find(x => /^https?:/i.test(x.getAttribute('src') || '') && !/lc-fav|s2\/favicons/i.test(x.outerHTML) && !/\/mshots\//.test(x.getAttribute('src') || ''));
      if (im) work.push({ e: e, src: im.getAttribute('src') });
    });
    if (!work.length) { if (!tichy) alert(T('Náhledy jsou hotové – není co generovat.')); return; }
    if (!tichy && !window.confirm(T('Vytvořit ') + work.length + T(' náhledů pro rychlé načítání? Nech okno otevřené, může to chvíli trvat.'))) return;
    let done = 0, failed = 0;
    for (const w of (tichy ? work.slice(0, AUTO_NAHLEDU) : work)) {
      try {
        const blob = await (await fetch(thumbSrc(w.src, 600))).blob();
        if (!blob || blob.size < 200) throw new Error(T('prázdný náhled'));
        // i náhled je soubor v úložišti, takže si nejdřív rezervuje místo (limit fotek)
        const jmenoNahledu = jmenoFotky('thumb_');
        await rezervujFotku(jmenoNahledu);
        const ref = fbStorage.ref().child('u/' + (await uidFotek()) + '/' + jmenoNahledu);
        await ref.put(blob, ULOZISTE_META);
        const url = await ref.getDownloadURL();
        // me160: zmenšenina patří k obrázku, ze kterého vznikla. Když se mezitím příspěvek změnil
        // (třeba vlastní obrázek odkazu místo rozpracovaného snímku), nepřipojí se, a hlavně se
        // nezapíše stará verze příspěvku přes novou.
        const nyni = (journalRef.current || []).find(x => x.id === w.e.id);
        if (!nyni || (nyni.notes || '') !== (w.e.notes || '') || nyni.deleted) { done++; continue; }
        upsertJournal({ ...nyni, thumb: url });
        done++;
      } catch (err) {
        failed++;
        // automatický běh: po první chybě (limit fotek, výpadek) to pro tuhle návštěvu vzdá
        if (tichy) break;
      }
    }
    if (!tichy) alert(T('Náhledy hotové: ') + done + (failed ? (', nepovedlo se ' + failed) : '') + T('. Galerie se teď načte rychleji.'));
  };
  /* Automatická optimalizace: majiteli se náhledy dělají samy na pozadí, pár
     kusů chvíli po otevření deníku a znovu po přidání záznamu. Tlačítko
     „Optimalizovat fotografie" zůstává pro případ, že to chce někdo hned celé.
     nothings.me: náhled se počítá do limitu fotek, proto se bez předplatného
     (skrytý strop 200 nebo 300) samy nedělají; začnou až s předplatným. */
  const AUTO_NAHLEDU = 12;
  const pocetZaznamu = (journal || []).length;
  useEffect(() => {
    if (!user || !FIREBASE_ON || !pocetZaznamu) return;
    const t = setTimeout(() => {
      const smi = typeof stavUctu === 'function' ? stavUctu().then(s => !!s && s.stav === 'placeno').catch(() => false) : Promise.resolve(true);
      smi.then(ano => { if (ano && cloudReadyRef.current) genThumbs(true); });
    }, 9000);
    return () => clearTimeout(t);
  }, [user, pocetZaznamu]);

  /* ---------- uložení + cloud sync záznamů ----------
     Každý záznam = samostatný dokument v kolekci GALLERY_COL.
     Mazání je „měkké" (deleted: true), ať se spolehlivě propaguje mezi zařízeními. */
  useEffect(() => {
    if (!cloudReadyRef.current) return;
    // Prázdná cloudová kolekce nesmí zničit jedinou existující místní zálohu.
    if (localBackupProtectedRef.current && journal.length === 0) return;
    try { localStorage.setItem(JOURNAL_KEY, JSON.stringify(journal)); } catch (e) {}
  }, [journal]);
  const journalCol = () => fbDb.collection(GALLERY_COL);
  // Koš má vlastní kolekci, do které smí jen správce. Dřív ležely smazané
  // záznamy ve stejné kolekci s příznakem deleted:true — a veřejný dotaz na
  // celou kolekci je vrátil, protože pravidla podle OBSAHU dokumentu se u
  // dotazu na kolekci neuplatní. Oddělením je koš nedostupný z principu.
  const kosCol = () => fbDb.collection(KOS_COL);
  const kosRef = useRef({}); // {id: záznam} – obsah koše z cloudu
  // me184: koncepty. Rozepsaný záznam leží ve vlastní kolekci, kterou čte jen vlastník,
  // takže ho návštěvník nedostane ani dotazem. Zveřejnění = přesun do hlavní kolekce.
  const konceptyZaznamuCol = () => fbDb.collection(KONCEPTY_COL);
  const konceptyRef = useRef({});
  const kamZaznam = e => (e && e.koncept ? konceptyZaznamuCol() : journalCol());

  // me654: co z místní zálohy jde nabídnout k obnově: nesmazané a jen to, co neleží v konceptech ani v koši
  const obnovitelne = () => (recoveryPoolRef.current || []).filter(e => e && e.id && !e.deleted && !e.purged && !e.koncept && !(konceptyRef.current || {})[e.id] && !(kosRef.current || {})[e.id] && !purgedRef.current.has(e.id));
  const recoverJournalBackup = async () => {
    if (!user || !fbDb) { alert(T('Nejdřív se přihlas jako správce.')); return; }
    const recoverable = obnovitelne();
    if (!recoverable.length) { alert(T('V tomto prohlížeči ani ve staré kolekci nebyla nalezena použitelná záloha.')); return; }
    if (!window.confirm(T('Obnovit ze zálohy v tomto prohlížeči {n} příspěvků? Obnoví se jen nesmazané a bez tohoto potvrzení se nic nestane.').replace('{n}', recoverable.length))) return;
    try {
      // po jednom: nový záznam smí vzniknout jen jedním zápisem spolu s počítadlem
      for (const raw of recoverable) {
        const safe = sanitizeJournalEntry({ ...raw, deleted: false, recoveredAt: Date.now(), updatedAt: raw.updatedAt || Date.now() });
        await zapisZaznam(journalCol().doc(safe.id), safe, { merge: true });
      }
      localBackupProtectedRef.current = false;
      setRecoveryCount(0);
      setJSync('ok');
      alert(T('Záloha je obnovená.'));
    } catch (err) {
      setJSync('error');
      setJSyncErr(err && (err.code || err.message) || 'obnova selhala');
      alert(T('Obnova se nepodařila: ') + (err && (err.code || err.message) || T('neznámá chyba')));
    }
  };
  // ——— Záloha ke stažení ———
  const _stahni = (blob, jmeno) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = jmeno;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  };
  // me144: Záloha je jeden ZIP se vším: texty, fotky jako soubory, stránky deníku,
  // HTML k přečtení bez internetu a backup.json pro budoucí obnovu. Dřív se stáhl
  // jen JSON s odkazy a fotky se nabízely v druhém kroku, který na *.nothings.me
  // tiše selhal (úložiště nepovolovalo stahování z těch adres) a stránky chyběly úplně.
  // Firestore vlastní zálohy nedělá, tohle je jediná kopie mimo Google.
  const zalohaBezi = useRef(false);
  const downloadBackup = async () => {
    if (zalohaBezi.current) return null;
    zalohaBezi.current = true;
    const stav = document.createElement('div');
    stav.className = 'mym-toast';
    stav.style.zIndex = 999;
    stav.setAttribute('role', 'status');
    document.body.appendChild(stav);
    const ukaz = t => { stav.textContent = t; };
    try {
      ukaz(T('Připravuji zálohu…'));
      const zaznamy = (journalRef.current || []).map(e => ({ ...e }));
      const vsechnyStranky = [].concat(stranky || [], koncepty || []).map(s => ({ ...s }));
      // adresy všech fotek: náhledy, fotky v textu záznamů a ve stránkách
      const adresy = [];
      const pridej = u => { if (u && adresy.indexOf(u) === -1) adresy.push(u); };
      zaznamy.forEach(e => {
        _zAdresyFotek((e.notes || '') + ' ' + (e.thumb || '') + ' ' + (e.photo || '') + ' ' + (e.cover || '') + ' ' + ((e.article && e.article.image) || '')).forEach(pridej);
      });
      vsechnyStranky.forEach(s => _zAdresyFotek((s.html || '') + ' ' + ((s.me && s.me.foto) || '') + ' ' + ((s.now && s.now.fotky) || []).map(f => f.url).join(' ')).forEach(pridej)); // me748: the photo of the Me page too; me751: the photos on Now

      // fotky: po šesti najednou, každá se jménem souboru ze své adresy
      const soubory = [];
      const mistni = {};            // adresa → photos/jmeno.jpg
      const nestazene = [];
      const pouzita = {};
      let hotovo = 0;
      const jednu = async url => {
        try {
          const r = await fetch(url);
          if (!r.ok) throw new Error(String(r.status));
          const buf = new Uint8Array(await (await r.blob()).arrayBuffer());
          let jmeno = decodeURIComponent((url.split('/o/')[1] || url).split('?')[0]).split('/').pop().replace(/[^\w.-]+/g, '_') || 'photo';
          if (!/\.[a-z0-9]{2,5}$/i.test(jmeno)) jmeno += '.jpg';
          while (pouzita[jmeno]) jmeno = jmeno.replace(/(\.[^.]+)$/, '_2$1');
          pouzita[jmeno] = 1;
          soubory.push({ jmeno: 'photos/' + jmeno, data: buf });
          mistni[url] = 'photos/' + jmeno;
        } catch (e) {
          nestazene.push(url);
        }
        hotovo++;
        ukaz(T('Stahuji fotky… ') + hotovo + ' / ' + adresy.length);
      };
      const fronta = adresy.slice();
      await Promise.all(Array.from({ length: 6 }, async () => { while (fronta.length) await jednu(fronta.shift()); }));

      ukaz(T('Balím ZIP…'));
      // v HTML nahradí adresy fotek místními soubory (adresa bývá v atributu i s &amp;)
      const prepis = (html, predpona) => {
        let h = typeof sanitizeRichHtml === 'function' ? sanitizeRichHtml(html || '') : String(html || '');
        Object.keys(mistni).forEach(u => {
          const cil = predpona + mistni[u];
          h = h.split(u.replace(/&/g, '&amp;')).join(cil).split(u).join(cil);
        });
        // me580: odkazy na vlastní příspěvky a stránky vedou v záloze na místní soubory,
        // takže „viz loňské léto“ funguje i bez internetu
        return h.replace(/<a\b[^>]*>/gi, znacka => {
          const m = znacka.match(/\shref=(["'])([^"']*)\1/i);
          const cil = m && mistniOdkaz(m[2]);
          if (!cil) return znacka;
          // místní stránka zálohy se otevře ve stejném okně, jako na webu
          return znacka.replace(m[0], ' href="' + predpona + cil + '"').replace(/\s(target|rel)=(["'])[^"']*\2/gi, '');
        });
      };
      // me580: který odkaz míří do tohoto deníku a na jaký soubor v záloze
      const mojeHosty = [location.host, typeof HOST_DENIKU === 'string' ? HOST_DENIKU : '', DENIK ? DENIK + '.nothings.me' : '']
        .filter(Boolean).map(x => String(x).toLowerCase().replace(/^www\./, ''));
      const mistniOdkaz = href => {
        const surovy = String(href || '').replace(/&amp;/g, '&').trim();
        if (!surovy || /^(mailto|tel|javascript|data):/i.test(surovy)) return '';
        let u;
        try { u = new URL(surovy, location.href); } catch (e) { return ''; }
        if (!/^https?:$/.test(u.protocol)) return '';
        const host = u.host.toLowerCase().replace(/^www\./, '');
        let cesta = u.pathname || '/';
        if (host === 'nothings.me' && DENIK && (cesta === '/' + DENIK || cesta.indexOf('/' + DENIK + '/') === 0)) cesta = cesta.slice(DENIK.length + 1) || '/';
        else if (mojeHosty.indexOf(host) === -1) return '';
        else if (DENIK_ZAKLAD && (cesta === DENIK_ZAKLAD || cesta.indexOf(DENIK_ZAKLAD + '/') === 0)) cesta = cesta.slice(DENIK_ZAKLAD.length) || '/';
        const hash = (u.hash.match(/^#journal\/([^/?#]+)/) || [])[1];
        if (hash && souborZaznamu[decodeURIComponent(hash)]) return souborZaznamu[decodeURIComponent(hash)];
        let slug = '';
        try { slug = decodeURIComponent(cesta).replace(/^\/+|\/+$/g, '').toLowerCase(); } catch (e) { return ''; }
        if (!slug) return u.hash && !hash ? '' : 'index.html';
        return slugNaSoubor[slug] || '';
      };
      const slugNaSoubor = {};
      const obrazek = (u, predpona) => u ? (mistni[u.replace(/&amp;/g, '&')] ? predpona + mistni[u.replace(/&amp;/g, '&')] : u) : '';
      const nazevDeniku = (typeof HOST_DENIKU === 'string' && HOST_DENIKU) || (typeof DENIK === 'string' && DENIK) || 'nothings';
      const datum = d => { try { return d ? new Date(d + (String(d).length === 10 ? 'T12:00:00' : '')).toLocaleDateString(jazykAktualni() === 'en' ? 'en-GB' : 'cs-CZ', { day: 'numeric', month: 'long', year: 'numeric' }) : ''; } catch (e) { return String(d || ''); } };

      // me327: zápisy „What changed“ (me580: načtou se před záznamy kvůli odkazům; načtou se zvlášť, na stránce deníku nemusí být otevřené)
      // záznamy: nejnovější nahoře, koš zvlášť
      const kZobrazeni = zaznamy.filter(e => !e.deleted).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (b.createdAt || 0) - (a.createdAt || 0));
      const vKosi = zaznamy.filter(e => e.deleted);
      const souborZaznamu = {};
      const obsazene = {};
      kZobrazeni.concat(vKosi).forEach(e => {
        let j = _zJmeno((e.date || '') + '-' + (e.slug || e.title || ''), String(e.id || 'zaznam'));
        while (obsazene[j]) j += '-2';
        obsazene[j] = 1;
        souborZaznamu[e.id] = 'posts/' + j + '.html';
        if (e.slug && !slugNaSoubor[String(e.slug).toLowerCase()]) slugNaSoubor[String(e.slug).toLowerCase()] = souborZaznamu[e.id];
      });
      // me580: jména souborů stránek dopředu, aby na ně šlo odkázat i z příspěvků
      const souborStranky = {};
      const obsazeneStr = {};
      vsechnyStranky.forEach(s => {
        let j = _zJmeno(s.slug || s.nazev, String(s.id || 'stranka'));
        while (obsazeneStr[j]) j += '-2';
        obsazeneStr[j] = 1;
        souborStranky[s.id] = 'pages/' + j + '.html';
        if (s.slug && !slugNaSoubor[String(s.slug).toLowerCase()]) slugNaSoubor[String(s.slug).toLowerCase()] = souborStranky[s.id];
      });
      const htmlZaznamu = e => {
        const titulek = e.title || T('Bez názvu');
        const casti = ['<a class="zpet" href="../index.html">← ' + _zEsc(nazevDeniku) + '</a>',
          '<p class="meta">' + _zEsc(datum(e.date)) + (e.deleted ? ' · ' + _zEsc(T('v koši')) : e.koncept ? ' · ' + _zEsc(T('koncept')) : '') + '</p>',
          '<h1>' + _zEsc(titulek) + '</h1>'];
        if (Array.isArray(e.tags) && e.tags.length) casti.push('<p class="meta stitky">' + e.tags.map(t => '<span>#' + _zEsc(t) + '</span>').join('') + '</p>');
        const nahled = obrazek(e.cover || e.photo || '', '../');
        if (nahled && !(e.notes || '').includes(e.cover || e.photo)) casti.push('<div class="obal-fotky"><img src="' + _zEsc(nahled) + '" alt=""></div>');
        if (e.notes) casti.push(prepis(e.notes, '../'));
        if (e.article && (e.article.url || e.article.title)) {
          casti.push('<div class="clanek">' + (e.article.image ? '<img src="' + _zEsc(obrazek(e.article.image, '../')) + '" alt="">' : '') +
            '<p><a href="' + _zEsc(e.article.url || '#') + '">' + _zEsc(e.article.title || e.article.url || '') + '</a></p>' +
            (e.article.html ? prepis(e.article.html, '../') : '') + '</div>');
        }
        return _zStranka(titulek + ' · ' + nazevDeniku, casti.join('\n'), '../style.css');
      };
      kZobrazeni.concat(vKosi).forEach(e => soubory.push({ jmeno: souborZaznamu[e.id], data: new TextEncoder().encode(htmlZaznamu(e)) }));

      // stránky deníku (About a další)
      // me620: u Logu jeho zápisy po dnech (jako What changed), do backup.json zvlášť pod logy
      const zalohaLogu = {};
      const zalohaNow = {}; // me627
      const zalohaLinks = {}; // me672
      const textOdkazu = (text, odkazy) => kusyZmeny(text, odkazy).map(k => {
        if (!k.u) return _zEsc(k.t);
        const mistni = jeOdkazVen(k.u) ? '' : mistniOdkaz(location.origin + (k.u.charAt(0) === '#' ? adresaDeniku('/') + k.u : adresaDeniku(k.u)));
        const href = jeOdkazVen(k.u) ? k.u : (mistni ? '../' + mistni : '');
        return href ? '<a href="' + _zEsc(href) + '">' + _zEsc(k.t) + '</a>' : _zEsc(k.t);
      }).join('').replace(/\n/g, '<br>');
      for (const s of vsechnyStranky) {
        let telo = '<a class="zpet" href="../index.html">← ' + _zEsc(nazevDeniku) + '</a>\n<h1>' + _zEsc(s.nazev) + '</h1>\n' +
          (s.stav === 'koncept' ? '<p class="meta">' + _zEsc(T('koncept')) + '</p>\n' : '') + prepis(s.html, '../');
        if (s.log) {
          let zapisy = [];
          try { zapisy = seradZmeny((await fbDb.collection(LOG_ZAPISY_COL(s.id)).get()).docs.map(zapisLoguZDokumentu)); } catch (e) { zapisy = []; }
          zalohaLogu[s.id] = zapisy;
          if (s.log.uvod) telo += '<p>' + _zEsc(s.log.uvod) + '</p>\n';
          let den = '';
          zapisy.forEach(z => {
            if (z.den !== den) { telo += (den ? '</ul>\n' : '') + '<h2>' + _zEsc(nadpisDne(z.den)) + '</h2>\n<ul>\n'; den = z.den; }
            telo += '<li>' + (z.zalozka ? _zEsc(z.zalozka + ': ') : '') + textOdkazu(z.text, z.odkazy) + '</li>\n';
          });
          if (den) telo += '</ul>\n';
        }
        // me627: the Now page with its groups and lines, in backup.json under nyni
        if (s.now) {
          let rr = [];
          try { rr = (await fbDb.collection(NOW_RADKY_COL(s.id)).get()).docs.map(radekNowZDokumentu).filter(r => r.text); } catch (e) { rr = []; }
          zalohaNow[s.id] = rr.map(r => ({ skupina: r.skupina, text: r.text, odkazy: r.odkazy, od: r.od, poradi: r.poradi }));
          if (s.now.uvod) telo += '<p>' + _zEsc(s.now.uvod) + '</p>\n';
          (s.now.fotky || []).forEach(f => { telo += '<div class="obal-fotky"><img src="' + _zEsc(obrazek(f.url, '../')) + '" alt=""></div>\n'; }); // me751
          (s.now.skupiny || []).forEach(g => {
            const l = rr.filter(r => r.skupina === g).sort((a, b) => a.poradi - b.poradi);
            if (!l.length) return;
            telo += '<h2>' + _zEsc(g) + '</h2>\n<ul>\n' + l.map(r => '<li>' + textOdkazu(r.text, r.odkazy) + ' <span class="meta">(' + _zEsc(jakDlouhoNow(dnuOd(r.od))) + ')</span></li>\n').join('') + '</ul>\n';
          });
        }
        // me672: the Links page with its groups and links, in backup.json under odkazy
        if (s.links) {
          let oo = [];
          try { oo = (await fbDb.collection(LINKS_RADKY_COL(s.id)).get()).docs.map(odkazLinksZDokumentu).filter(o => o.adresa); } catch (e) { oo = []; }
          zalohaLinks[s.id] = oo.map(o => ({ skupina: o.skupina, nazev: o.nazev, adresa: o.adresa, poznamka: o.poznamka, poradi: o.poradi, pridano: o.pridano }));
          if (s.links.uvod) telo += '<p>' + _zEsc(s.links.uvod) + '</p>\n';
          (s.links.skupiny || []).forEach(g => {
            const l = oo.filter(o => o.skupina === g).sort((a, b) => a.poradi - b.poradi);
            if (!l.length) return;
            telo += '<h2>' + _zEsc(g) + '</h2>\n<ul>\n' + l.map(o => '<li><a href="' + _zEsc(o.adresa) + '">' + _zEsc(o.nazev) + '</a>' + (o.poznamka ? '<br>' + _zEsc(o.poznamka) : ' <span class="meta">(' + _zEsc(domenaOdkazu(o.adresa)) + ')</span>') + '</li>\n').join('') + '</ul>\n';
          });
        }
        // me748: the Me page: its text (the photo is collected with the others; the rest comes from Now, Log and Links)
        if (s.me && s.me.jmeno) telo += '<h2>' + _zEsc(s.me.jmeno) + '</h2>\n'; // me790
        if (s.me && s.me.text) telo += '<p>' + cistyTextMe(s.me.text) + '</p>\n';
        if (s.me && (s.me.email || (s.me.odkazy || []).length)) telo += '<p>' + (s.me.email ? ['<a href="mailto:' + _zEsc(s.me.email) + '">' + _zEsc(s.me.email) + '</a>'] : []).concat((s.me.odkazy || []).map(o => '<a href="' + _zEsc(o.adresa) + '">' + _zEsc(o.nazev) + '</a>')).join(' · ') + '</p>\n'; // me762
        if (s.odkaz) telo += '<p><a href="' + _zEsc(s.odkaz) + '">' + _zEsc(s.odkaz) + '</a></p>\n'; // me707
        soubory.push({ jmeno: souborStranky[s.id], data: new TextEncoder().encode(_zStranka(s.nazev + ' · ' + nazevDeniku, telo, '../style.css')) });
      }

      // úvodní stránka zálohy
      const radek = e => {
        const n = obrazek(e.cover || e.photo || '', '');
        return '<li>' + (n ? '<img src="' + _zEsc(n) + '" alt="">' : '') + '<div><a href="' + _zEsc(souborZaznamu[e.id]) + '">' + _zEsc(e.title || T('Bez názvu')) + '</a><div class="meta">' + _zEsc(datum(e.date)) + '</div></div></li>';
      };
      const uvod = ['<p class="meta">' + _zEsc(T('Záloha ze dne ')) + _zEsc(datum(new Date().toISOString().slice(0, 10))) + '</p>',
        '<h1>' + _zEsc(nazevDeniku) + '</h1>',
        credo ? '<p class="credo">' + _zEsc(credo) + '</p>' : '']; // me603: bez autora
      if (vsechnyStranky.length) uvod.push('<h2>' + _zEsc(T('Stránky')) + '</h2><ul class="seznam">' + vsechnyStranky.map(s => '<li><a href="' + _zEsc(souborStranky[s.id]) + '">' + _zEsc(s.nazev) + '</a></li>').join('') + '</ul>');
      uvod.push('<h2>' + _zEsc(T('Záznamy')) + ' (' + kZobrazeni.length + ')</h2><ul class="seznam">' + kZobrazeni.map(radek).join('') + '</ul>');
      if (vKosi.length) uvod.push('<h2>' + _zEsc(T('V koši')) + ' (' + vKosi.length + ')</h2><ul class="seznam">' + vKosi.map(radek).join('') + '</ul>');
      soubory.push({ jmeno: 'index.html', data: new TextEncoder().encode(_zStranka(nazevDeniku, uvod.join('\n'), 'style.css')) });
      soubory.push({ jmeno: 'style.css', data: new TextEncoder().encode(_zStyl) });

      // strojová kopie pro obnovu: všechno, co aplikace zná, a kde leží která fotka
      const data = {
        aplikace: 'nothings',
        verzeZalohy: 3, // me581: anglické názvy souborů (posts/, photos/, pages/, backup.json)
        denik: nazevDeniku,
        vytvoreno: new Date().toISOString(),
        pocty: { zaznamu: kZobrazeni.length, vKosi: vKosi.length, stranek: vsechnyStranky.length, fotek: adresy.length, fotekVZaloze: Object.keys(mistni).length },
        credo: { text: credo, autor: credoAuthor },
        kolekce: collectionsRef.current || [],
        stranky: vsechnyStranky,
        logy: zalohaLogu, // me620: zápisy Logů podle id stránky
        nyni: zalohaNow, // me627: lines of the Now page by page id
        odkazy: zalohaLinks, // me672: links of the Links page by page id
        fotky: adresy.map(u => ({ adresa: u, soubor: mistni[u] || '' })),
        zaznamy: zaznamy
      };
      soubory.push({ jmeno: 'backup.json', data: new TextEncoder().encode(JSON.stringify(data, null, 1)) });
      const precti = [
        T('Záloha deníku ') + nazevDeniku + ' (' + data.vytvoreno.slice(0, 10) + ')',
        '',
        T('index.html: otevři v prohlížeči, je to tvůj deník k přečtení i bez internetu.'),
        T('posts/ a pages/: každý záznam a každá stránka jako samostatná stránka.'),
        T('photos/: všechny fotky jako obyčejné soubory.'),
        T('backup.json: všechno ve strojové podobě, pro obnovu nebo přenos jinam.'),
        '',
        T('Záznamů: ') + data.pocty.zaznamu + T(', v koši: ') + data.pocty.vKosi + T(', stránek: ') + data.pocty.stranek + T(', fotek: ') + data.pocty.fotekVZaloze + ' / ' + data.pocty.fotek
      ];
      if (nestazene.length) precti.push('', T('Tyto fotky se nepodařilo stáhnout, v záloze jsou jen jako odkaz:'), ...nestazene);
      soubory.push({ jmeno: 'README.txt', data: new TextEncoder().encode(precti.join('\n') + '\n') });

      const zip = _makeZip(soubory);
      const stamp = new Date().toISOString().slice(0, 10);
      _stahni(zip, 'nothings-' + _zJmeno(nazevDeniku, 'denik') + '-' + stamp + '.zip');
      const mb = zip.size / 1048576;
      ukaz(T('Záloha stažena: ') + data.pocty.zaznamu + T(' záznamů, ') + data.pocty.stranek + T(' stránek, ') + data.pocty.fotekVZaloze + T(' fotek') + ' (' + (mb < 1 ? '<1' : Math.round(mb)) + ' MB)' +
        (nestazene.length ? '. ' + nestazene.length + T(' fotek se nepodařilo stáhnout, jsou jen jako odkaz (víc v README.txt).') : '.'));
      setTimeout(() => stav.remove(), nestazene.length ? 15000 : 8000);
      return data.pocty;
    } catch (err) {
      console.warn(T('Galerie: záloha se nepodařila'), err);
      ukaz(T('Zálohu se nepodařilo vytvořit: ') + (err && err.message || T('neznámá chyba')));
      setTimeout(() => stav.remove(), 10000);
      return null;
    } finally {
      zalohaBezi.current = false;
    }
  };
  const pushJournalEntry = (e, immediate) => {
    if (!FIREBASE_ON || !fbDb || !user) return;
    // smazaný záznam patří do koše, ne do veřejné kolekce (přesun řeší softDeleteJournal)
    if (e && e.deleted) return;
    pendingWritesRef.current.set(e.id, e);
    clearTimeout(jTimers.current[e.id]);
    jTimers.current[e.id] = setTimeout(() => { odesliZaznam(e).catch(() => {}); }, immediate ? 0 : 600);
  };
  // me654: jeden zápis příspěvku do cloudu. Vrací slib, který se splní až po potvrzení z cloudu
  // (a spadne, když cloud zápis odmítne), aby na něj mohl editor počkat, než napíše Saved.
  const zapisyBeziRef = useRef({}); // id -> slib právě odeslaného zápisu
  const odesliZaznam = e => {
    delete jTimers.current[e.id];
    const slib = zapisZaznam(kamZaznam(e).doc(e.id), e).then(() => {
      const pending = pendingWritesRef.current.get(e.id);
      if (!pending || (pending.updatedAt || 0) <= (e.updatedAt || 0)) pendingWritesRef.current.delete(e.id);
      setJSync('ok');
    }, err => {
      console.warn(T('Galerie: zápis do cloudu selhal (zkontroluj pravidla Firestore)'), err);
      ohlasLimitZaznamu(err);
      setJSync('error');
      setJSyncErr(err && (err.code || err.message) || T('neznámá chyba'));
      throw err;
    });
    zapisyBeziRef.current[e.id] = slib;
    const uklid = () => { if (zapisyBeziRef.current[e.id] === slib) delete zapisyBeziRef.current[e.id]; };
    slib.then(uklid, uklid);
    return slib;
  };
  // me654: počká, až je poslední podoba příspěvku opravdu v cloudu. Čekající zápis (0,6 s po
  // poslední úpravě) odešle hned, běžící nechá doběhnout, po neúspěchu to zkusí znovu.
  // Splní se bez čekání, když není co zapisovat. Spadne, když cloud zápis odmítne.
  const potvrdZapis = async id => {
    if (!FIREBASE_ON || !fbDb || !user) return;
    for (let i = 0; i < 6; i++) {
      const ceka = pendingWritesRef.current.get(id);
      if (!ceka || ceka.deleted) return;
      if (jTimers.current[id]) { clearTimeout(jTimers.current[id]); await odesliZaznam(ceka); }
      else if (zapisyBeziRef.current[id]) await zapisyBeziRef.current[id];
      else await odesliZaznam(ceka);
    }
  };
  const upsertJournal = (entry, immediate) => {
    const e = sanitizeJournalEntry({ ...entry, updatedAt: Date.now() });
    setJournal(j => {
      const i = j.findIndex(x => x.id === e.id);
      return i >= 0 ? j.map(x => x.id === e.id ? e : x) : [e, ...j];
    });
    pushJournalEntry(e, immediate);
  };
  // Jednorázový přechod starších dokumentů na bezpečný veřejný dotaz.
  // Proběhne pouze po přihlášení povoleného správce a teprve po dokončení
  // nastaví příznak, podle kterého veřejnost používá where(deleted == false).
  useEffect(() => {
    if (!FIREBASE_ON || !fbDb || !user) return;
    let cancelled = false;
    (async () => {
      try {
        // Migrace už proběhla? Pak nic nečti ani nezapisuj. Bez téhle pojistky
        // každá přihlášená záložka při startu přečetla celou kolekci (200+ čtení)
        // a zbytečně přepsala meta dokument, což vyvolalo další kolo snímků.
        const metaDoc = await journalCol().doc(CREDO_META_ID).get();
        if (cancelled || (metaDoc.exists && (metaDoc.data() || {}).securePublicRead === true)) return;
        const snap = await journalCol().get();
        const pending = [];
        snap.forEach(d => {
          const data = d.data() || {};
          if (d.id !== CREDO_META_ID && data.meta !== true && typeof data.deleted !== 'boolean') pending.push(d.ref);
        });
        for (let i = 0; i < pending.length && !cancelled; i += 400) {
          const batch = fbDb.batch();
          pending.slice(i, i + 400).forEach(ref => batch.set(ref, { deleted: false }, { merge: true }));
          await batch.commit();
        }
        if (!cancelled) {
          await journalCol().doc(CREDO_META_ID).set({
            meta: true,
            securePublicRead: true,
            securePublicReadUpdatedAt: Date.now()
          }, { merge: true });
        }
      } catch (err) {
        console.warn(T('Galerie: bezpečnostní migrace dokumentů se nezdařila'), err);
      }
    })();
    return () => { cancelled = true; };
  }, [user]);

  useEffect(() => {
    if (!FIREBASE_ON || !fbDb) {
      setJSync('off');
      return;
    }
    if (!prihlaseniZname) return; // viz prihlaseniZname výš
    let retry = null;
    let zruseno = false;
    // me456: data stažená přes REST už v app.html (návštěvník). Ukážou se hned, dokud se neozve
    // posluchač knihovny Firebase; jeho první snímek je pak přepíše (Firestore je autoritativní).
    if (!user && window.__ntPredemData && !cloudReadyRef.current) {
      window.__ntPredemData.then(x => {
        if (zruseno || !x || cloudReadyRef.current) return;
        const m = x.meta || {};
        if (!predemMetaRef.current) {
          predemMetaRef.current = true;
          setCredo(m.credo || ''); setCredoAuthor(m.author || '');
          setKartyText(m.kartyText === true);
          if (Array.isArray(m.collections)) setCollections(m.collections);
        }
        const remote = [];
        (x.docs || []).forEach(d => {
          const _dd = d.data || {};
          if (d.id === ABOUT_META_ID || _dd.page === 'about') return; // stránka About: dorazí s knihovnou
          if (d.id === 'jinde' || _dd.page === 'jinde') return;
          if (d.id === CREDO_META_ID || _dd.meta === true) return;
          if (purgedRef.current.has(d.id)) return;
          remote.push(sanitizeJournalEntry({ ..._dd, id: _dd.id || d.id }));
        });
        if (!remote.length) return;
        setJournal(local => local.length ? local : remote.sort((a, b) => a.date > b.date ? -1 : a.date < b.date ? 1 : (b.createdAt || 0) - (a.createdAt || 0)));
      });
    }
    let unsub = () => {};
    let unsubKos = () => {};
    let unsubKon = () => {};
    let recordMode = null;
    const startRecords = securePublicRead => {
      const nextMode = user ? 'admin' : 'public-secure';
      if (recordMode === nextMode) return;
      recordMode = nextMode;
      unsub();
      // Koš čte jen správce, z vlastní kolekce. Záznamy z něj přidáváme do
      // stejného seznamu s příznakem deleted:true, takže zbytek appky
      // (panel Koš, obnovení, vysypání) funguje beze změny.
      unsubKos();
      unsubKon();
      if (user) {
        unsubKon = konceptyZaznamuCol().onSnapshot(ks => {
          const box = {};
          ks.forEach(d => {
            const data = d.data() || {};
            const safe = sanitizeJournalEntry({ ...data, id: data.id || d.id });
            box[d.id] = { ...safe, deleted: false, koncept: true };
          });
          konceptyRef.current = box;
          if (!(ks.metadata && ks.metadata.fromCache)) setKonceptyZeServeru(true);
          // me654: koncepty se do seznamu zařadí hned, ne až s dalším snímkem příspěvků. Když dorazily
          // později než příspěvky, deník s jediným konceptem do té doby vypadal prázdný.
          // Zveřejněných příspěvků a koše se to netýká; rozepsaný koncept (čekající zápis) má přednost.
          setJournal(local => {
            const merged = {};
            local.forEach(e => {
              if (!e.koncept || pendingWritesRef.current.get(e.id)) merged[e.id] = e;
            });
            Object.keys(box).forEach(id => {
              if (purgedRef.current.has(id)) return;
              const m = merged[id];
              if (!m) merged[id] = box[id];
              else if (m.koncept && (m.updatedAt || 0) <= (box[id].updatedAt || 0)) merged[id] = box[id];
            });
            return Object.values(merged).sort((a, b) => a.date > b.date ? -1 : a.date < b.date ? 1 : (b.createdAt || 0) - (a.createdAt || 0));
          });
        }, err => console.warn(T('Galerie: koncepty se nepodařilo načíst'), err));
      } else {
        konceptyRef.current = {};
      }
      if (user) {
        unsubKos = kosCol().onSnapshot(ks => {
          const box = {};
          ks.forEach(d => {
            const data = d.data() || {};
            const safe = sanitizeJournalEntry({ ...data, id: data.id || d.id });
            box[d.id] = { ...safe, deleted: true };
          });
          kosRef.current = box;
          // překreslit seznam i když se právě nezměnila hlavní kolekce
          setJournal(j => j.slice());
        }, err => console.warn(T('Galerie: koš se nepodařilo načíst'), err));
      } else {
        kosRef.current = {};
      }
      // Firestore pravidla nejsou filtr: veřejný klient proto musí vždy výslovně
      // požadovat jen nesmazané dokumenty. Správce dál čte i koš.
      const recQuery = user
        ? journalCol()
        : journalCol().where('deleted', '==', false);
      unsub = recQuery.onSnapshot(snap => {
        if (snap.metadata.hasPendingWrites) return;
        cloudReadyRef.current = true;
        if (!snap.metadata.fromCache) setJZeServeru(true);
        const remote = {};
        snap.forEach(d => {
          const _dd = d.data() || {};
          if (d.id === ABOUT_META_ID || _dd.page === 'about') {
            const nextTitle = String(_dd.title || 'O nothings').slice(0, 120);
            const nextHtml = sanitizeRichHtml(_dd.html || '');
            const nextSeoTitle = cleanSeoText(_dd.seoTitle, DEFAULT_SEO_TITLE, 70);
            const nextSeoDescription = cleanSeoText(_dd.seoDescription, DEFAULT_SEO_DESCRIPTION, 180);
            setAboutTitle(nextTitle);
            setAboutHtml(nextHtml);
            setSeoTitle(nextSeoTitle);
            setSeoDescription(nextSeoDescription);
            setProfily(vycistiProfily(_dd.profily));
            try {
              localStorage.setItem('galerie-about-title', nextTitle);
              localStorage.setItem('galerie-about-html', nextHtml);
              localStorage.setItem('galerie-seo-title', nextSeoTitle);
              localStorage.setItem('galerie-seo-description', nextSeoDescription);
            } catch (e) {}
            return;
          }
          // dokument stránky „jinde" ze starší verze: není to záznam, přeskočit
          if (d.id === 'jinde' || _dd.page === 'jinde') return;
          if (d.id === CREDO_META_ID || _dd.meta === true) return;
          const safeEntry = sanitizeJournalEntry({ ..._dd, id: _dd.id || d.id });
          remote[d.id] = safeEntry;
          // Samoopravný zápis (dočištění HTML) — nejvýš JEDNOU na dokument za relaci
          // a nikdy u dokumentu, který je na seznamu natrvalo smazaných: jinak ho
          // zápis vzkřísí, mazání ho zase smaže a jede to dokola.
          if (user && !healedRef.current.has(d.id) && !purgedRef.current.has(d.id) &&
            (safeEntry.notes !== (_dd.notes || '') ||
            (safeEntry.article && safeEntry.article.html || '') !== (_dd.article && _dd.article.html || ''))) {
            healedRef.current.add(d.id);
            if (autoOpAllowed()) journalCol().doc(d.id).set(safeEntry, { merge: true }).catch(() => {});
          }
        });
        const remoteCount = Object.keys(remote).length;
        // me654: prázdný snímek z mezipaměti ještě neznamená prázdný deník (me605). Dokud nedorazí
        // snímek ze serveru, zůstává „Načítám záznamy…“, ne „Zatím žádný záznam“.
        if (remoteCount > 0 || !snap.metadata.fromCache) setJSync('ok');
        if (remoteCount > 0) {
          localBackupProtectedRef.current = false;
          recoveryPoolRef.current = [];
          setRecoveryCount(0);
        } else if (!snap.metadata.fromCache) {
          // me654: jen podle snímku ze serveru. Prázdný první snímek z mezipaměti neříká, že v cloudu
          // nic není (me605). Koncepty do obnovy nepatří: leží ve vlastní kolekci a obnova zapisuje mezi veřejné.
          const localCandidates = (localBackupRef.current || []).filter(e => e && e.id && !e.deleted && !e.purged && !e.koncept && !purgedRef.current.has(e.id));
          recoveryPoolRef.current = localCandidates;
          if (user) setRecoveryCount(localCandidates.length);
          // Poslední záchrana pro starší instalace, které používaly původní
          // podkolekci /shared/data/galerie. Pouze nabídni obnovu, nic nemigruj automaticky.
          if (user && !legacyRecoveryCheckedRef.current) {
            legacyRecoveryCheckedRef.current = true;
            fbDb.collection('shared').doc('data').collection('galerie').get().then(oldSnap => {
              const byId = {};
              (recoveryPoolRef.current || []).forEach(e => { if (e && e.id) byId[e.id] = e; });
              oldSnap.forEach(d => {
                const data = d.data() || {};
                if (data.meta === true || data.deleted === true || data.purged === true || data.koncept === true) return;
                const safe = sanitizeJournalEntry({ ...data, id: data.id || d.id });
                if (safe && safe.id && !purgedRef.current.has(safe.id)) byId[safe.id] = safe;
              });
              recoveryPoolRef.current = Object.values(byId);
              setRecoveryCount(recoveryPoolRef.current.length);
            }).catch(() => {});
          }
        }
        // Úklid natrvalo smazaných záznamů, které se vrátily z cloudu.
        // Musí být MIMO setJournal (ten se může spustit vícekrát) a každý
        // dokument se smaže nejvýš jednou za relaci — jinak vzniká smyčka.
        if (user && fbDb) {
          Object.keys(remote).forEach(id => {
            if (!purgedRef.current.has(id) || purgeDoneRef.current.has(id)) return;
            purgeDoneRef.current.add(id);
            if (autoOpAllowed()) smazPrispevek(DENIK_DATA.replace(/\/$/, ''), id).catch(() => {});
          });
        }
        setJournal(local => {
          const merged = {};
          Object.keys(remote).forEach(id => {
            if (purgedRef.current.has(id)) return;
            merged[id] = remote[id];
          });
          // koncepty (jen vlastník)
          Object.keys(konceptyRef.current || {}).forEach(id => {
            if (!purgedRef.current.has(id) && !merged[id]) merged[id] = konceptyRef.current[id];
          });
          // k živým záznamům přidej obsah koše (jen správce ho vidí)
          Object.keys(kosRef.current || {}).forEach(id => {
            if (!purgedRef.current.has(id)) merged[id] = kosRef.current[id];
          });
          // Firestore je autoritativní. Zachovej jen skutečně rozpracované
          // lokální zápisy; chybějící cloudový dokument znamená smazání.
          local.forEach(e => {
            if (purgedRef.current.has(e.id)) return;
            const r = merged[e.id];
            const pending = pendingWritesRef.current.get(e.id);
            if (pending && (!r || (e.updatedAt || 0) > (r.updatedAt || 0))) merged[e.id] = e;
          });
          return Object.values(merged).sort((a, b) => a.date > b.date ? -1 : a.date < b.date ? 1 : (b.createdAt || 0) - (a.createdAt || 0));
        });
      }, err => {
        console.warn(T('Galerie: sync se nezdařil (zkontroluj pravidla Firestore)'), err);
        setJSync('error');
        setJSyncErr(err && (err.code || err.message) || T('neznámá chyba'));
        retry = setTimeout(() => setJTick(t => t + 1), 30000);
      });
    };
    // meta dokument (credo + kolekce) – čte veřejnost i správce, samostatně (aby veřejný filtr níže nemusel řešit meta)
    const unsubMeta = journalCol().doc(CREDO_META_ID).onSnapshot(d => {
      const _dd = (d && d.exists ? d.data() : null) || {};
      predemMetaRef.current = true;
      setCredo(_dd.credo || ''); setCredoAuthor(_dd.author || '');
      setKartyText(_dd.kartyText === true);
      setFeedVyber(_dd.feedVyber === true);
      pismaZMeta(_dd); // me779
      setEverythingZap(_dd.everything === true); // me721
      setEverythingKde(cisteEverythingKde(_dd.everythingKde)); // me722
      setSeznamMeta(cistySeznam(_dd.strankySeznam)); setMetaNacteno(true);
      if (_dd.pruvodce && typeof _dd.pruvodce === 'object') setPruvodceStav(x => ({ ...x, ..._dd.pruvodce })); // me640
      if (Array.isArray(_dd.collections)) setCollections(_dd.collections);
      // Doplnění kolekcí do meta dokumentu — také jen jednou za relaci (zápis
      // vyvolá nový snímek, takže bez pojistky by se to opakovalo dokola).
      else if (user && (collectionsRef.current || []).length && !healedRef.current.has('__meta_collections')) {
        healedRef.current.add('__meta_collections');
        if (autoOpAllowed()) journalCol().doc(CREDO_META_ID).set({ collections: collectionsRef.current }, { merge: true }).catch(() => {});
      }
      try { localStorage.setItem('galerie-credo', _dd.credo || ''); localStorage.setItem('galerie-credo-author', _dd.author || ''); } catch (e) {}
      startRecords(_dd.securePublicRead === true);
    }, () => startRecords(false));
    return () => {
      zruseno = true;
      unsubMeta();
      unsub();
      unsubKos();
      unsubKon();
      if (retry) clearTimeout(retry);
    };
  }, [user, jTick, prihlaseniZname]);

  // Jednorázové přestěhování starého koše (deleted:true v hlavní kolekci)
  // do kolekce koše. Zapisuje se kopie, teprve po jejím potvrzení se maže
  // originál — žádný záznam se tedy nemůže ztratit uprostřed přesunu.
  const kosMigracRef = useRef(false);
  useEffect(() => {
    if (!FIREBASE_ON || !fbDb || !user || kosMigracRef.current) return;
    kosMigracRef.current = true;
    let cancelled = false;
    (async () => {
      try {
        const snap = await journalCol().where('deleted', '==', true).get();
        const prace = [];
        snap.forEach(d => { const data = d.data() || {}; if (data.meta !== true) prace.push({ id: d.id, data: data }); });
        if (!prace.length) return;
        console.info(T('Galerie: stěhuji koš do vlastní kolekce – ') + prace.length + T(' záznamů'));
        let hotovo = 0;
        for (const kus of prace) {
          if (cancelled || !autoOpAllowed()) break;
          await presunZaznam(journalCol().doc(kus.id), kosCol().doc(kus.id), { ...kus.data, id: kus.data.id || kus.id, deleted: true });
          hotovo++;
        }
        console.info(T('Galerie: koš přestěhován (') + hotovo + '/' + prace.length + ')');
      } catch (err) {
        console.warn(T('Galerie: stěhování koše se nezdařilo'), err);
      }
    })();
    return () => { cancelled = true; };
  }, [user]);

  /* ---------- návrat na místo, odkud jsem záznam otevřel ---------- */
  // Detail se otevírá místo galerie a po zavření se mřížka sází znovu, takže
  // stránka skočila na začátek. Zapamatujeme si, u které karty jsme byli,
  // a po návratu ji najdeme a posuneme se na ni. Mřížku sází JS a dorovnává
  // výšky, proto to pár snímků hlídáme. Jakmile člověk sám hne kolečkem nebo
  // prstem, přestaneme, ať mu do toho nesaháme.
  // Třída na <body> říká stylům, jestli se dívá správce. Návštěvník má v liště
  // jen stránky, hledání a jazyk, takže se mu nemusí schovávat pod tři tečky.
  useEffect(() => {
    document.body.classList.toggle('je-spravce', !FIREBASE_ON || !!user);
  }, [user]);
  const navratRef = useRef(null);
  // me602: příspěvek otevřený z karet na stránce (blok Příspěvky). Pamatuje si stránku,
  // výšku okna a pořadí karet v bloku: zpět vede na stránku, šipky listují jen kartami bloku.
  const [zeStranky, setZeStranky] = useState(null);
  const zeStrankyRef = useRef(null);
  zeStrankyRef.current = zeStranky;
  // s87: návrat do galerie ze záznamu `id`. Když je to tentýž záznam, ze kterého se
  // odcházelo, vrátí se přesná výška okna; po listování šipkami se vystředí karta
  // záznamu, u kterého listování skončilo. Galerie si podle __galNavratId dokreslí
  // dost karet, aby v ní ta karta byla (viz paměť galerie v gallery.js).
  const pripravNavrat = id => {
    if (!id) return;
    const c = navratRef.current;
    navratRef.current = { id: id, y: c && c.id === id && typeof c.y === 'number' ? c.y : null };
    try { window.__galNavratId = id; } catch (e) {}
  };
  useEffect(() => { if (!journalEdit && zeStrankyRef.current) setZeStranky(null); }, [journalEdit]);
  // Detail se otevírá vždy od začátku. Dřív si okno nechalo polohu z galerie,
  // takže po odrolování mezi kartami se záznam otevřel na svém konci.
  useEffect(() => {
    if (journalEdit) window.scrollTo(0, 0);
  }, [journalEdit]);
  useEffect(() => {
    if (journalEdit) return;
    const cil = navratRef.current;
    if (!cil) return;
    navratRef.current = null;
    let zbyva = 45;
    let konec = false;
    const dost = () => { konec = true; };
    ['wheel', 'touchstart', 'keydown'].forEach(u => window.addEventListener(u, dost, { passive: true, once: true }));
    const bezpecnyVyber = id => {
      try { return '[data-id="' + (window.CSS && CSS.escape ? CSS.escape(String(id)) : String(id)) + '"]'; }
      catch (e) { return null; }
    };
    const zkus = () => {
      if (konec || zbyva-- <= 0) return;
      const vyber = bezpecnyVyber(cil.id);
      const karta = vyber ? document.querySelector(vyber) : null;
      if (karta) {
        const r = karta.getBoundingClientRect();
        const horniOkraj = window.scrollY + r.top;
        let kam = horniOkraj - Math.max(0, (window.innerHeight - r.height) / 2);
        // Přesně tam, kde uživatel skončil. Jen kdyby se mřížka mezitím přeskládala
        // a karta by na té výšce nebyla vidět, vystředí se karta.
        if (typeof cil.y === 'number') {
          const odHora = horniOkraj - cil.y;
          if (odHora < window.innerHeight - 40 && odHora + r.height > 40) kam = cil.y;
        }
        if (Math.abs(kam - window.scrollY) > 2) window.scrollTo({ top: Math.max(0, kam), behavior: 'auto' });
      } else if (typeof cil.y === 'number' && document.documentElement.scrollHeight - window.innerHeight >= cil.y) {
        // karta zrovna není vidět (jiný filtr nebo hledání), vrátíme aspoň výšku
        if (Math.abs(cil.y - window.scrollY) > 2) window.scrollTo({ top: cil.y, behavior: 'auto' });
      }
      requestAnimationFrame(zkus);
    };
    requestAnimationFrame(zkus);
    return () => {
      konec = true;
      ['wheel', 'touchstart', 'keydown'].forEach(u => window.removeEventListener(u, dost));
    };
  }, [journalEdit]);

  /* ---------- historie prohlížeče (#journal/<id>) ---------- */
  useEffect(() => {
    const onPop = () => {
      const h = location.hash || '';
      setCesta(cestaDeniku());
      const novy = h.indexOf('#journal') === 0 ? h.split('/')[1] || null : null;
      const zs = zeStrankyRef.current;
      if (!novy && zs && cestaDeniku() === '/' + zs.slug) navratRef.current = { id: '', y: zs.y }; // me602: zpět na stránku s kartami
      else if (!novy) pripravNavrat(journalEditRef.current); // tlačítko Zpět v prohlížeči
      setJournalEdit(novy);
    };
    window.addEventListener('popstate', onPop);
    onPop(); // otevření s #journal/<id> v adrese → rovnou detail
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const cestaJeSeznam = cleanPageSlug(String(cesta || '').replace(/^\/+|\/+$/g, '')) === SEZNAM_SLUG; // me516
  useEffect(() => {
    const pageTitle = otevrenaStranka
      ? cleanSeoText(otevrenaStranka.seoTitulek
          || (otevrenaStranka.nazev + ' · nothings'), T(DEFAULT_SEO_TITLE), 70)
      : (cestaJeSeznam && ukazSeznam) ? cleanSeoText(nazevSeznamuNadpis(seznamMeta.nazev) + ' · ' + TITULEK_UPROSTRED, T(DEFAULT_SEO_TITLE), 70)
      : ((!JAZYKY_NA_VYBER || jazyk === 'cs') ? seoTitle : T(DEFAULT_SEO_TITLE));
    const pageDescription = otevrenaStranka
      ? (otevrenaStranka.seoPopis || seoDescription)
      : ((!JAZYKY_NA_VYBER || jazyk === 'cs') ? seoDescription : T(DEFAULT_SEO_DESCRIPTION));
    const canonicalUrl = otevrenaStranka
      ? location.origin + adresaDeniku('/' + otevrenaStranka.slug)
      : location.origin + adresaDeniku((cestaJeSeznam && ukazSeznam) ? '/' + SEZNAM_SLUG : '/');
    const setContent = (selector, value) => {
      const node = document.querySelector(selector);
      if (node) node.setAttribute('content', value);
    };
    document.title = pageTitle;
    setContent('meta[name="description"]', pageDescription);
    setContent('meta[property="og:title"]', pageTitle);
    setContent('meta[property="og:description"]', pageDescription);
    setContent('meta[property="og:url"]', canonicalUrl);
    setContent('meta[name="twitter:title"]', pageTitle);
    setContent('meta[name="twitter:description"]', pageDescription);
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.setAttribute('href', canonicalUrl);
    const structured = document.getElementById('site-structured-data');
    if (structured) structured.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': otevrenaStranka ? 'AboutPage' : 'WebSite',
      name: pageTitle,
      url: canonicalUrl,
      description: pageDescription,
      inLanguage: 'cs'
    });
  }, [otevrenaStranka, seoTitle, seoDescription, jazyk, journalEdit, cestaJeSeznam, ukazSeznam, seznamMeta.nazev]);
  const goJournal = () => {
    // me770: with a home page the wall lives on /wall, so closing a post must not end on the home page
    if (domovska) {
      if (cestaDeniku() !== '/' + ZED_SLUG || location.hash) history.pushState(null, '', adresaDeniku('/' + ZED_SLUG));
    } else if (cestaDeniku() !== '/' || location.hash !== '#journal') history.pushState(null, '', adresaDeniku('/') + '#journal');
    pripravNavrat(journalEdit);
    setCesta(domovska ? '/' + ZED_SLUG : '/');
    setJournalEdit(null);
  };
  const goJournalEntry = id => {
    // Odkud jsme do detailu odešli. Ukládáme jen při odchodu z galerie,
    // ne při přeskakování mezi záznamy šipkami, tam by to nedávalo smysl.
    if (!journalEdit) navratRef.current = { id: id, y: window.scrollY || 0 };
    if (cestaDeniku() !== '/' || location.hash !== '#journal/' + id) history.pushState(null, '', adresaDeniku('/') + '#journal/' + id);
    setCesta('/');
    setJournalEdit(id);
  };
  // me602: otevření příspěvku z karty na stránce a návrat zpět na stránku
  const otevriZeStranky = (id, ids) => {
    const st = otevrenaStranka;
    if (st) setZeStranky({ slug: st.slug, nazev: String(st.nazev || '').trim(), ids: Array.isArray(ids) ? ids.slice() : [id], y: window.scrollY || 0 });
    goJournalEntry(id);
  };
  const zpetNaStranku = () => {
    const zs = zeStrankyRef.current;
    if (!zs) { goJournal(); return; }
    const cil = '/' + zs.slug;
    if (cestaDeniku() !== cil || location.hash) history.pushState(null, '', adresaDeniku(cil));
    navratRef.current = { id: '', y: zs.y };
    setJournalEdit(null);
    setCesta(cil);
  };
  // Otevření stránky z nabídky. Statická stránka (návod) se otevře jako běžný odkaz.
  const otevriZNabidky = st => {
    setZPrehledu(null);
    if (st && st.akce) { st.akce(); return; } // me640: ukázky Now a Log v menu majitele
    if (st && st.odkaz) { location.href = st.odkaz; return; }
    goStranka(st && st.slug ? st.slug : st);
  };
  // Otevření libovolné stránky podle adresy.
  const goStranka = slug => {
    const cil = '/' + cleanPageSlug(slug);
    if (cestaDeniku() !== cil || location.hash) history.pushState(null, '', adresaDeniku(cil));
    setJournalEdit(null);
    setCesta(cil);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  // Zkratka na „O projektu“ – používají ji tlačítka v hlavičce a v detailu.
  const goAbout = () => {
    const s = strankyVse.find(x => x.systemova === 'about');
    // deník bez stránky „O projektu" (nothings.me): zkratka vede na úvod deníku
    if (!s && !ABOUT_ZALOZIT) { goHome(); return; }
    goStranka(s ? s.slug : 'o-projektu');
  };
  const goHome = () => {
    setZPrehledu(null);
    if (cestaDeniku() !== '/' || location.hash) history.pushState(null, '', adresaDeniku('/'));
    setCesta('/');
    setJournalEdit(null);
  };

  /* ---------- vytváření záznamů ---------- */
  const newJournalEntry = () => {
    // me184: nový záznam z editoru začíná jako koncept, veřejný je až po Zveřejnit
    const e = { id: uid(), date: todayKey(), title: '', notes: '', deleted: false, koncept: true, createdAt: Date.now(), updatedAt: Date.now() };
    upsertJournal(e);
    goJournalEntry(e.id);
  };
  // vytvoří záznam s předvyplněným obsahem (obrázek / odkaz); open=false jen uloží do mřížky
  // me84: čtvrtý údaj jsou další pole záznamu (rychle přidaná fotka jde do cover, ne do textu)
  // me613: i rychle přidaná fotka a poznámka z prvního řádku začíná jako koncept
  // a otevře se v editoru; veřejná je až po Zveřejnit (dřív se zveřejnila hned).
  const createJournalEntry = (notes, open, title, navic) => {
    const e = { id: uid(), date: todayKey(), title: title || '', notes: notes || '', deleted: false, createdAt: Date.now(), updatedAt: Date.now(), ...(navic || {}), koncept: true };
    upsertJournal(e);
    goJournalEntry(e.id);
  };
  // odkaz: ulož HNED jako kartu (favicon + doména), náhled (obrázek/název) doplň na pozadí
  const createJournalLink = rawUrl => {
    let u = (rawUrl || '').trim();
    if (!u) return;
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    const base = {
      id: uid(),
      date: todayKey(),
      title: '',
      tags: [], // me584: žádné automatické štítky (dřív „článek“, „video“…)
      notes: buildLinkCardEl(u, {}).outerHTML + '<div><br></div>',
      deleted: false,
      koncept: true, // me614: i odkaz z prvního řádku začíná jako koncept
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    upsertJournal(base);
    // me614: editor se otevře, až dorazí náhled (nejdéle za 4 s). Editor načte text jen
    // při otevření, takže náhled doplněný potom by při uložení přepsal; po otevření se už nedoplňuje.
    let otevreno = false;
    const otevri = () => { if (otevreno) return; otevreno = true; goJournalEntry(base.id); };
    setTimeout(otevri, 4000);
    // doplň náhled (obrázek/popis) i NÁZEV ZÁZNAMU; zachovej, co už uživatel napsal pod kartu
    const apply = meta => {
      if (otevreno) return;
      const cur = (journalRef.current || []).find(x => x.id === base.id);
      if (!cur || cur.deleted) { otevri(); return; }
      const tmp = document.createElement('div');
      tmp.innerHTML = sanitizeRichHtml(cur.notes || '');
      const oldCard = tmp.querySelector('.linkcard, .ytembed, .mapembed');
      const newCard = buildLinkCardEl(u, meta || {});
      if (oldCard) oldCard.replaceWith(newCard); else tmp.insertBefore(newCard, tmp.firstChild);
      const title = meta && meta.title ? meta.title : '';
      upsertJournal({ ...cur, notes: tmp.innerHTML, title: cur.title || title || '' });
      otevri();
    };
    if (ytId(u)) {
      // YouTube: oEmbed přes noembed (funguje z prohlížeče, spolehlivě vrátí název videa)
      fetch('https://noembed.com/embed?url=' + encodeURIComponent(u)).then(r => r.json()).then(j => apply(j && j.title ? { title: j.title } : {})).catch(otevri);
    } else if (isSpotifyUrl(u)) {
      // Spotify: oEmbed vrátí název i obal; při chybě záloha přes article meta
      fetchSpotifyMeta(u).then(meta => {
        if (meta && meta.title) { apply(meta); return; }
        fetchArticleApi(u, true).then(j => apply(j && !j.error ? j : {})).catch(otevri);
      });
    } else if (isMapyUrl(u)) {
      // mapa/trasa: zkus název trasy, ale nikdy nedávej do názvu „Mapy.cz/com" – radši čisté „Trasa"
      const generic = t => !t || /^https?:/i.test(t) || /^mapy(\.(cz|com))?$/i.test(t.trim()) || /mapy\.(cz|com)/i.test(t);
      fetchArticleApi(u, true).then(j => {
        const tt = j && !j.error ? (j.title || '') : '';
        apply({ title: generic(tt) ? 'Trasa' : tt });
      }).catch(() => apply({ title: 'Trasa' }));
    } else {
      fetchArticleApi(u, true).then(j => {
        if (!j || j.error) { otevri(); return; }
        apply(j);
      }).catch(otevri);
    }
  };

  /* ---------- čtečka článků ---------- */
  const _linkUrlOf = entry => {
    const t = rozeberHtml(entry.notes || '');
    const a = t.querySelector('a.linkcard') || t.querySelector('a[href]');
    return a ? a.getAttribute('href') : '';
  };
  // otevři čtečku: pokud článek ještě nemáme uložený, stáhni ho (offline) a pak otevři
  const openReader = entry => {
    if (entry.article && entry.article.html) {
      setReader(entry.id);
      return;
    }
    const url = _linkUrlOf(entry);
    if (!url) return;
    setReaderBusy(entry.id);
    const fail = () => {
      setReaderBusy(null);
      setReaderErr(entry.id);
      setTimeout(() => setReaderErr(x => x === entry.id ? null : x), 2600);
    };
    fetchArticleApi(url, false).then(j => {
      if (!j || j.error || !j.html) {
        fail();
        return;
      } // nepovedlo se (blokace/tenký obsah) → krátká hláška, uživatel může „Originál ↗"
      setReaderBusy(null);
      const cur = (journalRef.current || []).find(x => x.id === entry.id) || entry;
      upsertJournal({
        ...cur,
        article: { title: j.title || '', byline: j.byline || '', image: j.image || '', html: j.html, url, savedAt: Date.now() }
      });
      setReader(entry.id);
    }).catch(fail);
  };

  /* ---------- přihlášení (jen povolené e-maily) ---------- */
  /* Přihlašovací okno musí prohlížeč otevřít „v rámci kliknutí". Když se před
     ním na něco čeká (stažení knihovny), Safari i Chrome ho umí zablokovat
     a na kliknutí se pak nic nestane. Proto:
     - App Check se jen rozběhne vedle, na něj se nečeká,
     - knihovna přihlašování se začne stahovat už při najetí myší / dotyku
       (pripravPrihlaseni), takže při kliknutí bývá hotová a okno se otevře hned,
     - když ho prohlížeč přesto zablokuje, řekneme to a druhé kliknutí už projde. */
  const otevriPrihlaseni = auth => {
    if (!auth || !googleProvider) { alert(T('Přihlášení teď není dostupné. Zkus to prosím za chvíli.')); return; }
    oznacPrihlaseni(true);
    poslouchejPrihlaseni(auth);
    nastavVyberUctu(googleProvider); // me417: známý vlastník = jedno kliknutí bez výběru účtu
    auth.signInWithPopup(googleProvider).catch(e => {
      const kod = (e && e.code) || '';
      if (kod === 'auth/popup-closed-by-user' || kod === 'auth/cancelled-popup-request') return;
      if (kod === 'auth/popup-blocked') { alert(T('Prohlížeč zablokoval přihlašovací okno. Klikni prosím na Přihlásit ještě jednou.')); return; }
      console.error(e);
      alert(T('Přihlášení se nepovedlo. Zkus to prosím znovu.'));
    });
  };
  const signIn = () => {
    // me365: přihlášený vlastník se zamčeným deníkem: místo Googlu číselník
    try { if (window.nothingsZamek && window.nothingsZamek.zamceno()) { window.nothingsZamek.odemknout(); return; } } catch (e) {}
    // me560: vlastník přihlašovaný e-mailem jde na nothings.me/signin (tam má Google i e-mail)
    if (prihlasujeEmailem()) { try { location.href = UVOD_SLUZBY + 'signin'; } catch (e) {} return; }
    // me597: this device has never had the owner signed in here (no remembered owner e-mail):
    // sign in once on nothings.me, which opens the person's own journal. Before, a visitor signed in
    // here first and was then sent to nothings.me/signin to sign in a second time. The blog keeps
    // signing in here, because its editors do not own it.
    if (DENIK !== 'blog' && /^https:\/\//.test(UVOD_SLUZBY) && !znamyVlastnik()) { try { location.href = UVOD_SLUZBY + 'signin'; } catch (e) {} return; }
    chcePrihlasitRef.current = true;
    zajistiAppCheck();
    if (fbAuth && googleProvider) { otevriPrihlaseni(fbAuth); return; }
    zajistiAuth().then(otevriPrihlaseni);
  };
  const pripravPrihlaseni = () => { if (FIREBASE_ON) zajistiAuth(); };
  const signOut = () => {
    oznacPrihlaseni(false);
    setShowStranky(false);
    // me597: signing out here also signs out on nothings.me. Otherwise "My journal" or Sign in
    // there handed the journal straight back to whoever sat at this computer next.
    const naSluzbe = /^https:\/\//.test(UVOD_SLUZBY);
    const dal = () => { if (naSluzbe) { try { location.href = UVOD_SLUZBY + 'signin?odhlasit'; } catch (e) {} } };
    if (fbAuth) fbAuth.signOut().then(dal, dal); else dal();
  };
  // me362: volitelný zámek aplikace (js/zamek.js). Zapomenutý PIN nebo pět
  // špatných pokusů vlastníka odhlásí, znovu se přihlásí přes Google.
  // me365: zámek patří k účtu, jeho otisk PINu je v dokumentu zamky/<uid>.
  // Vrací slib: editor a koncepty se ukážou až po zjištění, jestli zamknout.
  // me367: cerstve = vlastník se právě přihlásil kliknutím na Přihlásit na téhle stránce.
  const zamekVlastnika = (ano, u, cerstve, predem) => {
    try {
      if (!window.nothingsZamek) return Promise.resolve();
      if (!ano || !u || !fbDb) return window.nothingsZamek.vlastnik(false);
      const ref = () => fbDb.doc('zamky/' + u.uid);
      return window.nothingsZamek.vlastnik(true, signOut, {
        uid: u.uid,
        // me417: první čtení může přijít už rozjeté (souběžně se stavem účtu)
        nacti: () => { const p = predem; predem = null; return p || ref().get().then(d => d.exists ? d.data() : null); },
        uloz: d => ref().set(d),
        smaz: () => ref().delete(),
        // me367: čas posledního přihlášení z Googlu nemusí být po opakovaném přihlášení
        // na téže stránce čerstvý; kliknutí na Přihlásit a převzetí z nothings.me/signin
        // proto počítáme jako čerstvé přihlášení právě teď.
        prihlasenOd: cerstve ? Date.now() : Math.max(Date.parse((u.metadata && u.metadata.lastSignInTime) || '') || 0, window.__nothingsPrevzatoV || 0),
        // me587: may a forgotten PIN be cleared? Not after a hand-over (custom token) from a
        // sign-in on nothings.me that was left over from before, only after a real one.
        skutecnePrihlaseni: () => (u.getIdTokenResult ? u.getIdTokenResult().then(r => {
          const c = (r && r.claims) || {};
          return ((c.firebase && c.firebase.sign_in_provider) || '') !== 'custom' || c.cerstve === true;
        }) : Promise.resolve(true))
      }, odemceno => setUser(odemceno ? u : null)) || Promise.resolve(true);
    } catch (e) { return Promise.resolve(); }
  };
  // Hlídání přihlášení se navěsí až ve chvíli, kdy je knihovna v ruce.
  const odhlasHlidac = useRef(null);
  // nothings.me: true od kliknutí na Přihlásit, ať poznáme čerstvé přihlášení
  const chcePrihlasitRef = useRef(false);
  const poslouchejPrihlaseni = auth => {
    if (!auth || odhlasHlidac.current) return;
    odhlasHlidac.current = auth.onAuthStateChanged(u => {
      // nothings.me: přihlásit se smí kdokoli, ale upravovat deník jen jeho
      // vlastník. Kdo je přihlášený a dívá se na cizí deník, zůstává pro
      // aplikaci návštěvníkem. Skutečnou hranici drží pravidla Firestore.
      oznacPrihlaseni(!!u);
      if (!u) { zamekVlastnika(false); setUser(null); setPrihlaseniZname(true); vyridMujDenik(false); return; }
      vyridMujDenik(true); // me79: někdo přihlášený je, na přihlášení neposílat
      const prave = chcePrihlasitRef.current;
      chcePrihlasitRef.current = false;
      vlastnikDeniku().then(v => smiUpravovat(u, v)).then(smi => {
        if (smi) {
          zapamatujVlastnika(u.email);
          zapamatujZpusob(u); // me560
          // me417: zámek se čte souběžně se stavem účtu, ne až po něm
          let zamekPredem = null;
          try { if (window.nothingsZamek && fbDb) { zamekPredem = fbDb.doc('zamky/' + u.uid).get().then(d => d.exists ? d.data() : null); zamekPredem.catch(() => {}); } } catch (e) { zamekPredem = null; }
          // Vlastník. me500: deník se už nezamyká, stav účtu je tu kvůli stropům verze.
          return stavUctu().then(s => {
            ukazStavUctu(s);
            zajistiAppCheck();
            // me362/me365: zapnutý zámek se ukáže dřív, než se objeví editor a koncepty
            // me365: zamčený vlastník vidí deník jako návštěvník, upravovat jde po PINu
            return zamekVlastnika(true, u, prave, zamekPredem).then(odemceno => {
              setUser(odemceno === false ? null : u);
              setPrihlaseniZname(true);
            });
          });
        } else {
          zamekVlastnika(false);
          setUser(null);
          setPrihlaseniZname(true);
          // Právě se přihlásil na cizím deníku: pošli ho k jeho vlastnímu
          // (nebo k založení), ať nezůstane stát před tlačítkem, které nic nedělá.
          if (prave) location.href = UVOD_SLUZBY + 'signin';
        }
      }).catch(() => { setUser(null); setPrihlaseniZname(true); });
    });
  };
  useEffect(() => {
    // Na prohlížeči, kde se nikdo nikdy nepřihlásil, knihovnu vůbec nenačítáme.
    // me79: přišel-li sem vlastník přes „Open my journal", pošleme ho přihlásit.
    if (!FIREBASE_ON || !bylPrihlasen()) {
      if (FIREBASE_ON) vyridMujDenik(false);
      // me417: zařízení správce (Přihlásit je vidět), jen je teď odhlášený: knihovnu
      // přihlašování načteme v klidu dopředu. Po klepnutí se pak okno Googlu otevře
      // hned a Safari ho nezablokuje (dřív na telefonu napoprvé hláška a klepnout znovu).
      if (FIREBASE_ON && ukazPrihlaseni()) {
        const nacti = () => { try { zajistiAuth(); } catch (e) {} };
        const t = setTimeout(() => { if (window.requestIdleCallback) requestIdleCallback(nacti, { timeout: 2000 }); else nacti(); }, 1200);
        return () => clearTimeout(t);
      }
      return;
    }
    // nothings.me: po příchodu z přihlášení (#nt=…) se tu rovnou přihlásíme dokladem od Googlu
    zajistiAuth().then(auth => { if (!auth) setPrihlaseniZname(true); poslouchejPrihlaseni(auth); prevezmiPrihlaseni(auth); }).catch(() => setPrihlaseniZname(true));
    // pojistka: kdyby se přihlášení neozvalo, po třech vteřinách se záznamy načtou i tak
    const pojistka = setTimeout(() => setPrihlaseniZname(true), 3000);
    return () => { clearTimeout(pojistka); if (odhlasHlidac.current) { odhlasHlidac.current(); odhlasHlidac.current = null; } };
  }, []);

  // pro klik na nápis nothings: ví se, že tu je přihlášený vlastník (js/core.js, jdiNaSluzbu)
  useEffect(() => { try { window.__nothingsVlastnik = !!user; } catch (e) {} }, [user]);
  // Vyhledávače: deník se do nich smí dostat, jen když to vlastník zapnul (dokument vyhledavace/<jméno>).
  // Stránka přichází se značkou noindex; hlavní slovo má Worker na Cloudflare, tady se značka jen srovná.
  useEffect(() => {
    const nastav = ano => { try { const m = document.querySelector('meta[name="robots"]'); if (m) m.setAttribute('content', ano ? 'index, follow, max-image-preview:large' : 'noindex, follow'); } catch (e) {} };
    try { window.__nothingsRobots = nastav; } catch (e) {}
    if (!FIREBASE_ON || !fbDb || !DENIK) return;
    let zije = true;
    fbDb.doc('vyhledavace/' + DENIK).get().then(d => { if (zije) nastav(d.exists); }).catch(() => {});
    return () => { zije = false; };
  }, []);

  /* ---------- předvolby (velikost písma, hustota) ---------- */
  useEffect(() => {
    try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) {}
    const r = document.documentElement.style;
    r.setProperty('--accent', '#7a5230'); // galerie má pevný knižní akcent (sépie), ne modrou z předvolby
    r.removeProperty('--panel');
    document.documentElement.classList.remove('dark');
  }, [prefs]);

  /* ---------- mazání / koš ---------- */
  const ask = cfg => setDialog(cfg);
  // tiché smazání z mřížky (bez dialogu) + obnova přes „Vrátit"
  // Smazání = PŘESUN do kolekce koše. Nejdřív se zapíše kopie a teprve po
  // potvrzení se maže originál — kdyby zápis selhal, záznam zůstane na místě.
  const softDeleteJournal = id => {
    const e = journalRef.current.find(x => x.id === id);
    if (!e) return;
    const vKosi = { ...e, deleted: true, deletedAt: Date.now(), updatedAt: Date.now() };
    setJournal(j => j.map(x => x.id === id ? vKosi : x));
    if (!FIREBASE_ON || !fbDb || !user) return;
    clearTimeout(jTimers.current[id]); delete jTimers.current[id]; // ať doběhlý zápis záznam nevzkřísí
    pendingWritesRef.current.delete(id);
    presunZaznam(kamZaznam(e).doc(id), kosCol().doc(id), vKosi).catch(err => {
      console.warn(T('Galerie: přesun do koše selhal'), err);
      setJSync('error');
      setJSyncErr(err && (err.code || err.message) || T('přesun do koše selhal'));
    });
  };
  // Obnovení = přesun zpátky mezi živé záznamy (opět zápis dřív než mazání).
  const restoreJournal = id => {
    const e = journalRef.current.find(x => x.id === id);
    if (!e) return;
    const zivy = { ...e, deleted: false, updatedAt: Date.now() };
    delete zivy.deletedAt;
    setJournal(j => j.map(x => x.id === id ? zivy : x));
    if (!FIREBASE_ON || !fbDb || !user) return;
    presunZaznam(kosCol().doc(id), kamZaznam(zivy).doc(id), zivy).catch(err => {
      ohlasLimitZaznamu(err);
      console.warn(T('Galerie: obnovení z koše selhalo'), err);
      setJSync('error');
      setJSyncErr(err && (err.code || err.message) || T('obnovení selhalo'));
    });
  };
  // me184: zveřejnění konceptu a návrat do konceptů. Rozpracovaný zápis se nejdřív
  // zruší, pak se dokument jedním zápisem přesune mezi kolekcemi.
  const nastavKoncept = (id, koncept) => {
    const e = journalRef.current.find(x => x.id === id);
    if (!e || !!e.koncept === !!koncept) return Promise.resolve();
    const novy = { ...e, updatedAt: Date.now() };
    if (koncept) novy.koncept = true; else delete novy.koncept;
    if (!koncept && e.createdAt) {
      // Koncept nese datum, kdy se začal psát. Když ho autor nezměnil, dostane
      // záznam při zveřejnění dnešní datum, ať se neschová mezi starší.
      if (e.date === toKey(new Date(e.createdAt))) novy.date = todayKey();
    }
    setJournal(j => j.map(x => x.id === id ? novy : x));
    if (!FIREBASE_ON || !fbDb || !user) return Promise.resolve();
    clearTimeout(jTimers.current[id]); delete jTimers.current[id];
    pendingWritesRef.current.set(id, novy);
    const z = koncept ? journalCol() : konceptyZaznamuCol(), cil = koncept ? konceptyZaznamuCol() : journalCol();
    // me654: vrací slib (splní se po potvrzení z cloudu), editor na něj čeká, než napíše Published
    const slib = presunZaznam(z.doc(id), cil.doc(id), novy).then(() => {
      pendingWritesRef.current.delete(id);
      setJSync('ok');
    }, err => {
      ohlasLimitZaznamu(err);
      console.warn(T('Galerie: zveřejnění se nepodařilo'), err);
      setJSync('error');
      setJSyncErr(err && (err.code || err.message) || T('zveřejnění se nepodařilo'));
      throw err;
    });
    slib.catch(() => {});
    return slib;
  };
  // trvalé smazání: smaže přílohy ze Storage a natvrdo odstraní dokument z Firestore
  const _deleteStorageFor = e => {
    if (!e) return;
    const hay = (e.notes || '') + ' ' + (e.thumb || '') + ' ' + (e.photo || '') + ' ' + (e.cover || '');
    const urls = hay.match(/https?:\/\/[^"'\s)]*firebasestorage\.googleapis\.com[^"'\s)]*/gi) || [];
    if (!urls.length) return;
    zajistiStorage().then(ulozne => {
      if (!ulozne) return;
      urls.forEach(u => { try { ulozne.refFromURL(u).delete().catch(() => {}); } catch (er) {} });
    });
  };
  const _purgeOne = id => {
    const e = journal.find(x => x.id === id);
    if (!e) return;
    _deleteStorageFor(e);
    rememberPurged(id); // brána proti opětovnému nahrání přes sync
    setJournal(j => j.filter(x => x.id !== id)); // pryč z lokálního stavu
    if (kosRef.current) delete kosRef.current[id];
    if (FIREBASE_ON && fbDb && user) {
      // me500: smaže ze všech tří kolekcí (koš, koncepty, hlavní) a uvolní místo v počítadle příspěvků
      smazPrispevek(DENIK_DATA.replace(/\/$/, ''), id).catch(err => {
        console.warn(T('Galerie: trvalé smazání z cloudu selhalo (zkontroluj pravidla Firestore)'), err);
      });
    }
  };

  /* me649: nový příspěvek zavřený prázdný se neukládá. „+ New entry“ hned založí koncept (kvůli ukládání
     za chodu), takže po zavření bez psaní zůstávala na zdi karta Draft / Untitled. Když se editor zavře
     (jakkoli: šipka, jiná stránka, listování) a koncept nemá nic: žádný nadpis, text, fotku, štítek ani
     jiné vyplněné pole, smaže se natrvalo. Kontrola běží až po vykreslení, kdy už je ve stavu i poslední
     rozepsaný text (zavření ho předtím propíše), a neprázdný koncept se nikdy nesmaže. */
  const jePrazdnyKoncept = e => {
    if (!e || !e.koncept || e.deleted || e.purged) return false;
    if (String(e.title || '').trim() || e.cover) return false;
    const ZAKLAD = ['id', 'date', 'title', 'notes', 'deleted', 'koncept', 'createdAt', 'updatedAt', 'cover'];
    for (const k of Object.keys(e)) {
      if (ZAKLAD.indexOf(k) >= 0) continue;
      const v = e[k];
      if (v === undefined || v === null || v === '' || v === false) continue;
      if (Array.isArray(v) && !v.length) continue;
      if (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length) continue;
      return false; // cokoli dalšího (štítky, kolekce, odkaz, připnutí…) znamená, že koncept něco má
    }
    const tmp = document.createElement('div');
    tmp.innerHTML = sanitizeRichHtml(e.notes || '');
    if ((tmp.textContent || '').replace(/[\s​ ]/g, '')) return false;
    if (tmp.querySelector('*:not(div):not(p):not(br):not(span)')) return false; // fotka, karta, seznam, nadpis…
    return true;
  };
  const predchoziEditRef = useRef(null);
  useEffect(() => {
    const pred = predchoziEditRef.current;
    predchoziEditRef.current = journalEdit;
    if (!pred || pred === journalEdit) return;
    const e = journalRef.current.find(x => x.id === pred);
    if (!jePrazdnyKoncept(e)) return;
    clearTimeout(jTimers.current[pred]); delete jTimers.current[pred]; // ať doběhlý zápis koncept nevzkřísí
    pendingWritesRef.current.delete(pred);
    _purgeOne(pred);
  }, [journalEdit]);

  /* ---------- listování ←/→ mezi záznamy (klávesy + swipe na mobilu) ---------- */
  // stejné pořadí jako výchozí mřížka: připnuté nahoře, pak od nejnovějšího
  const _browseOrder = js => (js || []).filter(e => !e.deleted && !e.purged).slice().sort((a, b) => {
    if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
    return a.date > b.date ? -1 : a.date < b.date ? 1 : (b.createdAt || 0) - (a.createdAt || 0);
  });
  // me602: z karet na stránce se listuje jen kartami toho bloku (v jejich pořadí)
  const poradiListovani = js => {
    const vse = _browseOrder(js);
    const zs = zeStrankyRef.current;
    const id = journalEditRef.current;
    if (!zs || !id || zs.ids.indexOf(id) === -1) return vse;
    const podleId = {};
    vse.forEach(e => { podleId[e.id] = e; });
    return zs.ids.map(x => podleId[x]).filter(Boolean);
  };
  const journalEditRef = useRef(journalEdit);
  journalEditRef.current = journalEdit;
  // s86: chvíli po otevření záznamu si prohlížeč potichu stáhne fotku předchozího
  // a dalšího, takže listování šipkou už na nic nečeká. Jen pro návštěvníka;
  // správce má v editoru originály.
  useEffect(() => {
    if (!journalEdit || canEdit) return;
    const t = setTimeout(() => {
      const order = poradiListovani(journalRef.current);
      const i = order.findIndex(x => x.id === journalEdit);
      if (i === -1) return;
      [order[i + 1], order[i - 1]].forEach(z => {
        // me296: detail ukazuje hlavně úvodní fotku (cover); dřív se předem stahovala jen první fotka z textu
        const u = !z ? '' : (z.cover && /^https:\/\//i.test(z.cover) ? detailImg(z.cover) : prvniFotkaDetailu(z.notes));
        if (u) { const im = new Image(); im.decoding = 'async'; im.src = u; }
      });
    }, 300);
    return () => clearTimeout(t);
  }, [journalEdit]);
  const uiRef = useRef({});
  uiRef.current = { reader, dialog: !!dialog, showPrefs };
  const _navTo = dir => {
    const id = journalEditRef.current;
    if (!id) return;
    const u = uiRef.current;
    if (u.reader || u.dialog || u.showPrefs) return; // čtečka/dialogy mají přednost
    const order = poradiListovani(journalRef.current);
    const i = order.findIndex(x => x.id === id);
    if (i === -1) return;
    const t = order[i + dir];
    if (t) goJournalEntry(t.id);
  };
  useEffect(() => {
    const onKey = e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (!journalEditRef.current) return;
      const a = document.activeElement;
      if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable)) return; // při psaní nelistovat
      e.preventDefault();
      _navTo(e.key === 'ArrowRight' ? 1 : -1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    let sx = null, sy = null, ok = false;
    const start = e => {
      ok = false;
      if (!journalEditRef.current || !e.touches || e.touches.length !== 1) return;
      const t = e.target;
      if (t.closest && t.closest('input, textarea, [contenteditable="true"], .rte, button, a')) return;
      sx = e.touches[0].clientX; sy = e.touches[0].clientY; ok = true;
    };
    const end = e => {
      if (!ok || sx == null) return;
      const c = e.changedTouches && e.changedTouches[0];
      if (!c) return;
      const dx = c.clientX - sx, dy = c.clientY - sy;
      sx = null;
      if (Math.abs(dx) > 70 && Math.abs(dy) < 45) _navTo(dx < 0 ? 1 : -1);
    };
    document.addEventListener('touchstart', start, { passive: true });
    document.addEventListener('touchend', end);
    return () => { document.removeEventListener('touchstart', start); document.removeEventListener('touchend', end); };
  }, []);

  /* ---------- odvozená data + render ---------- */
  const journalEntry = journalEdit ? journal.find(x => x.id === journalEdit && !x.deleted) || null : null;
  // všechny použité tagy (pro nabídku v editoru záznamu)
  const journalTags = [];
  journal.forEach(e => {
    if (!e.deleted) (e.tags || []).forEach(t => {
      if (!journalTags.some(x => x.toLowerCase() === t.toLowerCase())) journalTags.push(t);
    });
  });
  journalTags.sort((a, b) => a.localeCompare(b, 'cs'));
  const readerEntry = reader ? journal.find(x => x.id === reader) : null;
  const canEdit = !FIREBASE_ON || !!user;

  /* ---------- me78: záznam má vlastní adresu (/slug) ---------- */
  // The quick row on the wall offers Now only while the page is published and has room.
  const nowNaZdi = canEdit && strankyVse.find(s => s.now && s.stav === 'publikovano');
  // Adresy, které už patří stránkám deníku (i jejich staré adresy).
  const obsazeneAdresy = strankyVse.reduce((a, st) => a.concat([st.slug], st.aliasy || []), []);
  const slugCesty = cleanPageSlug(String(cesta || '').replace(/^\/+|\/+$/g, ''));
  // me188: adresa míří na stránku nebo záznam, který se ještě načítá. Dřív se mezitím
  // na okamžik ukázala úvodní mřížka deníku a pak teprve stránka, takže to poskočilo.
  // Teď je do té doby prázdno; když se nic nenajde, ukáže se úvod jako dřív.
  const naSeznamu = slugCesty === SEZNAM_SLUG;
  // me784: a post or an ordinary page is open: get the notes of the Log that may link here
  const ctuText = !!journalEntry || !!(otevrenaStranka && !otevrenaStranka.log && !otevrenaStranka.now && !otevrenaStranka.links && !otevrenaStranka.me && !otevrenaStranka.odkaz);
  const logyKlic = verejne.filter(s => s.log).map(s => s.id).join();
  useEffect(() => { if (ctuText && strankyNacteno && logyKlic) nactiZapisyLogu(!!user && canEdit); }, [ctuText, strankyNacteno, logyKlic, !!user && canEdit]);
  const zobrazSeznam = naSeznamu && strankyNacteno && !otevrenaStranka && ukazSeznam && (!FIREBASE_ON || metaNacteno);
  const cekamNaSeznam = naSeznamu && !otevrenaStranka && (!strankyNacteno || (FIREBASE_ON && !metaNacteno));
  const cekamNaCestu = !zobrazSeznam && (!pismaZnama || cekamNaSeznam || !otevrenaStranka && !journalEntry && (
    (slugCesty && (!strankyNacteno || jSync === 'load' || journal.some(x => !x.deleted && x.slug === slugCesty)))
    || (journalEdit && jSync === 'load')
    // me764: the journal's own address waits for the pages too: one of them may be home (me763), and without this
    // the wall and its quote flashed for a moment before Me or Now took their place
    || (!slugCesty && !journalEdit && FIREBASE_ON && DENIK !== 'blog' && !strankyNacteno)));
  // 1) Někdo otevřel adresu /slug: najdi záznam a ukaž ho.
  useEffect(() => {
    if (journalEdit || otevrenaStranka || !slugCesty) return;
    if (slugCesty === SEZNAM_SLUG && (!metaNacteno || ukazSeznam)) return;
    const z = journal.find(x => !x.deleted && x.slug === slugCesty);
    if (z) setJournalEdit(z.id);
  }, [journal, journalEdit, slugCesty, otevrenaStranka, metaNacteno, ukazSeznam]);
  // 2) Otevřený záznam s adresou má v adresním řádku /slug místo #journal/<id>.
  //    Záznam bez adresy zůstává na #journal/<id> jako dřív.
  const _slugZaznamu = journalEntry && journalEntry.slug && obsazeneAdresy.indexOf(journalEntry.slug) === -1 ? journalEntry.slug : '';
  useEffect(() => {
    if (!journalEntry || otevrenaStranka) return;
    if (_slugZaznamu) {
      const cil = '/' + _slugZaznamu;
      if (cestaDeniku() !== cil || location.hash) history.replaceState(null, '', adresaDeniku(cil));
      if (cesta !== cil) setCesta(cil);
    } else if (cesta !== '/') {
      history.replaceState(null, '', adresaDeniku('/') + '#journal/' + journalEntry.id);
      setCesta('/');
    }
  }, [journalEntry && journalEntry.id, _slugZaznamu, cesta, !!otevrenaStranka]);
  // 3) Titulek, popis a adresa otevřeného záznamu v hlavičce stránky.
  //    (Vyhledávačům a náhledům při sdílení je posílá už Worker; tohle drží
  //    stejné údaje i po přechodu uvnitř aplikace.)
  const _seoZaznamu = journalEntry && !otevrenaStranka ? [
    titulekZaznamu(journalEntry),
    String(journalEntry.seoPopis || '').trim() || popisZeZaznamu(journalEntry, 160),
    _slugZaznamu, journalEntry.date || ''
  ].join('\u0001') : '';
  useEffect(() => {
    if (!_seoZaznamu) return;
    const casti = _seoZaznamu.split('\u0001');
    const titulek = casti[0] || document.title;
    const popis = casti[1] || seoDescription;
    const adresa = location.origin + adresaDeniku(casti[2] ? '/' + casti[2] : '/');
    const setContent = (selector, value) => {
      const node = document.querySelector(selector);
      if (node) node.setAttribute('content', value);
    };
    document.title = titulek;
    setContent('meta[name="description"]', popis);
    setContent('meta[property="og:title"]', titulek);
    setContent('meta[property="og:description"]', popis);
    setContent('meta[property="og:url"]', adresa);
    setContent('meta[name="twitter:title"]', titulek);
    setContent('meta[name="twitter:description"]', popis);
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.setAttribute('href', adresa);
    const structured = document.getElementById('site-structured-data');
    if (structured) structured.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: titulek,
      url: adresa,
      description: popis,
      datePublished: casti[3] || undefined
    });
  }, [_seoZaznamu, seoTitle, seoDescription, jazyk, journalEdit]);

  const _ord = journalEntry ? poradiListovani(journal) : [];
  const _idx = journalEntry ? _ord.findIndex(x => x.id === journalEntry.id) : -1;
  const navPrev = _idx > 0 ? () => goJournalEntry(_ord[_idx - 1].id) : null;
  const navNext = _idx >= 0 && _idx < _ord.length - 1 ? () => goJournalEntry(_ord[_idx + 1].id) : null;
  // Uložení SEO celého webu (zůstává v původním meta dokumentu galerie-v2/about).
  const ulozSeoWebu = (t, p) => saveAbout(aboutTitle, aboutHtml, t, p);

  // ---------- Nastavení → Štítky: přehled, přejmenování a smazání ----------
  // Štítek žije jen v záznamech (pole tags). Přejmenování ho přepíše ve všech záznamech
  // (i v koši) a v kolekcích, které se podle něj plní; když nový název už existuje, štítky
  // se spojí. Smazání ho ze záznamů odebere, záznamy zůstávají.
  const _ns = s => String(s || '').trim().toLowerCase();
  const prehledStitku = (() => {
    const m = {};
    journal.forEach(e => { if (e.deleted || e.purged) return; (e.tags || []).forEach(t => { const k = _ns(t); if (!k) return; if (!m[k]) m[k] = { nazev: t, pocet: 0 }; m[k].pocet++; }); });
    return Object.keys(m).map(k => m[k]).sort((x, y) => y.pocet - x.pocet || x.nazev.localeCompare(y.nazev, 'cs'));
  })();
  const _prepisStitekVKolekcich = (stary, novy) => {
    const cols = collections || [];
    if (!cols.some(c => (c.tags || []).some(t => _ns(t) === _ns(stary)))) return;
    saveCollections(cols.map(c => {
      if (!(c.tags || []).some(t => _ns(t) === _ns(stary))) return c;
      const tags = [];
      c.tags.forEach(t => { const v = _ns(t) === _ns(stary) ? novy : t; if (v && !tags.some(y => _ns(y) === _ns(v))) tags.push(v); });
      return { ...c, tags };
    }));
  };
  const prejmenujStitek = (stary, novy) => {
    const cil = String(novy || '').replace(/^#+/, '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!cil || !_ns(stary) || cil === String(stary)) return '';
    journal.filter(x => !x.purged && (x.tags || []).some(t => _ns(t) === _ns(stary))).forEach(e => {
      const tags = [];
      (e.tags || []).forEach(t => { const v = _ns(t) === _ns(stary) ? cil : t; if (!tags.some(y => _ns(y) === _ns(v))) tags.push(v); });
      upsertJournal({ ...e, tags });
    });
    _prepisStitekVKolekcich(stary, cil);
    return cil;
  };
  // ---------- Nastavení → Kolekce: přehled, přejmenování, ikona, smazání, založení ----------
  const prehledKolekci = (collections || []).map(c => ({
    id: c.id, name: c.name || '', emoji: c.emoji || '', jenStranky: c.jenStranky === true,
    pocet: journal.filter(e => !e.deleted && !e.purged && (c.excludeIds || []).indexOf(e.id) === -1
      && ((c.entryIds || []).indexOf(e.id) !== -1 || (e.tags || []).some(t => (c.tags || []).some(ct => _ns(ct) === _ns(t))))).length
  })).sort((x, y) => y.pocet - x.pocet || x.name.localeCompare(y.name, 'cs'));
  // false = název už má jiná kolekce (nepřejmenuje se, nezaloží se druhá stejná)
  const prejmenujKolekci = (id, nazev) => {
    const nm = String(nazev || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    const cols = collections || [];
    if (!nm || cols.some(c => c.id !== id && _ns(c.name) === _ns(nm))) return false;
    saveCollections(cols.map(c => c.id === id ? { ...c, name: nm } : c));
    return true;
  };
  const ikonaKolekce = (id, znak) => {
    const z = emojiKolekce(znak);
    saveCollections((collections || []).map(c => { if (c.id !== id) return c; const n = { ...c }; if (z) n.emoji = z; else delete n.emoji; return n; }));
  };
  const smazKolekci = id => saveCollections((collections || []).filter(c => c.id !== id));
  // me569: "only on pages": the collection's posts leave the journal, RSS and the shared wall; Posts blocks on pages still show them
  const jenNaStrankachKolekce = (id, zap) => saveCollections((collections || []).map(c => {
    if (c.id !== id) return c; const n = { ...c }; if (zap) n.jenStranky = true; else delete n.jenStranky; return n;
  }));
  const novaKolekce = (nazev, znak) => {
    const nm = String(nazev || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    const cols = collections || [];
    if (!nm || cols.some(c => _ns(c.name) === _ns(nm))) return false;
    const n = { id: uid(), name: nm, entryIds: [], tags: [] };
    const z = emojiKolekce(znak); if (z) n.emoji = z; // me705: icon chosen when the collection is made
    saveCollections([...cols, n]);
    return true;
  };
  const smazStitek = stary => {
    if (!_ns(stary)) return;
    journal.filter(x => !x.purged && (x.tags || []).some(t => _ns(t) === _ns(stary)))
      .forEach(e => upsertJournal({ ...e, tags: (e.tags || []).filter(t => _ns(t) !== _ns(stary)) }));
    _prepisStitekVKolekcich(stary, '');
  };

  // me568: first steps for the owner of a new journal (photo, words, quote, About page).
  // Only on a journal with at most 3 posts, once posts, pages and meta are loaded,
  // until all four are done or the owner closes it (remembered in this browser).
  const PRVNI_KROKY_KLIC = 'nothings-prvni-kroky-skryte:' + (DENIK || 'denik');
  /* me621: jednorázový převod What changed do Logu. Stránka What changed v denících je zrušená;
     když majitel otevře deník a v denik/<jméno>/zmeny ještě má zápisy, založí se Log „What changed“
     na adrese /changes (záložky = použité druhy pod jejich anglickými názvy, věta a název z meta),
     zápisy se zkopírují se stejným dnem, pořadím a odkazy, a teprve po úspěšném zkopírování všech
     se staré smažou (tím se převod nespustí znovu). Zveřejní se, jen když byla stránka zapnutá. */
  const prevodZmenRef = useRef(false);
  useEffect(() => {
    if (!FIREBASE_ON || !fbDb || !user || !canEdit || !strankyNacteno || jSync !== 'ok' || prevodZmenRef.current) return;
    prevodZmenRef.current = true;
    (async () => {
      const snap = await fbDb.collection(ZMENY_COL).get();
      const stare = snap.docs.map(d => ({ id: d.id, ...(d.data() || {}) }))
        .filter(z => typeof z.text === 'string' && z.text && /^\d{4}-\d{2}-\d{2}-([1-9]|1[0-9]|20)$/.test(z.id));
      if (!stare.length) return;
      const NAZVY = { New: 'New', Fixed: 'Made it', Noticed: 'Noticed', Better: 'Joy', Safety: 'Plan', Tip: 'Tip' };
      const zalozky = Object.keys(NAZVY).filter(k => stare.some(z => z.druh === k)).map(k => NAZVY[k]);
      const metaDoc = await journalCol().doc(CREDO_META_ID).get();
      const m = (metaDoc.exists && metaDoc.data()) || {};
      const nazev = (typeof m.zmenyNazev === 'string' && m.zmenyNazev.trim()) ? m.zmenyNazev.trim().slice(0, ZMENY_NAZEV_MAX) : 'What changed';
      const uvod = typeof m.zmenyUvod === 'string' ? m.zmenyUvod.replace(/\s+/g, ' ').trim().slice(0, LOG_UVOD_MAX) : '';
      // Log z dřívějšího nedokončeného převodu se použije znovu (zápisy se jen přepíšou stejnými)
      let log = strankyVse.find(x => x.log && x.slug === ZMENY_SLUG);
      if (!log) log = await novaStranka({ log: true, nazev: nazev, slug: ZMENY_SLUG });
      log = await ulozStranku({ ...log, nazev: log.nazev || nazev, log: { zalozky: zalozky, uvod: uvod } }, log.stav || 'koncept');
      const cas = firebase.firestore.FieldValue.serverTimestamp();
      for (const z of stare) {
        const text = z.text.slice(0, LOG_TEXT_MAX);
        const o = cisteOdkazyZmeny(z.odkazy, text);
        const den = z.id.split('-').slice(0, 3).join('-');
        await fbDb.collection(LOG_ZAPISY_COL(log.id)).doc(z.id).set(Object.assign({ text: text, den: den, createdAt: cas, updatedAt: cas },
          NAZVY[z.druh] ? { zalozka: NAZVY[z.druh] } : {}, o.length ? { odkazy: o } : {}));
      }
      if (m.zmenyStranka === true && log.stav === 'koncept') log = await ulozStranku({ ...log, vMenu: true }, 'publikovano');
      for (const z of stare) await fbDb.collection(ZMENY_COL).doc(z.id).delete();
      console.info('me621: What changed převeden do Logu', log.slug, stare.length);
    })().catch(e => { console.warn('me621 převod What changed', e); });
  }, [user, canEdit, strankyNacteno, jSync]);
  /* me624: nový deník nezačíná úplně prázdný. Při první návštěvě majitele, když deník nemá žádný
     příspěvek ani stránku, se založí koncept Logu (me640: jen „Log“ na /log; dřív i About a název What changed)
     se záložkami New, Made it a Joy. Návštěvníci koncepty nevidí. Jednou na zařízení (localStorage),
     a jen když v deníku opravdu nic není (smazané stránky leží v koši, ten se počítá taky). */
  const zacatekRef = useRef(false);
  /* me659: první Log nebo Now se zakládá jen jednou, i když se sejde začátek deníku a tlačítko Open z prvních kroků.
     Založená stránka se hned přidá mezi koncepty, aby ji šlo ukázat dřív, než ji vrátí cloud. */
  const zakladaSeRef = useRef({});
  const zalozJednou = druh => {
    if (!zakladaSeRef.current[druh]) {
      const uklid = () => { zakladaSeRef.current[druh] = null; };
      zakladaSeRef.current[druh] = novaStranka({ [druh]: true }).then(nova => { // druh: 'log' | 'now' | 'links' (me672)
        if (nova && nova.id) setKoncepty(k => k.some(x => x.id === nova.id) ? k : k.concat([nova]));
        setTimeout(uklid, 5000);
        return nova;
      }, e => { uklid(); throw e; });
    }
    return zakladaSeRef.current[druh];
  };
  useEffect(() => {
    if (!FIREBASE_ON || !fbDb || !user || !canEdit || DENIK === 'blog' || !strankyNacteno || !metaNacteno || jSync !== 'ok' || !jZeServeru || zacatekRef.current) return;
    zacatekRef.current = true;
    const klic = 'nothings-zacatek-' + DENIK;
    try { if (localStorage.getItem(klic) === '1') return; } catch (e) {}
    if (journal.length > 0 || strankyVse.length > 0 || String(credo || '').trim()) return;
    (async () => {
      const kos = await kolekceStavu('kos').limit(1).get();
      if (!kos.empty) return;
      try { localStorage.setItem(klic, '1'); } catch (e) {}
      // me640: About se už nezakládá (uživatel ho v prvních krocích nechce), jen obyčejný Log na /log
      // (dřív „What changed“ na /changes; What changed v denících už není, me621)
      await zalozJednou('log');
    })().catch(e => { console.warn('me624 začátek deníku', e); });
  }, [user, canEdit, strankyNacteno, metaNacteno, jSync, jZeServeru]);
  const [prvniKrokySkryte, setPrvniKrokySkryte] = useState(() => { try { return localStorage.getItem(PRVNI_KROKY_KLIC) === '1'; } catch (e) { return false; } });
  const zivePrispevky = journal.filter(x => !x.deleted && !x.purged);
  const krokyStav = {
    // me640: Log a Now (hotovo = aspoň jeden zápis / řádek, i v konceptu; zjišťuje efekt níž)
    log: false,
    now: false,
    // me780: the Me page counts as done as soon as anything is on it, a draft too
    me: strankyVse.some(x => x.me && !!(x.me.jmeno || String(x.me.text || '').trim() || x.me.foto || x.me.email || (x.me.odkazy || []).length)),
    // me568: home-screen step only where it can be done (a phone in the browser, see js/instalace.js)
    plochaJde: !!(typeof window !== 'undefined' && window.nothingsInstalace),
    plocha: false
  };
  const [naPlocheHotovo, setNaPlocheHotovo] = useState(false);
  useEffect(() => { const f = () => setNaPlocheHotovo(true); window.addEventListener('appinstalled', f); return () => window.removeEventListener('appinstalled', f); }, []);
  krokyStav.plocha = naPlocheHotovo || (krokyStav.plochaJde && !window.nothingsInstalace.dostupna());
  /* me640: kroky Log a Now. Zápisy a řádky se čtou jen na otevřené stránce, proto se tu jednou
     zeptáme, jestli má některý Log aspoň jeden zápis a některá Now aspoň jeden řádek. Znovu po návratu
     ze stránky (otevrenaStranka) a při změně seznamu stránek. Jen pro majitele nového deníku. */
  const [logNowHotovo, setLogNowHotovo] = useState({ log: false, now: false, zjisteno: false });
  const logIds = strankyVse.filter(x => x.log).map(x => x.id).join(',');
  const nowIds = strankyVse.filter(x => x.now).map(x => x.id).join(',');
  const otevrenaId = otevrenaStranka ? otevrenaStranka.id : '';
  useEffect(() => {
    if (!FIREBASE_ON || !fbDb || !user || !canEdit || DENIK === 'blog' || zivePrispevky.length > 3) return;
    let pryc = false;
    const maRadek = async (ids, col) => {
      for (const id of ids) {
        try { const q = await fbDb.collection(col(id)).limit(1).get(); if (!q.empty) return true; } catch (e) {}
      }
      return false;
    };
    (async () => {
      const log = await maRadek(logIds ? logIds.split(',') : [], LOG_ZAPISY_COL);
      const now = await maRadek(nowIds ? nowIds.split(',') : [], NOW_RADKY_COL);
      if (!pryc) setLogNowHotovo({ log, now, zjisteno: true });
    })();
    return () => { pryc = true; };
  }, [user, canEdit, logIds, nowIds, otevrenaId, zivePrispevky.length > 3]);
  krokyStav.log = logNowHotovo.log;
  krokyStav.now = logNowHotovo.now;
  // me780: the welcome only shows the places a new owner would not notice (Me, Now, Log, on a phone the home screen).
  // The first post and the quote are asked for by the row and the pale quote above it.
  const krokyHotovo = krokyStav.me && krokyStav.log && krokyStav.now && (!krokyStav.plochaJde || krokyStav.plocha);
  // me640: otevřít první Log nebo Now; když chybí, založit koncept
  const otevriNeboZaloz = async druh => {
    const vse = strankyVse.filter(x => x[druh]);
    const stara = vse[0];
    if (stara) { goStranka(stara.slug); return; }
    try {
      const nova = await zalozJednou(druh);
      if (nova && nova.slug) goStranka(nova.slug);
    } catch (e) { alert((e && e.message) || T('Stránku se nepodařilo založit.')); }
  };
  // me780: Hide is kept with the journal (meta.pruvodce.kroky), so it holds on every device; the old per-browser mark still counts
  const prvniKroky = (FIREBASE_ON && user && canEdit && DENIK !== 'blog' && !prvniKrokySkryte && pruvodceStav.kroky !== true && !krokyHotovo
    && jSync === 'ok' && jZeServeru && strankyNacteno && metaNacteno && zivePrispevky.length <= 3) ? {
    ...krokyStav,
    ceka: !logNowHotovo.zjisteno, // until Log and Now are known, neither the welcome nor "No entries yet"
    nazvy: ['me', 'now', 'log'].reduce((v, d) => { const s = strankyVse.find(x => x[d]); v[d] = (s && s.nazev) || { me: 'Me', now: 'Now', log: 'Log' }[d]; return v; }, {}),
    onMe: () => otevriNeboZaloz('me'),
    onLog: () => otevriNeboZaloz('log'),
    onNow: () => otevriNeboZaloz('now'),
    onPlocha: () => { try { window.nothingsInstalace && window.nothingsInstalace.spust(); } catch (e) {} },
    onZavri: () => { setPrvniKrokySkryte(true); try { localStorage.setItem(PRVNI_KROKY_KLIC, '1'); } catch (e) {} savePruvodce({ kroky: true }); }
  } : null;

  /* me640: menu majitele. Bledé ukázky Now a Log (od me664 natrvalo, viz ukazkaVMenu níže), které otevřou
     nebo založí koncept; a dokud si ho majitel sám nevypne, položka Guide (průvodce = stránky Features).
     Návštěvník nic z toho nevidí. */
  const pruvodceJde = FIREBASE_ON && !!user && canEdit && DENIK !== 'blog' && !strankyVse.some(x => x.slug === PRUVODCE_SLUG);
  const pruvodceZapnuty = pruvodceJde && pruvodceStav.vypnuto !== true;
  const pruvodceNovinka = t => !!(pruvodceStav[t.k] && pruvodceStav[t.k] < t.zmena);
  /* me664: a journal has one Log and one Now, so their pale samples stay in the owner's menu for good,
     not only while the first steps run: until the page is published or lies in the trash (then it exists,
     Edit pages holds it). A draft keeps the sample, and the sample opens the draft. */
  const ukazkaVMenu = druh => FIREBASE_ON && !!user && canEdit && DENIK !== 'blog' && strankyNacteno
    && !stranky.some(x => x[druh]) && !strankyKos.some(x => x[druh]) && !menuSeZmenami.some(x => x[druh]);
  const menuMajitele = !canEdit ? menuSeZmenami : menuSeZmenami.concat(
    ukazkaVMenu('now') ? [{ id: '_uk-now', nazev: 'Now', ukazka: true, akce: () => otevriNeboZaloz('now') }] : [],
    ukazkaVMenu('log') ? [{ id: '_uk-log', nazev: 'Log', ukazka: true, akce: () => otevriNeboZaloz('log') }] : [],
    ukazkaVMenu('links') ? [{ id: '_uk-links', nazev: 'Links', ukazka: true, akce: () => otevriNeboZaloz('links') }] : [], // me672
    ukazkaVMenu('me') ? [{ id: '_uk-me', nazev: 'Me', ukazka: true, akce: () => otevriNeboZaloz('me') }] : [], // me748
    pruvodceZapnuty ? [{ id: '_pruvodce', nazev: 'Guide', slug: PRUVODCE_SLUG, pruvodce: true, novinka: PRUVODCE.some(pruvodceNovinka) }] : []);
  const castiCesty = String(cesta || '').replace(/^\/+|\/+$/g, '').split('/');
  // me755: from the bottom of a page the next one opens at its top at once (a long smooth scroll up would look odd)
  const bezZdi = o => zedNaMe ? { predchozi: o.predchozi && o.predchozi.jeZed ? null : o.predchozi, dalsi: o.dalsi && o.dalsi.jeZed ? null : o.dalsi } : o; // me790
  const pataStranky = slug => /*#__PURE__*/React.createElement(SousedniStranky, { ...bezZdi(sousediVMenu(slug)),
    onStranka: s => { otevriZNabidky(s); window.scrollTo({ top: 0, behavior: 'instant' }); } });
  const zobrazPruvodce = pruvodceZapnuty && castiCesty[0] === PRUVODCE_SLUG;
  const temaPruvodce = (PRUVODCE.find(t => t.k === castiCesty[1]) || PRUVODCE[0]).k;
  /* me721: everything. The switch is offered to the owner of a journal with enough in it (or one that already
     has it on, so it can always be turned off). The page exists only while it is on and there is still enough. */
  const everythingJde = FIREBASE_ON && !!user && canEdit && DENIK !== 'blog' && metaNacteno && (dostObsahu || everythingZap);
  const naEverything = FIREBASE_ON && DENIK !== 'blog' && castiCesty.length === 1 && castiCesty[0] === EVERYTHING_SLUG && !otevrenaStranka;
  const cekamNaEverything = naEverything && (!metaNacteno || jSync === 'load' || !strankyNacteno);
  const zobrazEverything = naEverything && !cekamNaEverything && everythingZap && dostObsahu;
  const goPruvodce = k => {
    const cil = '/' + PRUVODCE_SLUG + '/' + k;
    if (cestaDeniku() !== cil || location.hash) history.pushState(null, '', adresaDeniku(cil));
    setJournalEdit(null); setCesta(cil);
  };
  // me521: menu vlastníka (≡) i na stránkách, seznamu stránek a What changed
  const vlastnik = canEdit ? {
    onPrefs: () => setShowPrefs(true),
    onStranky: () => setShowStranky(true),
    onKos: () => { setKosZJineStranky(true); if (domovska) goJournal(); else goHome(); }, // me770: the trash opens on the wall
    onBackup: downloadBackup,
    onSignOut: user ? signOut : null,
    onNew: newJournalEntry
  } : null;
  return /*#__PURE__*/React.createElement(React.Fragment, null, canEdit && showStranky && /*#__PURE__*/React.createElement(PrehledStranek, {
    stranky: stranky.concat(koncepty),
    kos: strankyKos,
    onNova: novaStranka,
    onNovyWeb: novyWeb,
    onUloz: (st, novyStav) => ulozStranku(st, novyStav),
    onDoKose: st => Promise.resolve(doKoseStranku(st)),
    onObnov: obnovStranku,
    onSmazNatrvalo: smazStrankuNatrvalo,
    // me539: stránka z přehledu se otevře rovnou v editoru a po jeho zavření se vrátí přehled
    onOtevri: slug => { const st = strankyVse.find(x => x.slug === slug); setZPrehledu(st ? st.id : null); setShowStranky(false); goStranka(slug); },
    onPrejmenujSkupinu: prejmenujSkupinu,
    onZavri: () => setShowStranky(false),
    // me538: lišta s menu jako na ostatních stránkách; akce z menu nejdřív zavřou přehled
    lista: {
      onHome: () => { setShowStranky(false); goHome(); },
      menuStranky: menuMajitele,
      onStranka: st => { setShowStranky(false); otevriZNabidky(st); },
      jazyk: jazyk,
      onJazyk: zmenJazyk,
      vlastnik: vlastnik && {
        ...vlastnik,
        onPrefs: () => setShowPrefs(true), // me539: nastavení nad přehledem, po zavření zůstane přehled
        onStranky: () => {},
        onKos: () => { setShowStranky(false); vlastnik.onKos(); },
        onSignOut: vlastnik.onSignOut && (() => { setShowStranky(false); vlastnik.onSignOut(); }),
        onNew: () => { setShowStranky(false); vlastnik.onNew(); }
      }
    },
    seznam: seznamMeta,
    vlastniStrankaSeznamu: vlastniStrankaSeznamu,
    onSeznam: saveSeznam,
    everything: everythingVidet ? everythingKde : null, // me722
    onEverything: saveEverythingKde
  }), showPrefs && /*#__PURE__*/React.createElement(Prefs, {
    prefs: prefs,
    set: setPrefs,
    onClose: () => setShowPrefs(false),
    pisma: canEdit ? { hodnota: pisma, zmen: savePisma } : null, // me779
    kartyText: canEdit ? { hodnota: kartyText, zmen: saveKartyText } : null,
    pruvodce: pruvodceJde ? { hodnota: pruvodceZapnuty, zmen: v => savePruvodce({ vypnuto: !v }) } : null, // me640
    everything: everythingJde ? { hodnota: everythingZap, zmen: saveEverything, adresa: adresaDeniku('/' + EVERYTHING_SLUG), sdileno: sdileno === true } : null, // me721, me730: sdileno = the journal is on the wall, so the second yes can be offered
    feed: canEdit && FIREBASE_ON ? { naStav: setSdileno, vyber: feedVyber, zmenVyber: saveFeedVyber } : null,
    seznamStranek: canEdit && !vlastniStrankaSeznamu ? { hodnota: seznamMeta.zapnuto, zmen: v => {
      // zapnutí: do menu, když je v něm místo, jinak do patičky; na konec pořadí
      const patch = !v ? { zapnuto: false } : seznamMeta.zapnuto ? {} : {
        zapnuto: true,
        vMenu: verejne.filter(s => s.vMenu).length < NEJVIC_V_MENU,
        vPaticce: verejne.filter(s => s.vMenu).length >= NEJVIC_V_MENU,
        poradi: (verejne.reduce((m, s) => Math.max(m, s.poradi || 0), 0) || 0) + 10
      };
      saveSeznam(patch).catch(() => alert(T('Změna se nepovedla. Zkus to prosím znovu.')));
    } } : null,
    spravaStranek: canEdit ? /*#__PURE__*/React.createElement(SpravaStranek, {
      stranky: stranky.concat(koncepty),
      kos: strankyKos,
      onNova: novaStranka,
      onUloz: (st, novyStav) => ulozStranku(st, novyStav),
      onDoKose: doKoseStranku,
      onObnov: obnovStranku,
      onSmazNatrvalo: smazStrankuNatrvalo,
      onOtevri: slug => { setShowPrefs(false); goStranka(slug); }
    }) : null,
    spravaKolekci: canEdit ? /*#__PURE__*/React.createElement(SpravaKolekci, {
      kolekce: prehledKolekci,
      onPrejmenuj: prejmenujKolekci,
      onEmoji: ikonaKolekce,
      onJenStranky: jenNaStrankachKolekce,
      onSmaz: smazKolekci,
      onNova: novaKolekce
    }) : null,
    spravaStitku: canEdit ? /*#__PURE__*/React.createElement(SpravaStitku, {
      stitky: prehledStitku,
      onPrejmenuj: prejmenujStitek,
      onSmaz: smazStitek
    }) : null,
    citat: canEdit ? /*#__PURE__*/React.createElement(CitatDeniku, {
      text: credo,
      onUloz: saveCredo
    }) : null,
    seoWebu: canEdit ? /*#__PURE__*/React.createElement(SeoWebu, {
      titulek: seoTitle,
      popis: seoDescription,
      onUloz: ulozSeoWebu
    }) : null,
    profily: canEdit ? /*#__PURE__*/React.createElement(ProfilyJinde, {
      text: profily,
      onUloz: saveProfily
    }) : null
  }), dialog && /*#__PURE__*/React.createElement(Modal, {
    dialog: dialog,
    onClose: () => setDialog(null)
  }), readerEntry && /*#__PURE__*/React.createElement(Reader, {
    entry: readerEntry,
    onClose: () => setReader(null),
    onSave: patch => upsertJournal({
      ...readerEntry,
      ...patch
    })
  }), zobrazPruvodce ? /*#__PURE__*/React.createElement(PruvodceStranka, {
    tema: temaPruvodce,
    stav: pruvodceStav,
    onTema: goPruvodce,
    onVideno: (k, den) => { if (pruvodceStav[k] !== den) savePruvodce({ [k]: den }); },
    onSkryt: () => { savePruvodce({ vypnuto: true }); goHome(); },
    vlastnik: vlastnik,
    user: user,
    onHome: goHome,
    onSignOut: signOut,
    menuStranky: menuMajitele,
    onStranka: otevriZNabidky,
    jazyk: jazyk,
    onJazyk: zmenJazyk
  }) : cekamNaEverything ? /*#__PURE__*/React.createElement("main", { className: "mym-cekam", "aria-busy": "true" }) : zobrazEverything ? /*#__PURE__*/React.createElement(EverythingStranka, {
    zaznamy: journal,
    stranky: verejne,
    onDomu: goHome,
    vlastnik: vlastnik,
    user: user,
    onSignIn: signIn,
    onSignOut: signOut,
    menuStranky: menuMajitele,
    onStranka: otevriZNabidky,
    jazyk: jazyk,
    onJazyk: zmenJazyk
  }) : cekamNaCestu ? /*#__PURE__*/React.createElement("main", { className: "mym-cekam", "aria-busy": "true" }) : zobrazSeznam ? /*#__PURE__*/React.createElement(SeznamStranek, {
    pata: pataStranky(SEZNAM_SLUG),
    vlastnik: vlastnik,
    stranky: verejne,
    skupiny: seznamMeta.skupiny || {},
    naSeznamu: seznamMeta.naSeznamu || {},
    canEdit: canEdit,
    user: user,
    uvod: seznamMeta.uvod,
    onUvod: v => saveSeznam({ uvod: String(v || '').replace(/\s+/g, ' ').trim().slice(0, ZMENY_UVOD_MAX) }),
    nazev: seznamMeta.nazev,
    onNazev: v => saveSeznam({ nazev: String(v || '').replace(/\s+/g, ' ').trim().slice(0, ZMENY_NAZEV_MAX) }),
    // me523: popisek stránky na seznamu = popis pro vyhledávače (seoPopis)
    onSkupina: prejmenujSkupinu,
    onPopis: (s, v) => ulozStranku({ ...s, seoPopis: String(v || '').replace(/\s+/g, ' ').trim().slice(0, POPIS_STRANKY_MAX) }, s.stav),
    onOtevri: goStranka,
    onHome: goHome,
    onSignIn: signIn,
    onSignOut: signOut,
    menuStranky: menuMajitele,
    onStranka: otevriZNabidky,
    jazyk: jazyk,
    onJazyk: zmenJazyk
  }) : otevrenaStranka && otevrenaStranka.now ? /*#__PURE__*/React.createElement(NowStranka, {
    onCoJe: pruvodceZapnuty ? () => goPruvodce('now') : null, // me755
    pata: pataStranky(otevrenaStranka.slug),
    key: 'now-' + otevrenaStranka.id,
    stranka: otevrenaStranka,
    radky: nowRadky,
    nacteno: nowNacteno,
    canEdit: canEdit,
    user: user,
    vlastnik: vlastnik,
    cile: canEdit ? cileOdkazuZmen() : [],
    logy: logyDeniku,
    onOdkaz: u => { if (u.charAt(0) === '#') goJournalEntry(decodeURIComponent(u.split('/')[1] || '')); else goStranka(u.slice(1)); },
    onPridejRadek: pridejRadekNow,
    onUpravRadek: upravRadekNow,
    onSmazRadek: smazRadekNow,
    onHotovo: hotovoNow,
    onPoradi: poradiNow,
    onSkupiny: ulozSkupinyNow,
    onUvod: ulozUvodNow,
    onPridejFotku: f => pridejFotkuNow(otevrenaStranka.id, f),
    onOdeberFotku: u => odeberFotkuNow(otevrenaStranka.id, u),
    onNechejFotku: u => nechejFotkuNow(otevrenaStranka.id, u),
    onLog: ulozLogNow,
    onZverejnit: canEdit && otevrenaStranka.stav === 'koncept' ? () => ulozOtevrenou({}, 'publikovano') : null,
    onHome: goHome,
    onSignIn: signIn,
    onSignOut: signOut,
    menuStranky: menuMajitele,
    onStranka: otevriZNabidky,
    jazyk: jazyk,
    onJazyk: zmenJazyk
  }) : otevrenaStranka && otevrenaStranka.me ? /*#__PURE__*/React.createElement(MeStranka, {
    pata: pataStranky(otevrenaStranka.slug),
    key: 'me-' + otevrenaStranka.id,
    stranka: otevrenaStranka,
    canEdit: canEdit,
    user: user,
    vlastnik: vlastnik,
    slozene: castiMe,
    onZed: () => { if (domovska) goStranka(ZED_SLUG); else goHome(); window.scrollTo({ top: 0, behavior: 'instant' }); }, // me790
    onPrispevek: (id, ids) => { otevriZeStranky(id, ids); window.scrollTo(0, 0); },
    onOdkaz: u => { if (u.charAt(0) === '#') goJournalEntry(decodeURIComponent(u.split('/')[1] || '')); else goStranka(u.slice(1)); },
    onUloz: ulozMe,
    profily: canEdit ? profily : '',
    onNazev: prejmenujMe,
    onFotka: nahrajFotkuMe,
    onZverejnit: canEdit && otevrenaStranka.stav === 'koncept' ? () => ulozOtevrenou({}, 'publikovano') : null,
    onHome: goHome,
    onSignIn: signIn,
    onSignOut: signOut,
    menuStranky: menuMajitele,
    onStranka: otevriZMe,
    jazyk: jazyk,
    onJazyk: zmenJazyk
  }) : otevrenaStranka && otevrenaStranka.links ? /*#__PURE__*/React.createElement(LinksStranka, {
    pata: pataStranky(otevrenaStranka.slug),
    key: 'links-' + otevrenaStranka.id,
    stranka: otevrenaStranka,
    odkazy: linksOdkazy,
    nacteno: linksNacteno,
    canEdit: canEdit,
    user: user,
    vlastnik: vlastnik,
    logy: logyDeniku,
    onPridej: pridejOdkazLinks,
    onUprav: upravOdkazLinks,
    onSmaz: smazOdkazLinks,
    onPoradi: poradiLinks,
    onSkupiny: ulozSkupinyLinks,
    onNazev: prejmenujLinks,
    onUvod: ulozUvodLinks,
    onDoLogu: posliOdkazDoLogu,
    onZverejnit: canEdit && otevrenaStranka.stav === 'koncept' ? () => ulozOtevrenou({}, 'publikovano') : null,
    onHome: goHome,
    onSignIn: signIn,
    onSignOut: signOut,
    menuStranky: menuMajitele,
    onStranka: otevriZNabidky,
    jazyk: jazyk,
    onJazyk: zmenJazyk
  }) : otevrenaStranka && otevrenaStranka.log ? /*#__PURE__*/React.createElement(LogStranka, {
    pata: pataStranky(otevrenaStranka.slug),
    key: 'log-' + otevrenaStranka.id,
    stranka: otevrenaStranka,
    zapisy: logZapisy,
    nacteno: logNacteno,
    canEdit: canEdit,
    user: user,
    vlastnik: vlastnik,
    cile: canEdit ? cileOdkazuZmen() : [],
    polozky: canEdit ? () => polozkyOdkazu('s:' + otevrenaStranka.id, true) : null, // me784
    onOdkaz: u => { if (u.charAt(0) === '#') goJournalEntry(decodeURIComponent(u.split('/')[1] || '')); else goStranka(u.slice(1)); },
    onPridej: pridejDoLogu,
    onUprav: upravVLogu,
    onSmaz: smazZLogu,
    onNazev: prejmenujLog,
    onUvod: ulozUvodLogu,
    onZalozky: ulozZalozkyLogu,
    vlastniLogy: logyZeZalozek.map(s => ({ id: s.id, nazev: s.nazev, slug: s.slug, tise: !!s.log.tise })), // me786
    onLog: goStranka,
    onUdelejLog: canEdit ? udelejLog : null,
    adresaLogu: adresaLoguZeZalozky,
    onUkazLog: ukazLogTady,
    onPresunute: logyZeZalozek.length && FIREBASE_ON && fbDb ? najdiPresunute : null,
    rodic: canEdit && rodicLogu && (rodicLogu.stav === 'publikovano' || otevrenaStranka.stav === 'koncept') ? rodicLogu.nazev : '',
    onVratit: vratLog,
    onZverejnit: canEdit && otevrenaStranka.stav === 'koncept' ? () => ulozOtevrenou({}, 'publikovano') : null,
    onAdresa: canEdit && otevrenaStranka.stav === 'publikovano' ? zmenAdresuLogu : null,
    onHome: goHome,
    onSignIn: signIn,
    onSignOut: signOut,
    menuStranky: menuMajitele,
    onStranka: otevriZNabidky,
    jazyk: jazyk,
    onJazyk: zmenJazyk
  }) : otevrenaStranka ? /*#__PURE__*/React.createElement(AboutPage, {
    extra: pataStranky(otevrenaStranka.slug),
    vlastnik: vlastnik,
    // me569: Posts blocks on the page draw cards from these
    zaznamy: journal,
    kolekce: collections || [],
    onOtevriZaznam: otevriZeStranky,
    odkazy: odkazyDeniku, // me784
    key: otevrenaStranka.id,
    stranka: otevrenaStranka,
    canEdit: canEdit,
    user: user,
    // me186: druhý údaj je nový stav (zveřejnit / vrátit do konceptů z editoru stránky)
    onSave: (zmeny, novyStav) => ulozStranku({ ...otevrenaStranka, ...zmeny,
      aliasy: cleanPageSlug(zmeny.slug) !== otevrenaStranka.slug
        ? [otevrenaStranka.slug].concat(otevrenaStranka.aliasy)
        : otevrenaStranka.aliasy
    }, novyStav).then(ulozena => {
      if (ulozena.slug !== otevrenaStranka.slug) {
        history.replaceState(null, '', adresaDeniku('/' + ulozena.slug));
        setCesta('/' + ulozena.slug);
      }
      return ulozena;
    }),
    upravitHned: canEdit && zPrehledu === otevrenaStranka.id,
    onDoKose: canEdit ? () => doKoseStranku(otevrenaStranka).then(() => { goHome(); setShowStranky(true); }) : null,
    onKonecUprav: canEdit && zPrehledu === otevrenaStranka.id ? () => { setZPrehledu(null); setShowStranky(true); } : null,
    onHome: goHome,
    onSignIn: signIn,
    onSignInPriprav: pripravPrihlaseni,
    onSignOut: signOut,
    menuStranky: menuMajitele,
    onStranka: otevriZNabidky,
    jazyk: jazyk,
    onJazyk: zmenJazyk
  }) : journalEntry ? (canEdit ? /*#__PURE__*/React.createElement(JournalDetail, {
    entry: journalEntry,
    onUpdate: patch => upsertJournal({
      ...journalEntry,
      ...patch
    }),
    onDelete: () => {
      softDeleteJournal(journalEntry.id);
      goJournal();
    },
    onKoncept: koncept => nastavKoncept(journalEntry.id, koncept),
    onPotvrd: () => potvrdZapis(journalEntry.id),
    odkazy: odkazyDeniku, // me784
    onBack: zeStranky ? zpetNaStranku : goJournal,
    zpetNa: zeStranky ? zeStranky.nazev || T('Zpět') : '',
    onHome: goHome,
    allTags: journalTags,
    allEntries: journal,
    obsazeneAdresy: obsazeneAdresy,
    kartyText: kartyText,
    vyberDoFeedu: canEdit && sdileno === true && feedVyber, // me599
    onOpen: goJournalEntry,
    onToTask: null,
    linkedTask: null,
    onOpenTask: null,
    collections: collections,
    setCollections: saveCollections
  }) : /*#__PURE__*/React.createElement(PublicDetail, {
    // me295: každý příspěvek vlastní instance; dřív se při „Next post“ / šipkách měnil jen obsah
    // a úvodní fotka si nesla třídu nacteno a obrázek z předchozího příspěvku (problikla stará fotka a stránka poskočila)
    key: journalEntry.id,
    entry: journalEntry,
    odkazy: odkazyDeniku, // me784
    // me287: další (starší) příspěvek ve stejném pořadí, jako listují šipky
    dalsi: (() => {
      const o = _ord, i = o.findIndex(x => x.id === journalEntry.id);
      const z = i >= 0 ? o[i + 1] : null;
      return z ? { nazev: String(z.title || '').trim(), onOpen: () => goJournalEntry(z.id) } : null;
    })(),
    // me322: předchozí (novější) příspěvek pro levou šipku na konci příspěvku (telefon)
    predchozi: (() => {
      const o = _ord, i = o.findIndex(x => x.id === journalEntry.id);
      const z = i > 0 ? o[i - 1] : null;
      return z ? { nazev: String(z.title || '').trim(), onOpen: () => goJournalEntry(z.id) } : null;
    })(),
    onBack: zeStranky ? zpetNaStranku : goJournal,
    zpetNa: zeStranky ? zeStranky.nazev || T('Zpět') : DENIK === 'blog' ? '' : 'Wall', // me771
    aktivniVMenu: zeStranky ? zeStranky.slug : domovska ? ZED_SLUG : '',
    onHome: goHome,
    user: user,
    onSignIn: signIn,
    onSignInPriprav: pripravPrihlaseni,
    onAbout: goAbout,
    menuStranky: menuMajitele,
    onStranka: otevriZNabidky,
    jazyk: jazyk,
    onJazyk: zmenJazyk
  })) : /*#__PURE__*/React.createElement(JournalPanel, {
    otevritKos: kosZJineStranky,
    onKosOtevren: () => setKosZJineStranky(false),
    canEdit: canEdit,
    credo: credo,
    onSaveCredo: saveCredo,
    onOptimize: genThumbs,
    onBackup: downloadBackup,
    onMediaRatio: canEdit ? (id, ar, opravit) => { const x = journal.find(z => z.id === id); if (!x || !(ar > 0)) return; if (x.ar && !(opravit && Math.abs(x.ar - ar) / ar > 0.03)) return; upsertJournal({ ...x, ar: Math.round(ar * 1000) / 1000 }); } : null,
    user: user,
    onSignIn: signIn,
    onSignInPriprav: pripravPrihlaseni,
    onSignOut: signOut,
    onAbout: goAbout,
    menuStranky: menuMajitele,
    onStranka: otevriZNabidky,
    jazyk: jazyk,
    onJazyk: zmenJazyk,
    entries: journal,
    onClose: () => { if (!domovska) goHome(); }, // me770: Esc on the wall stays on the wall, it must not jump to the home page
    onOpen: goJournalEntry,
    onNew: newJournalEntry,
    onCreate: createJournalEntry,
    onFotkaNow: nowNaZdi ? f => pridejFotkuNow(nowNaZdi.id, f) : null, // me751, me760: also when Now is full
    onCreateLink: createJournalLink,
    onDelete: softDeleteJournal,
    onRestore: restoreJournal,
    onPurge: _purgeOne,
    onEmptyTrash: () => journal.filter(x => x.deleted && !x.purged).map(x => x.id).forEach(id => _purgeOne(id)),
    onRead: openReader,
    onPin: id => {
      const e = journal.find(x => x.id === id);
      if (e) upsertJournal({ ...e, pinned: !e.pinned });
    },
    readerBusy: readerBusy,
    readerErr: readerErr,
    onPrefs: canEdit ? () => setShowPrefs(true) : null,
    onStranky: canEdit ? () => setShowStranky(true) : null,
    prvniKroky: prvniKroky,
    kartyText: kartyText,
    vyberDoFeedu: canEdit && sdileno === true && feedVyber, // me599
    collections: collections,
    setCollections: saveCollections,
    escDisabled: !!dialog,
    syncState: jSync,
    syncErr: jSyncErr,
    recoveryCount: jZeServeru && konceptyZeServeru && recoveryCount > 0 ? obnovitelne().length : 0, // me654
    onRecover: recoverJournalBackup
  }), /* me781: no side arrows in the editor, the owner goes between posts over the wall */ journalEntry && !canEdit && !readerEntry && !showPrefs && /*#__PURE__*/React.createElement(JournalNav, {
    onPrev: navPrev,
    onNext: navNext
  }));
}
ReactDOM.createRoot(document.getElementById('root')).render(/*#__PURE__*/React.createElement(App, null));

// me399: předvykreslený text z Workeru (#nt-predem) zmizí, jakmile aplikace vykreslí totéž
// (výměnu dělá CSS v app.html), při první navigaci v aplikaci, nebo nejpozději za 12 s.
(() => {
  if (!document.getElementById('nt-predem')) return;
  const od = Date.now();
  let hotovo = false;
  const pryc = () => {
    if (hotovo) return;
    hotovo = true;
    const p = document.getElementById('nt-predem');
    if (p) p.remove();
    // me403: předvykreslená lišta blogu; když aplikace svou lištu nevykreslí (přihlášený vlastník), pryč s ní
    try { const k = document.getElementById('sl-koren'); if (k && (k.children.length > 1 || (typeof bylPrihlasen === 'function' && bylPrihlasen()))) k.querySelectorAll('[data-predem]').forEach(n => n.remove()); } catch (e) {}
  };
  try {
    const puvodni = history.pushState;
    history.pushState = function () { pryc(); return puvodni.apply(this, arguments); };
  } catch (e) {}
  window.addEventListener('popstate', pryc, { once: true });
  // Kdo se tu někdy přihlásil (vlastník), uvidí místo článku editor: předvykreslení mu nepatří.
  try { if (typeof bylPrihlasen === 'function' && bylPrihlasen()) { pryc(); return; } } catch (e) {}
  // me402: stejný text už je vidět, takže ho aplikace při výměně nenechá znovu najíždět (bliknutí)
  document.documentElement.classList.add('nt-bez-naskoku');
  const hlidej = () => {
    if (hotovo) return;
    // hotový článek nebo stránka; jinak aplikace ukázala něco jiného (výpis, editor)
    const clanekHotovy = document.querySelector('#root .pd-wrap .pd-body') && !document.querySelector('#root .pd-nahled:not(.nacteno)');
    if (clanekHotovy || document.querySelector('#root .about-body.je-hotove, #root .mym-main, #root [class*="jrn-"]') || Date.now() - od > 12000) { pryc(); return; }
    setTimeout(hlidej, 200);
  };
  hlidej();
})();

// Jemné první odhalení: počkej krátce na Satoshi, nikdy však nezdržuj stránku déle než 420 ms.
(() => {
  const fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready.catch(() => {}) : Promise.resolve();
  const limit = new Promise(resolve => setTimeout(resolve, 420));
  Promise.race([fontsReady, limit]).then(() => requestAnimationFrame(() => requestAnimationFrame(() => {
    document.documentElement.classList.remove('is-booting');
  })));
})();
