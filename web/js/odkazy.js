/* ============================================================
   me784: links inside a journal.
   - "/" in the editor of a post or a page (and in a note of the Log) opens one list: pages, then the newest posts
     and notes. Typing searches titles and the full text of posts, pages and Log notes. The link icon stays for the web.
   - The link remembers the post (data-jid), not its address, so a changed address does not break it:
       <post id> · s-<page id> · z-<page id of the Log>-<day-number of the note>
     Older links written as an address of this journal are recognised, too.
   - "Mentioned in" under a post or an ordinary page: who links here, one quiet row of names.
   Only the author links, only within one journal, nothing is counted. A link to something deleted or put back
   to drafts shows as plain words.
   ============================================================ */
const JID_ZAPISU = /^z-(.+)-(\d{4}-\d{2}-\d{2}-\d{1,2})$/;
const HASH_ZAPISU = /^#(\d{4}-\d{2}-\d{2}-\d{1,2})$/;
const ZMINEK_NAJEDNOU = 5;
const LOMITKO_VYSLEDKU = 6;
const LOMITKO_NOVYCH = 4;

const jeVerejnyPrispevek = e => !!e && !e.deleted && !e.purged && !e.koncept;
// Is this address inside this journal? Returns { slug, hash }, otherwise null.
const mistoVDeniku = href => {
  const surovy = String(href || '').trim();
  if (!surovy) return null;
  let u;
  try { u = new URL(surovy, location.href); } catch (e) { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.host.toLowerCase().replace(/^www\./, '');
  const moje = [location.host, typeof HOST_DENIKU === 'string' ? HOST_DENIKU : '', DENIK ? DENIK + '.nothings.me' : ''].filter(Boolean).map(x => String(x).toLowerCase().replace(/^www\./, ''));
  let cesta = u.pathname || '/';
  if (host === 'nothings.me' && DENIK && (cesta === '/' + DENIK || cesta.indexOf('/' + DENIK + '/') === 0)) cesta = cesta.slice(DENIK.length + 1) || '/';
  else if (moje.indexOf(host) === -1 || (host === 'nothings.me' && !DENIK_ZAKLAD)) return null;
  else if (DENIK_ZAKLAD) {
    if (cesta !== DENIK_ZAKLAD && cesta.indexOf(DENIK_ZAKLAD + '/') !== 0) return null;
    cesta = cesta.slice(DENIK_ZAKLAD.length) || '/';
  }
  let slug = '';
  try { slug = decodeURIComponent(cesta).replace(/^\/+|\/+$/g, '').toLowerCase(); } catch (e) { return null; }
  return { slug: slug, hash: u.hash || '' };
};

/* What a link points to. ctx = { zaznamy, stranky } (stranky: published pages only).
   Returns { druh: 'prispevek' | 'stranka' | 'zapis', klic, zaznam | stranka, zapis } or { chybi: true }
   (a remembered link whose target is gone or a draft), or null (not a link inside this journal). */
const cilPrispevku = e => ({ druh: 'prispevek', klic: 'p:' + e.id, zaznam: e });
// A page may have named parts: groups of Now and Links, tabs of a Log. The address of a part is /now#Reading.
const castiStranky = s => (s.now && s.now.skupiny) || (s.links && s.links.skupiny) || (s.log && s.log.zalozky) || [];
const castZHashe = (s, hash) => { let c = ''; try { c = decodeURIComponent(String(hash || '').slice(1)); } catch (e) {} return c && castiStranky(s).indexOf(c) !== -1 ? c : ''; };
// a part that was renamed or removed: the link leads to the whole page
const cilCasti = (s, hash) => { const c = cilStranky(s), cast = castZHashe(s, hash); return cast ? Object.assign(c, { cast: cast }) : c; };
const cilStranky = (s, zapis) => s.log && zapis ? { druh: 'zapis', klic: 'z:' + s.id + '/' + zapis, stranka: s, zapis: zapis } : { druh: 'stranka', klic: 's:' + s.id, stranka: s };
const cilOdkazu = (jid, href, ctx) => {
  const stranky = ctx.stranky || [], zaznamy = ctx.zaznamy || [];
  if (jid) {
    const z = JID_ZAPISU.exec(jid);
    const s = z ? stranky.find(x => x.id === z[1] && x.log) : jid.indexOf('s-') === 0 ? stranky.find(x => x.id === jid.slice(2)) : null;
    if (s) return z ? cilStranky(s, z[2]) : cilCasti(s, (mistoVDeniku(href) || {}).hash);
    if (z || jid.indexOf('s-') === 0) return { chybi: true };
    const e = zaznamy.find(x => x.id === jid);
    return jeVerejnyPrispevek(e) ? cilPrispevku(e) : { chybi: true };
  }
  const m = mistoVDeniku(href);
  if (!m) return null;
  const naId = /^#journal\/([^/?#]+)/.exec(m.hash);
  if (naId) {
    let id = naId[1]; try { id = decodeURIComponent(id); } catch (x) {}
    const e = zaznamy.find(x => x.id === id);
    return jeVerejnyPrispevek(e) ? cilPrispevku(e) : null;
  }
  if (!m.slug) return null;
  const s = stranky.find(x => x.slug === m.slug) || stranky.find(x => (x.aliasy || []).indexOf(m.slug) !== -1);
  if (s) { const z = HASH_ZAPISU.exec(m.hash); return s.log && z ? cilStranky(s, z[1]) : cilCasti(s, m.hash); }
  const e = zaznamy.find(x => jeVerejnyPrispevek(x) && String(x.slug || '').toLowerCase() === m.slug);
  return e ? cilPrispevku(e) : null;
};
const adresaCile = c => c.druh === 'prispevek'
  ? (c.zaznam.slug ? adresaDeniku('/' + c.zaznam.slug) : adresaDeniku('/') + '#journal/' + encodeURIComponent(c.zaznam.id))
  : adresaDeniku('/' + c.stranka.slug) + (c.druh === 'zapis' ? '#' + c.zapis : c.cast ? '#' + encodeURIComponent(c.cast) : '');
const jidCile = c => c.druh === 'prispevek' ? c.zaznam.id : c.druh === 'zapis' ? 'z-' + c.stranka.id + '-' + c.zapis : 's-' + c.stranka.id;
// Preview cards of links are not links in a sentence.
const jeOdkazVeVete = a => !(a.classList && a.classList.contains('linkcard')) && !(a.closest && a.closest('.linkcard, .ytembed, .rte-karty'));

// The text as a reader gets it: links lead to today's addresses in the same window, dead ones become plain words.
const upravVnitrniOdkazy = (html, ctx) => {
  if (!html || !/<a\b/i.test(html)) return html;
  const d = (_inertniDok || document).createElement('div');
  d.innerHTML = html;
  let zmena = false;
  Array.from(d.querySelectorAll('a')).forEach(a => {
    if (!jeOdkazVeVete(a)) return;
    const c = cilOdkazu(a.getAttribute('data-jid') || '', a.getAttribute('href') || '', ctx);
    if (!c) return;
    if (c.chybi) {
      if (!ctx.pripraveno) return; // the data is still on its way
      a.replaceWith(...Array.from(a.childNodes)); zmena = true; return;
    }
    a.setAttribute('href', adresaCile(c));
    a.setAttribute('data-uvnitr', '1');
    a.removeAttribute('target'); a.removeAttribute('rel'); a.removeAttribute('contenteditable');
    zmena = true;
  });
  return zmena ? d.innerHTML : html;
};
// A click on such a link opens it in the app. Returns true when it was one.
const klikNaVnitrniOdkaz = (e, ctx, onCil) => {
  const a = e.target && e.target.closest ? e.target.closest('a') : null;
  if (!a || !onCil || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button || !jeOdkazVeVete(a)) return false;
  const c = cilOdkazu(a.getAttribute('data-jid') || '', a.getAttribute('href') || '', ctx);
  if (!c || c.chybi) return false;
  e.preventDefault();
  onCil(c);
  return true;
};

/* ---------- Mentioned in ---------- */
const BLOK_TEXTU = /^(DIV|P|LI|UL|OL|BLOCKQUOTE|H1|H2|H3|H4|H5|H6|PRE|HR|FIGURE|FIGCAPTION)$/;
const textSRadky = uzel => {
  let t = '';
  uzel.childNodes.forEach(n => {
    if (n.nodeType === 3) t += n.data;
    else if (n.nodeType === 1) {
      if (n.tagName === 'BR') t += '\n';
      else if (n.classList && (n.classList.contains('linkcard') || n.classList.contains('ytembed'))) t += '\n';
      else t += BLOK_TEXTU.test(n.tagName) ? '\n' + textSRadky(n) + '\n' : textSRadky(n);
    }
  });
  return t;
};
// The sentence around the place od..az of a text; a long one is cut around the link.
const VETA_MAX = 120;
const vetaKolem = (text, od, az) => {
  const zacRadku = text.lastIndexOf('\n', od - 1) + 1;
  let konRadku = text.indexOf('\n', az); if (konRadku === -1) konRadku = text.length;
  let zac = zacRadku, kon = konRadku;
  const konecVety = /[.!?…]+["”’“)]*\s+(?=["“„‚(]?\p{Lu})/gu;
  const radek = text.slice(zacRadku, konRadku);
  let m;
  while ((m = konecVety.exec(radek))) {
    const hranice = zacRadku + m.index + m[0].length;
    if (hranice <= od) zac = hranice;
    else if (hranice > az) { kon = hranice; break; }
  }
  let pred = '', po = '';
  if (kon - zac > VETA_MAX) {
    if (od - zac > 50) { const mezera = text.indexOf(' ', od - 50); if (mezera !== -1 && mezera < od) { zac = mezera + 1; pred = '…'; } }
    if (kon - zac > VETA_MAX) { const mezera = text.lastIndexOf(' ', Math.max(zac + VETA_MAX, az)); if (mezera >= az) { kon = mezera; po = '…'; } }
  }
  const veta = text.slice(zac, kon).replace(/\s+/g, ' ').trim();
  // a line that holds only the link says nothing new
  return veta === text.slice(od, az).replace(/\s+/g, ' ').trim() ? '' : pred + veta + po;
};
const zminkaVHtml = (html, klic, ctx) => {
  const d = rozeberHtml(html);
  const a = Array.from(d.querySelectorAll('a')).find(x => { if (!jeOdkazVeVete(x)) return false; const c = cilOdkazu(x.getAttribute('data-jid') || '', x.getAttribute('href') || '', ctx); return !!c && c.klic === klic; });
  if (!a) return null;
  a.insertBefore(a.ownerDocument.createTextNode('\u0001'), a.firstChild);
  a.appendChild(a.ownerDocument.createTextNode('\u0002'));
  let t = textSRadky(d);
  const od = t.indexOf('\u0001'), az = t.indexOf('\u0002') - 1;
  t = t.replace('\u0001', '').replace('\u0002', '');
  return od === -1 || az < od ? '' : vetaKolem(t, od, az);
};
const slovaZaznamu = (text, max) => {
  let t = String(text || '').replace(/\s+/g, ' ').trim();
  // the first sentence is the best name of something without one
  const veta = /^.{6,}?[.!?…](?=\s|$)/u.exec(t);
  if (veta && veta[0].length <= max + 1) return veta[0].replace(/\.$/, '');
  if (t.length <= max) return t;
  const kus = t.slice(0, max + 1), m = kus.lastIndexOf(' ');
  return (m > 12 ? kus.slice(0, m) : t.slice(0, max)).replace(/[\s,;:.\-]+$/, '');
};
const nazevZaznamu = e => String(e.title || '').trim() || slovaZaznamu(textSRadky(rozeberHtml(e.notes || '')), 60) || fmtJournalDate(e.date);
/* Who links to `cil`. ctx.zapisy = { <Log page id>: [notes] }, ctx.koncepty = drafts, for the owner in the editor only
   ({ stranky: [draft pages] }; draft posts are taken from zaznamy). The newest first. */
const najdiZminky = (cil, ctx, vlastnik) => {
  if (!cil) return [];
  const id = cil.druh === 'prispevek' ? cil.zaznam.id : cil.stranka.id;
  const slugy = (cil.druh === 'prispevek' ? [cil.zaznam.slug] : [cil.stranka.slug].concat(cil.stranka.aliasy || [])).filter(Boolean).map(s => '/' + String(s).toLowerCase());
  // a cheap look first, only then the text is taken apart
  const muze = s => { if (!s) return false; if (s.indexOf(id) !== -1) return true; const l = s.toLowerCase(); return slugy.some(x => l.indexOf(x) !== -1); };
  const v = [];
  (ctx.zaznamy || []).forEach(e => {
    if (!e || e.deleted || e.purged || (e.koncept && !vlastnik) || (cil.druh === 'prispevek' && e.id === id) || !muze(e.notes)) return;
    const veta = zminkaVHtml(e.notes, cil.klic, ctx);
    if (veta !== null) v.push({ klic: 'p:' + e.id, nazev: nazevZaznamu(e), veta: veta, koncept: !!e.koncept, kdy: String(e.date || ''), cil: cilPrispevku(e) });
  });
  (ctx.stranky || []).concat(vlastnik && ctx.koncepty || []).forEach(s => {
    if (!s || s.odkaz || (cil.druh !== 'prispevek' && s.id === id) || !muze(s.html)) return;
    const veta = zminkaVHtml(s.html, cil.klic, ctx);
    if (veta !== null) v.push({ klic: 's:' + s.id, nazev: s.nazev, veta: veta, koncept: s.stav === 'koncept', kdy: s.updatedAt ? toKey(new Date(s.updatedAt)) : '', cil: cilStranky(s) });
  });
  (ctx.stranky || []).filter(s => s.log).forEach(s => ((ctx.zapisy || {})[s.id] || []).forEach(z => {
    const o = (z.odkazy || []).find(x => { const c = jeOdkazVen(x.u) && !mistoVDeniku(x.u) ? null : cilOdkazu('', x.u.charAt(0) === '#' ? adresaDeniku('/') + x.u : x.u.charAt(0) === '/' ? adresaDeniku(x.u) : x.u, ctx); return !!c && c.klic === cil.klic; });
    if (!o) return;
    const od = z.text.indexOf(o.t);
    v.push({ klic: 'z:' + s.id + '/' + z.id, nazev: s.nazev + ', ' + nadpisDne(z.den), veta: od === -1 ? '' : vetaKolem(z.text, od, od + o.t.length), koncept: false, kdy: z.den, cil: cilStranky(s, z.id) });
  }));
  return v.sort((a, b) => a.kdy > b.kdy ? -1 : a.kdy < b.kdy ? 1 : 0);
};
function Zminky({ zminky, onCil, trida = '' }) {
  const [vse, setVse] = useState(false);
  const h = React.createElement;
  if (!zminky || !zminky.length) return null;
  const videt = vse ? zminky : zminky.slice(0, ZMINEK_NAJEDNOU);
  // one quiet row of names; the sentence around the link shows when the pointer rests on a name
  return h("p", { className: "zminky" + (trida ? " " + trida : "") },
    h("span", { className: "zminky-nadpis" }, T("Zmíněno v")), ' ',
    videt.map((z, i) => h(React.Fragment, { key: z.klic }, i > 0 && h("span", { className: "zminky-tecka", "aria-hidden": "true" }, " · "),
      h("span", { className: "zminka" },
        h("a", { href: adresaCile(z.cil), title: z.veta || undefined, onClick: e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button || !onCil) return; e.preventDefault(); onCil(z.cil); } }, z.nazev),
        z.koncept && h("span", { className: "zminka-koncept" }, " ", T("koncept"))))),
    !vse && zminky.length > ZMINEK_NAJEDNOU && h(React.Fragment, null, h("span", { className: "zminky-tecka", "aria-hidden": "true" }, " · "), h("button", { type: "button", className: "zminky-vse", onClick: () => setVse(true) }, T("Ukázat všechno"))));
}
// Before a post goes to the trash or back to drafts: from where a link leads here.
const vetaVarovani = zminky => {
  const j = zminky.filter(z => !z.koncept).map(z => z.nazev);
  if (!j.length) return '';
  if (j.length === 1) return T('Vede sem odkaz z „{a}“. Změní se v obyčejný text.').replace('{a}', j[0]);
  if (j.length === 2) return T('Vedou sem odkazy z „{a}“ a „{b}“. Změní se v obyčejný text.').replace('{a}', j[0]).replace('{b}', j[1]);
  return T('Vedou sem odkazy z „{a}“, „{b}“ a dalších míst. Změní se v obyčejný text.').replace('{a}', j[0]).replace('{b}', j[1]);
};
function VarovaniOdkazu({ veta, ano, onAno, onNe }) {
  const h = React.createElement;
  return h("p", { className: "jrn-uloz-stav odk-varovani", role: "alert" }, veta, ' ',
    h("button", { type: "button", onClick: onAno }, ano), ' ',
    h("button", { type: "button", onClick: onNe }, T("Zrušit")));
}

/* A note of the Log moved to another day gets another id, and a deleted note frees its own for a new one.
   Links to it are rewritten (nove = the new id) or become plain words (nove = ''). Returns null when nothing changed. */
const prepisOdkazyNaZapis = (html, log, stare, nove, ctx) => {
  if (!html || html.indexOf(stare) === -1) return null;
  const d = rozeberHtml(html), klic = 'z:' + log.id + '/' + stare;
  let zmena = false;
  Array.from(d.querySelectorAll('a')).forEach(a => {
    const c = cilOdkazu(a.getAttribute('data-jid') || '', a.getAttribute('href') || '', ctx);
    if (!c || c.klic !== klic) return;
    zmena = true;
    if (!nove) { a.replaceWith(...Array.from(a.childNodes)); return; }
    const n = cilStranky(log, nove);
    if (a.hasAttribute('data-jid')) a.setAttribute('data-jid', jidCile(n));
    a.setAttribute('href', location.origin + adresaCile(n));
  });
  return zmena ? d.innerHTML : null;
};

/* me786: notes that moved to another Log. kam(target) returns the new target of a link, or null when it stays. */
const prepisPresunuteOdkazy = (html, kam, ctx) => {
  if (!html || !/<a\b/i.test(html)) return null;
  const d = rozeberHtml(html);
  let zmena = false;
  Array.from(d.querySelectorAll('a')).forEach(a => {
    const c = cilOdkazu(a.getAttribute('data-jid') || '', a.getAttribute('href') || '', ctx);
    const n = c && !c.chybi && c.stranka ? kam(c) : null;
    if (!n) return;
    zmena = true;
    if (a.hasAttribute('data-jid')) a.setAttribute('data-jid', jidCile(n));
    a.setAttribute('href', location.origin + adresaCile(n));
  });
  return zmena ? d.innerHTML : null;
};

/* ---------- "/" : the list ---------- */
// Same length as the input, so a place found in the plain text is the same place in the original.
const bezHacku = s => Array.from({ length: s.length }, (_, i) => { const c = s.charAt(i); return (c.normalize('NFD').charAt(0) || c).toLowerCase().charAt(0) || c; }).join('');
const _textyPolozek = new WeakMap(); // object -> its plain text; posts and pages are replaced, never changed in place
const textPolozky = (o, html) => {
  let t = _textyPolozek.get(o);
  if (!t) { const s = String(html === null ? o.text || '' : textSRadky(rozeberHtml(html))).normalize('NFC').replace(/\s+/g, ' ').trim(); t = { text: s, hledat: bezHacku(s) }; _textyPolozek.set(o, t); }
  return t;
};
const mesicPolozky = (den, sDnem) => {
  try { return new Date(den + 'T12:00:00').toLocaleDateString(jazykAktualni() === 'en' ? 'en-GB' : 'cs-CZ', sDnem ? { day: 'numeric', month: 'short', year: 'numeric' } : { month: 'short', year: 'numeric' }); } catch (e) { return ''; }
};
/* Everything a link can lead to: published pages in the order they come (the menu first), then posts and notes, the newest first.
   bez = the key of the text being written; zapisyVen = notes of the Log are left out (a note cannot link to a note). */
const polozkyLomitka = (ctx, bez, zapisyVen) => {
  const str = (ctx.stranky || []).filter(s => s && s.slug && !s.odkaz).map(s => ({
    klic: 's:' + s.id, cil: cilStranky(s), nazev: String(s.nazev || s.slug), popis: T("stránka"), jeStranka: true, zdroj: s, html: s.log || s.now || s.links || s.me ? '' : s.html || ''
  }));
  // groups of Now and Links and tabs of the Log: only when searched for, so the list after a bare "/" stays short
  const casti = [];
  if (!zapisyVen) (ctx.stranky || []).filter(s => s && s.slug && !s.odkaz).forEach(s => castiStranky(s).forEach(c => casti.push({
    klic: 's:' + s.id + '#' + c, cil: Object.assign(cilStranky(s), { cast: c }), nazev: c, popis: String(s.nazev || s.slug), jenHledani: true, zdroj: {}, html: ''
  })));
  const p = (ctx.zaznamy || []).filter(jeVerejnyPrispevek).map(e => ({ klic: 'p:' + e.id, cil: cilPrispevku(e), nazev: String(e.title || '').trim(), popis: T("příspěvek") + ', ' + mesicPolozky(e.date), kdy: String(e.date || ''), poradi: e.createdAt || 0, zdroj: e, html: e.notes || '' }));
  const z = [];
  if (!zapisyVen) (ctx.stranky || []).filter(s => s.log).forEach(s => ((ctx.zapisy || {})[s.id] || []).forEach(x => z.push({
    klic: 'z:' + s.id + '/' + x.id, cil: cilStranky(s, x.id), nazev: '', popis: s.nazev + ', ' + mesicPolozky(x.den, true), kdy: x.den, poradi: poradiZmeny(x), zdroj: x, html: null
  })));
  return str.concat(casti, p.concat(z).sort((a, b) => a.kdy > b.kdy ? -1 : a.kdy < b.kdy ? 1 : b.poradi - a.poradi)).filter(x => x.klic !== bez);
};
const jmenoPolozky = x => x.nazev || slovaZaznamu(textPolozky(x.zdroj, x.html).text, 60) || x.popis;
const hledejPolozky = (polozky, dotaz) => {
  const q = bezHacku(String(dotaz || '').normalize('NFC').replace(/\s+/g, ' ').trim());
  if (!q) {
    const s = polozky.filter(x => x.jeStranka), n = polozky.filter(x => !x.jeStranka && !x.jenHledani && jmenoPolozky(x) !== x.popis).slice(0, LOMITKO_NOVYCH);
    return s.slice(0, 8).concat(n).map(x => ({ x: x }));
  }
  const slova = q.split(' '), nalez = [];
  polozky.forEach(x => {
    const n = bezHacku(x.nazev.normalize('NFC'));
    if (n && slova.every(s => n.indexOf(s) !== -1)) { nalez.push({ x: x, vaha: n.indexOf(q) === 0 ? 0 : (' ' + n).indexOf(' ' + slova[0]) !== -1 ? 1 : 2 }); return; }
    if (q.length < 3) return;
    const t = textPolozky(x.zdroj, x.html);
    if (!slova.every(s => t.hledat.indexOf(s) !== -1 || n.indexOf(s) !== -1)) return;
    let od = t.hledat.indexOf(q), delka = q.length;
    if (od === -1) { const s = slova.filter(w => t.hledat.indexOf(w) !== -1).sort((a, b) => b.length - a.length)[0]; if (!s) return; od = t.hledat.indexOf(s); delka = s.length; }
    nalez.push({ x: x, vaha: 3, od: od, delka: delka });
  });
  return nalez.map((v, i) => ({ v: v, i: i })).sort((a, b) => a.v.vaha - b.v.vaha || a.i - b.i).slice(0, LOMITKO_VYSLEDKU).map(o => {
    const v = o.v, r = { x: v.x };
    // the piece of text is shown only when the name alone would not explain the match
    if (v.vaha === 3 && (v.x.nazev || v.od + v.delka > jmenoPolozky(v.x).length)) {
      const t = textPolozky(v.x.zdroj, v.x.html).text;
      let zac = v.od > 28 ? t.indexOf(' ', v.od - 28) + 1 : 0;
      if (zac > v.od || (v.od > 28 && zac === 0)) zac = v.od;
      r.kus = [(zac ? '…' : '') + t.slice(zac, v.od), t.slice(v.od, v.od + v.delka), t.slice(v.od + v.delka, v.od + v.delka + 90)];
    }
    return r;
  });
};
function SeznamLomitka({ vysledky, vybrany, onVybrany, onVyber }) {
  const h = React.createElement;
  return h("div", { role: "listbox", id: "lom-seznam", "aria-label": T("Odkaz na něco v deníku") }, vysledky.map((r, j) => h("div", {
    key: r.x.klic, role: "option", id: 'lom-' + j, className: "lom-radek", "aria-selected": j === vybrany ? "true" : "false",
    onMouseMove: () => { if (j !== vybrany) onVybrany(j); }, onMouseDown: e => e.preventDefault(), onClick: () => onVyber(r.x)
  }, h("div", { className: "lom-hlava" }, h("span", { className: "lom-nazev" }, jmenoPolozky(r.x)), h("span", { className: "lom-popis" }, r.x.popis)),
    r.kus && h("div", { className: "lom-kus" }, r.kus[0], h("b", null, r.kus[1]), r.kus[2]))));
}

// Is the slash at the start of a line or after a space? (24/7, and/or and addresses must stay alone)
const znakPred = (uzel, ed) => {
  let n = uzel;
  while (n && n !== ed) {
    const p = n.previousSibling;
    if (p) {
      if (p.nodeType === 1 && (p.tagName === 'BR' || BLOK_TEXTU.test(p.tagName))) return '';
      const t = p.textContent || '';
      if (t) return t.charAt(t.length - 1);
      n = p; continue;
    }
    n = n.parentNode;
    if (!n || n === ed || (n.nodeType === 1 && BLOK_TEXTU.test(n.tagName))) return '';
  }
  return '';
};
const LOMITKO_RE = /(^|[\s\u00a0(])\/([^\/\n]{0,40})$/;
const lomitkoUKurzoru = ed => {
  const s = window.getSelection ? window.getSelection() : null;
  if (!ed || !s || !s.rangeCount || !s.isCollapsed) return null;
  const n = s.anchorNode;
  if (!n || n.nodeType !== 3 || !ed.contains(n) || (n.parentNode.closest && n.parentNode.closest('a, pre, code, [contenteditable="false"]'))) return null;
  const pred = n.data.slice(0, s.anchorOffset), m = LOMITKO_RE.exec(pred);
  if (!m || /^[\s\u00a0]/.test(m[2])) return null;
  const zac = pred.length - m[2].length - 1;
  if (zac === 0 && /[^\s\u00a0(]/.test(znakPred(n, ed))) return null;
  return { uzel: n, zac: zac, kon: s.anchorOffset, q: m[2].replace(/\u00a0/g, ' ') };
};

/* The list in the editor of a post or a page. editor() gives the text field, polozky() all targets, zmena() saves,
   ovladac.current() is what the "/" button of the toolbar on a phone does. */
function OdkazDovnitr({ editor, polozky, onOtevreno = null, zmena = null, ovladac = null }) {
  const h = React.createElement;
  const [m, setMs] = useState(null);           // { slova, q, vysledky, misto, naKonci, obrysy }
  const [i, setI] = useState(0);
  const mRef = useRef(null), iRef = useRef(0); iRef.current = i;
  const rozsah = useRef(null);                 // words waiting for a link
  const zavreno = useRef(null);                // a slash closed with Esc stays a slash
  const pole = useRef(null);
  const data = useRef(null); data.current = { polozky, zmena, onOtevreno };
  const setM = v => { mRef.current = v; setMs(v); };
  const zavri = () => { rozsah.current = null; if (mRef.current) setM(null); };
  const mistoPro = r => {
    const vv = window.visualViewport, dole = vv ? vv.offsetTop + vv.height : window.innerHeight, sirka = vv ? vv.width : window.innerWidth;
    const w = Math.min(400, sirka - 24), pod = dole - r.bottom - 16, nad = r.top - 72;
    const nahore = pod < 200 && nad > pod;
    const ed = editor(), kraj = ed && sirka > 859 ? Math.min(ed.getBoundingClientRect().right, sirka - 12) : sirka - 12; // stays on the sheet
    return Object.assign({ left: Math.round(Math.max(12, Math.min(r.left - 10, kraj - w))), width: w, maxHeight: Math.max(120, Math.min(380, nahore ? nad : pod)) },
      nahore ? { bottom: Math.round(window.innerHeight - r.top + 8) } : { top: Math.round(r.bottom + 8) });
  };
  const obdelnik = (uzel, a, b) => { const r = document.createRange(); r.setStart(uzel, a); r.setEnd(uzel, b); return r.getBoundingClientRect ? r.getBoundingClientRect() : { left: 0, right: 0, top: 0, bottom: 0, height: 0 }; };
  const podivej = () => {
    if (rozsah.current) return;
    const l = lomitkoUKurzoru(editor());
    if (!l) { zavreno.current = null; zavri(); return; }
    const z = zavreno.current;
    if (z && z.uzel === l.uzel && z.zac === l.zac) { zavri(); return; }
    if (!mRef.current && data.current.onOtevreno) data.current.onOtevreno();
    const v = hledejPolozky(data.current.polozky(), l.q);
    if (!v.length) { zavri(); return; }
    const r = obdelnik(l.uzel, l.zac, l.zac + 1);
    if (!mRef.current || mRef.current.q !== l.q) setI(0);
    const konec = !l.q && !/\S/.test(l.uzel.data.slice(l.kon).replace(/[\u00a0\u200b]/g, '')) && (!l.uzel.nextSibling || l.uzel.nextSibling.nodeName === 'BR');
    setM({ slova: false, q: l.q, vysledky: v, misto: mistoPro(r), napoveda: konec ? { left: r.right + 3, top: r.top, lineHeight: r.height + 'px' } : null });
  };
  const obrysySlov = () => rozsah.current && rozsah.current.getClientRects ? Array.from(rozsah.current.getClientRects()).map(r => ({ left: r.left, top: r.top, width: r.width, height: r.height })) : [];
  // Selected words: they stay, the list searches from its own small field.
  const zeSlov = () => {
    const ed = editor(), s = window.getSelection();
    if (!ed || !s || !s.rangeCount || s.isCollapsed) return false;
    const r = s.getRangeAt(0).cloneRange();
    if (!ed.contains(r.commonAncestorContainer) || !r.toString().trim() || r.toString().length > 200) return false;
    const blok = n => { n = n.nodeType === 1 ? n : n.parentNode; while (n && n !== ed && !BLOK_TEXTU.test(n.tagName)) n = n.parentNode; return n; };
    if (blok(r.startContainer) !== blok(r.endContainer) || r.cloneContents().querySelector('div, p, li, br, img, .linkcard, .ytembed')) return false;
    if (data.current.onOtevreno) data.current.onOtevreno();
    rozsah.current = r;
    const q = r.toString().replace(/\s+/g, ' ').trim(), p = data.current.polozky();
    let v = hledejPolozky(p, q); if (!v.length) v = hledejPolozky(p, '');
    if (!v.length) { rozsah.current = null; return false; }
    setI(0);
    setM({ slova: true, q: '', vysledky: v, misto: mistoPro(r.getBoundingClientRect ? r.getBoundingClientRect() : { left: 0, top: 0, bottom: 0 }), obrysy: obrysySlov() });
    setTimeout(() => { if (pole.current) pole.current.focus({ preventScroll: true }); }, 0);
    return true;
  };
  const hledejSlova = q => { const v = hledejPolozky(data.current.polozky(), q); setI(0); setM(Object.assign({}, mRef.current, { q: q, vysledky: v })); };
  const kurzorZa = (uzel, posun) => {
    const ed = editor(), s = window.getSelection(), r = document.createRange();
    r.setStart(uzel, posun); r.collapse(true);
    if (ed) ed.focus({ preventScroll: true });
    s.removeAllRanges(); s.addRange(r);
  };
  const zpetNaSlova = () => {
    const r = rozsah.current, ed = editor();
    zavri();
    if (!r || !ed) return;
    ed.focus({ preventScroll: true });
    const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
  };
  const vyber = x => {
    const ed = editor(), stav = mRef.current;
    if (!ed || !stav || !x) return;
    const a = document.createElement('a');
    a.className = 'jlink';
    a.setAttribute('data-jid', jidCile(x.cil));
    a.setAttribute('href', location.origin + adresaCile(x.cil));
    let r;
    if (stav.slova) {
      r = rozsah.current;
      if (!r || !ed.contains(r.commonAncestorContainer)) { zavri(); return; }
      // the spaces around the words stay outside the link
      const t = r.toString(), pred = (/^[\s\u00a0]+/.exec(t) || [''])[0].length, po = (/[\s\u00a0]+$/.exec(t) || [''])[0].length;
      if (pred && r.startContainer.nodeType === 3 && r.startContainer.length - r.startOffset >= pred) r.setStart(r.startContainer, r.startOffset + pred);
      if (po && r.endContainer.nodeType === 3 && r.endOffset >= po) r.setEnd(r.endContainer, r.endOffset - po);
      const obsah = r.extractContents();
      obsah.querySelectorAll('a').forEach(o => o.replaceWith(...Array.from(o.childNodes)));
      a.appendChild(obsah);
      // words inside another link: the old link is split around the new one
      const venku = r.startContainer.nodeType === 1 ? r.startContainer.closest('a') : r.startContainer.parentNode.closest('a');
      r.insertNode(a);
      if (venku && ed.contains(venku)) {
        const zbytek = document.createRange(); zbytek.setStartAfter(a); zbytek.setEndAfter(venku.lastChild);
        const druhy = venku.cloneNode(false); druhy.appendChild(zbytek.extractContents());
        venku.after(a); if (druhy.textContent) a.after(druhy); if (!venku.textContent) venku.remove();
      }
    } else {
      const l = lomitkoUKurzoru(ed);
      if (!l) { zavri(); return; }
      a.textContent = jmenoPolozky(x);
      r = document.createRange(); r.setStart(l.uzel, l.zac); r.setEnd(l.uzel, l.kon); r.deleteContents(); r.insertNode(a);
    }
    let dal = a.nextSibling;
    if (dal && dal.nodeType === 3 && !dal.data) { const x2 = dal; dal = dal.nextSibling; x2.remove(); }
    if (stav.slova) { zavri(); const za = document.createRange(); za.setStartAfter(a); kurzorZa(za.startContainer, za.startOffset); }
    else {
      // one space after the link, unless the text goes on by itself
      let m2;
      if (dal && dal.nodeType === 3 && /^[\s\u00a0.,;:!?)]/.test(dal.data)) m2 = dal;
      else { m2 = document.createTextNode('\u00a0'); a.after(m2); }
      zavri();
      kurzorZa(m2, /^[\s\u00a0]/.test(m2.data) ? 1 : 0);
    }
    if (data.current.zmena) data.current.zmena();
  };
  const klavesa = e => {
    const st = mRef.current;
    if (!st) return;
    const n = st.vysledky.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (n) setI((iRef.current + (e.key === 'ArrowDown' ? 1 : -1) + n) % n); }
    else if (e.key === 'Enter' || e.key === 'Tab') { if (e.isComposing) return; if (n) vyber(st.vysledky[iRef.current].x); }
    else if (e.key === 'Escape') { if (st.slova) zpetNaSlova(); else { const l = lomitkoUKurzoru(editor()); zavreno.current = l; zavri(); } }
    else return;
    e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
  };
  useEffect(() => {
    const vstup = e => { const ed = editor(); if (ed && ed.contains(e.target)) podivej(); };
    const pred = e => { const ed = editor(); if (e.inputType === 'insertText' && e.data === '/' && ed && ed.contains(e.target) && zeSlov()) e.preventDefault(); };
    const klav = e => { const ed = editor(); if (mRef.current && !mRef.current.slova && ed && ed.contains(e.target)) klavesa(e); };
    const vyb = () => { if (mRef.current && !mRef.current.slova) podivej(); };
    const pohyb = e => {
      if (!mRef.current || (e && e.target && e.target.closest && e.target.closest('.lom'))) return;
      if (rozsah.current) setM(Object.assign({}, mRef.current, { misto: mistoPro(rozsah.current.getBoundingClientRect()), obrysy: obrysySlov() })); else podivej();
    };
    const ven = e => { if (mRef.current && !(e.target.closest && e.target.closest('.lom'))) { const ed = editor(); if (mRef.current.slova || !ed || !ed.contains(e.target)) zavri(); } };
    const vv = window.visualViewport;
    document.addEventListener('input', vstup, true);
    document.addEventListener('beforeinput', pred, true);
    document.addEventListener('keydown', klav, true);
    document.addEventListener('selectionchange', vyb);
    document.addEventListener('pointerdown', ven, true);
    window.addEventListener('scroll', pohyb, true);
    window.addEventListener('resize', pohyb);
    if (vv) vv.addEventListener('resize', pohyb);
    return () => {
      document.removeEventListener('input', vstup, true);
      document.removeEventListener('beforeinput', pred, true);
      document.removeEventListener('keydown', klav, true);
      document.removeEventListener('selectionchange', vyb);
      document.removeEventListener('pointerdown', ven, true);
      window.removeEventListener('scroll', pohyb, true);
      window.removeEventListener('resize', pohyb);
      if (vv) vv.removeEventListener('resize', pohyb);
    };
  }, []);
  // notes of the Log arrive a moment after the list opens
  const pocet = m ? polozky().length : 0;
  useEffect(() => { if (mRef.current && !mRef.current.slova) podivej(); }, [pocet]);
  if (ovladac) ovladac.current = () => {
    const ed = editor(); if (!ed) return;
    if (mRef.current) { zavri(); return; }
    if (zeSlov()) return;
    const s = window.getSelection();
    if (!s.rangeCount || !ed.contains(s.anchorNode)) { ed.focus(); const r = document.createRange(); r.selectNodeContents(ed.lastElementChild || ed); r.collapse(false); s.removeAllRanges(); s.addRange(r); }
    const n = s.anchorNode, o = s.anchorOffset;
    const zn = n && n.nodeType === 3 ? (o ? n.data.charAt(o - 1) : znakPred(n, ed)) : n && n.childNodes[o - 1] ? (/^(BR|DIV|P|UL|OL)$/.test(n.childNodes[o - 1].nodeName) ? '' : (n.childNodes[o - 1].textContent || '').slice(-1)) : '';
    zavreno.current = null;
    document.execCommand('insertText', false, (/[^\s\u00a0(]/.test(zn) ? ' ' : '') + '/');
  };
  if (!m || typeof ReactDOM === 'undefined' || !ReactDOM.createPortal) return null;
  return ReactDOM.createPortal(h(React.Fragment, null,
    m.obrysy && m.obrysy.map((o, j) => h("span", { key: 'o' + j, className: "lom-slova", style: o })),
    m.napoveda && h("span", { className: "lom-napoveda", style: m.napoveda, "aria-hidden": "true" }, T("Piš a hledej v deníku")),
    h("div", { className: "lom", style: m.misto },
      m.slova && h("input", { ref: pole, type: "text", className: "lom-pole", value: m.q, autoComplete: "off", autoCapitalize: "none", spellCheck: false, placeholder: T("Piš a hledej v deníku"), "aria-label": T("Odkaz na něco v deníku"),
        onChange: e => hledejSlova(e.target.value), onKeyDown: klavesa }),
      h(SeznamLomitka, { vysledky: m.vysledky, vybrany: i, onVybrany: setI, onVyber: vyber }))), document.body);
}
// The button on a phone, where the slash hides on the second page of the keyboard.
const TlacitkoLomitko = ({ ovladac }) => React.createElement("button", { type: "button", className: "tl-lomitko w-9 h-8 rounded-md flex items-center justify-center text-[16px] text-ink/70 hover:bg-hover hover:text-ink",
  onMouseDown: e => e.preventDefault(), onClick: () => ovladac.current && ovladac.current(), title: T("Odkaz na něco v deníku"), "aria-label": T("Odkaz na něco v deníku") }, "/");

/* The same in the field of a Log note (plain text, so the list stands under the field).
   Returns { klavesa(e): true when handled, zmena(text, cursor), seznam }. */
const useLomitkoVPoli = ({ polozky, plno, onVyber }) => {
  const [m, setM] = useState(null); // { zac, kon, vysledky }
  const [i, setI] = useState(0);
  const zavreno = useRef(-1);
  const najdi = (text, kurzor) => {
    const k = LOMITKO_RE.exec(String(text).slice(0, kurzor));
    if (!k || /^\s/.test(k[2]) || plno) { zavreno.current = -1; setM(null); return; }
    const zac = kurzor - k[2].length - 1;
    if (zavreno.current === zac) return;
    const v = hledejPolozky(polozky(), k[2]);
    setI(0); setM(v.length ? { zac: zac, kon: kurzor, vysledky: v } : null);
  };
  const vyber = x => { if (!m) return; const s = m; setM(null); onVyber(s.zac, s.kon, jmenoPolozky(x), x.cil.druh === 'prispevek' && !x.cil.zaznam.slug ? '#journal/' + x.cil.zaznam.id : '/' + (x.cil.zaznam ? x.cil.zaznam.slug : x.cil.stranka.slug)); };
  const klavesa = e => {
    if (!m || e.metaKey || e.ctrlKey) return false;
    const n = m.vysledky.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') setI((i + (e.key === 'ArrowDown' ? 1 : -1) + n) % n);
    else if (e.key === 'Enter' || e.key === 'Tab') vyber(m.vysledky[i].x);
    else if (e.key === 'Escape') { zavreno.current = m.zac; setM(null); }
    else return false;
    e.preventDefault(); e.stopPropagation();
    return true;
  };
  return { klavesa: klavesa, zmena: najdi, zavri: () => setM(null), seznam: m && React.createElement("div", { className: "lom lom-v-poli" }, React.createElement(SeznamLomitka, { vysledky: m.vysledky, vybrany: i, onVybrany: setI, onVyber: vyber })) };
};
