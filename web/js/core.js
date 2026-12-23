
const {
  useState,
  useEffect,
  useRef
} = React;

/* ============================================================
   FIREBASE – synchronizace mezi zařízeními (přihlášení Googlem)
   NÁVOD:
   1) Vytvoř free projekt na https://console.firebase.google.com
   2) Build → Firestore Database → Create database (production mode)
   3) Build → Authentication → Sign-in method → zapni „Google"
   4) Project settings (⚙) → Your apps → Web app (</>) → zkopíruj firebaseConfig
   5) Hodnoty vlož sem níže. (Tyto údaje jsou veřejné – bezpečnost řeší
      pravidla Firestore + přihlášení, viz přiložený návod.)
   6) Po nasazení na Netlify přidej doménu do Authentication → Settings →
      Authorized domains.
   Dokud nevyplníš apiKey, appka jede normálně jen lokálně (localStorage).
   ============================================================ */
// Nastavení je v js/config.js (ten se nesdílí – viz .gitignore).
// Vzor s prázdnými hodnotami je v js/config.example.js.
const _CFG = (typeof window !== 'undefined' && window.NOTHINGS_CONFIG) || {};
if (!_CFG.firebase) {
  console.warn('nothings: chybí js/config.js – zkopíruj js/config.example.js na js/config.js a vyplň ho. Appka zatím poběží jen lokálně.');
}
const firebaseConfig = _CFG.firebase || {};
const APP_CHECK_SITE_KEY = _CFG.appCheckSiteKey || '';
// Přihlásit se smí jen tyto e-maily (stejný seznam patří i do pravidel Firestore)
const ALLOWED_EMAILS = _CFG.adminEmails || []; // nothings.me: nepoužívá se, o právech rozhoduje vlastník deníku
// ——— nothings.me: deník podle adresy (viz js/denik.js) ———
// DENIK je jméno z adresy nothings.me/jmeno. Všechna data deníku leží pod
// denik/<jmeno>/… a adresy uvnitř aplikace se počítají od /<jmeno>.
const DENIK = (typeof window !== 'undefined' && window.NOTHINGS_DENIK) || '';
// Na subdoméně (jmeno.nothings.me) je základ prázdný, na nothings.me/jmeno je to '/jmeno'.
const DENIK_ZAKLAD = (typeof window !== 'undefined' && typeof window.NOTHINGS_DENIK_ZAKLAD === 'string')
  ? window.NOTHINGS_DENIK_ZAKLAD : (DENIK ? '/' + DENIK : '');
// Adresa úvodní stránky služby (na subdoméně je to jiná doména).
const UVOD_SLUZBY = (typeof window !== 'undefined' && window.NOTHINGS_UVOD) || '/';
// Logo „nothings" uprostřed hlavičky vede na počítači na úvod služby (nothings.me);
// domů do deníku tam vede adresa vlevo. Na telefonu adresa vlevo není, proto
// tam logo dělá to co dřív (zpět na začátek deníku).
// me127: odkaz na službu je vlevo v hlavičce (uprostřed je deník).
// Vlastník si nese jméno deníku, aby mu úvodní stránka nabídla „Open my journal" (viz js/muj-denik.js).
const jdiNaSluzbu = e => {
  if (e && e.preventDefault) e.preventDefault();
  {
    if (window.__nothingsVlastnik && DENIK && /^https?:\/\//.test(UVOD_SLUZBY)) {
      // Deník jinak cizím webům neříká, odkud návštěvník jde (meta referrer no-referrer v app.html).
      // Úvodní stránka si ale podle toho ověřuje, že #muj=… opravdu přichází z tohohle deníku,
      // proto jde tenhle jeden odkaz přes prvek, který adresu deníku (jen doménu) pošle.
      try {
        const a = document.createElement('a');
        a.href = UVOD_SLUZBY + '#muj=' + DENIK;
        a.referrerPolicy = 'strict-origin';
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        return;
      } catch (err) {}
    }
    location.href = UVOD_SLUZBY;
  }
};
const DENIK_DATA = 'denik/' + (DENIK || '_') + '/';
// Adresa uvnitř deníku: z /jmeno/o-projektu udělá /o-projektu, z /jmeno udělá /.
const cestaDeniku = () => {
  let p = location.pathname || '/';
  if (DENIK_ZAKLAD && (p === DENIK_ZAKLAD || p.indexOf(DENIK_ZAKLAD + '/') === 0)) p = p.slice(DENIK_ZAKLAD.length) || '/';
  return p;
};
// Opačný směr: z /o-projektu udělá /jmeno/o-projektu, z / udělá /jmeno.
const adresaDeniku = p => (!p || p === '/') ? (DENIK_ZAKLAD || '/') : DENIK_ZAKLAD + p;
// me86: hostitel, na kterém deník bydlí. Na vlastní doméně (js/domeny.js) je to ta
// doména, jinak jmeno.nothings.me; s ostrou vlastní doménou vždycky ta vlastní.
const HOST_DENIKU = (function () {
  try {
    const h = String(location.hostname || '').toLowerCase();
    if (typeof window.nothingsDenikNaDomene === 'function' && window.nothingsDenikNaDomene(h) === DENIK && DENIK) return h.replace(/^www\./, '');
    if (typeof window.nothingsHostDeniku === 'function' && DENIK) return window.nothingsHostDeniku(DENIK);
  } catch (e) {}
  return DENIK + '.nothings.me';
})();
// me124: přezdívka deníku (u deníku s vlastní doménou ta doména).
const JMENO_V_HLAVICCE = DENIK ? HOST_DENIKU.replace(/\.nothings\.me$/, '') : '';

// Volitelný odkaz vlevo v hlavičce (a jméno v patičce). Bez něj se ukáže
// prázdné místo, aby značka nothings zůstala v hlavičce uprostřed.
const ZNACKA = (_CFG.znacka && _CFG.znacka.text) ? {
  text: String(_CFG.znacka.text),
  odkaz: /^https?:\/\//i.test(_CFG.znacka.odkaz || '') ? _CFG.znacka.odkaz : ''
} : (DENIK ? {
  // me127: vlevo v hlavičce je služba a vede na její úvodní stránku. Deník je to hlavní,
  // co na stránce je, a patří doprostřed; vlevo je jen drobná vizitka, kde to běží.
  // Jen na počítači; na telefonu ji schovávají styly (.mym-brandlink).
  text: 'nothings.me',
  odkaz: UVOD_SLUZBY,
  sluzba: true
} : null);

// me127: uprostřed hlavičky je deník (u deníku s vlastní doménou ta doména), na počítači
// i na telefonu. Klik vede na jeho úvod. Bez deníku zůstává značka.
const napisZnacky = () => JMENO_V_HLAVICCE || "nothings";
const TITULEK_UPROSTRED = JMENO_V_HLAVICCE ? HOST_DENIKU : 'nothings';
const znackaVlevo = (className, prazdneMisto = true) => {
  if (!ZNACKA) return prazdneMisto ? React.createElement("span", { className: "mym-brandlink", "aria-hidden": "true" }) : null;
  if (!ZNACKA.odkaz) return React.createElement("span", { className: className }, ZNACKA.text);
  // me172: služba vlevo je jen znak nothings (od me437 n s ohnutým rohem jako favicona). Nápis „nothings.me“ se vysune
  // po najetí myší; bez dvou různých písem v jedné liště a pořád je vidět, kde deník běží.
  if (ZNACKA.sluzba) return React.createElement("a", {
    href: ZNACKA.odkaz, title: ZNACKA.text, "aria-label": ZNACKA.text,
    className: className + " mym-znak-sluzby", onClick: jdiNaSluzbu
  },
    React.createElement("svg", { className: "mym-znak-svg", width: 22, height: 22, viewBox: "0 0 64 64", "aria-hidden": "true" },
      React.createElement("path", { d: "M32 0C58 0 64 6 64 32S58 64 32 64 0 58 0 32 6 0 32 0Z", fill: "#f1e9dc" }),
      React.createElement("path", { d: "M14 52V30a18 18 0 0 1 36 0V42.5L40.5 52H39.5V30a7.5 7.5 0 0 0-15 0V52Z", fill: "#3a2f24" }),
      React.createElement("path", { d: "M50 42.5H40.5V52Z", fill: "#b8a68c" })),
    React.createElement("span", { className: "mym-znak-text", "aria-hidden": "true" }, ZNACKA.text));
  return React.createElement("a", { href: ZNACKA.odkaz, title: ZNACKA.titulek || ZNACKA.text, className: className }, ZNACKA.text);
};
// nothings.me: stejný vypínač pro pevnou stránku „O projektu" (config.js: about.zalozit).
const ABOUT_ZALOZIT = !(_CFG.about && _CFG.about.zalozit === false);
// Prázdná pevná stránka „O projektu" se při vypnutém zakládání neukazuje.
const jeKUkazani = s => ABOUT_ZALOZIT || !s || s.systemova !== 'about'
  || String(s.html || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim().length > 0;
// Adresu stránky může správce změnit přímo v editoru. Diakritiku a mezery
// převedeme na bezpečný tvar použitelný v URL (např. „Moje odkazy“ → „moje-odkazy“).
const cleanPageSlug = value => {
  let text = String(value || '').trim().toLowerCase();
  try { text = text.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) {}
  return text.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
};
// me78: ZÁZNAM MÁ VLASTNÍ ADRESU (jmeno.nothings.me/<slug>), aby ho uměly najít
// vyhledávače a šel sdílet samostatně. Tahle slova adresou záznamu být nesmí:
// patří stránkám služby a souborům (stejný seznam hlídá Worker).
// me640: průvodce nothings v deníku majitele (jmeno.nothings.me/guide/<tema>). Obsah se bere přímo ze stránek
// Features (jeden zdroj, nic se nekopíruje do deníků). „zmena“ = den poslední důležité změny dané stránky Features;
// při přepisu Features ho zvednout, majitel pak u tématu uvidí tichý štítek „updated“.
const PRUVODCE_SLUG = 'guide';
/* me721: everything, the opposite of nothings (js/everything.js, loaded only at /everything).
   The owner switches it on in Settings (meta.everything). The switch is offered only to a journal with
   enough in it: at least EVERYTHING_MIN_FOTEK published posts with a photo. The number is never shown
   anywhere, nothing says how much is missing; the switch simply is there once there is enough to tear. */
const EVERYTHING_SLUG = 'everything';
const EVERYTHING_MIN_FOTEK = 12;
const EVERYTHING_JS = '/js/everything.js?v=20261220me758';
const maFotkuProEverything = e => !!e && !e.deleted && !e.purged && !e.koncept && !e.meta && !e.page
  && (/^https:\/\//i.test(e.cover || e.photo || '') || /<img[^>]+src=/i.test(String(e.notes || '').replace(/<img[^>]*(?:lc-fav|s2\/favicons)[^>]*>/ig, '')));
const dostNaEverything = zaznamy => (zaznamy || []).filter(maFotkuProEverything).length >= EVERYTHING_MIN_FOTEK;
// me722: where everything sits among the pages (menu, footer, order)
const cisteEverythingKde = x => { const o = x && typeof x === 'object' ? x : {}; return { vMenu: o.vMenu === true, vPaticce: o.vPaticce === true, poradi: typeof o.poradi === 'number' && isFinite(o.poradi) ? o.poradi : 999 }; };
// me643: posts and pages rewritten later the same day, so '2026-12-12b' (compared as text) marks them updated again.
const PRUVODCE = [
  { k: 'posts', nazev: 'Posts', soubor: '/features-posts.html', zmena: '2026-12-23', snimky: '785' },
  { k: 'collections', nazev: 'Collections', soubor: '/features-collections.html', zmena: '2026-12-15', snimky: '779' }, // me661
  { k: 'backlinks', nazev: 'Backlinks', soubor: '/features-backlinks.html', zmena: '2026-12-23', snimky: '785' }, // me785
  { k: 'pages', nazev: 'Pages', soubor: '/features-pages.html', zmena: '2026-12-17', snimky: '757' },
  { k: 'settings', nazev: 'Settings', soubor: '/features-settings.html', zmena: '2026-12-23', snimky: '781' }, // me691, me692: wording only, reloads without the dot
  { k: 'log', nazev: 'Log', soubor: '/features-log.html', zmena: '2026-12-23c', snimky: '789' }, // me663: one Log per journal
  { k: 'now', nazev: 'Now', soubor: '/features-now.html', zmena: '2026-12-20b', snimky: '788' }, // me788: wording and picture, reloads without the dot
  { k: 'links', nazev: 'Links', soubor: '/features-links.html', zmena: '2026-12-16b', snimky: '777' }, // me673; me678: + Link
  { k: 'me', nazev: 'Me', soubor: '/features-me.html', zmena: '2026-12-23', snimky: '791' } // me757
];
const SLUG_VYHRAZENE = ['journal', 'guide', 'start', 'signin', 'features', 'journals', 'admin', 'terms', 'privacy', 'refunds',
  'js', 'netlify', 'app', 'index', 'sitemap', 'robots', 'favicon', 'manifest', 'feed', 'rss', 'everything'];
// Z chtěného textu (název nebo ručně zadaná adresa) udělá adresu, která v deníku
// ještě není: nekryje se s jiným záznamem, se stránkou ani s vyhrazeným slovem.
// Když je obsazeno, přidá -2, -3… Prázdný text = žádná adresa.
const volnySlugZaznamu = (chteny, id, zaznamy, obsazene) => {
  const zaklad = cleanPageSlug(chteny).slice(0, 70).replace(/-+$/, '');
  if (!zaklad) return '';
  const zabrane = {};
  SLUG_VYHRAZENE.concat(obsazene || []).forEach(x => { if (x) zabrane[x] = true; });
  (zaznamy || []).forEach(e => { if (e && e.id !== id && e.slug) zabrane[e.slug] = true; });
  let slug = zaklad;
  for (let n = 2; zabrane[slug]; n++) slug = zaklad + '-' + n;
  return slug;
};
// Krátký popis záznamu z jeho textu (pro vyhledávače a náhled při sdílení).
const popisZeZaznamu = (e, max) => {
  let text = '';
  try {
    const t = document.createElement('template');
    // mezera za koncem odstavce, ať se věty dvou odstavců neslijí
    t.innerHTML = String((e && e.notes) || '').replace(/<\/(p|div|li|h[1-6]|blockquote)>|<br\s*\/?>/gi, '$& ');
    text = t.content.textContent || '';
  } catch (err) { text = String((e && e.notes) || '').replace(/<[^>]*>/g, ' '); }
  text = text.replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  const kus = text.slice(0, max - 1);
  const mezera = kus.lastIndexOf(' ');
  return (mezera > max * 0.6 ? kus.slice(0, mezera) : kus).replace(/[\s,;:.\u2013-]+$/, '') + '\u2026';
};
// Titulek záznamu pro vyhledávače: vlastní, jinak název a jméno deníku.
const titulekZaznamu = e => {
  const vlastni = String((e && e.seoTitulek) || '').replace(/\s+/g, ' ').trim();
  if (vlastni) return vlastni.slice(0, 70);
  const nazev = String((e && e.title) || '').replace(/\s+/g, ' ').trim();
  return nazev ? (nazev.slice(0, 60) + ' \u00b7 ' + (DENIK || 'nothings')) : '';
};
const FIREBASE_ON = typeof firebase !== 'undefined' && !!firebaseConfig.apiKey && firebaseConfig.apiKey.indexOf('PASTE') === -1; // GALERIE: cloud zapnutý kvůli veřejnému prohlížení; vlastní kolekce 'galerie' (oddělená od journalu)
let fbAuth = null,
  fbDb = null,
  fbStorage = null,
  googleProvider = null;
if (FIREBASE_ON) {
  try {
    firebase.initializeApp(firebaseConfig);
    // App Check se zapíná až před zápisem – viz zajistiAppCheck() níž.
    // Přihlašování taky – viz zajistiAuth(). Návštěvník, který se nikdy
    // nepřihlásil, si 136 kB knihovny stahovat nemusí.
    fbDb = firebase.firestore();
    fbStorage = firebase.storage ? firebase.storage() : null;
  } catch (e) {
    console.error('Firebase init selhal:', e);
  }
}
/* Přihlašování Googlem si táhne 136 kB knihovny. Galerie je ale veřejná –
   naprostá většina návštěv se nikdy nepřihlašuje a ta knihovna se jen stáhne,
   rozparsuje a nepoužije. Načítáme ji proto až když je potřeba: když si někdo
   klikne na přihlášení, nebo když už se na tomhle prohlížeči jednou přihlásil
   (to si pamatuje značka v localStorage).
   Důsledek, se kterým je třeba počítat: na novém prohlížeči (nebo po vymazání
   dat) se správce poprvé ukáže jako běžný návštěvník a musí kliknout na
   přihlášení. Pak už si ho appka pamatuje. */
const AUTH_ZNACKA = 'nothings-byl-prihlasen';
const bylPrihlasen = () => {
  try { return localStorage.getItem(AUTH_ZNACKA) === '1'; } catch (e) { return false; }
};
// me126: kdo se tady někdy přihlašoval, má Přihlásit i nahoře v hlavičce (a v nabídce na telefonu).
// Návštěvník ho tam nemá, pro něj zůstává jen tichý odkaz v patičce. Značka se při odhlášení
// NEMAŽE (jinak by se správce po odhlášení musel zase prohrabávat k patičce) a dá se zapnout
// adresou #prihlasit, když si správce vyčistí prohlížeč nebo sedne k jinému.
const UKAZ_ZNACKA = 'nothings-ukaz-prihlaseni';
const ukazPrihlaseni = () => {
  try { return localStorage.getItem(UKAZ_ZNACKA) === '1' || bylPrihlasen(); } catch (e) { return bylPrihlasen(); }
};
const oznacPrihlaseni = ano => {
  try {
    if (ano) { localStorage.setItem(AUTH_ZNACKA, '1'); localStorage.setItem(UKAZ_ZNACKA, '1'); }
    else localStorage.removeItem(AUTH_ZNACKA);
  } catch (e) {}
};
// #prihlasit v adrese: zapne Přihlásit v hlavičce a z adresy se hned smaže.
// Okno se neotevírá samo, prohlížeče okna bez kliknutí blokují.
(function () {
  try {
    if (location.hash !== '#prihlasit') return;
    history.replaceState(null, '', location.pathname + location.search);
    localStorage.setItem(UKAZ_ZNACKA, '1');
  } catch (e) {}
})();
// ——— nothings.me: převzetí přihlášení z nothings.me/signin ———
// Přihlašuje se na hlavní doméně, deník běží na své subdoméně a prohlížeč
// přihlášení mezi adresami nesdílí. Stránka přihlášení proto pošle doklad od
// Googlu v části adresy za mřížkou (#nt=…). Tady si ho vezmeme, z adresy ho
// HNED smažeme (ať nezůstane v historii ani v záložce) a přihlásíme se jím.
// Běží při načtení souboru, tedy dřív, než se aplikace podívá, jestli má
// načíst knihovnu přihlašování.
let _prevzatyDoklad = '';
try {
  const m = /^#nt=([^&]+)$/.exec(location.hash || '');
  if (m) {
    // Doklad z adresy vždycky hned smažeme. Použijeme ho ale jen tehdy, když
    // návštěvník opravdu přišel z přihlašovací stránky nothings.me. Odkaz
    // s cizím dokladem poslaný odjinud (e-mail, jiný web) tak nikoho nepřihlásí.
    const _odkud = String(document.referrer || '');
    const _zPrihlaseni = /^https:\/\/(www\.)?nothings\.me\//i.test(_odkud);
    history.replaceState(null, '', location.pathname + location.search);
    if (_zPrihlaseni) {
      _prevzatyDoklad = decodeURIComponent(m[1]);
      localStorage.setItem(AUTH_ZNACKA, '1');
    }
  }
} catch (e) { _prevzatyDoklad = ''; }
// ——— me79: příchod přes „Open my journal" (#moje) ———
// Tlačítko na nothings.me jen otevře deník. Když na téhle adrese přihlášení chybí
// (odhlášení, vymazaná data prohlížeče, jiný prohlížeč), vlastník by tu stál jako
// návštěvník a nemohl nic upravit. Proto si značku z adresy vezmeme, smažeme ji
// a pokud se ukáže, že přihlášený není, pošleme ho na přihlášení. Platí jen při
// příchodu z nothings.me, odkaz se značkou poslaný odjinud nic neudělá.
let _prisloZMojeho = false;
try {
  if (location.hash === '#moje') {
    history.replaceState(null, '', location.pathname + location.search);
    _prisloZMojeho = /^https:\/\/(www\.)?nothings\.me\//i.test(String(document.referrer || ''));
    // me265: když se tu nikdo nepřihlašoval, je jisté, že přihlášení chybí. Na přihlášení
    // pošleme hned, ještě než se deník vykreslí (dřív deník nejdřív problikl a pak teprve přesměroval).
    if (_prisloZMojeho && FIREBASE_ON && !bylPrihlasen()) {
      _prisloZMojeho = false;
      location.replace(UVOD_SLUZBY + 'signin');
    }
  }
} catch (e) { _prisloZMojeho = false; }
// ano = přihlášený vlastník (nic se neděje), ne = nepřihlášený (jdi se přihlásit)
const vyridMujDenik = prihlasen => {
  if (!_prisloZMojeho) return;
  _prisloZMojeho = false;
  if (prihlasen) return;
  try { location.replace(UVOD_SLUZBY + 'signin'); } catch (e) {}
};
const prevezmiPrihlaseni = auth => {
  const d = _prevzatyDoklad;
  _prevzatyDoklad = '';
  if (!d || !auth || !firebase.auth) return;
  // me597: someone already signed in here keeps the session only if they may edit this journal.
  // A visitor's old session (someone else's account) used to block the owner's hand-over,
  // so the owner arrived as a visitor.
  if (auth.currentUser) {
    const u0 = auth.currentUser;
    vlastnikDeniku().then(v => smiUpravovat(u0, v)).then(smi => { if (!smi) prevezmi(auth, d); }).catch(() => {});
    return;
  }
  prevezmi(auth, d);
};
const prevezmi = (auth, d) => {
  // me560: C. = custom token z funkce predani (přihlášení odkazem z e-mailu nebo z dřívějška)
  const vlastni = d.indexOf('C.') === 0 && d.length > 2 ? d.slice(2) : '';
  const G = firebase.auth.GoogleAuthProvider;
  const cred = vlastni || !G ? null : d.indexOf('I.') === 0 ? G.credential(d.slice(2))
    : d.indexOf('A.') === 0 ? G.credential(null, d.slice(2)) : null;
  if (!cred && !vlastni) return;
  // me367: čerstvé přihlášení pro zámek aplikace (hlídač přihlášení se ozve dřív než .then)
  try { window.__nothingsPrevzatoV = Date.now(); } catch (e) {}
  // Předané přihlášení platí jen pro majitele tohohle deníku. Kdyby doklad
  // patřil někomu jinému, hned ho zase odhlásíme.
  (vlastni ? auth.signInWithCustomToken(vlastni) : auth.signInWithCredential(cred)).then(vysl => {
    const u = (vysl && vysl.user) || auth.currentUser;
    return vlastnikDeniku().then(v => smiUpravovat(u, v)).then(smi => {
      if (!smi) return auth.signOut();
    });
  }).catch(e => console.warn('Převzetí přihlášení se nepovedlo', e));
};
// ——— nothings.me: komu deník patří ———
// Dokument denik/<jmeno> drží uid vlastníka. Čte se jednou a pamatuje se.
// Vrací { uid, … } nebo null, když deník s tímhle jménem neexistuje.
let _vlastnikCeka = null;
const vlastnikDeniku = () => {
  if (!_vlastnikCeka) {
    _vlastnikCeka = (fbDb && DENIK)
      ? fbDb.doc('denik/' + DENIK).get().then(d => d.exists ? (d.data() || {}) : null)
      : Promise.resolve(null);
    // nepovedené čtení (výpadek) si nepamatuj, příště se zkusí znovu
    _vlastnikCeka.catch(() => { _vlastnikCeka = null; });
  }
  return _vlastnikCeka;
};
// ——— me547: správci blogu ———
// Do deníku `blog` smí kromě vlastníka psát účty, jejichž e-mail je v nastaveni/blog.editori
// (nastavuje se v /admin). Skutečnou hranici drží pravidla (editorBlogu, editorSlozky).
let _editoriCeka = null;
const editoriBlogu = () => {
  if (DENIK !== 'blog' || !fbDb) return Promise.resolve([]);
  if (!_editoriCeka) {
    _editoriCeka = fbDb.doc('nastaveni/blog').get().then(d => {
      const l = d.exists ? (d.data() || {}).editori : null;
      return Array.isArray(l) ? l.map(x => String(x).toLowerCase()) : [];
    });
    _editoriCeka.catch(() => { _editoriCeka = null; });
  }
  return _editoriCeka;
};
// Smí přihlášený upravovat tenhle deník? Vlastník vždycky, u blogu i jeho správce.
const smiUpravovat = (u, v) => {
  if (!u || !v) return Promise.resolve(false);
  if (v.uid === u.uid) return Promise.resolve(true);
  if (DENIK !== 'blog') return Promise.resolve(false);
  const mail = String(u.email || '').toLowerCase();
  return editoriBlogu().then(l => !!mail && l.indexOf(mail) >= 0).catch(() => false);
};
// Do čí složky jdou fotky: na blogu vždy do složky vlastníka blogu (počítají se blogu).
const uidFotek = () => {
  const ja = fbAuth.currentUser.uid;
  if (DENIK !== 'blog') return Promise.resolve(ja);
  return vlastnikDeniku().then(v => (v && v.uid) ? v.uid : ja);
};
// Adresa, na které žádný deník není: místo prázdné galerie krátká zpráva.
const ukazChybejiciDenik = () => {
  if (document.getElementById('denik-neni')) return;
  const obal = document.createElement('div');
  obal.id = 'denik-neni';
  obal.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1.1rem;padding:1.5rem;text-align:center;background:#ffffff;color:#3a2f24;';
  const h = document.createElement('h1');
  h.textContent = 'There is no journal at this address.';
  h.style.cssText = "margin:0;font-family:'Spectral',Georgia,serif;font-weight:500;font-size:clamp(28px,5vw,48px);line-height:1.1;letter-spacing:-.02em;";
  const a = document.createElement('a');
  a.href = UVOD_SLUZBY;
  a.textContent = 'nothings.me';
  a.style.cssText = 'color:#7a5230;font-size:16px;';
  obal.appendChild(h); obal.appendChild(a);
  document.body.appendChild(obal);
  document.documentElement.classList.remove('is-booting');
};
// ——— nothings.me: stav účtu (verze a předplatné), me500 ———
// Psát smí vlastník vždycky, nic se nezamyká. Verze určuje jen stropy pro přidávání:
// zdarma, beta deník (založený před KONEC_BETY) a předplatné (predplatne/<jmeno>.do).
// Stejná pravidla drží firestore.rules; tady se podle nich řídí hlášky.
// Vrací { stav: 'placeno' | 'zdarma' | 'neni', do: <ms>, typ, beta, prvniTyden }.
// Stejné datum je ve firestore.rules (konecBety) a v admin.html (KONEC_BETY).
const KONEC_BETY = Date.UTC(2027, 1, 1);
const vBete = () => Date.now() < KONEC_BETY;
const naMs = v => (v && typeof v.toMillis === 'function') ? v.toMillis() : (Number(v) || 0);
let _stavUctuCeka = null;
const stavUctu = () => {
  if (!_stavUctuCeka) {
    _stavUctuCeka = vlastnikDeniku().then(v => {
      if (!v) return { stav: 'neni', do: 0 };
      const zalozeno = naMs(v.createdAt);
      const beta = zalozeno < KONEC_BETY;
      const prvniTyden = zalozeno + 7 * 86400000 > Date.now();
      return fbDb.doc('predplatne/' + DENIK).get().then(d => {
        const p = d.exists ? (d.data() || {}) : null;
        const zaplacenoDo = p ? naMs(p.do) : 0;
        if (zaplacenoDo > Date.now()) return { stav: 'placeno', do: zaplacenoDo, typ: p.typ || '', beta: beta, prvniTyden: prvniTyden };
        return { stav: 'zdarma', do: zaplacenoDo, typ: '', beta: beta, prvniTyden: prvniTyden };
      });
    });
    _stavUctuCeka.catch(() => { _stavUctuCeka = null; });
  }
  return _stavUctuCeka;
};
// me500: dřív tu byl pruh o konci zkušební doby. Deník se už nezamyká, takže
// se nic neukazuje; o plném deníku řekne hláška ve chvíli, kdy něco přidávám.
const ukazStavUctu = () => {};

// Zablokovaný deník (dokument blokovane/<jmeno>, spravuje stránka /admin).
const ukazZablokovanyDenik = () => {
  ukazChybejiciDenik();
  const h = document.querySelector('#denik-neni h1');
  if (h) h.textContent = 'This journal is not available.';
};
if (FIREBASE_ON && DENIK) {
  const _zkontrolujDenik = () => {
    vlastnikDeniku().then(v => { if (v === null) ukazChybejiciDenik(); }).catch(() => {});
    fbDb.doc('blokovane/' + DENIK).get().then(d => { if (d.exists) ukazZablokovanyDenik(); }).catch(() => {});
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _zkontrolujDenik);
  else _zkontrolujDenik();
}
// me417: e-mail vlastníka tohohle deníku si zařízení pamatuje po prvním přihlášení
// vlastníka. Google ho pak dostane jako nápovědu (login_hint) místo vynuceného výběru
// účtu: okno se otevře a samo zavře, stačí jedno kliknutí. Ukládá se jen e-mail
// ověřeného vlastníka (cizí přihlášený účet ne). Bez uloženého e-mailu se dál vybírá.
const VLASTNIK_UCET = 'nothings-vlastnik-ucet:' + (DENIK || location.hostname);
const zapamatujVlastnika = email => {
  try { if (email) localStorage.setItem(VLASTNIK_UCET, String(email)); } catch (e) {}
};
// me560: vlastník bez účtu Google (přihlašuje se odkazem z e-mailu) by v okně Googlu
// neměl co vybrat. Zařízení si pamatuje způsob a Přihlásit ho pošle na nothings.me/signin.
const VLASTNIK_ZPUSOB = 'nothings-vlastnik-zpusob:' + (DENIK || location.hostname);
const zapamatujZpusob = u => {
  try {
    const pd = (u && Array.isArray(u.providerData)) ? u.providerData.map(p => p && p.providerId) : [];
    if (pd.indexOf('google.com') >= 0) localStorage.setItem(VLASTNIK_ZPUSOB, 'google');
    else if (pd.indexOf('password') >= 0) localStorage.setItem(VLASTNIK_ZPUSOB, 'email');
  } catch (e) {}
};
// me597: has the owner of this journal signed in on this device before?
const znamyVlastnik = () => {
  try { return !!localStorage.getItem(VLASTNIK_UCET); } catch (e) { return false; }
};
const prihlasujeEmailem = () => {
  try { return localStorage.getItem(VLASTNIK_ZPUSOB) === 'email'; } catch (e) { return false; }
};
const nastavVyberUctu = provider => {
  if (!provider || !provider.setCustomParameters) return;
  let e = '';
  try { e = localStorage.getItem(VLASTNIK_UCET) || ''; } catch (x) {}
  provider.setCustomParameters(e ? { login_hint: e } : { prompt: 'select_account' });
};
const AUTH_SKRIPT = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js';
let _authCeka = null;
const zajistiAuth = () => {
  if (!FIREBASE_ON || typeof firebase === 'undefined') return Promise.resolve(null);
  if (!_authCeka) {
    _authCeka = new Promise(hotovo => {
      const nastav = () => {
        try {
          fbAuth = firebase.auth ? firebase.auth() : null;
          googleProvider = fbAuth && firebase.auth.GoogleAuthProvider ? new firebase.auth.GoogleAuthProvider() : null;
          // nothings.me: vždycky nabídnout výběr účtu, ať Google potichu nepoužije ten minulý (třeba omylem zadaný)
          if (googleProvider && googleProvider.setCustomParameters) googleProvider.setCustomParameters({ prompt: 'select_account' });
        } catch (e) { fbAuth = null; googleProvider = null; }
        hotovo(fbAuth);
      };
      if (firebase.auth) { nastav(); return; }
      const sc = document.createElement('script');
      sc.src = AUTH_SKRIPT;
      // kontrolni otisk: prohlizec skript nespusti, kdyby ho nekdo cestou zmenil
      sc.integrity = 'sha384-TnlRYaR4JYz/lpaGuaiU61PjNberSA4vjLjtF+oRC/IkohkJqnWxw5EmDSOt1vA1';
      sc.crossOrigin = 'anonymous';
      sc.async = true;
      sc.onload = nastav;
      sc.onerror = () => hotovo(null);
      document.head.appendChild(sc);
    });
  }
  return _authCeka;
};

/* App Check (ochrana proti zneužití klíče) stojí za sebou knihovnu reCAPTCHA,
   a to je 349 kB JavaScriptu – zdaleka největší kus kódu na stránce, větší než
   všechno ostatní dohromady. K vykreslení galerie není potřeba vůbec, jen se
   o něj prohlížeč přetahuje s tím, co má návštěvník opravdu vidět.
   Měřeno na živém webu: sama reCAPTCHA spotřebuje 1 988 ms procesoru – víc než
   React, Firestore a celá appka dohromady.

   Zapínáme ho proto výhradně tam, kde má co chránit: před přihlášením a před
   nahráním fotky. Návštěvník, který si jen prohlíží fotky,
   si ho nestáhne vůbec.

   Chvíli tu bylo odsunutí „až po vykreslení". Vypadalo rozumně, ale bylo to
   horší než k ničemu: TBT se počítá od prvního vykreslení dál, takže se ta
   dvousekundová práce jen přesunula doprostřed měřeného okna. A bezpečnost to
   nepřineslo žádnou – i tak se to zapínalo až vteřinu po prvních dotazech.

   POZOR: kdyby se v konzoli Firebase zapnulo vynucování (Enforce) i na ČTENÍ,
   musel by se App Check zapínat hned na začátku – rovnou v bloku výš, ne takhle
   na vyžádání – jinak by se galerie návštěvníkům nenačetla. Dnes je vynucování
   vypnuté a vztahuje se leda na zápisy, které si token vyžádají samy. */
const APP_CHECK_SKRIPT = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app-check-compat.js';
let _appCheckCeka = null;
const zajistiAppCheck = () => {
  if (!FIREBASE_ON || !APP_CHECK_SITE_KEY || typeof firebase === 'undefined') return Promise.resolve(false);
  if (!_appCheckCeka) {
    _appCheckCeka = new Promise(hotovo => {
      const zapni = () => {
        try {
          firebase.appCheck().activate(
            new firebase.appCheck.ReCaptchaEnterpriseProvider(APP_CHECK_SITE_KEY),
            true
          );
          hotovo(true);
        } catch (e) { hotovo(false); }
      };
      if (firebase.appCheck) { zapni(); return; }
      const sc = document.createElement('script');
      sc.src = APP_CHECK_SKRIPT;
      // kontrolni otisk: prohlizec skript nespusti, kdyby ho nekdo cestou zmenil
      sc.integrity = 'sha384-E3vxFxXu8FhW5kvqdQJ5Yf8ugrV7iCJP8jgnItRH2Rk8Q08cJzJGTi/oMC3FEp3j';
      sc.crossOrigin = 'anonymous';
      sc.async = true;
      sc.onload = zapni;
      sc.onerror = () => hotovo(false);
      document.head.appendChild(sc);
    });
  }
  return _appCheckCeka;
};

// Serverová čtečka je dostupná pouze přihlášenému povolenému správci.
// ID token se ověřuje znovu v Netlify funkci; samotná přítomnost tokenu nestačí.
const fetchArticleApi = async (url, metaOnly) => {
  await zajistiAuth();
  if (!fbAuth || !fbAuth.currentUser) throw new Error('auth_required');
  const token = await fbAuth.currentUser.getIdToken();
  const endpoint = '/.netlify/functions/article?url=' + encodeURIComponent(url) + (metaOnly ? '&meta=1' : '');
  const response = await fetch(endpoint, {
    credentials: 'same-origin',
    headers: { Authorization: 'Bearer ' + token }
  });
  if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? 'auth_required' : 'article_failed');
  return response.json();
};
// Nahrávání příloh (libovolných souborů) bylo 10. 9. 2026 odstraněno – nikdy se
// nepoužilo a otevíralo cestu čemukoli do Storage. Fotky mají vlastní cestu (shrinkImageFile).

/* ---------- Detekce mobilu ---------- */

/* ---------- Datumy ---------- */
const pad = n => String(n).padStart(2, '0');
const toKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayKey = () => toKey(new Date());
// Po=0 … Ne=6
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
/* Pomocný rozbor HTML, ze kterého jen ČTEME (text karty, hledání odkazu, náhled
   bez médií). Dřív se na to používal `document.createElement('div')` a do něj
   `innerHTML`. Jenže prohlížeč začne obrázek stahovat v tu chvíli, kdy se
   `innerHTML` nastaví – tedy dřív, než ho z pomocného prvku smažeme, a je mu
   jedno, že ten prvek vůbec není na stránce. Každá karta si tak tiše stáhla
   originál fotky v plné velikosti, nikde ho nezobrazila a zahodila ho.
   Řešení je vedlejší dokument bez „okna": querySelectorAll i textContent v něm
   fungují stejně, ale žádný obrázek, video ani rámec se nestahuje.
   Dokument se vyrobí jednou a pak se jen recykluje – měřeno v prohlížeči je to
   šestkrát levnější než vyrábět nový přes DOMParser pokaždé znovu.
   POZOR: prvky z něj nepatří do naší stránky – čteme z nich jen text a HTML. */
const _inertniDok = (() => {
  try { return document.implementation.createHTMLDocument(''); } catch (e) { return null; }
})();
const rozeberHtml = html => {
  const cisty = sanitizeRichHtml(html || '');
  const d = (_inertniDok || document).createElement('div');
  d.innerHTML = cisty;
  return d;
};
// me531: mezeru mezi fotkou a textem dělá styl (pevně, app.html blok me531), ne prázdné řádky.
// V hotovém příspěvku a na stránce se proto prázdné řádky mezi fotkou a textem vynechají.
// Prázdné řádky mezi dvěma fotkami zůstanou (větší mezera mezi fotkami, me434).
// Stejné pravidlo má předvykreslení (stavba/cloudflare/worker.js, uklidRadkyUFotek).
const jeBlokFotky = el => {
  if (!el || el.nodeType !== 1) return false;
  const t = el.tagName;
  if (t === 'IMG' || t === 'VIDEO' || (el.classList && el.classList.contains('rte-gallery'))) return true;
  if (t !== 'DIV' && t !== 'P' && t !== 'FIGURE') return false;
  let n = el.firstChild;
  while (n && n.nodeType === 3 && !n.nodeValue.replace(/ /g, ' ').trim()) n = n.nextSibling;
  return !!n && n.nodeType === 1 && (n.tagName === 'IMG' || n.tagName === 'VIDEO');
};
const RADKOVE_ZNACKY = /^(BR|FONT|SPAN|B|I|U|EM|STRONG|S|MARK|SMALL|SUB|SUP)$/;
const jePrazdnyRadek = el => !!el && el.nodeType === 1 && (el.tagName === 'DIV' || el.tagName === 'P')
  && !String(el.textContent || '').replace(/\u00a0/g, ' ').trim()
  && Array.from(el.querySelectorAll('*')).every(c => RADKOVE_ZNACKY.test(c.tagName))
  && el.querySelectorAll('br').length <= 1;
// obsah vložený odjinud bývá v obalu <div>…</div> (za ním třeba ještě prázdný řádek): řádky jsou pak o patro níž,
// proto se stejně uklidí i uvnitř každého obalu, který má jako děti bloky
const jeObal = el => el.tagName === 'DIV' && Array.from(el.children).some(c => /^(DIV|P|FIGURE|H[1-6]|UL|OL|BLOCKQUOTE|HR)$/.test(c.tagName));
const uklidRadkyUFotek = (koren, hloubka = 0) => {
  if (!koren) return koren;
  const deti = Array.from(koren.children);
  for (let i = 0; i < deti.length; i++) {
    if (!jePrazdnyRadek(deti[i])) continue;
    let j = i;
    while (j + 1 < deti.length && jePrazdnyRadek(deti[j + 1])) j++;
    const pred = jeBlokFotky(deti[i - 1]), po = jeBlokFotky(deti[j + 1]);
    if (pred !== po) for (let k = i; k <= j; k++) deti[k].remove();
    i = j;
  }
  if (hloubka < 3) deti.forEach(d => { if (d.parentNode === koren && jeObal(d) && !jeBlokFotky(d)) uklidRadkyUFotek(d, hloubka + 1); });
  return koren;
};
const uklidRadkyUFotekHtml = html => {
  if (!html || !/<(img|video)\b|rte-gallery/i.test(html)) return html;
  const d = (_inertniDok || document).createElement('div');
  d.innerHTML = html;
  return uklidRadkyUFotek(d).innerHTML;
};
// me616: an empty line between paragraphs is drawn half as tall, so paragraphs read as blocks
// (like a paragraph gap) instead of drifting apart. Only truly empty lines get data-pr; lines next to a photo,
// a card, a video or a divider keep full height (spacing there is tuned separately, me531/me434).
// data-pr is not in the sanitizer allowlist (security.js), so it never reaches saved HTML.
// The CSS is in app.html (me616). A MutationObserver callback runs before the next paint, so nothing jumps.
const PR_KONTEJNERY = '.pd-body, .about-body, .about-editor, .jrn-notes';
const PR_MEDIA = 'img, video, iframe, figure, hr, .rte-gallery, .linkcard, .ytembed, .mapembed, .rte-karty';
const prJeMedium = el => !!el && el.nodeType === 1 && (el.matches(PR_MEDIA) || !!el.querySelector(PR_MEDIA));
const prOznac = (koren, hloubka = 0) => {
  Array.from(koren.children).forEach(c => {
    const ano = !c.className && jePrazdnyRadek(c) && c.querySelector('br')
      && !prJeMedium(c.previousElementSibling) && !prJeMedium(c.nextElementSibling);
    if (ano !== c.hasAttribute('data-pr')) { if (ano) c.setAttribute('data-pr', ''); else c.removeAttribute('data-pr'); }
    if (hloubka < 3 && !c.className && jeObal(c)) prOznac(c, hloubka + 1);
  });
};
const prOznacVse = () => { try { document.querySelectorAll(PR_KONTEJNERY).forEach(k => prOznac(k)); } catch (e) {} };
if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined' && document.documentElement) {
  prOznacVse();
  new MutationObserver(prOznacVse).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
}
// s86: fotka v otevřeném záznamu. Originál leží ve Firebase Storage, odkud se táhne
// kolem 0,9 s a prohlížeč si ho nesmí uložit (hlavička max-age=0), takže se stahuje
// při každém otevření znovu. Přes wsrv.nl jde stejných 1200 px jako WebP: poloviční
// velikost, z nejbližšího uzlu sítě a s roční platností v mezipaměti prohlížeče.
// Cizí obrázky (náhledy odkazů) a vložená data se nechávají být.
const JE_FOTKA_Z_ULOZISTE = /^https?:\/\/firebasestorage\.googleapis\.com\//i;
const detailImg = src => JE_FOTKA_Z_ULOZISTE.test(src || '')
  ? 'https://wsrv.nl/?url=' + encodeURIComponent(src) + '&w=1200&output=webp&q=82&we&maxage=1y'
  : src;
// První fotka záznamu, která jde přes detailImg (pro načtení sousedů dopředu).
const prvniFotkaDetailu = notes => {
  if (!notes || notes.indexOf('<img') === -1) return '';
  const imgs = rozeberHtml(notes).querySelectorAll('img');
  for (let i = 0; i < imgs.length; i++) { const u = imgs[i].getAttribute('src') || ''; if (JE_FOTKA_Z_ULOZISTE.test(u)) return detailImg(u); }
  return '';
};
// Nahrané fotky se nikdy nepřepisují (každá má vlastní jméno), prohlížeč si je smí nechat.
const ULOZISTE_META = { cacheControl: 'public, max-age=31536000, immutable' };
const stripHtml = html => {
  if (!html) return '';
  let txt = html;
  if (html.indexOf('<') !== -1) {
    const d = rozeberHtml(html);
    d.querySelectorAll('.chk').forEach(c => c.remove());
    txt = d.textContent || '';
  }
  return txt.replace(/[☐☑✅✓✔□■​]/g, '').replace(/\s{2,}/g, ' ').trim();
};
// stabilní barva tagu podle jeho názvu (hue 0–359) – jemné tónované pilulky
const TAG_HUE = t => {
  let h = 0;
  const s = (t || '').toString().toLowerCase();
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
  return h;
};
const tagTint = t => {
  const h = TAG_HUE(t);
  return { color: 'hsl(' + h + ', 60%, 50%)', background: 'hsla(' + h + ', 65%, 50%, 0.15)' };
};
// sestaví DOM odkazové karty (obrázek + název + popis) z dat microlinku – sdílené
const ytId = url => {
  const m = (url || '').match(/(?:youtube\.com\/(?:watch\?[^"'<>\s]*v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i);
  return m ? m[1] : '';
};
// screenshot libovolné stránky (WordPress mShots) – univerzální záložní náhled
const mshotUrl = url => 'https://s.wordpress.com/mshots/v1/' + encodeURIComponent(url) + '?w=1200&h=675';
// me584: náhled, který je jen logem webu (typicky og:image hlavní stránky, např. seznam.cz),
// nahradí snímek stránky. Pozná se podle adresy obrázku (logo, favicon, icon…), podle malé
// velikosti, nebo u odkazu na hlavní stránku podle tvaru (logo bývá čtverec, náhled článku je široký).
const jeHlavniStranka = url => { try { const u = new URL(url); return /^\/?(?:index\.\w+)?$/i.test(u.pathname) && !u.search; } catch (e) { return false; } };
const adresaVypadaJakoLogo = src => { let s = String(src || ''); try { s = decodeURIComponent(s); } catch (e) {} return /(?:^|[\/_.\-])(?:logos?|favicon|(?:apple-)?touch-icon|icons?)(?=[\/_.\-\d]|$)/i.test(s.replace(/^https?:\/\/wsrv\.nl\/\?url=/i, '').replace(/[?#&].*$/, '')); };
const nahledJeLogo = (src, url, w, h) => {
  if (!src || /\/mshots\//.test(src)) return false;
  if (adresaVypadaJakoLogo(src)) return true;
  if (w && h && w < 300 && h < 300) return true;
  return !!(w && h && url && jeHlavniStranka(url) && w / h < 1.4);
};
// Snímek stránky z mshots: dokud se snímek teprve pořizuje, vrací zástupný obrázek jiného tvaru.
// Pak se zkusí znovu, aby na kartě nezůstal zástupný obrázek.
// me606: každý pokus má novou adresu (prohlížeč si zástupný obrázek pamatoval i pod pevnými
// adresami pokusů a na hotový snímek se už nezeptal), 8 pokusů za zhruba 1,5 minuty.
// Vrací false, když pokusy došly: volající pak ukáže původní náhled nebo obrázek schová.
const MSHOT_POKUSU = 8;
const mshotHotovy = img => !!(img.naturalWidth && Math.abs(img.naturalWidth / img.naturalHeight - 16 / 9) < 0.06);
const mshotZnovu = img => {
  const n = +(img.getAttribute('data-shot-pokus') || 0);
  if (n >= MSHOT_POKUSU) return false;
  img.setAttribute('data-shot-pokus', String(n + 1));
  setTimeout(() => { if (img.isConnected) img.src = img.src.replace(/&_r=\w+$/, '') + '&_r=' + Date.now().toString(36) + n; }, n === 0 ? 1000 : 2000 + n * 2000);
  return true;
};
// Totéž pro kartu odkazu uvnitř textu (detail příspěvku, stránky).
document.addEventListener('load', ev => {
  const img = ev.target;
  if (!img || img.tagName !== 'IMG' || !img.closest || !img.closest('.linkcard .lc-img')) return;
  const a = img.closest('.linkcard');
  const url = a && a.getAttribute('href') || '';
  if (/\/mshots\//.test(img.src)) {
    if (!mshotHotovy(img) && !mshotZnovu(img)) {
      // me606: snímek se nedočkal: zpět na původní náhled, a když žádný není, obrázek pryč
      const puvodni = img.getAttribute('data-puvodni-src');
      if (puvodni) { img.removeAttribute('data-puvodni-src'); img.src = puvodni; }
      else if (!img.closest('[contenteditable="true"]')) { const box = img.closest('.lc-img'); if (box) box.style.display = 'none'; } // v editoru by se schování uložilo
    }
    return;
  }
  if (url && nahledJeLogo(img.src, url, img.naturalWidth, img.naturalHeight) && !img.hasAttribute('data-shot-pokus')) { img.setAttribute('data-puvodni-src', img.src); img.src = mshotUrl(url); }
}, true);
// YouTube náhled: 16:9 thumbnail s play tlačítkem; klik přehraje video přímo v poznámce
const buildYtEmbedEl = (url, d) => {
  const id = ytId(url);
  const box = document.createElement('div');
  box.className = 'ytembed';
  box.setAttribute('contenteditable', 'false');
  box.setAttribute('data-ytid', id);
  box.setAttribute('data-url', url);
  const thumb = document.createElement('div');
  thumb.className = 'yt-thumb';
  const img = document.createElement('img');
  img.className = 'yt-img';
  img.src = 'https://i.ytimg.com/vi/' + id + '/maxresdefault.jpg';
  img.setAttribute('data-fallback-src', 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg');
  img.alt = '';
  thumb.appendChild(img);
  const play = document.createElement('span');
  play.className = 'yt-play';
  play.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg>';
  thumb.appendChild(play);
  box.appendChild(thumb);
  const bar = document.createElement('div');
  bar.className = 'yt-bar';
  const fav = document.createElement('img');
  fav.className = 'yt-fav';
  fav.src = 'https://www.google.com/s2/favicons?sz=64&domain=youtube.com';
  fav.alt = '';
  bar.appendChild(fav);
  const t = document.createElement('span');
  t.className = 'yt-title';
  t.textContent = d && d.title || 'YouTube';
  bar.appendChild(t);
  if (d && d.description) {
    const desc = document.createElement('div');
    desc.className = 'yt-desc';
    desc.textContent = d.description;
    bar.appendChild(desc);
  }
  box.appendChild(bar);
  return box;
};
const isMapyUrl = url => {
  try { return /(^|\.)mapy\.(cz|com)$/i.test(new URL(url).hostname); } catch (e) { return false; }
};
// automatický tag podle typu odkazu (video / mapa / kniha / článek)
const isSpotifyUrl = u => {
  try { return /(^|\.)spotify\.com$/i.test(new URL(u).hostname); } catch (e) { return false; }
};
// druh spotify odkazu: track/album/playlist/artist/episode/show
const spotifyKind = u => {
  const m = (u || '').match(/spotify\.com\/(?:embed\/)?(track|album|playlist|artist|episode|show)\//i);
  return m ? m[1].toLowerCase() : '';
};
const autoTagFor = u => {
  if (ytId(u)) return 'video';
  if (isSpotifyUrl(u)) return 'spotify';
  if (isMapyUrl(u)) return 'mapa';
  if (/(amazon\.|goodreads\.|databazeknih\.|martinus\.|kosmas\.|knihydobrovsky\.|bookdepository\.|megaknihy\.)/i.test(u)) return 'kniha';
  return 'článek';
};
// víc tagů najednou (Spotify podcast → spotify + podcast)
const autoTagsFor = u => {
  if (isSpotifyUrl(u)) {
    const k = spotifyKind(u);
    return k === 'episode' || k === 'show' ? ['spotify', 'podcast'] : ['spotify'];
  }
  return [autoTagFor(u)];
};
// stáhne název + obrázek ze Spotify oEmbed (z prohlížeče); při chybě vrátí {}
const fetchSpotifyMeta = u => fetch('https://open.spotify.com/oembed?url=' + encodeURIComponent(u))
  .then(r => r.json())
  .then(j => j && j.title ? { title: j.title, image: j.thumbnail_url || '' } : {})
  .catch(() => ({}));
// živá mapa / trasa z Mapy.cz (sdílený odkaz mapy.com/s/… jde rovnou do iframe)
const buildMapEmbedEl = url => {
  const wrap = document.createElement('div');
  wrap.setAttribute('contenteditable', 'false');
  wrap.className = 'mapembed';
  const ifr = document.createElement('iframe');
  ifr.src = url;
  ifr.setAttribute('loading', 'lazy');
  ifr.setAttribute('allowfullscreen', '');
  wrap.appendChild(ifr);
  return wrap;
};
// dekóduje HTML entity (&#225; → á); textarea = bezpečné, nevykreslí žádné tagy
const decodeEntities = s => {
  if (!s) return '';
  if (s.indexOf('&') === -1) return s;
  const ta = document.createElement('textarea');
  ta.innerHTML = s;
  return ta.value;
};
const buildLinkCardEl = (url, d) => {
  if (ytId(url)) return buildYtEmbedEl(url, d);
  if (isMapyUrl(url)) return buildMapEmbedEl(url);
  const a = document.createElement('a');
  a.setAttribute('contenteditable', 'false');
  a.className = 'linkcard';
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener';
  let host = url;
  try {
    host = new URL(url).hostname.replace(/^www\./, '');
  } catch (e) {}
  const _im = d && d.image;
  let imgUrl = _im && _im.url || (typeof _im === 'string' ? _im : '') || d && d.screenshot && d.screenshot.url || '';
  const fallbackImg = d && d.contentImage || '';
  const shotImg = mshotUrl(url); // poslední záchrana: screenshot stránky
  // me584: logo místo náhledu stránky nahradí obrázek z obsahu, jinak snímek stránky
  if (imgUrl && adresaVypadaJakoLogo(imgUrl)) imgUrl = '';
  // Amazon vrací jako og:image jen logo – obálku poskládáme z ASIN (/dp/ASIN nebo /gp/product/ASIN)
  const am = /amazon\./i.test(url) && url.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})/i);
  if (am) imgUrl = 'https://images-na.ssl-images-amazon.com/images/P/' + am[1] + '.01.LZZZZZZZ.jpg';
  {
    const wrap = document.createElement('div');
    wrap.className = 'lc-img';
    const im = document.createElement('img');
    im.src = imgUrl || fallbackImg || shotImg;
    im.alt = '';
    im.setAttribute('loading', 'lazy');
    im.setAttribute('referrerpolicy', 'no-referrer');
    if (fallbackImg) im.setAttribute('data-fb', fallbackImg);
    im.setAttribute('data-shot', shotImg);
    wrap.appendChild(im);
    a.appendChild(wrap);
  }
  const body = document.createElement('div');
  body.className = 'lc-body';
  const hostEl = document.createElement('div');
  hostEl.className = 'lc-host';
  const fav = document.createElement('img');
  fav.className = 'lc-fav';
  fav.src = 'https://www.google.com/s2/favicons?sz=64&domain=' + encodeURIComponent(host);
  fav.alt = '';
  hostEl.appendChild(fav);
  hostEl.appendChild(document.createTextNode(host));
  body.appendChild(hostEl);
  const titleEl = document.createElement('div');
  titleEl.className = 'lc-title';
  titleEl.textContent = d && d.title ? decodeEntities(d.title) : host;
  body.appendChild(titleEl);
  if (d && d.description) {
    const desc = document.createElement('div');
    desc.className = 'lc-desc';
    desc.textContent = decodeEntities(d.description);
    body.appendChild(desc);
  }
  a.appendChild(body);
  return a;
};
// ikona typu obsahu záznamu (poznámka / foto / video / odkaz / citát)
// zachová inline formátování (tučné, kurzíva, H1, odkaz), ale odstraní checkboxy/odrážky z poznámek

/* ---------- localStorage ---------- */
const STORAGE_KEY = 'teuxdeux-data-v3';
// me568: profile links elsewhere (Mastodon, GitHub…): one https address per line, at most 5.
// The Worker puts them into journal pages as <link rel="me">, so Mastodon can show the journal as verified.
const PROFILY_MAX = 5;
const vycistiProfily = text => String(text || '').split(/[\s,]+/)
  .map(x => x.trim()).filter(x => /^https:\/\/[^\s"'<>]{3,200}$/i.test(x))
  .filter((x, i, vse) => vse.indexOf(x) === i).slice(0, PROFILY_MAX).join('\n');
const APP_VERSION = 'build 20261223me791'; // zobrazuje se v Nastavení a u tlačítek LUMEN – pro kontrolu, jaká verze běží
const PREF_KEY = 'galerie-prefs-v2';
const JOURNAL_KEY = 'galerie-eshop-v1';
const loadJournal = () => {
  try {
    const raw = localStorage.getItem(JOURNAL_KEY);
    const a = raw ? JSON.parse(raw) : [];
    return Array.isArray(a) ? a.map(sanitizeJournalEntry).filter(Boolean) : [];
  } catch (e) {
    return [];
  }
};
// Firebase Storage se načítá až ve chvíli, kdy je opravdu potřeba, tedy při práci
// s fotkami. Běžný návštěvník ani přihlášený správce, který si jen prohlíží,
// tak nestahuje skript, který nikdy nepoužije. Vrací null, když se to nepovede,
// a volající pak musí umět pokračovat bez Storage.
// ——— nothings.me: smazání celého deníku vlastníkem ———
// Nevratné. Pořadí je důležité: nejdřív fotky z úložiště, potom obsah deníku
// po dávkách a úplně nakonec jedním zápisem účet, deník a jeho počítadla.
// Kdyby to uprostřed spadlo, deník pořád existuje a mazání jde pustit znovu.
// Po deníku zůstane jen značka odchody/<uid> (jméno a původní datum založení,
// aby zkušební doba nezačala znovu), zámek adresy stara-jmena/<jméno>
// a počítadlo nahraných fotek. Pravidla: firestore.rules, oddíl denik/{jmeno}.
const PODKOLEKCE_DENIKU = ['galerie-v2', 'galerie-v2-kos', 'galerie-v2-koncepty', 'stranky', 'stranky-koncepty', 'stranky-kos', 'vzkazy', 'vzkazy-nove', 'zmeny'];
const _smazKolekciDeniku = async cesta => {
  let celkem = 0;
  for (;;) {
    const s = await fbDb.collection(cesta).limit(300).get();
    if (s.empty) return celkem;
    const d = fbDb.batch();
    s.forEach(x => d.delete(x.ref));
    await d.commit();
    celkem += s.size;
  }
};
const smazCelyDenik = async prubeh => {
  const rekni = t => { try { if (prubeh) prubeh(t); } catch (e) {} };
  const u = fbAuth && fbAuth.currentUser;
  if (!FIREBASE_ON || !fbDb || !u || !DENIK) throw Object.assign(new Error('neni prihlasen'), { code: 'neni-prihlasen' });
  const jmeno = DENIK;
  const denik = await fbDb.doc('denik/' + jmeno).get();
  if (!denik.exists || (denik.data() || {}).uid !== u.uid) throw Object.assign(new Error('neni vlastnik'), { code: 'neni-vlastnik' });
  const zalozeno = denik.data().createdAt;
  // 1) fotky v úložišti
  rekni('fotky');
  const uloziste = await zajistiStorage();
  if (uloziste) {
    const vypis = await uloziste.ref('u/' + u.uid).listAll();
    for (let i = 0; i < vypis.items.length; i += 20) {
      await Promise.all(vypis.items.slice(i, i + 20).map(x => x.delete().catch(e => { if (!e || e.code !== 'storage/object-not-found') throw e; })));
    }
  }
  // 2) obsah deníku. me550: příspěvky a stránky po jednom s ubráním počtu (pravidla chtějí,
  // aby si značka odchodu odnesla skutečný počet; u poctivého smazání tak zůstane 0).
  rekni('zaznamy');
  const zaklad = 'denik/' + jmeno;
  for (const [kolekce, smaz] of [[KOLEKCE_PRISPEVKU, smazPrispevek], [KOLEKCE_STRANEK, smazStranku]]) {
    for (const k of kolekce) {
      const s = await fbDb.collection(zaklad + '/' + k).get();
      for (const x of s.docs) {
        if (['about', 'jinde', 'meta'].indexOf(x.id) !== -1) continue;
        await smaz(zaklad, x.id);
      }
    }
  }
  for (const k of PODKOLEKCE_DENIKU) await _smazKolekciDeniku(zaklad + '/' + k);
  // 3) účet, deník a počítadla jedním zápisem
  rekni('ucet');
  const stara = await fbDb.doc('odchody/' + u.uid).get();
  // me369: značka si odnese, kolik dokumentů účet celkem založil (pravidla to chtějí,
  // jinak by smazání a nové založení vynulovalo strop záznamů).
  const citac = await fbDb.doc('zaznamy/' + jmeno).get();
  const zaznamu = citac.exists ? (Number((citac.data() || {}).pocet) || 0)
    : (stara.exists ? (Number((stara.data() || {}).zaznamu) || 0) : 0);
  // me550: kolik příspěvků a stránek podle počítadla zbylo (po mazání výš obvykle 0)
  const zdroj = citac.exists ? (citac.data() || {}) : (stara.exists ? { ted: (stara.data() || {}).prispevku, stranek: (stara.data() || {}).stranek, obdobi: (stara.data() || {}).obdobi, obdobiOd: (stara.data() || {}).obdobiOd } : {});
  const prispevku = Number(zdroj.ted) || 0, stranek = Number(zdroj.stranek) || 0;
  const d = fbDb.batch();
  // me554: i běžící období stropu dokumentů (pravidla chtějí stejné hodnoty jako v počítadle)
  d.set(fbDb.doc('odchody/' + u.uid), Object.assign({ jmeno: jmeno, zalozeno: stara.exists ? stara.data().zalozeno : zalozeno, zaznamu: zaznamu, prispevku: prispevku, stranek: stranek }, _beze({ obdobi: zdroj.obdobi, obdobiOd: zdroj.obdobiOd })));
  d.set(fbDb.doc('stara-jmena/' + jmeno), { uid: u.uid });
  d.delete(fbDb.doc('sdilene/' + jmeno));
  d.delete(fbDb.doc('sdilene-everything/' + jmeno)); // me730: the second yes goes with it
  d.delete(fbDb.doc('vyhledavace/' + jmeno)); // me549: souhlas s vyhledávači nezůstane
  d.delete(fbDb.doc('zaznamy/' + jmeno));
  d.delete(fbDb.doc('predplatne/' + jmeno));
  d.delete(fbDb.doc('ucty/' + u.uid));
  d.delete(fbDb.doc('zamky/' + u.uid)); // me365: zámek aplikace
  d.delete(fbDb.doc('denik/' + jmeno));
  await d.commit();
  // 4) úklid v prohlížeči a odhlášení
  try { Object.keys(localStorage).forEach(k => { if (/^nothings|^mym|^gallery|^galerie/i.test(k)) localStorage.removeItem(k); }); } catch (e) {}
  try { await fbAuth.signOut(); } catch (e) {}
  return true;
};
const STORAGE_SKRIPT = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-storage-compat.js';
let _storageCeka = null;
const zajistiStorage = () => {
  if (fbStorage) return Promise.resolve(fbStorage);
  if (!FIREBASE_ON || typeof firebase === 'undefined') return Promise.resolve(null);
  if (!_storageCeka) {
    _storageCeka = new Promise(hotovo => {
      const nastav = () => {
        try { fbStorage = firebase.storage ? firebase.storage() : null; } catch (e) { fbStorage = null; }
        hotovo(fbStorage);
      };
      if (firebase.storage) { nastav(); return; }
      const sc = document.createElement('script');
      sc.src = STORAGE_SKRIPT;
      // kontrolni otisk: prohlizec skript nespusti, kdyby ho nekdo cestou zmenil
      sc.integrity = 'sha384-6I0gWsz4FIAr30c0TxIxJnPQuJiZ1FfILdZrgJdjxTH3R8dgPGTvexbyqTvReV6Z';
      sc.crossOrigin = 'anonymous';
      sc.async = true;
      sc.onload = nastav;
      sc.onerror = () => hotovo(null);
      document.head.appendChild(sc);
    });
  }
  return _storageCeka;
};

// zmenší obrázek (max 1200 px, JPEG) kvůli velikosti úložiště – sdílené pro detail úkolu i journal
const shrinkImageFile = (file, cb) => {
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const max = 1200;
      let w = img.width,
        h = img.height;
      if (w > max || h > max) {
        const s = Math.min(max / w, max / h);
        w = Math.round(w * s);
        h = Math.round(h * s);
      }
      let dataUrl;
      try {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        dataUrl = c.toDataURL('image/jpeg', 0.82);
      } catch (e) {
        dataUrl = reader.result;
      }
      cb(dataUrl);
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
};
// ——— nothings.me: limit fotek na účet ———
// me500: skrytý strop nahraných fotek (hlídá náklady, na ceníku není): s předplatným
// LIMIT_FOTEK, beta deník LIMIT_FOTEK_BETA, zdarma LIMIT_FOTEK_ZDARMA. Počítá se
// každé nahrání, smazáním se počet nevrací. Před nahráním si aplikace „rezervuje místo":
// jednou transakcí zvýší počítadlo fotky/<uid> a založí dokument
// fotky/<uid>/soubory/<jméno souboru>. Úložiště pak pustí jen soubor,
// který takový dokument má. Stejné číslo je ve firestore.rules.
const LIMIT_FOTEK = 10000;
const LIMIT_FOTEK_BETA = 300;
const LIMIT_FOTEK_ZDARMA = 200;
const limitFotekPro = u => (u && u.stav === 'placeno') ? LIMIT_FOTEK : (u && u.beta ? LIMIT_FOTEK_BETA : LIMIT_FOTEK_ZDARMA);
const jmenoFotky = predpona => (predpona || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) + '.jpg';
const rezervujFotku = jmenoSouboru => _vRadeFotek(() => _rezervujFotkuJednou(jmenoSouboru));
// Rezervace jdou jedna po druhé: při nahrání víc fotek naráz by si souběžné
// transakce přečetly stejné číslo počítadla a pravidla by všechny kromě první odmítla.
let _frontaFotek = Promise.resolve();
const _vRadeFotek = prace => {
  const dalsi = _frontaFotek.then(prace, prace);
  _frontaFotek = dalsi.catch(() => {});
  return dalsi;
};
const _rezervujFotkuJednou = jmenoSouboru => uidFotek().then(uid => {
  const citac = fbDb.doc('fotky/' + uid);
  return stavUctu().then(u => {
  const limit = limitFotekPro(u);
  return fbDb.runTransaction(tx => tx.get(citac).then(d => {
    const pocet = d.exists ? (Number((d.data() || {}).pocet) || 0) : 0;
    if (pocet >= limit) throw Object.assign(new Error('limit fotek'), { code: 'limit-fotek', limit: limit });
    tx.set(citac, { pocet: pocet + 1, posledni: jmenoSouboru });
    // me701: kdo = who reserved the slot; Storage rules let only that account upload into it
    tx.set(fbDb.doc('fotky/' + uid + '/soubory/' + jmenoSouboru), { createdAt: firebase.firestore.FieldValue.serverTimestamp(), kdo: fbAuth.currentUser.uid });
  }));
  });
});
// ---------- počítadlo záznamů ----------
// Každý NOVÝ dokument deníku (záznam, stránka…) musí jedním zápisem
// zvýšit počítadlo zaznamy/<jméno deníku> a zapsat do něj, který dokument
// vznikl. Hlídají to pravidla Firestore: bez toho nový dokument nepustí,
// a nad strop také ne. Přepis existujícího dokumentu a přesun mezi sesterskými
// kolekcemi (záznam <-> koš) počítadlo nepotřebují.
// Stejná čísla jsou ve firestore.rules (limitZaznamu, limitZaznamuPro).
// me500: tohle je jen skrytá pojistka proti zneužití (kolik dokumentů kdy vzniklo).
// Skutečný limit verze je na PŘÍSPĚVKY, které v deníku právě jsou (viz níže).
const LIMIT_ZAZNAMU = 20000;
const LIMIT_ZAZNAMU_ZKUSEBNI = 2000;
// me554: strop platí za 30denní období, ne za celou dobu. V počítadle jsou pole obdobi
// (čas serveru, kdy období začalo) a obdobiOd (kolik dokumentů vzniklo před ním); strop
// hlídá pocet - obdobiOd. Po 30 dnech začne období znovu. Prohlížeč začne nové období
// až s hodinovou rezervou, aby ho nepředběhly hodiny počítače (pravidla by ho odmítla;
// pokračovat ve starém období pravidla pustí vždy). Stejné ve firestore.rules (delkaObdobi).
const OBDOBI_MS = 30 * 86400000;
const OBDOBI_REZERVA_MS = 3600000;
// Období po přírůstku: pole do počítadla a kolik dokumentů v období už je (před přírůstkem).
const _obdobiPro = (cd, pocet) => {
  const t = cd.obdobi, zacatek = t ? (typeof t.toMillis === 'function' ? t.toMillis() : Number(t) || 0) : 0;
  if (!zacatek || zacatek + OBDOBI_MS < Date.now() - OBDOBI_REZERVA_MS) {
    return { pole: { obdobi: _casServeru(), obdobiOd: pocet }, vObdobi: 0 };
  }
  return { pole: _beze({ obdobi: cd.obdobi, obdobiOd: cd.obdobiOd }), vObdobi: pocet - (Number(cd.obdobiOd) || 0) };
};
// ---------- příspěvky a denní limit (me500) ----------
// Příspěvek = dokument v galerie-v2, galerie-v2-koncepty nebo galerie-v2-kos (koš se
// počítá, dokud se nevysype). V počítadle zaznamy/<jméno> jsou vedle `pocet` pole
// ted (kolik příspěvků je teď), dnes a cas (kolik jich přibylo za den serveru).
// Strop: s předplatným 3000, beta deník 100, zdarma 50. Nových nejvýš 20 denně,
// kromě prvních 7 dní od založení. Stejná čísla jsou ve firestore.rules.
const LIMIT_PRISPEVKU = 3000;
const LIMIT_PRISPEVKU_BETA = 100;
const LIMIT_PRISPEVKU_ZDARMA = 50;
const DENNI_LIMIT = 200; // me611: jen skrytá pojistka proti skriptům (dřív 20 a na ceníku)
const KOLEKCE_PRISPEVKU = ['galerie-v2', 'galerie-v2-koncepty', 'galerie-v2-kos'];
// me550: stránky (publikované, koncepty i koš) mají v počítadle vlastní počet `stranek`
// a strop 30 na deník pro všechny verze. Stejné číslo je ve firestore.rules (limitStranek).
const LIMIT_STRANEK = 30;
const KOLEKCE_STRANEK = ['stranky', 'stranky-koncepty', 'stranky-kos'];
const _jeStranka = ref => { const c = String(ref.path).split('/'); return KOLEKCE_STRANEK.indexOf(c[c.length - 2]) !== -1; };
const limitPrispevkuPro = u => (u && u.stav === 'placeno') ? LIMIT_PRISPEVKU : (u && u.beta ? LIMIT_PRISPEVKU_BETA : LIMIT_PRISPEVKU_ZDARMA);
const _jePrispevek = ref => { const c = String(ref.path).split('/'); return KOLEKCE_PRISPEVKU.indexOf(c[c.length - 2]) !== -1 && ['about', 'jinde'].indexOf(c[c.length - 1]) === -1; };
const _casServeru = () => firebase.firestore.FieldValue.serverTimestamp();
// Stav příspěvků z dokumentu počítadla (starší počítadla pole nemají = 0).
const _stavPrispevku = c => {
  const ted = Number(c.ted) || 0, dnes = Number(c.dnes) || 0, stranek = Number(c.stranek) || 0;
  const cas = c.cas ? (typeof c.cas.toMillis === "function" ? c.cas.toMillis() : Number(c.cas) || 0) : 0;
  const stejnyDen = cas && Math.floor(cas / 86400000) === Math.floor(Date.now() / 86400000);
  return { ted: ted, dnes: stejnyDen ? dnes : 0, stranek: stranek, puvodni: { ted: c.ted, dnes: c.dnes, cas: c.cas, stranek: c.stranek } };
};
// Pole ted/dnes/cas, která se při zápisu jiného dokumentu (stránka) nemění.
const _beze = o => { const v = {}; Object.keys(o).forEach(k => { if (o[k] !== undefined && o[k] !== null) v[k] = o[k]; }); return v; };
const _znameDokumenty = new Set(); // cesty dokumentů, o kterých víme, že v cloudu už jsou
const _kolekceAId = ref => { const c = String(ref.path).split('/'); return c[c.length - 2] + '/' + c[c.length - 1]; };
const _zapisOdmitnut = e => !!e && (e.code === 'permission-denied' || /insufficient permissions/i.test(String(e.message || '')));
// Zápisy, které sahají na počítadlo, jdou jeden po druhém. Dva souběžné by si
// přečetly stejné číslo a pravidla by druhý odmítla (počítadlo smí růst jen o jedna).
let _frontaPocitadla = Promise.resolve();
const _vRade = prace => {
  const dalsi = _frontaPocitadla.then(prace, prace);
  _frontaPocitadla = dalsi.catch(() => {});
  return dalsi;
};
const _pockej = ms => new Promise(r => setTimeout(r, ms));
// Odmítnutí může znamenat i to, že počítadlo právě zvedlo jiné zařízení. Proto
// to zkusíme ještě dvakrát; skutečné odmítnutí (plný deník, denní limit) projde také.
const _sOpakovanim = (prace, pokus) => prace().catch(e => {
  if (!_zapisOdmitnut(e) || (pokus || 0) >= 2) throw e;
  return _pockej(150 + Math.random() * 250).then(() => _sOpakovanim(prace, (pokus || 0) + 1));
});
// Transakce: existuje-li dokument, jen ho přepíše; jinak zvýší počítadlo a založí ho.
const _zapisZaznamTransakci = (ref, data, volby) => _vRade(() => _sOpakovanim(() => _zapisZaznamJednou(ref, data, volby))).then(() => { _znameDokumenty.add(ref.path); });
const _zapisZaznamJednou = (ref, data, volby) => stavUctu().catch(() => null).then(u => {
  const placeno = !!u && u.stav === 'placeno';
  const limit = placeno ? LIMIT_ZAZNAMU : LIMIT_ZAZNAMU_ZKUSEBNI;
  const citac = fbDb.doc('zaznamy/' + DENIK);
  return fbDb.runTransaction(tx => tx.get(ref).then(d => {
    if (d.exists) { if (volby) tx.set(ref, data, volby); else tx.set(ref, data); return null; }
    // me369: nové počítadlo začíná tam, kde účet skončil u smazaného deníku (odchody/<uid>.zaznamu)
    const _u = typeof fbAuth !== 'undefined' && fbAuth ? fbAuth.currentUser : null;
    const odchod = _u ? fbDb.doc('odchody/' + _u.uid) : null;
    return Promise.all([tx.get(citac), odchod ? tx.get(odchod).catch(() => null) : null]).then(([c, o]) => {
      const od = o && o.exists ? (o.data() || {}) : {};
      const start = Number(od.zaznamu) || 0;
      // me550: nové počítadlo začíná počtem příspěvků a stránek, který si odnesla značka odchodu
      const cd = c.exists ? (c.data() || {}) : _beze({ ted: Number(od.prispevku) || undefined, stranek: Number(od.stranek) || undefined, obdobi: od.obdobi, obdobiOd: od.obdobiOd });
      const pocet = c.exists ? (Number(cd.pocet) || 0) : start;
      const sp = _stavPrispevku(cd);
      const obd = _obdobiPro(cd, pocet); // me554
      let novy;
      if (_jePrispevek(ref)) {
        const lp = limitPrispevkuPro(u);
        if (sp.ted >= lp) throw Object.assign(new Error('limit prispevku'), { code: 'limit-prispevku', limit: lp, placeno: placeno });
        if (sp.dnes >= DENNI_LIMIT && !(u && u.prvniTyden)) throw Object.assign(new Error('denni limit'), { code: 'limit-den' });
        if (obd.vObdobi >= limit) throw Object.assign(new Error('limit zaznamu'), { code: 'limit-zaznamu', placeno: placeno });
        novy = Object.assign(_beze({ pocet: pocet + 1, posledni: _kolekceAId(ref), ted: sp.ted + 1, dnes: sp.dnes + 1, cas: _casServeru(), stranek: sp.puvodni.stranek }), obd.pole);
      } else if (_jeStranka(ref)) {
        if (sp.stranek >= LIMIT_STRANEK) throw Object.assign(new Error('limit stranek'), { code: 'limit-stranek', limit: LIMIT_STRANEK });
        if (obd.vObdobi >= limit) throw Object.assign(new Error('limit zaznamu'), { code: 'limit-zaznamu', placeno: placeno });
        novy = Object.assign({ pocet: pocet + 1, posledni: _kolekceAId(ref) }, _beze(sp.puvodni), { stranek: sp.stranek + 1 }, obd.pole);
      } else {
        if (obd.vObdobi >= limit) throw Object.assign(new Error('limit zaznamu'), { code: 'limit-zaznamu', placeno: placeno });
        novy = Object.assign({ pocet: pocet + 1, posledni: _kolekceAId(ref) }, _beze(sp.puvodni), obd.pole);
      }
      tx.set(citac, novy);
      if (volby) tx.set(ref, data, volby); else tx.set(ref, data);
      return null;
    });
  }));
});
// Zápis dokumentu deníku. O známém dokumentu víme, že existuje: obyčejný zápis.
// Kdyby mezitím zmizel (smazán jinde), pravidla ho odmítnou a zkusíme to transakcí.
const zapisZaznam = (ref, data, volby) => {
  if (!_znameDokumenty.has(ref.path)) return _zapisZaznamTransakci(ref, data, volby);
  return (volby ? ref.set(data, volby) : ref.set(data)).catch(e => {
    if (!_zapisOdmitnut(e)) throw e;
    _znameDokumenty.delete(ref.path);
    return _zapisZaznamTransakci(ref, data, volby);
  });
};
// Přesun dokumentu mezi sesterskými kolekcemi jedním zápisem (cíl se zapíše
// a zdroj smaže naráz, takže se dokument neztratí ani nezdvojí).
const presunZaznam = (zRef, doRef, data) => {
  const davka = fbDb.batch();
  davka.set(doRef, data);
  davka.delete(zRef);
  return davka.commit().catch(e => {
    if (!_zapisOdmitnut(e)) throw e;
    // zdroj v cloudu není: cíl založ řádně (s počítadlem) a zdroj smaž zvlášť
    return zapisZaznam(doRef, data).then(() => zRef.delete().catch(() => {}));
  }).then(() => { _znameDokumenty.add(doRef.path); _znameDokumenty.delete(zRef.path); });
};
// me500: trvalé smazání příspěvku (vysypání koše, zahození). Najde, ve které ze tří
// kolekcí příspěvek je, a jedním zápisem ho smaže a ubere jedna z `ted` v počítadle
// (pravidla to dovolí jen s důkazem, že příspěvek opravdu zmizel). Kdyby ubrání
// neprošlo (starší počítadlo bez `ted`), příspěvek se smaže aspoň sám.
const smazPrispevek = (zakladDeniku, id) => _vRade(() => {
  const refy = KOLEKCE_PRISPEVKU.map(k => fbDb.doc(zakladDeniku + '/' + k + '/' + id));
  const citac = fbDb.doc('zaznamy/' + DENIK);
  const jen = () => Promise.all(refy.map(r => r.delete().catch(() => {})));
  return fbDb.runTransaction(tx => Promise.all(refy.map(r => tx.get(r))).then(ds => tx.get(citac).then(c => {
    const kde = ds.map((d, i) => d.exists ? i : -1).filter(i => i !== -1);
    kde.forEach(i => tx.delete(refy[i]));
    const cd = c.exists ? (c.data() || {}) : null;
    if (kde.length === 1 && cd && (Number(cd.ted) || 0) > 0) {
      tx.set(citac, _beze({ pocet: cd.pocet, posledni: _kolekceAId(refy[kde[0]]), ted: (Number(cd.ted) || 0) - 1, dnes: cd.dnes, cas: cd.cas, stranek: cd.stranek, obdobi: cd.obdobi, obdobiOd: cd.obdobiOd }));
    }
    return kde.length;
  }))).catch(e => { if (!_zapisOdmitnut(e)) throw e; return jen(); });
}).then(() => { refyHotovo(zakladDeniku, id); });
// me550: trvalé smazání stránky s ubráním počtu stránek (stejně jako smazPrispevek).
// me620: u Logu nejdřív jeho zápisy (u obyčejné stránky je podkolekce prázdná, stojí to jedno čtení)
const smazStranku = (zakladDeniku, id) => _smazKolekciDeniku(zakladDeniku + '/logy/' + id + '/zapisy').catch(() => 0)
  .then(() => _smazKolekciDeniku(zakladDeniku + '/nyni/' + id + '/radky').catch(() => 0)) // me627: lines of the Now page
  .then(() => _smazKolekciDeniku(zakladDeniku + '/odkazy/' + id + '/radky').catch(() => 0)) // me672: links of the Links page
  .then(() => _smazStrankuJen(zakladDeniku, id));
const _smazStrankuJen = (zakladDeniku, id) => _vRade(() => {
  const refy = KOLEKCE_STRANEK.map(k => fbDb.doc(zakladDeniku + '/' + k + '/' + id));
  const citac = fbDb.doc('zaznamy/' + DENIK);
  const jen = () => Promise.all(refy.map(r => r.delete().catch(() => {})));
  return fbDb.runTransaction(tx => Promise.all(refy.map(r => tx.get(r))).then(ds => tx.get(citac).then(c => {
    const kde = ds.map((d, i) => d.exists ? i : -1).filter(i => i !== -1);
    kde.forEach(i => tx.delete(refy[i]));
    const cd = c.exists ? (c.data() || {}) : null;
    if (kde.length === 1 && cd && (Number(cd.stranek) || 0) > 0) {
      tx.set(citac, _beze({ pocet: cd.pocet, posledni: _kolekceAId(refy[kde[0]]), ted: cd.ted, dnes: cd.dnes, cas: cd.cas, stranek: (Number(cd.stranek) || 0) - 1, obdobi: cd.obdobi, obdobiOd: cd.obdobiOd }));
    }
    return kde.length;
  }))).catch(e => { if (!_zapisOdmitnut(e)) throw e; return jen(); });
}).then(() => { KOLEKCE_STRANEK.forEach(k => _znameDokumenty.delete(zakladDeniku + '/' + k + '/' + id)); });
const refyHotovo = (zakladDeniku, id) => { KOLEKCE_PRISPEVKU.forEach(k => _znameDokumenty.delete(zakladDeniku + '/' + k + '/' + id)); };
let _zaznamHlasen = 0;
const ohlasLimitZaznamu = e => {
  if (!e || ['limit-zaznamu', 'limit-prispevku', 'limit-den', 'limit-stranek'].indexOf(e.code) === -1) return false;
  const ted = Date.now();
  if (ted - _zaznamHlasen > 15000) {
    _zaznamHlasen = ted;
    if (e.code === 'limit-stranek') window.alert('Your journal has ' + LIMIT_STRANEK + ' pages, the most it can hold. To add a new page, delete one you no longer need (pages in the trash count too).');
    else if (e.code === 'limit-den') window.alert("That's a lot of new posts for one day. The rest can wait until tomorrow.");
    else if (e.code === 'limit-prispevku' && !e.placeno) {
      if (window.confirm('Your journal is full: ' + e.limit + ' posts. Everything stays as it is. To add something new, delete an older post, or make room for ' + LIMIT_PRISPEVKU.toLocaleString('en-US') + ' posts with Journal. Open pricing?')) {
        window.open('https://nothings.me/pricing', '_blank', 'noopener');
      }
    }
    else window.alert('Your journal is full: ' + (e.code === 'limit-prispevku' ? e.limit + ' posts' : 'the limit of entries') + '. To add something new, delete an older post.');
  }
  return true;
};
// Hlášku o nepovedeném nahrání ukaž nejvýš jednou za pár vteřin (při
// nahrávání víc fotek naráz by jinak vyskočila pro každou zvlášť).
let _fotkaHlasena = 0;
const ohlasFotku = e => {
  const ted = Date.now();
  if (ted - _fotkaHlasena < 5000) return;
  _fotkaHlasena = ted;
  window.alert(e && e.code === 'limit-fotek'
    ? 'This journal has reached its limit of ' + Number(e.limit || 0).toLocaleString('en-US') + ' uploaded photos.'
    : 'The photo could not be uploaded. Please try again.');
};
// Nahraje obrázek do úložiště a vrátí jeho odkaz. Na nothings.me se fotka
// NIKDY neukládá přímo do záznamu jako base64 (v původní aplikaci to byla
// nouzová cesta): obešlo by to limit a nafukovalo databázi. Když nahrání
// nejde, uživatel dostane hlášku a fotka se nevloží.
// Ukazatel nahrávání: malý štítek dole na obrazovce s kolečkem, dokud se fotka posílá.
// Počítá souběžná nahrání, zmizí, až doběhne poslední.
let _nahravaSe = 0;
const ukazNahravani = o => {
  _nahravaSe = Math.max(0, _nahravaSe + o);
  try {
    let n = document.getElementById('nahravani-fotky');
    if (_nahravaSe > 0) {
      if (!n) {
        n = document.createElement('div'); n.id = 'nahravani-fotky';
        n.setAttribute('role', 'status'); n.setAttribute('aria-live', 'polite');
        const k = document.createElement('span'); k.className = 'nf-kolecko';
        const t = document.createElement('span'); t.className = 'nf-text';
        n.appendChild(k); n.appendChild(t); document.body.appendChild(n);
      }
      n.querySelector('.nf-text').textContent = _nahravaSe > 1 ? T('Nahrávám fotky…') + ' (' + _nahravaSe + ')' : T('Nahrávám fotku…');
    } else if (n) n.remove();
  } catch (e) {}
};
// me751: cbChyba (optional) is called when the upload fails, so the place that waits for it can say so
const uploadImageGetUrl = (file, cbPuvodni, cbChyba) => {
  // ukazatel se schová přesně jednou: po úspěchu, po chybě, nebo nejdéle za 90 s
  let bezi = true;
  const konec = () => { if (bezi) { bezi = false; clearTimeout(pojistka); ukazNahravani(-1); } };
  const pojistka = setTimeout(konec, 90000);
  ukazNahravani(1);
  const cb = url => { konec(); cbPuvodni(url); };
  const ohlasFotkuPuvodni = ohlasFotku;
  const ohlasFotkuAKonec = e => { konec(); ohlasFotkuPuvodni(e); if (cbChyba) cbChyba(e); };
  shrinkImageFile(file, dataUrl => {
    if (!fbAuth || !fbAuth.currentUser) { ohlasFotkuAKonec(); return; }
    // nahrání do úložiště je zápis – App Check má být zapnutý dřív než ono
    Promise.all([zajistiAppCheck(), zajistiStorage(), uidFotek()]).then(([, ulozne, uid]) => {
      if (!ulozne) throw new Error('uloziste neni');
      const jmeno = jmenoFotky();
      return fetch(dataUrl).then(r => r.blob()).then(blob => rezervujFotku(jmeno).then(() => {
        const ref = fbStorage.ref().child('u/' + uid + '/' + jmeno);
        return ref.put(blob, ULOZISTE_META).then(() => ref.getDownloadURL()).then(cb);
      }));
    }).catch(ohlasFotkuAKonec);
  });
};
// Předvolby ze starší verze aplikace se už nepoužívají. Nastavení deníku (stránky, sdílení,
// vyhledávače) se ukládá jinde.
const DEFAULT_PREFS = {};
const loadPrefs = () => {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (raw) {
      const p = {
        ...DEFAULT_PREFS,
        ...JSON.parse(raw)
      };
      if (!p.bulletReset) {
        p.bullet = 'none';
        p.bulletReset = true;
      } // jednorázově: úkoly bez odrážky
      return p;
    }
  } catch (e) {}
  return {
    ...DEFAULT_PREFS,
    bulletReset: true
  };
};
// barvy pozadí úkolu (highlight)
const HL = {
  blue: '#e2e8ec',
  red: '#f0dccf',
  green: '#dde6cf',
  yellow: '#f3e6c4'
};
// jemný diagonální přechod stejné barvy – pro pozadí barevných karet (shora světlejší)
const HL_GRAD = {
  blue: 'linear-gradient(160deg, #edf2f5 0%, #e2e8ec 55%, #d6dfe5 100%)',
  red: 'linear-gradient(160deg, #f7e9df 0%, #f0dccf 55%, #e9d0bf 100%)',
  green: 'linear-gradient(160deg, #e9efdd 0%, #dde6cf 55%, #d2ddc0 100%)',
  yellow: 'linear-gradient(160deg, #f8efd6 0%, #f3e6c4 55%, #eddcb2 100%)'
};
// tmavé odstíny stejné barvy – pro čitelný popisek na barevném pozadí
const HL_INK = {
  blue: '#465c6b',
  red: '#8a4b34',
  green: '#46583a',
  yellow: '#7c5e12'
};
const HL_LIST = [['', 'Žádná'], ['blue', 'Modrá'], ['red', 'Červená'], ['green', 'Zelená'], ['yellow', 'Žlutá']];

/* ---------- Auto-přesun: úkol ze seznamu s termínem do N dnů → do dne ---------- */

/* ---------- Galerie v2: nová kolekce a klíče ---------- */
const GALLERY_COL = DENIK_DATA + 'galerie-v2'; // Firestore kolekce se záznamy galerie
const KOS_COL = DENIK_DATA + 'galerie-v2-kos'; // koš má vlastní kolekci (veřejnost do ní nevidí ani dotazem)
// me184: koncepty záznamů, stejně jako koš ve vlastní kolekci, kterou čte jen vlastník
const KONCEPTY_COL = DENIK_DATA + 'galerie-v2-koncepty';
/* ---------- Vlastní stránky ---------- */
// Tři kolekce schválně, stejně jako u koše: pravidlo podle OBSAHU
// dokumentu nechrání dotaz na celou kolekci, takže koncepty ani koš nesmí ležet
// mezi publikovanými. Publikování i mazání je proto přesun mezi kolekcemi.
const STRANKY_COL = DENIK_DATA + 'stranky';                 // publikované (čte kdokoli)
const STRANKY_KONCEPTY_COL = DENIK_DATA + 'stranky-koncepty'; // rozepsané (jen správce)
const STRANKY_KOS_COL = DENIK_DATA + 'stranky-kos';           // smazané (jen správce)
const ZMENY_COL = DENIK_DATA + 'zmeny';                       // me327: „What changed“ (čte kdokoli)
// me620: Log je stránka s polem log ({zalozky, uvod}). Zápisy má ve vlastní podkolekci
// logy/<id stránky>/zapisy: veřejnost je čte jen u zveřejněné stránky (pravidla), majitel vždy.
const LOG_ZAPISY_COL = idStranky => DENIK_DATA + 'logy/' + idStranky + '/zapisy';
const LOG_TEXT_MAX = 3000;   // stejné číslo v pravidlech (platnyZapisLogu)
const LOG_ZALOZKA_MAX = 30;
const LOG_ZALOZEK_MAX = 12;
const LOG_UVOD_MAX = 160;
// me621: Log může založit každý deník (dřív jen zoli na zkoušku)
const logJdeZalozit = () => true;
const cistaZalozka = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, LOG_ZALOZKA_MAX);
const cistyLog = x => {
  if (!x || typeof x !== 'object') return null;
  const zalozky = [];
  (Array.isArray(x.zalozky) ? x.zalozky : []).forEach(z => { const c = cistaZalozka(z); if (c && zalozky.indexOf(c) === -1 && zalozky.length < LOG_ZALOZEK_MAX) zalozky.push(c); });
  // me786: z = the Log this one grew out of (Make a log), tise = that Log does not mention it
  const z = typeof x.z === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(x.z) ? x.z : '';
  return Object.assign({ zalozky: zalozky, uvod: typeof x.uvod === 'string' ? x.uvod.replace(/\s+/g, ' ').trim().slice(0, LOG_UVOD_MAX) : '' }, z ? { z: z } : {}, z && x.tise === true ? { tise: true } : {});
};
// me627: NOW (jmeno.nothings.me/now). One page per journal with groups the owner names
// (at most 6, the page field now: {uvod, skupiny, log}) and short lines in them (at most 5 per group,
// 200 characters each). Lines live in their own subcollection nyni/<page id>/radky with fixed ids r1..r30,
// so the rules bound their number without a counter. Each line keeps when it started (od, editable)
// and when its text last changed (zmeneno, server time): the line fades with that age.
// The same numbers are in firestore.rules (platnyNow, platnyRadekNow).
const NOW_RADKY_COL = idStranky => DENIK_DATA + 'nyni/' + idStranky + '/radky';
const NOW_SLUG = 'now';
const NOW_SKUPIN_MAX = 6;
const NOW_RADKU_MAX = 5;          // per group
const NOW_RADKU_CELKEM = 30;      // ids r1..r30
const NOW_TEXT_MAX = 200;
const NOW_UVOD_MAX = 300;   // me633: was 160, too short for two sentences
const NOW_SKUPINA_MAX = 30;
// me751: up to three photos on Now, kept in the page field now.fotky: [{url, kdy}], kdy = when the photo was put there (ms).
// A photo fades for seven days, then only the owner sees it; a new one takes the place of the oldest one (me760: even before its seven days are over).
// The same numbers are in firestore.rules (platnaFotkaNow).
const NOW_FOTEK_MAX = 3;
const NOW_FOTKA_DNI = 7;
const cisteFotkyNow = l => (Array.isArray(l) ? l : [])
  .map(f => f && typeof f === 'object' ? { url: cistaFotkaMe(f.url), kdy: typeof f.kdy === 'number' && isFinite(f.kdy) && f.kdy > 0 ? Math.round(f.kdy) : 0 } : null)
  .filter(f => f && f.url && f.kdy).sort((a, b) => b.kdy - a.kdy).slice(0, NOW_FOTEK_MAX);
// whole calendar days, like the ages of the lines
const stariFotkyNow = f => { const a = new Date(f.kdy), b = new Date(); a.setHours(12, 0, 0, 0); b.setHours(12, 0, 0, 0); return Math.max(0, Math.round((b - a) / 86400000)); };
const jeZivaFotkaNow = f => stariFotkyNow(f) < NOW_FOTKA_DNI;
const silaFotkyNow = d => [1, 1, .92, .84, .74, .62, .48][d] || .42;
const fotkaNowMala = src => JE_FOTKA_Z_ULOZISTE.test(src || '')
  ? 'https://wsrv.nl/?url=' + encodeURIComponent(src) + '&w=480&h=480&fit=cover&a=attention&output=webp&q=82&maxage=1y'
  : src;
const cistaSkupinaNow = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, NOW_SKUPINA_MAX);
const cistyNow = x => {
  if (!x || typeof x !== 'object') return null;
  const skupiny = [];
  (Array.isArray(x.skupiny) ? x.skupiny : []).forEach(z => { const c = cistaSkupinaNow(z); if (c && skupiny.indexOf(c) === -1 && skupiny.length < NOW_SKUPIN_MAX) skupiny.push(c); });
  return {
    uvod: typeof x.uvod === 'string' ? x.uvod.replace(/\s+/g, ' ').trim().slice(0, NOW_UVOD_MAX) : '',
    skupiny: skupiny,
    log: typeof x.log === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(x.log) ? x.log : '',
    fotky: cisteFotkyNow(x.fotky) // me751
  };
};
// me672: LINKS (jmeno.nothings.me/links). One page per journal: a kept list of links in groups the owner names
// (at most 8, the page field links: {uvod, skupiny, log}). Every link is its own document in the subcollection
// odkazy/<page id>/radky with fixed ids o1..o200, so the rules bound their number without a counter
// (at most 30 per group is kept by the app). A link has a name, an address and an optional note.
// The same numbers are in firestore.rules (platnyLinks, platnyOdkazLinks).
const LINKS_RADKY_COL = idStranky => DENIK_DATA + 'odkazy/' + idStranky + '/radky';
const LINKS_SLUG = 'links';
const LINKS_SKUPIN_MAX = 8;
const LINKS_VE_SKUPINE = 30;
const LINKS_CELKEM = 200;        // ids o1..o200
const LINKS_NAZEV_MAX = 120;
const LINKS_POZNAMKA_MAX = 200;
const LINKS_ADRESA_MAX = 500;
const LINKS_UVOD_MAX = 300;
const cistaSkupinaLinks = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, NOW_SKUPINA_MAX);
// An address someone typed or pasted: https:// is added when missing; anything but http(s) is refused.
const cistaAdresaLinks = v => {
  let u = String(v == null ? '' : v).trim();
  if (!u) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
  if (!/^https?:\/\/[^\s<>"]+\.[^\s<>"]+$/i.test(u) || u.length > LINKS_ADRESA_MAX) return '';
  try { const x = new URL(u); return /^https?:$/.test(x.protocol) && x.hostname.indexOf('.') !== -1 ? u : ''; } catch (e) { return ''; }
};
const cistyLinks = x => {
  if (!x || typeof x !== 'object') return null;
  const skupiny = [];
  (Array.isArray(x.skupiny) ? x.skupiny : []).forEach(z => { const c = cistaSkupinaLinks(z); if (c && skupiny.indexOf(c) === -1 && skupiny.length < LINKS_SKUPIN_MAX) skupiny.push(c); });
  return {
    uvod: typeof x.uvod === 'string' ? x.uvod.replace(/\s+/g, ' ').trim().slice(0, LINKS_UVOD_MAX) : '',
    skupiny: skupiny,
    log: typeof x.log === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(x.log) ? x.log : ''
  };
};
// me748: ME (jmeno.nothings.me/me). One page per journal, the fourth fixed page beside Log, Now and Links: a photo
// in a circle and a few sentences about the owner; under them (me749) the page puts itself together from the
// journal's Now, Log and Links, and (me790) the newest photos from the wall. Everything stored lives in the page field
// me: {jmeno, text, foto, skryt, email, odkazy}; jmeno is the owner's name in the heading, empty = the name of the page;
// skryt lists the parts the owner hid, email and odkazy are the quiet row under the text (me762). The same numbers are in firestore.rules (platnyMe).
const ME_SLUG = 'me';
const ME_TEXT_MAX = 600;          // characters the reader sees
const ME_TEXT_HTML_MAX = 3000;    // the stored text with its marks and links
const ME_FOTO_MAX = 600;
const ME_JMENO_MAX = 60;          // me790
const ME_FOTEK_ZE_ZDI = 3, ME_SKUPIN_NOW = 3; // me790: photos from the wall and groups of Now on Me; the rest is one tap away
const _meEsc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const _meAdresa = u => {
  const a = String(u || '').trim();
  return /^(https?:\/\/[^\s<>"']+|mailto:[^\s<>"']+@[^\s<>"']+)$/i.test(a) && a.length <= 500 ? a : '';
};
// The text about the owner as a list of pieces: {t: text, b: bold, i: italic, u: address} or {br: true}.
// Whatever comes in (the editor's own markup, pasted text, a stored value), only words, bold, italic,
// links to http(s) and mailto addresses and line breaks come out; nothing else is ever kept or run.
const kusyTextuMe = html => {
  const kusy = [];
  if (!html || typeof document === 'undefined') return kusy;
  const tpl = document.createElement('template');
  tpl.innerHTML = String(html).slice(0, 20000);
  let zbyva = ME_TEXT_MAX;
  const zlom = () => { if (kusy.length && !kusy[kusy.length - 1].br) kusy.push({ br: true }); };
  const jdi = (uzel, st) => {
    uzel.childNodes.forEach(n => {
      if (n.nodeType === 3) {
        const t = n.nodeValue.replace(/\s+/g, ' ').slice(0, zbyva);
        if (!t || (t === ' ' && (!kusy.length || kusy[kusy.length - 1].br))) return;
        zbyva -= t.length;
        const p = kusy[kusy.length - 1];
        if (p && !p.br && !!p.b === !!st.b && !!p.i === !!st.i && (p.u || '') === (st.u || '')) p.t += t;
        else kusy.push({ t: t, ...(st.b ? { b: true } : {}), ...(st.i ? { i: true } : {}), ...(st.u ? { u: st.u } : {}) });
        return;
      }
      if (n.nodeType !== 1) return;
      const tag = n.tagName.toUpperCase();
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEMPLATE' || tag === 'IFRAME' || tag === 'OBJECT' || tag === 'SVG') return;
      if (tag === 'BR') { if (kusy.length) kusy.push({ br: true }); return; }
      const blok = tag === 'P' || tag === 'DIV' || tag === 'LI' || /^H[1-6]$/.test(tag);
      if (blok) zlom();
      const dal = Object.assign({}, st);
      if (tag === 'B' || tag === 'STRONG') dal.b = true;
      if (tag === 'I' || tag === 'EM') dal.i = true;
      if (tag === 'A') { const u = _meAdresa(n.getAttribute('href')); if (u) dal.u = u; }
      jdi(n, dal);
      if (blok) zlom();
    });
  };
  jdi(tpl.content, {});
  // at most two line breaks in a row, none at the ends, no spaces around a break
  const ven = [];
  kusy.forEach(k => {
    if (k.br) { if (ven.length && !(ven.length > 1 && ven[ven.length - 1].br && ven[ven.length - 2].br)) ven.push(k); return; }
    ven.push(k);
  });
  while (ven.length && ven[ven.length - 1].br) ven.pop();
  ven.forEach((k, i) => { if (k.br) return; if (i === 0 || ven[i - 1].br) k.t = k.t.replace(/^ +/, ''); if (i === ven.length - 1 || ven[i + 1].br) k.t = k.t.replace(/ +$/, ''); });
  return ven.filter(k => k.br || k.t);
};
const htmlZKusuMe = kusy => kusy.map(k => {
  if (k.br) return '<br>';
  let h = _meEsc(k.t);
  if (k.i) h = '<i>' + h + '</i>';
  if (k.b) h = '<b>' + h + '</b>';
  if (k.u) h = '<a href="' + _meEsc(k.u).replace(/"/g, '&quot;') + '">' + h + '</a>';
  return h;
}).join('');
const cistyTextMe = html => { const h = htmlZKusuMe(kusyTextuMe(html)); return h.length <= ME_TEXT_HTML_MAX ? h : _meEsc(kusyTextuMe(html).map(k => k.br ? ' ' : k.t).join('').slice(0, ME_TEXT_MAX)); };
const delkaTextuMe = html => kusyTextuMe(html).reduce((n, k) => n + (k.br ? 1 : k.t.length), 0);
const slovaTextuMe = html => kusyTextuMe(html).map(k => k.br ? ' ' : k.t).join('').replace(/\s+/g, ' ').trim();
const cistaFotkaMe = v => typeof v === 'string' && /^https:\/\/[^\s<>"']+$/.test(v) && v.length <= ME_FOTO_MAX ? v : '';
// me762: the row under the text: one e-mail and up to five links to anywhere, https only. The name is the owner's;
// until it is typed, it comes from the address (instagram.com/anna is "instagram").
const ME_ODKAZU_MAX = 5, ME_ODKAZ_NAZEV_MAX = 40, ME_EMAIL_MAX = 200;
const cistyEmailMe = v => {
  const e = String(v == null ? '' : v).trim().replace(/^mailto:/i, '');
  return e.length <= ME_EMAIL_MAX && /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(e) ? e : '';
};
const cistaAdresaMe = v => {
  const u = cistaAdresaLinks(String(v == null ? '' : v).trim().replace(/^http:/i, 'https:'));
  return /^https:\/\//.test(u) && !/['\\]/.test(u) ? u : '';
};
const SITE_ME = { 'instagram.com': 'instagram', 'facebook.com': 'facebook', 'threads.net': 'threads', 'threads.com': 'threads', 'x.com': 'x', 'twitter.com': 'x',
  'youtube.com': 'youtube', 'youtu.be': 'youtube', 'tiktok.com': 'tiktok', 'github.com': 'github', 'gitlab.com': 'gitlab', 'linkedin.com': 'linkedin',
  'bsky.app': 'bluesky', 'mastodon.social': 'mastodon', 'mastodon.online': 'mastodon', 'goodreads.com': 'goodreads', 'letterboxd.com': 'letterboxd',
  'open.spotify.com': 'spotify', 'last.fm': 'last.fm', 'discogs.com': 'discogs', 'flickr.com': 'flickr', 'pinterest.com': 'pinterest', 'reddit.com': 'reddit',
  'medium.com': 'medium', 'strava.com': 'strava', 'twitch.tv': 'twitch', 't.me': 'telegram', 'wa.me': 'whatsapp' };
const nazevOdkazuMe = adresa => {
  try {
    const x = new URL(adresa), h = x.hostname.toLowerCase().replace(/^(www|m)\./, '');
    return SITE_ME[h] || (/^\/@[^/]+\/?$/.test(x.pathname) ? 'mastodon' : h.slice(0, ME_ODKAZ_NAZEV_MAX));
  } catch (e) { return ''; }
};
const cisteOdkazyMe = l => {
  const ven = [];
  (Array.isArray(l) ? l : []).forEach(o => {
    const adresa = cistaAdresaMe(o && o.adresa);
    if (!adresa || ven.length >= ME_ODKAZU_MAX || ven.some(x => x.adresa === adresa)) return;
    const nazev = String((o && o.nazev) || '').replace(/\s+/g, ' ').trim().slice(0, ME_ODKAZ_NAZEV_MAX).trim();
    ven.push({ nazev: nazev || nazevOdkazuMe(adresa), adresa: adresa });
  });
  return ven;
};
const cistyMe = x => {
  if (!x || typeof x !== 'object') return null;
  const skryt = ['wall', 'now', 'log', 'links'].filter(k => Array.isArray(x.skryt) && x.skryt.indexOf(k) >= 0);
  return { jmeno: String(x.jmeno == null ? '' : x.jmeno).replace(/\s+/g, ' ').trim().slice(0, ME_JMENO_MAX).trim(), text: typeof x.text === 'string' ? cistyTextMe(x.text) : '', foto: cistaFotkaMe(x.foto), skryt: skryt, email: cistyEmailMe(x.email), odkazy: cisteOdkazyMe(x.odkazy) };
};
// The photo in the circle, small: through wsrv.nl like the photos of posts.
const fotkaMeMala = src => JE_FOTKA_Z_ULOZISTE.test(src || '')
  ? 'https://wsrv.nl/?url=' + encodeURIComponent(src) + '&w=264&h=264&fit=cover&a=attention&output=webp&q=82&maxage=1y'
  : src;
// me750: the same photo large, for the moment a visitor taps the circle (whole, not cut to a circle)
const fotkaMeVelka = src => JE_FOTKA_Z_ULOZISTE.test(src || '')
  ? 'https://wsrv.nl/?url=' + encodeURIComponent(src) + '&w=1400&fit=inside&output=webp&q=85&maxage=1y'
  : src;
const STRANKA_HTML_MAX = 700000;  // limit obsahu (musí sedět s pravidly Firestore)
// V menu deníku je nejvýš pět stránek (me644, dřív tři). Na užší obrazovce jsou v nabídce ≡,
// ostatní stránky mohou být v patičce. Guide a ukázky Now/Log majitele se nepočítají.
const NEJVIC_V_MENU = 5;
// me763: when another page is the journal's home, the wall has this address and its own place in the menu
const ZED_SLUG = 'wall';
const STRANKA_NAZEV_MAX = 120;

// Adresy, které patří appce nebo skutečným souborům – ty si stránka vzít nesmí.
const REZERVOVANE_SLUGY = [
  '', 'index', 'index-html', 'robots', 'robots-txt', 'sitemap', 'sitemap-xml',
  'manifest', 'manifest-webmanifest', 'js', 'netlify', 'assets', 'api',
  'nothings-kod', 'nothings-kod-zip', 'qr-prispevek', 'favicon', 'admin',
  'navod', // navod.html leží vedle appky a má vlastní vzhled
  'everything' // me721: the opposite of nothings lives at /everything
  // me621: 'changes' už vyhrazené není, What changed nahradil Log a ten na /changes může být
];
const jeRezervovanySlug = slug => REZERVOVANE_SLUGY.indexOf(cleanPageSlug(slug)) !== -1;

// Adresa z názvu, když ji správce nevyplní.
const slugZNazvu = nazev => cleanPageSlug(nazev) || 'stranka';

// Jednotný tvar dokumentu stránky – ať přijde odkudkoli, ven jde vždycky totéž.
const normalizujStranku = (id, data, stav) => {
  const d = data || {};
  const slug = cleanPageSlug(d.slug) || slugZNazvu(d.nazev);
  const aliasy = Array.isArray(d.aliasy)
    ? d.aliasy.map(cleanPageSlug).filter((a, i, pole) => a && a !== slug && pole.indexOf(a) === i).slice(0, 12)
    : [];
  return {
    id: id,
    slug: slug,
    aliasy: aliasy,
    nazev: String(d.nazev || 'Stránka').slice(0, STRANKA_NAZEV_MAX),
    html: typeof sanitizeRichHtml === 'function' ? sanitizeRichHtml(d.html || '') : String(d.html || ''),
    seoTitulek: String(d.seoTitulek || '').slice(0, 70),
    seoPopis: String(d.seoPopis || '').slice(0, 180),
    vMenu: d.vMenu === true,
    vPaticce: d.vPaticce === true,
    domov: d.domov === true, // me763: this page opens at the journal's own address
    poradi: typeof d.poradi === 'number' ? d.poradi : 100,
    systemova: d.systemova === 'about' || d.systemova === 'jinde' ? d.systemova : '',
    log: cistyLog(d.log), // me620: null = obyčejná stránka
    now: cistyNow(d.now), // me627: null = not the Now page
    links: cistyLinks(d.links), // me672: null = not the Links page
    me: cistyMe(d.me), // me748: null = not the Me page
    odkaz: cistaAdresaLinks(d.odkaz), // me707: '' = a page; otherwise a link to another site, shown in the menu or the footer like a page
    createdAt: typeof d.createdAt === 'number' ? d.createdAt : 0,
    updatedAt: typeof d.updatedAt === 'number' ? d.updatedAt : 0,
    stav: stav // 'publikovano' | 'koncept' | 'kos' – podle kolekce, ne podle pole
  };
};

// Data pro zápis do Firestore (bez pomocných polí, která pravidla nepovolují).
const strankaKZapisu = s => ({
  slug: cleanPageSlug(s.slug) || slugZNazvu(s.nazev),
  aliasy: Array.isArray(s.aliasy) ? s.aliasy.map(cleanPageSlug).filter(Boolean).slice(0, 12) : [],
  nazev: String(s.nazev || 'Stránka').slice(0, STRANKA_NAZEV_MAX),
  html: String(s.html || '').slice(0, STRANKA_HTML_MAX),
  seoTitulek: String(s.seoTitulek || '').slice(0, 70),
  seoPopis: String(s.seoPopis || '').slice(0, 180),
  vMenu: s.vMenu === true,
  vPaticce: s.vPaticce === true,
  poradi: typeof s.poradi === 'number' ? s.poradi : 100,
  systemova: s.systemova === 'about' || s.systemova === 'jinde' ? s.systemova : '',
  createdAt: typeof s.createdAt === 'number' && s.createdAt ? s.createdAt : Date.now(),
  updatedAt: Date.now(),
  ...(s.log ? { log: cistyLog(s.log) } : {}), // me620
  ...(s.now ? { now: cistyNow(s.now) } : {}), // me627
  ...(s.links ? { links: cistyLinks(s.links) } : {}), // me672
  ...(s.me ? { me: cistyMe(s.me) } : {}), // me748
  ...(s.domov === true && !cistaAdresaLinks(s.odkaz) ? { domov: true } : {}), // me763: the journal's home
  ...(cistaAdresaLinks(s.odkaz) ? { odkaz: cistaAdresaLinks(s.odkaz), html: '' } : {}) // me707
});

// Sedí adresa v prohlížeči na tuhle stránku? Bere i staré adresy (aliasy).

// me85: ikona kolekce je jeden znak (emoji). Cokoli delšího nebo se značkami HTML se zahodí.
const emojiKolekce = v => {
  let s = String(v == null ? '' : v).replace(/[<>&"'`\\\s]/g, '');
  if (!s) return '';
  try {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
      const kusy = Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s));
      s = kusy.length ? kusy[0].segment : '';
    } else s = Array.from(s).slice(0, 2).join('');
  } catch (e) { s = Array.from(s).slice(0, 2).join(''); }
  return s.length > 16 ? '' : s;
};
const COLLECTIONS_KEY = 'galerie-collections-v1'; // localStorage: kolekce (alba)

