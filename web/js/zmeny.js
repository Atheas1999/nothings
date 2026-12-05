/* nothings.me – stránka „What changed" v deníku (me327).
   Stejná stránka jako nothings.me/changes: drobný popisek, velký nadpis, úvodní věta,
   nahoře tichý filtr s tečkou a pod ním dny v jednom rámečku. Zápisy píše majitel přímo
   na stránce. Druhy jsou napevno (klíče New, Better, Fixed, Noticed, Safety, Tip), text nejvýš 250 znaků
   (přesně jako nejdelší řádek našich changes). Stejná čísla hlídají pravidla databáze
   (platnaZmena ve firestore.rules). Data a zápis jsou v js/app.js. */

// me359: klíče v databázi se nemění (na nich stojí pravidla i budoucí společný feed),
// v deníku se ale ukazují životní názvy: Fixed jako Made it (me360, dřív Done), Noticed.
// me378: Better jako Joy/Radost (dřív Lepší). me379: Safety jako Plan/Plán (dřív Let go/Puštěno,
// v me378 krátce Ended/Skončilo). me380: šestý druh Tip (nový klíč, pravidla ho pouští).
// Pořadí: začalo, zvládnuto, všiml jsem si, radost, plán, tip.
const ZMENY_DRUHY = ['New', 'Fixed', 'Noticed', 'Better', 'Safety', 'Tip'];
// me381: názvy druhů jsou vždy anglicky, i v českém rozhraní (rozhodnutí uživatele: krátká slova, filtr
// se na telefonu vejde na jeden řádek, stejná slova ve všech denících).
const ZMENY_NAZVY = { New: 'New', Better: 'Joy', Fixed: 'Made it', Noticed: 'Noticed', Safety: 'Plan', Tip: 'Tip' };
const nazevDruhu = d => ZMENY_NAZVY[d] || d;
const ZMENY_MAX = 250; // me383: dřív 187
const ZMENY_ZA_DEN = 20;
const ZMENY_SLUG = 'changes';
// me386: úvodní větu pod nadpisem si majitel může přepsat (tužka u věty). Prázdná = výchozí věta.
const ZMENY_UVOD_MAX = 160;
// me391: i název stránky si majitel přepíše (nadpis, menu, titulek karty, záloha). Prázdný = výchozí:
// nadpis „Co se změnilo“ / „What changed“, v menu „Changes“. Krátký, ať se vejde do menu.
const ZMENY_NAZEV_MAX = 40;
const nazevZmenVMenu = nazev => String(nazev || '').trim() || 'Changes';
const nazevZmenNadpis = nazev => String(nazev || '').trim() || T('Co se změnilo');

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

// Volba druhu: stejná slova a stejná tečka jako ve filtru.
function VolbaDruhu({ druh, onDruh, popis }) {
  return /*#__PURE__*/React.createElement("div", { className: "zm-druhy", role: "radiogroup", "aria-label": popis || T("Druh změny") },
    ZMENY_DRUHY.map(d => /*#__PURE__*/React.createElement("button", {
      key: d, type: "button", role: "radio", "aria-checked": d === druh ? "true" : "false",
      className: d === druh ? "on" : "", onClick: () => onDruh(d)
    }, nazevDruhu(d))));
}

// Pole pro psaní: text, zbývající znaky (jen u konce), volba druhu a tlačítko.
function PoleZmeny({ vychoziText = '', vychoziDruh = 'New', tlacitko, onUloz, onZrus, onSmaz, zaostrit = false }) {
  const [text, setText] = useState(vychoziText);
  const [druh, setDruh] = useState(vychoziDruh);
  const [uklada, setUklada] = useState(false);
  const [chyba, setChyba] = useState('');
  const [opravdu, setOpravdu] = useState(false);
  const poleRef = useRef(null);
  // me332: pole roste s textem (250 znaků jsou zhruba čtyři řádky), dřív mělo jen jeden řádek
  useEffect(() => { const el = poleRef.current; if (!el) return; el.style.height = 'auto'; el.style.height = Math.max(el.scrollHeight, 0) + 'px'; }, [text]);
  useEffect(() => { if (zaostrit && poleRef.current) { poleRef.current.focus(); const n = poleRef.current.value.length; try { poleRef.current.setSelectionRange(n, n); } catch (e) {} } }, []);
  const cisty = text.replace(/\s+/g, ' ').trim();
  const zbyva = ZMENY_MAX - text.length;
  const uloz = async () => {
    if (!cisty || uklada) return;
    setUklada(true); setChyba('');
    try {
      await onUloz(druh, cisty);
      if (!onZrus) { setText(''); }
    } catch (e) {
      setChyba((e && e.message) || T('Uložení se nepodařilo.'));
    } finally { setUklada(false); }
  };
  const smaz = async () => {
    if (!opravdu) { setOpravdu(true); return; }
    setUklada(true); setChyba('');
    try { await onSmaz(); } catch (e) { setChyba((e && e.message) || T('Smazání se nepodařilo.')); setUklada(false); }
  };
  return /*#__PURE__*/React.createElement("div", { className: "zm-pole" + (onZrus ? " je-uprava" : "") },
    /*#__PURE__*/React.createElement("textarea", {
      ref: poleRef, value: text, maxLength: ZMENY_MAX, rows: 3,
      placeholder: T("Co je nového?"), "aria-label": T("Co je nového?"),
      onChange: e => { setText(e.target.value.replace(/\n/g, ' ')); setChyba(''); },
      onKeyDown: e => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); uloz(); }
        else if (e.key === 'Escape' && onZrus) { e.preventDefault(); onZrus(); }
      }
    }),
    /*#__PURE__*/React.createElement("div", { className: "zm-pole-dole" },
      /*#__PURE__*/React.createElement(VolbaDruhu, { druh: druh, onDruh: setDruh }),
      /*#__PURE__*/React.createElement("div", { className: "zm-pole-akce" },
        zbyva <= 30 && /*#__PURE__*/React.createElement("span", { className: "zm-zbyva" + (zbyva <= 10 ? " malo" : ""), "aria-live": "polite" }, zbyva),
        onSmaz && /*#__PURE__*/React.createElement("button", { type: "button", className: "zm-tl-tiche" + (opravdu ? " pozor" : ""), onClick: smaz, disabled: uklada }, opravdu ? T("Opravdu smazat?") : T("Smazat")),
        onZrus && /*#__PURE__*/React.createElement("button", { type: "button", className: "zm-tl-tiche", onClick: onZrus, disabled: uklada }, T("Zrušit")),
        /*#__PURE__*/React.createElement("button", { type: "button", className: "zm-tl", onClick: uloz, disabled: uklada || !cisty }, uklada ? T("Ukládám…") : tlacitko))),
    chyba && /*#__PURE__*/React.createElement("p", { className: "zm-chyba", role: "alert" }, chyba));
}

// me386: úvodní věta pod nadpisem. Majitel ji přepíše tužkou přímo na stránce;
// když ji smaže celou, vrátí se výchozí věta (ta se dál překládá podle jazyka).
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
function UvodZmen({ uvod, canEdit, onUvod }) {
  return /*#__PURE__*/React.createElement(UpravitelnyText, {
    tag: "p", className: "zm-uvod", tridaPole: "zm-pole-uvod", hodnota: uvod, max: ZMENY_UVOD_MAX, canEdit: canEdit, onUloz: onUvod,
    vychozi: T("Co se změnilo v mém životě, prostými slovy. Nejnovější nahoře."), popisPole: T("Věta pod nadpisem"), popisTuzky: T("Upravit větu")
  });
}
function NazevZmen({ nazev, canEdit, onNazev }) {
  return /*#__PURE__*/React.createElement(UpravitelnyText, {
    tag: "h1", className: "zm-nadpis", tridaPole: "zm-pole-nazev", hodnota: nazev, max: ZMENY_NAZEV_MAX, canEdit: canEdit, onUloz: onNazev,
    vychozi: T("Co se změnilo"), popisPole: T("Název stránky"), popisTuzky: T("Upravit název")
  });
}

function ZmenyStranka({ zmeny, nacteno, canEdit, user, vlastnik = null, onPridej, onUprav, onSmaz, uvod = '', onUvod, nazev = '', onNazev, onHome, onSignIn, onSignOut, menuStranky = [], onStranka, jazyk = 'cs', onJazyk }) {
  const [filtr, setFiltr] = useState('');
  const [upravuji, setUpravuji] = useState(null);
  const serazene = seradZmeny(zmeny || []);
  // me334: filtr je vidět vždy, když je aspoň jeden zápis: All a jen druhy, které v zápisech opravdu jsou.
  const druhy = ZMENY_DRUHY.filter(d => serazene.some(z => z.druh === d));
  const aktivni = druhy.indexOf(filtr) !== -1 ? filtr : '';
  const vidim = serazene.filter(z => !aktivni || z.druh === aktivni);
  const dny = [];
  vidim.forEach(z => { const posl = dny[dny.length - 1]; if (posl && posl.den === z.den) posl.zapisy.push(z); else dny.push({ den: z.den, zapisy: [z] }); });

  const radek = z => upravuji === z.id
    ? /*#__PURE__*/React.createElement("li", { key: z.id, className: "zm-radek je-uprava" },
        /*#__PURE__*/React.createElement(PoleZmeny, {
          vychoziText: z.text, vychoziDruh: z.druh, tlacitko: T("Uložit"), zaostrit: true,
          onUloz: (druh, text) => onUprav(z, druh, text).then(() => setUpravuji(null)),
          onZrus: () => setUpravuji(null),
          onSmaz: () => onSmaz(z).then(() => setUpravuji(null))
        }))
    : /*#__PURE__*/React.createElement("li", { key: z.id, className: "zm-radek" },
        /*#__PURE__*/React.createElement("span", { className: "z-druh" }, nazevDruhu(z.druh) + ':'), ' ' + z.text,
        canEdit && /*#__PURE__*/React.createElement("button", {
          type: "button", className: "zm-tuzka", title: T("Upravit"), "aria-label": T("Upravit"), onClick: () => setUpravuji(z.id)
        }, /*#__PURE__*/React.createElement("svg", { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" },
          /*#__PURE__*/React.createElement("path", { d: "M12 20h9" }), /*#__PURE__*/React.createElement("path", { d: "M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" }))));

  return /*#__PURE__*/React.createElement("div", { className: "mym-wrap about-page zm-stranka" },
    VYPIS_JEN_TEXT && !user && /*#__PURE__*/React.createElement(SluzbaLista, {}),
    (!VYPIS_JEN_TEXT || user) && /*#__PURE__*/React.createElement("div", { className: "mym-head" },
      /*#__PURE__*/React.createElement("div", { className: "mym-head-in" },
        znackaVlevo("mym-brandlink flex items-center gap-2 text-[14px] sm:text-[15px] font-bold tracking-[0.2em] text-accent hover:opacity-80 transition-opacity"),
        /*#__PURE__*/React.createElement("button", { onClick: onHome, title: TITULEK_UPROSTRED, className: "mym-wordmark-pub" }, napisZnacky()),
        /*#__PURE__*/React.createElement("div", { className: "mym-page-actions flex items-center gap-2" + (vlastnik ? " ma-vlastnika" : "") },
          /*#__PURE__*/React.createElement(MenuStranek, { stranky: menuStranky, aktivni: ZMENY_SLUG, onStranka: onStranka, navic: [user && !vlastnik && { text: T("Odhlásit"), akce: onSignOut }, (!user && onSignIn && ukazPrihlaseni()) && { text: T("Přihlásit"), akce: onSignIn }] }),
          /*#__PURE__*/React.createElement(PrepinacJazyka, { jazyk: jazyk, onZmena: onJazyk }),
          vlastnik ? /*#__PURE__*/React.createElement(MenuVlastnika, { vlastnik: vlastnik, stranky: menuStranky, onStranka: onStranka }) :
          user && /*#__PURE__*/React.createElement("button", { onClick: onSignOut, title: T("Odhlásit správce"), className: "mym-odhlasit h-9 px-3.5 rounded-full border border-line text-faint hover:text-accent hover:border-accent text-[13px] font-semibold transition-colors" }, T("Odhlásit"))))),
    /*#__PURE__*/React.createElement("main", { className: "zm-main" },
      /*#__PURE__*/React.createElement("p", { className: "zm-stitek" }, T("drobné krůčky")),
      /*#__PURE__*/React.createElement(NazevZmen, { nazev: nazev, canEdit: canEdit, onNazev: onNazev }),
      /*#__PURE__*/React.createElement("div", { className: "zm-text" },
        /*#__PURE__*/React.createElement(UvodZmen, { uvod: uvod, canEdit: canEdit, onUvod: onUvod }),
        canEdit && /*#__PURE__*/React.createElement(PoleZmeny, { key: "nova", tlacitko: T("Zapsat"), onUloz: onPridej }),
        druhy.length >= 1 && /*#__PURE__*/React.createElement("nav", { className: "z-filtr", "aria-label": T("Ukázat změny") },
          [''].concat(druhy).map(d => /*#__PURE__*/React.createElement("button", {
            key: d || 'vse', type: "button", className: d === aktivni ? "on" : "", "aria-pressed": d === aktivni ? "true" : "false",
            onClick: () => setFiltr(d)
          }, d ? nazevDruhu(d) : 'All'))),
        dny.length
          ? /*#__PURE__*/React.createElement("div", { className: "f-sekce-vse" },
              dny.map((den, i) => /*#__PURE__*/React.createElement("section", { key: den.den, className: "f-sekce" + (i === 0 ? " prvni" : "") },
                /*#__PURE__*/React.createElement("h2", null, nadpisDne(den.den)),
                /*#__PURE__*/React.createElement("ul", null, den.zapisy.map(radek)))))
          : nacteno && !canEdit && /*#__PURE__*/React.createElement("p", { className: "zm-prazdno" }, T("Zatím se tu nic nezměnilo.")))));
}

/* ---------- me516: Seznam stránek (jmeno.nothings.me/pages) ----------
   Stejná stavba jako What changed: drobný popisek, nadpis a věta (obojí jde přepsat tužkou),
   záložky podle skupin, které si majitel pojmenuje v přehledu Pages, a rámeček se stránkami.
   Ukazuje jen zveřejněné stránky, které jsou v menu nebo v patičce (skryté a koncepty ne). */
const SEZNAM_SLUG = 'pages';
const SKUPINA_MAX = 30;
const nazevSeznamuVMenu = nazev => String(nazev || '').trim() || 'Pages';
const nazevSeznamuNadpis = nazev => String(nazev || '').trim() || T('Stránky');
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
const popisStrankyDoSeznamu = s => vlastniPopisStranky(s).slice(0, POPIS_STRANKY_MAX) || popisStrankyZTextu(s);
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
      /*#__PURE__*/React.createElement("p", { className: "zm-stitek" }, T("všechny stránky")),
      /*#__PURE__*/React.createElement(UpravitelnyText, { tag: "h1", className: "zm-nadpis", tridaPole: "zm-pole-nazev", hodnota: nazev, max: ZMENY_NAZEV_MAX, canEdit: canEdit, onUloz: onNazev,
        vychozi: T("Stránky"), popisPole: T("Název stránky"), popisTuzky: T("Upravit název") }),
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
          : /*#__PURE__*/React.createElement("p", { className: "zm-prazdno" }, canEdit ? T("Zatím tu nic není. Stránky, které dáš do menu nebo patičky, se tu ukážou samy.") : T("Zatím tu žádná stránka není.")))));
}
