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
function UpravitelnyText({ tag = "p", className, vychozi, hodnota, max, canEdit, onUloz, popisPole, popisTuzky, tridaPole }) {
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
      vlastni ? /*#__PURE__*/React.createElement("button", { type: "button", className: "zm-tl-tiche", onClick: () => uloz(''), disabled: uklada }, T("Vrátit původní")) : /*#__PURE__*/React.createElement("span", null),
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
const popisStrankyDoSeznamu = s => vlastniPopisStranky(s).slice(0, POPIS_STRANKY_MAX) || (s.log && s.log.uvod) || (s.now && s.now.uvod) || popisStrankyZTextu(s); // me620: Log bere svou větu, me631: Now taky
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

function PoleLogu({ zalozky = [], vychoziText = '', vychoziZalozka = '', vychoziOdkazy = [], cile = [], tlacitko, onUloz, onZrus, onSmaz, onNovaZalozka = null, zaostrit = false }) {
  const [text, setText] = useState(vychoziText);
  const [den, setDen] = useState(dnesniDen); // me621: nový zápis může mít starší datum
  const [zalozka, setZalozka] = useState(vychoziZalozka || (vychoziText ? '' : (zalozky[0] || '')));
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
      h("div", { className: "zm-druhy", role: "radiogroup", "aria-label": T("Záložka") },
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
        !onZrus && h("label", { className: "lg-den" + (den !== dnesniDen() ? " jine" : ""), title: T("Datum zápisu") },
          h("span", null, den === dnesniDen() ? T("Dnes") : nadpisDne(den)),
          h("input", { type: "date", value: den, max: dnesniDen(), min: "1900-01-01", "aria-label": T("Datum zápisu"), onClick: e => { try { e.target.showPicker(); } catch (x) {} },
            onChange: e => { const v = e.target.value; setDen(/^\d{4}-\d{2}-\d{2}$/.test(v) && v <= dnesniDen() ? v : dnesniDen()); } })),
        h("button", {
          type: "button", className: "zm-tl-tiche zm-tl-odkaz", title: T("Odkaz z označených slov"),
          onMouseDown: e => e.preventDefault(), onClick: otevriOdkaz, disabled: uklada || vyber !== null
        }, odkazIkona(), " ", naOdkazu ? T("Zrušit odkaz") : T("Odkaz")),
        zbyva <= 100 && h("span", { className: "zm-zbyva" + (zbyva <= 20 ? " malo" : ""), "aria-live": "polite" }, zbyva),
        onSmaz && h("button", { type: "button", className: "zm-tl-tiche" + (opravdu ? " pozor" : ""), onClick: smaz, disabled: uklada }, opravdu ? T("Opravdu smazat?") : T("Smazat")),
        onZrus && h("button", { type: "button", className: "zm-tl-tiche", onClick: onZrus, disabled: uklada }, T("Zrušit")),
        h("button", { type: "button", className: "zm-tl", onClick: uloz, disabled: uklada || !cisty }, uklada ? T("Ukládám…") : tlacitko))),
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

function LogStranka({ stranka, zapisy, nacteno, canEdit, user, vlastnik = null, cile = [], onOdkaz = null, onPridej, onUprav, onSmaz, onNazev, onUvod, onZalozky, onZverejnit = null, onHome, onSignIn, onSignOut, menuStranky = [], onStranka, jazyk = 'cs', onJazyk }) {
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
  const pridejZalozku = nazev => onZalozky(zalozky.concat([nazev]), {});
  const radek = z => upravuji === z.id
    ? h("li", { key: z.id, className: "zm-radek je-uprava" },
        h(PoleLogu, {
          zalozky: zalozky, vychoziText: z.text, vychoziZalozka: z.zalozka, vychoziOdkazy: z.odkazy, cile: cile, tlacitko: T("Uložit"), zaostrit: true,
          onUloz: (zal, text, odkazy) => onUprav(z, zal, text, odkazy).then(() => setUpravuji(null)),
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
        (canEdit ? (zalozky.length > 0 || serazene.length > 0) : serazene.length > 0) && h("nav", { className: "z-filtr lg-filtr", "aria-label": T("Ukázat zápisy") },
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
          : nacteno && !canEdit && h("p", { className: "zm-prazdno" }, T("Zatím tu nic není.")))));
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
function NovaSkupinaNow({ pouzite, onPridej }) {
  const [vlastni, setVlastni] = useState(null);
  const [chyba, setChyba] = useState('');
  const h = React.createElement;
  const pridej = async n => { const c = cistaSkupinaNow(n); if (!c) { setVlastni(null); return; }
    if (pouzite.indexOf(c) !== -1) { setChyba(T('Taková skupina už tu je.')); return; }
    try { await onPridej(c); setVlastni(null); setChyba(''); } catch (e) { setChyba((e && e.message) || T('Uložení se nepodařilo.')); } };
  return h("div", { className: "nw-nova" },
    h("p", { className: "nw-nova-co" }, T("+ Skupina")),
    h("div", { className: "nw-navrhy" },
      NOW_NAVRHY.filter(n => pouzite.indexOf(n) === -1).map(n => h("button", { key: n, type: "button", onClick: () => pridej(n) }, n)),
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
