/* ---------- Journal ---------- */
// paměť rozebraných poznámek (id → {stamp, media, prev, prevHtml, isLink}); viz použití v mřížce
const _noteCache = new Map();
// me486: v anglickém rozhraní datum po anglicku (25 Nov 2026), v českém dál 25. 11. 2026
const _MESICE_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtJournalDate = dk => {
  if (!dk || typeof dk !== 'string') return '';
  const [y, m, d] = dk.split('-');
  const en = typeof jazykAktualni === 'function' && jazykAktualni() === 'en';
  if (en && _MESICE_EN[+m - 1] && +d) return `${+d} ${_MESICE_EN[+m - 1]} ${y}`;
  return `${d}. ${m}. ${y}`;
};
// me486: nápověda „(/)“ k hledání je klávesová zkratka; na dotykovém zařízení bez klávesnice ji nepíšeme
const _bezKlavesnice = (() => { try { return window.matchMedia('(hover: none) and (pointer: coarse)').matches; } catch (e) { return false; } })();
const sZkratkou = text => _bezKlavesnice ? String(text).replace(/\s*\(\/\)\s*$/, '') : text;
// s89, s91: zvýrazňovač, společný pro editor záznamu i editor stránek.
// Editor stránek ho dřív uměl jen zapnout. Editor záznamu se díval jen na místo,
// kde výběr začal, takže po výběru tažením od okraje zvýraznění znovu zapnul.
// Režimy:
//   'prepni'  je-li ve výběru aspoň kus zvýrazněného textu, zvýraznění se sundá, jinak se přidá
//   'nastav'  výběr dostane danou barvu (i když už nějakou má)
//   'zrus'    zvýraznění se z výběru sundá
// Kurzor postavený do zvýraznění bez výběru platí pro celé to zvýraznění.
// s91: barva se vybírá z palety. Každá barva musí mít i řádek ve stylech (blok
// „tvar zvýraznění" v index.html), jinak by neměla upravený tvar.
const BARVY_ZVYRAZNENI = [
  { nazev: 'žlutá', hex: '#f6e5a8' },
  { nazev: 'zelená', hex: '#d5e8c0' },
  { nazev: 'modrá', hex: '#cbe1ee' },
  { nazev: 'růžová', hex: '#f4cfd4' },
  { nazev: 'meruňková', hex: '#f8d6ae' },
];
const BARVA_ZVYRAZNENI = BARVY_ZVYRAZNENI[0].hex;
const KLIC_BARVY_ZVYRAZNENI = 'nothings-zvyraznovac';
const posledniBarvaZvyrazneni = () => {
  try { const b = localStorage.getItem(KLIC_BARVY_ZVYRAZNENI); if (BARVY_ZVYRAZNENI.some(x => x.hex === b)) return b; } catch (e) {}
  return BARVA_ZVYRAZNENI;
};
const _zvyraznenyPredek = (uzel, editor) => {
  for (let el = uzel && uzel.nodeType === 1 ? uzel : uzel && uzel.parentNode; el && el !== editor; el = el.parentNode) {
    const b = el.style && el.style.backgroundColor;
    if (b && b !== 'transparent' && b !== 'rgba(0, 0, 0, 0)') return el;
  }
  return null;
};
const prepniZvyrazneni = (editor, rezim, barva) => {
  if (!editor) return;
  editor.focus();
  const s = window.getSelection();
  let ma = false;
  if (s && s.rangeCount) {
    const r = s.getRangeAt(0);
    if (r.collapsed) {
      const el = _zvyraznenyPredek(r.startContainer, editor);
      if (el) { const cely = document.createRange(); cely.selectNodeContents(el); s.removeAllRanges(); s.addRange(cely); ma = true; }
      else if (rezim === 'zrus') return;
    } else {
      const w = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
      let n;
      while (!ma && (n = w.nextNode())) {
        if (!n.data.trim() || !r.intersectsNode(n)) continue;
        if (n === r.endContainer && r.endOffset === 0) continue;
        if (n === r.startContainer && r.startOffset === n.data.length) continue;
        if (_zvyraznenyPredek(n, editor)) ma = true;
      }
    }
  }
  const sundat = rezim === 'zrus' || (rezim !== 'nastav' && ma);
  try { document.execCommand('styleWithCSS', false, true); } catch (e) {}
  document.execCommand('hiliteColor', false, sundat ? 'transparent' : (barva || BARVA_ZVYRAZNENI));
  try { document.execCommand('styleWithCSS', false, false); } catch (e) {}
};
// Tlačítko „ab" s paletou. První klik otevře paletu, klik na barvu ji použije
// a zapamatuje. Druhý klik na „ab" při otevřené paletě funguje jako dřív: zapne
// nebo vypne zvýraznění naposledy použitou barvou. Paleta se kreslí do <body>
// s pevnou polohou, protože lišta i rámeček editoru ořezávají, co z nich vyčnívá.
function Zvyraznovac({ Btn, editor, poZmene }) {
  const [poloha, setPoloha] = useState(null);
  const [barva, setBarva] = useState(posledniBarvaZvyrazneni);
  const tlRef = useRef(null);
  const palRef = useRef(null);
  const pouzij = (rezim, b) => {
    prepniZvyrazneni(editor(), rezim, b || barva);
    if (b) { setBarva(b); try { localStorage.setItem(KLIC_BARVY_ZVYRAZNENI, b); } catch (e) {} }
    setPoloha(null);
    if (poZmene) poZmene();
  };
  const klik = e => {
    if (poloha) { pouzij('prepni'); return; }
    tlRef.current = e.currentTarget;
    const r = e.currentTarget.getBoundingClientRect();
    const sirka = BARVY_ZVYRAZNENI.length * 32 + 58;
    setPoloha({ left: Math.max(8, Math.min(r.left + r.width / 2 - sirka / 2, window.innerWidth - sirka - 8)), top: r.bottom + 6 });
  };
  useEffect(() => {
    if (!poloha) return;
    const otevreno = Date.now();
    const zavri = ev => {
      // dobíhající posun lišty (na mobilu se lišta roluje do strany) nesmí paletu hned zase zavřít
      if ((ev.type === 'scroll' || ev.type === 'resize') && Date.now() - otevreno < 300) return;
      // Esc zavře jen paletu, ne celý editor pod ní (ten má vlastní obsluhu Esc na dokumentu)
      if (ev.type === 'keydown') { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation(); setPoloha(null); } return; }
      const t = ev.target;
      if (ev.type === 'mousedown' && ((palRef.current && palRef.current.contains(t)) || (tlRef.current && tlRef.current.contains(t)))) return;
      setPoloha(null);
    };
    document.addEventListener('mousedown', zavri, true);
    document.addEventListener('keydown', zavri, true);
    window.addEventListener('scroll', zavri, true);
    window.addEventListener('resize', zavri);
    return () => {
      document.removeEventListener('mousedown', zavri, true);
      document.removeEventListener('keydown', zavri, true);
      window.removeEventListener('scroll', zavri, true);
      window.removeEventListener('resize', zavri);
    };
  }, [poloha]);
  return /*#__PURE__*/React.createElement(React.Fragment, null,
    /*#__PURE__*/React.createElement(Btn, { onClick: klik, title: T("Zvýraznit text a vybrat barvu") },
      // me193: jen čtvereček s naposledy použitou barvou, klidný a na středu řádku
      /*#__PURE__*/React.createElement("span", { className: "zv-ctverec", style: { "--zv-ab": barva }, "aria-hidden": "true" })),
    poloha && ReactDOM.createPortal(/*#__PURE__*/React.createElement("div", { ref: palRef, className: "zv-paleta", role: "menu", "aria-label": T("Barva zvýraznění"), style: { left: poloha.left + "px", top: poloha.top + "px" } },
      // me191: „bez zvýraznění" je první políčko palety, vypadá jako barva (bílé, přeškrtnuté),
      // stejně jako volba „bez barvy" u karty. Dřív byl křížek na konci a nebylo jasné, co dělá.
      /*#__PURE__*/React.createElement("button", { type: "button", role: "menuitem", className: "zv-barva zv-zadna", title: T("Bez zvýraznění"), "aria-label": T("Bez zvýraznění"), onMouseDown: e => e.preventDefault(), onClick: () => pouzij('zrus') }),
      BARVY_ZVYRAZNENI.map(b => /*#__PURE__*/React.createElement("button", { key: b.hex, type: "button", role: "menuitem", className: "zv-barva" + (b.hex === barva ? " on" : ""), style: { background: b.hex }, title: T(b.nazev), "aria-label": T(b.nazev), onMouseDown: e => e.preventDefault(), onClick: () => pouzij('nastav', b.hex) }))
    ), document.body));
}
/* me472: Ghost, světlejší písmo (stejný odstín jako nevyplněné „yourname" na nothings.me).
   Hodí se třeba do seznamu odkazů: položky bez odkazu ustoupí do pozadí.
   Označený text zesvětlá, druhý klik ho vrátí. Bez označení platí pro celý řádek s kurzorem. */
const BARVA_GHOST = '#cbbfa8';
const _jeGhost = el => {
  const c = el && el.style && el.style.color;
  if (!c) return false;
  const x = c.replace(/\s+/g, '').toLowerCase();
  return x === 'rgb(203,191,168)' || x === BARVA_GHOST;
};
const _ghostPredek = (uzel, editor) => {
  for (let el = uzel && uzel.nodeType === 1 ? uzel : uzel && uzel.parentNode; el && el !== editor; el = el.parentNode) if (_jeGhost(el)) return el;
  return null;
};
const _sundejGhost = el => {
  el.style.removeProperty('color');
  if (!el.getAttribute('style')) el.removeAttribute('style');
  if (el.tagName === 'SPAN' && !el.attributes.length) { while (el.firstChild) el.parentNode.insertBefore(el.firstChild, el); el.parentNode.removeChild(el); }
  else if (el.tagName === 'FONT' && el.getAttribute('color')) el.removeAttribute('color');
};
const prepniGhost = editor => {
  if (!editor) return;
  editor.focus();
  const s = window.getSelection();
  if (!s || !s.rangeCount) return;
  let r = s.getRangeAt(0);
  if (!editor.contains(r.commonAncestorContainer)) return;
  if (r.collapsed) {
    const g = _ghostPredek(r.startContainer, editor);
    if (g) { _sundejGhost(g); return; }
    // bez označení: celý řádek (odrážka, odstavec) s kurzorem
    let u = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
    const blok = u && u.closest ? u.closest('li, p, div, h1, h2, h3, blockquote') : null;
    if (!blok || blok === editor || !editor.contains(blok) || !(blok.textContent || '').trim()) return;
    r = document.createRange(); r.selectNodeContents(blok); s.removeAllRanges(); s.addRange(r);
  }
  // je ve výběru ghost? pak se sundá ze všech dotčených míst
  const sundat = [];
  const w = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    if (!n.data.trim() || !r.intersectsNode(n)) continue;
    if (n === r.endContainer && r.endOffset === 0) continue;
    if (n === r.startContainer && r.startOffset === n.data.length) continue;
    const g = _ghostPredek(n, editor);
    if (g && sundat.indexOf(g) < 0) sundat.push(g);
  }
  if (sundat.length) { sundat.forEach(_sundejGhost); return; }
  try { document.execCommand('styleWithCSS', false, true); } catch (e) {}
  document.execCommand('foreColor', false, BARVA_GHOST);
  try { document.execCommand('styleWithCSS', false, false); } catch (e) {}
};
function GhostTlacitko({ Btn, editor, poZmene }) {
  return /*#__PURE__*/React.createElement(Btn, { onClick: () => { prepniGhost(editor()); if (poZmene) poZmene(); }, title: T("Ghost (světlejší text)") },
    /*#__PURE__*/React.createElement("span", { className: "gh-a", "aria-hidden": "true" }, "A"));
}
/* me189: Tlačítka formátování ukazují, co platí pro označený text nebo místo
   s kurzorem (tučné, kurzíva, zvýraznění, nadpis, citace, seznam). Platí pro lištu
   v editoru, odtaženou lištu i bublinu nad výběrem, v příspěvku i ve stránce.
   Tlačítko se pozná podle svého popisku, ať se nemusí měnit každé zvlášť. */
const _stavPodlePopisku = () => {
  const m = {};
  [['Tučné', 'bold'], ['Kurzíva', 'italic'], ['Podtržení', 'underline'], ['Přeškrtnout', 'strikeThrough'],
   ['Zvýraznit text a vybrat barvu', 'zvyrazneni'], ['Nadpis. S označenými slovy zvětší jen je.', 'nadpis'], ['Nadpis', 'nadpis'],
   ['Citace', 'citace'], ['Ghost (světlejší text)', 'ghost'], ['Odrážky', 'odrazky'], ['Číslovaný seznam', 'cislovany']].forEach(x => { m[T(x[0])] = x[1]; });
  return m;
};
const _jePozadi = el => {
  const b = el.style && el.style.backgroundColor;
  return !!b && b !== 'transparent' && !/^rgba\(\s*0,\s*0,\s*0,\s*0\s*\)$/.test(b) && !/^(inherit|initial|unset)$/.test(b);
};
function aktualizujStavFormatu() {
  const tlacitka = document.querySelectorAll('.pz-nastroje button[title], .pz-bublina button[title]');
  if (!tlacitka.length) return;
  const stav = {};
  const s = window.getSelection ? window.getSelection() : null;
  let uzel = s && s.rangeCount ? s.anchorNode : null;
  if (uzel && uzel.nodeType === 3) uzel = uzel.parentNode;
  const editor = uzel && uzel.closest ? uzel.closest('[contenteditable="true"]') : null;
  if (editor) {
    ['bold', 'italic', 'underline', 'strikeThrough'].forEach(c => { try { stav[c] = document.queryCommandState(c); } catch (e) {} });
    for (let u = uzel; u && u !== editor; u = u.parentNode) {
      if (u.nodeType !== 1) continue;
      const t = u.tagName;
      if (t === 'MARK' || _jePozadi(u)) stav.zvyrazneni = true;
      if (_jeGhost(u)) stav.ghost = true;
      if (/^H[1-3]$/.test(t)) stav.nadpis = true;
      if (t === 'BLOCKQUOTE') stav.citace = true;
      if (t === 'UL' && !stav.cislovany) stav.odrazky = true;
      if (t === 'OL' && !stav.odrazky) stav.cislovany = true;
    }
    // nadpis je tučný sám od sebe, tlačítko B by pak svítilo pořád
    if (stav.nadpis) stav.bold = false;
  }
  const podle = _stavPodlePopisku();
  Array.prototype.forEach.call(tlacitka, b => {
    const k = podle[b.getAttribute('title')];
    if (!k) return;
    const on = !!stav[k];
    if (b.classList.contains('je-aktivni') !== on) b.classList.toggle('je-aktivni', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}
(function () {
  if (typeof document === 'undefined' || window.__stavFormatu) return;
  window.__stavFormatu = true;
  let cekam = 0;
  const pozdeji = () => { cancelAnimationFrame(cekam); cekam = requestAnimationFrame(aktualizujStavFormatu); };
  document.addEventListener('selectionchange', pozdeji);
  document.addEventListener('keyup', pozdeji, true);
  document.addEventListener('input', pozdeji, true);
  // po kliknutí na tlačítko se výběr nemění, ale formát ano
  document.addEventListener('click', e => { if (e.target && e.target.closest && e.target.closest('.pz-nastroje, .pz-bublina, .zv-paleta')) setTimeout(aktualizujStavFormatu, 0); }, true);
})();
// s87: paměť galerie. Galerie se při otevření záznamu odpojí a po návratu vzniká
// znovu, takže by zapomněla filtr, hledání, řazení i to, kolikrát se kliklo na
// „Další". Karta, ke které se má okno vrátit, by pak v mřížce vůbec nebyla a stránka
// zůstala nahoře. Paměť žije jen do obnovení stránky; klik na „nothings" v galerii
// ji vynuluje sám, protože nuluje stav, který se do ní zapisuje.
const _galPamet = { ftags: [], q: '', sortAsc: false, shuffleN: 0, activeCol: null, limit: 0, place: null };
/* ---------- Nadpis: celý řádek, nebo jen označená slova ----------
   Tlačítko H dřív vždy přepnulo celý řádek na nadpis. Když je označená jen část řádku,
   zvětší se jen ta část (stejnou cestou jako výběr „Velikost"); druhé stisknutí na téže
   části velikost vrátí. Bez označení nebo s označeným celým řádkem se chová jako dřív. */
// Blog služby (blog.nothings.me): ve výpisu jsou karty jen s názvem a úryvkem textu, bez fotek.
const VYPIS_JEN_TEXT = (typeof DENIK !== 'undefined' && DENIK === 'blog');
// me274: blog služby má pro návštěvníky stejnou horní lištu jako stránky nothings.me
// (Features, Journals, Pricing, Blog, Sign in, Start), aby čtenář, který přijde z vyhledávače
// rovnou na článek, našel cestu ke službě. me275: na blogu se hledání nepoužívá
// (návštěvníkům stačí kolekce a štítky), komponenta ho umí jen pro případné jiné použití.
// Vlastník blogu (přihlášený) má pod ní dál svou lištu deníku s nástroji.
// me278: blog si pamatuje deník návštěvníka stejně jako stránky nothings.me (klíč nothings-muj-denik).
// Jméno přijde jen v odkazu Blog z nothings.me (#muj=jmeno, bere se jen při příchodu z nothings.me),
// adresa se hned očistí. Menu pak ukazuje „My journal“ místo „Sign in“ a „Start“, jako na nothings.me.
const _mujDenikBlogu = (() => {
  if (!VYPIS_JEN_TEXT || typeof window === 'undefined') return '';
  const TVAR = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;
  try {
    const m = /^#muj=([a-z0-9-]+)$/.exec(location.hash || '');
    if (m) {
      if (TVAR.test(m[1]) && /^https:\/\/(www\.)?nothings\.me\//i.test(String(document.referrer || ''))) localStorage.setItem('nothings-muj-denik', m[1]);
      history.replaceState(null, '', location.pathname + location.search);
    }
    const j = localStorage.getItem('nothings-muj-denik') || '';
    return TVAR.test(j) ? j : '';
  } catch (e) { return ''; }
})();
// me280: lišta blogu se vykresluje mimo #root (přes portál do #sl-koren před ním). #root při
// načtení jemně najíždí (průhlednost a posun o 9 px, viz html.is-booting v app.html), takže lišta
// uvnitř po kliknutí na Blog „poskočila“, zatímco na stránkách nothings.me stojí pevně.
const _slKoren = (() => {
  if (!VYPIS_JEN_TEXT || typeof document === 'undefined') return null;
  try {
    let k = document.getElementById('sl-koren');
    if (!k) {
      k = document.createElement('div');
      k.id = 'sl-koren';
      const r = document.getElementById('root');
      if (r && r.parentNode) r.parentNode.insertBefore(k, r); else document.body.insertBefore(k, document.body.firstChild);
    }
    return k;
  } catch (e) { return null; }
})();
function SluzbaLista({ q, setQ, hledaniRef, onSignIn, onSignInPriprav }) {
  const [otevreno, setOtevreno] = useState(false);
  const [hleda, setHleda] = useState(!!q);
  const vnitrni = useRef(null);
  const pole = hledaniRef || vnitrni;
  const U = UVOD_SLUZBY;
  const muj = _mujDenikBlogu;
  const mujAdresa = muj ? 'https://' + (typeof window.nothingsHostDeniku === 'function' ? window.nothingsHostDeniku(muj) : muj + '.nothings.me') + '/#moje' : '';
  useEffect(() => {
    if (!otevreno) return;
    const zavri = ev => { if (ev.type === 'keydown' ? ev.key === 'Escape' : !(ev.target.closest && ev.target.closest('.sl-lista'))) setOtevreno(false); };
    document.addEventListener('click', zavri);
    document.addEventListener('keydown', zavri);
    return () => { document.removeEventListener('click', zavri); document.removeEventListener('keydown', zavri); };
  }, [otevreno]);
  useEffect(() => { if (hleda && pole.current) pole.current.focus(); }, [hleda]);
  // me403: lišta předvykreslená Workerem (data-predem) zmizí ve stejném snímku, kdy se objeví tahle
  React.useLayoutEffect(() => { try { if (_slKoren) _slKoren.querySelectorAll('[data-predem]').forEach(n => n.remove()); } catch (e) {} }, []);
  const h = React.createElement;
  // me548: kdo se na blogu někdy přihlašoval (nebo otevřel blog.nothings.me/#prihlasit), má v menu
  // „Sign in“ přímo do blogu (vlastník a správci blogu). Ostatní dál vedeme na nothings.me/signin.
  const prihlasitTady = !!onSignIn && typeof ukazPrihlaseni === 'function' && ukazPrihlaseni();
  const prihlasitTl = prihlasitTady && h("button", { type: "button", className: "sl-prihlasit", onClick: () => { setOtevreno(false); onSignIn(); }, onPointerEnter: () => onSignInPriprav && onSignInPriprav(), onFocus: () => onSignInPriprav && onSignInPriprav(), title: "Sign in to edit the blog" }, "Sign in");
  const lupa = h("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", "aria-hidden": "true" }, h("circle", { cx: 11, cy: 11, r: 7 }), h("path", { d: "M21 21l-4.3-4.3" }));
  const hledani = setQ ? (hleda
    ? h("div", { className: "sl-hledani" }, lupa, h("input", { ref: pole, value: q || '', onChange: ev => setQ(ev.target.value), onKeyDown: ev => { if (ev.key === 'Escape') { setQ(''); setHleda(false); } }, onBlur: () => { if (!q) setHleda(false); }, placeholder: sZkratkou("Search… (/)"), "aria-label": "Search the blog" }))
    : h("button", { type: "button", className: "sl-lupa", onClick: () => setHleda(true), "aria-label": "Search the blog", title: "Search" }, lupa)) : null;
  const lista = h("header", { className: "sl-hlavicka" },
    h("div", { className: "sl-lista" + (hleda ? " hleda" : "") },
      h("a", { className: "sl-znacka", href: U },
        h("svg", { className: "sl-znak", "aria-hidden": "true", focusable: "false", width: 22, height: 22, viewBox: "0 0 64 64" }, h("path", { d: "M32 0C58 0 64 6 64 32S58 64 32 64 0 58 0 32 6 0 32 0Z", fill: "#f1e9dc" }), h("path", { d: "M14 52V30a18 18 0 0 1 36 0V42.5L40.5 52H39.5V30a7.5 7.5 0 0 0-15 0V52Z", fill: "#3a2f24" }), h("path", { d: "M50 42.5H40.5V52Z", fill: "#b8a68c" })),
        h("span", { className: "sl-text" }, "nothings.me"), h("span", { className: "sl-beta" }, "beta")),
      h("div", { className: "sl-pravo" },
        hledani,
        muj ? h("a", { className: "sl-start", href: mujAdresa }, "My journal") : h("a", { className: "sl-start", href: U + "start" }, "Start", h("span", { className: "jen-ctecka" }, " your journal")),
        h("button", { type: "button", className: "sl-menu-tl", "aria-expanded": otevreno ? "true" : "false", "aria-controls": "sl-menu", "aria-label": "Menu", onClick: () => setOtevreno(v => !v) },
          h("svg", { "aria-hidden": "true", width: 22, height: 22, viewBox: "0 0 22 22", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" },
            otevreno ? [h("path", { key: 1, d: "M5 5l12 12" }), h("path", { key: 2, d: "M17 5 5 17" })] : [h("path", { key: 1, d: "M4 7h14" }), h("path", { key: 2, d: "M4 11h14" }), h("path", { key: 3, d: "M4 15h14" })]))),
      h("nav", { className: "sl-menu" + (otevreno ? " je-otevrene" : ""), id: "sl-menu", "aria-label": "Main" },
        h("a", { href: U + "features" }, "Features"),
        h("a", { href: U + "journals" }, "Journals"),
        h("a", { href: U + "pricing" }, "Pricing"),
        h("a", { href: "/", className: "je-tu", "aria-current": "page" }, "Blog"),
        prihlasitTl || (!muj && h("a", { href: U + "signin" }, "Sign in")),
        muj ? h("a", { href: mujAdresa, className: "sl-menu-start" }, "My journal") : h("a", { href: U + "start", className: "sl-menu-start" }, "Start", h("span", { className: "jen-ctecka" }, " your journal")),
        h("a", { href: U + "everything" }, "Everything")))); // me725: last in the menu
  return (_slKoren && typeof ReactDOM !== 'undefined' && ReactDOM.createPortal) ? ReactDOM.createPortal(lista, _slKoren) : lista;
}
const VELIKOST_NADPISU_VE_VETE = 28;
function nadpisNeboVelke(editor, prepniBlok) {
  const s = window.getSelection ? window.getSelection() : null;
  if (!editor || !s || !s.rangeCount || s.isCollapsed || !editor.contains(s.anchorNode) || !editor.contains(s.focusNode)) { prepniBlok(); return; }
  const blokOd = x => { while (x && x !== editor && x.parentNode !== editor) x = x.parentNode; return x; };
  const a = blokOd(s.anchorNode), b = blokOd(s.focusNode);
  const srovnej = t => String(t || '').replace(/\s+/g, ' ').trim();
  const oznaceno = srovnej(s.toString());
  if (a !== b || !oznaceno || oznaceno === srovnej(a.textContent)) { prepniBlok(); return; }
  // me480: označená slova uvnitř nadpisu: H je z nadpisu vytáhne jako obyčejný text
  // (řádek se rozdělí na nadpis, text a případně zbytek nadpisu). Dřív jim naopak nastavilo velké písmo,
  // takže „vypnout H“ u části nadpisu nešlo.
  if (/^H[1-4]$/.test(a.nodeName)) {
    const r = s.getRangeAt(0);
    const kus = (od, odO, po, poO) => { const g = document.createRange(); g.setStart(od, odO); g.setEnd(po, poO); return g.cloneContents(); };
    const pred = kus(a, 0, r.startContainer, r.startOffset);
    const stred = r.cloneContents();
    const za = kus(r.endContainer, r.endOffset, a, a.childNodes.length);
    const maText = f => (f.textContent || '').trim() !== '' || (f.querySelector && f.querySelector('img'));
    const novy = [];
    if (maText(pred)) { const h = document.createElement(a.nodeName); h.appendChild(pred); novy.push(h); }
    const d = document.createElement('div'); d.appendChild(stred); novy.push(d);
    if (maText(za)) { const h = document.createElement(a.nodeName); h.appendChild(za); novy.push(h); }
    novy.forEach(n => a.parentNode.insertBefore(n, a));
    a.parentNode.removeChild(a);
    const v = document.createRange(); v.selectNodeContents(d); s.removeAllRanges(); s.addRange(v);
    try { editor.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
    return;
  }
  let x = s.getRangeAt(0).commonAncestorContainer, uzVelke = false;
  while (x && x !== editor) {
    if (x.nodeType === 1 && x.style && parseInt(x.style.fontSize, 10) === VELIKOST_NADPISU_VE_VETE) { uzVelke = true; break; }
    x = x.parentNode;
  }
  nastavVelikostPisma(editor, uzVelke ? '' : VELIKOST_NADPISU_VE_VETE);
  try { editor.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
}
/* Po Enteru se zvýraznění nesmí přenést na nový prázdný řádek (prohlížeč ho tam sám nasadí
   a pak se barví i řádky, na kterých nic není). Obal se zvýrazněním se z prázdného řádku sundá. */
function sundejZvyrazneniZPrazdnehoRadku(editor) {
  const s = window.getSelection ? window.getSelection() : null;
  if (!editor || !s || !s.rangeCount || !s.isCollapsed) return;
  let blok = s.anchorNode;
  while (blok && blok !== editor && blok.parentNode !== editor) blok = blok.parentNode;
  if (!blok || blok === editor || blok.nodeType !== 1 || (blok.textContent || '').replace(/\u200b/g, '').trim()) return;
  const obaly = Array.prototype.slice.call(blok.querySelectorAll('[style*="background"]'));
  if (blok.style && blok.style.backgroundColor) blok.style.removeProperty('background-color');
  if (!obaly.length) return;
  obaly.forEach(o => { while (o.firstChild) o.parentNode.insertBefore(o.firstChild, o); o.parentNode.removeChild(o); });
  if (!blok.firstChild) blok.appendChild(document.createElement('br'));
  const r = document.createRange();
  r.setStart(blok, 0); r.collapse(true);
  s.removeAllRanges(); s.addRange(r);
}
/* ---------- Nástroje psaní ----------
   me511: Řádek formátování sedí pevně v liště editoru. Přesouvání lišty (me428 a dřív) je
   zrušené, nástroje jsou i u textu (bublina nad výběrem, „+" u řádku). Uložená poloha z doby
   přesouvání se jednou smaže. Jméno komponenty zůstává kvůli místům, která ji používají. */
const NASTROJE_KLIC = 'nothings-nastroje-poloha';
function TahaciNastroje({ children }) {
  useEffect(() => { try { localStorage.removeItem(NASTROJE_KLIC); } catch (e) {} }, []);
  return /*#__PURE__*/React.createElement("div", { role: "toolbar", "aria-label": T("Formátování textu"), className: "pz-nastroje" }, children);
}
/* ---------- Vkládání bloků tam, kde stojí kurzor ----------
   me139: Obrázek, galerie nebo mapa jsou samostatné bloky a patří na místo, kde člověk
   zrovna píše, ne na konec stránky. Nahrávání fotky chvíli trvá a kurzor už mezitím
   v textu být nemusí, proto si editor řádek schová dopředu (ref kamVlozit). */
const BLOK_MEDIA = 'img, iframe, video, .linkcard, .ytembed, .mapembed, .rte-gallery';
function jeRadekPrazdny(radek) {
  if (!radek || radek.nodeType !== 1) return false;
  return !(radek.textContent || '').trim()
    && !radek.querySelector(BLOK_MEDIA)
    && !/^(UL|OL|BLOCKQUOTE|H1|H2|H3|TABLE|HR)$/.test(radek.tagName);
}
/* me141: Řádek je nejbližší blok kolem kurzoru (odstavec, nadpis...), ne jen přímé dítě
   editoru. Text stránky bývá zabalený v dalším prvku a pak byl „řádkem" celý text.
   Seznam, tabulka a citace se berou celé, dovnitř se fotka nevkládá. */
const BLOKY_RADKU = /^(P|DIV|H1|H2|H3|H4|H5|H6|LI|PRE|FIGURE|BLOCKQUOTE|UL|OL|TABLE)$/;
function radekKolem(editor, uzel) {
  if (!editor || !uzel || uzel === editor || !editor.contains(uzel)) return null;
  let u = uzel;
  while (u && u !== editor) {
    if (u.nodeType === 1 && BLOKY_RADKU.test(u.tagName)) {
      const celek = u.closest ? u.closest('ul, ol, table, blockquote') : null;
      return celek && celek !== editor && editor.contains(celek) ? celek : u;
    }
    u = u.parentNode;
  }
  u = uzel;
  while (u && u.parentNode !== editor) u = u.parentNode;
  return u || null;
}
function radekZRozsahu(editor, r) {
  if (!editor || !r || !editor.contains(r.startContainer)) return null;
  if (r.startContainer === editor) {
    const deti = editor.childNodes;
    const i = Math.min(r.startOffset, deti.length);
    return i > 0 ? deti[i - 1] : (deti[0] || null);
  }
  return radekKolem(editor, r.startContainer);
}
/* Řádek, na kterém stojí kurzor. Null, když kurzor v editoru není. */
function radekSKurzorem(editor) {
  const s = window.getSelection ? window.getSelection() : null;
  return s && s.rangeCount ? radekZRozsahu(editor, s.getRangeAt(0)) : null;
}
/* Řádek pod bodem, kam člověk pustil soubor. */
function radekPodBodem(editor, x, y) {
  if (!editor || !document.caretRangeFromPoint) return null;
  let r = null;
  try { r = document.caretRangeFromPoint(x, y); } catch (e) { return null; }
  return r && r.startContainer !== editor ? radekZRozsahu(editor, r) : null;
}
/* Kde na obrazovce je kurzor. Kurzor za zalomením řádku nebo v prázdném odstavci
   nemá v prohlížeči vlastní obdélník, pak se změří znak nebo zalomení vedle něj. */
function polohaKurzoru(r) {
  const prvni = r.getClientRects ? r.getClientRects()[0] : null;
  if (prvni && prvni.height) return { top: prvni.top, vyska: prvni.height };
  const c = r.startContainer, o = r.startOffset;
  const obdelnik = uzel => {
    if (!uzel) return null;
    if (uzel.nodeType === 1) { const b = uzel.getBoundingClientRect(); return b && b.height ? b : null; }
    if (uzel.nodeType === 3 && uzel.length) {
      const z = document.createRange();
      z.setStart(uzel, 0); z.setEnd(uzel, 1);
      const b = z.getClientRects()[0];
      return b && b.height ? b : null;
    }
    return null;
  };
  if (c.nodeType === 3 && c.length) {
    const z = document.createRange();
    if (o > 0) { z.setStart(c, o - 1); z.setEnd(c, o); } else { z.setStart(c, 0); z.setEnd(c, 1); }
    const b = z.getClientRects()[0];
    if (b && b.height) return { top: b.top, vyska: b.height };
  }
  if (c.nodeType === 1) {
    const dalsi = obdelnik(c.childNodes[o]);
    if (dalsi) return { top: dalsi.top, vyska: Math.min(dalsi.height, 44) };
    const pred = c.childNodes[o - 1];
    const b = obdelnik(pred);
    if (b) return pred.nodeName === 'BR' ? { top: b.bottom, vyska: b.height } : { top: b.bottom - Math.min(b.height, 44), vyska: Math.min(b.height, 44) };
  }
  return null;
}
/* Vloží blok na řádek, kde stojí kurzor, a vrátí prázdný řádek, který za blokem zůstane:
   je na něm místo pro psaní a další fotka ze stejného výběru půjde pod tuhle.
   Bez známého řádku (kurzor mimo editor) se blok připojí na konec jako dřív. */
function vlozBlok(editor, blok, radek) {
  if (!editor || !blok) return null;
  const vlastni = radek && radek !== editor && radek.parentNode && editor.contains(radek) ? radek : null;
  let konec;
  if (vlastni && jeRadekPrazdny(vlastni)) {
    vlastni.parentNode.insertBefore(blok, vlastni);
    konec = vlastni;
  } else {
    konec = document.createElement('div');
    konec.appendChild(document.createElement('br'));
    if (vlastni) {
      vlastni.parentNode.insertBefore(blok, vlastni.nextSibling);
      blok.parentNode.insertBefore(konec, blok.nextSibling);
    } else {
      editor.appendChild(blok);
      editor.appendChild(konec);
    }
  }
  try {
    editor.focus();
    const s = window.getSelection();
    const r = document.createRange();
    r.setStart(konec, 0);
    r.collapse(true);
    s.removeAllRanges();
    s.addRange(r);
  } catch (e) {}
  return konec;
}
/* ---------- Plovoucí nástroje psaní ----------
   Na plátně není žádná lišta. Formátování se objeví nad označeným textem,
   vkládání (fotka, odkaz, mapa, seznam) pod tlačítkem „+" na prázdném řádku.
   Používá ho editor záznamu i editor stránky. */
function PlovouciNastroje({ editor, format, vlozit }) {
  const [vyber, setVyber] = useState(null);   // { x, top, bottom } označeného textu
  const [radek, setRadek] = useState(null);   // { left, right, top, vyska } prázdného řádku s kurzorem
  const [otevreno, setOtevreno] = useState(false);
  const bubRef = useRef(null);
  useEffect(() => {
    let cekam = 0;
    const schovej = () => { setVyber(null); setRadek(null); setOtevreno(false); };
    const prepocti = () => {
      const el = editor();
      const s = window.getSelection ? window.getSelection() : null;
      const a = document.activeElement;
      // dokud se pracuje v nástrojích (např. rozbalený výběr písma), nic se neschovává
      const vNastrojich = !!(a && a.closest && a.closest('.pz-bublina, .pz-plus'));
      if (!el || !s || !s.rangeCount) { if (!vNastrojich) schovej(); return; }
      const r = s.getRangeAt(0);
      if (!el.contains(r.commonAncestorContainer)) { if (!vNastrojich) schovej(); return; }
      if (!s.isCollapsed && s.toString().trim()) {
        const b = r.getBoundingClientRect();
        if (b && (b.width || b.height)) { setVyber({ x: b.left + b.width / 2, top: b.top, bottom: b.bottom }); setRadek(null); setOtevreno(false); return; }
      }
      setVyber(null);
      const blok = r.startContainer === el ? el : radekKolem(el, r.startContainer);
      if (!blok) { setRadek(null); setOtevreno(false); return; }
      const jePrvek = blok.nodeType === 1;
      const MEDIA = 'img, iframe, video, .linkcard, .ytembed, .mapembed, .rte-gallery';
      const prazdny = blok === el
        ? (!(el.textContent || '').trim() && !el.querySelector(MEDIA))
        : (!(blok.textContent || '').trim() && !(jePrvek && (blok.querySelector(MEDIA) || /^(UL|OL|BLOCKQUOTE|H1|H2|H3|TABLE|HR)$/.test(blok.tagName))));
      // me139: na prázdném řádku je „+" vidět vždycky. Na řádku s textem je na počítači
      // tlumené a probere se při najetí myší, na dotykovém displeji by jen překáželo.
      const dotykovy = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      if (!prazdny && dotykovy) { setRadek(null); setOtevreno(false); return; }
      const e = el.getBoundingClientRect();
      let top = e.top, vyska = 28;
      const b = (jePrvek && blok !== el && prazdny) ? blok.getBoundingClientRect() : null;
      if (b && b.height) { top = b.top; vyska = b.height; }
      else {
        const cs = window.getComputedStyle ? window.getComputedStyle(el) : null;
        const kur = polohaKurzoru(r);
        if (kur) { top = kur.top; vyska = kur.vyska; }
        else if (cs) { top = e.top + (parseFloat(cs.paddingTop) || 0); vyska = parseFloat(cs.lineHeight) || 28; }
      }
      // okraje textu, ne prvku: editor stránky má vnitřní okraj a „+" patří do něj, ne ven z listu
      const st = window.getComputedStyle ? window.getComputedStyle(el) : null;
      const pl = st ? (parseFloat(st.paddingLeft) || 0) : 0, pr = st ? (parseFloat(st.paddingRight) || 0) : 0;
      setRadek({ left: e.left + pl, right: e.right - pr, top: top, vyska: Math.min(vyska, 44), tlumene: !prazdny });
    };
    // krátká prodleva: při tažení myší chodí změny výběru po desítkách
    const naplanuj = () => { clearTimeout(cekam); cekam = setTimeout(prepocti, 40); };
    const poVstupu = e => {
      if (!e || (e.inputType !== 'insertParagraph' && e.inputType !== 'insertLineBreak')) return;
      const el = editor();
      if (el && e.target && el.contains(e.target)) sundejZvyrazneniZPrazdnehoRadku(el);
    };
    document.addEventListener('input', poVstupu, true);
    document.addEventListener('selectionchange', naplanuj);
    window.addEventListener('scroll', naplanuj, true);
    window.addEventListener('resize', naplanuj);
    return () => {
      document.removeEventListener('input', poVstupu, true);
      clearTimeout(cekam);
      document.removeEventListener('selectionchange', naplanuj);
      window.removeEventListener('scroll', naplanuj, true);
      window.removeEventListener('resize', naplanuj);
    };
  }, []);
  // Bublina se umístí až po vykreslení, kdy je známá její šířka: nad výběr, na dotykových
  // zařízeních pod něj (nahoře má systém vlastní nabídku Kopírovat / Vložit).
  useEffect(() => {
    const b = bubRef.current;
    if (!b || !vyber) return;
    const w = b.offsetWidth, h = b.offsetHeight, sirka = window.innerWidth || 1024;
    const dotyk = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    let top = vyber.top - h - 10;
    if (dotyk || top < 64) top = vyber.bottom + 12;
    b.style.left = Math.max(8, Math.min(vyber.x - w / 2, sirka - w - 8)) + 'px';
    b.style.top = top + 'px';
    b.style.visibility = 'visible';
  });
  if (typeof ReactDOM === 'undefined' || !ReactDOM.createPortal || !document.body) return null;
  const deti = x => React.Children.toArray(x);
  const vlevo = radek ? radek.left - 44 : 0;
  const naOkraji = radek ? vlevo < 6 : false;   // úzký displej: vlevo není místo, tlačítko jde na pravý konec řádku
  return /*#__PURE__*/React.createElement(React.Fragment, null,
    vyber && React.Children.count(format) > 0 && ReactDOM.createPortal(/*#__PURE__*/React.createElement("div", { ref: bubRef, className: "pz-bublina", role: "toolbar", "aria-label": T("Formátování textu"), style: { visibility: 'hidden' } }, deti(format)), document.body),
    radek && !vyber && !(radek.tlumene && naOkraji) && ReactDOM.createPortal(/*#__PURE__*/React.createElement("div", {
        className: "pz-plus" + (otevreno ? " je-otevreno" : "") + (naOkraji ? " je-vpravo" : "") + (radek.tlumene ? " je-tlumene" : ""),
        style: naOkraji ? { left: 'auto', right: Math.max(8, (window.innerWidth || 0) - radek.right) + 'px', top: (radek.top + (radek.vyska - 32) / 2) + 'px' } : { left: vlevo + 'px', top: (radek.top + (radek.vyska - 32) / 2) + 'px' }
      },
      /*#__PURE__*/React.createElement("button", { type: "button", className: "pz-plus-btn", title: T("Vložit"), "aria-label": T("Vložit"), "aria-expanded": otevreno ? "true" : "false", onMouseDown: e => e.preventDefault(), onClick: () => setOtevreno(v => !v) },
        /*#__PURE__*/React.createElement("svg", { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M12 5v14M5 12h14" }))),
      otevreno && /*#__PURE__*/React.createElement("div", { className: "pz-nabidka", role: "menu", onClick: () => setOtevreno(false) }, deti(vlozit))
    ), document.body)
  );
}

/* ---------- me467: Přesouvání řádků (jen počítač s myší) ----------
   Při najetí myší na řádek se vlevo, ještě před sloupcem „+", objeví úchyt se šesti tečkami.
   Za něj jde řádek chytit a přetáhnout jinam, kam spadne, ukazuje tenká čára.
   Řádek je cokoli, co je v textu samostatný blok (odstavec, nadpis, fotka, karta odkazu,
   oddělovač, celý seznam). Odrážka se přesouvá jen v rámci svého seznamu.
   Alt + ↑ / ↓ posune řádek s kurzorem o jeden nahoru nebo dolů.
   Ctrl/Cmd + Z vrátí poslední přesun (prohlížeč to sám neumí), dokud se mezitím nepsalo.
   Na telefonu a dotykových displejích se nic nezobrazuje. Používá ho editor záznamu i stránky. */
const PR_KLIC_TRIDA = 'pz-presouvany';
function prKontejner(ed) {
  // Text stránky bývá zabalený v jednom obalu: řádky jsou pak až uvnitř něj.
  let c = ed;
  while (c.children.length === 1 && /^(DIV|SECTION|ARTICLE)$/.test(c.firstElementChild.tagName) && c.firstElementChild.children.length > 1
    && !(Array.from(c.childNodes).some(n => n.nodeType === 3 && n.textContent.trim()))) c = c.firstElementChild;
  return c;
}
function prJeMimo(el) { return !el || el.nodeType !== 1 || el.classList.contains('pz-ne'); }
/* me469: Holý text přímo v editoru (prohlížeč tak ukládá první napsaný řádek, další už balí
   do <div>) je taky řádek. Dokud se nepřesouvá, je to jen „běh" uzlů; při chycení se zabalí. */
const PR_RADKOVE = /^(P|DIV|H1|H2|H3|H4|H5|H6|UL|OL|LI|PRE|FIGURE|BLOCKQUOTE|TABLE|HR|SECTION|ARTICLE)$/;
function prBehy(k) {
  const behy = [];
  let beh = [];
  const zavri = () => { if (beh.some(n => n.nodeType === 1 || (n.textContent || '').trim())) behy.push({ beh: beh }); beh = []; };
  for (const n of Array.from(k.childNodes)) {
    if (n.nodeType === 1 && PR_RADKOVE.test(n.tagName)) { zavri(); behy.push(n); continue; }
    if (n.nodeType !== 1 && n.nodeType !== 3) continue;
    beh.push(n);
    if (n.nodeType === 1 && n.tagName === 'BR') zavri();
  }
  zavri();
  return behy;
}
function prObdelnik(x) {
  if (x && x.beh) { const r = document.createRange(); r.setStartBefore(x.beh[0]); r.setEndAfter(x.beh[x.beh.length - 1]); return r.getBoundingClientRect(); }
  return x.getBoundingClientRect();
}
/* Z běhu udělá skutečný řádek (<div>), výběr v něm zůstane na místě. */
function prPevny(ed, x) {
  if (!x || !x.beh) return x;
  if (!x.beh[0].parentNode) return null;
  const s = window.getSelection ? window.getSelection() : null;
  const rg = s && s.rangeCount ? s.getRangeAt(0) : null;
  // uzly si pamatujeme přímo: text se jen přestěhuje do obalu, sám zůstává stejný
  const ul = rg && ed.contains(rg.startContainer) ? { a: rg.startContainer, ao: rg.startOffset, b: rg.endContainer, bo: rg.endOffset } : null;
  const d = document.createElement('div');
  x.beh[0].parentNode.insertBefore(d, x.beh[0]);
  const posl = x.beh[x.beh.length - 1];
  x.beh.forEach(n => { if (!(n === posl && n.nodeType === 1 && n.tagName === 'BR' && x.beh.length > 1)) d.appendChild(n); else n.parentNode.removeChild(n); });
  if (!d.firstChild) d.appendChild(document.createElement('br'));
  if (ul) {
    try {
      const mimo = u => u === ed || u === d.parentNode;   // výběr stál mezi uzly kontejneru
      const a = mimo(ul.a) ? d : ul.a, b = mimo(ul.b) ? d : ul.b;
      const n = document.createRange();
      n.setStart(a, a === d ? 0 : ul.ao); n.setEnd(b, b === d ? 0 : ul.bo);
      s.removeAllRanges(); s.addRange(n);
    } catch (er) {}
  }
  return d;
}
/* Řádek (a jeho rodič) pod svislou polohou y, nebo null. */
/* me508: řádek bez textu a bez fotky, karty či čáry (i běh volného textu, třeba jen <br>) */
function jeRadekBezObsahu(radek) {
  if (!radek) return false;
  const uzly = radek.beh || [radek];
  return uzly.every(n => !String(n.textContent || '').replace(/[\s\u200b\u00a0\ufeff]/g, '')
    && !(n.nodeType === 1 && (n.matches('hr, ' + BLOK_MEDIA) || n.querySelector('hr, ' + BLOK_MEDIA))));
}
function prRadekNaY(ed, y) {
  const najdi = (rodic, jenLi, horni) => {
    const deti = horni ? prBehy(rodic).filter(d => d.beh || !prJeMimo(d)) : Array.from(rodic.children).filter(d => !prJeMimo(d) && (!jenLi || d.tagName === 'LI'));
    if (!deti.length) return null;
    let nej = null, vzd = Infinity;
    for (const d of deti) {
      const b = prObdelnik(d);
      if (!b.height) continue;
      const v = y < b.top ? b.top - y : y > b.bottom ? y - b.bottom : 0;
      if (v < vzd) { vzd = v; nej = d; }
      if (v === 0) break;
    }
    if (!nej) return null;
    if (nej.beh) return nej;
    if (/^(UL|OL)$/.test(nej.tagName)) {
      const li = najdi(nej, true);
      if (li) return li;
    }
    if (nej.tagName === 'LI') {
      const vnoreny = Array.from(nej.children).find(d => /^(UL|OL)$/.test(d.tagName));
      if (vnoreny) { const b = vnoreny.getBoundingClientRect(); if (y >= b.top && y <= b.bottom) { const li = najdi(vnoreny, true); if (li) return li; } }
    }
    return nej;
  };
  return najdi(prKontejner(ed), false, true);
}
/* Řádek, ve kterém stojí kurzor. */
function prRadekSKurzorem(ed) {
  const s = window.getSelection ? window.getSelection() : null;
  if (!s || !s.rangeCount) return null;
  let u = s.getRangeAt(0).startContainer;
  if (!ed.contains(u)) return null;
  if (u === ed) { const k = prKontejner(ed); return k.children[Math.min(s.getRangeAt(0).startOffset, k.children.length - 1)] || null; }
  if (u.nodeType !== 1) u = u.parentNode;
  const li = u.closest ? u.closest('li') : null;
  if (li && ed.contains(li)) return li;
  const k = prKontejner(ed);
  let v = s.getRangeAt(0).startContainer;
  while (v && v.parentNode !== k) { if (v === ed) return null; v = v.parentNode; }
  if (!v) return null;
  if (v.nodeType === 1 && PR_RADKOVE.test(v.tagName)) return v;
  const beh = prBehy(k).find(x => x.beh && x.beh.indexOf(v) !== -1);
  return beh ? prPevny(ed, beh) : null;
}
/* Výběr uložený jako cesta uvnitř řádku, aby přežil přesun uzlu. */
function prCesta(koren, uzel) {
  const c = [];
  while (uzel && uzel !== koren) { const p = uzel.parentNode; if (!p) return null; c.unshift(Array.prototype.indexOf.call(p.childNodes, uzel)); uzel = p; }
  return uzel === koren ? c : null;
}
function prUzel(koren, cesta) { let u = koren; for (const i of cesta) { if (!u || !u.childNodes[i]) return null; u = u.childNodes[i]; } return u; }
function PresouvaniRadku({ editor, zmena }) {
  const [uchop, setUchop] = useState(null);   // { top, left } úchytu u řádku pod myší
  const radekRef = useRef(null);
  const tahneRef = useRef(false);
  const zpetRef = useRef([]);                 // přesuny, které jde vrátit Ctrl/Cmd + Z
  const vlastniZmenaRef = useRef(false);
  const tahniRef = useRef(null);
  const muze = () => { try { return window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 640px)').matches; } catch (e) { return false; } };
  const ohlas = () => { vlastniZmenaRef.current = true; try { if (zmena) zmena(); } finally { vlastniZmenaRef.current = false; } };
  const presun = (radek, rodic, pred) => {
    if (!radek || !rodic || pred === radek || radek.nextSibling === pred && radek.parentNode === rodic) return false;
    zpetRef.current.push({ radek, rodic: radek.parentNode, pred: radek.nextSibling });
    if (zpetRef.current.length > 30) zpetRef.current.shift();
    rodic.insertBefore(radek, pred);
    return true;
  };
  const poloha = radek => {
    const ed = editor();
    if (!ed || !radek || !(radek.beh ? radek.beh[0].parentNode && ed.contains(radek.beh[0]) : ed.contains(radek))) return null;
    const e = ed.getBoundingClientRect(), st = getComputedStyle(ed);
    // me480: úchyt stojí v mezeře mezi „+" (32 px, končí 12 px před textem) a textem, takže
    // „+" zůstává vidět a klikatelné na každém řádku (dřív úchyt „+" na řádku s kurzorem nahradil)
    const left = e.left + (parseFloat(st.paddingLeft) || 0) - 12;
    if (left < 4) return null;
    // me507: prázdný řádek nemá co přesouvat, úchyt se neukáže a „+" má kolem sebe volno
    if (jeRadekBezObsahu(radek)) return null;
    const b = prObdelnik(radek);
    const rs = getComputedStyle(radek.beh ? prKontejner(ed) : radek);
    let lh = parseFloat(rs.lineHeight); if (!lh) lh = (parseFloat(rs.fontSize) || 16) * 1.6;
    const prvni = !radek.beh && (/^(UL|OL|TABLE|FIGURE|HR)$/.test(radek.tagName) || radek.querySelector(BLOK_MEDIA)) ? 28 : lh;
    const vyska = Math.min(b.height || 28, prvni);
    if (b.bottom < e.top - 2 || b.top > e.bottom + 2) return null;
    return { top: b.top + (radek.tagName === 'HR' ? (b.height - 28) / 2 : (vyska - 28) / 2), left };
  };
  useEffect(() => {
    let snimek = 0, posledniY = 0, posledniX = 0;
    const ukaz = () => {
      snimek = 0;
      if (tahneRef.current) return;
      const ed = editor();
      if (!ed || !muze() || !ed.isConnected) { radekRef.current = null; setUchop(null); return; }
      const e = ed.getBoundingClientRect(), st = getComputedStyle(ed);
      const vlevo = e.left + (parseFloat(st.paddingLeft) || 0) - 50;
      if (posledniX < vlevo || posledniX > e.right || posledniY < e.top || posledniY > e.bottom) { radekRef.current = null; setUchop(null); return; }
      let r = prRadekNaY(ed, posledniY);
      if (r && (jeRadekBezObsahu(r) || (!r.beh && jeRadekPrazdny(r)))) r = null;   // prázdný řádek nemá smysl přesouvat, patří mu „+"
      radekRef.current = r;
      setUchop(r ? poloha(r) : null);
    };
    const pohyb = ev => { posledniX = ev.clientX; posledniY = ev.clientY; if (!snimek) snimek = requestAnimationFrame(ukaz); };
    const schovej = () => { if (!tahneRef.current) { radekRef.current = null; setUchop(null); } };
    const klavesa = ev => {
      const ed = editor();
      if (!ed || !ev.target || !ed.contains(ev.target)) return;
      // Ctrl/Cmd + Z vrátí poslední přesun
      if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && !ev.altKey && (ev.key === 'z' || ev.key === 'Z') && zpetRef.current.length) {
        ev.preventDefault();
        const z = zpetRef.current.pop();
        if (z.radek.isConnected && z.rodic.isConnected) {
          z.rodic.insertBefore(z.radek, z.pred && z.pred.parentNode === z.rodic ? z.pred : null);
          ohlas();
        }
        return;
      }
      if (ev.altKey && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey && (ev.key === 'ArrowUp' || ev.key === 'ArrowDown')) {
        const r = prRadekSKurzorem(ed);
        if (!r) return;
        const nahoru = ev.key === 'ArrowUp';
        let soused = nahoru ? r.previousElementSibling : r.nextElementSibling;
        while (soused && prJeMimo(soused)) soused = nahoru ? soused.previousElementSibling : soused.nextElementSibling;
        ev.preventDefault();
        if (!soused) return;
        const s = window.getSelection(), rg = s.rangeCount ? s.getRangeAt(0) : null;
        const ul = rg ? { a: prCesta(r, rg.startContainer), ao: rg.startOffset, b: prCesta(r, rg.endContainer), bo: rg.endOffset } : null;
        if (!presun(r, r.parentNode, nahoru ? soused : soused.nextSibling)) return;
        if (ul && ul.a && ul.b) {
          const a = prUzel(r, ul.a), b = prUzel(r, ul.b);
          if (a && b) { try { const n = document.createRange(); n.setStart(a, ul.ao); n.setEnd(b, ul.bo); s.removeAllRanges(); s.addRange(n); } catch (er) {} }
        }
        try { r.scrollIntoView({ block: 'nearest' }); } catch (er) {}
        schovej();
        ohlas();
        return;
      }
      if (!ev.altKey && !ev.ctrlKey && !ev.metaKey) schovej();   // při psaní úchyt nepřekáží
    };
    const vstup = ev => { const ed = editor(); if (!vlastniZmenaRef.current && ed && ev.target && ed.contains(ev.target)) zpetRef.current = []; };
    document.addEventListener('mousemove', pohyb, true);
    document.addEventListener('keydown', klavesa, true);
    document.addEventListener('input', vstup, true);
    window.addEventListener('scroll', schovej, true);
    window.addEventListener('resize', schovej);
    return () => {
      if (snimek) cancelAnimationFrame(snimek);
      document.removeEventListener('mousemove', pohyb, true);
      document.removeEventListener('keydown', klavesa, true);
      document.removeEventListener('input', vstup, true);
      window.removeEventListener('scroll', schovej, true);
      window.removeEventListener('resize', schovej);
    };
  }, []);
  const zacni = ev => {
    if (ev.button !== undefined && ev.button !== 0) return;
    const ed = editor();
    ev.preventDefault();
    const radek = prPevny(ed, radekRef.current);
    if (!ed || !radek || !ed.contains(radek)) return;
    radekRef.current = radek;
    tahni(radek, ev.clientY, ev.pointerId, ev.currentTarget);
  };
  /* me470: Tažení za úchyt. Řádek jede přímo s myší a ostatní řádky mu plynule uhýbají,
     takže je vidět, kam spadne. Do textu se nic nezapíše, dokud se řádek nepustí: posuny
     jsou jen dočasné transformace a původní atribut style se pak vrátí přesně, jak byl. */
  const tahni = (radek, y0, idUk, uchopEl) => {
    const ed = editor();
    if (!ed || !radek) return;
    let zacato = false, y = y0, snimek = 0, rolovani = 0, cilIdx = -1;
    try { if (idUk !== undefined && uchopEl) uchopEl.setPointerCapture(idUk); } catch (er) {}
    // kde se roluje: okno záznamu, nebo celá stránka
    let rol = ed.parentElement;
    while (rol && rol !== document.body) { const o = getComputedStyle(rol).overflowY; if ((o === 'auto' || o === 'scroll') && rol.scrollHeight > rol.clientHeight + 2) break; rol = rol.parentElement; }
    if (!rol || rol === document.body) rol = null;
    const posun = () => rol ? rol.scrollTop : (window.scrollY || window.pageYOffset || 0);
    const rodic = radek.parentNode;
    const jeLi = radek.tagName === 'LI';
    const vse = Array.from(rodic.children).filter(d => d === radek || (!prJeMimo(d) && (!jeLi || d.tagName === 'LI')));
    const ostatni = vse.filter(d => d !== radek);
    const p0 = posun();
    // polohy v souřadnicích obsahu (nezávisle na rolování)
    const mira = new Map(vse.map(d => { const b = d.getBoundingClientRect(); return [d, { top: b.top + p0, bottom: b.bottom + p0, stred: (b.top + b.bottom) / 2 + p0 }]; }));
    const puvodniIdx = vse.indexOf(radek);
    const mr = mira.get(radek);
    const dalsi = vse[puvodniIdx + 1], predchozi = vse[puvodniIdx - 1];
    // o kolik se ostatní posunou: výška řádku i s mezerou k sousedovi
    const krok = dalsi ? mira.get(dalsi).top - mr.top : predchozi ? mr.bottom - mira.get(predchozi).bottom : (mr.bottom - mr.top);
    const styly = new Map(vse.map(d => [d, d.getAttribute('style')]));
    const vratStyly = () => styly.forEach((st, d) => { if (st === null) d.removeAttribute('style'); else d.setAttribute('style', st); });
    const ukazPolohu = () => {
      const yc = y + posun();
      // nové místo = kolik ostatních řádků má střed nad kurzorem
      let t = 0;
      for (const d of ostatni) if (mira.get(d).stred < yc) t++;
      radek.style.transform = 'translateY(' + Math.round(yc - (y0 + p0)) + 'px)';
      if (t === cilIdx) return;
      cilIdx = t;
      ostatni.forEach((d, j) => {
        const oi = vse.indexOf(d);
        let dy = 0;
        if (oi > puvodniIdx && j < t) dy = -krok;
        else if (oi < puvodniIdx && j >= t) dy = krok;
        d.style.transform = dy ? 'translateY(' + dy + 'px)' : '';
      });
    };
    const krokSnimku = () => {
      snimek = 0;
      if (!zacato) return;
      // u horního a dolního okraje se samo roluje
      const ram = rol ? rol.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
      const okraj = 56;
      let d = 0;
      if (y < ram.top + okraj) d = -Math.ceil((ram.top + okraj - y) / 4);
      else if (y > ram.bottom - okraj) d = Math.ceil((y - (ram.bottom - okraj)) / 4);
      if (d) { if (rol) rol.scrollTop += d; else window.scrollBy(0, d); }
      ukazPolohu();
      if (d) rolovani = requestAnimationFrame(krokSnimku); else rolovani = 0;
    };
    const zvedni = () => {
      zacato = true; tahneRef.current = true;
      document.documentElement.classList.add('pz-tahani');
      radek.classList.add(PR_KLIC_TRIDA);
      ostatni.forEach(d => { d.style.transition = 'transform .16s cubic-bezier(.2,.7,.3,1)'; });
      radek.style.position = 'relative'; radek.style.zIndex = '2';
      setUchop(null);
    };
    const pohyb = e2 => {
      y = e2.clientY;
      if (!zacato) {
        if (Math.abs(y - y0) < 4) return;
        zvedni();
      }
      if (!snimek && !rolovani) snimek = requestAnimationFrame(krokSnimku);
    };
    const konec = (e2, zrusit) => {
      window.removeEventListener('pointermove', pohyb);
      window.removeEventListener('pointerup', pustil);
      window.removeEventListener('pointercancel', zrus);
      window.removeEventListener('keydown', esc, true);
      if (snimek) cancelAnimationFrame(snimek);
      if (rolovani) cancelAnimationFrame(rolovani);
      try { if (idUk !== undefined && uchopEl && uchopEl.hasPointerCapture && uchopEl.hasPointerCapture(idUk)) uchopEl.releasePointerCapture(idUk); } catch (er) {}
      document.documentElement.classList.remove('pz-tahani');
      tahneRef.current = false;
      if (!zacato) { setUchop(poloha(radek)); return; }
      // kde řádek vizuálně je těsně před puštěním (kvůli doběhnutí na místo)
      const pred0 = radek.getBoundingClientRect().top;
      vratStyly();
      radek.classList.remove(PR_KLIC_TRIDA);
      if (!radek.getAttribute('class')) radek.removeAttribute('class');
      let presunuto = false;
      if (!zrusit && cilIdx >= 0) {
        const ref = ostatni[cilIdx] || null;
        presunuto = presun(radek, rodic, ref ? ref : (ostatni.length ? ostatni[ostatni.length - 1].nextSibling : null));
      }
      // řádek plynule dojede z místa, kde byl pod myší, na své nové místo
      const po = radek.getBoundingClientRect().top;
      const rozdil = pred0 - po;
      const hotovo = () => { vratStyly(); if (presunuto) ohlas(); setUchop(poloha(radek)); };
      if (Math.abs(rozdil) > 1 && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
        radek.style.transition = 'none';
        radek.style.transform = 'translateY(' + Math.round(rozdil) + 'px)';
        radek.getBoundingClientRect();
        radek.style.transition = 'transform .14s cubic-bezier(.2,.7,.3,1)';
        radek.style.transform = '';
        setTimeout(hotovo, 150);
      } else hotovo();
    };
    const pustil = e2 => { if (zacato) { y = e2.clientY; ukazPolohu(); } konec(e2, false); };
    const zrus = e2 => konec(e2, true);
    const esc = e2 => { if (e2.key === 'Escape') { e2.preventDefault(); e2.stopPropagation(); konec(e2, true); } };
    window.addEventListener('pointermove', pohyb);
    window.addEventListener('pointerup', pustil);
    window.addEventListener('pointercancel', zrus);
    window.addEventListener('keydown', esc, true);
  };
  tahniRef.current = tahni;
  if (typeof ReactDOM === 'undefined' || !ReactDOM.createPortal || !document.body) return null;
  return /*#__PURE__*/React.createElement(React.Fragment, null,
    uchop && ReactDOM.createPortal(/*#__PURE__*/React.createElement("button", {
      type: "button", className: "pz-radek-uchop", tabIndex: -1,
      title: T("Táhni a přesuň řádek. Alt + ↑ / ↓ ho posune."), "aria-label": T("Přesunout řádek"),
      style: { left: uchop.left + 'px', top: uchop.top + 'px' },
      onPointerDown: zacni, onMouseDown: e => e.preventDefault(), onClick: e => e.preventDefault()
    }, /*#__PURE__*/React.createElement("svg", { width: 10, height: 16, viewBox: "0 0 10 16", fill: "currentColor", "aria-hidden": "true" },
      [[2.5, 3], [7.5, 3], [2.5, 8], [7.5, 8], [2.5, 13], [7.5, 13]].map((b, i) => /*#__PURE__*/React.createElement("circle", { key: i, cx: b[0], cy: b[1], r: 1.4 })))), document.body)
  );
}

/* Telefon: řada kolekcí a řada štítků mají jen jeden řádek. Když se nevejdou, přibude vpravo
   kulaté tlačítko se šipkou, které řadu rozbalí. Na počítači je vnitřní obal „display: contents",
   takže se nic nemění. */
function useJeMobil() {
  const dotaz = '(max-width: 639px)';
  const [je, setJe] = useState(() => { try { return window.matchMedia(dotaz).matches; } catch (e) { return false; } });
  useEffect(() => {
    let mq; try { mq = window.matchMedia(dotaz); } catch (e) { return; }
    const zmena = () => setJe(mq.matches);
    zmena();
    if (mq.addEventListener) mq.addEventListener('change', zmena); else if (mq.addListener) mq.addListener(zmena);
    return () => { if (mq.removeEventListener) mq.removeEventListener('change', zmena); else if (mq.removeListener) mq.removeListener(zmena); };
  }, []);
  return je;
}
function useJednaRada(klic, popisek) {
  const ref = useRef(null);
  const [pretika, setPretika] = useState(false);
  const [otevreno, setOtevreno] = useState(false);
  const [skryto, setSkryto] = useState(0);   // kolik položek se do sbalené řady nevešlo
  const [posuv, setPosuv] = useState('');     // řada posouvaná prstem: kde ještě něco je ('l', 'p', 'lp')
  useEffect(() => {
    const zmer = () => {
      const el = ref.current; if (!el) return;
      let styl; try { styl = getComputedStyle(el); } catch (e) { return; }
      if (styl.display === 'contents') { setPretika(false); setPosuv(''); return; }
      const sirsi = el.scrollWidth > el.clientWidth + 4;
      setPosuv(sirsi ? ((el.scrollLeft > 4 ? 'l' : '') + (el.scrollLeft + el.clientWidth < el.scrollWidth - 4 ? 'p' : '')) : '');
      if (el.classList.contains('otevreno')) return;
      setPretika(el.scrollHeight > el.clientHeight + 4);
      const dno = el.getBoundingClientRect().bottom;
      setSkryto(Array.from(el.querySelectorAll('.mym-colchip, .mym-tagbtn')).filter(c => c.getBoundingClientRect().top >= dno - 1).length);
    };
    zmer();
    const t = setTimeout(zmer, 500);   // po načtení písma se šířky štítků ještě pohnou
    window.addEventListener('resize', zmer);
    const el0 = ref.current;
    if (el0) el0.addEventListener('scroll', zmer, { passive: true });
    return () => { clearTimeout(t); window.removeEventListener('resize', zmer); if (el0) el0.removeEventListener('scroll', zmer); };
  }, [klic, otevreno]);
  const tlacitko = pretika ? /*#__PURE__*/React.createElement("button", {
    type: "button", className: "mym-rada1-vic", "aria-expanded": otevreno ? "true" : "false",
    title: otevreno ? T("Sbalit") : popisek, "aria-label": otevreno ? T("Sbalit") : popisek,
    onClick: () => setOtevreno(v => !v)
  }, otevreno ? T("méně") : (skryto > 0 ? '+' + skryto : '+')) : null;
  return { ref, tlacitko, vnejsi: " mym-rada1" + (pretika ? " pretika" : "") + (otevreno ? " otevreno" : ""), vnitrni: "mym-rada1-in" + (otevreno ? " otevreno" : "") + (posuv ? " posuv-" + posuv : "") };
}
// me566: first steps for the owner of a new journal. Shown above the posts until everything
// is done or the owner hides it. Done states and actions come from app.js (prvniKroky).
// me624: bledé ukázkové karty v prázdné zdi (jen majitel, nic se neukládá, zmizí s prvním příspěvkem)
function UkazkyZdi() {
  const h = React.createElement;
  const obrazek = h("svg", { viewBox: "0 0 160 110", width: "100%", height: "100%", preserveAspectRatio: "xMidYMid slice", "aria-hidden": "true" },
    h("rect", { width: 160, height: 110, fill: "#efe6d6" }),
    h("circle", { cx: 118, cy: 32, r: 12, fill: "#f6efe2" }),
    h("path", { d: "M0 92 L38 58 L64 80 L98 46 L160 98 L160 110 L0 110 Z", fill: "#e2d5bf" }),
    h("path", { d: "M0 110 L0 98 L44 76 L86 100 L120 84 L160 104 L160 110 Z", fill: "#d8c8ad" }));
  return h("section", { className: "uk-zed", "aria-label": T("Ukázka, jak může deník vypadat") },
    h("p", { className: "uk-popis" }, T("jak to může vypadat")),
    h("div", { className: "uk-karty", "aria-hidden": "true" },
      h("div", { className: "uk-karta uk-foto" }, h("div", { className: "uk-obr" }, obrazek), h("p", null, T("Ráno nad městem."))),
      h("div", { className: "uk-karta" }, h("p", { className: "uk-nadpis" }, T("První sníh")), h("p", null, T("Ulice úplně ztichla. Šel jsem pomalu domů a nikam nespěchal."))),
      h("div", { className: "uk-karta uk-odkaz" }, h("p", { className: "uk-domena" }, "example.com"), h("p", { className: "uk-nadpis" }, T("Článek, který stojí za přečtení")), h("p", null, T("Odkaz s krátkou poznámkou, proč ho sem dávám.")))));
}

// me780: no frame, no circles to tick: the places of a journal as links with one sentence, in the width of the quick row.
// A place that already holds something leaves the list; Hide takes the whole welcome away for good, the samples too.
function PrvniKroky({ mista, onZavri }) {
  const h = React.createElement;
  return h("section", { className: "pk", "aria-label": T("První kroky") },
    h("p", { className: "pk-nadpis" }, DENIK ? T("Vítej, ") + DENIK + "." : T("Vítej.")),
    h("p", { className: "pk-pod" }, T("Na začátek stačí řádek nahoře. Až budeš chtít, má tvůj deník ještě pár míst.")),
    h("ul", { className: "pk-seznam" }, mista.map(m => h("li", { key: m.id },
      h("button", { type: "button", className: "pk-misto", onClick: m.akce }, m.nazev),
      h("p", null, m.popis)))),
    h("p", { className: "pk-pata" },
      h("span", null, T("vidíš to jen ty")),
      h("button", { type: "button", className: "pk-zavri", onClick: onZavri, "aria-label": T("Skrýt uvítání") }, T("Skrýt")))
  );
}
// me751: a photo picked in the quick row, when the journal has a published Now with room: For now or Wall.
// Two words in place of the row; a note, a link and the editor never ask.
function VolbaFotky({ soubor, onNow, onZed, onKonec }) {
  const h = React.createElement;
  const [stav, setStav] = useState('volba'); // volba | nahrava | hotovo
  const [nahled, setNahled] = useState('');
  const vratRef = useRef(null);
  const zije = useRef(true);
  useEffect(() => {
    zije.current = true;
    let u = ''; try { u = URL.createObjectURL(soubor); setNahled(u); } catch (e) {}
    return () => { zije.current = false; if (u) URL.revokeObjectURL(u); };
  }, [soubor]);
  useEffect(() => { if (stav !== 'hotovo') return; const t = setTimeout(onKonec, 6000); return () => clearTimeout(t); }, [stav]);
  // the upload itself says why it failed (a message over the page), here the row only comes back
  const naNow = () => { setStav('nahrava'); Promise.resolve(onNow(soubor)).then(v => { vratRef.current = v; if (zije.current) setStav('hotovo'); }, () => { if (zije.current) onKonec(); }); };
  return h("div", { className: "cap cap-volba" },
    nahled && h("img", { className: "cap-nahled", src: nahled, alt: "" }),
    h("span", { className: "cap-slovo", role: "status" }, stav === 'nahrava' ? T("Nahrávám fotku…") : stav === 'hotovo' ? T("7 dní na Now") : ''),
    stav === 'volba' && h(React.Fragment, null,
      h("button", { type: "button", className: "cap-kam", title: T("Na stránku Now na 7 dní"), onClick: naNow }, T("Na teď")),
      h("button", { type: "button", className: "cap-kam", title: T("Příspěvek na zeď"), onClick: () => { onKonec(); onZed(soubor); } }, T("Na zeď")),
      h("button", { type: "button", className: "cap-zrus", title: T("Zrušit"), "aria-label": T("Zrušit"), onClick: onKonec },
        h("svg", { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", "aria-hidden": "true" }, h("path", { d: "M6 6l12 12M18 6L6 18" })))),
    stav === 'hotovo' && h("button", { type: "button", className: "cap-kam", onClick: () => { const v = vratRef.current; onKonec(); if (v) v.vrat().catch(() => {}); } }, T("Vrátit zpět")));
}
function JournalPanel({
  otevritKos = false,
  onKosOtevren,
  kartyText = false,
  vyberDoFeedu = false,
  canEdit,
  user,
  onSignIn,
  onSignInPriprav,
  onSignOut,
  onAbout,
  menuStranky = [],
  onStranka,
  jazyk = 'cs',
  onJazyk,
  entries,
  onClose,
  onOpen,
  onNew,
  onCreate,
  onCreateLink,
  onFotkaNow = null,
  onDelete,
  onRestore,
  onPurge,
  onEmptyTrash,
  onRead,
  onPin,
  readerBusy,
  readerErr,
  onPrefs,
  onStranky,
  collections,
  setCollections,
  escDisabled,
  syncState,
  syncErr,
  recoveryCount,
  onRecover,
  credo,
  onSaveCredo,
  onMediaRatio,
  onOptimize,
  onBackup,
  prvniKroky = null
}) {
  const camRef = useRef(null);
  const galRef = useRef(null);
  const [fotkaKam, setFotkaKam] = useState(null); // me751: a picked photo waiting for For now / Wall
  const [undoId, setUndoId] = useState(null);
  const [showCtrls, setShowCtrls] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [zalozkaMenu, setZalozkaMenu] = useState('denik'); // me660: the menu on the phone always opens on Journal
  // nabídka tří teček se zavře klikem mimo ni a klávesou Esc
  useEffect(() => {
    if (!showMobileMenu) return;
    const mimo = e => { const t = e.target; if (t && t.closest && (t.closest('.mym-mobile-menu-pop') || t.closest('.mym-mobile-menu-btn'))) return; setShowMobileMenu(false); };
    const esc = e => { if (e.key === 'Escape') setShowMobileMenu(false); };
    document.addEventListener('pointerdown', mimo); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', mimo); document.removeEventListener('keydown', esc); };
  }, [showMobileMenu]);
  // Na telefonu se knihovna přihlašování začne stahovat už při otevření nabídky,
  // aby se přihlašovací okno po klepnutí otevřelo hned (a prohlížeč ho nezablokoval).
  // Nabídka se zavře klepnutím kamkoli mimo ni a klávesou Esc. Dřív šla zavřít
  // jen druhým klepnutím na tři tečky nebo výběrem položky.
  useEffect(() => {
    if (!showMobileMenu) return;
    const ven = e => {
      const t = e.target;
      if (t && t.closest && t.closest('.mym-mobile-menu-pop, .mym-mobile-menu-btn')) return;
      setShowMobileMenu(false);
    };
    const esc = e => { if (e.key === 'Escape') setShowMobileMenu(false); };
    document.addEventListener('pointerdown', ven);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', ven);
      document.removeEventListener('keydown', esc);
    };
  }, [showMobileMenu]);
  const [showTrash, setShowTrash] = useState(false);
  // me521: koš otevřený z menu (≡) na jiné stránce deníku
  useEffect(() => { if (otevritKos && canEdit) { setShowTrash(true); onKosOtevren && onKosOtevren(); } }, [otevritKos, canEdit]);
  const [editCredo, setEditCredo] = useState(false);
  const [credoBuf, setCredoBuf] = useState('');
  const [purgeId, setPurgeId] = useState(null); // řádek čekající na potvrzení trvalého smazání
  const [emptyConfirm, setEmptyConfirm] = useState(false); // potvrzení vysypání koše
  const [tagsExpanded, setTagsExpanded] = useState(false);
  const [activeCol, setActiveCol] = useState(_galPamet.activeCol); // id aktivní kolekce (filtr)
  const [selMode, setSelMode] = useState(false);    // režim výběru karet
  const [selNazev, setSelNazev] = useState(null);   // název nové kolekce z výběru: null = zavřeno
  // me705: icon of the new collection, chosen beside its name (empty = the folder)
  const [selIkona, setSelIkona] = useState('');
  const [selIkonaVyber, setSelIkonaVyber] = useState(false);
  const selNazevRef = useRef(null);
  useEffect(() => { if (selNazev === null) { setSelIkona(''); setSelIkonaVyber(false); } }, [selNazev === null]);
  useEffect(() => { if (!selMode) setSelNazev(null); }, [selMode]);
  const [selIds, setSelIds] = useState([]);          // vybrané záznamy
  const [manageCol, setManageCol] = useState(false); // správa kolekcí (mazání)
  const [colMenu, setColMenu] = useState(false);     // rozbalené „Přidat do…"
  // me152: krátká hláška po přidání vybraných příspěvků do kolekce
  const [selHlaska, setSelHlaska] = useState('');
  const selHlaskaCas = useRef(0);
  const ukazSelHlasku = t => { setSelHlaska(t); clearTimeout(selHlaskaCas.current); selHlaskaCas.current = setTimeout(() => setSelHlaska(''), 2800); };
  const [colActionMenu, setColActionMenu] = useState(false); // ⋯ menu otevřené kolekce
  const [colCreateMenu, setColCreateMenu] = useState(false); // ＋ menu nové kolekce
  const closeTrash = () => { setShowTrash(false); setPurgeId(null); setEmptyConfirm(false); };
  const [quick, setQuick] = useState('');
  const undoTimer = useRef(null);
  const doDelete = id => {
    onDelete(id);
    setUndoId(id);
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => setUndoId(null), 5000);
  };
  const doUndo = () => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    if (undoId) onRestore(undoId);
    setUndoId(null);
  };
  const _looksUrl = t => /^https?:\/\/\S+$/i.test(t) || /^(www\.)?[\w-]+(\.[\w-]{2,})+(\/\S*)?$/i.test(t);
  const submitQuick = () => {
    const t = quick.trim();
    if (!t) return;
    // vložený <iframe> (mapa/trasa) → vytáhni z něj odkaz a vytvoř náhled
    const ifr = t.match(/<iframe[^>]*\ssrc=["']([^"']+)["']/i);
    if (ifr && /mapy\.(cz|com)/i.test(ifr[1])) {
      onCreateLink(ifr[1]);
    } else if (_looksUrl(t)) {
      onCreateLink(t);
    } else {
      // rychlá poznámka → text jde do názvu záznamu; další řádky (pokud jsou) do obsahu
      const lines = t.split(/\n/);
      const title = lines[0].trim();
      const rest = lines.slice(1).join('\n').trim();
      const notesHtml = rest ? rest.split(/\n/).map(line => '<div>' + line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</div>').join('') : '';
      onCreate(notesHtml, true, title); // me613: koncept, otevře se v editoru
    }
    setQuick('');
  };
  // Otevře celý editor: s rozepsaným textem jako názvem, jinak prázdný záznam. Odkaz se uloží jako karta s náhledem.
  const openEditor = () => {
    const t = quick.trim();
    if (!t) { onNew(); return; }
    if (/<iframe/i.test(t) || _looksUrl(t)) { submitQuick(); return; }
    const lines = t.split(/\n/);
    const rest = lines.slice(1).join('\n').trim();
    const notesHtml = rest ? rest.split(/\n/).map(line => '<div>' + line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</div>').join('') : '';
    setQuick('');
    onCreate(notesHtml, true, lines[0].trim());
  };
  const _addImg = file => {
    // me84: fotka přidaná z galerie nebo foťáku je rovnou náhledovým obrázkem záznamu.
    // (Kdyby nahrání vrátilo něco jiného než běžnou adresu, zůstane po staru v textu.)
    if (file) uploadImageGetUrl(file, url => /^https:\/\//i.test(url || '')
      ? onCreate('', true, '', { cover: url })
      : onCreate('<div><img src="' + url + '"></div>', true)); // me613: koncept, otevře se v editoru
  };
  const vybranaFotka = f => { if (f && onFotkaNow) setFotkaKam(f); else _addImg(f); };
  const onPickCam = ev => {
    const f = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    vybranaFotka(f);
  };
  const onPickGal = ev => {
    const f = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    vybranaFotka(f);
  };
  useEffect(() => {
    if (escDisabled) return; // otevřený detail záznamu má přednost
    const onKey = e => {
      if (e.key === 'Escape') { if (showTrash) closeTrash();else onClose(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [escDisabled, showTrash]);
  const [ftags, setFtags] = useState(_galPamet.ftags);
  // me308: štítek z detailu příspěvku platí pro celý deník (dřív zůstala zapnutá kolekce, ve které štítek nemusel být → prázdná zeď)
  useEffect(() => { try { if (window.__galPendingTag) { setFtags([window.__galPendingTag]); setActiveCol(null); window.__galPendingTag = null; } } catch (e) {} }, []);
  const [q, setQ] = useState(_galPamet.q);
  const [sortAsc, setSortAsc] = useState(_galPamet.sortAsc);
  const [shuffleN, setShuffleN] = useState(_galPamet.shuffleN);
  // Nevytvářej při startu stovky karet najednou. Další várky se přidávají tlačítkem pod mřížkou.
  const PAGE_SIZE = 24;
  const [limit, setLimit] = useState(_galPamet.limit || PAGE_SIZE);
  const searchRef = useRef(null);
  const searchRefTop = useRef(null);
  useEffect(() => {
    const onSlash = ev => {
      if (ev.key !== '/' || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const a = document.activeElement;
      if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable)) return;
      ev.preventDefault();
      // ať funguje ať je viditelná horní (desktop) nebo hlavní (mobil) verze hledání
      if (searchRefTop.current) searchRefTop.current.focus();
      if (searchRef.current) searchRef.current.focus();
    };
    document.addEventListener('keydown', onSlash);
    return () => document.removeEventListener('keydown', onSlash);
  }, []);
  const list = entries.filter(e => !e.deleted).slice().sort((a, b) => {
    if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1; // připnuté vždy nahoře
    const d = a.date > b.date ? -1 : a.date < b.date ? 1 : (b.createdAt || 0) - (a.createdAt || 0);
    return sortAsc ? -d : d;
  });
  // tagy: nabídka všech + filtr (záznam musí mít všechny vybrané)
  const _norm = s => (s || '').trim().toLowerCase();
  // kolekce (živá příslušnost) – počítáme brzo, aby mrak tagů ukazoval jen tagy z otevřené kolekce
  const cols = collections || [];
  const inCol = (e, c) => !!c && (c.excludeIds || []).indexOf(e.id) === -1 && ((c.entryIds || []).indexOf(e.id) !== -1 || (e.tags || []).some(t => (c.tags || []).some(ct => _norm(ct) === _norm(t))));
  const activeColObj = activeCol ? cols.find(c => c.id === activeCol) : null;
  // me569: posts in a collection marked "only on pages" stay out of the journal itself.
  // They show only inside that collection (for the owner) and in Posts blocks on pages.
  const skryteKol = cols.filter(c => c.jenStranky === true);
  const jenNaStrankach = e => skryteKol.some(c => inCol(e, c));
  // me703: a collection with no published post is left out of the row, for visitors and the owner alike.
  // The owner still sees it in Settings and in the + selection panel. The open collection stays until it is closed.
  const colsVRade = (canEdit ? cols : cols.filter(c => c.jenStranky !== true)).filter(c => c.id === activeCol || list.some(e => inCol(e, c)));
  const colBase = activeColObj ? list.filter(e => inCol(e, activeColObj)) : (skryteKol.length ? list.filter(e => !jenNaStrankach(e)) : list);
  // tagy: nabídka jen z aktuální základny (celý journal, nebo jen otevřená kolekce)
  const allTags = [];
  const tagCount = {};
  colBase.forEach(e => (e.tags || []).forEach(t => {
    if (!allTags.some(x => _norm(x) === _norm(t))) allTags.push(t);
    tagCount[_norm(t)] = (tagCount[_norm(t)] || 0) + 1;
  }));
  allTags.sort((a, b) => (tagCount[_norm(b)] || 0) - (tagCount[_norm(a)] || 0) || a.localeCompare(b, 'cs'));
  // me421: po kliknutí na # jen nejpoužívanější štítky (jsou seřazené podle počtu příspěvků), zbytek za tichým „+N“.
  // Zapnutý štítek je vidět vždy. Když by se schovaly jen tři a méně, ukážou se rovnou všechny.
  const jeMobil = useJeMobil();
  const TAG_LIMIT = jeMobil ? 12 : 24;
  const omezStitky = !tagsExpanded && allTags.length > TAG_LIMIT + 3;
  const visibleTags = omezStitky ? allTags.filter((t, i) => i < TAG_LIMIT || ftags.some(x => _norm(x) === _norm(t))) : allTags;
  const hiddenTagCount = allTags.length - visibleTags.length;
  const stitkyRozbalitelne = allTags.length > TAG_LIMIT + 3;
  const radaKol = useJednaRada(colsVRade.map(c => c.id + c.name + (c.emoji || '')).join('|') + '/' + (canEdit ? 1 : 0) + (selMode ? 1 : 0) + (list.length > 0 ? 1 : 0), T("Všechny kolekce"));
  const radaTag = useJednaRada(allTags.join('|') + '/' + ftags.join('|') + '/' + list.length, T("Všechny štítky"));
  // me323: na telefonu jsou zamíchání a štítky v řadě s kolekcemi: ⤨ vlevo, # vpravo (pevně), kolekce mezi nimi se posouvají.
  // Řada štítků se ukáže až po ťuknutí na # (nebo když je štítek zapnutý). Dřív měl telefon vlastní řádek se zamícháním
  // a „+“, které nic neotevřelo (štítky byly na telefonu schované).
  const [mobilStitky, setMobilStitky] = useState(false);
  // me330: stejně i na počítači: jedna řada kolekcí s ⤨ a # na krajích, štítky až po kliknutí na #
  const krajStitky = allTags.length > 0;
  // me596: shuffle only when the row is there anyway (collections or tags). On its own it stood alone at the edge.
  const krajZamichat = list.length > 1 && !VYPIS_JEN_TEXT && (colsVRade.length > 0 || krajStitky || (canEdit && selMode));
  const toggleTag = t => setFtags(f => f.some(x => _norm(x) === _norm(t)) ? f.filter(x => _norm(x) !== _norm(t)) : [...f, t]);
  // me308: zapnutý štítek, který v otevřené kolekci není, se vypne. Jinak filtr nenašel nic („Nothing matches“)
  // a štítek v řádku nebyl vidět, protože řádek ukazuje jen štítky z kolekce.
  const _klicStitku = allTags.map(_norm).join('|');
  useEffect(() => {
    if (!list.length || !ftags.length) return;
    const zustane = ftags.filter(t => allTags.some(x => _norm(x) === _norm(t)));
    if (zustane.length !== ftags.length) setFtags(zustane);
  }, [activeCol, _klicStitku, ftags.join('|'), list.length]);
  // ---- kolekce: ovládání ----
  const saveCols = next => setCollections && setCollections(next);
  const createCollection = (name, opts) => {
    const nm = (name || '').trim();
    if (!nm) return;
    const c = { id: uid(), name: nm, entryIds: (opts && opts.entryIds) || [], tags: (opts && opts.tags) || [] };
    const z = opts && emojiKolekce(opts.emoji); if (z) c.emoji = z;
    saveCols([...cols, c]);
    return c.id;
  };
  const vytvorZVyberu = () => {
    const nm = String(selNazev || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!nm || !selIds.length) return;
    // existující název: karty se přidají do té kolekce, druhá stejnojmenná nevznikne
    const je = cols.find(c => _norm(c.name) === _norm(nm));
    if (je) addEntriesToCollection(je.id, selIds.slice()); else createCollection(nm, { entryIds: selIds.slice(), emoji: selIkona });
    ukazSelHlasku(T('Přidáno do kolekce ') + (je ? je.name : nm));
    exitSelect();
  };
  const pridejVyberDo = c => {
    if (!selIds.length) return;
    addEntriesToCollection(c.id, selIds.slice());
    ukazSelHlasku(T('Přidáno do kolekce ') + c.name);
    exitSelect();
  };
  const addEntriesToCollection = (id, ids) => saveCols(cols.map(c => c.id === id ? { ...c, entryIds: Array.from(new Set([...(c.entryIds || []), ...ids])), excludeIds: (c.excludeIds || []).filter(x => ids.indexOf(x) === -1) } : c));
  // odebere kartu z kolekce, ať tam je ručně nebo přes tag (výjimka excludeIds), bez smazání záznamu
  const removeFromCollection = (id, entryId) => saveCols(cols.map(c => c.id === id ? { ...c, entryIds: (c.entryIds || []).filter(x => x !== entryId), excludeIds: Array.from(new Set([...(c.excludeIds || []), entryId])) } : c));
  const toggleSel = id => setSelIds(s => s.indexOf(id) !== -1 ? s.filter(x => x !== id) : [...s, id]);
  const cardClick = e => { if (selMode) toggleSel(e.id);else onOpen(e.id); };
  const exitSelect = () => { setSelMode(false); setSelIds([]); setColMenu(false); };
  const shown = ftags.length ? colBase.filter(e => ftags.some(f => (e.tags || []).some(t => _norm(t) === _norm(f)))) : colBase;
  const _q = (q || '').trim().toLowerCase();
  const filtered = shown.filter(e => {
    if (!_q) return true;
    const hay = ((e.title || '') + ' ' + stripHtml(e.notes || '') + ' ' + (e.tags || []).join(' ')).toLowerCase();
    return hay.indexOf(_q) !== -1;
  });
  // Nový filtr nebo pořadí začíná vždy lehkou první várkou.
  // (Při prvním vykreslení ne: po návratu ze záznamu platí počet karet z paměti galerie.)
  const _limitPoprve = useRef(true);
  useEffect(() => {
    if (_limitPoprve.current) { _limitPoprve.current = false; return; }
    setLimit(PAGE_SIZE);
  }, [q, ftags, activeCol, sortAsc, shuffleN]);
  useEffect(() => {
    _galPamet.ftags = ftags; _galPamet.q = q; _galPamet.sortAsc = sortAsc;
    _galPamet.shuffleN = shuffleN; _galPamet.activeCol = activeCol; _galPamet.limit = limit;
  }, [q, ftags, activeCol, sortAsc, shuffleN, limit]);
  const _shuffleArr = (arr, seed) => { const a = arr.slice(); let s = seed * 9301 + 49297; for (let i = a.length - 1; i > 0; i--) { s = (s * 9301 + 49297) % 233280; const j = Math.floor(s / 233280 * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  const displayed = shuffleN ? _shuffleArr(filtered, shuffleN) : filtered;
  // Návrat ze záznamu, ke kterému se došlo listováním: dokresli tolik karet, aby mezi nimi byl.
  useEffect(() => {
    let id = null;
    try { id = window.__galNavratId; window.__galNavratId = null; } catch (e) {}
    if (!id) return;
    const i = displayed.findIndex(e => String(e.id) === String(id));
    if (i >= limit) setLimit(Math.ceil((i + 1) / PAGE_SIZE) * PAGE_SIZE);
  }, []);
  // grid-masonry: dorovná výšku každé karty počtem řádků mřížky (aby seděla na obsah)
  const masonryRef = useRef(null);
  // zapamatované rozvržení mřížky (id karty → sloupec), aby se karty nepřeskupovaly při donačtení fotek
  const placeRef = useRef(_galPamet.place || null); // s87: po návratu ze záznamu stejné sloupce jako před odchodem
  // otisk posledního rozvržení (karty + jejich výšky); shodný otisk = není co přepočítávat
  const signRef = useRef('');
  // Klíč se mění spolu s výsledkem tagu, kolekce i hledání a spustí nový přepočet masonry.
  const _layoutKey = displayed.slice(0, limit).map(e => e.id).join(',') + '|count:' + displayed.length;
  useEffect(() => {
    const grid = masonryRef.current;
    if (!grid || typeof ResizeObserver === 'undefined') return;
    // masonry: každá karta do nejkratšího sloupce, široké karty přes 2 sloupce; díry vyplní jemné pergamenové dlaždice
    const layout = () => {
      const cs = getComputedStyle(grid);
      // me352: počet sloupců i jejich šířka se počítají z šířky mřížky, ne z textu grid-template-columns.
      // Safari/WebKit na iPadu vracel jiné hodnoty a karty byly širší než mřížka (pravý sloupec na okraji).
      const sirka = grid.clientWidth;
      // me357: počet sloupců podle skutečné šířky mřížky (3 sloupce od okna 1000 px, tj. mřížka 928 px),
      // ne podle media query. Chrome na iPadu po otočení hlásí starou šířku okna, mřížka je ale už správně.
      const cols = sirka >= 928 ? 3 : 2;
      const colGap = parseFloat(cs.columnGap) || 0;
      const rowGap = parseFloat(cs.rowGap) || 0;
      const colW = Math.max(40, (sirka - (cols - 1) * colGap) / cols);
      // me354: šířky a polohy karet v procentech mřížky, ne v pixelech. Při otočení iPadu se karty
      // hned zúží s mřížkou a nemohou roztáhnout stránku (Safari pak držel rozvržení na šířku).
      const pct = v => (v / Math.max(1, sirka) * 100).toFixed(4) + '%';
      // me352: ?mereni v adrese ukáže rozměry (pro ladění na zařízení, kde nejde otevřít konzole)
      if (/[?&]mereni\b/.test(location.search)) {
        let el = document.getElementById('mym-mereni');
        if (!el) { el = document.createElement('div'); el.id = 'mym-mereni'; el.style.cssText = 'position:relative;z-index:99999;margin:0;padding:10px 12px;background:#111;color:#fff;font:14px/1.45 ui-monospace,monospace;white-space:pre-wrap;word-break:break-all'; document.body.insertBefore(el, document.body.firstChild); }
        const r = grid.getBoundingClientRect();
        el.textContent = 'okno ' + window.innerWidth + '×' + window.innerHeight + ' | html ' + document.documentElement.clientWidth + ' | dpr ' + window.devicePixelRatio
          + '\nmřížka ' + Math.round(r.left) + '–' + Math.round(r.right) + ' (' + sirka + ') | sloupce ' + cols + ' × ' + colW.toFixed(1) + ' | mezera ' + colGap
          + '\nscreen ' + screen.width + '×' + screen.height + ' | vv ' + (window.visualViewport ? Math.round(visualViewport.width) + ' × ' + visualViewport.scale.toFixed(2) : '-') + ' | outer ' + window.outerWidth + ' | scrollW ' + document.documentElement.scrollWidth + ' | ≥1000 ' + matchMedia('(min-width: 1000px)').matches
          + '\nširší než okno: ' + Array.prototype.slice.call(document.querySelectorAll('body *')).filter(function (e) { var q = e.getBoundingClientRect(); return q.width > 0 && q.right > document.documentElement.clientWidth + 1 && !e.closest('#mym-mereni'); }).slice(0, 4).map(function (e) { var q = e.getBoundingClientRect(); return e.tagName.toLowerCase() + '.' + String(e.className).split(' ')[0] + ' ' + Math.round(q.left) + '–' + Math.round(q.right); }).join(', ')
          + '\ntracks ' + (cs.gridTemplateColumns || '') + ' | rem ' + getComputedStyle(document.documentElement).fontSize + ' | ' + (window.APP_VERSION || '');
      }
      const cards = Array.from(grid.querySelectorAll('.mym-card'));
      cards.forEach(card => {
        const big = card.classList.contains('big') && cols >= 2;
        card.style.position = 'absolute';
        card.style.width = pct(big ? 2 * colW + colGap : colW);
        // me147/me148: text pod fotkou má nejvýš pět řádků. Řádky se počítají podle skutečného textu,
        // protože v příspěvku bývá i větší písmo a výška v em by pak neseděla.
        const tx = card.querySelector('.mym-media ~ .mym-body .mym-prev-rich');
        if (tx) {
          tx.style.maxHeight = 'none';
          const shora = tx.getBoundingClientRect().top;
          const pruchod = document.createTreeWalker(tx, NodeFilter.SHOW_TEXT);
          const kusy = [];
          for (let n = pruchod.nextNode(); n; n = pruchod.nextNode()) {
            if (!n.nodeValue.trim()) continue;
            const rr = document.createRange(); rr.selectNodeContents(n);
            if (typeof rr.getClientRects !== 'function') break;
            Array.prototype.forEach.call(rr.getClientRects(), r => { if (r.width && r.height) kusy.push(r); });
          }
          kusy.sort((x, y) => x.top - y.top);
          let radku = 0, spodek = -Infinity, rez = 0;
          for (const r of kusy) {
            if (r.top >= spodek - 2) { radku++; if (radku === 6) { rez = r.top; break; } spodek = r.bottom; }
            else spodek = Math.max(spodek, r.bottom);
          }
          tx.style.maxHeight = rez ? Math.max(0, Math.floor(rez - shora)) + 'px' : 'none';
          tx.classList.toggle('je-useknuty', !!rez);
        }
        // me430: text bez fotky má nejvýš 18em, jenže řez padl doprostřed řádku (jiné písmo v textu má
        // vyšší řádek), takže dole zůstal kus prázdného řádku a mezera pod textem byla větší než nad ním.
        // Řez se posune mezi poslední celý řádek a první schovaný, dole je pak stejně místa jako nahoře.
        const tt = !card.querySelector('.mym-media') ? card.querySelector('.mym-body .mym-prev-rich') : null;
        if (tt) {
          tt.style.maxHeight = 'none';
          const strop = parseFloat(getComputedStyle(tt).fontSize) * 18;
          const shora = tt.getBoundingClientRect().top;
          const pruchod = document.createTreeWalker(tt, NodeFilter.SHOW_TEXT);
          const kusy = [];
          for (let n = pruchod.nextNode(); n; n = pruchod.nextNode()) {
            if (!n.nodeValue.trim()) continue;
            const rr = document.createRange(); rr.selectNodeContents(n);
            if (typeof rr.getClientRects !== 'function') break;
            Array.prototype.forEach.call(rr.getClientRects(), r => { if (r.width && r.height) kusy.push(r); });
          }
          kusy.sort((x, y) => x.top - y.top);
          let spodek = -Infinity, rez = 0;
          for (const r of kusy) {
            if (r.top >= spodek - 2) {
              if (r.bottom - shora > strop) { rez = spodek > -Infinity ? (spodek + r.top) / 2 : 0; break; }
              spodek = r.bottom;
            } else spodek = Math.max(spodek, r.bottom);
          }
          tt.style.maxHeight = rez ? Math.max(0, Math.round(rez - shora)) + 'px' : (kusy.length ? 'none' : '');
        }
      });
      // Nic se nezměnilo? Nesahej na DOM. Ušetří to přeskládání i cukání scrollu
      // při každé donačtené fotce (výška karty je díky uloženému poměru stran známá předem).
      const sign = cards.length + '|' + cols + '|' + Math.round(colW) + '|' +
        cards.map(c => c.getAttribute('data-id') + ':' + Math.round(c.getBoundingClientRect().height)).join(',');
      if (sign === signRef.current) return;
      signRef.current = sign;
      Array.from(grid.querySelectorAll('.mym-gapfill')).forEach(n => n.remove());
      const bottoms = new Array(cols).fill(0);
      const holes = [];
      const xOf = i => i * (colW + colGap);
      const idOf = c => c.getAttribute('data-id') || '';
      const isBig = c => c.classList.contains('big') && cols >= 2;
      // Usadí kartu do PŘEDEM URČENÉHO sloupce (podle uloženého rozvržení).
      const putAt = (card, col, big) => {
        const h = card.getBoundingClientRect().height;
        if (big) {
          const c2 = Math.min(col, cols - 2);
          const y = Math.max(bottoms[c2], bottoms[c2 + 1]);
          if (y - bottoms[c2] > 1) holes.push({ left: xOf(c2), top: bottoms[c2], width: colW, height: y - bottoms[c2] });
          if (y - bottoms[c2 + 1] > 1) holes.push({ left: xOf(c2 + 1), top: bottoms[c2 + 1], width: colW, height: y - bottoms[c2 + 1] });
          card.style.left = pct(xOf(c2));
          card.style.top = y + 'px';
          bottoms[c2] = bottoms[c2 + 1] = y + h + rowGap;
          return c2;
        }
        const c1 = Math.min(col, cols - 1);
        card.style.left = pct(xOf(c1));
        card.style.top = bottoms[c1] + 'px';
        bottoms[c1] = bottoms[c1] + h + rowGap;
        return c1;
      };
      // Rozvržení si pamatujeme (id → sloupec, v pořadí sázení). Dokud se seznam
      // karet jen prodlužuje („Další") nebo z něj něco zmizí, držíme původní
      // sloupce – donačtená fotka tak posune jen karty POD sebou ve svém sloupci
      // a příspěvky nepřeskakují mezi sloupci samy od sebe.
      const cur = cards.map(idOf);
      const byId = new Map(cards.map(c => [idOf(c), c]));
      const rec = placeRef.current;
      let keep = [];
      if (rec && rec.cols === cols && rec.seq.length) {
        const kept = rec.seq.filter(s => byId.has(s.id));
        const keptIds = kept.map(s => s.id).join('\u0000');
        if (kept.length && keptIds === cur.slice(0, kept.length).join('\u0000')) keep = kept;
      }
      // me151: Pamatované sloupce drží jen karty, které už člověk mohl vidět (začínají nad spodním
      // okrajem obrazovky). Karty níž se znovu rozdělí do nejkratšího sloupce. Dřív zůstaly v sloupci
      // z doby, kdy jejich fotky ještě nebyly načtené a měly malou výšku; po načtení byl jeden sloupec
      // o kus delší a vedle něj zůstala velká prázdná plocha (hlavně na telefonu).
      if (keep.length) {
        const gridTop = grid.getBoundingClientRect().top;
        const dole = (window.innerHeight || 800) + 40;
        const uz = keep.findIndex(s => { const t = parseFloat(byId.get(s.id).style.top); return !isNaN(t) && gridTop + t > dole; });
        if (uz !== -1) keep = keep.slice(0, uz);
      }
      const seq = [];
      keep.forEach(s => {
        const card = byId.get(s.id);
        const big = isBig(card);
        seq.push({ id: s.id, col: putAt(card, s.col, big) });
      });
      // zbytek (nové karty) dosázíme jako dřív: vždy do nejkratšího sloupce
      const placeSmall = card => {
        let best = 0, bestY = Infinity;
        for (let i = 0; i < cols; i++) {
          if (bottoms[i] < bestY - 0.5) { bestY = bottoms[i]; best = i; }
        }
        seq.push({ id: idOf(card), col: putAt(card, best, false) });
      };
      const queue = cards.slice(keep.length);
      while (queue.length) {
        const card = queue[0];
        if (!isBig(card)) { placeSmall(card); queue.shift(); continue; }
        let best = 0, bestY = Infinity;
        for (let i = 0; i <= cols - 2; i++) {
          const y = Math.max(bottoms[i], bottoms[i + 1]);
          if (y < bestY - 0.5) { bestY = y; best = i; }
        }
        const y = Math.max(bottoms[best], bottoms[best + 1]);
        // velkou díru vedle vysoké karty vyplň napřed další malou kartou (jemný posun pořadí),
        // ať vedle příspěvku nezůstává prázdná dlaždice
        if (y - Math.min(bottoms[best], bottoms[best + 1]) >= 120) {
          const idx = queue.findIndex((c, i2) => i2 > 0 && !isBig(c));
          if (idx > 0) { placeSmall(queue[idx]); queue.splice(idx, 1); continue; }
        }
        seq.push({ id: idOf(card), col: putAt(card, best, true) });
        queue.shift();
      }
      placeRef.current = { cols: cols, seq: seq };
      _galPamet.place = placeRef.current;
      // dorovnej nerovné dno: každou zbylou mezeru přidej jako ozdobnou výplň
      if (cards.length) {
        const maxB = Math.max.apply(null, bottoms);
        for (let i = 0; i < cols; i++) {
          const gap = maxB - bottoms[i];
          if (gap - rowGap >= 24) holes.push({ left: xOf(i), top: bottoms[i], width: colW, height: gap });
        }
      }
      grid.style.height = (cards.length ? Math.max.apply(null, bottoms) - rowGap : 0) + 'px';
      // me390/me393: tlačítko Další se ukáže až pod usazenou mřížkou, ať při načítání neposkakuje (CLS).
      // První rozvržení ještě nemá fotky a mřížka je nízká. Hned jen tehdy, když dno mřížky sahá pod
      // okraj okna (tlačítko se pak objeví mimo obrazovku); jinak po 1,5 s klidu, nejpozději za 4 s.
      if (!grid.hasAttribute('data-sazeno')) {
        const usad = () => { clearTimeout(grid._nzUsad); clearTimeout(grid._nzUsadMax); grid.setAttribute('data-sazeno', ''); };
        const dno = grid.getBoundingClientRect().top + parseFloat(grid.style.height || '0');
        clearTimeout(grid._nzUsad);
        if (dno > window.innerHeight + 60) usad();
        else {
          grid._nzUsad = setTimeout(usad, 1500);
          if (!grid._nzUsadMax) grid._nzUsadMax = setTimeout(usad, 4000);
        }
      }
      // Výplně mezer: původní jemné dlaždice v různých odstínech pergamenu.
      const SHADES = ['#f6f0e1', '#f2ebdc', '#efe7d3', '#f4edda', '#ede4d0', '#f5efde', '#ebe2ca'];
      holes.forEach(hl => {
        const fh = hl.height - rowGap;
        if (fh < 22 || hl.width < 40) return;
        const d = document.createElement('div');
        d.className = 'mym-gapfill mym-gaptile';
        d.style.left = pct(hl.left);
        d.style.top = hl.top + 'px';
        d.style.width = pct(hl.width);
        d.style.height = fh + 'px';
        const pick = Math.abs(Math.round(hl.left * 131 + hl.top * 7) + (shuffleN || 0) * 131);
        d.style.background = SHADES[pick % SHADES.length];
        grid.appendChild(d);
      });
    };
    // Přepočet masonry po změně velikosti karet nebo okna.
    let relayoutTimer = 0;
    const scheduleRelayout = () => {
      clearTimeout(relayoutTimer);
      relayoutTimer = setTimeout(() => {
        relayoutTimer = 0;
        layout();
      }, 160);
    };
    layout();
    const ro = new ResizeObserver(scheduleRelayout);
    const cards = grid.querySelectorAll('.mym-card');
    cards.forEach(c => ro.observe(c));
    // me351: karty se přeskládají i když se změní šířka samotné mřížky, ne jen okna. Na iPadu se mřížka
    // při načítání zúžila bez události „resize“ a karty zůstaly na starých místech (pravý sloupec přetékal).
    let sirkaMrizky = grid.clientWidth;
    const roMrizka = new ResizeObserver(() => { const w = grid.clientWidth; if (Math.abs(w - sirkaMrizky) > 0.5) { sirkaMrizky = w; scheduleRelayout(); } });
    roMrizka.observe(grid);
    // Dokud fotka nedoteče, drží její místo rezerva (CSS .mym-lazyimg:not(.is-loaded));
    // po načtení rezervu zrušíme. Odchytáváme jedním posluchačem v capture fázi
    // („load" nebublá) – pokrývá i fotky, které dostanou src až při scrollování.
    const onMediaLoad = ev => {
      const t = ev.target;
      if (!t || !t.tagName) return;
      const tag = t.tagName.toLowerCase();
      if (tag !== 'img' && tag !== 'video' && tag !== 'iframe') return;
      if (t.classList && t.classList.contains('mym-lazyimg')) t.classList.add('is-loaded');
      scheduleRelayout();
    };
    grid.addEventListener('load', onMediaLoad, true);
    grid.addEventListener('error', onMediaLoad, true); // i nenačtená fotka rezervu uvolní
    Array.from(grid.querySelectorAll('img.mym-lazyimg')).forEach(im => { if (im.complete && im.naturalWidth) im.classList.add('is-loaded'); });
    // me357: Chrome na iPadu po otočení chvíli hlásí staré rozměry a další „resize“ už nepřijde.
    // Po otočení proto přepočítáme vícekrát s odstupem; když se nic nezměnilo, layout() nic nepřepisuje.
    let dorovnani = [];
    const poOtoceni = () => {
      dorovnani.forEach(clearTimeout);
      dorovnani = [200, 600, 1200, 2500].map(ms => setTimeout(() => { signRef.current = ''; layout(); }, ms));
      scheduleRelayout();
    };
    window.addEventListener('resize', scheduleRelayout);
    window.addEventListener('orientationchange', poOtoceni);
    const mqOrient = window.matchMedia ? window.matchMedia('(orientation: portrait)') : null;
    if (mqOrient && mqOrient.addEventListener) mqOrient.addEventListener('change', poOtoceni);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', scheduleRelayout);
    const t = setTimeout(scheduleRelayout, 350);
    return () => {
      roMrizka.disconnect();
      ro.disconnect();
      grid.removeEventListener('load', onMediaLoad, true);
      grid.removeEventListener('error', onMediaLoad, true);
      window.removeEventListener('resize', scheduleRelayout);
      window.removeEventListener('orientationchange', poOtoceni);
      if (mqOrient && mqOrient.removeEventListener) mqOrient.removeEventListener('change', poOtoceni);
      if (window.visualViewport) window.visualViewport.removeEventListener('resize', scheduleRelayout);
      dorovnani.forEach(clearTimeout);
      clearTimeout(t);
      clearTimeout(relayoutTimer);
    };
  }, [_layoutKey]);
  // lazy-loading přes React stav: karta dostane fotku (src), až když se blíží do viewportu
  const [shownIds, setShownIds] = useState(() => new Set());
  useEffect(() => {
    const grid = masonryRef.current;
    const ids = displayed.slice(0, limit).map(e => String(e.id));
    if (typeof IntersectionObserver === 'undefined' || !grid) { setShownIds(new Set(ids)); return; }
    setShownIds(prev => { const n = new Set(prev); ids.slice(0, 10).forEach(id => n.add(id)); return n; });
    const io = new IntersectionObserver(ents => {
      const add = [];
      ents.forEach(en => { if (en.isIntersecting) { const id = en.target.getAttribute('data-id'); if (id) add.push(id); io.unobserve(en.target); } });
      if (add.length) setShownIds(prev => { const n = new Set(prev); add.forEach(i => n.add(i)); return n; });
    }, { rootMargin: '600px 0px' });
    grid.querySelectorAll('.mym-card[data-id]').forEach(c => io.observe(c));
    return () => io.disconnect();
  }, [_layoutKey]);
  const [showTop, setShowTop] = React.useState(false);
  React.useEffect(() => {
    // me458: tlačítko nahoru se neukáže u patičky (nepřekrývá ji) a na telefonu jen při rolování zpátky nahoru
    let posl = window.scrollY || window.pageYOffset || 0, nahoru = false;
    const onScroll = () => {
      const y = window.scrollY || window.pageYOffset || 0, d = document.documentElement;
      if (Math.abs(y - posl) > 8) { nahoru = y < posl; posl = y; }
      const uKonce = window.innerHeight + y >= (d.scrollHeight || 0) - 140;
      const telefon = window.matchMedia && window.matchMedia('(max-width: 639px)').matches;
      setShowTop(y > 600 && !uKonce && (!telefon || nahoru));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const goTop = () => {
    // klik na „Galerie" = ukázat úplně vše: zruš hledání, tagy, otevřenou kolekci, výběr i zamíchání
    setQ('');
    setFtags([]);
    setActiveCol(null);
    setManageCol(false);
    setShuffleN(0);
    if (selMode) { setSelMode(false); setSelIds([]); }
    setShowCtrls(false);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  // smazané záznamy pro koš (nejnověji smazané nahoře)
  const deletedList = entries.filter(e => e.deleted && !e.purged).slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const _trashLabel = e => (e.title || '').trim() || stripHtml(e.notes || '').replace(/\s+/g, ' ').trim().slice(0, 90) || T('Bez n\xE1zvu');
  return /*#__PURE__*/React.createElement("div", {
    className: "mym-wrap"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: goTop,
    "aria-label": T("Nahoru"),
    className: "mym-totop" + (showTop ? " on" : "")
  }, /*#__PURE__*/React.createElement("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M12 19V5M6 11l6-6 6 6" }))), VYPIS_JEN_TEXT && /*#__PURE__*/React.createElement(SluzbaLista, { onSignIn: !user ? onSignIn : null, onSignInPriprav }), (!VYPIS_JEN_TEXT || user) && /*#__PURE__*/React.createElement("div", {
    className: "mym-head"
  }, /*#__PURE__*/React.createElement("div", {
    className: "mym-head-in"
  }, znackaVlevo("mym-brandlink flex items-center gap-2 text-[14px] sm:text-[15px] font-bold tracking-[0.2em] text-accent hover:opacity-80 transition-opacity"), /*#__PURE__*/React.createElement("button", {
    onClick: goTop,
    title: TITULEK_UPROSTRED,
    className: "mym-wordmark"
  }, napisZnacky()), /*#__PURE__*/React.createElement("div", {
    className: "mym-head-actions flex items-center gap-2"
  }, /*#__PURE__*/React.createElement("button", {
    className: "mym-mobile-menu-btn" + ((menuStranky.length || user || canEdit || onPrefs || (onSignIn && ukazPrihlaseni())) ? "" : " je-prazdna") + (user ? " ma-spravu" : ""),
    onClick: () => { setShowMobileMenu(v => !v); setZalozkaMenu('denik'); if (!user && onSignInPriprav) onSignInPriprav(); }, // me417: Přihlásit v nabídce připravit dopředu
    title: T("Nabídka"),
    "aria-label": T("Otevřít nabídku"),
    "aria-expanded": showMobileMenu ? "true" : "false"
  }, /*#__PURE__*/React.createElement("svg", { className: "otevrit", "aria-hidden": "true", width: 22, height: 22, viewBox: "0 0 22 22", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" }, /*#__PURE__*/React.createElement("path", { d: "M4 7h14" }), /*#__PURE__*/React.createElement("path", { d: "M4 11h14" }), /*#__PURE__*/React.createElement("path", { d: "M4 15h14" })),
  /*#__PURE__*/React.createElement("svg", { className: "zavrit", "aria-hidden": "true", width: 22, height: 22, viewBox: "0 0 22 22", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" }, /*#__PURE__*/React.createElement("path", { d: "M5 5l12 12" }), /*#__PURE__*/React.createElement("path", { d: "M17 5 5 17" }))), /*#__PURE__*/React.createElement(MenuStranek, {
    stranky: menuStranky,
    aktivni: cestaDeniku() === '/' + ZED_SLUG ? ZED_SLUG : "", // me763: the wall on /wall when another page is home
    onStranka: onStranka
  }), /*#__PURE__*/React.createElement(PrepinacJazyka, { jazyk: jazyk, onZmena: onJazyk }), /*#__PURE__*/React.createElement("div", {
    className: "mym-search mym-search-top"
  }, /*#__PURE__*/React.createElement("svg", {
    width: "14",
    height: "14",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, /*#__PURE__*/React.createElement("circle", {
    cx: "11",
    cy: "11",
    r: "7"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M21 21l-4.3-4.3"
  })), /*#__PURE__*/React.createElement("input", {
    ref: searchRefTop,
    value: q,
    onChange: ev => setQ(ev.target.value),
    placeholder: sZkratkou(T("Hledat… (/)"))
  })), !user && onSignIn && ukazPrihlaseni() && /*#__PURE__*/React.createElement("button", {
    onClick: onSignIn,
    onPointerEnter: () => onSignInPriprav && onSignInPriprav(),
    onFocus: () => onSignInPriprav && onSignInPriprav(),
    title: T("Přihlásit jako správce"),
    className: "mym-prihlasit h-9 px-3.5 rounded-full border border-line text-faint hover:text-accent hover:border-accent text-[13px] font-semibold transition-colors"
  }, T("Přihlásit")), user && /*#__PURE__*/React.createElement("button", {
    onClick: onSignOut,
    title: T("Odhlásit správce"),
    className: "mym-odhlasit h-9 px-3.5 rounded-full border border-line text-faint hover:text-accent hover:border-accent text-[13px] font-semibold transition-colors"
  }, T("Odhlásit")), user && onBackup && /*#__PURE__*/React.createElement("button", {
    onClick: () => { onBackup(); },
    title: T("Stáhnout zálohu (ZIP s texty, fotkami a stránkami)"),
    className: "mym-backup w-9 h-9 rounded-full border border-line text-faint hover:text-accent hover:border-accent flex items-center justify-center transition-colors"
  }, /*#__PURE__*/React.createElement("svg", { width: 17, height: 17, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" },
    /*#__PURE__*/React.createElement("path", { d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" }),
    /*#__PURE__*/React.createElement("path", { d: "M7 10l5 5 5-5" }),
    /*#__PURE__*/React.createElement("path", { d: "M12 15V3" }))), /* me460: koš je jen v menu (≡), v liště nebyl potřeba pořád */ /* me512: Nastavení je v menu (≡), ozubené kolečko v hlavičce zmizelo */ canEdit && /*#__PURE__*/React.createElement("button", {
    onClick: onNew,
    "aria-label": T("Nov\xFD z\xE1znam"),
    className: "mym-new flex items-center gap-1.5 h-9 px-4 rounded-full bg-accent text-white text-[13px] font-semibold hover:opacity-90 shadow-sm transition-opacity"
  }, "+", /*#__PURE__*/React.createElement("span", { className: "mym-newlabel" }, "\xA0" + T("Nov\xFD z\xE1znam"))), showMobileMenu && /*#__PURE__*/React.createElement("div", {
    className: "mym-mobile-menu-pop",
    "data-zalozka": (canEdit && menuStranky.length) ? zalozkaMenu : undefined
  }, (canEdit && menuStranky.length) ? /*#__PURE__*/React.createElement(ZalozkyMenu, { zalozka: zalozkaMenu, onZmena: setZalozkaMenu }) : null,
  menuStranky.map(st => /*#__PURE__*/React.createElement("button", { key: st.id, className: "jen-mobil v-deniku " + tridaPolozkyMenu(st, cestaDeniku() === '/' + ZED_SLUG ? ZED_SLUG : ""), title: popisPolozkyMenu(st), onClick: () => { setShowMobileMenu(false); onStranka && onStranka(st); } }, st.nazev, znackaPolozkyMenu(st))),
/*#__PURE__*/React.createElement("div", { className: "mym-menu-sprava" },
    // nothings.me: hlavní citát jde na telefonu upravit odsud (tlačítko u citátu je tam schované)
    // me319: hlavní citát se upravuje v Nastavení
    onPrefs && /*#__PURE__*/React.createElement("button", { onClick: () => { setShowMobileMenu(false); onPrefs(); } }, T("Nastavení")),
    onStranky && /*#__PURE__*/React.createElement("button", { "data-dovetek": dovetekStranek(), onClick: () => { setShowMobileMenu(false); onStranky(); } }, T("Upravit stránky")), // me518: ne „Pages“, to je odkaz na seznam stránek
    canEdit && /*#__PURE__*/React.createElement("button", { onClick: () => { setShowMobileMenu(false); setShowTrash(true); } }, T("Koš") + (deletedList.length ? " (" + deletedList.length + ")" : "")),
    user && onBackup && /*#__PURE__*/React.createElement("button", { onClick: () => { setShowMobileMenu(false); onBackup(); } }, T("St\xE1hnout z\xE1lohu")),
    canEdit && lzeNaPlochu() && /*#__PURE__*/React.createElement("button", { className: "mym-menu-plocha", onClick: () => { setShowMobileMenu(false); naPlochu(); } }, T("Přidat na plochu")),
    user && /*#__PURE__*/React.createElement("button", { className: "mym-menu-odhlasit", onClick: () => { setShowMobileMenu(false); onSignOut(); } }, T("Odhlásit")),
    !user && onSignIn && ukazPrihlaseni() && /*#__PURE__*/React.createElement("button", { className: "mym-menu-prihlasit", onClick: () => { setShowMobileMenu(false); onSignIn(); } }, T("Přihlásit"))
  ),
  canEdit && /*#__PURE__*/React.createElement("button", { className: "primary jen-mobil", onClick: () => { setShowMobileMenu(false); onNew(); } }, T("+ Nový záznam")))))), /*#__PURE__*/React.createElement("div", {
    className: "mym-main",
    role: "main" // me395: hlavní část stránky pro čtečky
  }, /*#__PURE__*/React.createElement("div", { className: "mym-credo-block" + ((canEdit && editCredo) ? " je-uprava" : "") + (credo ? " ma-citat" : "") + ((!credo && canEdit && user && syncState !== 'load') ? " ma-ukazku" : "") }, (canEdit && editCredo) ? /*#__PURE__*/React.createElement("div", { className: "mym-credo-edit" },
    /*#__PURE__*/React.createElement("textarea", { value: credoBuf, onChange: e => setCredoBuf(e.target.value), rows: 2, placeholder: T("Hlavní citát nebo text"), className: "w-full max-w-[640px] mx-auto block rounded-lg border border-line bg-paper text-ink p-3 text-[20px] outline-none focus:border-accent", style: { fontFamily: "'Satoshi', 'Schibsted Grotesk', sans-serif", fontWeight: 500 } }),
    /*#__PURE__*/React.createElement("div", { className: "flex items-center justify-center gap-2 mt-3 mb-7" },
      /*#__PURE__*/React.createElement("button", { onClick: () => { onSaveCredo(credoBuf); setEditCredo(false); }, className: "h-9 px-4 rounded-full bg-accent text-white text-[13px] font-semibold hover:opacity-90" }, T("Uložit")),
      /*#__PURE__*/React.createElement("button", { onClick: () => setEditCredo(false), className: "h-9 px-4 rounded-full border border-line text-faint text-[13px] font-semibold hover:text-ink hover:border-faint" }, T("Zrušit"))
    )
  ) : /*#__PURE__*/React.createElement(React.Fragment, null,
    credo ? /*#__PURE__*/React.createElement("div", { className: "mym-credo" + stupenNadpisu(credo) }, credo, /[.!?…]\s*$/.test(credo) ? null : /*#__PURE__*/React.createElement("span", { className: "mym-credo-dots" }))
      // me624: majitel bez citátu vidí bledou ukázku, kliknutím ji přepíše (nic se neukládá, návštěvník nevidí nic)
      : (canEdit && user && syncState !== 'load') ? /*#__PURE__*/React.createElement("button", { type: "button", className: "mym-credo mym-credo-ukazka", onClick: () => { setCredoBuf(''); setEditCredo(true); }, title: T("Přidat citát") }, "Personal nothings", /*#__PURE__*/React.createElement("span", { className: "mym-credo-dots" }), /*#__PURE__*/React.createElement("span", { className: "mym-credo-ukazka-pozn" }, T("Ukázka, vidíš ji jen ty. Klikni a napiš svou.")))
      : null,
    null
  )), !(VYPIS_JEN_TEXT && !user) && list.length > 0 /* me624: v prázdném deníku není co hledat */ && /*#__PURE__*/React.createElement("div", {
    className: "mym-search"
  }, /*#__PURE__*/React.createElement("svg", {
    width: "17",
    height: "17",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, /*#__PURE__*/React.createElement("circle", {
    cx: "11",
    cy: "11",
    r: "7"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M21 21l-4.3-4.3"
  })), /*#__PURE__*/React.createElement("input", {
    ref: searchRef,
    value: q,
    onChange: ev => setQ(ev.target.value),
    placeholder: sZkratkou(T("Hledat v z\xE1pisc\xEDch… (/)"))
  })), canEdit && fotkaKam && /*#__PURE__*/React.createElement(VolbaFotky, { soubor: fotkaKam, onNow: f => onFotkaNow ? onFotkaNow(f) : Promise.reject(), onZed: _addImg, onKonec: () => setFotkaKam(null) }),
  canEdit && !fotkaKam && /*#__PURE__*/React.createElement("div", {
    className: "cap"
  }, /*#__PURE__*/React.createElement("button", {
    // me254: tužka vlevo otevře celý editor (dřív jen ozdoba); me256: ikona se šipkami vpravo odebrána, dělala totéž
    type: "button",
    onClick: openEditor,
    className: "cap-lead",
    title: T("Otevřít celý editor"),
    "aria-label": T("Otevřít celý editor")
  }, /*#__PURE__*/React.createElement("svg", { width: 17, height: 17, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M13 21h8" }), /*#__PURE__*/React.createElement("path", { d: "M21.17 6.81a2.83 2.83 0 0 0-4-4L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z" }), /*#__PURE__*/React.createElement("path", { d: "m15 5 4 4" }))), /*#__PURE__*/React.createElement("input", {
    value: quick,
    onChange: ev => setQuick(ev.target.value),
    onKeyDown: ev => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        submitQuick();
      }
    },
    placeholder: (typeof window !== "undefined" && window.matchMedia && window.matchMedia("(max-width: 639px)").matches) ? T("Poznámka nebo odkaz…") : T("Napiš poznámku nebo vlož odkaz…"),
    className: "cap-input"
  }), /*#__PURE__*/React.createElement("span", {
    className: "cap-tools"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => camRef.current && camRef.current.click(),
    className: "cap-icon",
    title: T("Vyfotit")
  }, /*#__PURE__*/React.createElement("svg", { width: 19, height: 19, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }, /*#__PURE__*/React.createElement("path", { d: "M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" }), /*#__PURE__*/React.createElement("circle", { cx: 12, cy: 13, r: 4 }))), /*#__PURE__*/React.createElement("button", {
    onClick: () => galRef.current && galRef.current.click(),
    className: "cap-icon",
    title: T("Z galerie")
  }, /*#__PURE__*/React.createElement("svg", { width: 19, height: 19, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }, /*#__PURE__*/React.createElement("rect", { x: 3, y: 3, width: 18, height: 18, rx: 2 }), /*#__PURE__*/React.createElement("circle", { cx: 8.5, cy: 8.5, r: 1.5 }), /*#__PURE__*/React.createElement("path", { d: "M21 15l-5-5L5 21" })))), /*#__PURE__*/React.createElement("input", {
    ref: camRef,
    type: "file",
    accept: "image/*",
    capture: "environment",
    onChange: onPickCam,
    className: "hidden"
  }), /*#__PURE__*/React.createElement("input", {
    ref: galRef,
    type: "file",
    accept: "image/*",
    onChange: onPickGal,
    className: "hidden"
  })), (list.length > 0 && (colsVRade.length > 0 || (canEdit && selMode) || krajZamichat || krajStitky)) && /*#__PURE__*/React.createElement("div", {
    className: "mym-colbar ma-kraje" + radaKol.vnejsi
  }, krajZamichat && /*#__PURE__*/React.createElement("button", { type: "button", onClick: () => setShuffleN(n => n + 1), title: T("Zam\xEDchat pořad\xED"), "aria-label": T("Zam\xEDchat pořad\xED"), className: "mym-kraj" },
    /*#__PURE__*/React.createElement("svg", { width: 17, height: 17, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22" }), /*#__PURE__*/React.createElement("path", { d: "m18 2 4 4-4 4" }), /*#__PURE__*/React.createElement("path", { d: "M2 6h1.9c1.5 0 2.9.9 3.6 2.2" }), /*#__PURE__*/React.createElement("path", { d: "M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8" }), /*#__PURE__*/React.createElement("path", { d: "m18 14 4 4-4 4" }))),
  /*#__PURE__*/React.createElement("div", { className: radaKol.vnitrni, ref: radaKol.ref }, /*#__PURE__*/React.createElement("span", { className: "mym-colbar-lbl" }, T("Kolekce")), colsVRade.map(c => /*#__PURE__*/React.createElement("button", {
    key: c.id,
    onClick: () => { setColActionMenu(false); setColCreateMenu(false); setManageCol(false); setActiveCol(activeCol === c.id ? null : c.id); },
    className: "mym-colchip" + (activeCol === c.id ? " on" : "") + (c.jenStranky === true ? " jen-stranky" : ""),
    title: c.jenStranky === true ? T("Jen na stránkách, v deníku se neukazuje") : undefined
  }, emojiKolekce(c.emoji) ? /*#__PURE__*/React.createElement("span", { className: "mym-colemoji", "aria-hidden": "true" }, emojiKolekce(c.emoji)) : /*#__PURE__*/React.createElement("svg", { className: "mym-colfolder", width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }, /*#__PURE__*/React.createElement("path", { d: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" })), /*#__PURE__*/React.createElement("span", { className: "mym-colname" }, c.name))), colsVRade.length === 0 && !selMode && canEdit && /*#__PURE__*/React.createElement("span", { className: "mym-colempty" }, T("zat\xEDm ž\xE1dn\xE9 – přidej přes ＋")), canEdit && /*#__PURE__*/React.createElement("button", {
    className: "mym-coliconbtn",
    title: selMode ? T("Zrušit výběr") : T("Přidat příspěvky do kolekce"),
    "aria-label": selMode ? T("Zrušit výběr") : T("Přidat příspěvky do kolekce"),
    onClick: () => { if (selMode) exitSelect();else { setSelMode(true); setSelIds([]); setActiveCol(null); setManageCol(false); } }
  }, /*#__PURE__*/React.createElement("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round" }, /*#__PURE__*/React.createElement("path", { d: selMode ? "M18 6L6 18M6 6l12 12" : "M12 5v14M5 12h14" })))), radaKol.tlacitko,
    krajStitky && /*#__PURE__*/React.createElement("button", { type: "button", onClick: () => { setMobilStitky(v => !v); setTagsExpanded(false); }, title: T("Všechny štítky"), "aria-label": T("Všechny štítky"), "aria-expanded": mobilStitky ? "true" : "false", className: "mym-kraj mym-kraj-stitky" + (mobilStitky ? " on" : "") },
      // me342: # jako ikona se stejnou tloušťkou čáry jako zamíchání vlevo (dřív tučné písmo, bylo silnější)
      /*#__PURE__*/React.createElement("svg", { width: 17, height: 17, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" },
        /*#__PURE__*/React.createElement("path", { d: "M4 9h16M4 15h16M10 3 8 21M16 3l-2 18" })))),
  (list.length > 1 || allTags.length > 0) && (mobilStitky || ftags.length > 0) && /*#__PURE__*/React.createElement("div", {
    className: "mym-controls" + radaTag.vnejsi + (mobilStitky ? " ukaz-stitky" : "")
  }, /*#__PURE__*/React.createElement("div", { className: radaTag.vnitrni, ref: radaTag.ref }, (canEdit && cols.length === 0 && !selMode && ftags.length === 0 && list.length > 0) && /*#__PURE__*/React.createElement("button", {
    className: "mym-colnew",
    title: T("Přidat příspěvky do kolekce"),
    onClick: () => { setSelMode(true); setSelIds([]); setActiveCol(null); setManageCol(false); }
  }, "＋ " + T("Kolekce")), list.length > 1 && /*#__PURE__*/React.createElement("button", {
    onClick: () => setSortAsc(s => !s),
    className: "mym-sortbtn"
  }, /*#__PURE__*/React.createElement("svg", { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }, /*#__PURE__*/React.createElement("path", { d: "M3 6h10M3 12h7M3 18h4" }), /*#__PURE__*/React.createElement("path", { d: sortAsc ? "M17 9l3-3 3 3" : "M17 15l3 3 3-3" }), /*#__PURE__*/React.createElement("path", { d: "M20 6v12" })), sortAsc ? "Nejstarš\xED" : T("Nejnovějš\xED")), list.length > 1 && !VYPIS_JEN_TEXT && /*#__PURE__*/React.createElement("button", { onClick: () => setShuffleN(n => n + 1), title: T("Zam\xEDchat pořad\xED"), className: "mym-shuffle" }, /*#__PURE__*/React.createElement("svg", { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }, /*#__PURE__*/React.createElement("path", { d: "M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22" }), /*#__PURE__*/React.createElement("path", { d: "m18 2 4 4-4 4" }), /*#__PURE__*/React.createElement("path", { d: "M2 6h1.9c1.5 0 2.9.9 3.6 2.2" }), /*#__PURE__*/React.createElement("path", { d: "M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8" }), /*#__PURE__*/React.createElement("path", { d: "m18 14 4 4-4 4" })), T("Zam\xEDchat")), visibleTags.map(t => /*#__PURE__*/React.createElement("button", {
    key: t,
    onClick: () => toggleTag(t),
    className: 'mym-tagbtn' + (ftags.some(x => _norm(x) === _norm(t)) ? ' on' : ''),
    style: ftags.some(x => _norm(x) === _norm(t)) ? undefined : Object.assign({ borderColor: 'transparent' }, tagTint(t))
  }, '#' + t)), stitkyRozbalitelne && (hiddenTagCount > 0 || tagsExpanded) && /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => setTagsExpanded(v => !v),
    className: "mym-stitky-vic",
    "aria-expanded": tagsExpanded ? "true" : "false",
    title: tagsExpanded ? T("Sbalit") : T("Všechny štítky"),
    "aria-label": tagsExpanded ? T("Sbalit") : T("Všechny štítky")
  }, tagsExpanded ? T("méně") : '+' + hiddenTagCount), ftags.length > 0 && /*#__PURE__*/React.createElement("button", {
    onClick: () => setFtags([]),
    className: "mym-tagclear h-7 px-2 text-[12px] font-semibold text-faint hover:text-ink transition-colors"
  }, T("× Zrušit filtr"))), radaTag.tlacitko), syncState === 'error' && /*#__PURE__*/React.createElement("div", {
    className: "mb-8 text-[12px] text-red-500 font-semibold text-center"
  }, '⚠ Synchronizace selhala (' + (syncErr || '?') + ')'), prvniKroky && !prvniKroky.ceka && canEdit && /*#__PURE__*/React.createElement(PrvniKroky, {
    onZavri: prvniKroky.onZavri,
    mista: [
      { id: 'me', hotovo: prvniKroky.me, nazev: prvniKroky.nazvy.me, popis: T("Fotka a pár slov o tom, kdo jsi."), akce: prvniKroky.onMe },
      { id: 'now', hotovo: prvniKroky.now, nazev: prvniKroky.nazvy.now, popis: T("Čemu se teď věnuješ."), akce: prvniKroky.onNow },
      { id: 'log', hotovo: prvniKroky.log, nazev: prvniKroky.nazvy.log, popis: T("Krátký řádek o tvém dni, potom další."), akce: prvniKroky.onLog },
      { id: 'plocha', hotovo: !prvniKroky.plochaJde || prvniKroky.plocha, nazev: T("Na ploše telefonu"), popis: T("Tvůj deník na jedno ťuknutí."), akce: prvniKroky.onPlocha }
    ].filter(m => !m.hotovo)
  }), prvniKroky && !prvniKroky.ceka && canEdit && list.length === 0 && syncState !== 'load' && /*#__PURE__*/React.createElement(UkazkyZdi, null), list.length === 0 && syncState === 'load' && /*#__PURE__*/React.createElement("div", {
    className: "mym-empty mym-nacitam text-faint text-[14px]"
  }, T("Nač\xEDt\xE1m z\xE1znamy…")), list.length === 0 && syncState !== 'load' && !prvniKroky && /*#__PURE__*/React.createElement("div", {
    className: "mym-empty"
  }, /*#__PURE__*/React.createElement("div", {
    className: canEdit ? "text-[15px] text-ink mb-1.5" : "mym-empty-nadpis"
  }, canEdit ? T("Zat\xEDm ž\xE1dn\xFD z\xE1znam") : T("Deník teprve začíná.")), /*#__PURE__*/React.createElement("div", {
    className: "text-[13px] text-faint"
  }, recoveryCount > 0 ? (T('Byla nalezena z\xE1loha (') + recoveryCount + T(' z\xE1znamů).')) : canEdit ? T("Z\xE1znam vytvoř\xEDš tlač\xEDtkem nahoře.") : T("Zastav se zase brzy.")), recoveryCount > 0 && onRecover && /*#__PURE__*/React.createElement("button", {
    className: "mym-recover-btn",
    onClick: onRecover
  }, T("Obnovit z m\xEDstn\xED z\xE1lohy"))), list.length > 0 && filtered.length === 0 && /*#__PURE__*/React.createElement("div", {
    className: "mym-empty text-faint text-[14px]"
  }, T("Nic neodpov\xEDd\xE1 hled\xE1n\xED.")), /*#__PURE__*/React.createElement("div", {
    className: "mym-masonry",
    ref: masonryRef
  }, displayed.slice(0, limit).map((e, i) => {
    // Rozbor poznámky (média, čistý text, náhled bez médií, rozpoznání odkazu) je drahý
    // – čistí se HTML přes DOMPurify. Držíme ho v paměti, ať se při každém překreslení
    // (lazy-load fotek při scrollování) nepočítá pro všechny karty znovu; scrollování pak neseká.
    const _parsed = (() => {
      const stamp = (e.updatedAt || 0) + ':' + (e.notes || '').length;
      const hit = _noteCache.get(e.id);
      if (hit && hit.stamp === stamp) return hit;
      const d = rozeberHtml(e.notes || '');
      d.querySelectorAll('.linkcard, .ytembed, .rte-gallery, .mapembed, img, video, iframe').forEach(n => n.remove());
      // me652: an empty line between paragraphs is half a line tall on the card too, as in the open post (me616).
      // The mark goes straight into the preview HTML, so the wall measures the card at its final height.
      try { prOznac(d); } catch (err) {}
      const val = {
        stamp: stamp,
        media: journalMedia(e.notes),
        prev: stripHtml(e.notes || '').replace(/\s+/g, ' ').trim(),
        prevHtml: d.innerHTML.trim(),
        isLink: /class=["'][^"']*linkcard/i.test(e.notes || '')
      };
      if (_noteCache.size > 600) _noteCache.clear();
      _noteCache.set(e.id, val);
      return val;
    })();
    // První karty jsou to, co návštěvník uvidí dřív, než stihne cokoli udělat.
    // Jejich fotky proto nenecháváme čekat ve frontě líného načítání – to je
    // přesně ta věc, kterou měří „Largest Contentful Paint".
    const _prvniNaObrazovce = i < 4;
    // Blog služby má výpis jen textový: fotka se na kartě neukazuje, záznam se chová jako text (viz VYPIS_JEN_TEXT).
    // me83: vybraný náhledový obrázek (e.cover) má přednost před fotkou z textu.
    // Blog služby má výpis textový, vybraný náhled je jediný obrázek, který na kartě ukáže.
    const _jenObrazek = !e.title && !_parsed.prev && !!_parsed.media && _parsed.media.kind === 'img';
    // me155: na blogu dostane příspěvek s videem z YouTube náhled videa jako úvodní obrázek,
    // aby jeho karta vypadala jako ostatní (obrázek, nadpis, začátek textu).
    // Video se pozná podle adresy v textu: rozpoznání médií vrací u vloženého videa jeho obrázek (kind img).
    const _ytId = VYPIS_JEN_TEXT && !e.cover ? ((e.notes || '').match(/(?:youtube\.com\/(?:watch\?[^"'<>\s]*v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i) || [])[1] : '';
    const _ytNahled = _ytId ? 'https://i.ytimg.com/vi/' + _ytId + '/hqdefault.jpg' : '';
    // me157: totéž pro odkaz (karta s náhledem článku): obrázek článku, nebo jeho uložená zmenšenina
    const _lcNahled = VYPIS_JEN_TEXT && !e.cover && !_ytNahled && _parsed.isLink ? ((_parsed.media && _parsed.media.kind === 'img' ? _parsed.media.src : '') || e.thumb || '') : '';
    const _cover = e.cover || _ytNahled || _lcNahled;
    const _media = _cover ? { kind: 'img', src: _cover } : (VYPIS_JEN_TEXT && !_jenObrazek ? null : _parsed.media);
    const _prev = _parsed.prev;
    const _prevHtml = _parsed.prevHtml;
    const _etags = e.tags || [];
    const _isLink = _parsed.isLink;
    const _type = _media && (_media.kind === 'video' || _media.kind === 'yt') ? 'video' : _isLink ? 'link' : _media && _media.kind === 'img' ? 'photo' : _prev && _prev.length <= 400 && /^["„“»]/.test(_prev) ? 'quote' : 'note';
    // me218: s volbou „text vidět“ je fotka s textem obyčejná karta v jednom sloupci (jako me148), i bez vybraného náhledu
    // me219: příspěvek může mít vlastní volbu (pole kartaText true/false), jinak platí volba deníku
    // me225: na telefonu je text i nadpis fotky vždy schovaný (úzká mřížka), volba „Text na kartách“ platí jen na počítači
    // me435: volba platí i na telefonu; fotka s viditelným textem tam jde přes oba sloupce (_sirokaFoto)
    const _kartyText = e.kartaText === true || e.kartaText === false ? e.kartaText : kartyText;
    const _hero = _type === 'photo' && _media && _media.src && !(_prev && (_cover || _kartyText));
    // velká dlaždice (2 sloupce): média a připnuté záznamy
    // me148: fotka s textem (úvodní fotka + text) je obyčejná karta v jednom sloupci. Přes dva sloupce byla
    // u fotky na výšku obrovská a vedle ní zůstávalo prázdné místo.
    // me429: na telefonu jde příspěvek bez fotky (text, citát) přes oba sloupce. V úzkém sloupci se vešla
    // jen tři až čtyři slova na řádek a pravý okraj byl zubatý. me718: the blog of the service too.
    const _sirokyText = jeMobil && !_media;
    // me435: na telefonu fotka s textem, který má být na kartě vidět (volba deníku nebo příspěvku), jde přes
    // oba sloupce: fotka, pod ní nadpis a začátek textu. Se schovaným textem zůstává úzká fotka se značkou.
    // me718: an article on the blog always shows its text under the chosen picture, so it takes both columns as well.
    const _sirokaFoto = jeMobil && _type === 'photo' && !!_prev && (_kartyText || (VYPIS_JEN_TEXT && !!_cover));
    // me651: a pinned photo with visible text whose picture is portrait or square stays one column wide.
    // Across two columns it was stretched past its real size (blurry) and taller than the whole screen.
    // A landscape pinned photo stays wide, and so does one whose ratio is not saved yet (its height is capped in CSS).
    const _pripnutaNaVysku = !!e.pinned && !_hero && !!_media && _media.kind === 'img' && e.ar > 0 && e.ar <= 1;
    const _big = (e.pinned && !_pripnutaNaVysku) || _hero || _sirokyText || _sirokaFoto || (_media && !(VYPIS_JEN_TEXT && _cover) && (_media.kind === 'video' || _media.kind === 'yt' || _media.kind === 'map'));
    const _accent = _etags.length ? tagTint(_etags[0]).color : '';
    // me395: karta bez nadpisu (jen fotka) má pro čtečky aspoň popisek; s nadpisem ho přečte z textu
    const _nazevKarty = (e.title || '').trim() ? undefined : T("Příspěvek") + (e.date ? ' ' + String(e.date) : '');
    const _cardStyle = { animationDelay: Math.min(i * 25, 300) + 'ms', background: e.hl && HL[e.hl] ? (HL_GRAD[e.hl] || HL[e.hl]) : undefined, '--hlink': e.hl && HL_INK[e.hl] ? HL_INK[e.hl] : undefined };
    // barevná karta = papírové zrno (.hl-paper); citát = vodoznak uvozovky (.is-quote)
    const _hlCls = (e.hl && HL[e.hl] ? " hl-paper" : "") + (_type === 'quote' ? " is-quote" : "") + (_cover || (VYPIS_JEN_TEXT && _jenObrazek) ? " ma-nahled" : "");
    const _accentEl = null;
    const _typeEl = null;
    const _sel = selMode && selIds.indexOf(e.id) !== -1;
    const _selCls = selMode ? " mym-card-selectable" + (_sel ? " sel" : "") : "";
    const _selEl = selMode ? /*#__PURE__*/React.createElement("span", { className: "mym-selbox" + (_sel ? " on" : ""), role: "button", onClick: ev => { ev.stopPropagation(); ev.preventDefault(); toggleSel(e.id); } }, _sel && /*#__PURE__*/React.createElement("svg", { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round" }, /*#__PURE__*/React.createElement("path", { d: "M20 6L9 17l-5-5" }))) : null;
    const _colRemoveEl = manageCol && activeColObj ? /*#__PURE__*/React.createElement("span", {
      className: "mym-colremove",
      title: "Odebrat z kolekce",
      role: "button",
      onClick: ev => { ev.stopPropagation(); ev.preventDefault(); removeFromCollection(activeCol, e.id); }
    }, /*#__PURE__*/React.createElement("svg", { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.6, strokeLinecap: "round" }, /*#__PURE__*/React.createElement("path", { d: "M5 12h14" }))) : null;
    const _delEl = (selMode || !canEdit) ? null : /*#__PURE__*/React.createElement("span", {
      className: "mym-del",
      title: T("Smazat z\xE1znam"),
      role: "button",
      onClick: ev => {
        ev.stopPropagation();
        ev.preventDefault();
        doDelete(e.id);
      }
    }, /*#__PURE__*/React.createElement("svg", { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }, /*#__PURE__*/React.createElement("path", { d: "M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" })));
    const _pinEl = !selMode && canEdit && onPin && /*#__PURE__*/React.createElement("span", {
      className: "mym-pin" + (e.pinned ? " on" : ""),
      title: e.pinned ? "Odepnout" : T("Připnout nahoru"),
      role: "button",
      onClick: ev => {
        ev.stopPropagation();
        ev.preventDefault();
        onPin(e.id);
      }
    }, /*#__PURE__*/React.createElement("svg", { width: 14, height: 14, viewBox: "0 0 24 24", fill: e.pinned ? "currentColor" : "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }, /*#__PURE__*/React.createElement("path", { d: "M12 17v5" }), /*#__PURE__*/React.createElement("path", { d: "M9 10.76V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v5.76l1.79 2.39a1 1 0 0 1-.8 1.6H8a1 1 0 0 1-.8-1.6L9 10.76z" })));
    const _subN = 0; // podúkoly odstraněny 10. 9. 2026 (zbytek plánovače, nikdy se nepoužily)
    const _subChip = null;
    // záznam s článkem uloženým pro čtení offline
    const _offline = !!(e.article && e.article.html);
    const _offlineChip = _offline ? /*#__PURE__*/React.createElement("span", { className: "mym-chip mym-offline-chip", title: T("Uloženo pro čten\xED offline") }, /*#__PURE__*/React.createElement("svg", { width: 11, height: 11, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" }, /*#__PURE__*/React.createElement("path", { d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" }), /*#__PURE__*/React.createElement("path", { d: "M7 10l5 5 5-5" }), /*#__PURE__*/React.createElement("path", { d: "M12 15V3" })), "Offline") : null;
    const _footEl = /*#__PURE__*/React.createElement("div", { className: "mym-foot" }, _offlineChip, _subChip, _etags.map(t => /*#__PURE__*/React.createElement("span", {
      key: t,
      className: "mym-chip mym-chip-btn" + (ftags.some(x => _norm(x) === _norm(t)) ? " on" : ""),
      style: tagTint(t),
      role: "button",
      title: "Filtrovat podle #" + t,
      onClick: ev => {
        ev.stopPropagation();
        ev.preventDefault();
        toggleTag(t);
      }
    }, '#' + t)), /*#__PURE__*/React.createElement("span", { className: "mym-date" }, fmtJournalDate(e.date)));
    // seznam podúkolů v náhledu karty (jen pro čtení; klik otevře záznam)
    const _subsPreview = null;
    const _titleNode = e.title ? e.title : _prev ? _prev : /*#__PURE__*/React.createElement("span", { className: "empty" }, T("Bez n\xE1zvu"));
    // me216: fotka s textem vypadá všude jako na nothings.cz: na kartě jen fotka a v rohu značka, že je uvnitř text,
    // i když je fotka vybraná jako náhled (cover). Jen blog služby (výpis jen textový) si nechává fotku s textem pod ní.
    if ((_type === 'link' || _type === 'photo') && _media && _media.src && !(_type === 'photo' && _prev && (_kartyText || (VYPIS_JEN_TEXT && _cover)))) {
      let _lt = '',
        _ld = '',
        _lurl = '';
      if (_type === 'link') {
        const _tmp = rozeberHtml(e.notes || '');
        const _a = _tmp.querySelector('.lc-title'),
          _b = _tmp.querySelector('.lc-desc'),
          _lk = _tmp.querySelector('a.linkcard') || _tmp.querySelector('a[href]');
        _lt = _a ? decodeEntities(_a.textContent.trim()) : '';
        _ld = _b ? decodeEntities(_b.textContent.trim()) : '';
        _lurl = _lk ? _lk.getAttribute('href') : '';
      }
      // me217: fotka s textem (karta se značkou v rohu) schová i nadpis, je uvnitř spolu s textem. Štítky zůstávají.
      // me645: i fotka jen s nadpisem se řídí volbou „Text na kartách“ a výjimkou příspěvku, na počítači
      // i na telefonu (dřív: na počítači nadpis vždy vidět, na telefonu vždy schovaný). Blog služby beze změny.
      const _nazevDovnitr = _type === 'photo' && (VYPIS_JEN_TEXT ? (!!_prev || jeMobil) : !_kartyText);
      const _ttl = _nazevDovnitr ? '' : e.title || _lt;
      const _meta = _type === 'link' ? _ttl || _ld || _etags.length : _ttl || _etags.length;
      const _openEl = _lurl && !selMode ? /*#__PURE__*/React.createElement("span", {
        className: "mym-open",
        title: T("Otevř\xEDt čl\xE1nek"),
        role: "button",
        onClick: ev => {
          ev.stopPropagation();
          ev.preventDefault();
          window.open(_lurl, '_blank', 'noopener');
        }
      }, /*#__PURE__*/React.createElement("svg", { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }, /*#__PURE__*/React.createElement("path", { d: "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" }), /*#__PURE__*/React.createElement("path", { d: "M15 3h6v6" }), /*#__PURE__*/React.createElement("path", { d: "M10 14L21 3" }))) : null;
      // me146: fotka s textem uvnitř ukáže na kartě jen fotku, proto značka v rohu, že je tam i text
      // me225: na telefonu značka i u fotky jen s nadpisem (nadpis je schovaný uvnitř)
      const _textEl = _type === 'photo' && (_prev || (_nazevDovnitr && (e.title || '').trim())) && !selMode ? /*#__PURE__*/React.createElement("span", {
        className: "mym-textmark",
        title: T("V příspěvku je i text"),
        "aria-label": T("V příspěvku je i text")
      }, /*#__PURE__*/React.createElement("svg", { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M5 7h14M5 12h14M5 17h9" }))) : null;
      return /*#__PURE__*/React.createElement("button", {
        key: e.id,
        "data-id": e.id,
        "data-koncept": e.koncept ? T("Koncept") : undefined,
        "data-nanothings": vyberDoFeedu && canEdit && e.naNothings === true && !e.koncept ? T("Na nothings.me") : undefined, // me599
        onClick: () => cardClick(e),
        "aria-label": _nazevKarty,
        className: "mym-card group" + _selCls + _hlCls,
        style: _cardStyle
      }, _accentEl, _typeEl, _delEl, _pinEl, _selEl, _colRemoveEl, _openEl, _textEl, /*#__PURE__*/React.createElement("div", {
        className: "mym-media" + (_type === 'link' ? ' mym-media-link' : ''),
        style: (e.ar || _ytNahled || _lcNahled) ? { aspectRatio: String(e.ar || 16 / 9) } : undefined
      }, /*#__PURE__*/React.createElement("img", {
        src: (_prvniNaObrazovce || shownIds.has(String(e.id))) ? (_type === 'link' && !e.cover && _lurl && adresaVypadaJakoLogo(_media.src) ? mshotUrl(_lurl) : _media.kind === 'img' ? cardImg(_type === 'link' ? { ...e, thumb: '' } : e, _media) : _media.src) : undefined,
        className: "mym-lazyimg",
        alt: "",
        loading: _prvniNaObrazovce ? "eager" : "lazy",
        fetchPriority: _prvniNaObrazovce ? "high" : "auto",
        referrerPolicy: "no-referrer",
        // me583: poměr stran se ukládá jen z opravdového obrázku článku, ne ze záložního
        // snímku stránky (mshots nejdřív vrací zástupný obrázek 4:3). U odkazu se uložený
        // poměr opraví, když nesedí, jinak by karta obrázek ořezávala (text v náhledu uříznutý).
        // me584: logo webu místo náhledu (seznam.cz) nahradí snímek stránky; snímek má poměr 16:9.
        onLoad: ev => {
          const t = ev.currentTarget;
          if (!t.naturalWidth || !t.naturalHeight) return;
          if (/\/mshots\//.test(t.src)) {
            if (!mshotHotovy(t)) {
              if (mshotZnovu(t)) return;
              // me606: snímek se nedočkal: původní náhled (i když je to logo), jinak karta bez obrázku
              const puvodni = _media && _media.src && !/\/mshots\//.test(_media.src) ? (_media.kind === 'img' ? cardImg({ ...e, thumb: '' }, _media) : _media.src) : '';
              if (puvodni && t.src !== puvodni) { t.setAttribute('data-shot-pokus', '99'); t.src = puvodni; }
              else { const box = t.closest('.mym-media') || t.parentElement; if (box) box.style.display = 'none'; }
              return;
            }
            if (onMediaRatio && _type === 'link') onMediaRatio(e.id, 16 / 9, true);
            return;
          }
          if (_type === 'link' && !e.cover && _lurl && !t.hasAttribute('data-shot-pokus') && nahledJeLogo(t.src, _lurl, t.naturalWidth, t.naturalHeight)) { t.src = mshotUrl(_lurl); return; }
          if (onMediaRatio) onMediaRatio(e.id, t.naturalWidth / t.naturalHeight, _type === 'link');
        },
        onError: ev => {
          const t = ev.currentTarget;
          if (_media && _media.src && t.src !== _media.src) { t.src = _media.src; return; }
          const shot = _lurl ? mshotUrl(_lurl) : '';
          if (shot && t.src !== shot) t.src = shot;else t.style.visibility = 'hidden';
        }
      })), (_type === 'link' || !!_meta) && /*#__PURE__*/React.createElement("div", {
        className: "mym-body"
      }, _ttl && /*#__PURE__*/React.createElement("div", {
        className: "mym-card-title" + (_type === 'photo' ? " mym-card-title-foto" : "")
      }, _ttl), _type === 'link' && _ld && /*#__PURE__*/React.createElement("div", {
        className: "mym-prev"
      }, _ld), false && /*#__PURE__*/React.createElement("span", {
        className: "mym-read",
        role: "button",
        onClick: ev => {
          ev.stopPropagation();
          ev.preventDefault();
          onRead(e);
        }
      }, readerBusy === e.id ? "Nač\xEDt\xE1m…" : readerErr === e.id ? "Nelze nač\xEDst – zkus Origin\xE1l ↗" : T("Č\xEDst čl\xE1nek →")), _subsPreview, _footEl));
    }
    if (_hero) {
      return /*#__PURE__*/React.createElement("button", {
        key: e.id,
        "data-id": e.id,
        "data-koncept": e.koncept ? T("Koncept") : undefined,
        "data-nanothings": vyberDoFeedu && canEdit && e.naNothings === true && !e.koncept ? T("Na nothings.me") : undefined, // me599
        onClick: () => cardClick(e),
        "aria-label": _nazevKarty,
        className: "mym-card mym-hero group" + (_big ? " big" : "") + _selCls + _hlCls,
        style: _cardStyle
      }, _accentEl, _typeEl, _delEl, _pinEl, _selEl, _colRemoveEl, /*#__PURE__*/React.createElement("div", {
        className: "mym-media"
      }, /*#__PURE__*/React.createElement("img", {
        src: (_prvniNaObrazovce || shownIds.has(String(e.id))) ? cardImg(e, _media) : undefined,
        className: "mym-lazyimg",
        alt: "",
        loading: _prvniNaObrazovce ? "eager" : "lazy",
        fetchPriority: _prvniNaObrazovce ? "high" : "auto",
        onError: ev => { const t = ev.currentTarget; if (_media && _media.src && t.src !== _media.src) t.src = _media.src; }
      }), e.title && /*#__PURE__*/React.createElement("div", {
        className: "mym-hero-grad"
      }), e.title && /*#__PURE__*/React.createElement("div", {
        className: "mym-hero-title"
      }, e.title)), /*#__PURE__*/React.createElement("div", {
        className: "mym-body mym-body-hero"
      }, _subsPreview, _footEl));
    }
    let _mediaEl = null;
    if (_media) {
      let inner, badge = null;
      if (_media.kind === 'map') {
        // živá mapa v náhledu karty (klik propustíme na kartu → otevře záznam)
        inner = /*#__PURE__*/React.createElement("iframe", {
          src: _media.src,
          className: "mym-mapframe",
          loading: "lazy",
          tabIndex: -1,
          title: "Mapa"
        });
        badge = /*#__PURE__*/React.createElement("span", {
          className: "mym-mapbadge"
        }, /*#__PURE__*/React.createElement("svg", { width: 13, height: 13, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }, /*#__PURE__*/React.createElement("path", { d: "M21 10c0 6-9 12-9 12s-9-6-9-12a9 9 0 0 1 18 0z" }), /*#__PURE__*/React.createElement("circle", { cx: 12, cy: 10, r: 3 })), "Mapa");
      } else if (_media.kind === 'video') {
        inner = /*#__PURE__*/React.createElement("video", {
          src: _media.src + '#t=0.5',
          muted: true,
          playsInline: true,
          preload: "metadata",
          onLoadedMetadata: ev => { const t = ev.currentTarget; if (onMediaRatio && t.videoWidth && t.videoHeight) onMediaRatio(e.id, t.videoWidth / t.videoHeight); }
        });
      } else {
        inner = /*#__PURE__*/React.createElement("img", {
          src: (_prvniNaObrazovce || shownIds.has(String(e.id))) ? (_media.kind === 'img' ? cardImg(e, _media) : _media.src) : undefined,
          className: "mym-lazyimg",
          alt: "",
          loading: _prvniNaObrazovce ? "eager" : "lazy",
          fetchPriority: _prvniNaObrazovce ? "high" : "auto",
          onLoad: ev => { const t = ev.currentTarget; if (onMediaRatio && t.naturalWidth && t.naturalHeight) onMediaRatio(e.id, t.naturalWidth / t.naturalHeight); },
          onError: ev => { const t = ev.currentTarget; if (_media && _media.src && t.src !== _media.src) t.src = _media.src; }
        });
      }
      if (_media.kind === 'video' || _media.kind === 'yt' || _ytNahled) badge = /*#__PURE__*/React.createElement("span", {
        className: "mym-play"
      }, /*#__PURE__*/React.createElement("svg", {
        width: "20",
        height: "20",
        viewBox: "0 0 24 24",
        fill: "#fff"
      }, /*#__PURE__*/React.createElement("path", {
        d: "M8 5v14l11-7z"
      })));
      // Známý poměr stran (uložený, u YouTube náhledu vždy 4:3) drží místo dopředu,
      // takže se karta po donačtení náhledu nezvětší a mřížka nepřeskočí.
      const _arKnown = _ytNahled ? 16 / 9 : _media.kind === 'yt' ? 4 / 3 : (_media.kind === 'img' && e.ar ? e.ar : 0);
      _mediaEl = /*#__PURE__*/React.createElement("div", {
        className: "mym-media",
        style: _arKnown ? { aspectRatio: String(_arKnown) } : undefined
      }, inner, badge);
    }
    return /*#__PURE__*/React.createElement("button", {
      key: e.id,
      "data-id": e.id,
      "data-koncept": e.koncept ? T("Koncept") : undefined,
        "data-nanothings": vyberDoFeedu && canEdit && e.naNothings === true && !e.koncept ? T("Na nothings.me") : undefined, // me599
      onClick: () => cardClick(e),
      "aria-label": _nazevKarty,
      className: "mym-card group" + (_big ? " big" : "") + _selCls + _hlCls,
      style: _cardStyle
    }, _accentEl, _typeEl, _delEl, _pinEl, _selEl, _colRemoveEl, _mediaEl, /*#__PURE__*/React.createElement("div", {
      className: "mym-body"
    }, e.title ? /*#__PURE__*/React.createElement("div", {
      className: "mym-card-title"
    }, e.title) : _prev ? /*#__PURE__*/React.createElement("div", {
      className: "mym-prev mym-prev-lead mym-prev-rich",
      dangerouslySetInnerHTML: { __html: _prevHtml }
    }) : !_subN ? /*#__PURE__*/React.createElement("div", {
      className: "mym-card-title"
    }, /*#__PURE__*/React.createElement("span", { className: "empty" }, T("Bez n\xE1zvu"))) : null, e.title && _prev && /*#__PURE__*/React.createElement("div", {
      className: "mym-prev mym-prev-rich",
      dangerouslySetInnerHTML: { __html: _prevHtml }
    }), _subsPreview, _footEl));
  })), displayed.length > limit && /*#__PURE__*/React.createElement("div", { className: "mym-more" }, /*#__PURE__*/React.createElement("button", { className: "mym-morebtn", "aria-label": T("Další záznamy"), title: T("Další záznamy"), onClick: () => setLimit(l => l + PAGE_SIZE) }, /*#__PURE__*/React.createElement("svg", { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "m6 9 6 6 6-6" })))), selMode && /*#__PURE__*/React.createElement("div", {
    className: "mym-selbar", role: "region", "aria-label": T("Výběr příspěvků")
  },
    // me152: jedna jasná cesta. Křížek zruší výběr, uprostřed je co dělat nebo kolik je vybráno,
    // vpravo jediné hlavní tlačítko. Kolekce a založení nové jsou v panelu nad lištou.
    /*#__PURE__*/React.createElement("button", { type: "button", className: "mym-selbar-x", onClick: exitSelect, title: T("Zrušit výběr"), "aria-label": T("Zrušit výběr") },
      /*#__PURE__*/React.createElement("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M18 6L6 18M6 6l12 12" }))),
    /*#__PURE__*/React.createElement("div", { className: "mym-selbar-stav" },
      /*#__PURE__*/React.createElement("span", { className: "mym-selbar-n", "aria-live": "polite" }, selIds.length ? T("Vybráno: ") + selIds.length : T("Ťukni na příspěvky, které chceš přidat")),
      filtered.length > 1 && /*#__PURE__*/React.createElement("button", {
        type: "button", className: "mym-selbar-vse",
        onClick: () => setSelIds(filtered.every(e => selIds.indexOf(e.id) !== -1) ? [] : filtered.map(e => e.id))
      }, filtered.every(e => selIds.indexOf(e.id) !== -1) ? T("Odznačit vše") : T("Vybrat vše"))),
    /*#__PURE__*/React.createElement("button", {
      type: "button", className: "mym-selbar-btn primary", disabled: !selIds.length, "aria-expanded": colMenu ? "true" : "false",
      onClick: () => { setColMenu(v => !v); if (!cols.length) setSelNazev(''); }
    }, T("Přidat do kolekce")),
    colMenu && selIds.length > 0 && /*#__PURE__*/React.createElement("div", { className: "mym-selpanel" },
      /*#__PURE__*/React.createElement("div", { className: "mym-selpanel-h" }, T("Kam přidat vybrané?")),
      cols.map(c => /*#__PURE__*/React.createElement("button", { key: c.id, type: "button", className: "mym-selpanel-it", onClick: () => pridejVyberDo(c) },
        emojiKolekce(c.emoji) ? /*#__PURE__*/React.createElement("span", { className: "mym-selpanel-ikona", "aria-hidden": "true" }, emojiKolekce(c.emoji)) : /*#__PURE__*/React.createElement("svg", { className: "mym-selpanel-ikona", width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" })),
        /*#__PURE__*/React.createElement("span", null, c.name))),
      selNazev === null ? /*#__PURE__*/React.createElement("button", { type: "button", className: "mym-selpanel-it mym-selpanel-nova", onClick: () => setSelNazev('') },
        /*#__PURE__*/React.createElement("svg", { className: "mym-selpanel-ikona", width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M12 5v14M5 12h14" })),
        /*#__PURE__*/React.createElement("span", null, T("Nová kolekce")))
      : /*#__PURE__*/React.createElement("form", { className: "mym-selpanel-form", onSubmit: ev => { ev.preventDefault(); vytvorZVyberu(); } },
        // me705: the folder beside the name opens the emoji picker (the same one as in Settings)
        /*#__PURE__*/React.createElement("button", { type: "button", className: "kol-ikona mym-selpanel-kolikona" + (selIkonaVyber ? " je-otevrena" : ""), title: T("Ikona kolekce"), "aria-label": T("Ikona kolekce"), "aria-expanded": selIkonaVyber ? "true" : "false", onClick: () => setSelIkonaVyber(v => !v) },
          selIkona ? /*#__PURE__*/React.createElement("span", { "aria-hidden": "true" }, selIkona) : /*#__PURE__*/React.createElement("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" }))),
        /*#__PURE__*/React.createElement("input", {
          ref: selNazevRef,
          type: "text", value: selNazev, maxLength: 60, autoFocus: true, autoComplete: "off",
          placeholder: T("Název nové kolekce"), "aria-label": T("Název nové kolekce"),
          onChange: ev => setSelNazev(ev.target.value),
          onKeyDown: ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); if (cols.length) setSelNazev(null); else setColMenu(false); } }
        }),
        /*#__PURE__*/React.createElement("button", { type: "submit", className: "mym-selbar-btn primary", disabled: !String(selNazev).trim() }, T("Vytvořit")),
        selIkonaVyber && /*#__PURE__*/React.createElement("div", { className: "mym-selpanel-emoji" }, /*#__PURE__*/React.createElement(VyberEmoji, {
          hodnota: selIkona,
          onVyber: z => { setSelIkona(emojiKolekce(z)); setSelIkonaVyber(false); if (selNazevRef.current) selNazevRef.current.focus(); },
          onSlozka: () => { setSelIkona(''); setSelIkonaVyber(false); if (selNazevRef.current) selNazevRef.current.focus(); },
          onZavri: () => setSelIkonaVyber(false)
        }))))), selHlaska && /*#__PURE__*/React.createElement("div", { className: "mym-toast", role: "status" }, selHlaska), undoId && /*#__PURE__*/React.createElement("div", {
    className: "mym-toast"
  }, /*#__PURE__*/React.createElement("span", null, T("Z\xE1znam smaz\xE1n")), /*#__PURE__*/React.createElement("button", {
    onClick: doUndo,
    className: "mym-undo"
  }, T("Vr\xE1tit"))), showTrash && /*#__PURE__*/React.createElement("div", {
    className: "mym-trash-ov",
    onClick: e => { if (e.target === e.currentTarget) setShowTrash(false); }
  }, /*#__PURE__*/React.createElement("div", {
    className: "mym-trash-box"
  }, /*#__PURE__*/React.createElement("div", {
    className: "mym-trash-head"
  }, /*#__PURE__*/React.createElement("span", {
    className: "mym-trash-title"
  }, T("Koš"), deletedList.length > 0 && /*#__PURE__*/React.createElement("span", {
    className: "mym-trash-count"
  }, deletedList.length)), /*#__PURE__*/React.createElement("div", {
    className: "mym-trash-head-actions"
  }, onEmptyTrash && deletedList.length > 0 && (emptyConfirm ? /*#__PURE__*/React.createElement("span", {
    className: "mym-trash-confirm"
  }, /*#__PURE__*/React.createElement("span", { className: "mym-trash-confirm-q" }, T("Vysypat vše natrvalo?")), /*#__PURE__*/React.createElement("button", {
    className: "mym-trash-yes",
    onClick: () => { onEmptyTrash(); setEmptyConfirm(false); }
  }, "Ano, smazat"), /*#__PURE__*/React.createElement("button", {
    className: "mym-trash-no",
    onClick: () => setEmptyConfirm(false)
  }, T("Zpět"))) : /*#__PURE__*/React.createElement("button", {
    className: "mym-trash-empty-btn",
    title: T("Trvale smazat vše v koši"),
    onClick: () => { setPurgeId(null); setEmptyConfirm(true); }
  }, T("Vysypat koš"))), /*#__PURE__*/React.createElement("button", {
    className: "mym-trash-close",
    title: T("Zavř\xEDt"),
    onClick: closeTrash
  }, "×"))), deletedList.length === 0 ? /*#__PURE__*/React.createElement("div", {
    className: "mym-trash-empty"
  }, T("Koš je pr\xE1zdn\xFD.")) : /*#__PURE__*/React.createElement("div", {
    className: "mym-trash-list"
  }, deletedList.map(e => /*#__PURE__*/React.createElement("div", {
    key: e.id,
    className: "mym-trash-row"
  }, /*#__PURE__*/React.createElement("div", {
    className: "mym-trash-info"
  }, /*#__PURE__*/React.createElement("div", {
    className: "mym-trash-name"
  }, _trashLabel(e)), /*#__PURE__*/React.createElement("div", {
    className: "mym-trash-date"
  }, fmtJournalDate(e.date))), purgeId === e.id ? /*#__PURE__*/React.createElement("div", {
    className: "mym-trash-confirm"
  }, /*#__PURE__*/React.createElement("span", { className: "mym-trash-confirm-q" }, "Natrvalo?"), /*#__PURE__*/React.createElement("button", {
    className: "mym-trash-yes",
    onClick: () => { onPurge(e.id); setPurgeId(null); }
  }, "Ano"), /*#__PURE__*/React.createElement("button", {
    className: "mym-trash-no",
    onClick: () => setPurgeId(null)
  }, T("Zpět"))) : /*#__PURE__*/React.createElement("div", {
    className: "mym-trash-rowbtns"
  }, /*#__PURE__*/React.createElement("button", {
    className: "mym-trash-restore",
    onClick: () => onRestore(e.id)
  }, T("Obnovit")), onPurge && /*#__PURE__*/React.createElement("button", {
    className: "mym-trash-purge",
    title: T("Smazat natrvalo"),
    onClick: () => { setEmptyConfirm(false); setPurgeId(e.id); }
  }, /*#__PURE__*/React.createElement("svg", { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }, /*#__PURE__*/React.createElement("path", { d: "M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" })))))))))));
}
/* ---------- me78: adresa záznamu a údaje pro vyhledávače ----------
   Tichý řádek pod štítky. Zavřený ukazuje jen adresu záznamu, otevřený tři pole:
   adresu, titulek a popis. Nevyplněný titulek a popis se berou z názvu a textu. */
/* ---------- me83: náhledový obrázek záznamu ----------
   Tiché místo nahoře na listu. Prázdné je jen nenápadný řádek „+ Náhledový obrázek";
   po nahrání (klik, přetažení, na telefonu i foťák) se obrázek ukáže jako pruh nahoře
   a dvě drobná tlačítka ho dovolí změnit nebo odebrat. Ukládá se do pole cover.
   Když vybraný není, karta si bere první fotku z textu jako dřív. */
function NahledZaznamu({ entry, onUpdate }) {
  const vstup = useRef(null);
  const [nad, setNad] = useState(false);
  const nahraj = soubor => {
    if (!soubor || !/^image\//.test(soubor.type || '')) return;
    uploadImageGetUrl(soubor, url => { if (url && /^https:\/\//i.test(url)) onUpdate({ cover: url, ar: 0 }); });
  };
  const vyber = () => { if (vstup.current) vstup.current.click(); };
  const pretazeni = {
    onDragOver: e => { if (e.dataTransfer && Array.from(e.dataTransfer.types || []).indexOf('Files') !== -1) { e.preventDefault(); setNad(true); } },
    onDragLeave: () => setNad(false),
    onDrop: e => {
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      setNad(false);
      if (f && /^image\//.test(f.type || '')) { e.preventDefault(); e.stopPropagation(); nahraj(f); }
    }
  };
  const pole = /*#__PURE__*/React.createElement("input", {
    ref: vstup, type: "file", accept: "image/*", className: "hidden",
    onChange: e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; nahraj(f); }
  });
  if (!entry.cover) {
    return /*#__PURE__*/React.createElement("div", { className: "jrn-nahled" + (nad ? " nad" : ""), ...pretazeni },
      /*#__PURE__*/React.createElement("button", { type: "button", className: "jrn-nahled-pridat", onClick: vyber, title: T("Obrázek pro kartu ve výpisu a náhled při sdílení") },
        /*#__PURE__*/React.createElement("svg", { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" },
          /*#__PURE__*/React.createElement("rect", { x: 3, y: 5, width: 18, height: 14, rx: 2 }),
          /*#__PURE__*/React.createElement("circle", { cx: 8.5, cy: 10, r: 1.6 }),
          /*#__PURE__*/React.createElement("path", { d: "M21 16l-5-5-8 8" })),
        /*#__PURE__*/React.createElement("span", null, T("Náhledový obrázek"))),
      pole);
  }
  return /*#__PURE__*/React.createElement("figure", { className: "jrn-nahled ma" + (nad ? " nad" : ""), ...pretazeni },
    /*#__PURE__*/React.createElement("img", { src: detailImg(entry.cover), alt: "", onError: e => { const t = e.currentTarget; if (t.src !== entry.cover) t.src = entry.cover; } }),
    /*#__PURE__*/React.createElement("div", { className: "jrn-nahled-akce" },
      /*#__PURE__*/React.createElement("button", { type: "button", onClick: vyber }, T("Změnit")),
      /*#__PURE__*/React.createElement("button", { type: "button", onClick: () => onUpdate({ cover: '', ar: 0 }) }, T("Odebrat"))),
    pole);
}
/* me599: per-post choice for the shared feed (nothings.me front page and Journals). Shown only when
   the journal is shown on nothings.me and Settings say "Only chosen". Field naNothings: true/false. */
function NaNothingsZaznamu({ entry, onUpdate, zapnuto }) {
  if (!zapnuto || entry.page) return null;
  const ano = entry.naNothings === true;
  return /*#__PURE__*/React.createElement("button", {
    type: "button",
    className: "jrn-feedchip" + (ano ? " on" : ""),
    "aria-pressed": ano ? "true" : "false",
    title: ano ? T("Je na nothings.me. Kliknutím ho odebereš.") : T("Ukázat tenhle příspěvek na nothings.me"),
    onClick: () => onUpdate({ naNothings: !ano })
  }, ano ? "\u2713 nothings.me" : "+ nothings.me");
}
/* me647: jak vypadá tenhle příspěvek na zdi. U fotky dvě malé karty (Jen fotka / Fotka a slova)
   místo zaškrtávátka; ve výchozím stavu platí volba deníku (Nastavení → Text na kartách), jiná volba
   je výjimka jen pro tenhle příspěvek (kartaText), návrat na volbu deníku výjimku smaže (null).
   Barva karty stojí vedle: u fotky se ukáže jen pod fotkou, tedy jen s viditelnými slovy. */
function VzhledKartyZaznamu({ entry, onUpdate, vychozi }) {
  const jeOdkaz = /class=["'][^"']*linkcard/i.test(entry.notes || '');
  const medium = entry.cover ? { kind: 'img' } : journalMedia(entry.notes || '');
  const jeFoto = !VYPIS_JEN_TEXT && !jeOdkaz && !!medium && medium.kind === 'img';
  const vlastni = entry.kartaText === true || entry.kartaText === false;
  const ted = vlastni ? entry.kartaText : !!vychozi;
  const nastav = v => onUpdate({ kartaText: v === !!vychozi ? null : v });
  const barvy = /*#__PURE__*/React.createElement("div", { className: "jrn-barvy" + (jeFoto && !ted ? " ztlum" : "") },
    /*#__PURE__*/React.createElement("span", { className: "jrn-vzhled-popis" }, T("Barva")),
    /*#__PURE__*/React.createElement("div", { className: "jrn-barvy-tecky", role: "radiogroup", "aria-label": T("Barva karty") }, HL_LIST.map(([k, label]) => /*#__PURE__*/React.createElement("button", {
      key: k || 'none', type: "button", role: "radio", "aria-checked": (entry.hl || '') === k ? "true" : "false",
      onClick: () => onUpdate({ hl: k }),
      title: T("Barva karty") + ": " + T(label),
      className: "jrn-barva" + ((entry.hl || '') === k ? " on" : "") + (k ? "" : " bez"),
      style: k ? { background: HL[k] } : {}
    }))),
    jeFoto && !ted && /*#__PURE__*/React.createElement("small", null, T("Ukáže se pod fotkou, když jsou na kartě slova.")));
  if (!jeFoto) return /*#__PURE__*/React.createElement("div", { className: "jrn-vzhled" }, barvy);
  const src = cardImg(entry, medium);
  const nadpis = String(entry.title || '').trim();
  const volba = (hodnota, popis, obsah) => /*#__PURE__*/React.createElement("button", {
    type: "button", role: "radio", "aria-checked": ted === hodnota ? "true" : "false",
    className: "jrn-volba" + (ted === hodnota ? " on" : ""), onClick: () => nastav(hodnota)
  }, /*#__PURE__*/React.createElement("span", { className: "jrn-mini" + (hodnota ? " se-slovy" : ""), style: hodnota && entry.hl && HL[entry.hl] ? { background: HL[entry.hl] } : undefined, "aria-hidden": "true" },
    src ? /*#__PURE__*/React.createElement("img", { src: src, alt: "", loading: "lazy" }) : /*#__PURE__*/React.createElement("span", { className: "jrn-mini-foto" }),
    obsah), /*#__PURE__*/React.createElement("span", { className: "jrn-volba-nazev" }, popis));
  return /*#__PURE__*/React.createElement("div", { className: "jrn-vzhled" },
    /*#__PURE__*/React.createElement("div", { className: "jrn-nazdi" },
      /*#__PURE__*/React.createElement("span", { className: "jrn-vzhled-popis" }, T("Na zdi")),
      /*#__PURE__*/React.createElement("div", { className: "jrn-volby", role: "radiogroup", "aria-label": T("Jak příspěvek vypadá na zdi deníku") },
        volba(false, T("Jen fotka"), /*#__PURE__*/React.createElement("span", { className: "jrn-mini-znacka" }, /*#__PURE__*/React.createElement("i", null))),
        volba(true, T("Fotka a slova"), /*#__PURE__*/React.createElement("span", { className: "jrn-mini-slova" },
          nadpis && /*#__PURE__*/React.createElement("b", null, nadpis), /*#__PURE__*/React.createElement("i", null), /*#__PURE__*/React.createElement("i", null)))),
      vlastni && /*#__PURE__*/React.createElement("span", { className: "jrn-karta-text-pozn" }, T("jen u tohoto příspěvku"))),
    barvy);
}
/* me647: kolekce a štítky příspěvku. V řádku jsou jen ty, které příspěvek má (ťuknutím se nic
   neodebere), a „+ Přidat“. To otevře výběr: na telefonu panel zespodu, na počítači okno nad
   tlačítkem. Kolekce všechny, štítky jen šest nejpoužívanějších plus ty, které příspěvek má,
   zbytek pod „Všechny štítky“ nebo hledáním. Nový název nabídne novou kolekci i nový štítek. */
function ZarazeniZaznamu({ entry, onUpdate, allEntries, allTags, addTag, kolekce, vKolekci, dejDoKolekce, vyndejZKolekce, pridejKolekci, feed }) {
  const jeMobil = useJeMobil();
  const [otevreno, setOtevreno] = useState(false);
  const [hledam, setHledam] = useState('');
  const [vse, setVse] = useState(false);
  const [dole, setDole] = useState(0);
  const obalRef = useRef(null);
  const panelRef = useRef(null);
  const zavri = () => { setOtevreno(false); setHledam(''); setVse(false); };
  const kn = s => String(s || '').trim().toLowerCase();
  const tagy = entry.tags || [];
  const maTag = t => tagy.some(x => kn(x) === kn(t));
  const ikona = c => emojiKolekce(c.emoji) ? /*#__PURE__*/React.createElement("span", { className: "jrn-kol-ikona", "aria-hidden": "true" }, emojiKolekce(c.emoji)) : /*#__PURE__*/React.createElement("svg", { className: "jrn-kol-ikona", width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" }));
  // zavření: Esc, klik mimo (počítač); na telefonu panel drží nad klávesnicí
  useEffect(() => {
    if (!otevreno) return;
    const esc = e => { if (e.key === 'Escape') { e.stopPropagation(); zavri(); } };
    const mimo = e => { if (!jeMobil && obalRef.current && !obalRef.current.contains(e.target)) zavri(); };
    document.addEventListener('keydown', esc, true);
    document.addEventListener('mousedown', mimo);
    const vv = window.visualViewport;
    const poloha = () => { if (vv) setDole(Math.max(0, window.innerHeight - vv.height - vv.offsetTop)); };
    if (jeMobil && vv) { poloha(); vv.addEventListener('resize', poloha); vv.addEventListener('scroll', poloha); }
    return () => {
      document.removeEventListener('keydown', esc, true);
      document.removeEventListener('mousedown', mimo);
      if (vv) { vv.removeEventListener('resize', poloha); vv.removeEventListener('scroll', poloha); }
    };
  }, [otevreno, jeMobil]);
  // štítky deníku seřazené podle počtu příspěvků
  const poradi = React.useMemo(() => {
    const pocet = {};
    (allEntries || []).forEach(e => { if (!e || e.deleted) return; (e.tags || []).forEach(t => { const k = kn(t); if (!k) return; if (!pocet[k]) pocet[k] = { nazev: t, n: 0 }; pocet[k].n++; }); });
    (allTags || []).forEach(t => { const k = kn(t); if (k && !pocet[k]) pocet[k] = { nazev: t, n: 0 }; });
    return Object.values(pocet).sort((a, b) => b.n - a.n || a.nazev.localeCompare(b.nazev));
  }, [allEntries, allTags]);
  const q = kn(hledam.replace(/^#/, ''));
  let ukaz, zbyva = 0;
  if (q) ukaz = poradi.filter(x => kn(x.nazev).indexOf(q) !== -1).map(x => x.nazev).slice(0, 24);
  else {
    const nahore = poradi.slice(0, 6).map(x => x.nazev);
    const pridat = poradi.filter(x => maTag(x.nazev) && nahore.every(n => kn(n) !== kn(x.nazev))).map(x => x.nazev);
    tagy.forEach(t => { if (!poradi.some(x => kn(x.nazev) === kn(t))) pridat.push(t); });
    ukaz = vse ? poradi.map(x => x.nazev) : nahore.concat(pridat);
    zbyva = vse ? 0 : poradi.length - ukaz.filter(t => poradi.some(x => kn(x.nazev) === kn(t))).length;
  }
  const kolUkaz = (kolekce || []).filter(c => !q || kn(c.name).indexOf(q) !== -1);
  const novaKol = kolekce && q && !(kolekce || []).some(c => kn(c.name) === q);
  const novyTag = q && !poradi.some(x => kn(x.nazev) === q) && !maTag(q);
  const cisty = hledam.replace(/^#/, '').replace(/\s+/g, ' ').trim();
  const prepniTag = t => { if (maTag(t)) onUpdate({ tags: tagy.filter(x => kn(x) !== kn(t)) }); else addTag(t); };
  const prepniKol = c => { if (vKolekci(c)) vyndejZKolekce(c.id); else dejDoKolekce(c.id); };
  const enter = () => {
    if (!q) return;
    const je = poradi.find(x => kn(x.nazev) === q);
    if (je) { if (!maTag(je.nazev)) addTag(je.nazev); } else addTag(cisty);
    setHledam('');
  };
  const vybrane = [
    ...(kolekce || []).filter(vKolekci).map(c => /*#__PURE__*/React.createElement("span", { key: 'k-' + c.id, className: "jrn-kolchip" }, ikona(c), /*#__PURE__*/React.createElement("span", { className: "jrn-kolnazev" }, c.name))),
    ...tagy.map(t => /*#__PURE__*/React.createElement("span", { key: 't-' + t, className: "jrn-tagchip" }, '#' + t))
  ];
  const panel = otevreno && /*#__PURE__*/React.createElement("div", {
    ref: panelRef, className: "jrn-vyber " + (jeMobil ? "je-list" : "je-okno"), role: "dialog", "aria-label": T("Kolekce a štítky"),
    style: jeMobil ? { bottom: dole + 'px' } : undefined
  },
    jeMobil && /*#__PURE__*/React.createElement("span", { className: "jrn-vyber-uchyt", "aria-hidden": "true" }),
    /*#__PURE__*/React.createElement("div", { className: "jrn-vyber-hlava" },
      /*#__PURE__*/React.createElement("span", null, kolekce ? T("Kolekce a štítky") : T("Štítky")),
      /*#__PURE__*/React.createElement("button", { type: "button", onClick: zavri }, T("Hotovo"))),
    /*#__PURE__*/React.createElement("input", {
      className: "jrn-vyber-hledat", value: hledam, autoFocus: !jeMobil, maxLength: 60, autoComplete: "off", autoCapitalize: "none", spellCheck: false,
      placeholder: T("Najít nebo vytvořit…"), "aria-label": T("Najít nebo vytvořit…"),
      onChange: e => setHledam(e.target.value),
      onKeyDown: e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); enter(); } }
    }),
    kolekce && (kolUkaz.length > 0 || novaKol) && /*#__PURE__*/React.createElement("div", { className: "jrn-vyber-sekce" }, T("Tvoje kolekce")),
    kolekce && kolUkaz.map(c => /*#__PURE__*/React.createElement("button", {
      key: c.id, type: "button", className: "jrn-vyber-kol" + (vKolekci(c) ? " on" : ""), "aria-pressed": vKolekci(c) ? "true" : "false", onClick: () => prepniKol(c)
    }, ikona(c), /*#__PURE__*/React.createElement("span", { className: "jrn-kolnazev" }, c.name), vKolekci(c) && /*#__PURE__*/React.createElement("span", { className: "jrn-vyber-ok", "aria-hidden": "true" }, "✓"))),
    novaKol && /*#__PURE__*/React.createElement("button", { type: "button", className: "jrn-vyber-nova", onClick: () => { pridejKolekci(cisty); setHledam(''); } },
      "＋ " + T("Nová kolekce") + ": ", /*#__PURE__*/React.createElement("b", null, cisty)),
    (ukaz.length > 0 || novyTag) && /*#__PURE__*/React.createElement("div", { className: "jrn-vyber-sekce" }, T("Štítky")),
    ukaz.length > 0 && /*#__PURE__*/React.createElement("div", { className: "jrn-vyber-tagy" }, ukaz.map(t => /*#__PURE__*/React.createElement("button", {
      key: t, type: "button", className: "jrn-vyber-tag" + (maTag(t) ? " on" : ""), "aria-pressed": maTag(t) ? "true" : "false", onClick: () => prepniTag(t)
    }, (maTag(t) ? "✓ " : "") + '#' + t))),
    zbyva > 0 && /*#__PURE__*/React.createElement("button", { type: "button", className: "jrn-vyber-vse", onClick: () => setVse(true) }, T("Všechny štítky") + " (" + poradi.length + ")"),
    novyTag && /*#__PURE__*/React.createElement("button", { type: "button", className: "jrn-vyber-nova", onClick: () => { addTag(cisty); setHledam(''); } },
      "＋ " + T("Nový štítek") + ": ", /*#__PURE__*/React.createElement("b", null, '#' + cisty)),
    q && !kolUkaz.length && !ukaz.length && !novaKol && !novyTag && /*#__PURE__*/React.createElement("p", { className: "jrn-vyber-nic" }, T("Už ho má.")));
  return /*#__PURE__*/React.createElement("div", { className: "jrn-zarazeni", ref: obalRef },
    vybrane,
    /*#__PURE__*/React.createElement("button", {
      type: "button", className: "jrn-pridat", "aria-expanded": otevreno ? "true" : "false",
      onClick: () => otevreno ? zavri() : setOtevreno(true)
    }, vybrane.length ? T("+ Přidat") : (kolekce ? T("+ Přidat do kolekce nebo štítek") : T("+ Přidat štítek"))),
    feed,
    otevreno && jeMobil && /*#__PURE__*/React.createElement("div", { className: "jrn-vyber-zaves", onClick: zavri, "aria-hidden": "true" }),
    panel);
}
/* me514: Náhled ve vyhledávači nad políčky SEO (záznam i stránka). Ukazuje, co se opravdu použije:
   prázdné políčko = náhradní titulek / popis, šedě. Délku hlídá CSS (titulek 1 řádek, popis 2). */
function NahledVeVyhledavaci({ adresa, titulek, nahradniTitulek, popis, nahradniPopis }) {
  const t = String(titulek || '').trim(), p = String(popis || '').trim();
  const casti = String(adresa || '').split('/').filter(Boolean);
  return /*#__PURE__*/React.createElement("div", { className: "seo-nahled", "aria-label": T("Náhled ve vyhledávači") },
    /*#__PURE__*/React.createElement("span", { className: "seo-nahled-popisek" }, T("Takhle to uvidí vyhledávač")),
    /*#__PURE__*/React.createElement("span", { className: "seo-nahled-adresa" }, casti.join(' › ')),
    /*#__PURE__*/React.createElement("span", { className: "seo-nahled-titulek" + (t ? "" : " je-nahradni") }, t || nahradniTitulek || T("Bez názvu")),
    /*#__PURE__*/React.createElement("span", { className: "seo-nahled-popis" + (p ? "" : " je-nahradni") }, p || nahradniPopis || T("Vyhledávač si popis vybere sám z textu.")));
}
/* me514: Adresa a vyhledávače u stránky, stejný oddíl jako u záznamu (SeoZaznamu). Hodnoty jsou
   v rozepsaných polích editoru stránky a ukládají se tlačítkem Uložit spolu s textem. */
function SeoStranky({ slug, setSlug, titulek, setTitulek, popis, setPopis, nazev, puvodniSlug, nahradniPopis }) {
  const [otevreno, setOtevreno] = useState(false);
  const zaklad = location.host + (DENIK_ZAKLAD || '') + '/';
  const nahradniTitulek = String(nazev || '').trim() ? String(nazev).trim().slice(0, 60) + ' \u00b7 nothings' : '';
  return /*#__PURE__*/React.createElement("div", { className: "jrn-seo se-seo" },
    /*#__PURE__*/React.createElement("button", { type: "button", className: "jrn-seo-hlava", "aria-expanded": otevreno ? "true" : "false", onClick: () => setOtevreno(o => !o) },
      /*#__PURE__*/React.createElement("span", { className: "jrn-seo-nazev" }, T("Adresa a vyhledávače")),
      slug && !otevreno ? /*#__PURE__*/React.createElement("span", { className: "jrn-seo-adresa" }, zaklad + slug) : null),
    otevreno && /*#__PURE__*/React.createElement("div", { className: "jrn-seo-telo" },
      /*#__PURE__*/React.createElement(NahledVeVyhledavaci, { adresa: zaklad + (slug || ''), titulek: titulek, nahradniTitulek: nahradniTitulek, popis: popis, nahradniPopis: nahradniPopis }),
      /*#__PURE__*/React.createElement("label", { className: "jrn-seo-pole" }, T("Adresa stránky"),
        /*#__PURE__*/React.createElement("span", { className: "jrn-seo-radek" },
          /*#__PURE__*/React.createElement("span", { className: "jrn-seo-zaklad" }, zaklad),
          /*#__PURE__*/React.createElement("input", { value: slug, maxLength: 80, spellCheck: false, autoCapitalize: "none", autoCorrect: "off", autoComplete: "off", placeholder: cleanPageSlug(nazev) || "odkazy", onChange: e => setSlug(cleanPageSlug(e.target.value)), "aria-label": T("Adresa stránky") })),
        /*#__PURE__*/React.createElement("span", { className: "jrn-seo-napoveda" }, puvodniSlug && slug !== puvodniSlug ? T("Stará adresa bude fungovat dál.") : T("Malá písmena, číslice a pomlčky."))),
      /*#__PURE__*/React.createElement("label", { className: "jrn-seo-pole" }, T("Titulek pro vyhledávače"),
        /*#__PURE__*/React.createElement("input", { value: titulek, maxLength: 70, autoComplete: "off", placeholder: nahradniTitulek, onChange: e => setTitulek(e.target.value) }),
        /*#__PURE__*/React.createElement("span", { className: "jrn-seo-napoveda" }, titulek.length + "/70")),
      /*#__PURE__*/React.createElement("label", { className: "jrn-seo-pole" }, T("Popis pro vyhledávače"),
        /*#__PURE__*/React.createElement("textarea", { value: popis, maxLength: 180, rows: 3, placeholder: nahradniPopis || T("Stručně popiš, co návštěvník na této stránce najde."), onChange: e => setPopis(e.target.value) }),
        /*#__PURE__*/React.createElement("span", { className: "jrn-seo-napoveda" }, popis.length + "/180")),
      /*#__PURE__*/React.createElement("p", { className: "jrn-seo-pozn" }, T("Jestli je stránka v menu nebo v patičce, přepneš v menu ≡ → Stránky."))));
}
function SeoZaznamu({ entry, onUpdate, allEntries, obsazeneAdresy }) {
  const [otevreno, setOtevreno] = useState(false);
  const [slug, setSlug] = useState(entry.slug || '');
  const [tit, setTit] = useState(entry.seoTitulek || '');
  const [pop, setPop] = useState(entry.seoPopis || '');
  useEffect(() => { setOtevreno(false); }, [entry.id]);
  useEffect(() => { setSlug(entry.slug || ''); }, [entry.id, entry.slug]);
  useEffect(() => { setTit(entry.seoTitulek || ''); setPop(entry.seoPopis || ''); }, [entry.id]);
  const ulozSlug = () => {
    // prázdné pole = adresa z názvu; obsazená adresa dostane -2, -3…
    const novy = volnySlugZaznamu(slug || entry.title, entry.id, allEntries, obsazeneAdresy);
    setSlug(novy);
    if (novy !== (entry.slug || '')) onUpdate({ slug: novy });
  };
  const ulozText = (klic, hodnota, max) => {
    const cista = String(hodnota || '').replace(/\s+/g, ' ').trim().slice(0, max);
    if (cista !== (entry[klic] || '')) onUpdate({ [klic]: cista });
  };
  const zaklad = location.host + (DENIK_ZAKLAD || '') + '/';
  const poEnteru = e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } };
  return /*#__PURE__*/React.createElement("div", { className: "jrn-seo" },
    /*#__PURE__*/React.createElement("button", {
      type: "button", className: "jrn-seo-hlava", "aria-expanded": otevreno ? "true" : "false",
      onClick: () => setOtevreno(o => !o)
    },
      /*#__PURE__*/React.createElement("span", { className: "jrn-seo-nazev" }, T("Adresa a vyhledávače")),
      entry.slug && !otevreno ? /*#__PURE__*/React.createElement("span", { className: "jrn-seo-adresa" }, zaklad + entry.slug) : null),
    otevreno && /*#__PURE__*/React.createElement("div", { className: "jrn-seo-telo" },
      /*#__PURE__*/React.createElement(NahledVeVyhledavaci, { adresa: zaklad + (slug || cleanPageSlug(entry.title) || ''), titulek: tit, nahradniTitulek: titulekZaznamu({ title: entry.title }), popis: pop, nahradniPopis: popisZeZaznamu(entry, 160) }),
      /*#__PURE__*/React.createElement("label", { className: "jrn-seo-pole" }, T("Adresa záznamu"),
        /*#__PURE__*/React.createElement("span", { className: "jrn-seo-radek" },
          /*#__PURE__*/React.createElement("span", { className: "jrn-seo-zaklad" }, zaklad),
          /*#__PURE__*/React.createElement("input", {
            value: slug, maxLength: 70, spellCheck: false, autoCapitalize: "none", autoCorrect: "off",
            placeholder: cleanPageSlug(entry.title) || T("nazev-zaznamu"),
            onChange: e => setSlug(e.target.value), onBlur: ulozSlug, onKeyDown: poEnteru,
            "aria-label": T("Adresa záznamu")
          })),
        /*#__PURE__*/React.createElement("span", { className: "jrn-seo-napoveda" }, T("Malá písmena, číslice a pomlčky. Prázdné pole vezme adresu z názvu."))),
      /*#__PURE__*/React.createElement("label", { className: "jrn-seo-pole" }, T("Titulek pro vyhledávače"),
        /*#__PURE__*/React.createElement("input", {
          value: tit, maxLength: 70, placeholder: titulekZaznamu({ title: entry.title }),
          onChange: e => setTit(e.target.value), onBlur: () => ulozText('seoTitulek', tit, 70), onKeyDown: poEnteru
        }),
        /*#__PURE__*/React.createElement("span", { className: "jrn-seo-napoveda" }, tit.length + "/70")),
      /*#__PURE__*/React.createElement("label", { className: "jrn-seo-pole" }, T("Popis pro vyhledávače"),
        /*#__PURE__*/React.createElement("textarea", {
          value: pop, maxLength: 180, rows: 3, placeholder: popisZeZaznamu(entry, 160),
          onChange: e => setPop(e.target.value), onBlur: () => ulozText('seoPopis', pop, 180)
        }),
        /*#__PURE__*/React.createElement("span", { className: "jrn-seo-napoveda" }, pop.length + "/180")),
      /*#__PURE__*/React.createElement("p", { className: "jrn-seo-pozn" }, T("Ve vyhledávačích se záznam objeví, jen když je v Nastavení zapnuto „Ukazovat ve vyhledávačích“."))));
}
const kurzorDoNadpisu = () => { try { return window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 640px)').matches; } catch (e) { return false; } };
function JournalDetail({
  kartyText = false,
  vyberDoFeedu = false,
  entry,
  onUpdate,
  onDelete,
  onBack,
  zpetNa = '',
  onHome,
  allTags,
  allEntries,
  obsazeneAdresy,
  onOpen,
  onToTask,
  linkedTask,
  onOpenTask,
  collections,
  setCollections,
  onKoncept,
  onPotvrd = null,
  odkazy = null
}) {
  // Kolekce přímo v editoru (dole vedle štítků): do které kolekce záznam patří, jde tu
  // přidat, odebrat i založit novou. Příslušnost se počítá stejně jako v přehledu:
  // ručně přidaný záznam, nebo záznam se štítkem, podle kterého se kolekce plní.
  const [kolVal, setKolVal] = useState('');
  const [kolOtevreno, setKolOtevreno] = useState(false);
  const _kn = s => String(s || '').trim().toLowerCase();
  const kolekce = collections || [];
  const _poStitku = c => (entry.tags || []).some(t => (c.tags || []).some(ct => _kn(ct) === _kn(t)));
  const vKolekci = c => (c.excludeIds || []).indexOf(entry.id) === -1 && ((c.entryIds || []).indexOf(entry.id) !== -1 || _poStitku(c));
  const dejDoKolekce = id => setCollections(kolekce.map(c => {
    if (c.id !== id) return c;
    const n = { ...c, entryIds: (c.entryIds || []).indexOf(entry.id) === -1 ? [...(c.entryIds || []), entry.id] : c.entryIds };
    if (c.excludeIds) n.excludeIds = c.excludeIds.filter(x => x !== entry.id);
    return n;
  }));
  const vyndejZKolekce = id => setCollections(kolekce.map(c => {
    if (c.id !== id) return c;
    const n = { ...c, entryIds: (c.entryIds || []).filter(x => x !== entry.id) };
    // kolekce plněná štítkem by záznam vzala zpátky: zapamatuje si, že tenhle v ní být nemá
    if (_poStitku(c) && (c.excludeIds || []).indexOf(entry.id) === -1) n.excludeIds = [...(c.excludeIds || []), entry.id];
    return n;
  }));
  const pridejKolekci = raw => {
    const nm = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    setKolVal('');
    if (!nm) return;
    const je = kolekce.find(c => _kn(c.name) === _kn(nm));
    if (je) { if (!vKolekci(je)) dejDoKolekce(je.id); return; }
    setCollections([...kolekce, { id: uid(), name: nm, entryIds: [entry.id], tags: [] }]);
  };
  // me78: záznam s názvem dostane adresu sám (jednou, pak se už nemění, aby
  // odkazy na něj vydržely). Bez názvu adresu nemá a zůstává na #journal/<id>.
  const dejAdresu = () => {
    if (entry.slug || !String(entry.title || '').trim()) return;
    const slug = volnySlugZaznamu(entry.title, entry.id, allEntries, obsazeneAdresy);
    if (slug) onUpdate({ slug: slug });
  };
  useEffect(() => { dejAdresu(); }, [entry.id]);
  // me781: a new, empty post opens with the cursor in the title, only with a mouse (on a phone the keyboard would cover half of the screen)
  const nadpisRef = useRef(null);
  useEffect(() => {
    if (!entry.koncept || entry.title || entry.cover || String(entry.notes || '').replace(/<br\s*\/?>|<\/?(p|div)[^>]*>|&nbsp;|\s/gi, '')) return;
    if (kurzorDoNadpisu() && nadpisRef.current) nadpisRef.current.focus({ preventScroll: true });
  }, [entry.id]);
  const notesRef = useRef(null);
  const mediaWrapRef = useRef(null); // obal sekce s hlavním náhledem
  const mediaRef = useRef(null);     // místo, kam se vkládá hlavní náhled
  const fileRef = useRef(null);
  const [tagVal, setTagVal] = useState('');
  const [titleUrlDraft, setTitleUrlDraft] = useState(entry.titleUrl || '');
  const [titleUrlOpen, setTitleUrlOpen] = useState(false); // pole odkazu názvu je schované za ikonou u nadpisu
  useEffect(() => { setTitleUrlDraft(entry.titleUrl || ''); setTitleUrlOpen(false); }, [entry.id]);
  const saveTitleUrl = () => {
    const raw = titleUrlDraft.trim();
    const candidate = raw && !/^[a-z][a-z\d+.-]*:/i.test(raw) ? 'https://' + raw : raw;
    const valid = candidate ? safeRichUrl(candidate, 'href') : '';
    if (candidate && !/^https?:\/\//i.test(valid)) { alert('Zadej platný webový odkaz (https://…).'); return; }
    setTitleUrlDraft(valid);
    if ((entry.titleUrl || '') !== valid) onUpdate({ titleUrl: valid });
  };
  const lomitko = useRef(null); // me784: what the / button on a phone does
  const linkDraftKey = 'nothings-link-draft-' + entry.id;
  const initialLinkDraft = () => {
    try { return JSON.parse(sessionStorage.getItem(linkDraftKey) || '{}'); } catch (e) { return {}; }
  };
  const [linkForm, setLinkForm] = useState(() => !!initialLinkDraft().mode);
  const [linkKind, setLinkKind] = useState(() => initialLinkDraft().mode === 'preview' || initialLinkDraft().mode === 'custom' || initialLinkDraft().kind === 'card' ? 'card' : 'text');
  const [linkUrl, setLinkUrl] = useState(() => initialLinkDraft().url || '');
  const [linkLabel, setLinkLabel] = useState(() => initialLinkDraft().label || '');
  const [linkExcerpt, setLinkExcerpt] = useState(() => initialLinkDraft().excerpt || '');
  const [editingPreview, setEditingPreview] = useState(false);
  const editingCardRef = useRef(null);
  const linkRangeRef = useRef(null); // me483: kam vložit textový odkaz
  useEffect(() => {
    try {
      if (linkForm) sessionStorage.setItem(linkDraftKey, JSON.stringify({ mode: true, kind: linkKind, url: linkUrl, label: linkLabel, excerpt: linkExcerpt }));
      else sessionStorage.removeItem(linkDraftKey);
    } catch (e) {}
  }, [linkDraftKey, linkForm, linkKind, linkUrl, linkLabel, linkExcerpt]);
  const [linkFile, setLinkFile] = useState(null);
  const [linkError, setLinkError] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);
  const linkFileRef = useRef(null);
  const [lightbox, setLightbox] = useState(null); // zvětšená fotka na celou obrazovku
  const addTag = raw => {
    const v = (raw || '').replace(/^#/, '').trim();
    setTagVal('');
    if (!v) return;
    const cur = entry.tags || [];
    if (!cur.some(t => t.toLowerCase() === v.toLowerCase())) onUpdate({
      tags: [...cur, v]
    });
  };
  // hlavní náhled (odkaz / YouTube / mapa / video) žije ve vlastní sekci nad textem
  const MEDIA_SEL = '.linkcard, .ytembed, .mapembed, video';
  // vrátí innerHTML elementu bez přehraných YouTube iframců (aby se po načtení samy nespouštěly)
  const cleanHtml = el => {
    if (!el) return '';
    if (el.querySelector('.ytembed iframe')) {
      const clone = el.cloneNode(true);
      clone.querySelectorAll('.ytembed').forEach(b => {
        b.classList.remove('playing');
        b.querySelectorAll('iframe').forEach(f => f.remove());
      });
      return sanitizeRichHtml(clone.innerHTML);
    }
    return sanitizeRichHtml(el.innerHTML);
  };
  // do uloženého HTML dáváme náhled vždy první (sekce je nezávislá na pozici v textu)
  const collectNotes = () => cleanHtml(mediaRef.current) + cleanHtml(notesRef.current);
  const updateMediaVis = () => {
    if (mediaWrapRef.current) mediaWrapRef.current.classList.toggle('has', !!(mediaRef.current && mediaRef.current.querySelector(MEDIA_SEL + ', .attwait, .attfail')));
    if (mediaWrapRef.current) mediaWrapRef.current.classList.toggle('has-link', !!(mediaRef.current && mediaRef.current.querySelector('.linkcard, .ytembed')));
  };
  // přesune hlavní náhled z textu do vlastní sekce (jen jeden; další odkazy zůstanou v textu)
  const hoistMedia = () => {
    const ed = notesRef.current,
      mz = mediaRef.current;
    if (!ed || !mz) return;
    if (!mz.querySelector(MEDIA_SEL)) {
      let node = ed.querySelector(MEDIA_SEL);
      if (node) {
        if (node.tagName === 'VIDEO') {
          const p = node.parentElement;
          if (p && p !== ed && p.children.length === 1 && !(p.textContent || '').trim()) node = p;
        }
        mz.appendChild(node);
      }
    }
    updateMediaVis();
  };
  const removeMedia = () => {
    if (mediaRef.current) mediaRef.current.innerHTML = '';
    updateMediaVis();
    if (notesRef.current) onUpdate({ notes: collectNotes() });
  };
  const onMediaClick = e => {
    const photo = lightboxTarget(e);
    if (photo) { setLightbox(photo); return; }
    const yt = e.target.closest && e.target.closest('.ytembed');
    if (yt) {
      e.preventDefault();
      playYt(yt);
    }
  };
  const sync = () => {
    if (!notesRef.current) return;
    hoistMedia();
    onUpdate({ notes: collectNotes() });
  };
  const playYt = box => {
    if (!box || box.querySelector('iframe')) return;
    const id = box.getAttribute('data-ytid');
    if (!id) return;
    const thumb = box.querySelector('.yt-thumb') || box;
    const ifr = document.createElement('iframe');
    ifr.src = 'https://www.youtube.com/embed/' + id + '?autoplay=1&rel=0';
    ifr.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
    ifr.setAttribute('allowfullscreen', '');
    thumb.appendChild(ifr);
    box.classList.add('playing');
  };
  // me784: links inside the journal are written with "/" (OdkazDovnitr in odkazy.js); the old [[ ]] is gone
  const onNotesInput = () => syncSoon();
  const onEditorClick = e => {
    const photo = lightboxTarget(e);
    if (photo) { e.preventDefault(); setLightbox(photo); return; }
    // me784: the words of a link can be rewritten, so a click only puts the cursor there; Cmd/Ctrl + click opens it
    const a = e.target.closest && e.target.closest('a.jlink');
    if (a) {
      e.preventDefault();
      if ((e.metaKey || e.ctrlKey) && odkazy) { const c = cilOdkazu(a.getAttribute('data-jid') || '', a.getAttribute('href') || '', odkazy.ctx); if (c && !c.chybi) { flush(); odkazy.onCil(c); } }
      return;
    }
    const yt = e.target.closest && e.target.closest('.ytembed');
    if (yt) {
      e.preventDefault();
      playYt(yt);
      return;
    }
    focusEnd(e);
  };
  // pojistka: za posledním náhledem/obrázkem/galerií (contenteditable=false) musí být prázdný psací řádek
  const ensureTail = () => {
    const ed = notesRef.current;
    if (!ed) return;
    const last = ed.lastChild;
    const isEmbed = el => el && el.nodeType === 1 && (el.getAttribute && el.getAttribute('contenteditable') === 'false' || el.classList && (el.classList.contains('linkcard') || el.classList.contains('rte-gallery') || el.classList.contains('mapembed')) || el.tagName === 'IMG');
    const isImgBlock = el => el && el.nodeType === 1 && el.tagName === 'DIV' && el.querySelector && el.querySelector('img') && !(el.textContent || '').trim();
    if (!last || isEmbed(last) || isImgBlock(last)) {
      const d = document.createElement('div');
      d.appendChild(document.createElement('br'));
      ed.appendChild(d);
    }
  };
  const focusEnd = e => {
    const ed = notesRef.current;
    if (!ed || e.target !== ed) return; // jen klik do prázdné plochy editoru
    // Tažení myší přes konec řádku skončí taky „klikem" do prázdné plochy. Je-li něco
    // označené, není to klik do prázdna a označení se nesmí zrušit.
    const vyber = window.getSelection();
    if (vyber && !vyber.isCollapsed) return;
    ensureTail();
    const r = document.createRange();
    r.selectNodeContents(ed);
    r.collapse(false);
    const s = window.getSelection();
    s.removeAllRanges();
    s.addRange(r);
    ed.focus();
  };
  const syncTimer = useRef(null);
  const syncSoon = () => {
    if (syncTimer.current) clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => {
      syncTimer.current = null;
      if (notesRef.current) sync();
    }, 500);
  };
  const flush = () => {
    if (syncTimer.current) {
      clearTimeout(syncTimer.current);
      syncTimer.current = null;
      if (notesRef.current) sync();
    }
  };
  const back = () => {
    flush();
    onBack();
  };
  // me184: zveřejnění konceptu. Poslední úpravy se nejdřív propíšou do stavu,
  // teprve potom se záznam přesune mezi veřejné.
  const zverejnit = () => {
    flush();
    setTimeout(() => { onKoncept && onKoncept(false); onBack(); }, 60);
  };
  // me542: tlačítko Uložit / Zveřejnit chvíli ukáže potvrzení, teprve pak se editor zavře (šipka zpět dál hned)
  // me654: Saved / Published se ukáže až po potvrzení z cloudu. Do té doby tlačítko říká Saving…
  // (hotovo 'ceka' / 'ceka-koncept'), po 8 s bez odpovědi přibude věta o připojení, po odmítnutí
  // zápisu věta o chybě a editor zůstane otevřený. Šipka zpět funguje dál hned.
  const [hotovo, setHotovo] = useState(null);
  const [ulozStav, setUlozStav] = useState(''); // '' | 'dlouho' | 'chyba'
  const ulozBehRef = useRef(0);
  useEffect(() => () => { ulozBehRef.current = -1; }, []);
  const ulozSPotvrzenim = async (cekam, potom, zverejnuje) => {
    if (hotovo) return;
    flush();
    if (!onPotvrd) { // bez cloudu (místní režim): jako dřív
      setHotovo(potom);
      setTimeout(() => { if (zverejnuje) onKoncept(false); onBack(); }, 700);
      return;
    }
    const beh = ++ulozBehRef.current;
    const zije = () => ulozBehRef.current === beh;
    setHotovo(cekam); setUlozStav('');
    const dlouho = setTimeout(() => { if (zije()) setUlozStav('dlouho'); }, 8000);
    try {
      await new Promise(k => setTimeout(k, 0)); // ať se rozepsané změny z flush propíšou do stavu
      await onPotvrd();
      if (zverejnuje) await onKoncept(false);
      clearTimeout(dlouho);
      if (!zije()) return;
      setUlozStav(''); setHotovo(potom);
      setTimeout(() => { if (zije()) onBack(); }, 700);
    } catch (e) {
      clearTimeout(dlouho);
      if (!zije()) return;
      setHotovo(null); setUlozStav('chyba');
    }
  };
  const ulozAZavri = () => { const zverejnuje = !!(entry.koncept && onKoncept); return ulozSPotvrzenim('ceka', zverejnuje ? 'zverejneno' : 'ulozeno', zverejnuje); };
  // me602: koncept jde uložit i tlačítkem (průběžně se ukládá sám, tlačítko to jen ukáže a zavře editor)
  const ulozKoncept = () => ulozSPotvrzenim('ceka-koncept', 'koncept', false);
  const doKonceptu = () => {
    flush();
    setTimeout(() => { onKoncept && onKoncept(true); }, 60);
  };
  const home = () => {
    flush();
    onHome();
  };
  // dotáhne skutečný název YouTube videa (oEmbed přes noembed – funguje z prohlížeče)
  const fillYtTitles = () => {
    const ed = notesRef.current;
    if (!ed) return;
    const boxes = Array.from(ed.querySelectorAll('.ytembed'));
    if (mediaRef.current) boxes.push(...mediaRef.current.querySelectorAll('.ytembed'));
    let pending = 0, changed = false;
    boxes.forEach(b => {
      const titleEl = b.querySelector('.yt-title');
      const cur = titleEl ? titleEl.textContent.trim() : '';
      if (!titleEl || cur && cur !== 'YouTube') return;
      const url = b.getAttribute('data-url') || ('https://youtu.be/' + b.getAttribute('data-ytid'));
      pending++;
      fetch('https://noembed.com/embed?url=' + encodeURIComponent(url)).then(r => r.json()).then(j => {
        if (j && j.title) { titleEl.textContent = j.title; changed = true; }
      }).catch(() => {}).finally(() => {
        if (--pending === 0 && changed && notesRef.current) sync();
      });
    });
  };
  // oprava starších karet, kde se perex/název uložil jako HTML entity (&#225; → á)
  const fixCardEntities = root => {
    if (!root) return;
    root.querySelectorAll('.lc-title, .lc-desc, .yt-title').forEach(el => {
      const t = el.textContent || '';
      if (/&#?\w+;/.test(t)) el.textContent = decodeEntities(t);
    });
  };
  useEffect(() => {
    if (notesRef.current) {
      if (mediaRef.current) mediaRef.current.innerHTML = '';
      notesRef.current.innerHTML = sanitizeRichHtml(entry.notes || '');
      notesRef.current.querySelectorAll('a.jlink[contenteditable]').forEach(a => a.removeAttribute('contenteditable')); // me784
      hoistMedia();
      fixCardEntities(notesRef.current);
      fixCardEntities(mediaRef.current);
      ensureTail();
      fillYtTitles();
      setSnimekTik(t => t + 1); // me607: tlačítko Snímek stránky se řídí obsahem náhledu
    }
    const onKey = e => {
      if (e.key === 'Escape') back();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      flush();
    };
  }, [entry.id]);
  // Řádek, na který se vloží to, co se právě nahrává. Schová se ve chvíli kliknutí,
  // protože než se fotka nahraje, kurzor už v textu být nemusí.
  const kamVlozit = useRef(null);
  const zapamatujMisto = () => { kamVlozit.current = radekSKurzorem(notesRef.current); };
  const insertImg = dataUrl => {
    const ed = notesRef.current;
    if (!ed) return;
    const block = document.createElement('div');
    const img = document.createElement('img');
    img.src = dataUrl;
    block.appendChild(img);
    kamVlozit.current = vlozBlok(ed, block, kamVlozit.current);
    sync();
  };
  const insertGallery = urls => {
    const ed = notesRef.current;
    if (!ed) return;
    const block = document.createElement('div');
    block.className = 'rte-gallery';
    block.setAttribute('contenteditable', 'false');
    urls.forEach(u => {
      const img = document.createElement('img');
      img.src = u;
      block.appendChild(img);
    });
    kamVlozit.current = vlozBlok(ed, block, kamVlozit.current);
    sync();
  };
  const onPickFiles = e => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    if (files.length === 1) {
      uploadImageGetUrl(files[0], insertImg);
      return;
    }
    // víc fotek → vlož jako galerii (mřížka)
    const urls = [];
    let done = 0;
    files.forEach((f, i) => uploadImageGetUrl(f, url => {
      urls[i] = url;
      if (++done === files.length) insertGallery(urls.filter(Boolean));
    }));
  };
  const onPaste = e => {
    const items = Array.from(e.clipboardData && e.clipboardData.items || []).filter(i => i.type && i.type.startsWith('image/'));
    if (items.length) {
      e.preventDefault();
      zapamatujMisto();
      items.forEach(i => {
        const f = i.getAsFile();
        if (f) uploadImageGetUrl(f, insertImg);
      });
      return;
    }
    const html = e.clipboardData && e.clipboardData.getData('text/html');
    if (html) {
      e.preventDefault();
      document.execCommand('insertHTML', false, ocistiVlozeny(html));
      sync();
      return;
    }
    // me107: prostý text v Markdownu (nadpisy #, tučné **, odkazy) se vloží už naformátovaný
    const md = markdownNaHtml(e.clipboardData && e.clipboardData.getData('text/plain'));
    if (md) {
      e.preventDefault();
      document.execCommand('insertHTML', false, ocistiVlozeny(md));
      sync();
    }
  };
  const onDrop = e => {
    const files = Array.from(e.dataTransfer && e.dataTransfer.files || []).filter(f => f.type && f.type.startsWith('image/'));
    if (files.length) {
      e.preventDefault();
      kamVlozit.current = radekPodBodem(notesRef.current, e.clientX, e.clientY) || radekSKurzorem(notesRef.current);
      files.forEach(f => uploadImageGetUrl(f, insertImg));
      return;
    }
    const html = e.dataTransfer && e.dataTransfer.getData('text/html');
    if (html) {
      e.preventDefault();
      document.execCommand('insertHTML', false, ocistiVlozeny(html));
      sync();
    }
  };
  // formátovací příkazy editoru (stejně jako v detailu úkolu)
  const exec = (cmd, val) => {
    notesRef.current.focus();
    document.execCommand(cmd, false, val || null);
    sync();
  };
  // zvýrazňovač: teple žlutý fix; druhým použitím se z označeného textu sundá
  // (s91: tlačítko i paleta jsou v komponentě Zvyraznovac)
  const toggleH1 = () => {
    const sel = window.getSelection();
    let n = sel && sel.anchorNode,
      isH1 = false;
    while (n && n !== notesRef.current) {
      if (n.nodeName === 'H1') {
        isH1 = true;
        break;
      }
      n = n.parentNode;
    }
    exec('formatBlock', isH1 ? '<div>' : '<h1>');
  };
  const toggleQuote = () => {
    const sel = window.getSelection();
    let n = sel && sel.anchorNode, isQ = false;
    while (n && n !== notesRef.current) {
      if (n.nodeName === 'BLOCKQUOTE') { isQ = true; break; }
      n = n.parentNode;
    }
    exec('formatBlock', isQ ? '<div>' : '<blockquote>');
  };
  // me483: označený text v editoru se stane názvem odkazu a odkaz se vloží přímo na jeho místo
  // (dřív formulář chtěl název psát znovu a odkaz přidal až na konec textu).
  const openLinkForm = () => {
    setEditingPreview(false); editingCardRef.current = null;
    linkRangeRef.current = null;
    const ed = notesRef.current, sel = window.getSelection();
    if (ed && sel && sel.rangeCount) {
      const r = sel.getRangeAt(0);
      if (ed.contains(r.commonAncestorContainer)) {
        linkRangeRef.current = r.cloneRange();
        const vybrano = r.toString().replace(/\s+/g, ' ').trim();
        if (vybrano) { setLinkLabel(vybrano); setLinkKind('text'); }
      }
    }
    setLinkForm(true); setLinkError('');
  };
  const editLinkPreview = () => {
    const card = mediaRef.current && mediaRef.current.querySelector('.linkcard, .ytembed');
    if (!card) return;
    editingCardRef.current = card;
    setEditingPreview(true);
    setLinkKind('card');
    setLinkUrl(card.getAttribute('href') || card.getAttribute('data-url') || '');
    setLinkLabel((card.querySelector('.lc-title, .yt-title') || {}).textContent || '');
    setLinkExcerpt((card.querySelector('.lc-desc, .yt-desc') || {}).textContent || '');
    setLinkFile(null);
    setLinkError('');
    setLinkForm(true);
  };
  const addLink = openLinkForm;
  const addNamedTextLink = (label, safe) => {
    const ed = notesRef.current;
    if (!ed) return;
    const row = document.createElement('div');
    const a = document.createElement('a');
    a.href = safe;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = label.trim();
    const r = linkRangeRef.current;
    linkRangeRef.current = null;
    if (r && r.startContainer.isConnected && ed.contains(r.commonAncestorContainer)) {
      // na místo výběru (nebo kurzoru), kurzor pak za odkaz
      if (!r.collapsed) r.deleteContents();
      r.insertNode(a);
      const za = document.createRange();
      za.setStartAfter(a); za.collapse(true);
      const sel = window.getSelection();
      if (sel) { sel.removeAllRanges(); sel.addRange(za); }
    } else {
      row.appendChild(a);
      ed.appendChild(row);
    }
    sync();
  };
  const submitLinkForm = e => {
    e.preventDefault();
    let url = linkUrl.trim();
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    const safe = safeRichUrl(url, 'href');
    if (!/^https?:\/\//i.test(safe)) { setLinkError('Zadej platnou webovou adresu.'); return; }
    if (editingPreview) {
      const card = editingCardRef.current;
      if (!card || !card.isConnected) { setLinkError('Náhled už není dostupný.'); return; }
      const title = card.querySelector('.lc-title, .yt-title');
      if (title) title.textContent = linkLabel.trim();
      const body = card.querySelector('.lc-body, .yt-bar');
      let desc = card.querySelector('.lc-desc, .yt-desc');
      if (linkExcerpt.trim()) {
        if (!desc && body) { desc = document.createElement('div'); desc.className = card.classList.contains('ytembed') ? 'yt-desc' : 'lc-desc'; body.appendChild(desc); }
        if (desc) desc.textContent = linkExcerpt.trim();
      } else if (desc) desc.remove();
      if (card.classList.contains('linkcard')) card.href = safe;
      else card.setAttribute('data-url', safe);
      const complete = () => { onUpdate(linkFile ? { notes: collectNotes(), thumb: '' } : { notes: collectNotes() }); setLinkForm(false); setEditingPreview(false); setLinkFile(null); setLinkUrl(''); setLinkLabel(''); setLinkExcerpt(''); };
      if (linkFile) {
        if (!linkFile.type.startsWith('image/') || linkFile.size > 25 * 1024 * 1024) { setLinkError('Vyber obrázek do 25 MB.'); return; }
        setLinkBusy(true);
        uploadImageGetUrl(linkFile, imageUrl => {
          const img = card.querySelector('.lc-img img, .yt-img');
          if (img) { img.src = imageUrl; img.removeAttribute('data-fallback-src'); img.removeAttribute('data-fb'); img.removeAttribute('data-shot'); }
          setLinkBusy(false); complete();
        });
      } else complete();
      return;
    }
    if (linkKind === 'text') {
      if (!linkLabel.trim()) { setLinkError('Napiš název odkazu.'); return; }
      addNamedTextLink(linkLabel, safe);
      setLinkForm(''); setLinkUrl(''); setLinkLabel(''); setLinkExcerpt('');
      return;
    }
    if (linkFile) {
      if (!linkFile.type.startsWith('image/') || linkFile.size > 25 * 1024 * 1024) { setLinkError('Vyber obrázek do 25 MB.'); return; }
      setLinkBusy(true); setLinkError('');
      uploadImageGetUrl(linkFile, imageUrl => {
        setLinkBusy(false); setLinkForm(''); setLinkUrl(''); setLinkLabel(''); setLinkExcerpt('');
        addLinkPreview(imageUrl, safe, linkLabel.trim(), linkExcerpt.trim());
      });
      return;
    }
    setLinkForm(''); setLinkUrl(''); setLinkLabel(''); setLinkExcerpt('');
    addLinkPreview('', safe, linkLabel.trim(), linkExcerpt.trim());
  };
  // odkazová karta s náhledem stránky (obrázek + název + popis), data ze služby microlink
  const buildLinkCard = (url, d) => buildLinkCardEl(url, d);
  const addLinkPreview = (customImageUrl = '', suppliedUrl = '', customTitle = '', customExcerpt = '') => {
    let u = suppliedUrl;
    if (!u) return;
    u = u.trim();
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    const ed = notesRef.current;
    if (!ed) return;
    const mz = mediaRef.current;
    // když je sekce náhledu volná, vlož náhled rovnou do ní; jinak zůstane v textu
    const intoMedia = mz && !mz.querySelector(MEDIA_SEL);
    const block = document.createElement('div');
    block.setAttribute('contenteditable', 'false');
    block.className = 'attwait';
    block.textContent = T('⏳ Načítám náhled stránky…');
    if (intoMedia) {
      mz.appendChild(block);
      updateMediaVis();
    } else {
      ed.appendChild(block);
      const after = document.createElement('div');
      after.appendChild(document.createElement('br'));
      ed.appendChild(after);
    }
    sync();
    const finish = d => {
      const card = buildLinkCard(u, { ...d, ...(customTitle ? { title: customTitle } : {}), ...(customExcerpt ? { description: customExcerpt } : {}) });
      if (customImageUrl) {
        const img = card.querySelector('.lc-img img, .yt-thumb .yt-img');
        if (img) {
          img.src = customImageUrl;
          img.removeAttribute('data-fallback-src');
          img.removeAttribute('data-fb');
          img.removeAttribute('data-shot');
        }
      }
      if (block.parentNode) block.parentNode.replaceChild(card, block);else (intoMedia ? mz : ed).appendChild(card);
      updateMediaVis();
      const patch = { notes: collectNotes() };
      if (!(entry.title || '').trim() && (customTitle || d && d.title)) patch.title = customTitle || d.title; // název do prázdného titulku
      // me584: karta odkazu už nepřidává automatické štítky (byly česky: „článek“, „mapa“, „kniha“)
      onUpdate(patch);
    };
    if (ytId(u)) {
      fetch('https://noembed.com/embed?url=' + encodeURIComponent(u)).then(r => r.json()).then(j => finish(j && j.title ? { title: j.title } : {})).catch(() => finish({}));
    } else if (isSpotifyUrl(u)) {
      fetchSpotifyMeta(u).then(meta => {
        if (meta && meta.title) { finish(meta); return; }
        fetchArticleApi(u, true).then(j => finish(j && !j.error ? j : {})).catch(() => finish({}));
      });
    } else {
      fetchArticleApi(u, true).then(j => finish(j && !j.error ? j : {})).catch(() => finish({}));
    }
  };
  // Vlastní náhled lze doplnit i dodatečně, když vzdálený obrázek blokuje web.
  // me607: karta odkazu ukáže snímek stránky místo obrázku článku (třeba když web dává všude
  // stejné logo nebo maskota). Druhý klik vrátí původní obrázek. Původní adresa se drží
  // v data-fallback-src, takže když snímek nejde stáhnout, karta se k ní sama vrátí.
  const [, setSnimekTik] = useState(0);
  const snimekKarty = () => {
    const card = mediaRef.current && mediaRef.current.querySelector('.linkcard');
    const img = card && card.querySelector('.lc-img img');
    return { card, img, zapnuto: !!(img && /\/mshots\//.test(img.getAttribute('src') || '')) };
  };
  const prepniSnimekStranky = () => {
    const { card, img, zapnuto } = snimekKarty();
    const url = card && card.getAttribute('href') || '';
    if (!img || !/^https?:\/\//i.test(url)) return;
    if (zapnuto) {
      const puvodni = img.getAttribute('data-fallback-src');
      if (!puvodni) return;
      img.removeAttribute('data-fallback-src');
      img.removeAttribute('data-shot-pokus');
      img.src = puvodni;
    } else {
      img.setAttribute('data-fallback-src', img.getAttribute('src') || '');
      img.removeAttribute('data-shot-pokus');
      img.src = mshotUrl(url);
      const box = img.closest('.lc-img'); if (box) box.style.display = '';
    }
    onUpdate({ notes: collectNotes(), thumb: '' });
    setSnimekTik(t => t + 1);
  };
  const setCustomLinkThumbnail = () => {
    const card = mediaRef.current && mediaRef.current.querySelector('.linkcard, .ytembed');
    if (!card) return;
    const picker = document.createElement('input');
    picker.type = 'file';
    picker.accept = 'image/*';
    picker.onchange = () => {
      const file = picker.files && picker.files[0];
      if (!file) return;
      if (!file.type.startsWith('image/') || file.size > 25 * 1024 * 1024) { alert('Vyber obrázek do 25 MB.'); return; }
      uploadImageGetUrl(file, url => {
        if (!card.isConnected) return;
        const img = card.querySelector('.lc-img img, .yt-thumb .yt-img');
        if (!img) return;
        img.removeAttribute('data-fallback-src');
        img.removeAttribute('data-fb');
        img.removeAttribute('data-shot');
        img.src = url;
        // me159: stará zmenšenina (thumb) by na kartě dál ukazovala původní obrázek, proto pryč;
        // karta vezme nový obrázek a zmenšenina se časem vytvoří znovu
        onUpdate({ notes: collectNotes(), thumb: '' });
      });
    };
    picker.click();
  };
  // vložit mapu / trasu z Mapy.cz (přijme odkaz, sdílenou trasu mapy.com/s/… i embed <iframe>)
  const insertMap = () => {
    const ed = notesRef.current;
    if (!ed) return;
    const misto = radekSKurzorem(ed);
    const raw = prompt(T('Vlož odkaz na Mapy.cz / mapy.com (i sd\xEDlenou trasu) nebo embed <iframe …>:'), '');
    if (!raw) return;
    let src = '';
    const m = raw.match(/<iframe[^>]*\ssrc=["']([^"']+)["']/i);
    if (m) src = m[1];else {
      const uu = raw.trim().match(/https?:\/\/[^\s"'<>]+/);
      if (uu) src = uu[0];
    }
    if (!src) { alert(T('Nenašel jsem odkaz na mapu.')); return; }
    let host = '';
    try { host = new URL(src).hostname; } catch (e) { alert(T('Neplatn\xFD odkaz.')); return; }
    if (!/(^|\.)mapy\.(cz|com)$/i.test(host)) { alert(T('Povolen\xE9 jsou jen mapy z Mapy.cz / mapy.com.')); return; }
    const wrap = document.createElement('div');
    wrap.setAttribute('contenteditable', 'false');
    wrap.className = 'mapembed';
    const ifr = document.createElement('iframe');
    ifr.src = src;
    ifr.setAttribute('loading', 'lazy');
    ifr.setAttribute('allowfullscreen', '');
    wrap.appendChild(ifr);
    vlozBlok(ed, wrap, misto);
    sync();
  };
  const JBtn = ({
    onClick,
    title,
    children
  }) => /*#__PURE__*/React.createElement("button", {
    onMouseDown: e => e.preventDefault(),
    onClick: onClick,
    title: title,
    className: "w-9 h-8 rounded-md flex items-center justify-center text-[15px] font-semibold transition-colors text-ink/70 hover:bg-hover hover:text-ink"
  }, children);
  // me784: who links to this post (the owner sees drafts, too), and one question before the links would turn into plain text
  const zminky = React.useMemo(() => odkazy ? najdiZminky(cilPrispevku(entry), odkazy.ctx, true) : [], [entry.id, entry.slug, odkazy && odkazy.ctx]);
  const [varovani, setVarovani] = useState('');
  const veta = entry.koncept ? '' : vetaVarovani(zminky);
  const smazat = () => { if (veta) setVarovani('smazat'); else onDelete(); };
  const zrusitZverejneni = () => { if (veta) setVarovani('koncept'); else doKonceptu(); };
  const potvrdit = () => { const co = varovani; setVarovani(''); if (co === 'smazat') onDelete(); else doKonceptu(); };
  const _subsEl = null; // podúkoly odstraněny 10. 9. 2026
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    className: "min-h-screen jrn-enter",
    style: {
      background: 'var(--mym-page)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "sticky top-0 z-10 border-b border-line jrn-hlavicka",
    style: {
      background: 'var(--lista-editoru, #fff)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "jrn-lista"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: back,
    title: zpetNa ? T("Zpět na") + " " + zpetNa + " (Esc)" : T("Zpět (Esc)"),
    "aria-label": zpetNa ? T("Zpět na") + " " + zpetNa : T("Zpět (Esc)"),
    className: "jrn-zpet" + (zpetNa ? " jrn-zpet-stranka" : " jrn-zpet-ikona")
  }, /*#__PURE__*/React.createElement("svg", { width: 17, height: 17, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M19 12H5" }), /*#__PURE__*/React.createElement("path", { d: "M12 19l-7-7 7-7" })), zpetNa ? /*#__PURE__*/React.createElement("span", { className: "jrn-zpet-text" }, zpetNa) : null), /* me746: the state in a quiet word */ React.createElement("span", { className: "jrn-stav" }, entry.koncept ? T("koncept") : T("zveřejněno")), /*#__PURE__*/React.createElement(TahaciNastroje, null, React.createElement(JBtn, {
    onClick: () => exec('bold'),
    title: T("Tučn\xE9")
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-[14px] font-bold"
  }, "B")), React.createElement(JBtn, {
    onClick: () => exec('italic'),
    title: T("Kurz\xEDva")
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-[14px] italic font-serif"
  }, "I")), React.createElement(JBtn, {
    onClick: () => exec('underline'),
    title: T("Podtržen\xED")
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-[14px] underline"
  }, "U")), React.createElement(JBtn, {
    onClick: () => exec('strikeThrough'),
    title: T("Přeškrtnout")
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-[14px] line-through"
  }, "S")), React.createElement(Zvyraznovac, { Btn: JBtn, editor: () => notesRef.current, poZmene: sync }), React.createElement(GhostTlacitko, { Btn: JBtn, editor: () => notesRef.current, poZmene: sync }), React.createElement(JBtn, {
    onClick: () => nadpisNeboVelke(notesRef.current, toggleH1),
    title: T("Nadpis. S označenými slovy zvětší jen je.")
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-[13px] font-bold"
  }, "H")), React.createElement(JBtn, { onClick: toggleQuote, title: T("Citace") }, /*#__PURE__*/React.createElement("span", { className: "text-[16px] font-serif font-bold leading-none" }, "\u201D")), React.createElement(JBtn, {
    onClick: () => exec('insertUnorderedList'),
    title: T("Odr\xE1žky")
  }, /*#__PURE__*/React.createElement("svg", {
    width: "15",
    height: "15",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round"
  }, /*#__PURE__*/React.createElement("line", {
    x1: "9",
    y1: "6",
    x2: "20",
    y2: "6"
  }), /*#__PURE__*/React.createElement("line", {
    x1: "9",
    y1: "12",
    x2: "20",
    y2: "12"
  }), /*#__PURE__*/React.createElement("line", {
    x1: "9",
    y1: "18",
    x2: "20",
    y2: "18"
  }), /*#__PURE__*/React.createElement("circle", {
    cx: "4.5",
    cy: "6",
    r: "1.4",
    fill: "currentColor",
    stroke: "none"
  }), /*#__PURE__*/React.createElement("circle", {
    cx: "4.5",
    cy: "12",
    r: "1.4",
    fill: "currentColor",
    stroke: "none"
  }), /*#__PURE__*/React.createElement("circle", {
    cx: "4.5",
    cy: "18",
    r: "1.4",
    fill: "currentColor",
    stroke: "none"
  }))), React.createElement(JBtn, {
    onClick: () => exec('insertOrderedList'),
    title: T("Č\xEDslovan\xFD seznam")
  }, /*#__PURE__*/React.createElement("svg", {
    width: "15",
    height: "15",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round"
  }, /*#__PURE__*/React.createElement("line", {
    x1: "10",
    y1: "6",
    x2: "20",
    y2: "6"
  }), /*#__PURE__*/React.createElement("line", {
    x1: "10",
    y1: "12",
    x2: "20",
    y2: "12"
  }), /*#__PURE__*/React.createElement("line", {
    x1: "10",
    y1: "18",
    x2: "20",
    y2: "18"
  }), /*#__PURE__*/React.createElement("text", {
    x: "2",
    y: "8.5",
    fontSize: "8",
    fontWeight: "700",
    fill: "currentColor",
    stroke: "none"
  }, "1"), /*#__PURE__*/React.createElement("text", {
    x: "2",
    y: "14.5",
    fontSize: "8",
    fontWeight: "700",
    fill: "currentColor",
    stroke: "none"
  }, "2"), /*#__PURE__*/React.createElement("text", {
    x: "2",
    y: "20.5",
    fontSize: "8",
    fontWeight: "700",
    fill: "currentColor",
    stroke: "none"
  }, "3"))), React.createElement("span", {
    className: "w-px h-5 bg-line mx-1.5"
  }), React.createElement(JBtn, {
    onClick: addLink,
    title: "Vložit odkaz (textový nebo kartu s náhledem)"
  }, /*#__PURE__*/React.createElement("svg", {
    width: "15",
    height: "15",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"
  }))), odkazy && React.createElement(TlacitkoLomitko, { ovladac: lomitko }), React.createElement("span", { className: "w-px h-5 bg-line mx-1" }), React.createElement("select", {
    title: T("Písmo"),
    onMouseDown: () => { const s = window.getSelection(); window.__jSel = (s && s.rangeCount) ? s.getRangeAt(0).cloneRange() : null; },
    onChange: e => { const v = e.target.value; e.target.selectedIndex = 0; if (!v) return; notesRef.current.focus(); if (window.__jSel) { const s = window.getSelection(); s.removeAllRanges(); s.addRange(window.__jSel); } document.execCommand('fontName', false, v); sync(); },
    className: "h-7 rounded-md border border-line bg-transparent text-ink text-[12px] px-1 outline-none"
  }, [["", T("Písmo")], ["Satoshi", "Satoshi"], ["Spectral", "Spectral"], ["Space Mono", "Mono"]].map(o => /*#__PURE__*/React.createElement("option", { key: o[1], value: o[0], style: { fontFamily: o[0] || "inherit" } }, o[1]))), React.createElement("select", {
    title: T("Velikost písma"),
    onMouseDown: () => { const s = window.getSelection(); window.__jSel = (s && s.rangeCount) ? s.getRangeAt(0).cloneRange() : null; },
    onChange: e => { const v = e.target.value; e.target.selectedIndex = 0; if (!v) return; notesRef.current.focus(); if (window.__jSel) { const s = window.getSelection(); s.removeAllRanges(); s.addRange(window.__jSel); } nastavVelikostPisma(notesRef.current, v === '0' ? '' : v); sync(); },
    className: "h-7 rounded-md border border-line bg-transparent text-ink text-[12px] px-1 outline-none"
  }, [["", T("Velikost")], ["0", T("Základní")]].concat(VELIKOSTI_PISMA.map(v => [String(v), v + " px"])).map(o => /*#__PURE__*/React.createElement("option", { key: o[0], value: o[0] }, o[1])))), onToTask && /*#__PURE__*/React.createElement("button", {
    onClick: () => linkedTask ? onOpenTask(linkedTask) : onToTask(),
    title: linkedTask ? T("Otevř\xEDt úkol") : T("Vytvořit z toho úkol"),
    className: "flex items-center gap-1.5 h-8 px-3 rounded-full border text-[13px] font-semibold transition-colors " + (linkedTask ? "border-accent text-accent hover:bg-accent hover:text-white" : "border-line text-faint hover:text-ink hover:border-faint")
  }, /*#__PURE__*/React.createElement("svg", { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }, /*#__PURE__*/React.createElement("path", { d: "M9 11l3 3L20 4" }), /*#__PURE__*/React.createElement("path", { d: "M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" })), linkedTask ? "V úkolech" : T("Do úkolů")), /*#__PURE__*/React.createElement("div", {
    className: "jrn-lista-akce"
  }, React.createElement("button", {
    onClick: () => onUpdate({ pinned: !entry.pinned }),
    title: entry.pinned ? T("Odepnout") : T("Připnout nahoru"),
    className: "jrn-ikona" + (entry.pinned ? " je-pripnuto" : "")
  }, /*#__PURE__*/React.createElement("svg", {
    width: "15",
    height: "15",
    viewBox: "0 0 24 24",
    fill: entry.pinned ? "currentColor" : "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M12 17v5"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M9 10.76V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v5.76l1.79 2.39a1 1 0 0 1-.8 1.6H8a1 1 0 0 1-.8-1.6L9 10.76z"
  }))), React.createElement("button", {
    onClick: smazat,
    title: T("Smazat z\xE1znam"),
    className: "jrn-ikona jrn-smazat"
  }, /*#__PURE__*/React.createElement("svg", {
    width: "14",
    height: "14",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"
  }))), /* me746: Unpublish in words, between the trash and Save (it was a crossed eye in front of the pin) */ !entry.koncept && onKoncept && React.createElement("button", {
    type: "button",
    onClick: zrusitZverejneni,
    title: T("Vrátit do konceptů"),
    className: "jrn-koncept-tl"
  }, T("Zrušit zveřejnění")), entry.koncept && onKoncept && React.createElement("button", {
    type: "button",
    onClick: ulozKoncept,
    disabled: !!hotovo,
    title: T("Uložit jako koncept"),
    className: "jrn-koncept-tl" + (hotovo === 'koncept' ? " je-hotovo" : "")
  }, hotovo === 'koncept' ? "\u2713 " + T("Uloženo") : hotovo === 'ceka-koncept' ? T("Ukládám…") : T("Uložit koncept")), React.createElement("button", {
    onClick: ulozAZavri,
    disabled: !!hotovo,
    "aria-live": "polite",
    title: entry.koncept && onKoncept ? T("Zveřejnit a zavřít") : T("Uložit a zavř\xEDt"),
    className: "jrn-ulozit" + (hotovo === 'ulozeno' || hotovo === 'zverejneno' ? " je-hotovo" : "")
  }, /*#__PURE__*/React.createElement("svg", {
    width: "14",
    height: "14",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2.6",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M20 6L9 17l-5-5"
  })), hotovo === 'zverejneno' ? T("Zveřejněno") : hotovo === 'ulozeno' ? T("Uloženo") : hotovo === 'ceka' ? T("Ukládám…") : entry.koncept && onKoncept ? T("Zveřejnit") : T("Uložit")))),
  varovani && veta && React.createElement(VarovaniOdkazu, { veta: veta, ano: varovani === 'smazat' ? T("Do koše") : T("Zrušit zveřejnění"), onAno: potvrdit, onNe: () => setVarovani('') }),
  // me654: věta pod lištou, když cloud dlouho neodpovídá nebo zápis odmítl
  ulozStav && /*#__PURE__*/React.createElement("p", { className: "jrn-uloz-stav" + (ulozStav === 'chyba' ? " je-chyba" : ""), role: ulozStav === 'chyba' ? "alert" : "status" },
    ulozStav === 'chyba' ? T("Do cloudu se to uložit nepodařilo. Text tu zůstává, zkus to znovu.") : T("Cloud zatím neodpověděl. Zkontroluj připojení a nech stránku otevřenou."))), /*#__PURE__*/React.createElement("div", {
    className: "jrn-body max-w-[760px] mx-auto w-full px-5 sm:px-8 pt-10 sm:pt-16 pb-16"
  }, /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(NahledZaznamu, {
    entry: entry, onUpdate: onUpdate
  }), /*#__PURE__*/React.createElement("div", { className: "jrn-titlerow" }, /*#__PURE__*/React.createElement("input", {
    ref: nadpisRef,
    value: entry.title,
    onChange: e => onUpdate({
      title: e.target.value
    }),
    onBlur: dejAdresu,
    placeholder: T("N\xE1zev z\xE1znamu…"),
    className: "title-font w-full bg-transparent outline-none text-[30px] sm:text-[34px] font-medium text-ink leading-tight placeholder:text-faint/60"
  }), /*#__PURE__*/React.createElement("button", {
    type: "button",
    className: "jrn-titlelink" + (entry.titleUrl ? " on" : ""),
    "aria-expanded": titleUrlOpen ? "true" : "false",
    "aria-label": T("Odkaz názvu"),
    title: entry.titleUrl ? T("Odkaz názvu") + ": " + entry.titleUrl : T("Přidat odkaz k názvu"),
    onMouseDown: e => e.preventDefault(),
    onClick: () => setTitleUrlOpen(o => !o)
  }, /*#__PURE__*/React.createElement("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" }), /*#__PURE__*/React.createElement("path", { d: "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" })))), /* me647: datum pod nadpisem jako u čtenáře, pod ním jedna tenká linka */ /*#__PURE__*/React.createElement("div", { className: "jrn-datum-obal" }, /*#__PURE__*/React.createElement("label", { className: "jrn-datum-radek", title: T("Změnit datum") },
    /*#__PURE__*/React.createElement("span", null, fmtJournalDate(entry.date)),
    entry.koncept && /*#__PURE__*/React.createElement("span", { className: "jrn-koncept" }, T("Koncept, vidíš ho jen ty")),
    /*#__PURE__*/React.createElement("svg", { width: 13, height: 13, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("rect", { x: 3, y: 5, width: 18, height: 16, rx: 2 }), /*#__PURE__*/React.createElement("path", { d: "M3 10h18M8 3v4M16 3v4" })),
    /*#__PURE__*/React.createElement("input", {
      type: "date",
      value: entry.date,
      "aria-label": T("Datum záznamu"),
      onClick: e => { try { if (e.target.showPicker) e.target.showPicker(); } catch (err) {} },
      onChange: e => { if (e.target.value) onUpdate({ date: e.target.value }); }
    }))), titleUrlOpen && /*#__PURE__*/React.createElement("label", { className: "jrn-titleurl" },
    /*#__PURE__*/React.createElement("span", null, T("Odkaz názvu")),
    /*#__PURE__*/React.createElement("input", {
      type: "url", value: titleUrlDraft, autoFocus: true,
      onChange: e => setTitleUrlDraft(e.target.value), onBlur: saveTitleUrl,
      onKeyDown: e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); setTitleUrlOpen(false); } else if (e.key === 'Escape') { e.stopPropagation(); setTitleUrlDraft(entry.titleUrl || ''); setTitleUrlOpen(false); } },
      placeholder: T('https://… (nepovinné)'),
      "aria-label": 'Odkaz nadpisu'
    })), /*#__PURE__*/React.createElement("div", {
    className: "jrn-editor"
  }, linkForm && /*#__PURE__*/React.createElement("div", { className: "jrn-link-backdrop", "aria-hidden": "true" }),
    linkForm && /*#__PURE__*/React.createElement("form", { className: "jrn-link-form", role: "dialog", "aria-modal": "true", "aria-label": "Vložení odkazu", onSubmit: submitLinkForm },
    /*#__PURE__*/React.createElement("div", { className: "jrn-link-form-title" }, editingPreview ? 'Upravit náhled' : 'Vložit odkaz'),
    /*#__PURE__*/React.createElement("label", null, linkKind === 'card' || editingPreview ? "Název (nepovinné)" : "Název",
      // s88: název je povinný jen u textového odkazu (tam je to text, na který se kliká).
      // Karta s náhledem si ho bez vyplnění vezme ze stránky; při úpravě náhledu jde smazat úplně.
      /*#__PURE__*/React.createElement("input", { type: "text", required: linkKind === 'text' && !editingPreview, value: linkLabel, onChange: e => setLinkLabel(e.target.value), placeholder: editingPreview ? "Prázdné = karta bez názvu" : linkKind === 'card' ? "Prázdné = název se vezme ze stránky" : "Název, který se zobrazí v textu", autoFocus: true })),
    /*#__PURE__*/React.createElement("label", null, "Webová adresa",
      /*#__PURE__*/React.createElement("input", { type: "url", required: true, value: linkUrl, onChange: e => { setLinkUrl(e.target.value); setLinkError(''); }, placeholder: "https://…" })),
    !editingPreview && /*#__PURE__*/React.createElement("fieldset", { className: "jrn-link-kind" },
      /*#__PURE__*/React.createElement("legend", null, "Zobrazení odkazu"),
      /*#__PURE__*/React.createElement("label", null, /*#__PURE__*/React.createElement("input", { type: "radio", name: "link-kind", checked: linkKind === 'text', onChange: () => { setLinkKind('text'); setLinkFile(null); } }), " Textový odkaz"),
      /*#__PURE__*/React.createElement("label", null, /*#__PURE__*/React.createElement("input", { type: "radio", name: "link-kind", checked: linkKind === 'card', onChange: () => setLinkKind('card') }), " Karta s náhledem")),
    linkKind === 'card' && /*#__PURE__*/React.createElement("label", null, "Perex (nepovinné)",
      /*#__PURE__*/React.createElement("textarea", { value: linkExcerpt, rows: 3, maxLength: 600, onChange: e => setLinkExcerpt(e.target.value), placeholder: "Krátký úvod, který se zobrazí pod názvem" })),
    linkKind === 'card' && /*#__PURE__*/React.createElement("label", null, "Vlastní obrázek náhledu (volitelné)",
      /*#__PURE__*/React.createElement("input", { ref: linkFileRef, type: "file", accept: "image/*", onChange: e => { setLinkFile(e.target.files && e.target.files[0] || null); setLinkError(''); } })),
    linkError && /*#__PURE__*/React.createElement("div", { className: "jrn-link-error", role: "alert" }, linkError),
    /*#__PURE__*/React.createElement("div", { className: "jrn-link-form-buttons" },
      /*#__PURE__*/React.createElement("button", { type: "submit", disabled: linkBusy }, linkBusy ? 'Nahrávám obrázek…' : editingPreview ? 'Uložit' : 'Vložit'),
      /*#__PURE__*/React.createElement("button", { type: "button", disabled: linkBusy, onClick: () => { linkRangeRef.current = null; setLinkForm(''); setLinkUrl(''); setLinkLabel(''); setLinkExcerpt(''); setLinkFile(null); } }, 'Zrušit'))
  ), /*#__PURE__*/React.createElement("div", {
    ref: mediaWrapRef,
    className: "jrn-media"
  }, /*#__PURE__*/React.createElement("div", {
    className: "jrn-media-head"
  }, /*#__PURE__*/React.createElement("span", {
    className: "jrn-media-lbl"
  }, T("N\xE1hled")), /*#__PURE__*/React.createElement("div", { className: "flex items-center gap-2" },
  /*#__PURE__*/React.createElement("button", { type: "button", className: "jrn-media-custom", onClick: editLinkPreview }, "Upravit náhled"),
  (() => { const sk = snimekKarty(); if (!sk.img) return null; const lzeZpet = !sk.zapnuto || !!sk.img.getAttribute('data-fallback-src');
    return lzeZpet && /*#__PURE__*/React.createElement("button", { type: "button", className: "jrn-media-custom" + (sk.zapnuto ? " je-zap" : ""), "aria-pressed": sk.zapnuto ? "true" : "false", onClick: prepniSnimekStranky, title: sk.zapnuto ? T("Vrátit obrázek článku") : T("Ukázat na kartě snímek stránky") }, sk.zapnuto ? T("Obrázek článku") : T("Snímek stránky")); })(),
  /*#__PURE__*/React.createElement("button", {
    type: "button",
    className: "jrn-media-custom",
    onClick: setCustomLinkThumbnail,
    title: "Vybrat vlastní obrázek k odkazu nebo YouTube videu"
  }, "Vlastní obrázek náhledu"), /*#__PURE__*/React.createElement("button", {
    type: "button",
    className: "jrn-media-x",
    title: T("Odebrat n\xE1hled"),
    onMouseDown: e => e.preventDefault(),
    onClick: removeMedia
  }, "×"))), /*#__PURE__*/React.createElement("div", {
    ref: mediaRef,
    onClick: onMediaClick,
    className: "rte jrn-media-body"
  })), /*#__PURE__*//*#__PURE__*/React.createElement(PlovouciNastroje, {
    editor: () => notesRef.current,
    format: [],
    vlozit: [React.createElement(JBtn, {
    onClick: () => { zapamatujMisto(); if (fileRef.current) fileRef.current.click(); },
    title: "Fotka"
  }, /*#__PURE__*/React.createElement("svg", {
    width: "15",
    height: "15",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, /*#__PURE__*/React.createElement("rect", {
    x: "3",
    y: "3",
    width: "18",
    height: "18",
    rx: "2"
  }), /*#__PURE__*/React.createElement("circle", {
    cx: "8.5",
    cy: "8.5",
    r: "1.5"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M21 15l-5-5L5 21"
  }))), React.createElement(JBtn, {
    onClick: addLink,
    title: "Vložit odkaz (textový nebo kartu s náhledem)"
  }, /*#__PURE__*/React.createElement("svg", {
    width: "15",
    height: "15",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"
  }))), React.createElement(JBtn, {
    onClick: insertMap,
    title: "Mapa / trasa (Mapy.cz)"
  }, /*#__PURE__*/React.createElement("svg", {
    width: "15",
    height: "15",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M21 10c0 6-9 12-9 12s-9-6-9-12a9 9 0 0 1 18 0z"
  }), /*#__PURE__*/React.createElement("circle", {
    cx: "12",
    cy: "10",
    r: "3"
  }))), React.createElement(JBtn, {
    onClick: () => { zapamatujMisto(); kamVlozit.current = vlozBlok(notesRef.current, document.createElement('hr'), kamVlozit.current); sync(); },
    title: T("Oddělovač")
  }, React.createElement("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", "aria-hidden": "true" }, React.createElement("path", { d: "M3 12h18" }), React.createElement("path", { d: "M8 6h8", opacity: .45 }), React.createElement("path", { d: "M8 18h8", opacity: .45 })))]
  }), React.createElement(PresouvaniRadku, { editor: () => notesRef.current, zmena: () => sync() }), _subsEl, /*#__PURE__*/React.createElement("div", {
    ref: notesRef,
    contentEditable: true,
    suppressContentEditableWarning: true,
    onInput: onNotesInput,
    onPaste: onPaste,
    onDrop: onDrop,
    onClick: onEditorClick,
    "data-ph": T("Pozn\xE1mky, z\xE1žitky, fotky…"),
    className: "rte jrn-notes min-h-[55vh] px-4 sm:px-5 py-5 pb-10 text-[16px] leading-[1.75] focus:outline-none"
  }), odkazy && React.createElement(OdkazDovnitr, { editor: () => notesRef.current, polozky: () => odkazy.polozky('p:' + entry.id), onOtevreno: odkazy.nactiZapisy, zmena: () => sync(), ovladac: lomitko }), /*#__PURE__*/React.createElement("div", { className: "jrn-foot jrn-foot2" },
    /*#__PURE__*/React.createElement(ZarazeniZaznamu, {
      entry: entry, onUpdate: onUpdate, allEntries: allEntries, allTags: allTags, addTag: addTag,
      kolekce: setCollections ? kolekce : null, vKolekci: vKolekci, dejDoKolekce: dejDoKolekce, vyndejZKolekce: vyndejZKolekce, pridejKolekci: pridejKolekci,
      feed: /*#__PURE__*/React.createElement(NaNothingsZaznamu, { entry: entry, onUpdate: onUpdate, zapnuto: vyberDoFeedu })
    }),
    /*#__PURE__*/React.createElement(VzhledKartyZaznamu, { entry: entry, onUpdate: onUpdate, vychozi: kartyText }))), /*#__PURE__*/React.createElement(SeoZaznamu, {
    entry: entry, onUpdate: onUpdate, allEntries: allEntries, obsazeneAdresy: obsazeneAdresy
  }), React.createElement(Zminky, { zminky: zminky, trida: "jrn-backlinks", onCil: c => { flush(); odkazy.onCil(c); } }))), /*#__PURE__*/React.createElement("input", {
    ref: fileRef,
    type: "file",
    accept: "image/*",
    multiple: true,
    onChange: onPickFiles,
    className: "hidden"
  })), lightbox && /*#__PURE__*/React.createElement(PhotoLightbox, { foto: lightbox, onClose: () => setLightbox(null) }));
}
/* ---------- Čtečka článků (offline + zvýrazňování) ---------- */
function Reader({
  entry,
  onClose,
  onSave
}) {
  const art = entry.article || {};
  const ref = useRef(null);
  const hlMap = useRef(entry.hlnotes || {});
  hlMap.current = entry.hlnotes || {};
  const [sel, setSel] = useState(null);
  const [fs, setFs] = useState(19);
  const [edit, setEdit] = useState(null); // { hid, quote, text }
  const mkHid = () => 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  // přiřadí ID každému zvýraznění a označí ta s poznámkou (tečka ✎)
  const decorate = persist => {
    if (!ref.current) return;
    let changed = false;
    ref.current.querySelectorAll('mark.rdr-hl').forEach(m => {
      if (!m.getAttribute('data-hid')) {
        m.setAttribute('data-hid', mkHid());
        changed = true;
      }
      const hid = m.getAttribute('data-hid');
      if ((hlMap.current[hid] || '').trim()) m.classList.add('has-note');else m.classList.remove('has-note');
    });
    if (changed && persist) onSave({ article: { ...art, html: sanitizeRichHtml(ref.current.innerHTML) } });
  };
  useEffect(() => {
    if (ref.current) {
      ref.current.innerHTML = sanitizeRichHtml(art.html || '');
      decorate(true);
    }
    const onKey = e => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [entry.id]);
  useEffect(() => {
    decorate(false);
  }, [entry.hlnotes]);
  const onUp = () => {
    const s = window.getSelection();
    if (!s || s.isCollapsed || !ref.current || !ref.current.contains(s.anchorNode)) {
      setSel(null);
      return;
    }
    const r = s.getRangeAt(0).getBoundingClientRect();
    setSel({ x: Math.round(r.left + r.width / 2), y: Math.round(r.top) });
  };
  const highlight = () => {
    const s = window.getSelection();
    if (s && !s.isCollapsed) {
      try {
        const range = s.getRangeAt(0);
        const mark = document.createElement('mark');
        mark.className = 'rdr-hl';
        mark.setAttribute('data-hid', mkHid());
        mark.appendChild(range.extractContents());
        range.insertNode(mark);
      } catch (e) {}
      s.removeAllRanges();
    }
    setSel(null);
    if (ref.current) onSave({ article: { ...art, html: sanitizeRichHtml(ref.current.innerHTML) } });
  };
  const onClickDoc = e => {
    const m = e.target.closest && e.target.closest('mark.rdr-hl');
    if (!m) return;
    if (!m.getAttribute('data-hid')) {
      m.setAttribute('data-hid', mkHid());
      if (ref.current) onSave({ article: { ...art, html: sanitizeRichHtml(ref.current.innerHTML) } });
    }
    const hid = m.getAttribute('data-hid');
    setEdit({ hid, quote: (m.textContent || '').replace(/\s+/g, ' ').trim(), text: hlMap.current[hid] || '' });
  };
  const saveNote = () => {
    if (!edit) return;
    const map = { ...(entry.hlnotes || {}) };
    const t = (edit.text || '').trim();
    if (t) map[edit.hid] = t;else delete map[edit.hid];
    onSave({ hlnotes: map });
    setEdit(null);
  };
  const removeHl = () => {
    if (!edit || !ref.current) return;
    const m = ref.current.querySelector('mark.rdr-hl[data-hid="' + edit.hid + '"]');
    if (m) {
      const p = m.parentNode;
      while (m.firstChild) p.insertBefore(m.firstChild, m);
      p.removeChild(m);
    }
    const map = { ...(entry.hlnotes || {}) };
    delete map[edit.hid];
    onSave({ article: { ...art, html: sanitizeRichHtml(ref.current.innerHTML) }, hlnotes: map });
    setEdit(null);
  };
  return /*#__PURE__*/React.createElement("div", {
    className: "rdr"
  }, /*#__PURE__*/React.createElement("div", {
    className: "rdr-bar"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: onClose,
    className: "rdr-close"
  }, T("← Zpět")), /*#__PURE__*/React.createElement("div", {
    className: "rdr-fs"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => setFs(f => Math.max(15, f - 1)),
    title: T("Menš\xED p\xEDsmo")
  }, "A−"), /*#__PURE__*/React.createElement("button", {
    onClick: () => setFs(f => Math.min(28, f + 1)),
    title: T("Větš\xED p\xEDsmo")
  }, "A+")), art.url && /*#__PURE__*/React.createElement("button", {
    onClick: () => window.open(art.url, '_blank', 'noopener'),
    className: "rdr-orig",
    title: T("Otevř\xEDt origin\xE1l")
  }, T("Origin\xE1l ↗"))), /*#__PURE__*/React.createElement("div", {
    className: "rdr-doc"
  }, /*#__PURE__*/React.createElement("h1", {
    className: "rdr-title"
  }, art.title || entry.title || T('Čl\xE1nek')), art.byline && /*#__PURE__*/React.createElement("div", {
    className: "rdr-byline"
  }, art.byline), /*#__PURE__*/React.createElement("div", {
    ref: ref,
    className: "rdr-content",
    style: { fontSize: fs + 'px' },
    onMouseUp: onUp,
    onTouchEnd: onUp,
    onClick: onClickDoc
  })), sel && /*#__PURE__*/React.createElement("button", {
    className: "rdr-hlbtn",
    style: { left: sel.x + 'px', top: sel.y - 46 + 'px' },
    onMouseDown: e => e.preventDefault(),
    onClick: highlight
  }, /*#__PURE__*/React.createElement("svg", { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }, /*#__PURE__*/React.createElement("path", { d: "M12 20h9" }), /*#__PURE__*/React.createElement("path", { d: "M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" })), T("Zv\xFDraznit")), edit && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    className: "rdr-noteback",
    onClick: saveNote
  }), /*#__PURE__*/React.createElement("div", {
    className: "rdr-note"
  }, /*#__PURE__*/React.createElement("div", {
    className: "rdr-note-q"
  }, "„" + edit.quote + "“"), /*#__PURE__*/React.createElement("textarea", {
    className: "rdr-note-ta",
    autoFocus: true,
    value: edit.text,
    onChange: ev => {
      const v = ev.target.value;
      setEdit(d => ({ ...d, text: v }));
    },
    placeholder: T("Tvoje pozn\xE1mka k tomuhle zv\xFDraznění…")
  }), /*#__PURE__*/React.createElement("div", {
    className: "rdr-note-row"
  }, /*#__PURE__*/React.createElement("button", {
    className: "rdr-note-del",
    onClick: removeHl
  }, T("Odstranit zv\xFDraznění")), /*#__PURE__*/React.createElement("button", {
    className: "rdr-note-ok",
    onClick: saveNote
  }, "Hotovo")))));
}
/* ---------- Veřejná stránka O projektu (obsah upravuje přihlášený správce) ---------- */
/* ---------- Vkládání textu odjinud ---------- */
// Text zkopírovaný z jiné stránky (z chatu, z Wordu, z webu) s sebou nese
// vlastní písmo, velikost a barvy a v editoru pak nesedí se zbytkem textu.
// Necháme strukturu (odstavce, tučné, odrážky, odkazy) a cizí vzhled sundáme,
// ať se vložený text řídí vzhledem stránky. Vlastní formátování z lišty
// editoru tím nepřijde, to se přidává až potom.
/* Prostý text psaný v Markdownu (tak ho kopíruje třeba tlačítko „Kopírovat" v ChatGPT) převede na HTML:
   nadpisy #, odrážky, číslování, citace >, tučné **, kurzíva *, odkazy [text](adresa).
   Vrací '' pro text, který jako Markdown nevypadá, ten se vloží postaru. */
function markdownNaHtml(text) {
  const t = String(text || '').replace(/\r\n?/g, '\n');
  if (!/^#{1,6}\s+\S/m.test(t) && !/\*\*[^*\n]+\*\*/.test(t) && !/\[[^\]\n]+\]\(https?:\/\/[^)\s]+\)/.test(t)) return '';
  const esc = x => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const radek = x => esc(x)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?!\w)/g, '$1<em>$2</em>')
    .replace(/(^|[^_\w])_([^_\s][^_]*)_(?!\w)/g, '$1<em>$2</em>');
  const ven = []; let odst = [], seznam = null, citace = [];
  const zavriOdst = () => { if (odst.length) { ven.push('<p>' + odst.map(radek).join('<br>') + '</p>'); odst = []; } };
  const zavriSeznam = () => { if (seznam) { ven.push('<' + seznam.typ + '>' + seznam.polozky.map(x => '<li>' + radek(x) + '</li>').join('') + '</' + seznam.typ + '>'); seznam = null; } };
  const zavriCitaci = () => { if (citace.length) { ven.push('<blockquote>' + citace.map(radek).join('<br>') + '</blockquote>'); citace = []; } };
  const zavriVse = () => { zavriOdst(); zavriSeznam(); zavriCitaci(); };
  t.split('\n').forEach(r => {
    let m;
    if (!r.trim()) { zavriVse(); return; }
    if ((m = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(r))) { zavriVse(); const u = Math.min(4, m[1].length); ven.push('<h' + u + '>' + radek(m[2]) + '</h' + u + '>'); return; }
    if (/^\s*([-*_])\s*(\1\s*){2,}$/.test(r)) { zavriVse(); ven.push('<hr>'); return; }
    if ((m = /^\s*[-*+]\s+(.*)$/.exec(r))) { zavriOdst(); zavriCitaci(); if (!seznam || seznam.typ !== 'ul') { zavriSeznam(); seznam = { typ: 'ul', polozky: [] }; } seznam.polozky.push(m[1]); return; }
    if ((m = /^\s*\d+[.)]\s+(.*)$/.exec(r))) { zavriOdst(); zavriCitaci(); if (!seznam || seznam.typ !== 'ol') { zavriSeznam(); seznam = { typ: 'ol', polozky: [] }; } seznam.polozky.push(m[1]); return; }
    if ((m = /^\s*>\s?(.*)$/.exec(r))) { zavriOdst(); zavriSeznam(); citace.push(m[1]); return; }
    zavriSeznam(); zavriCitaci(); odst.push(r.trim());
  });
  zavriVse();
  return ven.join('');
}
function ocistiVlozeny(html) {
  const cisty = sanitizeRichHtml(html || '');
  let obal;
  try {
    obal = document.createElement('div');
    obal.innerHTML = cisty;
  } catch (e) { return cisty; }
  const pryc = ['font-size', 'font-family', 'line-height', 'color', 'background', 'background-color', 'letter-spacing', 'text-transform'];
  obal.querySelectorAll('*').forEach(el => {
    if (el.style) pryc.forEach(v => el.style.removeProperty(v));
    // Dokumenty Google dávají do nadpisu <span style="font-weight:400">, nadpis by pak nebyl tučný;
    // „normální" váha navíc nic neříká nikde, tučné (700) zůstává.
    if (el.style && el.style.fontWeight && (/^(400|normal)$/.test(el.style.fontWeight) || (el.closest && el.closest('h1,h2,h3,h4,h5,h6')))) el.style.removeProperty('font-weight');
    if (el.getAttribute && el.getAttribute('style') === '') el.removeAttribute('style');
    if (el.removeAttribute) { el.removeAttribute('class'); el.removeAttribute('face'); el.removeAttribute('size'); el.removeAttribute('color'); }
  });
  // <font> a <span> bez vlastního stylu jsou po očištění zbytečné
  obal.querySelectorAll('font, span').forEach(el => {
    if (el.getAttribute('style')) return;
    while (el.firstChild) el.parentNode.insertBefore(el.firstChild, el);
    el.remove();
  });
  return obal.innerHTML;
}

/* ---------- Velikost písma ve vybraném textu ---------- */
// Prohlížeč umí jen staré stupně <font size="1..7">, což jsou jeho vlastní pevné
// velikosti (stupeň 3 = 16 px). Na stránce, kde má text 19 px, proto „Normální"
// text zmenší a mezi 19 a 24 px není nic. Nastavujeme tedy rovnou pixely:
// necháme prohlížeč výběr obalit stupněm 7 (dobře dohledatelná značka)
// a tu značku hned přepíšeme na požadovanou velikost.
// Prázdná velikost obal zase sundá, takže se text vrátí k základu stránky.
const VELIKOSTI_PISMA = [15, 17, 19, 21, 24, 28, 34, 42];

// Ve kterém editovatelném poli výběr leží. Kdyby se to nepodařilo zjistit,
// vrátíme to, co nám poslal volající.
function korenVyberu(zaloha) {
  const vyber = window.getSelection();
  if (vyber && vyber.rangeCount) {
    let uzel = vyber.getRangeAt(0).commonAncestorContainer;
    if (uzel && uzel.nodeType !== 1) uzel = uzel.parentNode;
    while (uzel && uzel.nodeType === 1) {
      if (uzel.getAttribute && uzel.getAttribute('contenteditable') === 'true') return uzel;
      uzel = uzel.parentNode;
    }
  }
  return zaloha;
}

// Klik do lišty bere ohnisko z textu a některé prohlížeče při tom výběr zahodí.
// Držíme si proto stranou poslední výběr, který byl uvnitř editovatelného textu,
// a když je ho v okamžiku akce potřeba, vrátíme ho zpátky.
let posledniVyberVEditoru = null;
if (typeof document !== 'undefined' && !window.__nothingsSledujeVyber) {
  window.__nothingsSledujeVyber = true;
  document.addEventListener('selectionchange', () => {
    const vyber = window.getSelection();
    if (!vyber || !vyber.rangeCount) return;
    const rozsah = vyber.getRangeAt(0);
    let uzel = rozsah.commonAncestorContainer;
    if (uzel && uzel.nodeType !== 1) uzel = uzel.parentNode;
    if (uzel && uzel.closest && uzel.closest('[contenteditable="true"]')) {
      posledniVyberVEditoru = rozsah.cloneRange();
    }
  });
}

// Když v editoru nic neoznačíš, bereme celý odstavec, ve kterém stojí kurzor.
// Vyskakovací okno „nejdřív něco označ“ byla zbytečná otrava a navíc se ozývalo
// i tehdy, když text označený byl a jen se cestou ztratil výběr.
function rozsirNaBlok(koren) {
  const vyber = window.getSelection();
  if (!vyber || !vyber.rangeCount || !koren) return false;
  let uzel = vyber.getRangeAt(0).commonAncestorContainer;
  if (uzel && uzel.nodeType !== 1) uzel = uzel.parentNode;
  const BLOKY = ['P', 'DIV', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'PRE'];
  let blok = uzel;
  while (blok && blok !== koren && BLOKY.indexOf(blok.nodeName) === -1) blok = blok.parentNode;
  if (!blok || !koren.contains(blok)) blok = koren;
  const rozsah = document.createRange();
  rozsah.selectNodeContents(blok);
  vyber.removeAllRanges();
  vyber.addRange(rozsah);
  return !vyber.isCollapsed;
}

function nastavVelikostPisma(zaloha, px) {
  let vyber = window.getSelection();
  // Výběr se cestou do lišty mohl ztratit; pak sáhneme po tom schovaném.
  if ((!vyber || !vyber.rangeCount || !korenVyberu(null)) && posledniVyberVEditoru) {
    try {
      vyber = window.getSelection();
      vyber.removeAllRanges();
      vyber.addRange(posledniVyberVEditoru);
    } catch (e) {}
  }
  vyber = window.getSelection();
  if (!vyber || !vyber.rangeCount) return false;
  const koren = korenVyberu(zaloha) || zaloha;
  if (!koren) return false;
  if (vyber.isCollapsed && !rozsirNaBlok(koren)) return false;
  vyber = window.getSelection();
  if (!vyber || !vyber.rangeCount || vyber.isCollapsed) return false;
  let bylCss = false;
  try { bylCss = document.queryCommandState('styleWithCSS'); } catch (e) {}
  try { document.execCommand('styleWithCSS', false, true); } catch (e) {}
  document.execCommand('fontSize', false, '7');
  try { document.execCommand('styleWithCSS', false, bylCss); } catch (e) {}

  // Značku prohlížeč nasadí buď jako <font size="7">, nebo jako styl. A když
  // je text už obalený (třeba ve značce s vybraným písmem), přidá ten styl
  // rovnou na ni. Proto hledáme mezi všemi prvky, ne jen mezi nově vzniklými,
  // jinak by tam zůstal nedodělaný mezistav a další pokusy by neměly co chytit.
  koren.querySelectorAll('font[size="7"]').forEach(el => {
    el.removeAttribute('size');
    el.style.fontSize = 'xxx-large';
  });
  const znacky = [];
  koren.querySelectorAll('*').forEach(el => {
    const v = String((el.style && el.style.fontSize) || '').toLowerCase();
    if (v === 'xxx-large' || v === '48px') znacky.push(el);
  });
  if (!znacky.length) return false;

  znacky.forEach(el => {
    // Velikosti uvnitř výběru musí pryč, jinak by přebily tu nově zvolenou.
    el.querySelectorAll('[style]').forEach(vnitrni => {
      if (vnitrni.style) vnitrni.style.removeProperty('font-size');
      if (vnitrni.getAttribute('style') === '') vnitrni.removeAttribute('style');
    });
    el.querySelectorAll('font[size]').forEach(vnitrni => vnitrni.removeAttribute('size'));
    if (px) {
      el.style.fontSize = px + 'px';
    } else {
      el.style.removeProperty('font-size');
      if (el.getAttribute('style') === '') el.removeAttribute('style');
      // Prázdný obal rozpustíme. Značku s vybraným písmem ale necháme být,
      // ta nese face a zrušení velikosti se jí netýká.
      const prazdny = el.tagName === 'SPAN' && !el.attributes.length;
      if (prazdny) {
        while (el.firstChild) el.parentNode.insertBefore(el.firstChild, el);
        el.remove();
      }
    }
  });
  return true;
}

/* ---------- Přepínač jazyka ---------- */
// Ukáže se jen tehdy, když je v config.js zapnuté dvojjazycne: true.
function PrepinacJazyka({ jazyk, onZmena }) {
  if (typeof JAZYKY_NA_VYBER === 'undefined' || !JAZYKY_NA_VYBER) return null;
  return /*#__PURE__*/React.createElement("div", { className: "mym-jazyk", role: "group", "aria-label": "Jazyk / Language" },
    ['cs', 'en'].map(j => /*#__PURE__*/React.createElement("button", {
      key: j,
      type: "button",
      className: jazyk === j ? "je-aktivni" : "",
      "aria-pressed": jazyk === j ? "true" : "false",
      title: j === 'cs' ? "Česky" : "English",
      onClick: () => onZmena(j)
    }, j.toUpperCase()))
  );
}

/* ---------- Rozbalovací menu vlastních stránek (hlavička) ---------- */
// Ovládá se myší i klávesnicí: Enter/mezera otevře, šipky přecházejí mezi
// položkami, Escape zavře a vrátí ohnisko na tlačítko, klik mimo zavře taky.
// me640: položky jen pro majitele v menu stránek: bledé ukázky (Now, Log) a průvodce (Guide).
function tridaPolozkyMenu(st, aktivni) {
  return [st.slug && st.slug === aktivni ? "je-aktivni" : "", st.ukazka ? "je-ukazka" : "", st.pruvodce ? "je-pruvodce" : ""].filter(Boolean).join(" ");
}
function popisPolozkyMenu(st) {
  return st.ukazka ? T("Ukázka, vidíš ji jen ty. Klikni a začni.") : st.pruvodce ? T("Jak nothings funguje. Vidíš to jen ty.") : st.odkaz ? domenaOdkazu(st.odkaz) : undefined; // me707: a link to another site says where it leads
}
function znackaPolozkyMenu(st) {
  // me679: in the menu a new thing in the Guide is a small dot by its name, not the word "updated"
  return st.novinka ? /*#__PURE__*/React.createElement("span", { className: "mym-menu-novinka je-tecka", title: "updated", role: "img", "aria-label": "updated" }) : null;
}
function MenuStranek({ stranky, aktivni, onStranka, label = T('Stránky'), navic = [] }) {
  const [otevreno, setOtevreno] = useState(false);
  const obalRef = useRef(null);
  const tlacitkoRef = useRef(null);
  const polozkyRef = useRef([]);
  // me644: v menu může být až pět stránek. Když se řada do lišty nevejde (dlouhé názvy na užším
  // počítači) a narazila by na nápis uprostřed, stránky se schovají do rozbalovací nabídky jako na telefonu.
  const radaRef = useRef(null);
  const [nevejde, setNevejde] = useState(false);
  const [mereni, setMereni] = useState(0);
  React.useLayoutEffect(() => {
    if (nevejde) return;
    const rada = radaRef.current;
    if (!rada || !rada.offsetParent) return;
    const lista = rada.closest('.mym-head-in');
    const napis = lista && lista.querySelector('.mym-wordmark, .mym-wordmark-pub');
    const akce = rada.closest('.mym-head-actions, .mym-page-actions');
    if (!napis || !napis.offsetParent || !akce) return;
    if (akce.getBoundingClientRect().left < napis.getBoundingClientRect().right + 16) setNevejde(true);
  }, [mereni, nevejde, stranky && stranky.map(st => st.nazev).join('|')]);
  useEffect(() => {
    let snimek = 0;
    const zmena = () => { cancelAnimationFrame(snimek); snimek = requestAnimationFrame(() => { setNevejde(false); setMereni(n => n + 1); }); };
    window.addEventListener('resize', zmena);
    return () => { cancelAnimationFrame(snimek); window.removeEventListener('resize', zmena); };
  }, []);

  useEffect(() => {
    if (!otevreno) return;
    const klikMimo = e => { if (obalRef.current && !obalRef.current.contains(e.target)) setOtevreno(false); };
    const klavesa = e => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOtevreno(false);
        if (tlacitkoRef.current) tlacitkoRef.current.focus();
      }
    };
    document.addEventListener('pointerdown', klikMimo);
    document.addEventListener('keydown', klavesa, true);
    return () => {
      document.removeEventListener('pointerdown', klikMimo);
      document.removeEventListener('keydown', klavesa, true);
    };
  }, [otevreno]);

  useEffect(() => {
    if (otevreno && polozkyRef.current[0]) polozkyRef.current[0].focus();
  }, [otevreno]);

  navic = (navic || []).filter(Boolean);
  stranky = stranky || [];
  if (!stranky.length && !navic.length) return null;

  const posun = (index, smer) => {
    const pole = polozkyRef.current.filter(Boolean);
    if (!pole.length) return;
    const dalsi = (index + smer + pole.length) % pole.length;
    pole[dalsi].focus();
  };

  // Na počítači jsou stránky obyčejné textové odkazy v liště (jako menu na nothings.me).
  // Rozbalovací nabídka zůstává pro úzké displeje a pro deník s víc než šesti stránkami.
  const vRade = stranky.length > 0 && stranky.length <= 6 && !nevejde;
  return /*#__PURE__*/React.createElement(React.Fragment, null, vRade && /*#__PURE__*/React.createElement("nav", { className: "mym-stranky-rada", "aria-label": label, ref: radaRef },
      stranky.map(st => /*#__PURE__*/React.createElement("button", { key: st.id, type: "button", className: tridaPolozkyMenu(st, aktivni), "aria-current": st.slug && st.slug === aktivni ? "page" : undefined, title: popisPolozkyMenu(st), onClick: () => { onStranka && onStranka(st); } },
        st.nazev, st.stav === 'koncept' && /*#__PURE__*/React.createElement("span", { className: "mym-pagemenu-koncept" }, T("koncept")), znackaPolozkyMenu(st)))),
    React.createElement("div", { className: "mym-pagemenu" + (vRade ? " ma-radu" : ""), ref: obalRef },
    /*#__PURE__*/React.createElement("button", {
      ref: tlacitkoRef,
      type: "button",
      className: "mym-pagemenu-btn",
      "aria-haspopup": "true",
      "aria-expanded": otevreno ? "true" : "false",
      onClick: () => setOtevreno(v => !v),
      onKeyDown: e => { if (e.key === 'ArrowDown') { e.preventDefault(); setOtevreno(true); } }
    }, label, /*#__PURE__*/React.createElement("span", { className: "mym-pagemenu-sip", "aria-hidden": "true" }, "▾")),
    otevreno && /*#__PURE__*/React.createElement("ul", { className: "mym-pagemenu-pop", role: "menu", "aria-label": label },
      stranky.map((st, i) => /*#__PURE__*/React.createElement("li", { key: st.id, role: "none" },
        /*#__PURE__*/React.createElement("button", {
          type: "button",
          role: "menuitem",
          ref: el => { polozkyRef.current[i] = el; },
          className: tridaPolozkyMenu(st, aktivni),
          title: popisPolozkyMenu(st),
          onClick: () => { setOtevreno(false); onStranka && onStranka(st); },
          onKeyDown: e => {
            if (e.key === 'ArrowDown') { e.preventDefault(); posun(i, 1); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); posun(i, -1); }
          }
        }, st.nazev, st.stav === 'koncept' && /*#__PURE__*/React.createElement("span", { className: "mym-pagemenu-koncept" }, T("koncept")), znackaPolozkyMenu(st))
      )),
      // Položky navíc jsou vidět jen na mobilu, kde nahrazují tlačítka z lišty.
      navic.map((p, i) => /*#__PURE__*/React.createElement("li", { key: "navic-" + i, role: "none", className: "mym-pagemenu-navic" + (i === 0 ? " je-prvni" : "") },
        /*#__PURE__*/React.createElement("button", {
          type: "button",
          role: "menuitem",
          ref: el => { polozkyRef.current[stranky.length + i] = el; },
          onClick: () => { setOtevreno(false); p.akce(); },
          onKeyDown: e => {
            if (e.key === 'ArrowDown') { e.preventDefault(); posun(stranky.length + i, 1); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); posun(stranky.length + i, -1); }
          }
        }, p.text)
      ))
    )
  ));
}

// me660: on the phone the owner's menu has two quiet tabs. Journal holds the pages of the journal and New entry,
// Manage holds Settings, Edit pages, Trash, the backup, Add to home screen and Sign out. The menu always opens on Journal.
// Only the look changes: CSS (app.html, up to 639 px) hides one half by data-zalozka on the menu. On wider screens
// the tabs are not shown and the menu is as before. A visitor never gets the tabs.
function ZalozkyMenu({ zalozka, onZmena }) {
  const tl = (id, text) => /*#__PURE__*/React.createElement("button", { type: "button", role: "tab", "aria-selected": zalozka === id ? "true" : "false", className: zalozka === id ? "je-zvolena" : "", onClick: () => onZmena(id) }, text);
  return /*#__PURE__*/React.createElement("div", { className: "mym-menu-zalozky", role: "tablist" }, tl('denik', T("Deník")), tl('sprava', T("Správa")));
}

// me561: „Přidat na plochu“ v menu vlastníka. Jen na telefonu a tabletu, jen když deník neběží z plochy
// a prohlížeč to umí (logika je v js/instalace.js). Na počítači se položka neukáže.
function lzeNaPlochu() { try { return !!(window.nothingsInstalace && window.nothingsInstalace.dostupna()); } catch (e) { return false; } }
function naPlochu() { try { window.nothingsInstalace && window.nothingsInstalace.spust(); } catch (e) {} }

// me521: menu vlastníka (≡) je na všech stránkách deníku stejné jako na hlavní (Nastavení, stránky, koš, záloha, odhlášení).
// Dřív ho měla jen hlavní stránka a na stránku Nastavení se šlo jen přes logo.
function MenuVlastnika({ vlastnik, stranky = [], onStranka, aktivni = null }) {
  const [otevreno, setOtevreno] = useState(false);
  const [zalozka, setZalozka] = useState('denik'); // me660
  useEffect(() => {
    if (!otevreno) return;
    const ven = e => { const t = e.target; if (t && t.closest && t.closest('.mym-mobile-menu-pop, .mym-mobile-menu-btn')) return; setOtevreno(false); };
    const esc = e => { if (e.key === 'Escape') { e.preventDefault(); setOtevreno(false); } }; // me539: Esc zavře jen menu
    document.addEventListener('pointerdown', ven);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', ven); document.removeEventListener('keydown', esc); };
  }, [otevreno]);
  if (!vlastnik) return null;
  const v = vlastnik;
  const pak = f => () => { setOtevreno(false); f && f(); };
  return /*#__PURE__*/React.createElement(React.Fragment, null,
    /*#__PURE__*/React.createElement("button", {
      type: "button",
      className: "mym-mobile-menu-btn ma-spravu",
      onClick: () => { setOtevreno(x => !x); setZalozka('denik'); },
      title: T("Nabídka"),
      "aria-label": T("Otevřít nabídku"),
      "aria-expanded": otevreno ? "true" : "false"
    }, /*#__PURE__*/React.createElement("svg", { className: "otevrit", "aria-hidden": "true", width: 22, height: 22, viewBox: "0 0 22 22", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" }, /*#__PURE__*/React.createElement("path", { d: "M4 7h14" }), /*#__PURE__*/React.createElement("path", { d: "M4 11h14" }), /*#__PURE__*/React.createElement("path", { d: "M4 15h14" })),
    /*#__PURE__*/React.createElement("svg", { className: "zavrit", "aria-hidden": "true", width: 22, height: 22, viewBox: "0 0 22 22", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" }, /*#__PURE__*/React.createElement("path", { d: "M5 5l12 12" }), /*#__PURE__*/React.createElement("path", { d: "M17 5 5 17" }))),
    otevreno && /*#__PURE__*/React.createElement("div", { className: "mym-mobile-menu-pop", "data-zalozka": (stranky || []).length ? zalozka : undefined },
      (stranky || []).length ? /*#__PURE__*/React.createElement(ZalozkyMenu, { zalozka: zalozka, onZmena: setZalozka }) : null,
      (stranky || []).map(st => /*#__PURE__*/React.createElement("button", { key: st.id, className: "jen-telefon v-deniku " + tridaPolozkyMenu(st, aktivni), title: popisPolozkyMenu(st), onClick: pak(() => onStranka && onStranka(st)) }, st.nazev, znackaPolozkyMenu(st))),
      /*#__PURE__*/React.createElement("div", { className: "mym-menu-sprava" },
        v.onPrefs && /*#__PURE__*/React.createElement("button", { onClick: pak(v.onPrefs) }, T("Nastavení")),
        v.onStranky && /*#__PURE__*/React.createElement("button", aktivni === 'stranky' ? { className: "aktivni", "aria-current": "page", "data-dovetek": dovetekStranek(), onClick: pak(null) } : { "data-dovetek": dovetekStranek(), onClick: pak(v.onStranky) }, T("Upravit stránky")),
        v.onKos && /*#__PURE__*/React.createElement("button", { onClick: pak(v.onKos) }, T("Koš")),
        v.onBackup && /*#__PURE__*/React.createElement("button", { onClick: pak(v.onBackup) }, T("St\xE1hnout z\xE1lohu")),
        lzeNaPlochu() && /*#__PURE__*/React.createElement("button", { className: "mym-menu-plocha", onClick: pak(naPlochu) }, T("Přidat na plochu")),
        v.onSignOut && /*#__PURE__*/React.createElement("button", { className: "mym-menu-odhlasit", onClick: pak(v.onSignOut) }, T("Odhlásit"))
      ),
      v.onNew && /*#__PURE__*/React.createElement("button", { className: "primary jen-uzke", onClick: pak(v.onNew) }, T("+ Nový záznam"))
    ),
    // na širokém displeji je Nový záznam vedle menu jako na hlavní stránce
    v.onNew && /*#__PURE__*/React.createElement("button", { onClick: v.onNew, "aria-label": T("Nov\xFD z\xE1znam"), className: "mym-new flex items-center gap-1.5 h-9 px-4 rounded-full bg-accent text-white text-[13px] font-semibold hover:opacity-90 shadow-sm transition-opacity" }, "+", /*#__PURE__*/React.createElement("span", { className: "mym-newlabel" }, "\xA0" + T("Nov\xFD z\xE1znam")))
  );
}

// Zobrazení jedné vlastní stránky. Dostane hotový objekt stránky, takže je jedno,
// jestli jde o „O projektu“, „Ke stažení“ nebo cokoli, co si správce založil sám.
// me569: POSTS BLOCK ON A PAGE. The page HTML keeps only a placeholder
// <div class="rte-karty" contenteditable="false" data-kol="<collection id>" | data-stitek="<tag>" data-pocet="12">.
// The cards are drawn from the journal's own posts each time the page is shown, so they stay current.
const KARTY_POCTY = [3, 6, 9, 12, 24];
const KARTY_NEJVIC = 24;
const _nk = s => String(s || '').trim().toLowerCase();
const vKolekciKarty = (e, c) => !!c && (c.excludeIds || []).indexOf(e.id) === -1
  && ((c.entryIds || []).indexOf(e.id) !== -1 || (e.tags || []).some(t => (c.tags || []).some(ct => _nk(ct) === _nk(t))));
const cistyStitekKaret = v => String(v || '').replace(/^#+/, '').replace(/[<>"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
const pocetKaret = v => { const n = parseInt(v, 10); return n >= 1 && n <= KARTY_NEJVIC ? n : 12; };
// me571: hand-picked posts, in the order they were picked (data-ids="id1,id2,…")
const idsKaret = v => String(v || '').split(',').map(x => x.trim()).filter(x => /^[a-z0-9_-]{1,80}$/i.test(x)).filter((x, i, a) => a.indexOf(x) === i).slice(0, KARTY_NEJVIC);
function prispevkyBloku(blok, zaznamy, kolekce) {
  const kol = blok.getAttribute('data-kol') || '';
  const stitek = cistyStitekKaret(blok.getAttribute('data-stitek'));
  const verejne = (zaznamy || []).filter(e => e && !e.deleted && !e.purged && !e.koncept && !e.meta && !e.page);
  let vyber = [];
  const ids = idsKaret(blok.getAttribute('data-ids'));
  if (ids.length || blok.hasAttribute('data-ids')) return ids.map(id => verejne.find(e => e.id === id)).filter(Boolean);
  if (kol) { const c = (kolekce || []).find(x => x.id === kol); vyber = c ? verejne.filter(e => vKolekciKarty(e, c)) : []; }
  else if (stitek) vyber = verejne.filter(e => (e.tags || []).some(t => _nk(t) === _nk(stitek)));
  return vyber.sort((a, b) => a.date > b.date ? -1 : a.date < b.date ? 1 : (b.createdAt || 0) - (a.createdAt || 0));
}
function popisBlokuKaret(blok, kolekce) {
  if (blok.hasAttribute('data-ids')) { const n = idsKaret(blok.getAttribute('data-ids')).length; return n + ' ' + (n === 1 ? T('vybraný') : T('vybrané')); }
  const kol = blok.getAttribute('data-kol') || '';
  if (kol) { const c = (kolekce || []).find(x => x.id === kol); return c ? c.name : T('smazaná kolekce'); }
  const st = cistyStitekKaret(blok.getAttribute('data-stitek'));
  return st ? '#' + st : '';
}
// Draws the cards into every Posts block inside `koren`. Text goes in through textContent only.
function vykresliKarty(koren, zaznamy, kolekce, onOtevri, vlastnik, vEditoru) {
  if (!koren) return;
  Array.from(koren.querySelectorAll('.rte-karty')).forEach(blok => {
    const vse = prispevkyBloku(blok, zaznamy, kolekce);
    const pocet = blok.hasAttribute('data-ids') ? KARTY_NEJVIC : pocetKaret(blok.getAttribute('data-pocet'));
    blok.textContent = '';
    blok.classList.add('je-vykreslene');
    blok.classList.remove('je-prazdne');
    // me570: in the editor the block shows a live preview with a small caption; clicking it opens the settings
    if (vEditoru) { const c = document.createElement('div'); c.className = 'karty-popisek'; c.textContent = T('Příspěvky') + ': ' + popisBlokuKaret(blok, kolekce) + ' · ' + T('klikni pro změnu'); blok.appendChild(c); }
    if (!vse.length) {
      if (vlastnik) {
        const p = document.createElement('p'); p.className = 'karty-prazdne';
        const ma = blok.hasAttribute('data-ids') || blok.hasAttribute('data-kol') || blok.hasAttribute('data-stitek');
        p.textContent = ma ? T('Vybrané příspěvky tu zatím nejsou (smazané nebo v konceptech).') : T('Zatím tu nejsou vybrané příspěvky. V úpravách stránky klikni sem a vyber je.');
        blok.appendChild(p);
      }
      else blok.classList.add('je-prazdne');
      return;
    }
    const mrizka = document.createElement('div');
    mrizka.className = 'karty-mrizka';
    const karta = e => {
      const a = document.createElement('a');
      a.className = 'karta-str';
      const slug = typeof e.slug === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(e.slug) ? e.slug : '';
      a.href = slug ? adresaDeniku('/' + slug) : adresaDeniku('/') + '#journal/' + encodeURIComponent(e.id);
      a.addEventListener('click', ev => {
        if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button) return;
        ev.preventDefault();
        if (onOtevri) onOtevri(e.id, vse.map(x => x.id)); // me602: pořadí karet bloku pro listování
      });
      const src = cardImg(e, journalMedia(e.notes));
      if (/^https:\/\//i.test(src)) {
        const img = document.createElement('img');
        img.className = 'karta-str-foto';
        img.src = src; img.alt = String(e.title || ''); img.loading = 'lazy'; img.decoding = 'async';
        a.appendChild(img);
      } else a.classList.add('bez-fotky');
      const nazev = String(e.title || '').trim();
      if (nazev) { const h = document.createElement('span'); h.className = 'karta-str-nazev'; h.textContent = nazev; a.appendChild(h); }
      const text = String(e.notes || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
      if (text) { const t = document.createElement('span'); t.className = 'karta-str-text'; t.textContent = text.length > 140 ? text.slice(0, 137).replace(/\s+\S*$/, '') + '…' : text; a.appendChild(t); }
      return a;
    };
    vse.slice(0, pocet).forEach(e => mrizka.appendChild(karta(e)));
    blok.appendChild(mrizka);
    if (vse.length > pocet && !vEditoru) {
      const dal = document.createElement('button');
      dal.type = 'button';
      dal.className = 'karty-dalsi';
      dal.textContent = T('Ukázat další') + ' (' + (vse.length - pocet) + ')';
      dal.addEventListener('click', () => { vse.slice(pocet, pocet + 48).forEach(e => mrizka.appendChild(karta(e))); dal.remove(); });
      blok.appendChild(dal);
    }
  });
}
// me570: the editor shows real cards inside each block; before saving, each block goes back to its placeholder.
function htmlKUlozeni(ed, kolekce) {
  if (!ed) return '';
  const kopie = ed.cloneNode(true);
  Array.from(kopie.querySelectorAll('.rte-karty')).forEach(b => {
    b.classList.remove('je-vykreslene', 'je-prazdne');
    b.textContent = '';
    const sp = document.createElement('span');
    sp.textContent = T('Příspěvky') + ': ' + popisBlokuKaret(b, kolekce);
    b.appendChild(sp);
  });
  return kopie.innerHTML;
}
// The placeholder as it sits in the editor (and in the saved HTML).
function blokKaret(volba, kolekce) {
  const b = document.createElement('div');
  b.className = 'rte-karty';
  b.setAttribute('contenteditable', 'false');
  b.setAttribute('data-ids', idsKaret((volba.ids || []).join(',')).join(','));
  const s = document.createElement('span');
  s.textContent = T('Příspěvky') + ': ' + popisBlokuKaret(b, kolekce);
  b.appendChild(s);
  return b;
}
function DialogKaret({ volba, zaznamy, onHotovo, onOdebrat, onZavri }) {
  const [vybrane, setVybrane] = useState(() => (volba && volba.ids) || []);
  const [hledat, setHledat] = useState('');
  const [chyba, setChyba] = useState('');
  useEffect(() => {
    const esc = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onZavri(); } };
    document.addEventListener('keydown', esc, true);
    return () => document.removeEventListener('keydown', esc, true);
  }, []);
  const textZaznamu = e => String(e.notes || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const bezDiak = x => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const vse = (zaznamy || []).filter(e => e && !e.deleted && !e.purged && !e.koncept && !e.meta && !e.page)
    .sort((a, b) => a.date > b.date ? -1 : a.date < b.date ? 1 : (b.createdAt || 0) - (a.createdAt || 0));
  const q = bezDiak(hledat.trim());
  const videt = (q ? vse.filter(e => bezDiak((e.title || '') + ' ' + textZaznamu(e) + ' ' + (e.tags || []).join(' ')).indexOf(q) !== -1) : vse).slice(0, 200);
  const prepni = id => { setChyba(''); setVybrane(v => v.indexOf(id) !== -1 ? v.filter(x => x !== id) : v.length >= KARTY_NEJVIC ? v : v.concat(id)); };
  const hotovo = () => { if (!vybrane.length) { setChyba(T('Vyber aspoň jeden příspěvek.')); return; } onHotovo({ ids: vybrane }); };
  return /*#__PURE__*/React.createElement("div", { className: "karty-dlg-ov", onMouseDown: e => { if (e.target === e.currentTarget) onZavri(); } },
    /*#__PURE__*/React.createElement("div", { className: "karty-dlg karty-dlg-vyber", role: "dialog", "aria-modal": "true", "aria-label": T("Příspěvky na stránce") },
      /*#__PURE__*/React.createElement("h3", null, T("Příspěvky na stránce")),
      /*#__PURE__*/React.createElement("p", { className: "karty-dlg-uvod" }, T("Klikni na příspěvky, které chceš na stránce. Ukážou se v pořadí, v jakém je vybereš.")),
      /*#__PURE__*/React.createElement("input", { type: "search", className: "karty-dlg-hledat", value: hledat, placeholder: T("Najít příspěvek…"), "aria-label": T("Najít příspěvek…"), onChange: e => setHledat(e.target.value) }),
      /*#__PURE__*/React.createElement("div", { className: "karty-dlg-seznam" },
        videt.length ? videt.map(e => {
          const poradi = vybrane.indexOf(e.id);
          const src = cardImg(e, journalMedia(e.notes));
          const nazev = String(e.title || '').trim() || textZaznamu(e).slice(0, 80) || e.date;
          return /*#__PURE__*/React.createElement("button", { key: e.id, type: "button", className: "karty-dlg-polozka" + (poradi !== -1 ? " on" : ""), "aria-pressed": poradi !== -1 ? "true" : "false", onClick: () => prepni(e.id) },
            /^https:\/\//i.test(src) ? /*#__PURE__*/React.createElement("img", { src: src, alt: "", loading: "lazy" }) : /*#__PURE__*/React.createElement("span", { className: "karty-dlg-bezfoto", "aria-hidden": "true" }, "T"),
            /*#__PURE__*/React.createElement("span", { className: "karty-dlg-nazev" }, nazev),
            /*#__PURE__*/React.createElement("span", { className: "karty-dlg-cislo" }, poradi !== -1 ? String(poradi + 1) : ""));
        }) : /*#__PURE__*/React.createElement("p", { className: "karty-dlg-pozn" }, q ? T("Nic takového tu není.") : T("Zatím tu nejsou žádné příspěvky."))),
      /*#__PURE__*/React.createElement("p", { className: "karty-dlg-stav" }, T("Vybráno") + ': ' + vybrane.length + (vybrane.length >= KARTY_NEJVIC ? ' (' + T('víc nejde') + ')' : '')),
      chyba && /*#__PURE__*/React.createElement("p", { className: "karty-dlg-chyba" }, chyba),
      /*#__PURE__*/React.createElement("div", { className: "karty-dlg-akce" },
        onOdebrat && /*#__PURE__*/React.createElement("button", { type: "button", className: "karty-dlg-odebrat", onClick: onOdebrat }, T("Odebrat")),
        /*#__PURE__*/React.createElement("button", { type: "button", onClick: onZavri }, T("Zrušit")),
        /*#__PURE__*/React.createElement("button", { type: "button", className: "karty-dlg-hlavni", onClick: hotovo }, volba ? T("Uložit") : T("Vložit")))));
}

function AboutPage({ stranka, canEdit, user, vlastnik = null, upravitHned = false, onKonecUprav = null, onDoKose = null, onSave, onHome, onSignIn, onSignInPriprav, onSignOut, menuStranky = [], onStranka, jazyk = 'cs', onJazyk, extra = null , zaznamy = [], kolekce = [], onOtevriZaznam = null, odkazy = null}) {
  const lomitko = useRef(null); // me784
  const s = stranka || {};
  // Když je zapnutá angličtina a stránka má anglickou verzi, ukáže se ta.
  const title = s.nazev || T('Stránka');
  const html = s.html || '';
  const bodyRef = useRef(null);
  const fileRef = useRef(null);
  const [editing, setEditing] = useState(false);
  const [titleBuf, setTitleBuf] = useState(title);
  const [seoTitleBuf, setSeoTitleBuf] = useState(s.seoTitulek || '');
  const [seoDescriptionBuf, setSeoDescriptionBuf] = useState(s.seoPopis || '');
  const [slugBuf, setSlugBuf] = useState(s.slug || '');
  const [saving, setSaving] = useState(false);
  const [hotovo, setHotovo] = useState(null); // me542: po uložení tlačítko chvíli ukáže Uloženo / Zveřejněno, pak se editor zavře
  const [error, setError] = useState('');
  // me569: Posts block. dlgKaret = { blok: existing placeholder or null, volba }
  const [dlgKaret, setDlgKaret] = useState(null);
  const telo = useRef(null);
  // me776: the photos of a page grow like those of a post; post cards and linked pictures keep their own tap
  const [lightbox, setLightbox] = useState(null);
  const klikFotka = e => {
    if (odkazy && klikNaVnitrniOdkaz(e, odkazy.ctx, odkazy.onCil)) return; // me784
    if (e.target.closest && e.target.closest('a, button, .rte-karty')) return;
    const f = lightboxTarget(e);
    if (f) setLightbox(f);
  };
  // me784: who links to this page; the owner is asked before those links would turn into plain text
  const zminky = React.useMemo(() => odkazy && s.id ? najdiZminky(cilStranky(s), odkazy.ctx, editing) : [], [s.id, s.slug, editing, odkazy && odkazy.ctx]);
  const [varovani, setVarovani] = useState('');
  const veta = s.stav === 'koncept' ? '' : vetaVarovani(zminky);
  const stitkyDeniku = (() => {
    const m = {};
    (zaznamy || []).forEach(e => { if (e && !e.deleted && !e.koncept) (e.tags || []).forEach(t => { const k = _nk(t); if (k) { if (!m[k]) m[k] = { t: t, n: 0 }; m[k].n++; } }); });
    return Object.keys(m).map(k => m[k]).sort((a, b) => b.n - a.n || a.t.localeCompare(b.t, 'cs')).map(x => x.t);
  })();
  const klicKaret = (zaznamy || []).length + '|' + (zaznamy || []).reduce((m, e) => Math.max(m, e.updatedAt || 0), 0) + '|' + JSON.stringify((kolekce || []).map(c => [c.id, c.name, c.entryIds, c.tags, c.excludeIds]));
  const htmlTela = React.useMemo(() => {
    if (editing) return '';
    const h = uklidRadkyUFotekHtml(doplnPopiskyFotek(sanitizeRichHtml(html), title));
    return odkazy ? upravVnitrniOdkazy(h, odkazy.ctx) : h;
  }, [html, title, editing, odkazy && odkazy.ctx]);
  useEffect(() => {
    if (editing || !telo.current) return;
    vykresliKarty(telo.current, zaznamy, kolekce, onOtevriZaznam, canEdit);
  }, [editing, htmlTela, klicKaret, canEdit]);
  useEffect(() => {
    if (editing && bodyRef.current) vykresliKarty(bodyRef.current, zaznamy, kolekce, null, true, true);
  }, [editing, klicKaret]);
  // In the editor a click on a placeholder opens it for changes.
  useEffect(() => {
    if (!editing || !bodyRef.current) return;
    const ed = bodyRef.current;
    const klik = ev => {
      const b = ev.target && ev.target.closest ? ev.target.closest('.rte-karty') : null;
      if (!b || !ed.contains(b)) return;
      ev.preventDefault();
      setDlgKaret({ blok: b, volba: { ids: b.hasAttribute('data-ids') ? idsKaret(b.getAttribute('data-ids')) : prispevkyBloku(b, zaznamy, kolekce).slice(0, pocetKaret(b.getAttribute('data-pocet'))).map(e => e.id) } });
    };
    ed.addEventListener('click', klik);
    return () => ed.removeEventListener('click', klik);
  }, [editing]);
  const hotovoKaret = volba => {
    const novy = blokKaret(volba, kolekce);
    if (dlgKaret && dlgKaret.blok && dlgKaret.blok.parentNode) dlgKaret.blok.replaceWith(novy);
    else if (bodyRef.current) kamVlozit.current = vlozBlok(bodyRef.current, novy, kamVlozit.current);
    if (bodyRef.current) vykresliKarty(bodyRef.current, zaznamy, kolekce, null, true, true);
    setDlgKaret(null);
  };
  const odebratKarty = () => { if (dlgKaret && dlgKaret.blok) dlgKaret.blok.remove(); setDlgKaret(null); };

  useEffect(() => {
    if (!editing) {
      setTitleBuf(title);
      setSeoTitleBuf(s.seoTitulek || '');
      setSeoDescriptionBuf(s.seoPopis || '');
      setSlugBuf(s.slug || '');
    }
  }, [title, s.seoTitulek, s.seoPopis, s.slug, editing]);

  const doKose = () => { setSaving(true); Promise.resolve(onDoKose()).catch(err => { setSaving(false); setError((err && err.message) || T('Smazání selhalo.')); }); };
  const beginEdit = () => {
    setTitleBuf(title);
    setSeoTitleBuf(s.seoTitulek || '');
    setSeoDescriptionBuf(s.seoPopis || '');
    setSlugBuf(s.slug || '');
    setError('');
    setHotovo(null);
    setEditing(true);
  };
  const cancelEdit = () => {
    setEditing(false);
    setError('');
    if (onKonecUprav) onKonecUprav();
  };
  // me539: stránka otevřená z přehledu stránek jde rovnou do editoru
  useEffect(() => { if (upravitHned && canEdit) beginEdit(); }, []);
  // me186: stejně jako u příspěvků. Koncept má hlavní tlačítko Zveřejnit,
  // zveřejněná stránka jde ikonou vrátit do konceptů.
  const save = async (novyStav, odkud) => {
    if (!onSave) return;
    if (typeof novyStav !== 'string') novyStav = undefined;
    setSaving(true);
    setError('');
    setHotovo(null);
    try {
      await onSave({
        nazev: titleBuf,
        html: bodyRef.current ? htmlKUlozeni(bodyRef.current, kolekce) : s.html,
        slug: slugBuf,
        seoTitulek: seoTitleBuf,
        seoPopis: seoDescriptionBuf
      }, novyStav);
      const druh = odkud === 'koncept' ? 'koncept' : novyStav === 'publikovano' ? 'zverejneno' : novyStav === 'koncept' ? null : 'ulozeno';
      const zavri = () => { setHotovo(null); setEditing(false); if (onKonecUprav) onKonecUprav(); };
      if (druh) { setHotovo(druh); setTimeout(zavri, 700); } else zavri();
    } catch (err) {
      setError((err && err.message) || T('Uložení se nepodařilo.'));
    } finally {
      setSaving(false);
    }
  };
  // Řádek, na který se vloží nahrávaná fotka. Schová se při kliknutí na „+",
  // protože než se fotka nahraje, kurzor už v textu stát nemusí.
  const kamVlozit = useRef(null);
  const zapamatujMisto = () => { kamVlozit.current = radekSKurzorem(bodyRef.current); };
  const insertImage = url => {
    if (!bodyRef.current || !url) return;
    const block = document.createElement('div');
    const img = document.createElement('img');
    img.src = url;
    block.appendChild(img);
    kamVlozit.current = vlozBlok(bodyRef.current, block, kamVlozit.current);
  };
  const onPickFiles = e => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    files.forEach(file => uploadImageGetUrl(file, insertImage));
  };
  const pasteSafe = e => {
    const images = Array.from(e.clipboardData && e.clipboardData.items || []).filter(item => item.type && item.type.startsWith('image/'));
    if (images.length) {
      e.preventDefault();
      zapamatujMisto();
      images.forEach(item => { const file = item.getAsFile(); if (file) uploadImageGetUrl(file, insertImage); });
      return;
    }
    const rich = e.clipboardData && e.clipboardData.getData('text/html');
    const plain = e.clipboardData && e.clipboardData.getData('text/plain');
    if (!rich && !plain) return;
    e.preventDefault();
    document.execCommand('insertHTML', false, rich ? ocistiVlozeny(rich) : String(plain || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>'));
  };
  const dropSafe = e => {
    const images = Array.from(e.dataTransfer && e.dataTransfer.files || []).filter(file => file.type && file.type.startsWith('image/'));
    if (images.length) {
      e.preventDefault();
      kamVlozit.current = radekPodBodem(bodyRef.current, e.clientX, e.clientY) || radekSKurzorem(bodyRef.current);
      images.forEach(file => uploadImageGetUrl(file, insertImage));
      return;
    }
    const rich = e.dataTransfer && e.dataTransfer.getData('text/html');
    if (rich) {
      e.preventDefault();
      document.execCommand('insertHTML', false, ocistiVlozeny(rich));
    }
  };
  // Editor jsou dvě pole (česky a anglicky) a lišta má platit pro to,
  // ve kterém člověk zrovna píše. Jinak by formátování v anglické verzi
  // tiše přeskočilo do české.
  const posledniEditor = useRef(null);
  const editory = () => [bodyRef.current].filter(Boolean);
  const aktivniEditor = () => {
    const selection = window.getSelection();
    if (selection && selection.rangeCount) {
      let uzel = selection.getRangeAt(0).commonAncestorContainer;
      if (uzel && uzel.nodeType !== 1) uzel = uzel.parentNode;
      const nalezeny = editory().find(el => uzel && el.contains(uzel));
      if (nalezeny) { posledniEditor.current = nalezeny; return nalezeny; }
    }
    return posledniEditor.current || bodyRef.current;
  };
  const command = (cmd, value) => {
    const editor = aktivniEditor();
    if (!editor) return;
    editor.focus();
    document.execCommand(cmd, false, value || null);
  };
  const toggleBlock = tag => {
    const editor = aktivniEditor();
    const selection = window.getSelection();
    let node = selection && selection.anchorNode;
    let active = false;
    while (node && node !== editor) {
      if (node.nodeName === tag.toUpperCase()) { active = true; break; }
      node = node.parentNode;
    }
    command('formatBlock', active ? '<div>' : '<' + tag + '>');
  };
  // (s91: zvýraznění řeší komponenta Zvyraznovac)
  const addLink = () => {
    const url = window.prompt(T('Vlož odkaz (URL):'), 'https://');
    if (url) command('createLink', url);
  };
  // Klik do lišty bere ohnisko z textu, proto si výběr schováme dopředu.
  const rememberSelection = () => {
    const selection = window.getSelection();
    window.__aboutSelection = selection && selection.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
    aktivniEditor();
  };
  const obnovVyber = () => {
    const editor = posledniEditor.current || bodyRef.current;
    if (!editor) return null;
    editor.focus();
    if (window.__aboutSelection) {
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(window.__aboutSelection);
    }
    return editor;
  };
  const selectCommand = (cmd, value) => {
    if (!value) return;
    const editor = obnovVyber();
    if (!editor) return;
    document.execCommand(cmd, false, value);
  };
  // Velikost písma v pixelech, ne staré stupně prohlížeče. Hodnota „0" velikost sundá.
  const zmenVelikost = hodnota => {
    const editor = obnovVyber();
    if (!editor) return;
    nastavVelikostPisma(editor, hodnota === '0' ? '' : hodnota);
  };
  const EditorButton = ({ onClick, title: buttonTitle, children }) => /*#__PURE__*/React.createElement("button", {
    type: "button",
    onMouseDown: e => e.preventDefault(),
    onClick: onClick,
    title: buttonTitle
  }, children);

  return /*#__PURE__*/React.createElement("div", { className: "mym-wrap about-page" },
    VYPIS_JEN_TEXT && !user && /*#__PURE__*/React.createElement(SluzbaLista, { onSignIn, onSignInPriprav }),
    (!VYPIS_JEN_TEXT || user) && /*#__PURE__*/React.createElement("div", { className: "mym-head" },
      /*#__PURE__*/React.createElement("div", { className: "mym-head-in" },
        znackaVlevo("mym-brandlink flex items-center gap-2 text-[14px] sm:text-[15px] font-bold tracking-[0.2em] text-accent hover:opacity-80 transition-opacity"),
        /*#__PURE__*/React.createElement("button", { onClick: onHome, title: TITULEK_UPROSTRED, className: "mym-wordmark-pub" }, napisZnacky()),
        /*#__PURE__*/React.createElement("div", { className: "mym-page-actions flex items-center gap-2" + (vlastnik ? " ma-vlastnika" : "") },
          /*#__PURE__*/React.createElement(MenuStranek, { stranky: menuStranky, aktivni: s.slug, onStranka: onStranka, navic: [user && !vlastnik && { text: T("Odhlásit"), akce: onSignOut }, (!user && onSignIn && ukazPrihlaseni()) && { text: T("Přihlásit"), akce: onSignIn }] }),
          /*#__PURE__*/React.createElement(PrepinacJazyka, { jazyk: jazyk, onZmena: onJazyk }),
          vlastnik ? /*#__PURE__*/React.createElement(MenuVlastnika, { vlastnik: vlastnik, stranky: menuStranky, onStranka: onStranka }) :
          user && /*#__PURE__*/React.createElement("button", { onClick: onSignOut, title: T("Odhlásit správce"), className: "mym-odhlasit h-9 px-3.5 rounded-full border border-line text-faint hover:text-accent hover:border-accent text-[13px] font-semibold transition-colors" }, T("Odhlásit"))
        )
      )
    ),
    /*#__PURE__*/React.createElement("main", { className: "about-shell" },
      editing ? /*#__PURE__*/React.createElement(React.Fragment, null,
        /*#__PURE__*/React.createElement("div", { className: "se-lista jrn-lista" },
          /*#__PURE__*/React.createElement("button", { type: "button", onClick: cancelEdit, disabled: saving, title: T("Zrušit úpravy"), className: "jrn-zpet" },
            /*#__PURE__*/React.createElement("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M18 6L6 18" }), /*#__PURE__*/React.createElement("path", { d: "M6 6l12 12" })), T("Zrušit")), /*#__PURE__*/React.createElement("span", { className: "jrn-stav" }, s.stav === 'koncept' ? T("koncept") : T("zveřejněno")), /*#__PURE__*/React.createElement(TahaciNastroje, null, React.createElement(EditorButton, { onClick: () => command('bold'), title: T("Tučné") }, /*#__PURE__*/React.createElement("strong", null, "B")), React.createElement(EditorButton, { onClick: () => command('italic'), title: T("Kurzíva") }, /*#__PURE__*/React.createElement("em", null, "I")), React.createElement(EditorButton, { onClick: () => command('underline'), title: T("Podtržení") }, /*#__PURE__*/React.createElement("span", { className: "underline" }, "U")), React.createElement(EditorButton, { onClick: () => command('strikeThrough'), title: T("Přeškrtnout") }, /*#__PURE__*/React.createElement("span", { className: "line-through" }, "S")), React.createElement(Zvyraznovac, { Btn: EditorButton, editor: aktivniEditor }), React.createElement(GhostTlacitko, { Btn: EditorButton, editor: aktivniEditor }), React.createElement(EditorButton, { onClick: () => nadpisNeboVelke(aktivniEditor(), () => toggleBlock('h2')), title: T("Nadpis. S označenými slovy zvětší jen je.") }, "H"), React.createElement(EditorButton, { onClick: () => toggleBlock('blockquote'), title: T("Citace") }, /*#__PURE__*/React.createElement("span", { className: "about-tb-uvozovka" }, "”")), React.createElement(EditorButton, { onClick: () => command('insertUnorderedList'), title: T("Odrážky") }, /*#__PURE__*/React.createElement("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("line", { x1: 9, y1: 6, x2: 20, y2: 6 }), /*#__PURE__*/React.createElement("line", { x1: 9, y1: 12, x2: 20, y2: 12 }), /*#__PURE__*/React.createElement("line", { x1: 9, y1: 18, x2: 20, y2: 18 }), /*#__PURE__*/React.createElement("circle", { cx: 4.5, cy: 6, r: 1.4, fill: "currentColor", stroke: "none" }), /*#__PURE__*/React.createElement("circle", { cx: 4.5, cy: 12, r: 1.4, fill: "currentColor", stroke: "none" }), /*#__PURE__*/React.createElement("circle", { cx: 4.5, cy: 18, r: 1.4, fill: "currentColor", stroke: "none" }))), React.createElement(EditorButton, { onClick: () => command('insertOrderedList'), title: T("Číslovaný seznam") }, /*#__PURE__*/React.createElement("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("line", { x1: 10, y1: 6, x2: 20, y2: 6 }), /*#__PURE__*/React.createElement("line", { x1: 10, y1: 12, x2: 20, y2: 12 }), /*#__PURE__*/React.createElement("line", { x1: 10, y1: 18, x2: 20, y2: 18 }), /*#__PURE__*/React.createElement("text", { x: 2, y: 8.5, fontSize: 8, fontWeight: 700, fill: "currentColor", stroke: "none" }, "1"), /*#__PURE__*/React.createElement("text", { x: 2, y: 14.5, fontSize: 8, fontWeight: 700, fill: "currentColor", stroke: "none" }, "2"), /*#__PURE__*/React.createElement("text", { x: 2, y: 20.5, fontSize: 8, fontWeight: 700, fill: "currentColor", stroke: "none" }, "3"))), React.createElement("span", { className: "about-tb-sep", "aria-hidden": "true" }), React.createElement(EditorButton, { onClick: addLink, title: T("Odkaz") }, /*#__PURE__*/React.createElement("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" }), /*#__PURE__*/React.createElement("path", { d: "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" }))), odkazy && React.createElement(TlacitkoLomitko, { ovladac: lomitko }), React.createElement("span", { className: "about-tb-sep", "aria-hidden": "true" }), React.createElement("select", { title: T("Písmo"), defaultValue: "", onMouseDown: rememberSelection, onChange: e => { selectCommand('fontName', e.target.value); e.target.selectedIndex = 0; } },
            [["", T("Písmo")], ["Satoshi", "Satoshi"], ["Spectral", "Spectral"], ["Space Mono", "Mono"]].map(option => /*#__PURE__*/React.createElement("option", { key: option[1], value: option[0], style: { fontFamily: option[0] ? "'" + option[0] + "', " + (option[0] === 'Spectral' ? 'serif' : option[0] === 'Space Mono' ? 'monospace' : 'sans-serif') : "inherit" } }, option[1]))
          ), React.createElement("select", { title: T("Velikost písma"), defaultValue: "", onMouseDown: rememberSelection, onChange: e => { zmenVelikost(e.target.value); e.target.selectedIndex = 0; } },
            [["", T("Velikost")], ["0", T("Základní (19)")]].concat(VELIKOSTI_PISMA.map(v => [String(v), v + " px"]))
              .map(option => /*#__PURE__*/React.createElement("option", { key: option[0], value: option[0] }, option[1]))
          )),
          /*#__PURE__*/React.createElement("div", { className: "jrn-lista-akce" },
            error && /*#__PURE__*/React.createElement("span", { className: "about-error" }, error),
            // me540: koš rovnou v editoru stránky jako u příspěvku; stránka jde do koše v přehledu stránek, odkud jde obnovit
            onDoKose && /*#__PURE__*/React.createElement("button", { type: "button", onClick: () => { if (veta) setVarovani('smazat'); else doKose(); }, disabled: saving, className: "jrn-ikona jrn-smazat", title: T("Smazat stránku"), "aria-label": T("Smazat stránku") },
              /*#__PURE__*/React.createElement("svg", { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" }))),
            s.stav === 'koncept'
              ? /*#__PURE__*/React.createElement("button", { type: "button", onClick: () => save(undefined, 'koncept'), disabled: saving || !!hotovo, className: "jrn-koncept-tl" + (hotovo === 'koncept' ? " je-hotovo" : ""), title: T("Uložit jako koncept") }, hotovo === 'koncept' ? "\u2713 " + T("Uloženo") : T("Uložit koncept"))
              // me746: the crossed eye is a quiet word (Unpublish), and it stands between the trash and the main button
              : /*#__PURE__*/React.createElement("button", { type: "button", onClick: () => { if (veta) setVarovani('koncept'); else save('koncept'); }, disabled: saving, className: "jrn-koncept-tl", title: T("Vrátit do konceptů") }, T("Zrušit zveřejnění")),
            /*#__PURE__*/React.createElement("button", { type: "button", onClick: () => save(s.stav === 'koncept' ? 'publikovano' : undefined), disabled: saving || !!hotovo, className: "jrn-ulozit" + (hotovo === 'ulozeno' || hotovo === 'zverejneno' ? " je-hotovo" : ""), "aria-live": "polite" },
              /*#__PURE__*/React.createElement("svg", { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.6, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M20 6L9 17l-5-5" })),
              hotovo === 'zverejneno' ? T("Zveřejněno") : hotovo === 'ulozeno' ? T("Uloženo") : saving ? T("Ukládám…") : s.stav === 'koncept' ? T("Zveřejnit") : T("Uložit"))
          )
        ),
        varovani && veta && React.createElement(VarovaniOdkazu, { veta: veta, ano: varovani === 'smazat' ? T("Do koše") : T("Zrušit zveřejnění"), onNe: () => setVarovani(''), onAno: () => { const co = varovani; setVarovani(''); if (co === 'smazat') doKose(); else save('koncept'); } }),
        /*#__PURE__*/React.createElement("div", { className: "se-papir" },
        /*#__PURE__*/React.createElement("input", { className: "about-title-input", value: titleBuf, maxLength: 120, onChange: e => setTitleBuf(e.target.value), placeholder: T("Nadpis stránky"), "aria-label": T("Nadpis stránky") }),
        /*#__PURE__*//*#__PURE__*/React.createElement(PlovouciNastroje, {
    editor: () => bodyRef.current,
    format: [],
    vlozit: [React.createElement(EditorButton, { onClick: () => { zapamatujMisto(); if (fileRef.current) fileRef.current.click(); }, title: T("Vložit obrázek") }, /*#__PURE__*/React.createElement("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("rect", { x: 3, y: 3, width: 18, height: 18, rx: 2 }), /*#__PURE__*/React.createElement("circle", { cx: 8.5, cy: 8.5, r: 1.5 }), /*#__PURE__*/React.createElement("path", { d: "M21 15l-5-5L5 21" }))), React.createElement(EditorButton, { onClick: addLink, title: T("Odkaz") }, /*#__PURE__*/React.createElement("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" }), /*#__PURE__*/React.createElement("path", { d: "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" }))), React.createElement(EditorButton, { onClick: () => { zapamatujMisto(); kamVlozit.current = vlozBlok(bodyRef.current, document.createElement('hr'), kamVlozit.current); }, title: T("Oddělovač") }, React.createElement("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", "aria-hidden": "true" }, React.createElement("path", { d: "M3 12h18" }), React.createElement("path", { d: "M8 6h8", opacity: .45 }), React.createElement("path", { d: "M8 18h8", opacity: .45 }))), React.createElement(EditorButton, { onClick: () => { zapamatujMisto(); setDlgKaret({ blok: null, volba: null }); }, title: T("Příspěvky jako karty") }, React.createElement("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, React.createElement("rect", { x: 3, y: 3, width: 7, height: 7, rx: 1.5 }), React.createElement("rect", { x: 14, y: 3, width: 7, height: 7, rx: 1.5 }), React.createElement("rect", { x: 3, y: 14, width: 7, height: 7, rx: 1.5 }), React.createElement("rect", { x: 14, y: 14, width: 7, height: 7, rx: 1.5 })))]
  }),
        React.createElement(PresouvaniRadku, { editor: () => bodyRef.current }),
        odkazy && React.createElement(OdkazDovnitr, { editor: () => bodyRef.current, polozky: () => odkazy.polozky('s:' + s.id), onOtevreno: odkazy.nactiZapisy, ovladac: lomitko }),
        /*#__PURE__*/React.createElement("div", { ref: bodyRef, className: "about-editor rte jrn-notes", contentEditable: true, suppressContentEditableWarning: true, role: "textbox", "aria-multiline": "true", "aria-label": T("Obsah stránky"), "data-ph": T("Sem napiš text stránky…"), onPaste: pasteSafe, onDrop: dropSafe, dangerouslySetInnerHTML: { __html: sanitizeRichHtml(s.html || '') } }),
        // me781: Address stands on the sheet, under the text, as in a post
        /*#__PURE__*/React.createElement(SeoStranky, { slug: slugBuf, setSlug: setSlugBuf, titulek: seoTitleBuf, setTitulek: setSeoTitleBuf, popis: seoDescriptionBuf, setPopis: setSeoDescriptionBuf, nazev: titleBuf, puvodniSlug: s.slug, nahradniPopis: s.seoPopis ? '' : ((document.querySelector('meta[name="description"]') || {}).content || '') }),
        React.createElement(Zminky, { zminky: zminky, trida: "jrn-backlinks" })
        ),
        /*#__PURE__*/React.createElement("input", { ref: fileRef, type: "file", accept: "image/*", multiple: true, onChange: onPickFiles, style: { display: 'none' } }),
        dlgKaret && /*#__PURE__*/React.createElement(DialogKaret, { volba: dlgKaret.volba, zaznamy: zaznamy, onHotovo: hotovoKaret, onOdebrat: dlgKaret.blok ? odebratKarty : null, onZavri: () => setDlgKaret(null) })
      ) : /*#__PURE__*/React.createElement(React.Fragment, null,
        // me337: stránky deníku stejně jako What changed: drobný popisek s linkou, velký nadpis, text v rámečku
        // me337: místo tlačítka Edit v liště je na konci popisku tichá tužka (jen pro majitele)
        /*#__PURE__*/React.createElement("p", { className: "about-stitek" },
          /*#__PURE__*/React.createElement("span", null, JMENO_V_HLAVICCE || 'nothings'),
          /*#__PURE__*/React.createElement("span", { className: "about-stitek-linka", "aria-hidden": "true" }),
          canEdit && /*#__PURE__*/React.createElement("button", { type: "button", onClick: beginEdit, className: "about-tuzka", title: T("Upravit"), "aria-label": T("Upravit") },
            /*#__PURE__*/React.createElement("svg", { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" },
              /*#__PURE__*/React.createElement("path", { d: "M12 20h9" }), /*#__PURE__*/React.createElement("path", { d: "M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" })))),
        /*#__PURE__*/React.createElement("h1", { className: "about-title" + stupenNadpisu(title) }, title),
        s.stav === 'koncept' && /*#__PURE__*/React.createElement("p", { className: "about-koncept" }, T("Koncept, veřejnost tuhle stránku zatím nevidí.")),
        // Mezera místo textu znamená, že se ještě čeká na data. Tělo je pak
        // průhledné a jakmile dorazí skutečný text, jemně naskočí, ať se
        // neobjeví ze vteřiny na vteřinu.
        html ? /*#__PURE__*/React.createElement("div", { ref: telo, onClick: klikFotka, className: "about-body rte" + (String(html).trim() ? " je-hotove" : " je-prazdne"), dangerouslySetInnerHTML: { __html: htmlTela } }) : /*#__PURE__*/React.createElement("p", { className: "about-empty" }, canEdit ? "Stránka je zatím prázdná. Klikni nahoře na Upravit a napiš vlastní text." : T("Stránka se teprve plní.")),
        String(html).trim() && React.createElement(Zminky, { zminky: zminky, trida: "about-zminky", onCil: odkazy && odkazy.onCil }), // me784
        (!html || String(html).trim()) && extra // me755: the neighbours from the menu wait for the text
      )
    ),
    lightbox && React.createElement(PhotoLightbox, { foto: lightbox, onClose: () => setLightbox(null) })
  );
}

/* ---------- Veřejný read-only detail karty (pro nepřihlášené návštěvníky) ---------- */
// s86: vytaženo z komponenty galerie ven, aby stejnou adresu náhledu uměl složit i detail
// (náhled z karty je už v mezipaměti, v detailu se ukáže hned, než dorazí velká fotka).
// Hlavní obrázek záznamu, jak ho bere karta v galerii (čte se ze syrového HTML).
const journalMedia = html => {
  const s = html || '';
  const imgs = s.match(/<img[^>]+>/ig) || [];
  for (let i = 0; i < imgs.length; i++) {
    if (/lc-fav|s2\/favicons/i.test(imgs[i])) continue;
    const mm = imgs[i].match(/\ssrc=["']([^"']+)["']/i); // me608: ne data-fallback-src
    if (mm) return { kind: 'img', src: mm[1] };
  }
  const m = s.match(/<video[^>]+src=["']([^"']+)["']/i);
  if (m) return { kind: 'video', src: m[1] };
  const yt = s.match(/(?:youtube\.com\/(?:watch\?[^"'<>\s]*v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i);
  if (yt) return { kind: 'yt', src: 'https://i.ytimg.com/vi/' + yt[1] + '/hqdefault.jpg' };
  const mp = s.match(/<iframe[^>]+src=["']([^"']*mapy\.(?:cz|com)[^"']*)["']/i);
  if (mp) return { kind: 'map', src: mp[1] };
  const a = s.match(/<a[^>]+href=["']([^"']+)["']/i);
  if (a && /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i.test(a[1])) return { kind: 'video', src: a[1] };
  return null;
};
// Náhled fotky na kartě. Jde přes wsrv.nl schválně: je to celosvětová síť,
// kdežto Firebase Storage leží na jednom místě, takže vzdálenému návštěvníkovi
// by se fotky táhly přes půl světa. Přes tu službu zároveň říkáme, jak velký
// náhled chceme a v jakém formátu, takže se nepřenáší víc pixelů, než se
// na kartu vejde. Detail záznamu jde od s86 stejnou cestou (detailImg v core.js),
// jen v plné velikosti 1200 px.
const sirkaNahledu = () => {
  const sirka = (typeof window !== 'undefined' && window.innerWidth) || 1200;
  const hustota = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
  // na mobilu jsou dva sloupce, na širší obrazovce tři
  const karta = sirka < 640 ? sirka / 2 : Math.min(420, sirka / 3);
  return Math.max(320, Math.min(800, Math.round(karta * hustota)));
};
const cardImg = (e, m) => {
  const base = (e && e.cover) || (e && e.thumb) || (m && m.src) || '';
  if (!/^https?:\/\//i.test(base)) return base;
  // me608: snímek stránky (mshots) jde napřímo: přes wsrv by se uložil rozpracovaný zástupný
  // obrázek na rok a karta by snímek nepoznala (zkoušení znovu hledá /mshots/ v adrese)
  if (/\/\/s\.wordpress\.com\/mshots\//i.test(base)) return base.replace(/&amp;/g, '&');
  return 'https://wsrv.nl/?url=' + encodeURIComponent(base)
    + '&w=' + sirkaNahledu() + '&output=webp&q=72&we&maxage=1y';
};
// me286: sdílení příspěvku. Na dotykovém zařízení otevře nabídku sdílení telefonu,
// jinde zkopíruje odkaz a tlačítko samo na 2 s ukáže „Copied“ (žádná bublina navíc).
// Sdílí se adresa z adresního řádku: /<slug> u záznamu s vlastní adresou, jinak #journal/<id>.
function adresaKeSdileni() {
  const h = /^#journal\/[A-Za-z0-9_-]+$/.test(location.hash || '') ? location.hash : '';
  return location.origin + location.pathname + h;
}
function zkopirujText(t) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(t);
  return new Promise((ok, chyba) => {
    try {
      const ta = document.createElement('textarea');
      ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const v = document.execCommand('copy'); ta.remove();
      v ? ok() : chyba(new Error('copy'));
    } catch (e) { chyba(e); }
  });
}
function SdiletZaznam({ nazev }) {
  const [hotovo, setHotovo] = useState(false);
  const casRef = useRef(null);
  // me290: „Copied“ zůstane, dokud je na tlačítku myš; zmizí po odjetí, nejdřív za 2 s
  const najetoRef = useRef(false), odRef = useRef(0);
  useEffect(() => () => clearTimeout(casRef.current), []);
  const zkusZhasnout = () => {
    clearTimeout(casRef.current);
    const zbyva = 2000 - (Date.now() - odRef.current);
    if (zbyva > 0) { casRef.current = setTimeout(zkusZhasnout, zbyva); return; }
    if (!najetoRef.current) setHotovo(false);
  };
  const dotyk = (() => { try { return !!navigator.share && window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } })();
  const klik = () => {
    const url = adresaKeSdileni();
    if (dotyk) { navigator.share({ title: nazev || document.title, url }).catch(() => {}); return; }
    zkopirujText(url).then(() => {
      setHotovo(true);
      odRef.current = Date.now();
      zkusZhasnout();
    }).catch(() => { try { window.prompt(T('Zkopírujte odkaz'), url); } catch (e) {} });
  };
  const ikona = hotovo
    ? React.createElement("svg", { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, React.createElement("path", { d: "M20 6 9 17l-5-5" }))
    : React.createElement("svg", { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" },
        React.createElement("path", { d: "M12 3v12" }), React.createElement("path", { d: "m7 8 5-5 5 5" }), React.createElement("path", { d: "M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" }));
  return React.createElement("button", { type: "button", className: "pd-sdilet" + (hotovo ? " je-hotovo" : ""), onClick: klik,
    onMouseEnter: () => { najetoRef.current = true; },
    onMouseLeave: () => { najetoRef.current = false; if (hotovo) zkusZhasnout(); }, title: dotyk ? T("Sdílet") : T("Zkopírovat odkaz") },
    ikona, React.createElement("span", null, hotovo ? T("Zkopírováno") : T("Sdílet")),
    React.createElement("span", { className: "jen-ctecka", "aria-live": "polite" }, hotovo ? T("Odkaz zkopírován") : ""));
}

// me287: datum pod nadpisem příspěvku v jazyce stránky („15 November 2026“, „15. listopadu 2026“)
const datumDlouze = (dk, jazyk) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dk || ''));
  if (!m) return fmtJournalDate(dk);
  try { return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString(jazyk === 'cs' ? 'cs-CZ' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); }
  catch (e) { return fmtJournalDate(dk); }
};
function PublicDetail({ entry, onBack, zpetNa = '', onHome, user, onSignIn, onSignInPriprav, onAbout, menuStranky = [], onStranka, jazyk = 'cs', onJazyk, dalsi = null, predchozi = null, aktivniVMenu = '', odkazy = null }) {
  const tags = entry.tags || [];
  const [lightbox, setLightbox] = useState(null);
  // me602: Esc vrátí na stránku, ze které se příspěvek otevřel (zvětšená fotka má přednost)
  const lbRef = useRef(null); lbRef.current = lightbox;
  useEffect(() => {
    if (!zpetNa) return;
    const k = e => {
      if (e.key !== 'Escape' || lbRef.current || e.defaultPrevented) return;
      const a = document.activeElement;
      if (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
      onBack();
    };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [zpetNa, onBack]);
  // me297: příspěvek, který je jen úvodní fotka (.pd-nahled.cely): fotka je omezená výškou okna (82vh),
  // na výšku je tedy užší než sloupec. Řádek s datem a konec příspěvku dostanou stejnou šířku jako fotka.
  const jenNahled = !entry.title && !String(entry.notes || '').replace(/<[^>]*>/g, '').replace(/&nbsp;|\s/g, '');
  const [pomerNahledu, setPomerNahledu] = useState(0);
  const sirkaJakoFotka = jenNahled && pomerNahledu > 0
    ? { width: 'min(100%, calc(82vh * ' + (Math.round(pomerNahledu * 1000) / 1000) + '))', marginLeft: 'auto', marginRight: 'auto', boxSizing: 'border-box' }
    : undefined;
  const onBodyClick = e => {
    const src = lightboxTarget(e);
    if (src) { setLightbox(src); return; }
    if (odkazy && klikNaVnitrniOdkaz(e, odkazy.ctx, odkazy.onCil)) return; // me784
    // me79: náhled videa z YouTube jde přehrát i návštěvníkovi (dřív to uměl jen
    // editor vlastníka a tady se po kliknutí nestalo nic). Klik na obrázek video
    // přehraje na místě, klik na pruh s názvem ho otevře na YouTube.
    const yt = e.target.closest && e.target.closest('.ytembed');
    if (!yt) return;
    const id = yt.getAttribute('data-ytid');
    if (!id || !/^[\w-]{11}$/.test(id)) return;
    e.preventDefault();
    if (e.target.closest('.yt-bar')) {
      const adresa = safeRichUrl(yt.getAttribute('data-url') || '', 'href');
      window.open(/^https?:\/\//i.test(adresa) ? adresa : 'https://youtu.be/' + id, '_blank', 'noopener');
      return;
    }
    if (yt.querySelector('iframe')) return;
    const thumb = yt.querySelector('.yt-thumb') || yt;
    const ifr = document.createElement('iframe');
    ifr.src = 'https://www.youtube.com/embed/' + id + '?autoplay=1&rel=0';
    ifr.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
    ifr.setAttribute('allowfullscreen', '');
    ifr.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    thumb.appendChild(ifr);
    yt.classList.add('playing');
  };
  // s85: záznam, ve kterém je jen jedna fotka a žádný text, se ukáže větší.
  // Šířka se počítá z poměru stran tak, aby se fotka vešla na výšku do okna
  // (viz .pd-foto v index.html). Poměr je uložený v entry.ar; když chybí, změří se z fotky.
  const jenFoto = React.useMemo(() => {
    const h = entry.notes || "";
    if (entry.cover) return false; // me84: záznam s náhledem kreslí náhled, ne režim jedné fotky
    if (/<(video|iframe)\b|linkcard|ytembed|rte-gallery/i.test(h)) return false;
    if ((h.match(/<img\b/gi) || []).length !== 1) return false;
    return !h.replace(/<[^>]*>/g, "").replace(/&nbsp;|\s/g, "");
  }, [entry.id, entry.notes, entry.cover]);
  const teloRef = useRef(null);
  const [pomer, setPomer] = useState(entry.ar > 0 ? entry.ar : 0);
  useEffect(() => {
    setPomer(entry.ar > 0 ? entry.ar : 0);
    if (!jenFoto || entry.ar > 0) return;
    const img = teloRef.current && teloRef.current.querySelector("img");
    if (!img) return;
    const zmer = () => { if (img.naturalWidth && img.naturalHeight) setPomer(img.naturalWidth / img.naturalHeight); };
    if (img.complete) zmer(); else img.addEventListener("load", zmer);
    return () => img.removeEventListener("load", zmer);
  }, [entry.id, jenFoto]);
  const fotoRezim = jenFoto && pomer > 0;
  // místo, které nad a pod fotkou zabere hlavička, okraje, popisek s datem a případně název
  const fotoOdecist = 196 + (entry.title ? 48 : 0) + (zpetNa ? 46 : 0); // me771: 46 = the row with the way back
  // s86: fotky z úložiště jdou v detailu přes wsrv (viz detailImg v core.js).
  // Původní adresa zůstává v data-orig pro případ, že by wsrv selhal.
  const htmlTela = React.useMemo(() => {
    const d = rozeberHtml(entry.notes || "");
    d.querySelectorAll("img").forEach(img => {
      const s = img.getAttribute("src") || "", n = detailImg(s);
      if (n !== s) { img.setAttribute("data-orig", s); img.setAttribute("src", n); }
      img.setAttribute("decoding", "async");
      if (!String(img.getAttribute("alt") || "").trim() && entry.title) img.setAttribute("alt", String(entry.title)); // me394
    });
    uklidRadkyUFotek(d); // me531
    return odkazy ? upravVnitrniOdkazy(d.innerHTML, odkazy.ctx) : d.innerHTML; // me784
  }, [entry.id, entry.notes, entry.title, odkazy && odkazy.ctx]);
  const zminky = React.useMemo(() => odkazy ? najdiZminky(cilPrispevku(entry), odkazy.ctx, false) : [], [entry.id, entry.slug, odkazy && odkazy.ctx]); // me784
  React.useLayoutEffect(() => {
    const telo = teloRef.current;
    if (!telo) return;
    const zaloha = ev => {
      const t = ev.target;
      if (!t || t.tagName !== "IMG") return;
      const o = t.getAttribute("data-orig");
      if (o && t.src !== o) { t.removeAttribute("data-orig"); t.src = o; }
    };
    telo.addEventListener("error", zaloha, true);
    // Jen fotka: místo je vyhrazené podle poměru stran (nic neposkočí) a do příchodu
    // velké fotky je v něm náhled z karty.
    const img = fotoRezim ? telo.querySelector("img") : null;
    if (img) {
      img.style.aspectRatio = String(pomer);
      // přesně stejná adresa, jakou má karta v galerii, jinak by se náhled stahoval znovu
      const nahled = cardImg(entry, journalMedia(entry.notes));
      if (/^https?:/i.test(nahled) && !img.complete) {
        img.style.backgroundImage = 'url("' + nahled.replace(/"/g, "%22") + '")';
        img.style.backgroundSize = "cover";
        img.style.backgroundPosition = "center";
        const hotovo = () => { img.style.backgroundImage = ""; };
        img.addEventListener("load", hotovo, { once: true });
      }
    }
    return () => telo.removeEventListener("error", zaloha, true);
  }, [entry.id, htmlTela, fotoRezim, pomer]);
  // me287: datum, štítky a Sdílet v jednom tichém řádku pod nadpisem (dřív kurzíva nahoře a štítky osamoceně pod textem)
  // me771: a post that is only a photo closes with a tap beside it, like the photos on Now. Only the empty
  // space counts: buttons, links, the photo and the header keep their own taps. Not for posts with words.
  const klikVedle = e => {
    if (!(jenNahled || fotoRezim && !entry.title) || lightbox) return;
    const c = e.target.classList;
    if (['mym-wrap', 'pd-wrap', 'pd-zpet-radek', 'pd-body', 'pd-popisek', 'pd-radek-datum', 'pd-meta', 'pd-konec'].some(x => c && c.contains(x))) onBack();
  };
  const naStitek = t => { try { window.__galPendingTag = t; } catch (e) {} onBack(); };
  const metaEl = /*#__PURE__*/React.createElement("div", { className: "pd-radek-datum", style: sirkaJakoFotka },
    React.createElement("div", { className: "pd-meta" },
      React.createElement("span", { className: "pd-datum" }, datumDlouze(entry.date, jazyk)),
      tags.map(t => React.createElement(React.Fragment, { key: t },
        React.createElement("span", { className: "pd-tecka", "aria-hidden": "true" }, "·"),
        React.createElement("button", { type: "button", className: "pd-stitek", title: T("Filtrovat galerii podle #") + t, onClick: () => naStitek(t) }, "#" + t))),
      // me317: Share v řádku za štítky (dřív samo vpravo)
      React.createElement("span", { className: "pd-tecka", "aria-hidden": "true" }, "·"),
      React.createElement(SdiletZaznam, { nazev: entry.title })));
  // me287: konec příspěvku: zpět do deníku a další (starší) příspěvek
  // me320: konec příspěvku (jen telefon) jako dvě tenké lomené šipky (bez čárky): vlevo zpět do deníku, vpravo další příspěvek
  const sipka = d => React.createElement("svg", { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" },
    React.createElement("path", { d: d === 'l' ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6" }));
  const konecEl = /*#__PURE__*/React.createElement("nav", { className: "pd-konec", style: sirkaJakoFotka, "aria-label": T("Další čtení") },
    // me322: levá šipka = předchozí příspěvek (dřív vedla zpět do deníku a plela se s „předchozí“); zpět do deníku vede jméno v hlavičce
    predchozi ? React.createElement("button", { type: "button", className: "pd-konec-zpet", onClick: predchozi.onOpen, title: predchozi.nazev || T("Předchozí příspěvek"), "aria-label": T("Předchozí příspěvek") + (predchozi.nazev ? ": " + predchozi.nazev : "") }, sipka('l')) : React.createElement("span", null),
    dalsi && React.createElement("button", { type: "button", className: "pd-konec-dalsi", onClick: dalsi.onOpen, title: dalsi.nazev || T("Další příspěvek"), "aria-label": T("Další příspěvek") + (dalsi.nazev ? ": " + dalsi.nazev : "") }, sipka('r')));
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", { className: "mym-wrap", onClick: klikVedle },
    VYPIS_JEN_TEXT && /*#__PURE__*/React.createElement(SluzbaLista, { onSignIn: !user ? onSignIn : null, onSignInPriprav }),
    !VYPIS_JEN_TEXT && /*#__PURE__*/React.createElement("div", { className: "mym-head" },
      /*#__PURE__*/React.createElement("div", { className: "mym-head-in" },
        znackaVlevo("mym-brandlink flex items-center gap-2 text-[14px] sm:text-[15px] font-bold tracking-[0.2em] text-accent hover:opacity-80 transition-opacity"),
        /*#__PURE__*/React.createElement("button", { onClick: onBack, title: TITULEK_UPROSTRED, className: "mym-wordmark-pub" }, napisZnacky()),
        /*#__PURE__*/React.createElement("div", { className: "mym-page-actions flex items-center gap-2" },
          /*#__PURE__*/React.createElement(MenuStranek, { stranky: menuStranky, aktivni: aktivniVMenu, onStranka: onStranka, navic: [(!user && onSignIn && ukazPrihlaseni()) && { text: T("Přihlásit"), akce: onSignIn }] }),
          /*#__PURE__*/React.createElement(PrepinacJazyka, { jazyk: jazyk, onZmena: onJazyk })
        )
      )
    ),
    // me602: příspěvek otevřený z karet na stránce má nahoře tichý odkaz zpět na tu stránku
    zpetNa ? /*#__PURE__*/React.createElement("div", { className: "pd-zpet-radek" + (fotoRezim ? " pd-foto" : ""), style: { "--pd-ar": fotoRezim ? Math.round(pomer * 1000) / 1000 : undefined, "--pd-off": fotoRezim ? fotoOdecist + "px" : undefined } },
      /*#__PURE__*/React.createElement("button", { type: "button", className: "pd-zpet", onClick: onBack, title: T("Zpět na") + " " + zpetNa + " (Esc)" },
        /*#__PURE__*/React.createElement("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M19 12H5" }), /*#__PURE__*/React.createElement("path", { d: "M12 19l-7-7 7-7" })),
        /*#__PURE__*/React.createElement("span", null, zpetNa))) : null,
    /*#__PURE__*/React.createElement("div", { className: "pd-wrap" + (fotoRezim ? " pd-foto" : ""), style: { "--pd-ar": fotoRezim ? Math.round(pomer * 1000) / 1000 : undefined, "--pd-off": fotoRezim ? fotoOdecist + "px" : undefined, margin: "0 auto", padding: "1.5rem 1.25rem 2rem", minHeight: zpetNa ? "calc(100svh - 104px)" : "calc(100svh - 58px)", display: "flex", flexDirection: "column", justifyContent: "center", boxSizing: "border-box" } },
      // me83: vybraný náhledový obrázek je úvodním obrázkem záznamu
      entry.cover && /^https:\/\//i.test(entry.cover) ? /*#__PURE__*/React.createElement("img", {
        className: "pd-nahled" + (!entry.title && !String(entry.notes || '').replace(/<[^>]*>/g, '').replace(/&nbsp;|\s/g, '') ? " cely" : ""), src: detailImg(entry.cover), alt: "", onClick: e => setLightbox(fotkaKeZvetseni(e.currentTarget)),
        // me282: dokud se fotka stahuje, drží se pro ni místo 4:3 (app.html); po stažení má svůj poměr
        onLoad: e => { const t = e.currentTarget; t.classList.add("nacteno"); if (jenNahled && t.naturalWidth && t.naturalHeight) setPomerNahledu(t.naturalWidth / t.naturalHeight); },
        onError: e => { const t = e.currentTarget; if (t.src !== entry.cover) t.src = entry.cover; }
      }) : null,
      entry.title ? /*#__PURE__*/React.createElement("h1", { style: { fontFamily: "var(--pismo-nadpisu-prispevku), Georgia, serif", fontSize: "30px", fontWeight: 500, lineHeight: 1.2, color: "var(--ink)", margin: "0 0 .75rem" } },
        entry.titleUrl && /^https?:\/\//i.test(entry.titleUrl) ? /*#__PURE__*/React.createElement("a", { href: entry.titleUrl, target: "_blank", rel: "noopener noreferrer", style: { color: "inherit", textDecoration: "none" }, title: "Otevřít odkaz nadpisu" }, entry.title) : entry.title) : null,
      // běžný záznam: datum nad textem, štítky pod ním. Jen fotka: datum a štítky jako popisek pod fotkou.
      fotoRezim ? null : metaEl,
      /*#__PURE__*/React.createElement("div", { className: "rte pd-body" + (!/<(img|video|iframe)\b/i.test(htmlTela || "") && !String(htmlTela || "").replace(/<[^>]*>/g, "").replace(/&nbsp;|\s/g, "") ? " je-prazdne" : ""), ref: teloRef, style: { fontSize: "17px", lineHeight: 1.7, color: "var(--ink)" }, onClick: onBodyClick, dangerouslySetInnerHTML: { __html: htmlTela } }),
      fotoRezim
        ? /*#__PURE__*/React.createElement("div", { className: "pd-popisek" }, metaEl)
        : null,
      React.createElement(Zminky, { zminky: zminky, trida: "pd-zminky", onCil: odkazy && odkazy.onCil }),
      konecEl
    )
  ), lightbox && /*#__PURE__*/React.createElement(PhotoLightbox, { foto: lightbox, onClose: () => setLightbox(null) }));
}

// me657: a long quote at the top of the journal (or a long page title) gets smaller type.
// Three steps by the number of characters, decided at render time: nothing is measured, nothing jumps.
// Up to 40 characters stays exactly as before.
function stupenNadpisu(text) {
  const n = Array.from(String(text || '').trim()).length;
  return n > 90 ? ' je-dlouhy' : n > 40 ? ' je-stredni' : '';
}

// me659: the owner's menu says what Edit pages holds (pages, logs and Now are all made there),
// so a Log or Now that is not in the journal menu can still be found. A quiet line under the label, no new menu item.
// It is drawn by CSS from data-dovetek, so the text of the button itself stays "Edit pages".
function dovetekStranek() {
  return T("stránky, log, Now, Links, Me"); // me672, me748
}
