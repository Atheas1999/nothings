/* nothings.me – Log a seznam stránek v deníku.
   me621: stránka „What changed“ (me327) je zrušená, nahradil ji Log (stránka se záložkami, dole).
   Zůstaly sdílené kousky: dny, odkazy na slovech, upravitelný nadpis a věta.
   Přehled změn služby nothings.me/changes s tím nesouvisí (stranka.html + texty.js). */
// me590: uvozovky podle jazyka (v angličtině “…”, v češtině „…“)
const uvozovkyZmen = t => (typeof jazykAktualni === 'function' && jazykAktualni() === 'en') ? '“' + t + '”' : '„' + t + '“';
const ZMENY_ZA_DEN = 20;        // nejvýš zápisů za den v jednom Logu (pravidla: platnyZapisLogu)
const ZMENY_SLUG = 'changes';   // stará adresa What changed; převedený Log na ní zůstal
const ZMENY_UVOD_MAX = 160;     // věta pod nadpisem (i u seznamu stránek)
const ZMENY_NAZEV_MAX = 40;     // nadpis Logu

// Dnešní den v místním čase jako 2026-11-19 (podle něj se zápis řadí pod nadpis dne).
const dnesniDen = () => {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
};
const nadpisDne = den => {
  try {
    const d = new Date(den + 'T12:00:00');
    return d.toLocaleDateString(jazykAktualni() === 'en' ? 'en-GB' : 'cs-CZ', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch (e) { return den; }
};
// Nejnovější nahoře: den, v něm pozdější zápis výš (pořadí z adresy dokumentu 2026-11-19-3).
// me655: krátké datum na tlačítko (Post to 1 Dec); rok jen když není letošní.
const kratkyDen = den => {
  try {
    const d = new Date(den + 'T12:00:00');
    const letos = d.getFullYear() === new Date().getFullYear();
    return d.toLocaleDateString(jazykAktualni() === 'en' ? 'en-GB' : 'cs-CZ', letos ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
  } catch (e) { return den; }
};
const platnyDenZapisu = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '') && v >= '1900-01-01' && v <= dnesniDen();
const poradiZmeny = z => parseInt(String(z.id).split('-')[3], 10) || 0;
const seradZmeny = zmeny => zmeny.slice().sort((a, b) => String(b.den).localeCompare(String(a.den)) || poradiZmeny(b) - poradiZmeny(a));

// me589: odkazy v zápisech. Majitel označí slova v textu a připojí k nim odkaz: vlastní příspěvek
// nebo stránku deníku (/slug, #journal/<id>), nebo adresu https://. Odkazy se ukládají zvlášť
// (pole odkazy: [{t: slova, u: adresa}]), takže adresa se nepočítá do délky textu.
// Stejná čísla hlídají pravidla databáze (platneOdkazyZmeny ve firestore.rules).
const ZMENY_ODKAZU_MAX = 3;
const ZMENY_ADRESA_MAX = 500;
const platnaAdresaZmeny = u => typeof u === 'string' && u.length > 0 && u.length <= ZMENY_ADRESA_MAX
  && (/^https:\/\/[^\s<>"]+$/.test(u) || /^\/[A-Za-z0-9._~%\-][A-Za-z0-9._~%\-\/]*$/.test(u) || /^#journal\/[A-Za-z0-9_\-]+$/.test(u));
const jeOdkazVen = u => String(u || '').indexOf('https://') === 0;
// Odkazy, které v textu opravdu jsou (slova se po úpravě textu mohla ztratit).
const cisteOdkazyZmeny = (odkazy, text) => (Array.isArray(odkazy) ? odkazy : [])
  .filter(o => o && typeof o.t === 'string' && o.t.trim() && platnaAdresaZmeny(o.u) && String(text || '').indexOf(o.t) !== -1)
  .slice(0, ZMENY_ODKAZU_MAX).map(o => ({ t: o.t, u: o.u }));
// Text rozdělený na kousky: {t} obyčejný text, {t, u} odkaz. Každý odkaz na prvním výskytu svých
// slov, odkazy se nepřekrývají.
const kusyZmeny = (text, odkazy) => {
  const s = String(text || '');
  const mista = [];
  cisteOdkazyZmeny(odkazy, s).forEach(o => {
    let od = s.indexOf(o.t);
    while (od !== -1 && mista.some(m => od < m.do && od + o.t.length > m.od)) od = s.indexOf(o.t, od + 1);
    if (od !== -1) mista.push({ od: od, do: od + o.t.length, u: o.u });
  });
  mista.sort((a, b) => a.od - b.od);
  const kusy = [];
  let i = 0;
  mista.forEach(m => { if (m.od > i) kusy.push({ t: s.slice(i, m.od) }); kusy.push({ t: s.slice(m.od, m.do), u: m.u }); i = m.do; });
  if (i < s.length) kusy.push({ t: s.slice(i) });
  return kusy;
};
const domenaOdkazu = u => { try { return new URL(u).host.replace(/^www\./, ''); } catch (e) { return ''; } };
// Text zápisu s odkazy (React). Odkaz uvnitř deníku se otevře na místě, odkaz ven v nové kartě.
function TextZmeny({ text, odkazy, onOdkaz }) {
  return kusyZmeny(text, odkazy).map((k, i) => !k.u ? k.t
    : jeOdkazVen(k.u)
      ? /*#__PURE__*/React.createElement("a", { key: i, href: k.u, className: "zm-odkaz je-ven", target: "_blank", rel: "nofollow noopener ugc", title: domenaOdkazu(k.u) },
          k.t) // me635: no arrow after links that leave the journal; the domain shows on hover
      : /*#__PURE__*/React.createElement("a", {
          key: i, className: "zm-odkaz",
          href: k.u.charAt(0) === '#' ? adresaDeniku('/') + k.u : adresaDeniku(k.u),
          onClick: e => { if (!onOdkaz || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); onOdkaz(k.u); }
        }, k.t));
}

// me629: links shown right in the text field. A mirror layer behind the transparent textarea
// draws the linked words underlined (same font and wrapping), so no extra list sits under the text.
// The address shows as a tooltip on the underlined words; the cursor inside them turns Link into Unlink.
const odkazNaMiste = (text, odkazy, od, az) => {
  const s = String(text || '');
  let nalez = null;
  cisteOdkazyZmeny(odkazy, s).forEach(o => {
    const i = s.indexOf(o.t);
    if (i !== -1 && od >= i && od <= i + o.t.length && az <= i + o.t.length) nalez = o;
  });
  return nalez;
};
function PoleSOdkazy({ text, odkazy, poleRef, ...vlastnosti }) {
  const zrcRef = useRef(null);
  const h = React.createElement;
  const kusy = kusyZmeny(text, odkazy);
  const pohyb = e => {
    const el = e.currentTarget, z = zrcRef.current;
    if (!z) return;
    let titulek = '';
    Array.from(z.querySelectorAll('u')).forEach(u => {
      Array.from(u.getClientRects()).forEach(r => {
        if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
          const adr = u.getAttribute('data-u') || '';
          titulek = jeOdkazVen(adr) ? domenaOdkazu(adr) : adr;
        }
      });
    });
    if (el.title !== titulek) el.title = titulek;
  };
  return h("div", { className: "zm-zrc-obal" },
    h("div", { ref: zrcRef, className: "zm-zrcadlo", "aria-hidden": "true" },
      kusy.map((k, i) => k.u ? h("u", { key: i, "data-u": k.u }, k.t) : k.t), "\n"),
    h("textarea", Object.assign({ ref: poleRef, value: text, onMouseMove: pohyb, onMouseLeave: e => { e.currentTarget.title = ''; } }, vlastnosti)));
}

// Výběr cíle odkazu: hledání ve vlastních příspěvcích a stránkách, nebo vložená adresa https://.
function VyberOdkazu({ slova, cile = [], onVyber, onZrus }) {
  const [hledam, setHledam] = useState('');
  const poleRef = useRef(null);
  useEffect(() => { if (poleRef.current) poleRef.current.focus(); }, []);
  const q = hledam.trim();
  const adresa = /^https:\/\/\S+\.\S+/.test(q) ? q : (/^www\.\S+\.\S+/.test(q) ? 'https://' + q : '');
  const mala = q.toLowerCase();
  const nalezene = adresa ? [] : cile.filter(c => !mala || String(c.nazev).toLowerCase().indexOf(mala) !== -1).slice(0, 6);
  return /*#__PURE__*/React.createElement("div", { className: "zm-vyber" },
    /*#__PURE__*/React.createElement("p", { className: "zm-vyber-co" }, T("Odkaz ze slov"), " ", /*#__PURE__*/React.createElement("b", null, uvozovkyZmen(slova))),
    /*#__PURE__*/React.createElement("input", {
      ref: poleRef, type: "text", value: hledam, className: "zm-vyber-pole", autoComplete: "off", spellCheck: false,
      placeholder: T("Hledej příspěvek nebo stránku, nebo vlož adresu https://"), "aria-label": T("Kam odkaz vede"),
      onChange: e => setHledam(e.target.value),
      onKeyDown: e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onZrus(); }
        else if (e.key === 'Enter') { e.preventDefault(); if (adresa && platnaAdresaZmeny(adresa)) onVyber(adresa); else if (nalezene[0]) onVyber(nalezene[0].u); }
      }
    }),
    /*#__PURE__*/React.createElement("ul", { className: "zm-vyber-seznam" },
      adresa && /*#__PURE__*/React.createElement("li", null,
        /*#__PURE__*/React.createElement("button", { type: "button", disabled: !platnaAdresaZmeny(adresa), onClick: () => onVyber(adresa) },
          /*#__PURE__*/React.createElement("span", null, T("Použít adresu") + " " + (domenaOdkazu(adresa) || adresa)), /*#__PURE__*/React.createElement("small", null, "↗"))),
      nalezene.map(c => /*#__PURE__*/React.createElement("li", { key: c.u },
        /*#__PURE__*/React.createElement("button", { type: "button", onClick: () => onVyber(c.u) },
          /*#__PURE__*/React.createElement("span", null, c.nazev), /*#__PURE__*/React.createElement("small", null, c.typ === 'stranka' ? T("stránka") : T("příspěvek"))))),
      !adresa && !nalezene.length && /*#__PURE__*/React.createElement("li", { className: "zm-vyber-nic" }, q ? T("Nic takového tu není. Můžeš vložit adresu https://") : T("Zatím tu není žádný příspěvek ani stránka."))),
    /*#__PURE__*/React.createElement("div", { className: "zm-vyber-dole" },
      /*#__PURE__*/React.createElement("button", { type: "button", className: "zm-tl-tiche", onClick: onZrus }, T("Zrušit"))));
}
const odkazIkona = () => /*#__PURE__*/React.createElement("svg", { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" },
  /*#__PURE__*/React.createElement("path", { d: "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" }),
  /*#__PURE__*/React.createElement("path", { d: "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" }));

// Volba druhu: stejná slova a stejná tečka jako ve filtru.
const tuzkaSvg = () => /*#__PURE__*/React.createElement("svg", { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" },
  /*#__PURE__*/React.createElement("path", { d: "M12 20h9" }), /*#__PURE__*/React.createElement("path", { d: "M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" }));
// me391: stejná tužka i u nadpisu stránky. Obojí dělá UpravitelnyText: věta (p) i nadpis (h1).
function UpravitelnyText({ tag = "p", className, vychozi, hodnota, max, canEdit, onUloz, popisPole, popisTuzky, tridaPole, bezVraceni = false }) {
  const vlastni = String(hodnota || '').trim();
  const [upravuji, setUpravuji] = useState(false);
  const [text, setText] = useState('');
  const [uklada, setUklada] = useState(false);
  const [chyba, setChyba] = useState('');
  const poleRef = useRef(null);
  useEffect(() => { const el = poleRef.current; if (!el) return; el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }, [text, upravuji]);
  useEffect(() => { if (upravuji && poleRef.current) { poleRef.current.focus(); const n = poleRef.current.value.length; try { poleRef.current.setSelectionRange(n, n); } catch (e) {} } }, [upravuji]);
  const otevri = () => { setText(vlastni || vychozi); setChyba(''); setUpravuji(true); };
  const uloz = async h => {
    if (uklada) return;
    let cisty = String(h).replace(/\s+/g, ' ').trim();
    if (cisty === vychozi) cisty = '';
    setUklada(true); setChyba('');
    try { await onUloz(cisty); setUpravuji(false); }
    catch (e) { setChyba((e && e.message) || T('Uložení se nepodařilo.')); }
    finally { setUklada(false); }
  };
  if (!upravuji) return /*#__PURE__*/React.createElement(tag, { className: className }, vlastni || vychozi,
    canEdit && onUloz && /*#__PURE__*/React.createElement("button", {
      type: "button", className: "zm-tuzka", title: popisTuzky, "aria-label": popisTuzky, onClick: otevri
    }, tuzkaSvg()));
  const zbyva = max - text.length;
  return /*#__PURE__*/React.createElement("div", { className: "zm-pole " + tridaPole },
    /*#__PURE__*/React.createElement("textarea", {
      ref: poleRef, value: text, maxLength: max, rows: 1, "aria-label": popisPole,
      onChange: e => { setText(e.target.value.replace(/\n/g, ' ')); setChyba(''); },
      onKeyDown: e => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); uloz(text); }
        else if (e.key === 'Escape') { e.preventDefault(); setUpravuji(false); }
      }
    }),
    /*#__PURE__*/React.createElement("div", { className: "zm-pole-dole" },
      vlastni && !bezVraceni ? /*#__PURE__*/React.createElement("button", { type: "button", className: "zm-tl-tiche", onClick: () => uloz(''), disabled: uklada }, T("Vrátit původní")) : /*#__PURE__*/React.createElement("span", null),
      /*#__PURE__*/React.createElement("div", { className: "zm-pole-akce" },
        zbyva <= Math.min(30, Math.round(max / 4)) && /*#__PURE__*/React.createElement("span", { className: "zm-zbyva" + (zbyva <= (max > 60 ? 10 : 5) ? " malo" : ""), "aria-live": "polite" }, zbyva),
        /*#__PURE__*/React.createElement("button", { type: "button", className: "zm-tl-tiche", onClick: () => setUpravuji(false), disabled: uklada }, T("Zrušit")),
        /*#__PURE__*/React.createElement("button", { type: "button", className: "zm-tl", onClick: () => uloz(text), disabled: uklada }, uklada ? T("Ukládám…") : T("Uložit")))),
    chyba && /*#__PURE__*/React.createElement("p", { className: "zm-chyba", role: "alert" }, chyba));
}
const SEZNAM_SLUG = 'pages';
const SKUPINA_MAX = 30;
// me615: výchozí název seznamu All pages (dřív Pages, pletl se s Edit pages)
const nazevSeznamuVMenu = nazev => String(nazev || '').trim() || 'All pages';
const nazevSeznamuNadpis = nazev => String(nazev || '').trim() || T('Všechny stránky');
const cistySeznam = x => {
  const d = x && typeof x === 'object' ? x : {};
  const skupiny = {};
  if (d.skupiny && typeof d.skupiny === 'object') Object.keys(d.skupiny).slice(0, 300).forEach(k => {
    const v = String(d.skupiny[k] || '').replace(/\s+/g, ' ').trim().slice(0, SKUPINA_MAX);
    if (v) skupiny[k] = v;
  });
  const naSeznamu = {};
  if (d.naSeznamu && typeof d.naSeznamu === 'object') Object.keys(d.naSeznamu).slice(0, 300).forEach(k => { if (d.naSeznamu[k] === true) naSeznamu[k] = true; });
  return {
    zapnuto: d.zapnuto === true,
    uvod: typeof d.uvod === 'string' ? d.uvod.slice(0, ZMENY_UVOD_MAX) : '',
    nazev: typeof d.nazev === 'string' ? d.nazev.slice(0, ZMENY_NAZEV_MAX) : '',
    vMenu: d.vMenu === true, vPaticce: d.vPaticce === true,
    poradi: typeof d.poradi === 'number' ? d.poradi : 999,
    skupiny: skupiny,
    naSeznamu: naSeznamu
  };
};
// Krátký popis stránky do seznamu: popis pro vyhledávače, jinak začátek textu.
// me523: vlastník ho přepíše tužkou přímo na seznamu, ukládá se do seoPopis stránky (pravidla: nejvýš 180 znaků).
const POPIS_STRANKY_MAX = 180;
const vlastniPopisStranky = s => String(s.seoPopis || '').replace(/\s+/g, ' ').trim();
const popisStrankyZTextu = s => popisZeZaznamu({ notes: s.html || '' }, 120);
const popisStrankyDoSeznamu = s => vlastniPopisStranky(s).slice(0, POPIS_STRANKY_MAX) || (s.log && s.log.uvod) || (s.now && s.now.uvod) || (s.links && s.links.uvod) || popisStrankyZTextu(s); // me620: Log bere svou větu, me631: Now taky, me672: Links taky
function SeznamStranek({ stranky, skupiny = {}, naSeznamu = {}, canEdit, user, vlastnik = null, uvod = '', onUvod, nazev = '', onNazev, onPopis = null, onSkupina = null, onOtevri, onHome, onSignIn, onSignOut, menuStranky = [], onStranka, jazyk = 'cs', onJazyk }) {
  const [filtr, setFiltr] = useState('');
  const podlePoradi = (a, b) => a.poradi - b.poradi || String(a.nazev).localeCompare(String(b.nazev), 'cs');
  const videt = (stranky || []).filter(s => s.slug !== SEZNAM_SLUG && (s.vMenu || s.vPaticce || naSeznamu[s.id] === true)).sort(podlePoradi);
  const skupinaOf = s => String(skupiny[s.id] || '').trim();
  const nazvySkupin = [];
  videt.forEach(s => { const g = skupinaOf(s); if (g && nazvySkupin.indexOf(g) === -1) nazvySkupin.push(g); });
  const OSTATNI = '\u0000ostatni';
  const bezSkupiny = videt.some(s => !skupinaOf(s));
  const zalozky = nazvySkupin.length ? nazvySkupin.concat(bezSkupiny ? [OSTATNI] : []) : [];
  const aktivni = zalozky.indexOf(filtr) !== -1 ? filtr : '';
  const bloky = zalozky.length
    ? zalozky.map(g => ({ g: g, stranky: videt.filter(s => (skupinaOf(s) || OSTATNI) === g) })).filter(b => !aktivni || b.g === aktivni)
    : [{ g: '', stranky: videt }];
  const jmenoSkupiny = g => g === OSTATNI ? T('Ostatní') : g;
  // me523: název stránky a pod ním popisek (už ne „Název: popis“ v jednom řádku)
  const radek = s => {
    const popis = popisStrankyDoSeznamu(s);
    const smiPopis = canEdit && onPopis;
    return /*#__PURE__*/React.createElement("li", { key: s.id, className: "sz-radek" },
      /*#__PURE__*/React.createElement("a", { href: adresaDeniku('/' + s.slug), className: "sz-odkaz", onClick: e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); onOtevri(s.slug); } },
        s.nazev),
      smiPopis
        ? /*#__PURE__*/React.createElement(UpravitelnyText, { tag: "p", className: "sz-popis" + (popis ? "" : " je-prazdny"), tridaPole: "sz-pole-popis", hodnota: vlastniPopisStranky(s).slice(0, POPIS_STRANKY_MAX),
            max: POPIS_STRANKY_MAX, canEdit: true, onUloz: v => onPopis(s, v),
            vychozi: popisStrankyZTextu(s), popisPole: T("Popisek stránky"), popisTuzky: T("Upravit popisek") })
        : popis && /*#__PURE__*/React.createElement("p", { className: "sz-popis" }, popis));
  };
  return /*#__PURE__*/React.createElement("div", { className: "mym-wrap about-page zm-stranka sz-stranka" },
    VYPIS_JEN_TEXT && !user && /*#__PURE__*/React.createElement(SluzbaLista, {}),
    (!VYPIS_JEN_TEXT || user) && /*#__PURE__*/React.createElement("div", { className: "mym-head" },
      /*#__PURE__*/React.createElement("div", { className: "mym-head-in" },
        znackaVlevo("mym-brandlink flex items-center gap-2 text-[14px] sm:text-[15px] font-bold tracking-[0.2em] text-accent hover:opacity-80 transition-opacity"),
        /*#__PURE__*/React.createElement("button", { onClick: onHome, title: TITULEK_UPROSTRED, className: "mym-wordmark-pub" }, napisZnacky()),
        /*#__PURE__*/React.createElement("div", { className: "mym-page-actions flex items-center gap-2" + (vlastnik ? " ma-vlastnika" : "") },
          /*#__PURE__*/React.createElement(MenuStranek, { stranky: menuStranky, aktivni: SEZNAM_SLUG, onStranka: onStranka, navic: [user && !vlastnik && { text: T("Odhlásit"), akce: onSignOut }, (!user && onSignIn && ukazPrihlaseni()) && { text: T("Přihlásit"), akce: onSignIn }] }),
          /*#__PURE__*/React.createElement(PrepinacJazyka, { jazyk: jazyk, onZmena: onJazyk }),
          vlastnik ? /*#__PURE__*/React.createElement(MenuVlastnika, { vlastnik: vlastnik, stranky: menuStranky, onStranka: onStranka }) :
          user && /*#__PURE__*/React.createElement("button", { onClick: onSignOut, title: T("Odhlásit správce"), className: "mym-odhlasit h-9 px-3.5 rounded-full border border-line text-faint hover:text-accent hover:border-accent text-[13px] font-semibold transition-colors" }, T("Odhlásit"))))),
    /*#__PURE__*/React.createElement("main", { className: "zm-main" },
      // me615: s výchozím nadpisem All pages by štítek „all my pages“ opakoval totéž, ukáže se jen u vlastního názvu
      String(nazev || '').trim() && /*#__PURE__*/React.createElement("p", { className: "zm-stitek" }, T("všechny stránky")),
      /*#__PURE__*/React.createElement(UpravitelnyText, { tag: "h1", className: "zm-nadpis", tridaPole: "zm-pole-nazev", hodnota: nazev, max: ZMENY_NAZEV_MAX, canEdit: canEdit, onUloz: onNazev,
        vychozi: T("Všechny stránky"), popisPole: T("Název stránky"), popisTuzky: T("Upravit název") }),
      /*#__PURE__*/React.createElement("div", { className: "zm-text" },
        /*#__PURE__*/React.createElement(UpravitelnyText, { tag: "p", className: "zm-uvod", tridaPole: "zm-pole-uvod", hodnota: uvod, max: ZMENY_UVOD_MAX, canEdit: canEdit, onUloz: onUvod,
          vychozi: T("Všechno v tomhle deníku kromě příspěvků."), popisPole: T("Věta pod nadpisem"), popisTuzky: T("Upravit větu") }),
        zalozky.length > 0 && /*#__PURE__*/React.createElement("nav", { className: "z-filtr", "aria-label": T("Ukázat stránky") },
          [''].concat(zalozky).map(g => /*#__PURE__*/React.createElement("button", {
            key: g || 'vse', type: "button", className: g === aktivni ? "on" : "", "aria-pressed": g === aktivni ? "true" : "false",
            onClick: () => setFiltr(g)
          }, g ? jmenoSkupiny(g) : 'All'))),
        videt.length
          ? /*#__PURE__*/React.createElement("div", { className: "f-sekce-vse" },
              bloky.map((b, i) => /*#__PURE__*/React.createElement("section", { key: b.g || 'vse', className: "f-sekce" + (i === 0 ? " prvni" : "") },
                // me526: vlastník přejmenuje skupinu tužkou u nadpisu (přepíše se u všech jejích stránek)
                b.g && (canEdit && onSkupina && b.g !== OSTATNI
                  ? /*#__PURE__*/React.createElement(UpravitelnyText, { key: 'sk-' + b.g, tag: "h2", className: "sz-skupina-nadpis", tridaPole: "sz-pole-skupina", hodnota: b.g, max: SKUPINA_MAX, canEdit: true,
                      onUloz: v => onSkupina(b.g, v), vychozi: b.g, popisPole: T("Název skupiny"), popisTuzky: T("Přejmenovat skupinu") })
                  : /*#__PURE__*/React.createElement("h2", null, jmenoSkupiny(b.g))),
                /*#__PURE__*/React.createElement("ul", { className: "sz-seznam" }, b.stranky.map(radek)))))
          : /*#__PURE__*/React.createElement("p", { className: "zm-prazdno" }, canEdit ? T("Zatím tu nic není. Stránky, které dáš do menu nebo patičky, se tu ukážou samy.") : [
              // me622: návštěvník sem přijde jen odkazem, tak dostane cestu zpět
              T("Zatím tu nic není."), " ",
              /*#__PURE__*/React.createElement("a", { key: "zpet", href: adresaDeniku('/'), className: "zm-zpet", onClick: e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); onHome(); } }, T("Zpět do deníku"))]))));
}

/* ---------- me620: Log (stránka typu Log, např. jmeno.nothings.me/films) ----------
   Vypadá jako What changed: popisek, nadpis, věta, filtr a dny v rámečku. Rozdíly: záložky si
   majitel pojmenuje sám (nejvýš 12, Edit tabs), text zápisu až 3000 znaků s novými řádky,
   zápis nemusí mít záložku. Záložka se u zápisu ukládá jménem; přejmenování přepíše i zápisy,
   smazaná záložka zápisy nechá (ukážou se jen pod All, bez štítku).
   Stejná čísla hlídají pravidla (platnyLog, platnyZapisLogu ve firestore.rules). */
const zapisLoguZDokumentu = d => { const x = d.data() || {}; const text = String(x.text || ''); return { id: d.id, zalozka: typeof x.zalozka === 'string' ? x.zalozka : '', text: text, den: String(x.den || ''), odkazy: cisteOdkazyZmeny(x.odkazy, text) }; };

// me663: a row of Log tabs that slides sideways on a phone. Says where the row still goes on
// ('l', 'p', 'lp'), so the CSS can fade that edge. On a computer the row wraps and nothing slides.
function usePosuvRady(klic) {
  const ref = useRef(null);
  const [posuv, setPosuv] = useState('');
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const zmer = () => {
      const sirsi = el.scrollWidth > el.clientWidth + 4;
      setPosuv(sirsi ? ((el.scrollLeft > 4 ? 'l' : '') + (el.scrollLeft + el.clientWidth < el.scrollWidth - 4 ? 'p' : '')) : '');
    };
    zmer();
    const t = setTimeout(zmer, 500);   // fonts load late and widen the tabs
    window.addEventListener('resize', zmer);
    el.addEventListener('scroll', zmer, { passive: true });
    return () => { clearTimeout(t); window.removeEventListener('resize', zmer); el.removeEventListener('scroll', zmer); };
  }, [klic]);
  return { ref, trida: posuv ? ' posuv-' + posuv : '' };
}

function PoleLogu({ zalozky = [], vychoziText = '', vychoziZalozka = '', vychoziOdkazy = [], vychoziDen = '', cile = [], tlacitko, onUloz, onZrus, onSmaz, onNovaZalozka = null, zaostrit = false }) {
  const [text, setText] = useState(vychoziText);
  // me621: nový zápis může mít starší datum. me655: datum jde změnit i při úpravě zápisu.
  const puvodniDen = platnyDenZapisu(vychoziDen) ? vychoziDen : '';
  const [den, setDen] = useState(() => puvodniDen || dnesniDen());
  const jinyDen = onZrus ? (!!puvodniDen && den !== puvodniDen) : den !== dnesniDen();
  const [zalozka, setZalozka] = useState(vychoziZalozka || (vychoziText ? '' : (zalozky[0] || '')));
  const radaPole = usePosuvRady(zalozky.join('|'));
  const [odkazy, setOdkazy] = useState(() => cisteOdkazyZmeny(vychoziOdkazy, vychoziText));
  const [vyber, setVyber] = useState(null);
  const [naOdkazu, setNaOdkazu] = useState(null); // me629: the cursor sits in linked words
  const [napoveda, setNapoveda] = useState('');
  const [novaZal, setNovaZal] = useState(null); // null = zavřené pole „+ tab“
  const oznacenoRef = useRef({ od: 0, do: 0 });
  const [uklada, setUklada] = useState(false);
  const [chyba, setChyba] = useState('');
  const [opravdu, setOpravdu] = useState(false);
  const poleRef = useRef(null);
  useEffect(() => { const el = poleRef.current; if (!el) return; el.style.height = 'auto'; el.style.height = Math.max(el.scrollHeight, 0) + 'px'; }, [text]);
  useEffect(() => { if (zaostrit && poleRef.current) { poleRef.current.focus(); const n = poleRef.current.value.length; try { poleRef.current.setSelectionRange(n, n); } catch (e) {} } }, []);
  const cisty = text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  const zbyva = LOG_TEXT_MAX - text.length;
  const uloz = async () => {
    if (!cisty || uklada) return;
    setUklada(true); setChyba('');
    try {
      await onUloz(zalozky.indexOf(zalozka) !== -1 ? zalozka : '', cisty, cisteOdkazyZmeny(odkazy, cisty), den);
      if (!onZrus) { setText(''); setOdkazy([]); setVyber(null); setDen(dnesniDen()); }
    } catch (e) { setChyba((e && e.message) || T('Uložení se nepodařilo.')); }
    finally { setUklada(false); }
  };
  const smaz = async () => {
    if (!opravdu) { setOpravdu(true); return; }
    setUklada(true); setChyba('');
    try { await onSmaz(); } catch (e) { setChyba((e && e.message) || T('Smazání se nepodařilo.')); setUklada(false); }
  };
  const zapamatujOznaceni = e => { const el = e.target; oznacenoRef.current = { od: el.selectionStart || 0, do: el.selectionEnd || 0 }; setNaOdkazu(odkazNaMiste(el.value, odkazy, el.selectionStart || 0, el.selectionEnd || 0)); if (el.selectionEnd > el.selectionStart) setNapoveda(''); };
  const otevriOdkaz = () => {
    if (naOdkazu) { const t = naOdkazu.t; setOdkazy(o => o.filter(x => x.t !== t)); setNaOdkazu(null); setNapoveda(''); return; }
    const el = poleRef.current;
    let { od, do: az } = oznacenoRef.current;
    if (el && el.selectionEnd > el.selectionStart) { od = el.selectionStart; az = el.selectionEnd; }
    while (od < az && /\s/.test(text.charAt(od))) od++;
    while (az > od && /\s/.test(text.charAt(az - 1))) az--;
    if (az <= od) { setNapoveda(T('Nejdřív v textu označ slova, ze kterých má být odkaz.')); return; }
    if (odkazy.length >= ZMENY_ODKAZU_MAX) { setNapoveda(T('Jeden zápis může mít nejvýš 3 odkazy.')); return; }
    setNapoveda(''); setVyber(text.slice(od, az));
  };
  const pridejOdkaz = u => {
    const t = vyber;
    setOdkazy(o => o.filter(x => x.t !== t).concat([{ t: t, u: u }]).slice(0, ZMENY_ODKAZU_MAX));
    setVyber(null);
    setTimeout(() => { if (poleRef.current) poleRef.current.focus(); }, 0);
  };
  const zalozNovou = async () => {
    const c = cistaZalozka(novaZal);
    if (!c) { setNovaZal(null); return; }
    if (zalozky.indexOf(c) !== -1) { setZalozka(c); setNovaZal(null); return; }
    if (zalozky.length >= LOG_ZALOZEK_MAX) { setChyba(T('Log může mít nejvýš 12 záložek.')); return; }
    try { await onNovaZalozka(c); setZalozka(c); setNovaZal(null); }
    catch (e) { setChyba((e && e.message) || T('Uložení se nepodařilo.')); }
  };
  const nazevCile = u => { const c = cile.find(x => x.u === u); return c ? c.nazev : (jeOdkazVen(u) ? domenaOdkazu(u) : u); };
    const h = React.createElement;
  return h("div", { className: "zm-pole lg-pole" + (onZrus ? " je-uprava" : "") },
    h(PoleSOdkazy, {
      poleRef: poleRef, text: text, odkazy: odkazy, maxLength: LOG_TEXT_MAX, rows: 3,
      placeholder: T("Co si chceš zapsat?"), "aria-label": T("Co si chceš zapsat?"),
      onSelect: zapamatujOznaceni, onMouseUp: zapamatujOznaceni, onKeyUp: zapamatujOznaceni,
      onChange: e => { setText(e.target.value); setChyba(''); },
      onKeyDown: e => {
        // Enter dělá nový řádek (zápis může být delší), uloží Cmd/Ctrl + Enter
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); uloz(); }
        else if (e.key === 'Escape' && onZrus) { e.preventDefault(); onZrus(); }
      }
    }),
    vyber !== null && h(VyberOdkazu, { slova: vyber, cile: cile, onVyber: pridejOdkaz, onZrus: () => setVyber(null) }),
    napoveda && h("p", { className: "zm-napoveda", role: "status" }, napoveda),
    h("div", { className: "zm-pole-dole" },
      h("div", { className: "zm-druhy lg-rada" + radaPole.trida, ref: radaPole.ref, role: "radiogroup", "aria-label": T("Záložka") },
        zalozky.map(z => h("button", {
          key: z, type: "button", role: "radio", "aria-checked": z === zalozka ? "true" : "false",
          className: z === zalozka ? "on" : "", onClick: () => setZalozka(z === zalozka ? '' : z)
        }, z)),
        onNovaZalozka && (novaZal === null
          ? zalozky.length < LOG_ZALOZEK_MAX && h("button", { type: "button", className: "lg-plus", onClick: () => setNovaZal('') }, T("+ záložka"))
          : h("input", {
              type: "text", className: "lg-nova-zal", value: novaZal, maxLength: LOG_ZALOZKA_MAX, autoFocus: true,
              placeholder: T("Název záložky"), "aria-label": T("Název nové záložky"),
              onChange: e => setNovaZal(e.target.value),
              onBlur: zalozNovou,
              onKeyDown: e => { if (e.key === 'Enter') { e.preventDefault(); zalozNovou(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setNovaZal(null); } }
            }))),
      h("div", { className: "zm-pole-akce" },
        (!onZrus || puvodniDen) && h("label", { className: "lg-den" + (jinyDen ? " jine" : ""), title: T("Datum zápisu") },
          h("span", null, den === dnesniDen() ? T("Dnes") : nadpisDne(den)),
          h("input", { type: "date", value: den, max: dnesniDen(), min: "1900-01-01", "aria-label": T("Datum zápisu"), onClick: e => { try { e.target.showPicker(); } catch (x) {} },
            onChange: e => { const v = e.target.value; setDen(platnyDenZapisu(v) ? v : (puvodniDen || dnesniDen())); } })),
        h("button", {
          type: "button", className: "zm-tl-tiche zm-tl-odkaz", title: T("Odkaz z označených slov"),
          onMouseDown: e => e.preventDefault(), onClick: otevriOdkaz, disabled: uklada || vyber !== null
        }, odkazIkona(), " ", naOdkazu ? T("Zrušit odkaz") : T("Odkaz")),
        zbyva <= 100 && h("span", { className: "zm-zbyva" + (zbyva <= 20 ? " malo" : ""), "aria-live": "polite" }, zbyva),
        onSmaz && h("button", { type: "button", className: "zm-tl-tiche" + (opravdu ? " pozor" : ""), onClick: smaz, disabled: uklada }, opravdu ? T("Opravdu smazat?") : T("Smazat")),
        onZrus && h("button", { type: "button", className: "zm-tl-tiche", onClick: onZrus, disabled: uklada }, T("Zrušit")),
        h("button", { type: "button", className: "zm-tl", onClick: uloz, disabled: uklada || !cisty }, uklada ? T("Ukládám…")
          // me655: tlačítko říká, pod který den zápis půjde, když to není dnešek (u úpravy: když se den mění)
          : jinyDen ? T(onZrus ? "Přesunout na {den}" : "Zapsat na {den}").replace('{den}', kratkyDen(den)) : tlacitko))),
    chyba && h("p", { className: "zm-chyba", role: "alert" }, chyba));
}

// Úprava záložek: přejmenovat, seřadit šipkami, odebrat, přidat. Uloží se najednou.
function UpravaZalozek({ zalozky, onUloz, onZrus }) {
  const [radky, setRadky] = useState(() => zalozky.map(z => ({ puvodni: z, nazev: z })));
  const [nova, setNova] = useState('');
  const [uklada, setUklada] = useState(false);
  const [chyba, setChyba] = useState('');
  const h = React.createElement;
  const posun = (i, s) => setRadky(r => { const n = r.slice(); const j = i + s; if (j < 0 || j >= n.length) return r; const x = n[i]; n[i] = n[j]; n[j] = x; return n; });
  const pridej = () => {
    const c = cistaZalozka(nova);
    if (!c) return;
    if (radky.length >= LOG_ZALOZEK_MAX) { setChyba(T('Log může mít nejvýš 12 záložek.')); return; }
    if (radky.some(r => cistaZalozka(r.nazev) === c)) { setChyba(T('Taková záložka už tu je.')); return; }
    setRadky(r => r.concat([{ puvodni: '', nazev: c }])); setNova(''); setChyba('');
  };
  const uloz = async () => {
    const vysledek = [];
    const prejmenovat = {};
    for (const r of radky) {
      const c = cistaZalozka(r.nazev);
      if (!c) continue; // prázdný název = odebrat
      if (vysledek.indexOf(c) !== -1) { setChyba(T('Dvě záložky nemohou mít stejný název.')); return; }
      vysledek.push(c);
      if (r.puvodni && r.puvodni !== c) prejmenovat[r.puvodni] = c;
    }
    setUklada(true); setChyba('');
    try { await onUloz(vysledek, prejmenovat); }
    catch (e) { setChyba((e && e.message) || T('Uložení se nepodařilo.')); setUklada(false); }
  };
  return h("div", { className: "zm-pole lg-zalozky-uprava" },
    h("p", { className: "lg-zu-nadpis" }, T("Záložky")),
    radky.length ? h("ul", { className: "lg-zu-seznam" },
      radky.map((r, i) => h("li", { key: i },
        h("input", { type: "text", value: r.nazev, maxLength: LOG_ZALOZKA_MAX, "aria-label": T("Název záložky"),
          onChange: e => { const v = e.target.value; setRadky(x => x.map((y, k) => k === i ? { ...y, nazev: v } : y)); } }),
        h("button", { type: "button", className: "zm-tl-tiche", title: T("Výš"), "aria-label": T("Výš"), disabled: i === 0, onClick: () => posun(i, -1) }, "↑"),
        h("button", { type: "button", className: "zm-tl-tiche", title: T("Níž"), "aria-label": T("Níž"), disabled: i === radky.length - 1, onClick: () => posun(i, 1) }, "↓"),
        h("button", { type: "button", className: "zm-tl-tiche", title: T("Odebrat záložku"), "aria-label": T("Odebrat záložku"), onClick: () => setRadky(x => x.filter((_, k) => k !== i)) }, "×"))))
      : h("p", { className: "zm-napoveda" }, T("Zatím tu žádná záložka není.")),
    radky.length < LOG_ZALOZEK_MAX && h("div", { className: "lg-zu-nova" },
      h("input", { type: "text", value: nova, maxLength: LOG_ZALOZKA_MAX, placeholder: T("Nová záložka"), "aria-label": T("Nová záložka"),
        onChange: e => setNova(e.target.value), onKeyDown: e => { if (e.key === 'Enter') { e.preventDefault(); pridej(); } } }),
      h("button", { type: "button", className: "zm-tl-tiche", onClick: pridej, disabled: !cistaZalozka(nova) }, T("Přidat"))),
    h("p", { className: "zm-napoveda" }, T("Zápisy odebrané záložky zůstanou, najdeš je pod All.")),
    h("div", { className: "zm-pole-dole" },
      h("span", null),
      h("div", { className: "zm-pole-akce" },
        h("button", { type: "button", className: "zm-tl-tiche", onClick: onZrus, disabled: uklada }, T("Zrušit")),
        h("button", { type: "button", className: "zm-tl", onClick: uloz, disabled: uklada }, uklada ? T("Ukládám…") : T("Uložit")))),
    chyba && h("p", { className: "zm-chyba", role: "alert" }, chyba));
}

function LogStranka({ stranka, zapisy, nacteno, canEdit, user, vlastnik = null, cile = [], onOdkaz = null, onPridej, onUprav, onSmaz, onNazev, onUvod, onZalozky, onZverejnit = null, onAdresa = null, onHome, onSignIn, onSignOut, menuStranky = [], onStranka, jazyk = 'cs', onJazyk }) {
  const [filtr, setFiltr] = useState('');
  const [upravuji, setUpravuji] = useState(null);
  const [upravaZalozek, setUpravaZalozek] = useState(false);
  const [zverejnuje, setZverejnuje] = useState(false);
  const log = stranka.log || { zalozky: [], uvod: '' };
  const zalozky = log.zalozky || [];
  const h = React.createElement;
  const serazene = seradZmeny(zapisy || []);
  const pouzite = zalozky.filter(z => serazene.some(x => x.zalozka === z));
  // Filtr: majitel vidí všechny své záložky (ať ví, co má), návštěvník jen ty se zápisy.
  const vFiltru = canEdit ? zalozky : pouzite;
  const aktivni = vFiltru.indexOf(filtr) !== -1 ? filtr : '';
  const vidim = serazene.filter(z => !aktivni || z.zalozka === aktivni);
  const dny = [];
  vidim.forEach(z => { const posl = dny[dny.length - 1]; if (posl && posl.den === z.den) posl.zapisy.push(z); else dny.push({ den: z.den, zapisy: [z] }); });
  const radaFiltru = usePosuvRady(vFiltru.join('|') + '/' + (canEdit ? 1 : 0) + (upravaZalozek ? 1 : 0) + (serazene.length > 0 ? 1 : 0));
  const pridejZalozku = nazev => onZalozky(zalozky.concat([nazev]), {});
  const radek = z => upravuji === z.id
    ? h("li", { key: z.id, className: "zm-radek je-uprava" },
        h(PoleLogu, {
          zalozky: zalozky, vychoziText: z.text, vychoziZalozka: z.zalozka, vychoziOdkazy: z.odkazy, vychoziDen: z.den, cile: cile, tlacitko: T("Uložit"), zaostrit: true,
          onUloz: (zal, text, odkazy, den) => onUprav(z, zal, text, odkazy, den).then(() => setUpravuji(null)),
          onZrus: () => setUpravuji(null),
          onSmaz: () => onSmaz(z).then(() => setUpravuji(null))
        }))
    : h("li", { key: z.id, className: "zm-radek lg-radek" },
        zalozky.indexOf(z.zalozka) !== -1 && h(React.Fragment, null, h("span", { className: "z-druh" }, z.zalozka + ':'), ' '),
        h(TextZmeny, { text: z.text, odkazy: z.odkazy, onOdkaz: onOdkaz }),
        canEdit && h("button", { type: "button", className: "zm-tuzka", title: T("Upravit"), "aria-label": T("Upravit"), onClick: () => setUpravuji(z.id) }, tuzkaSvg()));
  const zverejni = async () => { setZverejnuje(true); try { await onZverejnit(); } finally { setZverejnuje(false); } };
  return h("div", { className: "mym-wrap about-page zm-stranka lg-stranka" },
    VYPIS_JEN_TEXT && !user && h(SluzbaLista, {}),
    (!VYPIS_JEN_TEXT || user) && h("div", { className: "mym-head" },
      h("div", { className: "mym-head-in" },
        znackaVlevo("mym-brandlink flex items-center gap-2 text-[14px] sm:text-[15px] font-bold tracking-[0.2em] text-accent hover:opacity-80 transition-opacity"),
        h("button", { onClick: onHome, title: TITULEK_UPROSTRED, className: "mym-wordmark-pub" }, napisZnacky()),
        h("div", { className: "mym-page-actions flex items-center gap-2" + (vlastnik ? " ma-vlastnika" : "") },
          h(MenuStranek, { stranky: menuStranky, aktivni: stranka.slug, onStranka: onStranka, navic: [user && !vlastnik && { text: T("Odhlásit"), akce: onSignOut }, (!user && onSignIn && ukazPrihlaseni()) && { text: T("Přihlásit"), akce: onSignIn }] }),
          h(PrepinacJazyka, { jazyk: jazyk, onZmena: onJazyk }),
          vlastnik ? h(MenuVlastnika, { vlastnik: vlastnik, stranky: menuStranky, onStranka: onStranka }) :
          user && h("button", { onClick: onSignOut, title: T("Odhlásit správce"), className: "mym-odhlasit h-9 px-3.5 rounded-full border border-line text-faint hover:text-accent hover:border-accent text-[13px] font-semibold transition-colors" }, T("Odhlásit"))))),
    h("main", { className: "zm-main" },
      h("p", { className: "zm-stitek" }, T("zápisník")),
      canEdit && stranka.stav === 'koncept' && onZverejnit && h("p", { className: "lg-koncept" },
        h("span", null, T("Koncept. Zatím ho vidíš jen ty.")), ' ',
        h("button", { type: "button", className: "zm-tl", onClick: zverejni, disabled: zverejnuje }, zverejnuje ? T("Ukládám…") : T("Zveřejnit"))),
      h(UpravitelnyText, { tag: "h1", className: "zm-nadpis", tridaPole: "zm-pole-nazev", hodnota: stranka.nazev, max: ZMENY_NAZEV_MAX, canEdit: canEdit, onUloz: onNazev,
        vychozi: 'Log', popisPole: T("Název stránky"), popisTuzky: T("Upravit název") }),
      h("div", { className: "zm-text" },
        h(UpravitelnyText, { tag: "p", className: "zm-uvod", tridaPole: "zm-pole-uvod", hodnota: log.uvod, max: LOG_UVOD_MAX, canEdit: canEdit, onUloz: onUvod,
          vychozi: T("Co si zapisuju. Nejnovější nahoře."), popisPole: T("Věta pod nadpisem"), popisTuzky: T("Upravit větu") }),
        canEdit && !upravaZalozek && h(PoleLogu, { key: "nova", zalozky: zalozky, cile: cile, tlacitko: T("Zapsat"), onUloz: onPridej, onNovaZalozka: pridejZalozku }),
        canEdit && upravaZalozek && h(UpravaZalozek, { zalozky: zalozky, onZrus: () => setUpravaZalozek(false), onUloz: (l, p) => onZalozky(l, p).then(() => setUpravaZalozek(false)) }),
        (canEdit ? (zalozky.length > 0 || serazene.length > 0) : serazene.length > 0) && h("nav", { className: "z-filtr lg-filtr lg-rada" + radaFiltru.trida, ref: radaFiltru.ref, "aria-label": T("Ukázat zápisy") },
          [''].concat(vFiltru).map(d => h("button", {
            key: d || 'vse', type: "button", className: d === aktivni ? "on" : "", "aria-pressed": d === aktivni ? "true" : "false",
            onClick: () => setFiltr(d)
          }, d || 'All')),
          canEdit && !upravaZalozek && h("button", { type: "button", className: "lg-uprav-zal", onClick: () => setUpravaZalozek(true) }, tuzkaSvg(), ' ', T("Upravit záložky"))),
        dny.length
          ? h("div", { className: "f-sekce-vse" },
              dny.map((den, i) => h("section", { key: den.den, className: "f-sekce" + (i === 0 ? " prvni" : "") },
                h("h2", null, nadpisDne(den.den)),
                h("ul", null, den.zapisy.map(radek)))))
          : nacteno && (canEdit ? serazene.length === 0 && h(UkazkaLogu, { zalozky: zalozky }) : h("p", { className: "zm-prazdno" }, T("Zatím tu nic není."))),
        // me656: the address of a published Log changes here, on the Log itself (a draft's address follows its name)
        canEdit && onAdresa && h("div", { className: "lg-adresa" },
          h("span", { className: "lg-adresa-popis" }, T("Adresa:"), ' ', location.host + '/'),
          h(UpravitelnyText, { tag: "span", className: "lg-adresa-slug", tridaPole: "zm-pole-adresa", hodnota: stranka.slug, vychozi: stranka.slug, max: 80, canEdit: true, bezVraceni: true,
            onUloz: onAdresa, popisPole: T("Adresa stránky"), popisTuzky: T("Změnit adresu") })))));
}
// me640: bledá ukázka v prázdném Logu (jen majitel, nic se neukládá, zmizí s prvním zápisem)
function UkazkaLogu({ zalozky = [] }) {
  const h = React.createElement;
  const dnes = new Date(); const den = dnes.getFullYear() + '-' + String(dnes.getMonth() + 1).padStart(2, '0') + '-' + String(dnes.getDate()).padStart(2, '0');
  const druh = (chci, i) => zalozky.indexOf(chci) !== -1 ? chci : (zalozky[i] || '');
  const radky = [[druh('New', 0), T("Založil jsem si deník na nothings.")], [druh('Joy', 1), T("Ráno napadl první sníh.")]];
  return h("section", { className: "uk-ukazka", "aria-label": T("Ukázka, jak může Log vypadat") },
    h("p", { className: "uk-popis" }, T("Takhle to může vypadat. Ukázka, vidíš ji jen ty.")),
    h("div", { className: "f-sekce-vse uk-bledy", "aria-hidden": "true" },
      h("section", { className: "f-sekce prvni" },
        h("h2", null, nadpisDne(den)),
        h("ul", null, radky.map((r, i) => h("li", { key: i, className: "zm-radek lg-radek" },
          r[0] && h(React.Fragment, null, h("span", { className: "z-druh" }, r[0] + ':'), ' '), r[1]))))));
}
// me640: bledá ukázka v prázdné Now (jen majitel, zmizí s prvním řádkem)
function UkazkaNow() {
  const h = React.createElement;
  const skupiny = [['Reading', T("Soumrak dne, Kazuo Ishiguro"), 18], ['Listening', 'Nils Frahm, All Melody', 40]];
  return h("section", { className: "uk-ukazka", "aria-label": T("Ukázka, jak může Now vypadat") },
    h("p", { className: "uk-popis" }, T("Takhle to může vypadat. Ukázka, vidíš ji jen ty.")),
    h("div", { className: "f-sekce-vse nw-ramecek uk-bledy", "aria-hidden": "true" },
      skupiny.map((g, i) => h("section", { key: g[0], className: "f-sekce nw-skupina" + (i === 0 ? " prvni" : "") },
        h("h2", null, g[0]),
        h("ul", { className: "nw-radky" }, h("li", { className: "nw-radek" }, g[1], h("span", { className: "nw-jak-dlouho" }, jakDlouhoNow(g[2]))))))));
}

/* ---------- me627: Now (jmeno.nothings.me/now) ----------
   One page per journal: what the owner is doing now. Groups named by the owner (at most 6),
   in each up to 5 short lines (200 characters, links on words like in a Log). Every line shows
   how long it has been going on (from its start date, which the owner can change) and fades
   with the time since its text last changed, but only down to a colour that stays readable.
   "Done" removes a line and, when the owner picked a Log, writes it there.
   No counts, no reminders; the page itself shows how fresh it is. */
const NOW_NAVRHY = ['Focused on', 'Reading', 'Watching', 'Listening', 'Playing', 'Learning', 'Making', 'Somewhere'];
const DEN_MS = 86400000;
const dnuOd = den => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(den || ''))) return 0;
  const a = new Date(den + 'T12:00:00').getTime(), b = new Date(dnesniDen() + 'T12:00:00').getTime();
  return Math.max(0, Math.round((b - a) / DEN_MS));
};
const dnuOdCasu = ms => typeof ms === 'number' && ms > 0 ? Math.max(0, Math.floor((Date.now() - ms) / DEN_MS)) : 0;
// How long a line has been going on, always in English like the rest of the page chrome.
const jakDlouhoNow = d => d < 1 ? 'since today' : d < 2 ? 'since yesterday' : d < 14 ? 'for ' + d + ' days'
  : d < 60 ? 'for ' + Math.round(d / 7) + ' weeks' : d < 365 ? 'for ' + Math.round(d / 30) + ' months' : 'for over a year';
const predNow = d => d < 1 ? 'today' : d < 2 ? 'yesterday' : jakDlouhoNow(d).replace(/^(for|since) /, '') + ' ago'; // me634: not "yesterday ago"
// Ink of a line: #4f4336 when fresh, #7b6d5a (still about 5:1 on the paper) after half a year without a change.
const inkoustNow = d => {
  const k = Math.min(Math.max(d, 0) / 180, 1);
  const a = [79, 67, 54], b = [123, 109, 90];
  return 'rgb(' + a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',') + ')';
};
const radekNowZDokumentu = d => {
  const x = d.data() || {};
  const text = String(x.text || '').slice(0, NOW_TEXT_MAX);
  const cas = v => v && typeof v.toMillis === 'function' ? v.toMillis() : (typeof v === 'number' ? v : 0);
  return {
    id: d.id, skupina: cistaSkupinaNow(x.skupina), text: text, odkazy: cisteOdkazyZmeny(x.odkazy, text),
    od: /^\d{4}-\d{2}-\d{2}$/.test(String(x.od || '')) ? x.od : dnesniDen(),
    poradi: typeof x.poradi === 'number' ? x.poradi : 0,
    zmeneno: cas(x.zmeneno) || cas(x.updatedAt) || cas(x.createdAt)
  };
};

// The field for one line: text, link from selected words, start date, Done / Remove.
function PoleRadkuNow({ radek = null, cile = [], maLog = false, onUloz, onZrus, onSmaz = null, onHotovo = null }) {
  const [text, setText] = useState(radek ? radek.text : '');
  const [odkazy, setOdkazy] = useState(() => radek ? cisteOdkazyZmeny(radek.odkazy, radek.text) : []);
  const [od, setOd] = useState(radek ? radek.od : dnesniDen());
  const [vyber, setVyber] = useState(null);
  const [naOdkazu, setNaOdkazu] = useState(null); // me629: the cursor sits in linked words
  const [napoveda, setNapoveda] = useState('');
  const [uklada, setUklada] = useState(false);
  const [chyba, setChyba] = useState('');
  const oznacenoRef = useRef({ od: 0, do: 0 });
  const poleRef = useRef(null);
  const h = React.createElement;
  useEffect(() => { const el = poleRef.current; if (!el) return; el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }, [text]);
  useEffect(() => { if (poleRef.current) { poleRef.current.focus(); const n = poleRef.current.value.length; try { poleRef.current.setSelectionRange(n, n); } catch (e) {} } }, []);
  const cisty = text.replace(/\s+/g, ' ').trim();
  const zbyva = NOW_TEXT_MAX - text.length;
  const akce = async f => { if (uklada) return; setUklada(true); setChyba(''); try { await f(); } catch (e) { setChyba((e && e.message) || T('Uložení se nepodařilo.')); setUklada(false); } };
  const uloz = () => { if (!cisty) return; akce(() => onUloz({ text: cisty, odkazy: cisteOdkazyZmeny(odkazy, cisty), od: od })); };
  const zapamatuj = e => { const el = e.target; oznacenoRef.current = { od: el.selectionStart || 0, do: el.selectionEnd || 0 }; setNaOdkazu(odkazNaMiste(el.value, odkazy, el.selectionStart || 0, el.selectionEnd || 0)); if (el.selectionEnd > el.selectionStart) setNapoveda(''); };
  const otevriOdkaz = () => {
    if (naOdkazu) { const t = naOdkazu.t; setOdkazy(o => o.filter(x => x.t !== t)); setNaOdkazu(null); setNapoveda(''); return; }
    const el = poleRef.current;
    let { od: a, do: b } = oznacenoRef.current;
    if (el && el.selectionEnd > el.selectionStart) { a = el.selectionStart; b = el.selectionEnd; }
    while (a < b && /\s/.test(text.charAt(a))) a++;
    while (b > a && /\s/.test(text.charAt(b - 1))) b--;
    if (b <= a) { setNapoveda(T('Nejdřív v textu označ slova, ze kterých má být odkaz.')); return; }
    if (odkazy.length >= ZMENY_ODKAZU_MAX) { setNapoveda(T('Jeden řádek může mít nejvýš 3 odkazy.')); return; }
    setNapoveda(''); setVyber(text.slice(a, b));
  };
  const nazevCile = u => { const c = cile.find(x => x.u === u); return c ? c.nazev : (jeOdkazVen(u) ? domenaOdkazu(u) : u); };
    return h("div", { className: "zm-pole nw-pole" },
    h(PoleSOdkazy, {
      poleRef: poleRef, text: text, odkazy: odkazy, maxLength: NOW_TEXT_MAX, rows: 1,
      placeholder: T("Jedna věc, jeden řádek"), "aria-label": T("Text řádku"),
      onSelect: zapamatuj, onMouseUp: zapamatuj, onKeyUp: zapamatuj,
      onChange: e => { setText(e.target.value.replace(/\n/g, ' ')); setChyba(''); },
      onKeyDown: e => {
        if (e.key === 'Enter') { e.preventDefault(); uloz(); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onZrus(); }
      }
    }),
    vyber !== null && h(VyberOdkazu, { slova: vyber, cile: cile, onVyber: u => { setOdkazy(o => o.filter(x => x.t !== vyber).concat([{ t: vyber, u: u }]).slice(0, ZMENY_ODKAZU_MAX)); setVyber(null); setTimeout(() => { if (poleRef.current) poleRef.current.focus(); }, 0); }, onZrus: () => setVyber(null) }),
    napoveda && h("p", { className: "zm-napoveda", role: "status" }, napoveda),
    h("div", { className: "zm-pole-dole" },
      h("div", { className: "nw-pole-vlevo" },
        h("button", { type: "button", className: "zm-tl-tiche zm-tl-odkaz", title: T("Odkaz z označených slov"), onMouseDown: e => e.preventDefault(), onClick: otevriOdkaz, disabled: uklada || vyber !== null }, odkazIkona(), " ", naOdkazu ? T("Zrušit odkaz") : T("Odkaz")),
        h("label", { className: "nw-od", title: T("Odkdy to trvá") },
          h("span", null, jakDlouhoNow(dnuOd(od))),
          h("input", { type: "date", value: od, max: dnesniDen(), min: "1900-01-01", "aria-label": T("Odkdy to trvá"), onClick: e => { try { e.target.showPicker(); } catch (x) {} },
            onChange: e => { const v = e.target.value; setOd(/^\d{4}-\d{2}-\d{2}$/.test(v) && v <= dnesniDen() && v >= '1900-01-01' ? v : dnesniDen()); } }))),
      h("div", { className: "zm-pole-akce" },
        zbyva <= 40 && h("span", { className: "zm-zbyva" + (zbyva <= 10 ? " malo" : ""), "aria-live": "polite" }, zbyva),
        radek && maLog && onHotovo && h("button", { type: "button", className: "zm-tl-tiche nw-hotovo", title: T("Odebrat a zapsat do Logu"), onClick: () => akce(onHotovo), disabled: uklada }, T("Hotovo")),
        radek && onSmaz && h("button", { type: "button", className: "zm-tl-tiche", onClick: () => akce(onSmaz), disabled: uklada }, T("Odebrat")),
        h("button", { type: "button", className: "zm-tl-tiche", onClick: onZrus, disabled: uklada }, T("Zrušit")),
        h("button", { type: "button", className: "zm-tl", onClick: uloz, disabled: uklada || !cisty }, uklada ? T("Ukládám…") : T("Uložit")))),
    chyba && h("p", { className: "zm-chyba", role: "alert" }, chyba));
}

// "+ Group": ready names on one click, or the owner's own.
function NovaSkupinaNow({ pouzite, onPridej, navrhy = NOW_NAVRHY }) { // me672: Links passes its own suggestions
  const [vlastni, setVlastni] = useState(null);
  const [chyba, setChyba] = useState('');
  const h = React.createElement;
  const pridej = async n => { const c = cistaSkupinaNow(n); if (!c) { setVlastni(null); return; }
    if (pouzite.indexOf(c) !== -1) { setChyba(T('Taková skupina už tu je.')); return; }
    try { await onPridej(c); setVlastni(null); setChyba(''); } catch (e) { setChyba((e && e.message) || T('Uložení se nepodařilo.')); } };
  return h("div", { className: "nw-nova" },
    h("p", { className: "nw-nova-co" }, T("+ Skupina")),
    h("div", { className: "nw-navrhy" },
      navrhy.filter(n => pouzite.indexOf(n) === -1).map(n => h("button", { key: n, type: "button", onClick: () => pridej(n) }, n)),
      vlastni === null
        ? h("button", { type: "button", className: "nw-vlastni", onClick: () => setVlastni('') }, T("Vlastní…"))
        : h("input", { type: "text", className: "nw-vlastni-pole", value: vlastni, maxLength: NOW_SKUPINA_MAX, autoFocus: true, placeholder: T("Název skupiny"), "aria-label": T("Název skupiny"),
            onChange: e => setVlastni(e.target.value), onBlur: () => pridej(vlastni),
            onKeyDown: e => { if (e.key === 'Enter') { e.preventDefault(); pridej(vlastni); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setVlastni(null); } } })),
    chyba && h("p", { className: "zm-chyba", role: "alert" }, chyba));
}

function NowStranka({ stranka, radky, nacteno, canEdit, user, vlastnik = null, cile = [], logy = [], onOdkaz = null, onOtevriLog = null,
  onPridejRadek, onUpravRadek, onSmazRadek, onHotovo, onPoradi, onSkupiny, onUvod, onLog, onZverejnit = null,
  onHome, onSignIn, onSignOut, menuStranky = [], onStranka, jazyk = 'cs', onJazyk }) {
  const [upravuji, setUpravuji] = useState(null);   // id of the edited line, or 'nova:<group>'
  const [tazeny, setTazeny] = useState(null);       // {skupina, ids} while dragging
  const [zverejnuje, setZverejnuje] = useState(false);
  const [chyba, setChyba] = useState('');
  const h = React.createElement;
  const now = stranka.now || { uvod: '', skupiny: [], log: '' };
  const skupiny = now.skupiny || [];
  const vse = (radky || []).filter(r => r.text);
  const vSkupine = g => {
    const l = vse.filter(r => r.skupina === g).sort((a, b) => a.poradi - b.poradi || String(a.id).localeCompare(String(b.id)));
    if (tazeny && tazeny.skupina === g) return tazeny.ids.map(id => l.find(r => r.id === id)).filter(Boolean);
    return l;
  };
  const log = now.log ? logy.find(l => l.id === now.log) : null;
  const posledni = vse.reduce((m, r) => Math.max(m, r.zmeneno || 0), 0) || stranka.updatedAt || 0;
  const stari = dnuOdCasu(posledni);
  // Always English like the ages of the lines (English is the language of the app's own labels).
  const datumEn = ms => { try { return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return ''; } };
  const stitek = 'now · updated ' + (stari < 1 ? datumEn(posledni || Date.now()) : predNow(stari));
  const viditelne = skupiny.filter(g => canEdit || vSkupine(g).length > 0);
  const chyt = p => p.catch(e => setChyba((e && e.message) || T('Uložení se nepodařilo.')));
  const zverejni = async () => { setZverejnuje(true); try { await onZverejnit(); } finally { setZverejnuje(false); } };
  const presunSkupinu = (i, s) => { const n = skupiny.slice(); const j = i + s; if (j < 0 || j >= n.length) return; const x = n[i]; n[i] = n[j]; n[j] = x; chyt(onSkupiny(n, {}, [])); };
  const odeberSkupinu = g => {
    const pocet = vSkupine(g).length;
    if (pocet && !window.confirm(T('Odebrat skupinu „') + g + T('“ i s jejími řádky?'))) return;
    chyt(onSkupiny(skupiny.filter(x => x !== g), {}, [g]));
  };
  const prejmenujSkupinu = (g, v) => {
    const c = cistaSkupinaNow(v);
    if (!c || c === g) return Promise.resolve();
    if (skupiny.indexOf(c) !== -1) return Promise.reject(new Error(T('Taková skupina už tu je.')));
    return onSkupiny(skupiny.map(x => x === g ? c : x), { [g]: c }, []);
  };
  // Dragging a line by its grip: the order follows the pointer over the middles of the lines, saved on release.
  const zacniTah = (e, g, id) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const seznam = e.currentTarget.closest('ul');
    let ids = vSkupine(g).map(r => r.id);
    setTazeny({ skupina: g, ids: ids, id: id });
    const pohyb = ev => {
      const li = Array.from(seznam.querySelectorAll(':scope > li[data-id]'));
      let cil = li.length - 1;
      for (let i = 0; i < li.length; i++) { const r = li[i].getBoundingClientRect(); if (ev.clientY < r.top + r.height / 2) { cil = i; break; } }
      const odkud = ids.indexOf(id);
      if (cil === odkud || odkud === -1) return;
      ids = ids.slice(); ids.splice(odkud, 1); ids.splice(cil, 0, id);
      setTazeny({ skupina: g, ids: ids, id: id });
    };
    const konec = () => {
      window.removeEventListener('pointermove', pohyb); window.removeEventListener('pointerup', konec); window.removeEventListener('pointercancel', konec);
      const puvodni = vSkupine(g).map(r => r.id);
      setTazeny(null);
      if (ids.join() !== puvodni.join()) chyt(onPoradi(ids));
    };
    window.addEventListener('pointermove', pohyb); window.addEventListener('pointerup', konec); window.addEventListener('pointercancel', konec);
  };
  const radek = (r, g, n) => upravuji === r.id
    ? h("li", { key: r.id, className: "nw-radek je-uprava" },
        h(PoleRadkuNow, { radek: r, cile: cile, maLog: !!log,
          onUloz: v => onUpravRadek(r, v).then(() => setUpravuji(null)),
          onZrus: () => setUpravuji(null),
          onSmaz: () => onSmazRadek(r).then(() => setUpravuji(null)),
          onHotovo: () => onHotovo(r).then(() => setUpravuji(null)) }))
    : h("li", { key: r.id, "data-id": r.id, className: "nw-radek" + (tazeny && tazeny.id === r.id ? " je-tazeny" : ""), style: { color: inkoustNow(dnuOdCasu(r.zmeneno)) } },
        canEdit && n > 1 && h("span", { className: "nw-uchop", title: T("Táhni a změň pořadí"), "aria-hidden": "true", onPointerDown: e => zacniTah(e, g, r.id) },
          h("svg", { width: 10, height: 16, viewBox: "0 0 10 16", fill: "currentColor" }, [[2.5, 3], [7.5, 3], [2.5, 8], [7.5, 8], [2.5, 13], [7.5, 13]].map((b, i) => h("circle", { key: i, cx: b[0], cy: b[1], r: 1.4 })))),
        h(TextZmeny, { text: r.text, odkazy: r.odkazy, onOdkaz: onOdkaz }),
        h("span", { className: "nw-jak-dlouho" }, jakDlouhoNow(dnuOd(r.od))),
        canEdit && h("button", { type: "button", className: "zm-tuzka", title: T("Upravit"), "aria-label": T("Upravit"), onClick: () => setUpravuji(r.id) }, tuzkaSvg()));
  const sekce = (g, i) => {
    const l = vSkupine(g);
    return h("section", { key: g, className: "f-sekce nw-skupina" + (i === 0 ? " prvni" : "") },
      canEdit
        ? h("div", { className: "nw-hlava" },
            h(UpravitelnyText, { key: 'sk-' + g, tag: "h2", className: "nw-nazev", tridaPole: "sz-pole-skupina", hodnota: g, max: NOW_SKUPINA_MAX, canEdit: true,
              onUloz: v => prejmenujSkupinu(g, v), vychozi: g, popisPole: T("Název skupiny"), popisTuzky: T("Přejmenovat skupinu") }),
            h("span", { className: "nw-hlava-akce" },
              h("button", { type: "button", className: "zm-tl-tiche", title: T("Výš"), "aria-label": T("Výš"), disabled: i === 0, onClick: () => presunSkupinu(i, -1) }, "↑"),
              h("button", { type: "button", className: "zm-tl-tiche", title: T("Níž"), "aria-label": T("Níž"), disabled: i === viditelne.length - 1, onClick: () => presunSkupinu(i, 1) }, "↓"),
              h("button", { type: "button", className: "zm-tl-tiche", title: T("Odebrat skupinu"), "aria-label": T("Odebrat skupinu"), onClick: () => odeberSkupinu(g) }, "×")))
        : h("h2", null, g),
      l.length > 0 && h("ul", { className: "nw-radky" }, l.map(r => radek(r, g, l.length))),
      canEdit && (upravuji === 'nova:' + g
        ? h(PoleRadkuNow, { cile: cile, onUloz: v => onPridejRadek(g, v).then(() => setUpravuji(null)), onZrus: () => setUpravuji(null) })
        : l.length < NOW_RADKU_MAX
          ? h("button", { type: "button", className: "nw-plus", onClick: () => setUpravuji('nova:' + g) }, T("+ Řádek"))
          : h("p", { className: "nw-strop" }, T("Nejvýš 5 řádků ve skupině."))));
  };
  return h("div", { className: "mym-wrap about-page zm-stranka nw-stranka" },
    VYPIS_JEN_TEXT && !user && h(SluzbaLista, {}),
    (!VYPIS_JEN_TEXT || user) && h("div", { className: "mym-head" },
      h("div", { className: "mym-head-in" },
        znackaVlevo("mym-brandlink flex items-center gap-2 text-[14px] sm:text-[15px] font-bold tracking-[0.2em] text-accent hover:opacity-80 transition-opacity"),
        h("button", { onClick: onHome, title: TITULEK_UPROSTRED, className: "mym-wordmark-pub" }, napisZnacky()),
        h("div", { className: "mym-page-actions flex items-center gap-2" + (vlastnik ? " ma-vlastnika" : "") },
          h(MenuStranek, { stranky: menuStranky, aktivni: stranka.slug, onStranka: onStranka, navic: [user && !vlastnik && { text: T("Odhlásit"), akce: onSignOut }, (!user && onSignIn && ukazPrihlaseni()) && { text: T("Přihlásit"), akce: onSignIn }] }),
          h(PrepinacJazyka, { jazyk: jazyk, onZmena: onJazyk }),
          vlastnik ? h(MenuVlastnika, { vlastnik: vlastnik, stranky: menuStranky, onStranka: onStranka }) :
          user && h("button", { onClick: onSignOut, title: T("Odhlásit správce"), className: "mym-odhlasit h-9 px-3.5 rounded-full border border-line text-faint hover:text-accent hover:border-accent text-[13px] font-semibold transition-colors" }, T("Odhlásit"))))),
    h("main", { className: "zm-main" },
      h("p", { className: "zm-stitek" }, stitek),
      canEdit && stranka.stav === 'koncept' && onZverejnit && h("p", { className: "lg-koncept" },
        h("span", null, T("Koncept. Zatím ho vidíš jen ty.")), ' ',
        h("button", { type: "button", className: "zm-tl", onClick: zverejni, disabled: zverejnuje }, zverejnuje ? T("Ukládám…") : T("Zveřejnit"))),
      h("h1", { className: "zm-nadpis nw-nadpis" }, 'Now', h("span", { className: "mym-credo-dots", "aria-hidden": "true" })),
      h("div", { className: "zm-text" },
        (canEdit || now.uvod) && h(UpravitelnyText, { tag: "p", className: "zm-uvod" + (now.uvod ? "" : " nw-uvod-prazdny"), tridaPole: "zm-pole-uvod", hodnota: now.uvod, max: NOW_UVOD_MAX, canEdit: canEdit, onUloz: onUvod,
          vychozi: T("Jedna věta o tom, jaké je to teď období."), popisPole: T("Věta pod nadpisem"), popisTuzky: T("Upravit větu") }),
        chyba && h("p", { className: "zm-chyba", role: "alert" }, chyba),
        viditelne.length > 0 || canEdit
          ? h("div", { className: "f-sekce-vse nw-ramecek" },
              viditelne.map(sekce),
              canEdit && skupiny.length < NOW_SKUPIN_MAX && h("section", { className: "f-sekce nw-skupina" + (viditelne.length ? "" : " prvni") },
                h(NovaSkupinaNow, { pouzite: skupiny, onPridej: g => onSkupiny(skupiny.concat([g]), {}, []) })))
          : nacteno && h("p", { className: "zm-prazdno" }, T("Zatím tu nic není.")),
        canEdit && nacteno && (radky || []).length === 0 && h(UkazkaNow, null),
        canEdit && h("div", { className: "nw-log-volba" },
          h("label", null, T("Hotové řádky zapisovat do"), ' ',
            h("select", { value: log ? log.id : '', onChange: e => chyt(onLog(e.target.value)) },
              h("option", { value: '' }, T("nikam")),
              logy.map(l => h("option", { key: l.id, value: l.id }, l.nazev))))),
        h("p", { className: "nw-pata" },
          h("a", { href: "https://nownownow.com/about", target: "_blank", rel: "noopener", className: "nw-co-je" }, T("Co je stránka now?")),
          // me630: back, as just the Log's name with an arrow (no "Earlier in")
          log && (canEdit || log.stav === 'publikovano') && h("a", { href: adresaDeniku('/' + log.slug), className: "nw-k-logu",
            onClick: e => { if (!onOtevriLog || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); onOtevriLog(log.slug); } },
            log.nazev + ' →')))));
}

/* ---------- me672: Links (jmeno.nothings.me/links) ----------
   One page per journal: a kept list of links, the third fixed page beside Log and Now. Groups named by the
   owner (at most 8), in each up to 30 links (200 on the page). A link is a name, an address and an optional
   note of up to 200 characters under it; a link without a note shows its domain there. No pictures.
   A link added in the last 30 days carries a small dot, so a returning visitor sees what is new.
   Above the groups sits the same row of tabs as on a Log (All and the group names) once there are two groups.
   Nothing is counted and nothing is ranked: the order is the owner's. */
const LINKS_NAVRHY = ['Blogs', 'Tools', 'Friends', 'Reading', 'Music', 'Mine'];
const odkazLinksZDokumentu = d => {
  const x = d.data() || {};
  const cas = v => v && typeof v.toMillis === 'function' ? v.toMillis() : (typeof v === 'number' ? v : 0);
  const adresa = cistaAdresaLinks(x.adresa);
  return {
    id: d.id, skupina: cistaSkupinaLinks(x.skupina), adresa: adresa,
    nazev: String(x.nazev || '').replace(/\s+/g, ' ').trim().slice(0, LINKS_NAZEV_MAX) || domenaOdkazu(adresa),
    poznamka: String(x.poznamka || '').replace(/\s+/g, ' ').trim().slice(0, LINKS_POZNAMKA_MAX),
    poradi: typeof x.poradi === 'number' ? x.poradi : 0,
    pridano: cas(x.createdAt) || Date.now(),   // not confirmed by the server yet = added just now
    zmeneno: cas(x.updatedAt) || cas(x.createdAt) || Date.now()
  };
};
const jeNovyOdkazLinks = o => !!(o && o.pridano && Date.now() - o.pridano < LINKS_NOVE_DNU * DEN_MS);

// The field for one link: name, address, note with a count, the group, and the quiet actions.
// me674: with a published Links page and a published Log the field also carries a quiet "Post to <Log>";
// nothing goes to the Log by itself. Once sent it reads "in <Log>" (remembered on this device).
function PoleOdkazuLinks({ odkaz, skupiny = [], prvni = false, posledni = false, onUloz, onZrus, onSmaz, onPosun = null, log = null, vLogu = false, onDoLogu = null }) {
  const [posila, setPosila] = useState(false);
  const [nazev, setNazev] = useState(odkaz.nazev);
  const [adresa, setAdresa] = useState(odkaz.adresa);
  const [poznamka, setPoznamka] = useState(odkaz.poznamka);
  const [skupina, setSkupina] = useState(odkaz.skupina);
  const [uklada, setUklada] = useState(false);
  const [chyba, setChyba] = useState('');
  const nazevRef = useRef(null), poznRef = useRef(null);
  const h = React.createElement;
  useEffect(() => { if (nazevRef.current) { nazevRef.current.focus(); try { nazevRef.current.select(); } catch (e) {} } }, []);
  useEffect(() => { const el = poznRef.current; if (!el) return; el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }, [poznamka]);
  const akce = async f => { if (uklada) return; setUklada(true); setChyba(''); try { await f(); } catch (e) { setChyba((e && e.message) || T('Uložení se nepodařilo.')); setUklada(false); } };
  const cistyNazev = nazev.replace(/\s+/g, ' ').trim();
  const uloz = () => {
    const u = cistaAdresaLinks(adresa);
    if (!u) { setChyba(T('Tohle nevypadá jako adresa stránky.')); return; }
    if (!cistyNazev) { setChyba(T('Odkaz potřebuje název.')); return; }
    akce(() => onUloz({ nazev: cistyNazev.slice(0, LINKS_NAZEV_MAX), adresa: u, poznamka: poznamka.replace(/\s+/g, ' ').trim().slice(0, LINKS_POZNAMKA_MAX), skupina: skupina }));
  };
  const klavesa = e => {
    if (e.key === 'Enter') { e.preventDefault(); uloz(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onZrus(); }
  };
  const id = 'ln-' + odkaz.id;
  return h("div", { className: "zm-pole ln-pole" },
    h("label", { className: "ln-popisek", htmlFor: id + '-n' }, T("název")),
    h("input", { id: id + '-n', ref: nazevRef, type: "text", className: "ln-vstup", value: nazev, maxLength: LINKS_NAZEV_MAX, autoComplete: "off",
      onChange: e => { setNazev(e.target.value); setChyba(''); }, onKeyDown: klavesa }),
    h("label", { className: "ln-popisek", htmlFor: id + '-a' }, T("adresa")),
    h("input", { id: id + '-a', type: "text", inputMode: "url", className: "ln-vstup", value: adresa, maxLength: LINKS_ADRESA_MAX, autoComplete: "off", autoCapitalize: "off", spellCheck: false,
      onChange: e => { setAdresa(e.target.value); setChyba(''); }, onKeyDown: klavesa }),
    h("div", { className: "ln-popisek ln-popisek-pozn" },
      h("label", { htmlFor: id + '-p' }, T("poznámka, jestli chceš")),
      h("span", { className: "ln-pocet" + (LINKS_POZNAMKA_MAX - poznamka.length <= 20 ? " malo" : ""), "aria-live": "polite" }, poznamka.length + ' / ' + LINKS_POZNAMKA_MAX)),
    h("textarea", { id: id + '-p', ref: poznRef, className: "ln-vstup", rows: 1, value: poznamka, maxLength: LINKS_POZNAMKA_MAX,
      placeholder: T("Proč se sem vracíš. Bez poznámky se ukáže adresa webu."),
      onChange: e => { setPoznamka(e.target.value.replace(/\n/g, ' ')); setChyba(''); }, onKeyDown: klavesa }),
    skupiny.length > 1 && h(React.Fragment, null,
      h("label", { className: "ln-popisek", htmlFor: id + '-g' }, T("skupina")),
      h("select", { id: id + '-g', className: "ln-vstup ln-vyber", value: skupina, onChange: e => setSkupina(e.target.value) },
        skupiny.map(g => h("option", { key: g, value: g }, g)))),
    log && onDoLogu && h("p", { className: "ln-dologu" },
      vLogu ? h("span", { className: "ln-vlogu" }, T("je v") + ' ' + log.nazev)
        : h("button", { type: "button", className: "zm-tl-tiche", disabled: uklada || posila,
            onClick: async () => { if (posila) return; setPosila(true); setChyba(''); try { await onDoLogu(); } catch (e) { setChyba((e && e.message) || T('Uložení se nepodařilo.')); } finally { setPosila(false); } } },
            posila ? T("Ukládám…") : T("Poslat do") + ' ' + log.nazev)),
    h("div", { className: "zm-pole-dole" },
      h("div", { className: "nw-pole-vlevo" },
        h("button", { type: "button", className: "zm-tl-tiche", onClick: () => akce(onSmaz), disabled: uklada }, T("Odebrat")),
        // on a phone there is no grip to drag, the order changes here
        onPosun && !(prvni && posledni) && h(React.Fragment, null,
          h("button", { type: "button", className: "zm-tl-tiche", title: T("Výš"), "aria-label": T("Výš"), disabled: uklada || prvni, onClick: () => onPosun(-1) }, "↑"),
          h("button", { type: "button", className: "zm-tl-tiche", title: T("Níž"), "aria-label": T("Níž"), disabled: uklada || posledni, onClick: () => onPosun(1) }, "↓"))),
      h("div", { className: "zm-pole-akce" },
        h("button", { type: "button", className: "zm-tl-tiche", onClick: onZrus, disabled: uklada }, T("Zrušit")),
        h("button", { type: "button", className: "zm-tl", onClick: uloz, disabled: uklada || !cistyNazev }, uklada ? T("Ukládám…") : T("Uložit")))),
    chyba && h("p", { className: "zm-chyba", role: "alert" }, chyba));
}

// "+ Link" (me678): a quiet action under a group, like "+ Group". The field shows only after a tap; paste an
// address and press Enter. It stays open for the next link and closes by itself when left empty.
function PridejOdkazLinks({ skupina, onPridej }) {
  const [otevreno, setOtevreno] = useState(false);
  const [adresa, setAdresa] = useState('');
  const [uklada, setUklada] = useState(false);
  const [chyba, setChyba] = useState('');
  const poleRef = useRef(null);
  const h = React.createElement;
  const id = 'ln-nova-' + cleanPageSlug(skupina);
  const pridej = async () => {
    if (uklada || !adresa.trim()) return;
    const u = cistaAdresaLinks(adresa);
    if (!u) { setChyba(T('Tohle nevypadá jako adresa stránky.')); return; }
    setUklada(true); setChyba('');
    try { await onPridej(skupina, u); setAdresa(''); }
    catch (e) { setChyba((e && e.message) || T('Uložení se nepodařilo.')); }
    finally { setUklada(false); setTimeout(() => { if (poleRef.current) poleRef.current.focus(); }, 0); }
  };
  const zavri = () => { setOtevreno(false); setAdresa(''); setChyba(''); };
  if (!otevreno) return h("div", { className: "ln-pridej" },
    h("button", { type: "button", className: "ln-plus", onClick: () => setOtevreno(true) }, T("+ Odkaz")));
  return h("div", { className: "ln-pridej je-otevrene" },
    h("div", { className: "ln-pridej-radek" },
      h("input", { id: id, ref: poleRef, type: "text", inputMode: "url", className: "ln-vstup", value: adresa, maxLength: LINKS_ADRESA_MAX, disabled: uklada, autoFocus: true,
        autoComplete: "off", autoCapitalize: "off", spellCheck: false, placeholder: T("Vlož adresu a stiskni Enter"), "aria-label": T("přidat odkaz"),
        onChange: e => { setAdresa(e.target.value); setChyba(''); },
        onKeyDown: e => { if (e.key === 'Enter') { e.preventDefault(); pridej(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); zavri(); } },
        onBlur: () => { if (!adresa.trim() && !uklada) setTimeout(() => { if (!poleRef.current || document.activeElement !== poleRef.current) zavri(); }, 150); },
        onPaste: () => setChyba('') }),
      (adresa.trim() || uklada) && h("button", { type: "button", className: "zm-tl", onMouseDown: e => e.preventDefault(), onClick: pridej, disabled: uklada }, uklada ? T("Přidávám…") : T("Přidat"))),
    chyba && h("p", { className: "zm-chyba", role: "alert" }, chyba));
}

// me672: pale sample in an empty Links page (only the owner, nothing is saved, it goes with the first link)
function UkazkaLinks() {
  const h = React.createElement;
  const radky = [[T("Blog, který čteš každý týden"), T("A pár slov, proč.")], [T("Nástroj, bez kterého se neobejdeš"), '']];
  return h("section", { className: "uk-ukazka", "aria-label": T("Ukázka, jak může Links vypadat") },
    h("p", { className: "uk-popis" }, T("Takhle to může vypadat. Ukázka, vidíš ji jen ty.")),
    h("div", { className: "f-sekce-vse nw-ramecek uk-bledy", "aria-hidden": "true" },
      h("section", { className: "f-sekce nw-skupina prvni" },
        h("h2", null, 'Blogs'),
        h("ul", { className: "ln-radky" }, radky.map((r, i) => h("li", { key: i, className: "ln-radek" },
          h("span", { className: "ln-nazev" }, r[0]),
          r[1] ? h("span", { className: "ln-poznamka" }, r[1]) : h("span", { className: "ln-domena" }, 'example.com')))))));
}

function LinksStranka({ stranka, odkazy, nacteno, canEdit, user, vlastnik = null, logy = [],
  onPridej, onUprav, onSmaz, onPoradi, onSkupiny, onNazev, onUvod, onDoLogu = null, onZverejnit = null,
  onHome, onSignIn, onSignOut, menuStranky = [], onStranka, jazyk = 'cs', onJazyk }) {
  const [upravuji, setUpravuji] = useState(null);   // id of the edited link
  const [filtr, setFiltr] = useState('');
  const [tazeny, setTazeny] = useState(null);       // {skupina, ids, id} while dragging
  const [zverejnuje, setZverejnuje] = useState(false);
  const [chyba, setChyba] = useState('');
  const h = React.createElement;
  const links = stranka.links || { uvod: '', skupiny: [], log: '' };
  const skupiny = links.skupiny || [];
  const vse = (odkazy || []).filter(o => o.adresa && skupiny.indexOf(o.skupina) !== -1);
  const vSkupine = g => {
    const l = vse.filter(o => o.skupina === g).sort((a, b) => a.poradi - b.poradi || String(a.id).localeCompare(String(b.id)));
    if (tazeny && tazeny.skupina === g) return tazeny.ids.map(id => l.find(o => o.id === id)).filter(Boolean);
    return l;
  };
  // me674: a link goes to the Log only by the owner's tap, and only when both this page and the Log are published
  const logyVenku = logy.filter(l => (l.stav || 'publikovano') === 'publikovano');
  const log = stranka.stav === 'koncept' || stranka.stav === 'kos' ? null : (logyVenku.find(l => l.id === links.log) || logyVenku[0] || null);
  const klicVLogu = 'nothings-links-vlogu-' + stranka.id;
  const [poslane, setPoslane] = useState(() => { try { return JSON.parse(localStorage.getItem(klicVLogu) || '{}') || {}; } catch (e) { return {}; } });
  const doLogu = o => onDoLogu(o, log.id).then(() => {
    const n = Object.assign({}, poslane, { [o.id]: o.adresa }); setPoslane(n);
    try { localStorage.setItem(klicVLogu, JSON.stringify(n)); } catch (e) {}
  });
  const posledni = vse.reduce((m, o) => Math.max(m, o.zmeneno || 0), 0) || stranka.updatedAt || 0;
  const stari = dnuOdCasu(posledni);
  const datumEn = ms => { try { return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return ''; } };
  // Always English like the label of Now (English is the language of the app's own labels).
  const stitek = 'links · updated ' + (stari < 1 ? datumEn(posledni || Date.now()) : predNow(stari));
  // The owner sees every group (to fill it), a visitor only groups that hold a link.
  const viditelne = skupiny.filter(g => canEdit || vSkupine(g).length > 0);
  const aktivni = viditelne.indexOf(filtr) !== -1 ? filtr : '';
  const ukazane = viditelne.filter(g => !aktivni || g === aktivni);
  const radaFiltru = usePosuvRady(viditelne.join('|') + '/' + (canEdit ? 1 : 0));
  const jeNovy = vse.some(jeNovyOdkazLinks);
  const plno = vse.length >= LINKS_CELKEM;
  const chyt = p => p.catch(e => setChyba((e && e.message) || T('Uložení se nepodařilo.')));
  const zverejni = async () => { setZverejnuje(true); try { await onZverejnit(); } finally { setZverejnuje(false); } };
  const presunSkupinu = (g, s) => { const n = skupiny.slice(); const i = n.indexOf(g), j = i + s; if (i < 0 || j < 0 || j >= n.length) return; n[i] = n[j]; n[j] = g; chyt(onSkupiny(n, {}, [])); };
  const odeberSkupinu = g => {
    const pocet = vSkupine(g).length;
    if (pocet && !window.confirm(T('Odebrat skupinu „') + g + T('“ i s jejími odkazy?'))) return;
    chyt(onSkupiny(skupiny.filter(x => x !== g), {}, [g]));
  };
  const prejmenujSkupinu = (g, v) => {
    const c = cistaSkupinaLinks(v);
    if (!c || c === g) return Promise.resolve();
    if (skupiny.indexOf(c) !== -1) return Promise.reject(new Error(T('Taková skupina už tu je.')));
    if (filtr === g) setFiltr(c);
    return onSkupiny(skupiny.map(x => x === g ? c : x), { [g]: c }, []);
  };
  // Dragging a link by its grip (a computer only): the order follows the pointer, saved on release.
  const zacniTah = (e, g, id) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const seznam = e.currentTarget.closest('ul');
    let ids = vSkupine(g).map(o => o.id);
    setTazeny({ skupina: g, ids: ids, id: id });
    const pohyb = ev => {
      const li = Array.from(seznam.querySelectorAll(':scope > li[data-id]'));
      let cil = li.length - 1;
      for (let i = 0; i < li.length; i++) { const r = li[i].getBoundingClientRect(); if (ev.clientY < r.top + r.height / 2) { cil = i; break; } }
      const odkud = ids.indexOf(id);
      if (cil === odkud || odkud === -1) return;
      ids = ids.slice(); ids.splice(odkud, 1); ids.splice(cil, 0, id);
      setTazeny({ skupina: g, ids: ids, id: id });
    };
    const konec = () => {
      window.removeEventListener('pointermove', pohyb); window.removeEventListener('pointerup', konec); window.removeEventListener('pointercancel', konec);
      const puvodni = vSkupine(g).map(o => o.id);
      setTazeny(null);
      if (ids.join() !== puvodni.join()) chyt(onPoradi(ids));
    };
    window.addEventListener('pointermove', pohyb); window.addEventListener('pointerup', konec); window.addEventListener('pointercancel', konec);
  };
  const posun = (g, o, s) => {
    const ids = vSkupine(g).map(x => x.id);
    const i = ids.indexOf(o.id), j = i + s;
    if (i < 0 || j < 0 || j >= ids.length) return;
    ids[i] = ids[j]; ids[j] = o.id;
    chyt(onPoradi(ids));
  };
  const radek = (o, g, i, n) => upravuji === o.id
    ? h("li", { key: o.id, className: "ln-radek je-uprava" },
        h(PoleOdkazuLinks, { odkaz: o, skupiny: skupiny, prvni: i === 0, posledni: i === n - 1,
          onUloz: v => onUprav(o, v).then(() => setUpravuji(null)),
          onZrus: () => setUpravuji(null),
          onSmaz: () => onSmaz(o).then(() => setUpravuji(null)),
          onPosun: s => posun(g, o, s),
          log: log, vLogu: poslane[o.id] === o.adresa, onDoLogu: log && onDoLogu ? () => doLogu(o) : null }))
    : h("li", { key: o.id, "data-id": o.id, className: "ln-radek" + (jeNovyOdkazLinks(o) ? " je-novy" : "") + (tazeny && tazeny.id === o.id ? " je-tazeny" : "") },
        canEdit && n > 1 && h("span", { className: "nw-uchop", title: T("Táhni a změň pořadí"), "aria-hidden": "true", onPointerDown: e => zacniTah(e, g, o.id) },
          h("svg", { width: 10, height: 16, viewBox: "0 0 10 16", fill: "currentColor" }, [[2.5, 3], [7.5, 3], [2.5, 8], [7.5, 8], [2.5, 13], [7.5, 13]].map((b, k) => h("circle", { key: k, cx: b[0], cy: b[1], r: 1.4 })))),
        jeNovyOdkazLinks(o) && h("span", { className: "ln-tecka", title: T("Přidáno za posledních 30 dní"), "aria-hidden": "true" }),
        h("span", { className: "ln-radek-hlava" },
          h("a", { href: o.adresa, className: "ln-nazev", target: "_blank", rel: "nofollow noopener ugc", title: domenaOdkazu(o.adresa) }, o.nazev),
          jeNovyOdkazLinks(o) && h("span", { className: "ln-jen-ctecka" }, ' (' + T("nový") + ')'),
          canEdit && h("button", { type: "button", className: "zm-tuzka", title: T("Upravit"), "aria-label": T("Upravit") + ' ' + o.nazev, onClick: () => setUpravuji(o.id) }, tuzkaSvg())),
        o.poznamka ? h("span", { className: "ln-poznamka" }, o.poznamka) : h("span", { className: "ln-domena" }, domenaOdkazu(o.adresa)));
  const sekce = (g, i) => {
    const l = vSkupine(g);
    const kde = skupiny.indexOf(g);
    return h("section", { key: g, className: "f-sekce nw-skupina" + (i === 0 ? " prvni" : "") },
      canEdit
        ? h("div", { className: "nw-hlava" },
            h(UpravitelnyText, { key: 'sk-' + g, tag: "h2", className: "nw-nazev", tridaPole: "sz-pole-skupina", hodnota: g, max: NOW_SKUPINA_MAX, canEdit: true,
              onUloz: v => prejmenujSkupinu(g, v), vychozi: g, popisPole: T("Název skupiny"), popisTuzky: T("Přejmenovat skupinu") }),
            h("span", { className: "nw-hlava-akce" },
              h("button", { type: "button", className: "zm-tl-tiche", title: T("Výš"), "aria-label": T("Výš"), disabled: kde === 0, onClick: () => presunSkupinu(g, -1) }, "↑"),
              h("button", { type: "button", className: "zm-tl-tiche", title: T("Níž"), "aria-label": T("Níž"), disabled: kde === skupiny.length - 1, onClick: () => presunSkupinu(g, 1) }, "↓"),
              h("button", { type: "button", className: "zm-tl-tiche", title: T("Odebrat skupinu"), "aria-label": T("Odebrat skupinu"), onClick: () => odeberSkupinu(g) }, "×")))
        : h("h2", null, g),
      l.length > 0 && h("ul", { className: "ln-radky" }, l.map((o, k) => radek(o, g, k, l.length))),
      canEdit && (plno ? h("p", { className: "nw-strop" }, T("Stránka Links je plná (200 odkazů)."))
        : l.length >= LINKS_VE_SKUPINE ? h("p", { className: "nw-strop" }, T("Nejvýš 30 odkazů ve skupině."))
        : h(PridejOdkazLinks, { skupina: g, onPridej: onPridej })));
  };
  return h("div", { className: "mym-wrap about-page zm-stranka nw-stranka ln-stranka" },
    VYPIS_JEN_TEXT && !user && h(SluzbaLista, {}),
    (!VYPIS_JEN_TEXT || user) && h("div", { className: "mym-head" },
      h("div", { className: "mym-head-in" },
        znackaVlevo("mym-brandlink flex items-center gap-2 text-[14px] sm:text-[15px] font-bold tracking-[0.2em] text-accent hover:opacity-80 transition-opacity"),
        h("button", { onClick: onHome, title: TITULEK_UPROSTRED, className: "mym-wordmark-pub" }, napisZnacky()),
        h("div", { className: "mym-page-actions flex items-center gap-2" + (vlastnik ? " ma-vlastnika" : "") },
          h(MenuStranek, { stranky: menuStranky, aktivni: stranka.slug, onStranka: onStranka, navic: [user && !vlastnik && { text: T("Odhlásit"), akce: onSignOut }, (!user && onSignIn && ukazPrihlaseni()) && { text: T("Přihlásit"), akce: onSignIn }] }),
          h(PrepinacJazyka, { jazyk: jazyk, onZmena: onJazyk }),
          vlastnik ? h(MenuVlastnika, { vlastnik: vlastnik, stranky: menuStranky, onStranka: onStranka }) :
          user && h("button", { onClick: onSignOut, title: T("Odhlásit správce"), className: "mym-odhlasit h-9 px-3.5 rounded-full border border-line text-faint hover:text-accent hover:border-accent text-[13px] font-semibold transition-colors" }, T("Odhlásit"))))),
    h("main", { className: "zm-main" },
      h("p", { className: "zm-stitek" }, stitek),
      canEdit && stranka.stav === 'koncept' && onZverejnit && h("p", { className: "lg-koncept" },
        h("span", null, T("Koncept. Zatím ho vidíš jen ty.")), ' ',
        h("button", { type: "button", className: "zm-tl", onClick: zverejni, disabled: zverejnuje }, zverejnuje ? T("Ukládám…") : T("Zveřejnit"))),
      h(UpravitelnyText, { tag: "h1", className: "zm-nadpis", tridaPole: "zm-pole-nazev", hodnota: stranka.nazev, max: ZMENY_NAZEV_MAX, canEdit: canEdit, onUloz: onNazev,
        vychozi: 'Links', popisPole: T("Název stránky"), popisTuzky: T("Upravit název") }),
      h("div", { className: "zm-text" },
        (canEdit || links.uvod) && h(UpravitelnyText, { tag: "p", className: "zm-uvod" + (links.uvod ? "" : " nw-uvod-prazdny"), tridaPole: "zm-pole-uvod", hodnota: links.uvod, max: LINKS_UVOD_MAX, canEdit: canEdit, onUloz: onUvod,
          vychozi: T("Jedna věta o tom, co tu sbíráš."), popisPole: T("Věta pod nadpisem"), popisTuzky: T("Upravit větu") }),
        chyba && h("p", { className: "zm-chyba", role: "alert" }, chyba),
        viditelne.length > 1 && h("nav", { className: "z-filtr lg-filtr lg-rada" + radaFiltru.trida, ref: radaFiltru.ref, "aria-label": T("Ukázat skupinu") },
          [''].concat(viditelne).map(g => h("button", {
            key: g || 'vse', type: "button", className: g === aktivni ? "on" : "", "aria-pressed": g === aktivni ? "true" : "false",
            onClick: () => setFiltr(g)
          }, g || 'All'))),
        viditelne.length > 0 || canEdit
          ? h("div", { className: "f-sekce-vse nw-ramecek" },
              ukazane.map(sekce),
              canEdit && !aktivni && skupiny.length < LINKS_SKUPIN_MAX && h("section", { className: "f-sekce nw-skupina" + (viditelne.length ? "" : " prvni") },
                h(NovaSkupinaNow, { pouzite: skupiny, navrhy: LINKS_NAVRHY, onPridej: g => onSkupiny(skupiny.concat([cistaSkupinaLinks(g)]), {}, []) })))
          : nacteno && h("p", { className: "zm-prazdno" }, T("Zatím tu nic není.")),
        canEdit && nacteno && vse.length === 0 && h(UkazkaLinks, null),
        jeNovy && h("p", { className: "ln-legenda" }, h("span", { className: "ln-tecka", "aria-hidden": "true" }), T("přidáno za posledních 30 dní")))));
}

/* me640: PRŮVODCE nothings v deníku majitele (jmeno.nothings.me/guide/<tema>).
   Obsah se bere přímo ze stránek Features (/features-*.html na stejném původu, viz worker: soubory s tečkou
   jdou z kořene webu), takže je pořád stejný jako na nothings.me/features a nic se nekopíruje do deníků.
   Vykresluje se do shadow DOM se styly stránky Features, aby se styly deníku a Features neovlivňovaly.
   Vidí jen majitel; nepočítá se do stránek; vypne se v Nastavení nebo odkazem dole. */
const PRUVODCE_CACHE = {};
function nactiTemaPruvodce(t) {
  if (!PRUVODCE_CACHE[t.k]) {
    PRUVODCE_CACHE[t.k] = fetch(t.soubor + '?v=' + t.zmena + (t.snimky ? '-' + t.snimky : ''), { credentials: 'same-origin' }) // me680: new pictures reload the page without marking the topic as updated
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then(html => {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const main = doc.querySelector('main');
        if (!main) throw new Error('bez main');
        main.querySelectorAll('script, iframe, form, .r-zpet, .r-dalsi').forEach(x => x.remove());
        const styl = Array.from(doc.querySelectorAll('style')).map(x => x.textContent).join('\n');
        return { styl, html: main.outerHTML };
      })
      .catch(e => { delete PRUVODCE_CACHE[t.k]; throw e; });
  }
  return PRUVODCE_CACHE[t.k];
}
function ObsahPruvodce({ tema, onTema, onNacteno }) {
  const ref = useRef(null);
  const [chyba, setChyba] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let pryc = false;
    setChyba(false);
    const koren = el.shadowRoot || el.attachShadow({ mode: 'open' });
    koren.innerHTML = '';
    nactiTemaPruvodce(tema).then(o => {
      if (pryc) return;
      const cisty = typeof DOMPurify !== 'undefined' ? DOMPurify.sanitize(o.html, { ADD_ATTR: ['loading', 'decoding'] }) : o.html;
      koren.innerHTML = '<style>' + o.styl + '\n:host{display:block}main{padding-top:0!important;margin-top:0!important}.f-tl,.r-zpet,.r-dalsi{display:none!important}@media (max-width:719px){.r-obal{padding-left:0!important;padding-right:0!important}}</style>' + cisty;
      // Odkazy na jiné téma průvodce zůstanou v deníku, ostatní vedou na nothings.me do nové záložky.
      koren.querySelectorAll('a[href]').forEach(a => {
        const href = a.getAttribute('href') || '';
        const m = href.match(/^\/features\/([a-z]+)\/?(#.*)?$/);
        const jiny = m && PRUVODCE.find(x => x.k === m[1]);
        if (jiny) { a.addEventListener('click', e => { e.preventDefault(); onTema(jiny.k); }); return; }
        if (href.charAt(0) === '#') return;
        if (href.charAt(0) === '/') a.setAttribute('href', 'https://nothings.me' + href);
        a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener');
      });
      onNacteno && onNacteno();
    }).catch(e => { console.warn('me640 průvodce', e); if (!pryc) setChyba(true); });
    return () => { pryc = true; };
  }, [tema.k]);
  return React.createElement(React.Fragment, null,
    React.createElement("div", { ref, className: "pv-obsah" }),
    chyba && React.createElement("p", { className: "zm-prazdno" }, T("Průvodce se teď nepodařilo načíst."), ' ',
      React.createElement("a", { href: 'https://nothings.me/features/' + tema.k, target: "_blank", rel: "noopener" }, T("Otevřít na nothings.me"))));
}
function PruvodceStranka({ tema, stav = {}, onTema, onVideno, onSkryt, vlastnik = null, user, onHome, onSignOut, menuStranky = [], onStranka, jazyk = 'cs', onJazyk }) {
  const h = React.createElement;
  const t = PRUVODCE.find(x => x.k === tema) || PRUVODCE[0];
  const novinka = x => !!(stav[x.k] && stav[x.k] < x.zmena);
  const radaTemat = usePosuvRady(PRUVODCE.length + '/' + t.k); // me673: seven topics stay on one line on a phone
  // the chosen topic slides into view (Links is the last one and would wait off the screen)
  useEffect(() => {
    const el = radaTemat.ref.current; const on = el && el.querySelector('button.on');
    if (!on || el.scrollWidth <= el.clientWidth + 4) return;
    const r = on.getBoundingClientRect(), o = el.getBoundingClientRect();
    el.scrollLeft = Math.max(0, el.scrollLeft + (r.left - o.left) - (o.width - r.width) / 2);
  }, [t.k]);
  return h("div", { className: "mym-wrap about-page zm-stranka pv-stranka" },
    h("div", { className: "mym-head" },
      h("div", { className: "mym-head-in" },
        znackaVlevo("mym-brandlink flex items-center gap-2 text-[14px] sm:text-[15px] font-bold tracking-[0.2em] text-accent hover:opacity-80 transition-opacity"),
        h("button", { onClick: onHome, title: TITULEK_UPROSTRED, className: "mym-wordmark-pub" }, napisZnacky()),
        h("div", { className: "mym-page-actions flex items-center gap-2" + (vlastnik ? " ma-vlastnika" : "") },
          h(MenuStranek, { stranky: menuStranky, aktivni: PRUVODCE_SLUG, onStranka: onStranka, navic: [] }),
          h(PrepinacJazyka, { jazyk: jazyk, onZmena: onJazyk }),
          vlastnik ? h(MenuVlastnika, { vlastnik: vlastnik, stranky: menuStranky, onStranka: onStranka, aktivni: PRUVODCE_SLUG }) :
          user && h("button", { onClick: onSignOut, className: "mym-odhlasit h-9 px-3.5 rounded-full border border-line text-faint text-[13px] font-semibold" }, T("Odhlásit"))))),
    h("main", { className: "zm-main" },
      h("p", { className: "zm-stitek" }, T("průvodce · vidíš jen ty")),
      h("nav", { className: "z-filtr pv-temata lg-rada" + radaTemat.trida, ref: radaTemat.ref, "aria-label": T("Témata průvodce") },
        PRUVODCE.map(x => h("button", { key: x.k, type: "button", className: x.k === t.k ? "on" : "", "aria-pressed": x.k === t.k ? "true" : "false", onClick: () => onTema(x.k) },
          x.nazev, novinka(x) && x.k !== t.k && h("span", { className: "mym-menu-novinka je-tecka", title: "updated", role: "img", "aria-label": "updated" })))), // me680: the same dot as in the menu
      h(ObsahPruvodce, { key: t.k, tema: t, onTema: onTema, onNacteno: () => onVideno && onVideno(t.k, t.zmena) }),
      h("div", { className: "pv-pata" },
        h("p", null, T("Stejné jako na"), ' ', h("a", { href: 'https://nothings.me/features/' + t.k, target: "_blank", rel: "noopener" }, 'nothings.me/features'), T(", vždy aktuální.")),
        h("p", null, h("button", { type: "button", className: "zm-tl", onClick: onSkryt }, T("Schovat průvodce z menu")), ' ',
          h("span", { className: "pv-pozn" }, T("Zpátky ho zapneš v Nastavení."))))));
}
