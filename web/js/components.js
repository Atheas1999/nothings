const Check = ({
  color = 'white'
}) => /*#__PURE__*/React.createElement("svg", {
  width: "11",
  height: "11",
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: color,
  strokeWidth: "3.5"
}, /*#__PURE__*/React.createElement("path", {
  d: "M20 6L9 17l-5-5"
}));

/* ---------- Lightbox (zvětšení fotky na celou obrazovku) ---------- */
// vrátí URL fotky, pokud klik padl na "skutečnou" fotku (ne na favicon/náhled odkazu/YouTube/mapu)
function lightboxTarget(e) {
  const img = e.target && e.target.tagName === 'IMG' ? e.target : null;
  if (!img) return null;
  if (img.closest && img.closest('.linkcard, .ytembed, .mapembed, .yt-thumb')) return null;
  if (/lc-fav|s2\/favicons/i.test(img.src || img.getAttribute('src') || '')) return null;
  return fotkaKeZvetseni(img);
}
/* me760: Refresh beside the version number at the bottom of Settings. A journal opened from the home screen has no
   button of the browser; this loads the newest version by hand, once the database has confirmed every write. */
function NacistZnovu() {
  const [bezi, setBezi] = useState(false);
  const nacti = () => {
    setBezi(true);
    const a = window.nothingsAktualizace;
    if (a && a.ted) a.ted(); else window.location.reload();
  };
  return /*#__PURE__*/React.createElement("button", { type: "button", className: "mym-prefs-znovu", disabled: bezi, onClick: nacti }, bezi ? T("Načítám znovu…") : T("Načíst znovu"));
}
// me776: every photo of a journal grows the way it does on Me and Now: whole, over a white veil, in the middle of
// the window. A tap anywhere, Esc or scrolling takes it back, so there is no cross. foto = { src, sirka }, sirka is
// the width the photo has in the text.
const fotkaKeZvetseni = (img, src) => ({ src: src || img.currentSrc || img.src, sirka: img.clientWidth || 0 });
function PhotoLightbox({ foto, onClose }) {
  const [velka, setVelka] = useState(false);
  const [rozmer, setRozmer] = useState(null);
  const konciRef = useRef(false);
  const zavriRef = useRef(onClose); zavriRef.current = onClose;
  const casRef = useRef(0);
  const zpet = () => {
    if (konciRef.current) return;
    konciRef.current = true; setVelka(false);
    casRef.current = setTimeout(() => zavriRef.current(), 220);
  };
  // As large as the window allows, at most 960 px wide. A small picture grows by half at most (it would only blur),
  // but it is never narrower than in the text unless the window is too low for it.
  const nacteno = e => {
    const w0 = e.target.naturalWidth || 1, h0 = e.target.naturalHeight || 1;
    const nejvic = Math.max(Math.min(960, window.innerWidth - 32), Math.min(foto.sirka, window.innerWidth));
    const k = Math.min(nejvic / w0, (window.innerHeight - 64) / h0, Math.max(1.5, foto.sirka / w0));
    setRozmer({ width: Math.round(w0 * k), height: Math.round(h0 * k) });
    requestAnimationFrame(() => requestAnimationFrame(() => { if (!konciRef.current) setVelka(true); }));
  };
  useEffect(() => {
    // The first Esc only takes the photo back, the post or the editor under it stays open.
    const klavesa = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); zpet(); } };
    // Moving around a photo enlarged by two fingers is not scrolling the page.
    const posun = () => { if (!(window.visualViewport && window.visualViewport.scale > 1.01)) zpet(); };
    document.addEventListener('keydown', klavesa, true);
    window.addEventListener('scroll', posun, { passive: true });
    return () => { clearTimeout(casRef.current); document.removeEventListener('keydown', klavesa, true); window.removeEventListener('scroll', posun); };
  }, []);
  return ReactDOM.createPortal(React.createElement("div", { className: "me-zavoj photo-lightbox" + (velka ? " je-velka" : ""), onClick: zpet },
    React.createElement("img", { className: "me-zavoj-fotka", src: foto.src, alt: "", style: rozmer || undefined, onLoad: nacteno, onError: () => zavriRef.current() })), document.body);
}

/* ---------- Modál ---------- */
function Modal({
  dialog,
  onClose
}) {
  const [val, setVal] = useState(dialog.value || '');
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.focus();
  }, []);
  const confirm = () => {
    if (dialog.hasInput && !val.trim()) return;
    dialog.onConfirm(val.trim());
    onClose();
  };
  return /*#__PURE__*/React.createElement("div", {
    className: "fixed inset-0 z-[80] flex items-center justify-center bg-black/30",
    onClick: onClose
  }, /*#__PURE__*/React.createElement("div", {
    className: "bg-paper text-ink rounded-xl shadow-2xl w-[420px] max-w-[90vw] p-6 border-t-4 border-accent",
    onClick: e => e.stopPropagation()
  }, /*#__PURE__*/React.createElement("h3", {
    className: "text-[18px] font-medium mb-4"
  }, dialog.title), dialog.hasInput && /*#__PURE__*/React.createElement("input", {
    ref: ref,
    value: val,
    onChange: e => setVal(e.target.value),
    onKeyDown: e => {
      if (e.key === 'Enter') confirm();
      if (e.key === 'Escape') onClose();
    },
    className: "w-full border border-line rounded-lg px-3 py-2.5 mb-5 text-[15px] bg-paper"
  }), !dialog.hasInput && /*#__PURE__*/React.createElement("p", {
    className: "text-[14px] text-faint mb-5"
  }, dialog.body), /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: confirm,
    className: 'px-4 py-2 rounded-lg text-[14px] font-medium text-white ' + (dialog.danger ? 'bg-red-500 hover:bg-red-600' : 'bg-accent hover:opacity-90')
  }, dialog.confirmLabel || 'Create'), /*#__PURE__*/React.createElement("button", {
    onClick: onClose,
    className: "px-4 py-2 rounded-lg text-[14px] bg-hover text-ink hover:opacity-80"
  }, "Cancel"))));
}

/* ---------- Preferences ---------- */
function Seg({
  value,
  options,
  onChange
}) {
  return /*#__PURE__*/React.createElement("div", {
    className: "mym-seg"
  }, options.map(o => /*#__PURE__*/React.createElement("button", {
    key: o.v,
    onClick: () => onChange(o.v),
    title: o.title || '',
    "data-pismo": o.pismo,
    "aria-pressed": value === o.v,
    className: 'mym-seg-btn' + (value === o.v ? ' on' : '')
  }, o.label)));
}
function PRow({
  label,
  hint,
  children,
  id
}) {
  return /*#__PURE__*/React.createElement("div", {
    id: id, // me568: the first-steps list scrolls to a row
    className: "mym-prow"
  }, /*#__PURE__*/React.createElement("span", {
    className: "mym-prow-label"
  }, label, hint && /*#__PURE__*/React.createElement("span", { className: "mym-prow-hint" }, hint)), children);
}
/* nothings.me: souhlas majitele, že se pár fotek z jeho deníku smí ukázat
   na úvodní stránce služby. Souhlas je dokument sdilene/<jméno deníku>;
   zapnutím vznikne, vypnutím se smaže. Výchozí stav je vypnuto. */
function SdileniNaUvodu({ feed = null } = {}) {
  const [stav, setStav] = useState('cekam'); // cekam | ano | ne | chyba
  const ref = () => fbDb.doc('sdilene/' + DENIK);
  // me599: the app needs to know too (the editor offers the per-post switch only for a shown journal)
  const ohlas = v => { if (feed && feed.naStav) feed.naStav(v === 'ano' ? true : v === 'ne' ? false : null); };
  useEffect(() => {
    let zije = true;
    if (!FIREBASE_ON || !fbDb || !DENIK) { setStav('chyba'); return; }
    ref().get().then(d => { if (zije) { setStav(d.exists ? 'ano' : 'ne'); ohlas(d.exists ? 'ano' : 'ne'); } }).catch(() => { if (zije) setStav('chyba'); });
    return () => { zije = false; };
  }, []);
  const zmen = v => {
    if (v === stav || stav === 'cekam' || !fbAuth || !fbAuth.currentUser) return;
    const puvodni = stav;
    setStav(v); ohlas(v);
    const krok = v === 'ano'
      ? ref().set({ uid: fbAuth.currentUser.uid, od: firebase.firestore.FieldValue.serverTimestamp() })
      : ref().delete().then(() => fbDb.doc('sdilene-everything/' + DENIK).delete().catch(() => {})); // me730: off the wall means out of the shared Everything too
    krok.catch(() => { setStav(puvodni); ohlas(puvodni); alert(T('Změna se nepovedla. Zkus to prosím znovu.')); });
  };
  if (stav === 'chyba') return null;
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(PRow, {
    label: T("Ukazovat na nothings.me"),
    hint: T("Pár příspěvků z deníku (fotky, texty, odkazy) se může objevit na úvodní stránce služby a v Journals. Kdykoli to jde vypnout.")
  }, /*#__PURE__*/React.createElement(Seg, {
    value: stav,
    onChange: zmen,
    options: [{ v: 'ne', label: T("Ne") }, { v: 'ano', label: T("Ano") }]
  })), stav === 'ano' && feed ? /*#__PURE__*/React.createElement(PRow, {
    id: "nastaveni-feed-vyber",
    label: T("Které příspěvky"),
    hint: feed.vyber
      ? T("Jen ty, u kterých v editoru zapneš „nothings.me“. Ostatní zůstanou jen v deníku.")
      : T("Kterýkoli veřejný příspěvek. Koncepty a kolekce jen na stránkách se neukazují nikdy.")
  }, /*#__PURE__*/React.createElement(Seg, {
    value: feed.vyber ? 'vybrane' : 'vse',
    onChange: v => feed.zmenVyber(v === 'vybrane'),
    options: [{ v: 'vse', label: T("Všechny") }, { v: 'vybrane', label: T("Jen vybrané") }]
  })) : null);
}
/* nothings.me: souhlas vlastníka s tím, že deník smí do vyhledávačů (dokument vyhledavace/<jméno>). Výchozí je ne. */
function VeVyhledavacich() {
  const [stav, setStav] = useState('cekam'); // cekam | ano | ne | chyba
  const ref = () => fbDb.doc('vyhledavace/' + DENIK);
  useEffect(() => {
    let zije = true;
    if (!FIREBASE_ON || !fbDb || !DENIK) { setStav('chyba'); return; }
    ref().get().then(d => { if (zije) setStav(d.exists ? 'ano' : 'ne'); }).catch(() => { if (zije) setStav('chyba'); });
    return () => { zije = false; };
  }, []);
  const zmen = v => {
    if (v === stav || stav === 'cekam' || !fbAuth || !fbAuth.currentUser) return;
    const puvodni = stav;
    setStav(v);
    try { if (window.__nothingsRobots) window.__nothingsRobots(v === 'ano'); } catch (e) {}
    const krok = v === 'ano'
      ? ref().set({ uid: fbAuth.currentUser.uid, od: firebase.firestore.FieldValue.serverTimestamp() })
      : ref().delete();
    krok.catch(() => { setStav(puvodni); alert(T('Změna se nepovedla. Zkus to prosím znovu.')); });
  };
  if (stav === 'chyba') return null;
  return /*#__PURE__*/React.createElement(PRow, {
    label: T("Ukazovat ve vyhledávačích"),
    hint: T("Deník půjde najít přes Google a další vyhledávače. Změna se projeví během několika dní.")
  }, /*#__PURE__*/React.createElement(Seg, {
    value: stav,
    onChange: zmen,
    options: [{ v: 'ne', label: T("Ne") }, { v: 'ano', label: T("Ano") }]
  }));
}
/* me218: jak vypadá karta fotky, ve které je i text. */
function TextNaKartach({ hodnota, zmen }) {
  return /*#__PURE__*/React.createElement(PRow, {
    label: T("Text na kartách"),
    hint: hodnota
      ? T("Pod fotkou je nadpis a začátek textu.") + " " + T("Na telefonu jde taková karta přes celou šířku.")
      : T("Na kartě je jen fotka a v rohu ikonka. Nadpis a text jsou uvnitř.")
  }, /*#__PURE__*/React.createElement(Seg, {
    value: hodnota ? 'videt' : 'schovany',
    onChange: v => zmen(v === 'videt'),
    options: [{ v: 'schovany', label: T("Schovaný") }, { v: 'videt', label: T("Vidět") }]
  }));
}
// me779: two fonts of the journal, one for the headings and one for the text. Every word of the choice is set in its own font.
function PismaDeniku({ hodnota, zmen }) {
  const volby = poradi => poradi.map(v => ({ v: v, label: v === 'mono' ? 'Mono' : v === 'satoshi' ? 'Satoshi' : 'Spectral', pismo: v }));
  return /*#__PURE__*/React.createElement(React.Fragment, null,
    /*#__PURE__*/React.createElement(PRow, { id: 'pisma', label: T("Nadpisy"), hint: T("Písmo citátu a všech nadpisů, na stránkách i v příspěvcích.") },
      /*#__PURE__*/React.createElement(Seg, { value: hodnota.nadpisy, onChange: v => zmen({ nadpisy: v }), options: volby(['spectral', 'satoshi', 'mono']) })),
    /*#__PURE__*/React.createElement(PRow, { label: T("Text"), hint: T("Písmo všeho ostatního, co píšeš. Písmo zvolené v editoru zůstane.") },
      /*#__PURE__*/React.createElement(Seg, { value: hodnota.text, onChange: v => zmen({ text: v }), options: volby(['satoshi', 'spectral', 'mono']) })));
}
// me640: průvodce nothings v menu majitele (stránky Features uvnitř deníku). Jen pro majitele.
function PruvodceVMenu({ hodnota, zmen }) {
  return /*#__PURE__*/React.createElement(PRow, {
    label: T("Průvodce nothings"),
    hint: T("V menu je položka Guide: jak fungují příspěvky, stránky, nastavení, Log a Now. Vidíš ji jen ty.")
  }, /*#__PURE__*/React.createElement(Seg, {
    value: hodnota ? 'ano' : 'ne',
    onChange: v => zmen(v === 'ano'),
    options: [{ v: 'ne', label: T("Ne") }, { v: 'ano', label: T("Ano") }]
  }));
}
/* me721: everything, the opposite of nothings. The row is here only for a journal with enough in it. */
function EverythingVolba({ hodnota, zmen, adresa, sdileno = false }) {
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(PRow, {
    label: "Everything",
    hint: "The opposite of nothings. Your photos and your words, all at once and loud, on a page of its own. Off until you turn it on. Edit pages puts it in the menu."
  // me726: the switch keeps its own width (the address under it used to stretch it and take room from the text)
  }, /*#__PURE__*/React.createElement("div", { style: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end' } }, /*#__PURE__*/React.createElement(Seg, {
    value: hodnota ? 'ano' : 'ne',
    onChange: v => zmen(v === 'ano'),
    options: [{ v: 'ne', label: T("Ne") }, { v: 'ano', label: T("Ano") }]
  }), hodnota ? /*#__PURE__*/React.createElement("a", {
    href: adresa,
    title: location.host + adresa,
    style: { display: 'block', marginTop: '8px', fontSize: '14px', color: '#8a5a34', textDecoration: 'underline', textUnderlineOffset: '3px', whiteSpace: 'nowrap' }
  }, '/' + EVERYTHING_SLUG) : null)), hodnota && sdileno ? /*#__PURE__*/React.createElement(EverythingSdileni, null) : null);
}
/* me730: the second yes. nothings.me/everything is one picture made of many journals; a journal is in it only
   when its owner says so here, and the row is offered only to a journal that is already on the wall and has
   Everything on. The yes is the document sdilene-everything/<name>: on creates it, off deletes it. */
function EverythingSdileni() {
  const [stav, setStav] = useState('cekam'); // cekam | ano | ne | chyba
  const ref = () => fbDb.doc('sdilene-everything/' + DENIK);
  useEffect(() => {
    let zije = true;
    if (!FIREBASE_ON || !fbDb || !DENIK) { setStav('chyba'); return; }
    ref().get().then(d => { if (zije) setStav(d.exists ? 'ano' : 'ne'); }).catch(() => { if (zije) setStav('chyba'); });
    return () => { zije = false; };
  }, []);
  const zmen = v => {
    if (v === stav || stav === 'cekam' || !fbAuth || !fbAuth.currentUser) return;
    const puvodni = stav;
    setStav(v);
    const krok = v === 'ano'
      ? ref().set({ uid: fbAuth.currentUser.uid, od: firebase.firestore.FieldValue.serverTimestamp() })
      : ref().delete();
    krok.catch(() => { setStav(puvodni); alert(T('Změna se nepovedla. Zkus to prosím znovu.')); });
  };
  if (stav === 'chyba') return null;
  return /*#__PURE__*/React.createElement(PRow, {
    label: "Share in Everything on nothings.me",
    hint: "nothings.me/everything is one picture made of many journals. Say yes and yours is in it: the same posts that may appear on the front page and in Journals, nothing else. Not your Log, Now or Links. Off until you turn it on."
  }, /*#__PURE__*/React.createElement(Seg, {
    value: stav,
    onChange: zmen,
    options: [{ v: 'ne', label: T("Ne") }, { v: 'ano', label: T("Ano") }]
  }));
}
function StrankaSeznamu({ hodnota, zmen }) {
  return /*#__PURE__*/React.createElement(PRow, {
    label: T("Seznam stránek"),
    hint: T("Seznam všech stránek na jednom místě, se záložkami podle skupin, které stránkám dáš v menu ≡ → Upravit stránky. Zapnutý se objeví v menu deníku.")
  }, /*#__PURE__*/React.createElement(Seg, {
    value: hodnota ? 'ano' : 'ne',
    onChange: v => zmen(v === 'ano'),
    options: [{ v: 'ne', label: T("Ne") }, { v: 'ano', label: T("Ano") }]
  }));
}
/* me362: volitelný zámek aplikace na tomhle zařízení (js/zamek.js). PIN zůstává
   jen v prohlížeči, otisk prstu / Face ID řeší prohlížeč přes passkey.
   me363: karta s vysvětlením a PIN do čtyř políček (zvolit, zopakovat). */
function PinPolicka({ hodnota, zmen, delka, chyba, autoFocus }) {
  const ref = useRef(null);
  const [fokus, setFokus] = useState(false);
  useEffect(() => { if (autoFocus && ref.current) { try { ref.current.focus({ preventScroll: true }); } catch (e) {} } }, [autoFocus]);
  const policka = [];
  for (let i = 0; i < delka; i++) {
    const plne = i < hodnota.length;
    const aktivni = fokus && (i === hodnota.length || (i === delka - 1 && hodnota.length === delka));
    policka.push(/*#__PURE__*/React.createElement("span", { key: i, className: 'mz-pole' + (plne ? ' plne' : '') + (aktivni ? ' aktivni' : '') + (chyba ? ' chyba' : '') }));
  }
  return /*#__PURE__*/React.createElement("label", { className: "mz-policka" },
    /*#__PURE__*/React.createElement("input", {
      ref: ref, type: "password", inputMode: "numeric", autoComplete: "off", maxLength: delka,
      value: hodnota, "aria-label": T("PIN"),
      onFocus: () => setFokus(true), onBlur: () => setFokus(false),
      onChange: e => zmen(e.target.value.replace(/\D/g, '').slice(0, delka))
    }), policka);
}
function ZamekAplikace() {
  const Z = typeof window !== 'undefined' ? window.nothingsZamek : null;
  const [zap, setZap] = useState(() => !!(Z && Z.zapnuty()));
  const [bio, setBio] = useState(() => !!(Z && Z.maBiometrii()));
  const [umiBio, setUmiBio] = useState(false);
  const [krok, setKrok] = useState(''); // '' | 'zvol' | 'znovu'
  const [pin1, setPin1] = useState('');
  const [pin2, setPin2] = useState('');
  const [zprava, setZprava] = useState('');
  const [bezi, setBezi] = useState(false);
  useEffect(() => {
    let zije = true;
    if (Z) Z.umiBiometrii().then(a => { if (zije) setUmiBio(!!a); });
    return () => { zije = false; };
  }, []);
  if (!Z || !Z.podporovano()) return null;
  const D = Z.DELKA;
  const zavri = () => { setKrok(''); setPin1(''); setPin2(''); setZprava(''); };
  const zmen = v => {
    if (v === 'ano' && !zap) { setKrok('zvol'); setZprava(''); return; }
    if (v === 'ne') {
      zavri();
      if (!zap || bezi) return;
      setBezi(true);
      Z.vypni().then(ok => {
        setBezi(false);
        if (ok) { setZap(false); setBio(false); } else setZprava(T("Zámek se nepodařilo vypnout. Zkus to prosím znovu."));
      });
    }
  };
  const napsanPrvni = v => {
    setPin1(v); setZprava('');
    if (v.length === D) setTimeout(() => setKrok('znovu'), 150);
  };
  const napsanDruhy = v => {
    setPin2(v); setZprava('');
    if (v.length !== D) return;
    if (v !== pin1) {
      setZprava(T("PINy se neshodují. Zkus to prosím znovu."));
      setTimeout(() => { setPin1(''); setPin2(''); setKrok('zvol'); }, 700);
      return;
    }
    setBezi(true);
    Z.zapni(v).then(ok => {
      setBezi(false);
      if (!ok) { setZprava(T("Zámek se nepodařilo zapnout. Zkus to prosím znovu.")); setPin1(''); setPin2(''); setKrok('zvol'); return; }
      setZap(true);
      setKrok(''); setPin1(''); setPin2('');
    });
  };
  const prepniBio = () => {
    if (bezi) return;
    if (bio) { Z.odeberBiometrii(); setBio(false); return; }
    setBezi(true); setZprava('');
    Z.pridejBiometrii().then(ok => {
      setBezi(false);
      if (ok) setBio(true); else setZprava(T("Otisk prstu / Face ID se nepřidal."));
    });
  };
  const e = React.createElement;
  return /*#__PURE__*/e("div", { className: "mym-zamek" + (zap ? ' zapnuto' : '') },
    e("div", { className: "mz-hlava" },
      e("h3", null, T("Zámek aplikace")),
      e(Seg, { value: zap || krok ? 'ano' : 'ne', onChange: zmen, options: [{ v: 'ne', label: T("Ne") }, { v: 'ano', label: T("Ano") }] })),
    zap && e("p", { className: "mz-stav" }, T("Zapnuto pro celý účet.")),
    !krok && e("p", { className: "str-uvod" }, T("Kdyby někdo vzal tvůj odemčený telefon nebo počítač, deník si prohlédne jako každý návštěvník, ale upravovat ho bez PINu nemůže 🔒 Psaní, koncepty i Nastavení se otevřou až po zadání PINu.")),
    !krok && e("ul", { className: "mz-body" },
      e("li", null, T("Platí na všech tvých zařízeních se stejným PINem.")),
      e("li", null, T("Zamkne se, když deník otevřeš, když jsi 5 minut pryč a když se odhlásíš.")),
      e("li", null, T("PIN se neukládá jako číslice, jen jako zašifrovaný otisk, ze kterého ho nikdo nepřečte.")),
      e("li", null, T("Zapomeneš PIN? Odhlásíš se, přihlásíš znovu a zámek se zruší."))),
    krok === 'zvol' && e("div", { className: "mz-krok" },
      e("p", { className: "mz-vyzva" }, T("Zvol si čtyři číslice")),
      e(PinPolicka, { key: 'zvol', hodnota: pin1, zmen: napsanPrvni, delka: D, autoFocus: true }),
      e("button", { type: "button", className: "mz-odkaz", onClick: zavri }, T("Nechat být"))),
    krok === 'znovu' && e("div", { className: "mz-krok" },
      e("p", { className: "mz-vyzva" }, T("A ještě jednou pro kontrolu")),
      e(PinPolicka, { key: 'znovu', hodnota: pin2, zmen: napsanDruhy, delka: D, autoFocus: true, chyba: !!zprava }),
      e("button", { type: "button", className: "mz-odkaz", onClick: zavri }, T("Nechat být"))),
    zap && !krok && umiBio && e("button", { type: "button", className: "mz-bio", onClick: prepniBio, disabled: bezi },
      bio ? T("Odebrat otisk prstu / Face ID") : T("Na tomhle zařízení odemykat i otiskem prstu / Face ID")),
    zap && !krok && umiBio && bio && e("p", { className: "mz-pozn" }, T("Otisk prstu / Face ID je zapnutý na tomhle zařízení. Otisk ani obličej k nám nikdy nejdou, ověří je samo zařízení.")),
    zprava && e("p", { role: "alert", className: "mz-chyba" }, zprava));
}
/* nothings.me: vlastník si může celý deník kdykoli sám smazat. Nevratné, proto
   se potvrzuje napsáním jména deníku. Mazání dělá smazCelyDenik v js/core.js. */
function SmazaniDeniku() {
  const [otevreno, setOtevreno] = useState(false);
  const [psano, setPsano] = useState('');
  const [stav, setStav] = useState(''); // '' | 'fotky' | 'zaznamy' | 'ucet' | 'chyba'
  if (!FIREBASE_ON || !DENIK) return null;
  const sedi = psano.trim().toLowerCase() === DENIK;
  const bezi = stav === 'fotky' || stav === 'zaznamy' || stav === 'ucet';
  const smaz = () => {
    if (!sedi || bezi) return;
    setStav('fotky');
    smazCelyDenik(setStav).then(() => {
      // stejně jako u nápisu nothings: úvodní stránka potřebuje vědět, že #bye jde z deníku
      try { const o = document.createElement('a'); o.href = 'https://nothings.me/#bye'; o.referrerPolicy = 'strict-origin'; o.style.display = 'none'; document.body.appendChild(o); o.click(); }
      catch (err) { window.location.href = 'https://nothings.me/#bye'; }
    }).catch(() => setStav('chyba'));
  };
  const popis = stav === 'fotky' ? T("Mažu fotky…") : stav === 'zaznamy' ? T("Mažu záznamy…") : stav === 'ucet' ? T("Mažu účet…") : '';
  return /*#__PURE__*/React.createElement("div", { className: "mym-smazani" },
    /*#__PURE__*/React.createElement("h3", null, T("Smazání deníku")),
    !otevreno && /*#__PURE__*/React.createElement("p", { className: "str-uvod" }, T("Záznamy, stránky, fotky i účet. Natrvalo a hned.")),
    !otevreno
      ? /*#__PURE__*/React.createElement("button", { type: "button", onClick: () => setOtevreno(true), className: "mym-smazani-tl" }, T("Smazat celý deník"))
      : /*#__PURE__*/React.createElement("div", null,
          /*#__PURE__*/React.createElement("p", { style: { margin: '0 0 10px', fontSize: '14px', lineHeight: 1.5 } }, T("Smaže se všechno: záznamy, stránky, fotky i účet. Nejde to vrátit. Zálohu si stáhni předem.")),
          /*#__PURE__*/React.createElement("label", { style: { display: 'block', margin: '0 0 6px', fontSize: '13px' } }, T("Pro potvrzení napiš jméno deníku:"), " ", /*#__PURE__*/React.createElement("strong", null, DENIK)),
          /*#__PURE__*/React.createElement("input", { type: "text", value: psano, disabled: bezi, autoComplete: "off", autoCapitalize: "none", spellCheck: false, onChange: e => setPsano(e.target.value), style: { width: '100%', height: '44px', padding: '0 12px', boxSizing: 'border-box', border: '1px solid #d9cdb8', borderRadius: '10px', background: '#ffffff', font: 'inherit', fontSize: '16px' } }),
          /*#__PURE__*/React.createElement("div", { style: { display: 'flex', gap: '10px', alignItems: 'center', marginTop: '12px', flexWrap: 'wrap' } },
            /*#__PURE__*/React.createElement("button", { type: "button", onClick: smaz, disabled: !sedi || bezi, style: { minHeight: '44px', padding: '0 16px', border: 0, borderRadius: '10px', background: '#a23b2a', color: '#fff', font: 'inherit', fontSize: '15px', fontWeight: 600, cursor: sedi && !bezi ? 'pointer' : 'default', opacity: sedi && !bezi ? 1 : .5 } }, T("Smazat natrvalo")),
            !bezi && /*#__PURE__*/React.createElement("button", { type: "button", onClick: () => { setOtevreno(false); setPsano(''); setStav(''); }, style: { background: 'none', border: 0, padding: '10px 4px', font: 'inherit', fontSize: '14px', textDecoration: 'underline', cursor: 'pointer' } }, T("Nechat být"))),
          popis && /*#__PURE__*/React.createElement("p", { role: "status", style: { margin: '10px 0 0', fontSize: '14px' } }, popis),
          stav === 'chyba' && /*#__PURE__*/React.createElement("p", { role: "alert", style: { margin: '10px 0 0', fontSize: '14px', color: '#a23b2a' } }, T("Smazání se nedokončilo. Deník pořád existuje, zkus to prosím znovu."))));
}
/* Nastavení: jen to, co opravdu něco dělá. Devět ovladačů zděděných
   z plánovače (barva akcentu, sloupce, odrážky, oslavy, mazlíček…) bylo
   10. 9. 2026 odstraněno – nikde v galerii se nečetly. */
function Prefs({
  prefs,
  set,
  onClose,
  kartyText = null,
  seznamStranek = null,
  pruvodce = null,
  everything = null,
  spravaStranek = null,
  spravaStitku = null,
  spravaKolekci = null,
  seoWebu = null,
  profily = null,
  citat = null,
  pisma = null,
  feed = null
}) {
  // me539: Esc zavře nastavení (a nic pod ním)
  useEffect(() => {
    const esc = e => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); onClose(); } };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, []);
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    className: "mym-prefs-ov",
    onClick: onClose
  }), /*#__PURE__*/React.createElement("aside", {
    className: "mym-prefs"
  }, /*#__PURE__*/React.createElement("div", {
    className: "mym-prefs-head"
  }, /*#__PURE__*/React.createElement("h2", {
    className: "mym-prefs-title"
  }, T("Nastaven\xED")), /*#__PURE__*/React.createElement("button", {
    onClick: onClose,
    className: "mym-prefs-close",
    title: T("Zav\u0159\xEDt")
  }, "\xD7")), citat, pisma ? /*#__PURE__*/React.createElement(PismaDeniku, pisma) : null, spravaStranek ? /*#__PURE__*/React.createElement(SdileniNaUvodu, { feed: feed }) : null, spravaStranek ? /*#__PURE__*/React.createElement(VeVyhledavacich, null) : null, kartyText ? /*#__PURE__*/React.createElement(TextNaKartach, kartyText) : null, seznamStranek ? /*#__PURE__*/React.createElement(StrankaSeznamu, seznamStranek) : null, pruvodce ? /*#__PURE__*/React.createElement(PruvodceVMenu, pruvodce) : null, everything ? /*#__PURE__*/React.createElement(EverythingVolba, everything) : null, /* me513: stránky mají vlastní přehled (menu → Stránky) */ spravaKolekci, spravaStitku, seoWebu, profily, spravaStranek ? /*#__PURE__*/React.createElement(ZamekAplikace, null) : null, spravaStranek ? /*#__PURE__*/React.createElement(SmazaniDeniku, null) : null, /*#__PURE__*/React.createElement("div", {
    className: "mym-prefs-foot"
  }, "nothings \u2022 ", APP_VERSION, " \u00b7 ", /*#__PURE__*/React.createElement(NacistZnovu, null))));
}

/* ---------- Nastavení → Stránky ---------- */
// Správa vlastních stránek. Každý řádek se ukládá zvlášť tlačítkem, aby se
// při psaní nezapisovalo do databáze po každém písmenu.
function RadekStranky({ stranka, onUloz, onDoKose, onOtevri, jinychVMenu = 0 }) {
  const [nazev, setNazev] = useState(stranka.nazev);
  const [slug, setSlug] = useState(stranka.slug);
  const [stav, setStav] = useState(stranka.stav);
  const [vMenu, setVMenu] = useState(stranka.vMenu);
  const [vPaticce, setVPaticce] = useState(stranka.vPaticce);
  const [poradi, setPoradi] = useState(stranka.poradi);
  const [ukladani, setUkladani] = useState(''); // '' | 'ukladam' | 'ulozeno' | 'chyba'
  const [chyba, setChyba] = useState('');

  useEffect(() => {
    setNazev(stranka.nazev); setSlug(stranka.slug); setStav(stranka.stav);
    setVMenu(stranka.vMenu); setVPaticce(stranka.vPaticce); setPoradi(stranka.poradi);
  }, [stranka.id, stranka.nazev, stranka.slug, stranka.stav, stranka.vMenu, stranka.vPaticce, stranka.poradi]);

  const zmeneno = nazev !== stranka.nazev || slug !== stranka.slug || stav !== stranka.stav
    || vMenu !== stranka.vMenu || vPaticce !== stranka.vPaticce || poradi !== stranka.poradi;

  const uloz = async () => {
    setUkladani('ukladam'); setChyba('');
    try {
      await onUloz({ ...stranka, nazev: nazev, slug: slug, vMenu: vMenu, vPaticce: vPaticce, poradi: poradi }, stav);
      setUkladani('ulozeno');
      setTimeout(() => setUkladani(u => u === 'ulozeno' ? '' : u), 2500);
    } catch (e) {
      setChyba((e && e.message) || T('Uložení selhalo.'));
      setUkladani('chyba');
    }
  };

  return /*#__PURE__*/React.createElement("details", { className: "str-radek" },
    /*#__PURE__*/React.createElement("summary", { className: "str-souhrn" },
      /*#__PURE__*/React.createElement("span", { className: "str-souhrn-nazev" }, stranka.nazev),
      /*#__PURE__*/React.createElement("span", { className: "str-souhrn-slug" }, "/" + stranka.slug),
      zmeneno && /*#__PURE__*/React.createElement("span", { className: "str-tecka", title: T("Neuložené změny") }, "•"),
      /*#__PURE__*/React.createElement("span", { className: stranka.stav === 'publikovano' ? "str-stitek str-stitek-pub" : "str-stitek" }, stranka.stav === 'publikovano' ? T("Publikováno") : T("Koncept"))
    ),
    /*#__PURE__*/React.createElement("div", { className: "str-telo" },
      /*#__PURE__*/React.createElement("label", { className: "str-pole" }, T("Název"),
        /*#__PURE__*/React.createElement("input", { className: "str-nazev", value: nazev, maxLength: 120, onChange: e => setNazev(e.target.value), "aria-label": T("Název stránky") })
      ),
      /*#__PURE__*/React.createElement("label", { className: "str-pole" }, "Adresa",
        /*#__PURE__*/React.createElement("input", { value: slug, maxLength: 80, spellCheck: false, onChange: e => setSlug(cleanPageSlug(e.target.value)), "aria-label": T("Adresa stránky") }),
        /*#__PURE__*/React.createElement("span", { className: "str-napoveda" }, T("Web bude stránku mít na ") + location.host + "/" + (slug || "…") + T(". Stará adresa zůstane funkční."))
      ),
      /*#__PURE__*/React.createElement("div", { className: "str-volby" },
        /*#__PURE__*/React.createElement("label", { className: "str-prepinac" },
          /*#__PURE__*/React.createElement("input", { type: "checkbox", checked: vMenu, onChange: e => {
            // strop: v menu nejvýš NEJVIC_V_MENU stránek
            if (e.target.checked && jinychVMenu >= NEJVIC_V_MENU) { setChyba(T("V menu může být nejvýš pět stránek. Nejdřív jednu z menu vyřaď.")); return; }
            setChyba(''); setVMenu(e.target.checked);
          } }),
          /*#__PURE__*/React.createElement("span", null, T("V horním menu")),
          /*#__PURE__*/React.createElement("small", null, T("Objeví se v nabídce nahoře."))
        ),
        /*#__PURE__*/React.createElement("label", { className: "str-prepinac" },
          /*#__PURE__*/React.createElement("input", { type: "checkbox", checked: vPaticce, onChange: e => setVPaticce(e.target.checked) }),
          /*#__PURE__*/React.createElement("span", null, T("V patičce")),
          /*#__PURE__*/React.createElement("small", null, T("Objeví se v odkazech dole."))
        ),
        /*#__PURE__*/React.createElement("label", { className: "str-prepinac str-poradi" },
          /*#__PURE__*/React.createElement("input", { type: "number", value: poradi, min: 0, max: 999, onChange: e => setPoradi(Math.max(0, Math.min(999, parseInt(e.target.value, 10) || 0))) }),
          /*#__PURE__*/React.createElement("span", null, T("Pořadí")),
          /*#__PURE__*/React.createElement("small", null, T("Nižší číslo je v menu i v patičce dřív."))
        )
      ),
      chyba && /*#__PURE__*/React.createElement("p", { className: "str-chyba" }, chyba),
      /*#__PURE__*/React.createElement("div", { className: "str-akce" },
        /*#__PURE__*/React.createElement("button", { type: "button", className: "str-hlavni", disabled: ukladani === 'ukladam' || !zmeneno, onClick: uloz },
          ukladani === 'ukladam' ? "Ukládám…" : ukladani === 'ulozeno' ? "Uloženo" : ukladani === 'chyba' ? "Uložení selhalo" : T("Uložit")),
        /*#__PURE__*/React.createElement("button", { type: "button", onClick: () => onOtevri(stranka.slug) }, T("Otevřít a upravit obsah")),
        /*#__PURE__*/React.createElement("button", { type: "button", className: "str-kos", onClick: () => onDoKose(stranka) }, T("Do koše"))
      )
    )
  );
}

function SpravaStranek({ stranky, kos, onNova, onUloz, onDoKose, onObnov, onSmazNatrvalo, onOtevri }) {
  const [zaklada, setZaklada] = useState(false);
  const [chyba, setChyba] = useState('');
  const serazene = stranky.slice().sort((a, b) => a.poradi - b.poradi || a.nazev.localeCompare(b.nazev, 'cs'));

  const zaloz = async () => {
    setZaklada(true); setChyba('');
    try {
      const nova = await onNova();
      if (nova && nova.slug) onOtevri(nova.slug);
    } catch (e) {
      setChyba((e && e.message) || T('Stránku se nepodařilo založit.'));
    } finally { setZaklada(false); }
  };

  const smaz = async s => {
    if (!window.confirm(T('Opravdu smazat stránku „') + s.nazev + T('“ natrvalo? Tohle už nejde vrátit.'))) return;
    try { await onSmazNatrvalo(s); } catch (e) { setChyba((e && e.message) || T('Smazání selhalo.')); }
  };

  return /*#__PURE__*/React.createElement("section", { className: "str-sekce" },
    /*#__PURE__*/React.createElement("div", { className: "str-sekce-hlava" },
      /*#__PURE__*/React.createElement("h3", null, T("Stránky")),
      /*#__PURE__*/React.createElement("button", { type: "button", className: "str-hlavni", onClick: zaloz, disabled: zaklada }, zaklada ? "Zakládám…" : T("+ Nová stránka"))
    ),
    /*#__PURE__*/React.createElement("p", { className: "str-uvod" }, T("Vlastní podstránky webu. Obsah se píše stejným editorem jako u příspěvků, stačí kliknout na „Otevřít a upravit obsah“.")),
    /*#__PURE__*/React.createElement("p", { className: "str-uvod str-uvod-pozn" }, T("V menu nahoře může být nejvýš pět stránek, další dej do patičky.")),
    chyba && /*#__PURE__*/React.createElement("p", { className: "str-chyba" }, chyba),
    serazene.map(s => /*#__PURE__*/React.createElement(RadekStranky, { key: s.id, stranka: s, onUloz: onUloz, onDoKose: onDoKose, onOtevri: onOtevri, jinychVMenu: serazene.filter(x => x.id !== s.id && x.vMenu).length })),
    !serazene.length && /*#__PURE__*/React.createElement("p", { className: "str-uvod" }, T("Zatím tu žádná stránka není.")),
    kos && kos.length > 0 && /*#__PURE__*/React.createElement("div", { className: "str-kos-blok" },
      /*#__PURE__*/React.createElement("h4", null, T("Koš (") + kos.length + ")"),
      kos.map(s => /*#__PURE__*/React.createElement("div", { key: s.id, className: "str-kos-radek" },
        /*#__PURE__*/React.createElement("span", null, s.nazev, /*#__PURE__*/React.createElement("small", null, " /" + s.slug)),
        /*#__PURE__*/React.createElement("span", { className: "str-akce" },
          /*#__PURE__*/React.createElement("button", { type: "button", onClick: () => onObnov(s) }, T("Obnovit")),
          /*#__PURE__*/React.createElement("button", { type: "button", className: "str-kos", onClick: () => smaz(s) }, T("Smazat natrvalo"))
        )
      ))
    )
  );
}

/* ---------- me513: Přehled stránek (menu ≡ → Stránky) ----------
   Samostatná stránka místo oddílu v Nastavení. Jeden řádek na stránku: název, adresa a štítek,
   kde stránka je (Menu / Patička / Skryté, klik přepíná). Klik na řádek otevře editor stránky.
   Pořadí se mění přetažením za úchyt (myš i prst), ukládá se jako poradi 10, 20, 30… */
// me516: skupina stránky (pro záložky na /pages).
// me524: stejně jako „Kde se ukazuje“ (a jako druh na /changes každá stránka do nějaké skupiny patří, „Bez skupiny“ v nabídce není): v řádku tlačítko se skupinou, v nabídce pod ním existující skupiny,
// „Bez skupiny“ a políčko pro novou. Enter nebo Přidat uloží, Esc zavře.
function useZavriMimo(ref, otevrene, onZavri) {
  useEffect(() => {
    if (!otevrene) return;
    const mimo = e => { if (ref.current && !ref.current.contains(e.target)) onZavri(); };
    const esc = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onZavri(); } };
    document.addEventListener('pointerdown', mimo, true);
    window.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('pointerdown', mimo, true); window.removeEventListener('keydown', esc, true); };
  }, [otevrene]);
}
const sipkaDolu = () => React.createElement("svg", { width: 12, height: 12, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, React.createElement("path", { d: "M6 9l6 6 6-6" }));
const fajfka = () => React.createElement("svg", { className: "pgs-kde-fajfka", width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.6, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, React.createElement("path", { d: "M20 6L9 17l-5-5" }));
function SkupinaStranky({ hodnota, vsechny, onUloz, onPrejmenuj = null, otevrene = false, onOtevri, onZavri }) {
  const h = React.createElement;
  const ref = useRef(null);
  const [text, setText] = useState('');
  const [prejm, setPrejm] = useState(null); // me526: kterou skupinu právě přejmenovávám
  const [prejmText, setPrejmText] = useState('');
  useEffect(() => { if (otevrene) { setText(''); setPrejm(null); } }, [otevrene]);
  const ulozPrejm = () => { const novy = String(prejmText).replace(/\s+/g, ' ').trim().slice(0, SKUPINA_MAX); const stary = prejm; setPrejm(null); if (novy && novy !== stary && onPrejmenuj) onPrejmenuj(stary, novy); };
  useZavriMimo(ref, otevrene, onZavri);
  const vyber = g => { const cisty = String(g || '').replace(/\s+/g, ' ').trim().slice(0, SKUPINA_MAX); if (cisty !== (hodnota || '')) onUloz(cisty); onZavri(); };
  const pridej = () => { if (String(text).trim()) vyber(text); };
  const nabidka = (vsechny || []).slice();
  return h("span", { className: "pgs-kde pgs-skup" + (otevrene ? " je-otevrene" : ""), ref: ref, onClick: e => e.stopPropagation(), onKeyDown: e => { if (e.key === 'Enter') e.stopPropagation(); } },
    h("button", { type: "button", className: "pgs-kde-tl pgs-skupina" + (hodnota ? " je-ma-skupinu" : " je-prazdna"), "aria-haspopup": "true", "aria-expanded": otevrene ? "true" : "false", title: T("Skupina na stránce se seznamem"),
        onClick: () => otevrene ? onZavri() : onOtevri() },
      h("span", { className: "pgs-kde-bod", "aria-hidden": "true" }), h("span", { className: "pgs-kde-text" }, hodnota || T("Vybrat skupinu")), sipkaDolu()),
    otevrene && h("span", { className: "pgs-kde-pop pgs-skup-pop", role: "menu" },
      h("span", { className: "pgs-pop-hlava" }, T("Každá stránka na seznamu patří do skupiny. Skupina je záložka na seznamu stránek.")),
      nabidka.map(g => prejm === g
        ? h("span", { key: g, className: "pgs-skup-prejm" },
            h("input", { className: "pgs-skupina-pole", value: prejmText, maxLength: SKUPINA_MAX, autoFocus: true, "aria-label": T("Název skupiny"),
              onChange: e => setPrejmText(e.target.value),
              onKeyDown: e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); ulozPrejm(); } else if (e.key === 'Escape') { e.preventDefault(); setPrejm(null); } } }),
            h("button", { type: "button", className: "pgs-skup-pridat", disabled: !String(prejmText).trim(), onClick: ulozPrejm }, T("Uložit")))
        : h("span", { key: g, className: "pgs-skup-radek" },
            h("button", { type: "button", role: "menuitemradio", "data-skupina": g, className: "pgs-kde-volba je-ma-skupinu" + (g === hodnota ? " je-aktivni" : ""), "aria-checked": g === hodnota ? "true" : "false", onClick: () => vyber(g) },
              h("span", { className: "pgs-kde-bod", "aria-hidden": "true" }), h("span", { className: "pgs-kde-volba-text" }, h("strong", null, g)), g === hodnota && fajfka()),
            onPrejmenuj && h("button", { type: "button", className: "pgs-skup-tuzka", title: T("Přejmenovat skupinu"), "aria-label": T("Přejmenovat skupinu") + ' ' + g,
                onClick: () => { setPrejm(g); setPrejmText(g); } },
              h("svg", { width: 13, height: 13, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, h("path", { d: "M12 20h9" }), h("path", { d: "M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" }))))),
      h("span", { className: "pgs-skup-nova" },
        h("input", { className: "pgs-skupina-pole", value: text, maxLength: SKUPINA_MAX, autoFocus: !nabidka.length, placeholder: T("Nová skupina…"), "aria-label": T("Nová skupina"),
          onChange: e => setText(e.target.value),
          onKeyDown: e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); pridej(); } else if (e.key === 'Escape') { e.preventDefault(); onZavri(); } } }),
        h("button", { type: "button", className: "pgs-skup-pridat", disabled: !String(text).trim(), onClick: pridej }, T("Přidat")))));
}
// me523: kde se stránka ukazuje. V řádku jen malé tlačítko se stavem, volby i s vysvětlením v nabídce pod ním.
function KdeStranky({ volby, aktivni, otevrene, onOtevri, onZavri, onVyber, domov = null }) {
  const h = React.createElement;
  const ref = useRef(null);
  useZavriMimo(ref, otevrene, onZavri);
  const ted = volby.find(v => v.k === aktivni) || volby[volby.length - 1];
  return h("span", { className: "pgs-kde" + (otevrene ? " je-otevrene" : ""), ref: ref, onClick: e => e.stopPropagation(), onKeyDown: e => { if (e.key === 'Enter') e.stopPropagation(); } },
    h("button", { type: "button", className: "pgs-kde-tl pgs-kde-stav je-" + ted.k, "aria-haspopup": "true", "aria-expanded": otevrene ? "true" : "false", title: T("Kde se stránka ukazuje"),
        onClick: () => otevrene ? onZavri() : onOtevri() },
      h("span", { className: "pgs-kde-bod", "aria-hidden": "true" }), h("span", { className: "pgs-kde-text" }, ted.popis),
      h("svg", { width: 12, height: 12, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, h("path", { d: "M6 9l6 6 6-6" }))),
    otevrene && h("span", { className: "pgs-kde-pop", role: "menu" },
      volby.map(v => h("button", { key: v.k, type: "button", role: "menuitemradio", "data-druh": v.k,
          className: "pgs-kde-volba je-" + v.k + (v.k === aktivni ? " je-aktivni" : "") + (v.duvod ? " je-nejde" : ""),
          "aria-checked": v.k === aktivni ? "true" : "false", "aria-disabled": v.duvod ? "true" : undefined,
          onClick: () => { if (v.duvod) return; onVyber(v.k); onZavri(); } },
        h("span", { className: "pgs-kde-bod", "aria-hidden": "true" }),
        h("span", { className: "pgs-kde-volba-text" }, h("strong", null, v.popis), h("small", null, v.duvod || v.vysvetleni)),
        v.k === aktivni && h("svg", { className: "pgs-kde-fajfka", width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.6, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, h("path", { d: "M20 6L9 17l-5-5" })))),
      // me763: one page can be the journal's home, set apart from where the page shows
      domov && h("span", { className: "pgs-kde-domov" },
        h("button", { type: "button", role: "menuitemcheckbox", className: "pgs-kde-volba je-domov" + (domov.je ? " je-aktivni" : ""), "aria-checked": domov.je ? "true" : "false",
            onClick: () => { domov.onZmen(!domov.je); onZavri(); } },
          h("span", { className: "pgs-kde-bod", "aria-hidden": "true" }),
          h("span", { className: "pgs-kde-volba-text" }, h("strong", null, domov.je ? "Home" : "Make home"),
            h("small", null, domov.je ? "opens at " + location.host + ", the wall is at /" + ZED_SLUG + ". Tap to give home back to the wall" : "open this page at " + location.host + ", the wall moves to /" + ZED_SLUG)),
          domov.je && h("svg", { className: "pgs-kde-fajfka", width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.6, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, h("path", { d: "M20 6L9 17l-5-5" }))))));
}
/* me707: name and address of a link to another site, right in Edit pages (there is no page behind it to open) */
function PoleWebu({ web = null, onUloz, onZrus }) {
  const h = React.createElement;
  const [nazev, setNazev] = useState(web ? web.nazev : '');
  const [adresa, setAdresa] = useState(web ? web.odkaz : '');
  const [uklada, setUklada] = useState(false);
  const [chyba, setChyba] = useState('');
  const prvni = useRef(null);
  useEffect(() => { if (prvni.current) prvni.current.focus(); }, []);
  const uloz = async () => {
    if (uklada) return;
    const n = nazev.replace(/\s+/g, ' ').trim(), u = cistaAdresaLinks(adresa);
    if (!n) { setChyba(T('Napiš název, ukáže se v menu.')); return; }
    if (!u) { setChyba(T('Napiš adresu webu, třeba example.com.')); return; }
    setUklada(true); setChyba('');
    try { await onUloz({ nazev: n, odkaz: u }); }
    catch (e) { setChyba((e && e.message) || T('Uložení selhalo.')); setUklada(false); }
  };
  const klavesa = e => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); onZrus(); }
  };
  return h("form", { className: "pgs-web", noValidate: true, onKeyDown: klavesa, onSubmit: e => { e.preventDefault(); uloz(); } },
    h("label", null, T("Název"), h("input", { ref: prvni, value: nazev, maxLength: 60, autoComplete: "off", onChange: e => setNazev(e.target.value) })),
    h("label", null, T("Adresa webu"), h("input", { value: adresa, maxLength: LINKS_ADRESA_MAX, type: "text", inputMode: "url", autoCapitalize: "none", autoComplete: "off", spellCheck: false, placeholder: "example.com", onChange: e => setAdresa(e.target.value) })),
    chyba && h("p", { className: "pgs-web-chyba", role: "alert" }, chyba),
    h("div", { className: "pgs-web-dole" },
      h("button", { type: "submit", disabled: uklada }, uklada ? T("Ukládám…") : web ? T("Uložit") : T("Přidat")),
      h("button", { type: "button", className: "je-tiche", onClick: onZrus, disabled: uklada }, T("Zrušit"))));
}
function PrehledStranek({ stranky, kos, onNova, onNovyWeb = null, onUloz, onDoKose, onObnov, onSmazNatrvalo, onOtevri, onZavri, seznam = null, vlastniStrankaSeznamu = false, onSeznam = null, onPrejmenujSkupinu = null, lista = null, everything = null, onEverything = null }) {
  const serad = l => l.slice().sort((a, b) => a.poradi - b.poradi || String(a.nazev).localeCompare(String(b.nazev), 'cs'));
  // me516: zapnutý seznam stránek je v přehledu jako řádek, jde přesunout a dát do menu či patičky
  const sz = seznam && typeof seznam === 'object' ? seznam : null;
  const seznamJde = !!(sz && onSeznam && !vlastniStrankaSeznamu);
  const radekSeznamu = seznamJde && sz.zapnuto ? [{ id: '_seznam', slug: SEZNAM_SLUG, nazev: nazevSeznamuVMenu(sz.nazev), vMenu: sz.vMenu, vPaticce: sz.vPaticce, poradi: sz.poradi, stav: 'publikovano', jeSeznam: true }] : [];
  // me722: everything (when it is on) is a row here too: it can go to the menu or the footer and be moved, not deleted or renamed
  const radekEverything = everything && onEverything ? [{ id: '_everything', slug: EVERYTHING_SLUG, nazev: 'Everything', vMenu: !!everything.vMenu, vPaticce: !!everything.vPaticce, poradi: everything.poradi, stav: 'publikovano', jeEverything: true }] : [];
  const vstup = () => serad(stranky.concat(radekSeznamu, radekEverything));
  const skupiny = (sz && sz.skupiny) || {};
  const vsechnySkupiny = Object.keys(skupiny).map(k => skupiny[k]).filter((g, i, a) => g && a.indexOf(g) === i).sort((a, b) => a.localeCompare(b, 'cs'));
  const [seznam_, setSeznam] = useState(vstup);
  const seznamRadku = seznam_;
  const [tazeny, setTazeny] = useState(null);
  const [chyba, setChyba] = useState('');
  const [zaklada, setZaklada] = useState(false);
  const [ukazKos, setUkazKos] = useState(false);
  const [kdeOtevrene, setKdeOtevrene] = useState(null);
  const [webPole, setWebPole] = useState(null); // me707: 'novy', or the id of the link being edited
  const listRef = useRef(null);
  const klic = stranky.concat(radekSeznamu, radekEverything).map(s => s.id + ':' + s.poradi + ':' + (s.vMenu ? 1 : 0) + (s.vPaticce ? 1 : 0) + ':' + s.nazev + ':' + s.slug + ':' + s.stav + ':' + (s.odkaz || '')).join('|');
  useEffect(() => { if (!tazeny) setSeznam(vstup()); }, [klic]);
  useEffect(() => {
    // me539: Esc nejdřív zavře, co je otevřené nad přehledem (menu ≡, nastavení, nabídka u řádku), teprve další Esc přehled
    const esc = e => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('.pgs-ov .mym-mobile-menu-pop, .mym-prefs-ov')) return; // pojistka, kdyby se překreslilo dřív
      e.preventDefault(); onZavri();
    };
    window.addEventListener('keydown', esc);
    const puvodni = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', esc); document.body.style.overflow = puvodni; };
  }, []);
  const uloz = async (st) => {
    setChyba('');
    try {
      if (st.jeSeznam) { await onSeznam({ vMenu: !!st.vMenu, vPaticce: !!st.vPaticce, poradi: st.poradi }); return; }
      if (st.jeEverything) { await onEverything({ vMenu: !!st.vMenu, vPaticce: !!st.vPaticce, poradi: st.poradi }); return; }
      await onUloz(st, st.stav);
    }
    catch (e) { setChyba((e && e.message) || T('Uložení selhalo.')); }
  };
  // me520: čtvrtý stav „Pages“: stránka je jen na seznamu stránek, ne v menu ani v patičce (meta.strankySeznam.naSeznamu)
  const naSeznamu = (sz && sz.naSeznamu) || {};
  const jenNaSeznamu = s => !s.vMenu && !s.vPaticce && !s.jeSeznam && seznamJde && sz.zapnuto && naSeznamu[s.id] === true;
  const druh = s => s.vMenu ? 'menu' : s.vPaticce ? 'paticka' : jenNaSeznamu(s) ? 'seznam' : 'skryte';
  // me522: místo štítku, který se překlikával dokola, jsou čtyři viditelné volby a klik nastaví rovnou tu vybranou
  const seznamZapnuty = !!(seznamJde && sz.zapnuto);
  const smiNaSeznam = s => seznamZapnuty && !s.jeSeznam && !s.jeEverything && !s.odkaz && s.stav !== 'koncept';
  const menuPlne = s => !s.vMenu && seznamRadku.filter(x => x.id !== s.id && x.vMenu).length >= NEJVIC_V_MENU;
  const nastavDruh = (s, cil) => {
    if (druh(s) === cil && !(s.vMenu && s.vPaticce)) return;
    if (cil === 'menu' && menuPlne(s)) { setChyba(T('V menu může být nejvýš pět stránek. Nejdřív jednu z menu vyřaď.')); return; }
    if (cil === 'seznam' && !smiNaSeznam(s)) return;
    setChyba('');
    const dalsi = { vMenu: cil === 'menu', vPaticce: cil === 'paticka' };
    let seznamPatch = null;
    if (cil === 'seznam') seznamPatch = { naSeznamu: { [s.id]: true } };
    else if (naSeznamu[s.id]) seznamPatch = { naSeznamu: { [s.id]: false } };
    const nova = { ...s, ...dalsi };
    setSeznam(l => l.map(x => x.id === s.id ? nova : x));
    if (seznamPatch) onSeznam(seznamPatch).catch(er => setChyba((er && er.message) || T('Uložení selhalo.')));
    if (dalsi.vMenu !== !!s.vMenu || dalsi.vPaticce !== !!s.vPaticce) uloz(nova);
  };
  // me620: druhé tlačítko zakládá Log (zápisník se záložkami, jako What changed)
  const zaloz = async (volby) => {
    setZaklada(true); setChyba('');
    try { const nova = await onNova(volby && volby.log ? { log: true } : volby && volby.now ? { now: true } : volby && volby.links ? { links: true } : volby && volby.me ? { me: true } : undefined); if (nova && nova.slug) onOtevri(nova.slug); }
    catch (e) { setChyba((e && e.message) || T('Stránku se nepodařilo založit.')); }
    finally { setZaklada(false); }
  };
  const otevriRadek = s => { if (s.odkaz) setWebPole(w => w === s.id ? null : s.id); else onOtevri(s.slug); }; // me707
  const smaz = async s => {
    if (!window.confirm(T('Opravdu smazat stránku „') + s.nazev + T('“ natrvalo? Tohle už nejde vrátit.'))) return;
    try { await onSmazNatrvalo(s); } catch (e) { setChyba((e && e.message) || T('Smazání selhalo.')); }
  };
  // tažení za úchyt: pořadí se mění průběžně podle středů řádků, uloží se po puštění
  const zacni = (e, id) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const uchop = e.currentTarget, pid = e.pointerId;
    try { if (pid !== undefined) uchop.setPointerCapture(pid); } catch (er) {}
    setTazeny(id);
    let aktualni = null;
    setSeznam(l => { aktualni = l; return l; });
    const pohyb = ev => {
      const L = listRef.current; if (!L) return;
      const radky = Array.from(L.querySelectorAll('.pgs-radek'));
      setSeznam(l => {
        const odkud = l.findIndex(x => x.id === id);
        let kam = 0;
        radky.forEach((r, i) => { const b = r.getBoundingClientRect(); if (ev.clientY > b.top + b.height / 2) kam = i + (i >= odkud ? 0 : 1); });
        kam = Math.max(0, Math.min(l.length - 1, kam));
        if (kam === odkud) return l;
        const n = l.slice(); const [x] = n.splice(odkud, 1); n.splice(kam, 0, x);
        aktualni = n; return n;
      });
    };
    const konec = async () => {
      window.removeEventListener('pointermove', pohyb);
      window.removeEventListener('pointerup', konec);
      window.removeEventListener('pointercancel', konec);
      try { if (pid !== undefined && uchop.hasPointerCapture && uchop.hasPointerCapture(pid)) uchop.releasePointerCapture(pid); } catch (er) {}
      setTazeny(null);
      const l = aktualni || [];
      const zmenene = [];
      const nove = l.map((s, i) => { const p = (i + 1) * 10; if (s.poradi !== p) { const n = { ...s, poradi: p }; zmenene.push(n); return n; } return s; });
      setSeznam(nove);
      for (const s of zmenene) await uloz(s);
    };
    window.addEventListener('pointermove', pohyb);
    window.addEventListener('pointerup', konec);
    window.addEventListener('pointercancel', konec);
  };
  // me763: only one home: making a page home takes it from the page that had it
  const nastavDomov = async (s, chci) => {
    const nove = seznamRadku.map(x => x.jeSeznam || x.jeEverything ? x : { ...x, domov: chci ? x.id === s.id : (x.id === s.id ? false : !!x.domov) });
    setSeznam(nove);
    for (const x of nove) { const p = seznamRadku.find(y => y.id === x.id); if (p && !!p.domov !== !!x.domov) await uloz(x); }
  };
  const vMenu = seznamRadku.filter(x => x.vMenu).length;
  const h = React.createElement;
  const ikona = (d, w = 15) => h("svg", { width: w, height: w, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, d.map((p, i) => h("path", { key: i, d: p })));
  const nazevSeznamu = seznamZapnuty ? nazevSeznamuVMenu(sz.nazev) : '';
  // volby nabídky „Kde se ukazuje“; List only jen se zapnutým seznamem stránek (me615: dřív se volba jmenovala podle seznamu, „Pages“)
  const volbyPro = s => [
    { k: 'menu', popis: T('Menu'), vysvetleni: T('nahoře na každé stránce, nejvýš pět') + ' (' + vMenu + ' / ' + NEJVIC_V_MENU + ')' },
    { k: 'paticka', popis: T('Patička'), vysvetleni: T('dole na každé stránce') }
  ].concat(seznamZapnuty && !s.odkaz && !s.jeEverything ? [{ k: 'seznam', popis: T('Jen na seznamu'), vysvetleni: T('jen na seznamu stránek') + ' (/' + SEZNAM_SLUG + ')' }] : [])
   .concat([{ k: 'skryte', popis: T('Skryté'), vysvetleni: s.odkaz ? T('nikde se neukáže') : T('jen přes přímou adresu') }])
   .map(v => ({ ...v, duvod: proc(s, v.k) }));
  const proc = (s, k) => k === 'menu' && menuPlne(s) ? T('Menu je plné, nejdřív z něj jednu stránku vyřaď.')
    : k === 'seznam' && s.jeSeznam ? T('Tohle je sám seznam stránek.')
    : k === 'seznam' && s.stav === 'koncept' ? T('Koncept na seznam stránek nejde. Nejdřív ho zveřejni.') : '';
  const sloupecSkupin = seznamZapnuty;
  // me538: nahoře stejná lišta jako na ostatních stránkách (logo, menu ≡, Nový záznam) místo „‹ Deník“; zpět vede logo a Esc
  const L = lista;
  const hlavicka = L ? h("div", { className: "mym-head" },
    h("div", { className: "mym-head-in" },
      znackaVlevo("mym-brandlink flex items-center gap-2 text-[14px] sm:text-[15px] font-bold tracking-[0.2em] text-accent hover:opacity-80 transition-opacity"),
      h("button", { onClick: L.onHome, title: TITULEK_UPROSTRED, className: "mym-wordmark-pub" }, napisZnacky()),
      h("div", { className: "mym-page-actions flex items-center gap-2" + (L.vlastnik ? " ma-vlastnika" : "") },
        h(MenuStranek, { stranky: L.menuStranky || [], aktivni: null, onStranka: L.onStranka }),
        h(PrepinacJazyka, { jazyk: L.jazyk, onZmena: L.onJazyk }),
        L.vlastnik && h(MenuVlastnika, { vlastnik: L.vlastnik, stranky: L.menuStranky || [], onStranka: L.onStranka, aktivni: 'stranky' })))) : null;
  return ReactDOM.createPortal(h("div", { className: "pgs-ov" + (L ? " s-listou" : ""), role: "dialog", "aria-modal": "true", "aria-label": T("Stránky") },
    L ? h("div", { className: "mym-wrap about-page pgs-stranka" }, hlavicka, telo()) : telo()), document.body);
  function telo() { return h("div", { className: "pgs-in" },
      !L && h("button", { type: "button", className: "pgs-zpet", onClick: onZavri },
        h("svg", { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, h("path", { d: "M15 18l-6-6 6-6" })),
        T("Deník")),
      h("div", { className: "pgs-hlava" },
        h("div", { className: "pgs-hlava-text" },
          h("h1", null, T("Stránky"), seznamRadku.length > 0 && h("span", { className: "pgs-pocet" }, seznamRadku.length)),
          h("p", { className: "pgs-uvod" }, seznamRadku.length > 1 ? T("Stránky, tvůj Log, Now, Links a Me. Kliknutím otevřeš, přetažením změníš pořadí.") : T("Stránky, tvůj Log, Now, Links a Me. Kliknutím otevřeš."))),
        h("div", { className: "pgs-nove" },
          // me748: one Me page per journal, the button goes away once there is one (a draft or in the trash too)
          !stranky.concat(kos || []).some(s => s.me) && h("button", { type: "button", className: "pgs-nova pgs-nova-log", onClick: () => zaloz({ me: true }), disabled: zaklada, title: T("Kdo jsi: fotka, pár vět a k tomu tvoje Now, Log a Links") }, T("+ Me")),
          // me672: one Links page per journal, the button goes away once there is one (a draft or in the trash too)
          !stranky.concat(kos || []).some(s => s.links) && h("button", { type: "button", className: "pgs-nova pgs-nova-log", onClick: () => zaloz({ links: true }), disabled: zaklada, title: T("Seznam odkazů ve skupinách") }, T("+ Links")),
          // me627: one Now page per journal, the button goes away once there is one (in the trash too)
          !stranky.concat(kos || []).some(s => s.now) && h("button", { type: "button", className: "pgs-nova pgs-nova-log", onClick: () => zaloz({ now: true }), disabled: zaklada, title: T("Co teď děláš, ve skupinách") }, T("+ Now")),
          // me663: one Log per journal, sorted with tabs. The button goes away once there is one (a draft or in the trash too)
          logJdeZalozit() && !stranky.concat(kos || []).some(s => s.log) && h("button", { type: "button", className: "pgs-nova pgs-nova-log", onClick: () => zaloz({ log: true }), disabled: zaklada, title: T("Zápisník se záložkami, jako What changed") }, T("+ Nový log")),
          // me707: a link to another site, in the menu or the footer like a page
          onNovyWeb && h("button", { type: "button", className: "pgs-nova pgs-nova-log", onClick: () => { setChyba(''); setWebPole('novy'); }, disabled: zaklada, title: T("Odkaz na jiný web, třeba tvůj druhý blog") }, T("+ Web")),
          h("button", { type: "button", className: "pgs-nova", onClick: () => zaloz(), disabled: zaklada }, zaklada ? T("Zakládám…") : T("+ Nová stránka")))),
      chyba && h("p", { className: "pgs-chyba", role: "alert" }, chyba),
      webPole === 'novy' && h("div", { className: "pgs-web-novy" }, h(PoleWebu, { onZrus: () => setWebPole(null), onUloz: w => onNovyWeb(w).then(() => setWebPole(null)) })),
      seznamRadku.length ? h("div", { className: "pgs-tabulka" + (sloupecSkupin ? "" : " bez-skupin") },
        h("div", { className: "pgs-seznam", ref: listRef },
          seznamRadku.map(s => h(React.Fragment, { key: s.id }, h("div", { className: "pgs-radek" + (tazeny === s.id ? " je-tazeny" : "") + (s.stav === 'koncept' ? " je-koncept" : ""), role: "button", tabIndex: 0,
              "aria-label": T("Upravit") + ' ' + (s.nazev || T("Bez názvu")),
              onClick: () => { if (!tazeny) otevriRadek(s); },
              onKeyDown: e => { if (e.key === 'Enter' && e.target === e.currentTarget) { e.preventDefault(); otevriRadek(s); } } },
            h("span", { className: "pgs-uchop" + (seznamRadku.length > 1 ? "" : " je-sam"), title: T("Táhni a změň pořadí"), "aria-hidden": "true", onPointerDown: e => { if (seznamRadku.length > 1) zacni(e, s.id); }, onClick: e => e.stopPropagation() },
              seznamRadku.length > 1 && h("svg", { width: 10, height: 16, viewBox: "0 0 10 16", fill: "currentColor" }, [[2.5, 3], [7.5, 3], [2.5, 8], [7.5, 8], [2.5, 13], [7.5, 13]].map((b, i) => h("circle", { key: i, cx: b[0], cy: b[1], r: 1.4 })))),
            h("span", { className: "pgs-text" },
              h("span", { className: "pgs-nazev" },
                h("span", { className: "pgs-nazev-t" }, s.nazev || T("Bez názvu")),
                s.stav === 'koncept' && h("span", { className: "pgs-znak je-koncept" }, T("Koncept")),
                s.jeSeznam && h("span", { className: "pgs-znak" }, T("seznam stránek")),
                s.jeEverything && h("span", { className: "pgs-znak" }, "the opposite"),
                s.log && h("span", { className: "pgs-znak" }, "log"),
                s.now && h("span", { className: "pgs-znak" }, "now"),
                s.links && h("span", { className: "pgs-znak" }, "links"),
                s.me && h("span", { className: "pgs-znak" }, "me"),
                s.domov && h("span", { className: "pgs-znak je-domov" }, "home"),
                s.odkaz && h("span", { className: "pgs-znak" }, "website")),
              h("span", { className: "pgs-adresa" }, s.odkaz ? s.odkaz.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '') : location.host + (s.domov ? "" : "/" + s.slug))),
            sloupecSkupin && h("span", { className: "pgs-skupina-bunka" + (smiNaSeznam(s) ? "" : " je-bez"), onClick: e => e.stopPropagation() },
              smiNaSeznam(s)
                ? h(SkupinaStranky, { hodnota: skupiny[s.id] || '', vsechny: vsechnySkupiny, onPrejmenuj: onPrejmenujSkupinu ? (a, b) => onPrejmenujSkupinu(a, b).catch(er => setChyba((er && er.message) || T('Uložení selhalo.'))) : null, otevrene: kdeOtevrene === 'sk:' + s.id, onOtevri: () => setKdeOtevrene('sk:' + s.id), onZavri: () => setKdeOtevrene(o => o === 'sk:' + s.id ? null : o), onUloz: g => onSeznam({ skupiny: { [s.id]: g } }).catch(er => setChyba((er && er.message) || T('Uložení selhalo.'))) })
                : h("span", { className: "pgs-skupina-nic", "aria-hidden": "true" }, "–")),
            h(KdeStranky, { volby: volbyPro(s), aktivni: druh(s), otevrene: kdeOtevrene === s.id,
              onOtevri: () => setKdeOtevrene(s.id), onZavri: () => setKdeOtevrene(o => o === s.id ? null : o), onVyber: k => nastavDruh(s, k),
              domov: !s.jeSeznam && !s.jeEverything && !s.odkaz && s.stav !== 'koncept' && DENIK !== 'blog' ? { je: !!s.domov, onZmen: chci => nastavDomov(s, chci) } : null }),
            h("span", { className: "pgs-akce" },
              !s.jeSeznam && !s.jeEverything && onDoKose ? h("button", { type: "button", className: "pgs-smazat", title: T("Do koše"), "aria-label": T("Do koše") + ' ' + (s.nazev || ''),
                  onClick: e => { e.stopPropagation(); setChyba(''); onDoKose(s).catch(er => setChyba((er && er.message) || T('Smazání selhalo.'))); } },
                ikona(["M3 6h18", "M8 6V4h8v2", "M19 6l-1 14H6L5 6"])) : h("span", { className: "pgs-smazat-misto", "aria-hidden": "true" }),
              h("svg", { className: "pgs-sipka", width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, h("path", { d: "M9 18l6-6-6-6" })))
          ), s.odkaz && webPole === s.id && h(PoleWebu, { web: s, onZrus: () => setWebPole(null), onUloz: w => onUloz({ ...s, ...w }, s.stav).then(() => setWebPole(null)) }))))
      ) : h("p", { className: "pgs-prazdno" }, T("Zatím tu žádná stránka není.")),
      kos && kos.length > 0 && h("div", { className: "pgs-kos" },
        h("div", { className: "pgs-kos-hlava" },
          h("span", { className: "pgs-kos-nadpis" }, ikona(["M3 6h18", "M8 6V4h8v2", "M19 6l-1 14H6L5 6"], 14), T("Koš (") + kos.length + ")"),
          h("button", { type: "button", onClick: () => setUkazKos(v => !v), "aria-expanded": ukazKos ? "true" : "false" }, ukazKos ? T("Skrýt") : T("Ukázat"))),
        ukazKos && kos.map(s => h("div", { key: s.id, className: "pgs-kos-radek" },
          h("span", { className: "pgs-kos-nazev" }, s.nazev || T("Bez názvu"), h("small", null, s.odkaz ? domenaOdkazu(s.odkaz) : location.host + "/" + s.slug)),
          h("span", { className: "pgs-kos-akce" },
            h("button", { type: "button", onClick: () => onObnov(s) }, T("Obnovit")),
            h("button", { type: "button", className: "je-smazat", onClick: () => smaz(s) }, T("Smazat natrvalo"))))))
    ); }
}

/* ---------- Nastavení → Štítky ----------
   Jeden řádek na štítek: název se přepíše rovnou v políčku (Enter nebo klik jinam uloží,
   Esc vrátí), vpravo počet záznamů a koš. Smazání se potvrzuje přímo v řádku. */
function RadekStitku({ nazev, pocet, onPrejmenuj, onSmaz }) {
  const [text, setText] = useState(nazev);
  const [maze, setMaze] = useState(false);
  const zrusRef = useRef(false);
  useEffect(() => { setText(nazev); setMaze(false); }, [nazev]);
  const uloz = () => {
    if (zrusRef.current) { zrusRef.current = false; setText(nazev); return; }
    const cisty = String(text || '').replace(/^#+/, '').replace(/\s+/g, ' ').trim();
    if (!cisty || cisty === nazev) { setText(nazev); return; }
    onPrejmenuj(nazev, cisty);
  };
  return /*#__PURE__*/React.createElement("div", { className: "stitek-radek" + (maze ? " maze" : "") },
    /*#__PURE__*/React.createElement("span", { className: "stitek-mriz", "aria-hidden": "true" }, "#"),
    /*#__PURE__*/React.createElement("input", { className: "stitek-nazev", value: text, maxLength: 60, autoComplete: "off", spellCheck: false,
      "aria-label": T("Název štítku"),
      onChange: e => setText(e.target.value.replace(/^#+/, '')),
      onKeyDown: e => {
        if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); e.target.blur(); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); zrusRef.current = true; e.target.blur(); }
      },
      onBlur: uloz }),
    maze
      ? /*#__PURE__*/React.createElement("span", { className: "stitek-potvrzeni" },
          /*#__PURE__*/React.createElement("span", null, T("Smazat? Záznamy zůstanou.")),
          /*#__PURE__*/React.createElement("button", { type: "button", className: "ano", onClick: () => { setMaze(false); onSmaz(nazev); } }, T("Ano, smazat")),
          /*#__PURE__*/React.createElement("button", { type: "button", onClick: () => setMaze(false) }, T("Ne")))
      : /*#__PURE__*/React.createElement(React.Fragment, null,
          /*#__PURE__*/React.createElement("span", { className: "stitek-pocet", title: T("Počet záznamů") }, pocet),
          /*#__PURE__*/React.createElement("button", { type: "button", className: "stitek-smaz", title: T("Smazat štítek"), "aria-label": T("Smazat štítek") + ' ' + nazev, onClick: () => setMaze(true) },
            /*#__PURE__*/React.createElement("svg", { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }, /*#__PURE__*/React.createElement("path", { d: "M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" }))))
  );
}
// Kolik štítků je vidět bez hledání (nejpoužívanější). Ostatní se najdou psaním.
const STITKU_BEZ_HLEDANI = 5;
function SpravaStitku({ stitky, onPrejmenuj, onSmaz }) {
  const seznam = stitky || [];
  const [hledat, setHledat] = useState('');
  const bezDiakritiky = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const q = bezDiakritiky(hledat.replace(/^#+/, '').trim());
  // s hledáním: všechny shody (nejdřív ty, které slovem začínají); bez něj jen pár nejpoužívanějších
  const shody = q ? seznam.filter(s => bezDiakritiky(s.nazev).indexOf(q) !== -1)
    .sort((a, b) => (bezDiakritiky(a.nazev).indexOf(q) === 0 ? 0 : 1) - (bezDiakritiky(b.nazev).indexOf(q) === 0 ? 0 : 1)) : null;
  const videt = shody ? shody : seznam.slice(0, STITKU_BEZ_HLEDANI);
  const dalsich = shody ? 0 : seznam.length - videt.length;
  return /*#__PURE__*/React.createElement("section", { className: "str-sekce stitky-sekce" },
    /*#__PURE__*/React.createElement("div", { className: "str-sekce-hlava" }, /*#__PURE__*/React.createElement("h3", null, T("Štítky"))),
    /*#__PURE__*/React.createElement("p", { className: "str-uvod" }, seznam.length
      ? T("Klikni na název a přepiš ho. Změna se projeví u všech záznamů se štítkem.")
      : T("Zatím tu žádný štítek není. Přidáš ho dole v editoru záznamu.")),
    seznam.length > STITKU_BEZ_HLEDANI && /*#__PURE__*/React.createElement("label", { className: "stitky-hledani" },
      /*#__PURE__*/React.createElement("svg", { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("circle", { cx: 11, cy: 11, r: 7 }), /*#__PURE__*/React.createElement("path", { d: "M21 21l-4.3-4.3" })),
      /*#__PURE__*/React.createElement("input", { type: "search", value: hledat, autoComplete: "off", spellCheck: false, placeholder: T("Najít štítek…"), "aria-label": T("Najít štítek…"),
        onChange: e => setHledat(e.target.value),
        onKeyDown: e => { if (e.key === 'Escape' && hledat) { e.preventDefault(); e.stopPropagation(); setHledat(''); } } })),
    videt.map(s => /*#__PURE__*/React.createElement(RadekStitku, { key: s.nazev, nazev: s.nazev, pocet: s.pocet, onPrejmenuj: onPrejmenuj, onSmaz: onSmaz })),
    shody && !shody.length && /*#__PURE__*/React.createElement("p", { className: "stitky-pozn" }, T("Takový štítek tu není.")),
    dalsich > 0 && /*#__PURE__*/React.createElement("p", { className: "stitky-pozn" }, T("Dalších štítků:") + ' ' + dalsich + '. ' + T("Napiš název nahoře a najdu ho."))
  );
}

/* ---------- Nastavení → Kolekce ----------
   Stejný řádek jako u štítků, navíc ikona vlevo: kliknutím se změní na políčko pro emoji.
   Nová kolekce se zakládá políčkem pod seznamem; záznamy se do ní dávají v editoru záznamu
   (dole vedle štítků) nebo hromadně tlačítkem ＋ v přehledu. */
function RadekKolekce({ kolekce, onPrejmenuj, onEmoji, onSmaz, onJenStranky }) {
  const [text, setText] = useState(kolekce.name);
  const [maze, setMaze] = useState(false);
  const [ikona, setIkona] = useState(false);
  const zrusRef = useRef(false);
  useEffect(() => { setText(kolekce.name); setMaze(false); }, [kolekce.name]);
  const uloz = () => {
    if (zrusRef.current) { zrusRef.current = false; setText(kolekce.name); return; }
    const cisty = String(text || '').replace(/\s+/g, ' ').trim();
    if (!cisty || cisty === kolekce.name || onPrejmenuj(kolekce.id, cisty) === false) setText(kolekce.name);
  };
  const znak = emojiKolekce(kolekce.emoji);
  return /*#__PURE__*/React.createElement("div", { className: "stitek-radek kol-radek" + (maze ? " maze" : "") },
    // me128: klik na ikonu otevře okénko s emoji (js/emoji.js). Dřív se místo ní objevilo
    // prázdné políčko a uživatel si musel sám vyvolat emoji klávesnici systému.
    /*#__PURE__*/React.createElement("span", { className: "kol-ikona-obal" },
      ikona && /*#__PURE__*/React.createElement(VyberEmoji, {
        hodnota: znak,
        onVyber: z => { onEmoji(kolekce.id, z); setIkona(false); },
        onSlozka: () => { onEmoji(kolekce.id, ''); setIkona(false); },
        onZavri: () => setIkona(false)
      }),
      /*#__PURE__*/React.createElement("button", { type: "button", className: "kol-ikona" + (ikona ? " je-otevrena" : ""), title: T("Ikona kolekce"), "aria-label": T("Ikona kolekce") + ' ' + kolekce.name, "aria-expanded": ikona ? "true" : "false", onClick: () => setIkona(v => !v) },
        znak ? /*#__PURE__*/React.createElement("span", { "aria-hidden": "true" }, znak)
            : /*#__PURE__*/React.createElement("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" })))),
    /*#__PURE__*/React.createElement("input", { className: "stitek-nazev", value: text, maxLength: 60, autoComplete: "off", spellCheck: false,
      "aria-label": T("Název kolekce"),
      onChange: e => setText(e.target.value),
      onKeyDown: e => {
        if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); e.target.blur(); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); zrusRef.current = true; e.target.blur(); }
      },
      onBlur: uloz }),
    maze
      ? /*#__PURE__*/React.createElement("span", { className: "stitek-potvrzeni" },
          /*#__PURE__*/React.createElement("span", null, T("Smazat? Záznamy zůstanou.")),
          /*#__PURE__*/React.createElement("button", { type: "button", className: "ano", onClick: () => { setMaze(false); onSmaz(kolekce.id); } }, T("Ano, smazat")),
          /*#__PURE__*/React.createElement("button", { type: "button", onClick: () => setMaze(false) }, T("Ne")))
      : /*#__PURE__*/React.createElement(React.Fragment, null,
          // me569: eye = shown in the journal; crossed eye = only on pages (Posts block)
          onJenStranky && /*#__PURE__*/React.createElement("button", { type: "button", className: "kol-jen" + (kolekce.jenStranky ? " je-zap" : ""),
            title: kolekce.jenStranky ? T("Jen na stránkách. Klikni a ukáže se zase v deníku.") : T("Ukazuje se v deníku. Klikni a bude jen na stránkách."),
            "aria-label": T("Jen na stránkách") + ' ' + kolekce.name, "aria-pressed": kolekce.jenStranky ? "true" : "false",
            onClick: () => onJenStranky(kolekce.id, !kolekce.jenStranky) },
            kolekce.jenStranky
              ? /*#__PURE__*/React.createElement("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M10.6 6.1A10 10 0 0 1 12 6c5.5 0 9 6 9 6a17 17 0 0 1-2.6 3.3M6.2 7.6C3.9 9.2 3 12 3 12s3.5 6 9 6a9 9 0 0 0 4.4-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" }))
              : /*#__PURE__*/React.createElement("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6Z" }), /*#__PURE__*/React.createElement("circle", { cx: 12, cy: 12, r: 3 }))),
          kolekce.jenStranky && /*#__PURE__*/React.createElement("span", { className: "kol-jen-text" }, T("jen na stránkách")),
          /*#__PURE__*/React.createElement("span", { className: "stitek-pocet", title: T("Počet záznamů") }, kolekce.pocet),
          /*#__PURE__*/React.createElement("button", { type: "button", className: "stitek-smaz", title: T("Smazat kolekci"), "aria-label": T("Smazat kolekci") + ' ' + kolekce.name, onClick: () => setMaze(true) },
            /*#__PURE__*/React.createElement("svg", { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }, /*#__PURE__*/React.createElement("path", { d: "M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" }))))
  );
}
function SpravaKolekci({ kolekce, onPrejmenuj, onEmoji, onSmaz, onNova, onJenStranky }) {
  const seznam = kolekce || [];
  const [hledat, setHledat] = useState('');
  const [nova, setNova] = useState('');
  // me705: the icon can be chosen right when the collection is made (dřív až dodatečně v řádku)
  const [novaIkona, setNovaIkona] = useState('');
  const [novaVyber, setNovaVyber] = useState(false);
  const bezDiakritiky = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const q = bezDiakritiky(hledat.trim());
  const shody = q ? seznam.filter(k => bezDiakritiky(k.name).indexOf(q) !== -1)
    .sort((a, b) => (bezDiakritiky(a.name).indexOf(q) === 0 ? 0 : 1) - (bezDiakritiky(b.name).indexOf(q) === 0 ? 0 : 1)) : null;
  const videt = shody ? shody : seznam.slice(0, STITKU_BEZ_HLEDANI);
  const dalsich = shody ? 0 : seznam.length - videt.length;
  const zaloz = () => { const nm = String(nova || '').replace(/\s+/g, ' ').trim(); if (!nm) return; if (onNova(nm, novaIkona) !== false) { setNova(''); setNovaIkona(''); setNovaVyber(false); } };
  return /*#__PURE__*/React.createElement("section", { className: "str-sekce kolekce-sekce" },
    /*#__PURE__*/React.createElement("div", { className: "str-sekce-hlava" }, /*#__PURE__*/React.createElement("h3", null, T("Kolekce"))),
    /*#__PURE__*/React.createElement("p", { className: "str-uvod" }, seznam.length
      ? T("Klikni na název a přepiš ho. Ikonu změníš kliknutím na ni. Záznamy do kolekce přidáš dole v editoru záznamu. Oko schová kolekci z deníku, její příspěvky pak ukážeš jen na stránce blokem Příspěvky.")
      : T("Zatím tu žádná kolekce není. Založ ji tady, záznamy do ní přidáš dole v editoru záznamu.")),
    seznam.length > STITKU_BEZ_HLEDANI && /*#__PURE__*/React.createElement("label", { className: "stitky-hledani" },
      /*#__PURE__*/React.createElement("svg", { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("circle", { cx: 11, cy: 11, r: 7 }), /*#__PURE__*/React.createElement("path", { d: "M21 21l-4.3-4.3" })),
      /*#__PURE__*/React.createElement("input", { type: "search", value: hledat, autoComplete: "off", spellCheck: false, placeholder: T("Najít kolekci…"), "aria-label": T("Najít kolekci…"),
        onChange: e => setHledat(e.target.value),
        onKeyDown: e => { if (e.key === 'Escape' && hledat) { e.preventDefault(); e.stopPropagation(); setHledat(''); } } })),
    videt.map(k => /*#__PURE__*/React.createElement(RadekKolekce, { key: k.id, kolekce: k, onPrejmenuj: onPrejmenuj, onEmoji: onEmoji, onSmaz: onSmaz, onJenStranky: onJenStranky })),
    shody && !shody.length && /*#__PURE__*/React.createElement("p", { className: "stitky-pozn" }, T("Taková kolekce tu není.")),
    dalsich > 0 && /*#__PURE__*/React.createElement("p", { className: "stitky-pozn" }, T("Dalších kolekcí:") + ' ' + dalsich + '. ' + T("Napiš název nahoře a najdu ji.")),
    /*#__PURE__*/React.createElement("div", { className: "stitky-hledani kol-nova" },
      /*#__PURE__*/React.createElement("span", { className: "kol-ikona-obal" },
        novaVyber && /*#__PURE__*/React.createElement(VyberEmoji, {
          hodnota: novaIkona,
          onVyber: z => { setNovaIkona(emojiKolekce(z)); setNovaVyber(false); },
          onSlozka: () => { setNovaIkona(''); setNovaVyber(false); },
          onZavri: () => setNovaVyber(false)
        }),
        /*#__PURE__*/React.createElement("button", { type: "button", className: "kol-ikona kol-ikona-nova" + (novaVyber ? " je-otevrena" : ""), title: T("Ikona kolekce"), "aria-label": T("Ikona kolekce"), "aria-expanded": novaVyber ? "true" : "false", onClick: () => setNovaVyber(v => !v) },
          novaIkona ? /*#__PURE__*/React.createElement("span", { "aria-hidden": "true" }, novaIkona) : /*#__PURE__*/React.createElement("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" })))),
      /*#__PURE__*/React.createElement("input", { type: "text", value: nova, maxLength: 60, autoComplete: "off", placeholder: T("Nová kolekce…"), "aria-label": T("Nová kolekce…"),
        onChange: e => setNova(e.target.value),
        onKeyDown: e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); zaloz(); } else if (e.key === 'Escape' && nova) { e.preventDefault(); e.stopPropagation(); setNova(''); } } }),
      nova.trim() && /*#__PURE__*/React.createElement("button", { type: "button", className: "kol-zalozit", onClick: zaloz }, T("Založit")))
  );
}

/* ---------- Nastavení → SEO celého webu ---------- */
// me319: hlavní citát deníku se upravuje v Nastavení (dřív tužkou přímo na úvodní stránce)
function CitatDeniku({ text, onUloz }) {
  const [t, setT] = useState(text || '');
  const [stav, setStav] = useState('');
  useEffect(() => { setT(text || ''); }, [text]);
  const uloz = async () => {
    setStav('ukladam');
    try { await onUloz(t.trim()); setStav('ulozeno'); setTimeout(() => setStav(s => s === 'ulozeno' ? '' : s), 2500); }
    catch (e) { setStav('chyba'); }
  };
  return /*#__PURE__*/React.createElement("section", { className: "str-sekce", id: "nastaveni-citat" }, // me568: the first-steps list scrolls here
    /*#__PURE__*/React.createElement("div", { className: "str-sekce-hlava" }, /*#__PURE__*/React.createElement("h3", null, T("Hlavní citát"))),
    /*#__PURE__*/React.createElement("p", { className: "str-uvod" }, T("Velký nadpis na úvodní stránce deníku. Když ho necháte prázdný, úvod začne rovnou příspěvky.")),
    /*#__PURE__*/React.createElement("label", { className: "str-pole" }, T("Citát nebo krátký text"),
      /*#__PURE__*/React.createElement("textarea", { value: t, maxLength: 160, rows: 2, onChange: e => setT(e.target.value) }),
      /*#__PURE__*/React.createElement("span", { className: "str-napoveda" }, t.length + "/160")
    ),
    /*#__PURE__*/React.createElement("div", { className: "str-akce" },
      /*#__PURE__*/React.createElement("button", { type: "button", className: "str-hlavni", onClick: uloz, disabled: stav === 'ukladam' },
        stav === 'ukladam' ? T("Ukládám…") : stav === 'ulozeno' ? T("Uloženo") : stav === 'chyba' ? T("Uložení selhalo") : T("Uložit"))
    )
  );
}
// me568: Settings → Your profiles elsewhere. Links become rel="me" on every journal page.
function ProfilyJinde({ text, onUloz }) {
  const [t, setT] = useState(text || '');
  const [stav, setStav] = useState('');
  useEffect(() => { setT(text || ''); }, [text]);
  const uloz = async () => {
    setStav('ukladam');
    try { await onUloz(t); setStav('ulozeno'); setTimeout(() => setStav(s => s === 'ulozeno' ? '' : s), 2500); }
    catch (e) { setStav('chyba'); }
  };
  return /*#__PURE__*/React.createElement("section", { className: "str-sekce" },
    /*#__PURE__*/React.createElement("div", { className: "str-sekce-hlava" }, /*#__PURE__*/React.createElement("h3", null, T("Tvoje profily jinde"))),
    /*#__PURE__*/React.createElement("p", { className: "str-uvod" }, T("Odkazy na tvé profily, třeba na Mastodonu. Když na Mastodonu přidáš do profilu adresu deníku, ukáže se u ní zelené ověření.")),
    /*#__PURE__*/React.createElement("label", { className: "str-pole" }, T("Adresy profilů, každá na nový řádek"),
      /*#__PURE__*/React.createElement("textarea", { value: t, rows: 3, maxLength: 1000, placeholder: "https://mastodon.social/@you", spellCheck: false, onChange: e => setT(e.target.value) })
    ),
    /*#__PURE__*/React.createElement("div", { className: "str-akce" },
      /*#__PURE__*/React.createElement("button", { type: "button", className: "str-hlavni", onClick: uloz, disabled: stav === 'ukladam' },
        stav === 'ukladam' ? T("Ukládám…") : stav === 'ulozeno' ? T("Uloženo") : stav === 'chyba' ? T("Uložení selhalo") : T("Uložit"))
    )
  );
}
function SeoWebu({ titulek, popis, onUloz }) {
  const [t, setT] = useState(titulek || '');
  const [p, setP] = useState(popis || '');
  const [stav, setStav] = useState('');
  useEffect(() => { setT(titulek || ''); setP(popis || ''); }, [titulek, popis]);
  const uloz = async () => {
    setStav('ukladam');
    try { await onUloz(t, p); setStav('ulozeno'); setTimeout(() => setStav(s => s === 'ulozeno' ? '' : s), 2500); }
    catch (e) { setStav('chyba'); }
  };
  return /*#__PURE__*/React.createElement("section", { className: "str-sekce" },
    /*#__PURE__*/React.createElement("div", { className: "str-sekce-hlava" }, /*#__PURE__*/React.createElement("h3", null, T("Web ve vyhledávačích"))),
    /*#__PURE__*/React.createElement("p", { className: "str-uvod" }, T("Titulek a popis, které se ukážou u hlavní stránky ve výsledcích hledání.")),
    /*#__PURE__*/React.createElement("label", { className: "str-pole" }, T("Titulek webu"),
      /*#__PURE__*/React.createElement("input", { value: t, maxLength: 70, onChange: e => setT(e.target.value) }),
      /*#__PURE__*/React.createElement("span", { className: "str-napoveda" }, t.length + "/70")
    ),
    /*#__PURE__*/React.createElement("label", { className: "str-pole" }, T("Popis webu"),
      /*#__PURE__*/React.createElement("textarea", { value: p, maxLength: 180, rows: 3, onChange: e => setP(e.target.value) }),
      /*#__PURE__*/React.createElement("span", { className: "str-napoveda" }, p.length + "/180")
    ),
    /*#__PURE__*/React.createElement("div", { className: "str-akce" },
      /*#__PURE__*/React.createElement("button", { type: "button", className: "str-hlavni", onClick: uloz, disabled: stav === 'ukladam' },
        stav === 'ukladam' ? "Ukládám…" : stav === 'ulozeno' ? "Uloženo" : stav === 'chyba' ? "Uložení selhalo" : T("Uložit"))
    )
  );
}
