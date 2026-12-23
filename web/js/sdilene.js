/* ============================================================
   nothings.me – společný výřez z deníků

   Používá ho úvodní stránka (pár karet) a stránka /journals (víc karet
   a seznam deníků). Nic nezapisuje a nikoho nepřihlašuje.

   Odkud se bere:
   1) deníky na nothings.me, jejichž majitel to dovolil přepínačem
      v nastavení (kolekce sdilene),
   2) nothings.cz: autorův vlastní deník v jiném projektu Firebase
      (config.js, blok ukazkaJinde). Do výřezu patří vždycky.

   Poznámka záznamu je uložená jako HTML. Do stránky se nevkládá, jen se
   z ní v odděleném dokumentu vytáhne první fotka a čistý text.
   ============================================================ */
(function () {
  var NAST = window.NOTHINGS_CONFIG || {};
  var JINDE = NAST.ukazkaJinde || null;
  var BARVY = { blue: '#e2e8ec', red: '#f0dccf', green: '#dde6cf', yellow: '#f3e6c4' };
  var TVAR = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;
  // me86: deník s ostrou vlastní doménou se odkazuje tou doménou (js/domeny.js)
  var hostDeniku = function (j) { return typeof window.nothingsHostDeniku === 'function' ? window.nothingsHostDeniku(j) : j + '.nothings.me'; };

  // me418: písma z editoru deníku (výběr Písmo: Nadpisové, Patkové, Bezpatkové, Úzké, Mono).
  // Karta ve feedu ukáže text stejným písmem jako deník. Jiné písmo než z tohohle seznamu se nepřevezme.
  var PISMA = {
    'fraunces': "'Fraunces', 'Spectral', Georgia, serif",   // me504: Nadpisové (dřív Instrument Serif)
    'instrument serif': "'Instrument Serif', 'Spectral', Georgia, serif",
    'spectral': "'Spectral', Georgia, serif",
    'schibsted grotesk': "'Schibsted Grotesk', system-ui, sans-serif",
    'saira condensed': "'Saira Condensed', 'Satoshi', sans-serif",
    'space mono': "'Space Mono', ui-monospace, monospace",
    'courier prime': "'Courier Prime', 'Courier New', monospace"
  };
  // Úvodní stránka má v sobě jen Spectral, Courier Prime a Satoshi (vlozit-uvod.js). Ostatní písma
  // se dotáhnou z fonts.css, až je nějaká karta opravdu potřebuje. Verze musí sedět s features.html (journals.html má písma v sobě od me720).
  var PISMA_CSS = '/fonts/fonts.css?v=20261130me505';
  function pismo(el) {
    var f = el.getAttribute('face') || (el.style && el.style.fontFamily) || '';
    f = String(f).split(',')[0].replace(/["']/g, '').trim().toLowerCase();
    if (!f) return null;
    return PISMA.hasOwnProperty(f) ? f : '';   // jiné písmo (i Satoshi) = výchozí písmo karty
  }
  // Kusy textu se stejným písmem, tučností a kurzívou: [{ t, f, b, i }]. Mezery a řádky
  // se skládají stejně jako čistý text (r.text), takže spojené kusy dají přesně r.text.
  function kusyZ(koren) {
    var kusy = [], posl = '';
    function pridej(ch, st) {
      if (ch === ' ' && (!posl || posl === ' ' || posl === '\n')) return;
      if (ch === '\n') {
        if (posl === ' ') {
          var k0 = kusy[kusy.length - 1]; k0.t = k0.t.slice(0, -1); if (!k0.t) kusy.pop();
          posl = kusy.length ? kusy[kusy.length - 1].t.slice(-1) : '';
        }
        if (!posl || posl === '\n') return;
      }
      var k = kusy[kusy.length - 1];
      if (k && k.f === st.f && k.b === st.b && k.i === st.i && !!k.g === !!st.g) k.t += ch;
      else kusy.push(st.g ? { t: ch, f: st.f, b: st.b, i: st.i, g: true } : { t: ch, f: st.f, b: st.b, i: st.i });
      posl = ch;
    }
    (function projdi(n, st) {
      if (n.nodeType === 3) { String(n.nodeValue || '').replace(/[^\S\n]+/g, ' ').split('').forEach(function (ch) { pridej(ch, st); }); return; }
      if (n.nodeType !== 1) return;
      var tag = n.tagName, css = n.style || {}, f = pismo(n), w = String(css.fontWeight || ''), it = String(css.fontStyle || '');
      var cislo = parseInt(w, 10);
      var s = {
        f: f === null ? st.f : f,
        b: tag === 'B' || tag === 'STRONG' || w === 'bold' || cislo >= 600 ? true : (w === 'normal' || cislo < 600 ? false : st.b),
        i: tag === 'I' || tag === 'EM' || it === 'italic' ? true : (it === 'normal' ? false : st.i),
        // me472: ghost (světlejší text) z editoru
        g: /^(rgb\(203,191,168\)|#cbbfa8)$/i.test(String(css.color || n.getAttribute('color') || '').replace(/\s+/g, '')) ? true : (css.color ? false : st.g)
      };
      for (var c = n.firstChild; c; c = c.nextSibling) projdi(c, s);
    })(koren, { f: '', b: false, i: false, g: false });
    while (kusy.length) {
      var z = kusy[kusy.length - 1]; z.t = z.t.replace(/\s+$/, '');
      if (z.t) break; kusy.pop();
    }
    return kusy;
  }

  function rozeber(html) {
    var d = new DOMParser().parseFromString(String(html || ''), 'text/html');
    var img = d.querySelector('img[src]');
    var src = img ? img.getAttribute('src') : '';
    // me586: adresa článku u karty odkazu (kvůli náhradě loga snímkem stránky)
    var lc = d.querySelector('a.linkcard[href]');
    var odkaz = lc && img && lc.contains(img) ? lc.getAttribute('href') : '';
    // me610: popis článku z karty odkazu (jako v deníku pod nadpisem), než se karta níž vyhodí
    var lcPopis = lc && lc.querySelector('.lc-desc');
    var popis = lcPopis ? String(lcPopis.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 300) : '';
    // me409: náhled videa z YouTube. Velký (maxresdefault) u řady videí chybí a karta by zmizela.
    src = src.replace(/^(https:\/\/i\.ytimg\.com\/vi\/[^\/]+\/)maxresdefault\.jpg$/, '$1hqdefault.jpg');
    d.querySelectorAll('.linkcard, .ytembed, .rte-gallery, .mapembed, img, video, iframe, script, style')
      .forEach(function (n) { n.remove(); });
    // me411: odstavce zůstanou na samostatných řádcích jako v deníku (dřív se slily: „zapletl.Šel jsem“)
    d.querySelectorAll('br').forEach(function (n) { n.replaceWith('\n'); });
    d.querySelectorAll('p, div, li, h1, h2, h3, h4, blockquote').forEach(function (n) { n.appendChild(d.createTextNode('\n')); });
    var text = (d.body.textContent || '').replace(/[^\S\n]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n+/g, '\n').trim();
    var kusy = kusyZ(d.body);
    // Pojistka: kdyby se kusy rozešly s čistým textem, karta zůstane u čistého textu.
    if (kusy.map(function (k) { return k.t; }).join('') !== text) kusy = [{ t: text, f: '', b: false, i: false }];
    return { src: src, text: text, kusy: kusy, odkaz: /^https?:\/\//i.test(odkaz) ? odkaz : '', popis: popis };
  }

  // Jen prvních max znaků textu.
  function zkrat(kusy, max) {
    var v = [], zbyva = max;
    for (var n = 0; n < kusy.length && zbyva > 0; n++) {
      var t = kusy[n].t.slice(0, zbyva); zbyva -= t.length;
      v.push({ t: t, f: kusy[n].f, b: kusy[n].b, i: kusy[n].i, g: kusy[n].g });
    }
    return v;
  }
  var dotazenaPisma = false;
  function dotahniPisma(rodiny) {
    if (dotazenaPisma || !rodiny.length || typeof document === 'undefined' || !document.fonts || !document.fonts.forEach) return;
    var mam = {};
    try { document.fonts.forEach(function (ff) { mam[String(ff.family || '').replace(/["']/g, '').toLowerCase()] = true; }); } catch (x) { return; }
    if (rodiny.every(function (r) { return mam[r]; })) return;
    dotazenaPisma = true;
    var l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = PISMA_CSS;
    document.head.appendChild(l);
  }
  // Text karty: kusy s vlastním písmem jako <span> (jen textContent a styl ze seznamu PISMA, žádné HTML z poznámky).
  function vyplnText(p, kusy) {
    var rodiny = [];
    kusy.forEach(function (k) {
      if (!k.f && !k.b && !k.i && !k.g) { p.appendChild(document.createTextNode(k.t)); return; }
      var s = document.createElement('span');
      if (k.f && PISMA.hasOwnProperty(k.f)) { s.style.fontFamily = PISMA[k.f]; if (rodiny.indexOf(k.f) < 0) rodiny.push(k.f); }
      if (k.b) s.style.fontWeight = '700';
      if (k.i) s.style.fontStyle = 'italic';
      if (k.g) s.style.color = '#cbbfa8';
      s.textContent = k.t;
      p.appendChild(s);
    });
    dotahniPisma(rodiny);
  }
  function platneKusy(a) {
    return Array.isArray(a) && a.every(function (k) { return k && typeof k.t === 'string'; }) ? a : null;
  }
  function nahled(u, w) {
    if (!/^https?:\/\//i.test(u || '')) return '';
    if (/\/\/s\.wordpress\.com\/mshots\//i.test(u)) return u; // me608: snímek stránky napřímo
    return 'https://wsrv.nl/?url=' + encodeURIComponent(u) + '&w=' + (w || 640) + '&output=webp&q=72&we&maxage=1y';
  }
  // me586: náhled odkazu, který je jen logem webu (og:image hlavní stránky), nahradí snímek
  // stránky, stejně jako v deníku (me584, core.js). Logo: adresa obrázku (logo, favicon, icon),
  // malý obrázek, nebo u hlavní stránky obrázek užší než 1,4:1.
  function snimek(url) { return 'https://s.wordpress.com/mshots/v1/' + encodeURIComponent(url) + '?w=1200&h=675'; }
  function hlavniStranka(url) { try { var u = new URL(url); return /^\/?(?:index\.\w+)?$/i.test(u.pathname) && !u.search; } catch (x) { return false; } }
  function adresaLoga(src) {
    var t = String(src || ''); try { t = decodeURIComponent(t); } catch (x) {}
    t = t.replace(/^https?:\/\/wsrv\.nl\/\?url=/i, '').replace(/[?#&].*$/, '');
    return /(?:^|[\/_.\-])(?:logos?|favicon|(?:apple-)?touch-icon|icons?)(?=[\/_.\-\d]|$)/i.test(t);
  }
  function jeLogo(src, url, w, h) {
    if (!src || /\/mshots\//.test(src)) return false;
    if (adresaLoga(src)) return true;
    if (w && h && w < 300 && h < 300) return true;
    return !!(w && h && url && hlavniStranka(url) && w / h < 1.4);
  }
  function naSnimek(i, url) {
    i.removeAttribute('srcset'); i.removeAttribute('sizes');
    i.src = snimek(url);
  }
  // Dokud se snímek pořizuje, mshots vrací zástupný obrázek jiného tvaru: zkusit znovu.
  // me606: každý pokus s novou adresou (prohlížeč si pamatoval zástupný obrázek), 8 pokusů;
  // potom původní náhled (puvodni), a když není, karta bez obrázku.
  function hlidejSnimek(i, puvodni) {
    if (!/\/mshots\//.test(i.src) || !i.naturalWidth) return;
    if (Math.abs(i.naturalWidth / i.naturalHeight - 16 / 9) < 0.06) return;
    var n = +(i.getAttribute('data-pokus') || 0);
    if (n >= 8) {
      if (puvodni && !/\/mshots\//.test(puvodni)) { i.setAttribute('data-pokus', '99'); i.src = puvodni; }
      else i.style.display = 'none';
      return;
    }
    i.setAttribute('data-pokus', String(n + 1));
    setTimeout(function () { if (i.isConnected) i.src = i.src.replace(/&_r=\w+$/, '') + '&_r=' + Date.now().toString(36) + n; }, n === 0 ? 1000 : 2000 + n * 2000);
  }
  function zamichej(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var x = a[i]; a[i] = a[j]; a[j] = x; }
    return a;
  }
  function data(snap) {
    var v = [];
    snap.forEach(function (d) { var x = d.data() || {}; x.id = x.id || d.id; v.push(x); });
    return v;
  }
  function podleData(a, b) {
    return a.date > b.date ? -1 : a.date < b.date ? 1 : (b.createdAt || 0) - (a.createdAt || 0);
  }
  // Veřejné záznamy, nejnovější napřed. me409: všechny druhy (fotky, odkazy, videa, texty, citáty),
  // dřív jen ty s fotkou. Prázdný záznam (bez fotky, nadpisu i textu) se vynechá.
  function kZobrazeni(zaznamy) {
    return zaznamy.filter(function (e) {
      if (!e || e.page || e.deleted !== false || typeof e.date !== 'string') return false;
      if (e.cover || e.thumb || String(e.title || '').trim()) return true;
      var r = rozeber(e.notes);
      return !!(r.src || r.text);
    }).sort(podleData);
  }

  // Karta. Záznam s _adresa je odkaz do deníku autora a má dole jeho jméno.
  // hned = true: fotka se stahuje okamžitě (karty nahoře), jinak až když se k ní dojde.
  // me281: prednost = true dá fotce fetchpriority high (první karty úvodní zdi)
  function karta(e, hned, prednost) {
    var r = rozeber(e.notes);
    var clanek = e.cover && !e._odkaz ? '' : (r.odkaz || e._odkaz || '');
    var foto = nahled(e.cover || e.thumb || r.src || (e.article && e.article.image) || '');
    var nazev = String(e.title || '').trim();
    // me221: z paměti záložky přijde záznam bez poznámky, text si nese v _text
    var text = r.text || String(e._text || '');
    // me610: u odkazu bez vlastního textu se pod nadpisem ukáže popis článku, jako v deníku
    var popis = text ? '' : (r.popis || String(e._popis || ''));
    // me418: písmo textu jako v deníku (z paměti záložky přijde v _kusy)
    var kusy = r.text ? r.kusy : (platneKusy(e._kusy) && e._kusy.map(function (k) { return k.t; }).join('') === text ? e._kusy : [{ t: text, f: '', b: false, i: false }]);
    // me221: na /journals (karta s odkazem do deníku) se fotka s textem řídí volbou deníku
    // „Text na kartách“ a výjimkou příspěvku, stejně jako v deníku. Od me226 i úvodní zeď.
    // me225: na telefonu fotka nikdy neukazuje nadpis ani text, jen značku (úzká mřížka)
    var mobil = false; try { mobil = window.matchMedia('(max-width: 639px)').matches; } catch (x) {}
    // me226: řídí se volbou deníku i na úvodní zdi (úvod kartám maže _adresa, proto už na ní nezáleží)
    // me435: volba platí i na telefonu, taková karta tam jde přes oba sloupce (k-s-textem, viz rozloz)
    var sTextem = !!(foto && text && e._kartyText);
    // me645: fotka jen s nadpisem (ne odkaz) se řídí stejnou volbou, na počítači i na telefonu
    var jenFoto = !!(foto && !clanek);
    var schovat = jenFoto ? !e._kartyText : mobil;
    if (!foto && !nazev && !text) return null;
    var odkaz = /^https:\/\//.test(e._adresa || '');
    var k = document.createElement(odkaz ? 'a' : 'article');
    k.className = 'k';
    if (odkaz) { k.href = e._adresa; k.className += ' k-odkaz'; }
    if (e.hl && BARVY[e.hl]) k.style.background = BARVY[e.hl];
    if (foto) {
      var i = document.createElement('img');
      // me720: a card with a photo alone is a link, so it needs a name for screen readers
      i.alt = nazev || (odkaz ? (clanek ? 'Link from ' : 'Photo from ') + e._adresa.replace(/^https:\/\//, '').replace(/\/.*$/, '').replace(/\.nothings\.me$/, '') : ''); i.loading = hned ? 'eager' : 'lazy'; i.decoding = 'async';
      if (prednost) i.setAttribute('fetchpriority', 'high');
      // Dokud fotka není stažená, drží karta místo a fotka pak jemně naběhne.
      i.className = 'k-ceka';
      i.addEventListener('load', function () {
        i.className = '';
        if (!clanek) return;
        if (/\/mshots\//.test(i.src)) hlidejSnimek(i, foto);
        else if (i.getAttribute('data-pokus') !== '99' && jeLogo(zdroj, clanek, i.naturalWidth, i.naturalHeight)) naSnimek(i, clanek);
      });
      i.addEventListener('error', function () { k._vadna = true; k.remove(); });
      // me246: telefon (dva úzké sloupce) a běžný monitor si vezmou menší fotku, 640 px zůstává pro ostré displeje
      var zdroj = e.cover || e.thumb || r.src || (e.article && e.article.image) || '';
      i.sizes = '(min-width: 1000px) 400px, 48vw';
      i.srcset = nahled(zdroj, 400) + ' 400w, ' + foto + ' 640w';
      i.src = foto;
      if (clanek && adresaLoga(zdroj)) naSnimek(i, clanek);
      k.appendChild(i);
      if (sTextem) k.className += ' k-s-textem';
      // me146: z textu se na zdi ukáže jen fotka, značka v rohu říká, že uvnitř je i text
      if (!sTextem && (text || (schovat && nazev))) {
        var z = document.createElement('span');
        z.className = 'k-znacka';
        z.title = 'There is text inside';
        z.setAttribute('aria-label', 'There is text inside');
        z.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h9"/></svg>';
        k.appendChild(z);
      }
    } else {
      k.className += ' k-bez-fotky';
      if (text.length <= 400 && /^["„“»]/.test(text)) k.className += ' k-citat';
    }
    // me221: na /journals fotka se schovaným textem schová i nadpis (je uvnitř), jako v deníku
    var nazevDovnitr = !!(foto && !sTextem && (text || schovat));
    if (jenFoto && !sTextem && !nazevDovnitr && nazev) k.className += ' k-foto-nazev';
    if (nazevDovnitr) { nazev = ''; popis = ''; } // me610: na telefonu jen fotka, jako u ostatních karet
    if (nazev || ((!foto || sTextem) && text) || popis) {
      var t = document.createElement('div');
      t.className = 'k-telo';
      if (nazev) { var h = document.createElement('h2'); h.className = 'k-nazev'; h.textContent = nazev; t.appendChild(h); }
      if ((!foto || sTextem) && text) { var p = document.createElement('p'); p.className = 'k-text' + (foto ? ' k-text-pod' : ''); vyplnText(p, zkrat(kusy, 900)); t.appendChild(p); }
      else if (popis) { var pp = document.createElement('p'); pp.className = 'k-text k-popis'; pp.textContent = popis; t.appendChild(pp); }
      k.appendChild(t);
    }
    if (odkaz && e._popisek) {
      var kdo = document.createElement('div');
      kdo.className = 'k-kdo'; kdo.textContent = e._popisek;
      k.appendChild(kdo);
    }
    return k;
  }

  // Počká, až se stáhnou fotky daných karet (nejdéle ms), aby se výřez ukázal
  // najednou a neposkakoval. Vrací karty bez těch, kterým se fotka nenačetla.
  // me122: staci = kolik stažených fotek stačí, aby se po krátké chvíli (700 ms) začalo ukazovat.
  // Jedna pomalá fotka tak nezdrží celou zeď; opozdilci se přidají na konec, až dorazí.
  function azBudou(karty, ms, staci) {
    return new Promise(function (hotovo) {
      var ceka = 0, konec = false, chvile = false;
      function dost() { if (konec) return; konec = true; hotovo(karty.filter(function (k) { return !k._vadna; })); }
      function uzStaci() { if (staci && chvile && karty.length - ceka >= staci) dost(); }
      function ubylo() { ceka--; if (ceka <= 0) dost(); else uzStaci(); }
      karty.forEach(function (k) {
        var i = k.querySelector('img');
        if (!i || i.complete) return;
        ceka++; i.addEventListener('load', ubylo); i.addEventListener('error', ubylo);
      });
      if (!ceka) { dost(); return; }
      setTimeout(dost, ms || 2500);
      if (staci) setTimeout(function () { chvile = true; uzStaci(); }, 700);
    });
  }

  function apka(cfg, jmeno) {
    return firebase.apps.filter(function (a) { return a.name === (jmeno || '[DEFAULT]'); })[0] ||
      (jmeno ? firebase.initializeApp(cfg, jmeno) : firebase.initializeApp(cfg));
  }

  // me281: úvodní stránka už nestahuje knihovnu Firebase (přes 100 kB skriptu před prvním dotazem).
  // Když knihovna na stránce není, čte se stejnými dotazy přímo přes REST API Firestore (jen veřejné
  // čtení, bez přihlášení, stejná pravidla). Od me720 ji nemá ani /journals, hledání jde taky přes REST.
  var ID = '__name__';
  function restDb(cfg) {
    var KOREN = 'projects/' + cfg.projectId + '/databases/(default)/documents';
    var ADRESA = 'https://firestore.googleapis.com/v1/' + KOREN;
    function hodnota(v) {
      if (!v || typeof v !== 'object') return null;
      if ('stringValue' in v) return v.stringValue;
      if ('integerValue' in v) return Number(v.integerValue);
      if ('doubleValue' in v) return Number(v.doubleValue);
      if ('booleanValue' in v) return v.booleanValue;
      if ('timestampValue' in v) return v.timestampValue;
      if ('mapValue' in v) return pole(v.mapValue.fields);
      if ('arrayValue' in v) return (v.arrayValue.values || []).map(hodnota);
      if ('referenceValue' in v) return v.referenceValue;
      if ('geoPointValue' in v) return v.geoPointValue;
      return null;
    }
    function pole(f) { var o = {}; for (var k in (f || {})) o[k] = hodnota(f[k]); return o; }
    function zakoduj(v) {
      if (typeof v === 'boolean') return { booleanValue: v };
      if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
      if (v === null) return { nullValue: null };
      return { stringValue: String(v) };
    }
    function dokument(d) {
      var id = String(d.name || '').split('/').pop();
      var x = pole(d.fields);
      return { id: id, exists: true, data: function () { return x; } };
    }
    function chyba(r) {
      return r.json().catch(function () { return null; }).then(function (j) {
        var st = (j && j.error && j.error.status) || '';
        var e = new Error((j && j.error && j.error.message) || ('HTTP ' + r.status));
        e.code = String(st).toLowerCase().replace(/_/g, '-');
        throw e;
      });
    }
    function snimek(docs) { return { docs: docs, empty: !docs.length, size: docs.length, forEach: function (fn) { docs.forEach(fn); } }; }
    function dotaz(cesta, q) {
      var casti = cesta.split('/'), kolekce = casti.pop(), rodic = casti.join('/');
      function dal(zmena) { var n = {}; for (var k in q) n[k] = q[k]; zmena(n); return dotaz(cesta, n); }
      function kurzor(v) {
        var ref = q.order && q.order[0] && q.order[0].field.fieldPath === ID;
        return { values: [ref ? { referenceValue: KOREN + '/' + cesta + '/' + v } : zakoduj(v)], before: true };
      }
      return {
        where: function (f, op, v) {
          var OP = { '==': 'EQUAL', '<': 'LESS_THAN', '<=': 'LESS_THAN_OR_EQUAL', '>': 'GREATER_THAN', '>=': 'GREATER_THAN_OR_EQUAL', '!=': 'NOT_EQUAL' };
          return dal(function (n) { n.where = (q.where || []).concat([{ fieldFilter: { field: { fieldPath: f }, op: OP[op], value: zakoduj(v) } }]); });
        },
        orderBy: function (f, smer) {
          return dal(function (n) { n.order = (q.order || []).concat([{ field: { fieldPath: f }, direction: smer === 'desc' ? 'DESCENDING' : 'ASCENDING' }]); });
        },
        startAt: function (v) { return dal(function (n) { n.startAt = kurzor(v); }); },
        endBefore: function (v) { return dal(function (n) { n.endAt = kurzor(v); }); },
        limit: function (k) { return dal(function (n) { n.limit = k; }); },
        get: function () {
          var sq = { from: [{ collectionId: kolekce }] };
          var w = q.where || [];
          if (w.length === 1) sq.where = w[0];
          else if (w.length > 1) sq.where = { compositeFilter: { op: 'AND', filters: w } };
          if (q.order) sq.orderBy = q.order;
          if (q.startAt) sq.startAt = q.startAt;
          if (q.endAt) sq.endAt = q.endAt;
          if (q.limit) sq.limit = q.limit;
          return fetch(ADRESA + (rodic ? '/' + rodic : '') + ':runQuery', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ structuredQuery: sq })
          }).then(function (r) {
            if (!r.ok) return chyba(r);
            return r.json().then(function (a) {
              return snimek((Array.isArray(a) ? a : []).filter(function (x) { return x && x.document; }).map(function (x) { return dokument(x.document); }));
            });
          });
        }
      };
    }
    return {
      collection: function (cesta) { return dotaz(cesta, {}); },
      doc: function (cesta) {
        return { get: function () {
          return fetch(ADRESA + '/' + cesta).then(function (r) {
            if (r.status === 404) return { id: cesta.split('/').pop(), exists: false, data: function () { return undefined; } };
            if (!r.ok) return chyba(r);
            return r.json().then(dokument);
          });
        } };
      }
    };
  }
  function maKnihovnu() { return typeof firebase !== 'undefined' && firebase && firebase.apps; }
  function databaze(cfg, jmeno) { return maKnihovnu() ? apka(cfg, jmeno).firestore() : restDb(cfg); }
  function lzeCist(cfg) { return !!(cfg && cfg.apiKey && (maKnihovnu() || cfg.projectId)); }

  // Náhodný výběr deníků se souhlasem, který funguje i pro tisíce deníků:
  // začne se číst od náhodného místa v abecedě a vezme se jen potřebný počet.
  // Když je za tím místem deníků málo, dobere se zbytek od začátku. Nikdy se
  // tak nenačítá celý seznam.
  function nahodneDeniky(db, kolik) {
    var ZNAKY = 'abcdefghijklmnopqrstuvwxyz0123456789';
    var start = ZNAKY.charAt(Math.floor(Math.random() * ZNAKY.length)) + ZNAKY.charAt(Math.floor(Math.random() * ZNAKY.length));
    var col = db.collection('sdilene');
    var jmenaZ = function (s) { var v = []; s.forEach(function (d) { if (TVAR.test(d.id)) v.push(d.id); }); return v; };
    var id = ID;
    if (maKnihovnu()) { try { id = firebase.firestore.FieldPath.documentId(); } catch (e) { id = null; } }
    if (!id) return col.limit(kolik).get().then(function (s) { return zamichej(jmenaZ(s)).slice(0, kolik); });
    // me463: oba dotazy (od náhodného místa dál a od začátku k němu) jdou najednou, ne jeden po druhém.
    // Výsledek je stejný jako dřív (nejdřív jména od náhodného místa, doplněná jmény ze začátku),
    // jen zeď nečeká na dvě cesty do databáze za sebou. Druhý dotaz je malý (jen jména deníků).
    var za = col.orderBy(id).startAt(start).limit(kolik).get().then(jmenaZ);
    var pred = col.orderBy(id).endBefore(start).limit(kolik).get().then(jmenaZ).catch(function () { return []; });
    return Promise.all([za, pred]).then(function (r) { return zamichej(r[0].concat(r[1]).slice(0, kolik)); });
  }

  // Hledání deníku podle začátku jména (jen mezi deníky se souhlasem). Vrací nejvýš 12 jmen.
  function hledej(text) {
    var t = String(text || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30);
    var hl = NAST.firebase;
    if (!t || !lzeCist(hl)) return Promise.resolve([]);
    var id = maKnihovnu() ? firebase.firestore.FieldPath.documentId() : ID;
    return databaze(hl).collection('sdilene').orderBy(id).startAt(t).endBefore(t + '\uf8ff').limit(12).get().then(function (s) {
      var v = []; s.forEach(function (d) { if (TVAR.test(d.id)) v.push({ popisek: hostDeniku(d.id), adresa: 'https://' + hostDeniku(d.id) + '/' }); });
      return v;
    });
  }

  /* Skládání karet jako v deníku: každá karta do nejkratšího sloupce a nerovné
     dno dorovnají jemné výplňové dlaždice v odstínech pergamenu. Přepočítá se
     po načtení fotek a při změně šířky okna. */
  // me345: orez = true (úvodní stránka): zeď skončí u nejkratšího sloupce, takže dole nezůstane díra; co přečnívá, se schová.
  function poskladej(grid, orez) {
    var ODSTINY = ['#f6f0e1', '#f2ebdc', '#efe7d3', '#f4edda', '#ede4d0', '#f5efde', '#ebe2ca'];
    var casovac = 0;
    // me122: zeď se přeskládá, kdykoli některá karta změní výšku (dotažené písmo, fotka), ne jen při změně šířky zdi.
    var hlidac = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(function () { naplanuj(); }) : null;
    function rozloz() {
      var karty = Array.prototype.slice.call(grid.querySelectorAll('.k'));
      // me122: fotka z mezipaměti je hotová dřív, než prohlížeč ohlásí „load". Karta by se změřila
      // ještě s náhradním poměrem 4:3 a po chvíli by změnila výšku a přelezla sousedy.
      karty.forEach(function (k) {
        var f = k.querySelector('img.k-ceka');
        if (f && f.complete && f.naturalWidth > 0) f.className = '';
        if (hlidac && !k._hlidana) { k._hlidana = true; hlidac.observe(k); }
      });
      Array.prototype.slice.call(grid.querySelectorAll('.k-vypln')).forEach(function (n) { n.remove(); });
      var sirka = grid.clientWidth;
      if (!karty.length || !sirka) { grid.style.height = ''; return; }
      var sloupcu = sirka >= 1000 ? 3 : 2;
      var mezera = sirka >= 640 ? 16 : 10;
      var w = (sirka - (sloupcu - 1) * mezera) / sloupcu;
      var dna = []; for (var i = 0; i < sloupcu; i++) dna.push(0);
      // me432: na telefonu jde příspěvek bez fotky přes oba sloupce (jako v deníku od me429), v úzkém
      // sloupci se vešla jen tři až čtyři slova na řádek.
      var siroka = function (k) { return sirka < 640 && sloupcu === 2 && /(^|\s)k-(bez-fotky|s-textem)(\s|$)/.test(k.className); };
      // me246: nejdřív všem kartám šířka, pak jedno měření výšek, pak umístění (bez opakovaného přepočtu stránky)
      karty.forEach(function (k) { k.style.position = 'absolute'; k.style.margin = '0'; k.style.width = (siroka(k) ? sirka : w) + 'px'; });
      var vysky = karty.map(function (k) { return k.getBoundingClientRect().height; });
      var diry = [];
      var uzka = function (ix) {
        var nej = 0; for (var c = 1; c < sloupcu; c++) if (dna[c] < dna[nej] - 0.5) nej = c;
        karty[ix].style.left = (nej * (w + mezera)) + 'px'; karty[ix].style.top = dna[nej] + 'px';
        dna[nej] += vysky[ix] + mezera;
      };
      var fronta = karty.map(function (k, ix) { return ix; });
      while (fronta.length) {
        var ix = fronta[0];
        if (!siroka(karty[ix])) { uzka(ix); fronta.shift(); continue; }
        var y = Math.max(dna[0], dna[1]);
        // velkou díru vedle vysoké fotky nejdřív zaplní další úzká karta (jako v deníku)
        if (y - Math.min(dna[0], dna[1]) >= 120) {
          var dalsi = -1;
          for (var j = 1; j < fronta.length; j++) if (!siroka(karty[fronta[j]])) { dalsi = j; break; }
          if (dalsi > 0) { uzka(fronta[dalsi]); fronta.splice(dalsi, 1); continue; }
        }
        for (var c3 = 0; c3 < 2; c3++) if (y - dna[c3] - mezera >= 24) diry.push({ x: c3 * (w + mezera), y: dna[c3], v: y - dna[c3] - mezera });
        karty[ix].style.left = '0px'; karty[ix].style.top = y + 'px';
        dna[0] = dna[1] = y + vysky[ix] + mezera;
        fronta.shift();
      }
      // díry nad širokou kartou: stejná pergamenová výplň, vidět vždy (výplně dole schovává CSS)
      diry.forEach(function (h) {
        var d = document.createElement('div');
        d.className = 'k-vypln'; d.setAttribute('aria-hidden', 'true');
        d.style.cssText = 'display:block;position:absolute;border-radius:6px;border:1px solid #efe7d6;box-sizing:border-box;pointer-events:none';
        d.style.left = h.x + 'px'; d.style.top = h.y + 'px'; d.style.width = w + 'px'; d.style.height = h.v + 'px';
        d.style.background = ODSTINY[Math.abs(Math.round(h.x * 131 + h.y * 7)) % ODSTINY.length];
        grid.appendChild(d);
      });
      var max = Math.max.apply(null, dna);
      if (orez) {
        var min = Math.min.apply(null, dna);
        grid.classList.add('je-orezana');
        grid.style.height = Math.max(0, min - mezera) + 'px';
        return;
      }
      for (var c2 = 0; c2 < sloupcu; c2++) {
        var dira = max - dna[c2] - mezera;
        if (dira < 24) continue;
        var d = document.createElement('div');
        d.className = 'k-vypln'; d.setAttribute('aria-hidden', 'true');
        d.style.left = (c2 * (w + mezera)) + 'px'; d.style.top = dna[c2] + 'px';
        d.style.width = w + 'px'; d.style.height = dira + 'px';
        d.style.background = ODSTINY[Math.abs(Math.round(c2 * 131 + dna[c2] * 7)) % ODSTINY.length];
        grid.appendChild(d);
      }
      // me122: když zeď roste, místo se udělá hned (karty jinak půl vteřiny přečnívaly přes obsah pod zdí).
      // Plynule se výška mění jen směrem dolů.
      var nova = max - mezera, stara = parseFloat(grid.style.height) || 0;
      if (nova > stara) { grid.style.transition = 'none'; grid.style.height = nova + 'px'; void grid.offsetHeight; grid.style.transition = ''; }
      else grid.style.height = nova + 'px';
    }
    function naplanuj() { clearTimeout(casovac); casovac = setTimeout(rozloz, 120); }
    grid.classList.add('je-skladana');
    rozloz();
    Array.prototype.slice.call(grid.querySelectorAll('img')).forEach(function (i) {
      if (!i.complete) { i.addEventListener('load', naplanuj); i.addEventListener('error', naplanuj); }
    });
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(naplanuj).observe(grid);
    else window.addEventListener('resize', naplanuj);
    return rozloz;   // me112: stránka /journals si po vyfiltrování deníku řekne o nové poskládání
  }

  // me569: collections marked "only on pages" keep their posts off the shared wall too
  function skryteKolekce(cols) {
    return Array.isArray(cols) ? cols.filter(function (c) { return c && c.jenStranky === true; }) : [];
  }
  function jeVeSkryte(e, skryte) {
    if (!skryte || !skryte.length) return false;
    var n = function (x) { return String(x || '').trim().toLowerCase(); };
    return skryte.some(function (c) {
      if ((c.excludeIds || []).indexOf(e.id) !== -1) return false;
      if ((c.entryIds || []).indexOf(e.id) !== -1) return true;
      return (e.tags || []).some(function (t) { return (c.tags || []).some(function (ct) { return n(ct) === n(t); }); });
    });
  }

  // Deníky se souhlasem majitele. Vrací { zaznamy, deniky }.
  function zDeniku(nejvicDeniku, zJednoho) {
    var hl = NAST.firebase;
    if (!lzeCist(hl)) return Promise.resolve({ zaznamy: [], deniky: [] });
    var db = databaze(hl);
    return nahodneDeniky(db, nejvicDeniku).then(function (jmena) {
      return Promise.all(jmena.map(function (j) {
        // me123: 40 nejnovějších podle data zápisu. Dřív se bralo 40 zápisů v pořadí databáze, takže u deníku
        // s víc než 40 zápisy se nejnovější fotka na zeď dostat nemusela. Řazený dotaz potřebuje složený index
        // deleted + date (kolekce galerie-v2); dokud chybí, platí starý dotaz.
        var zaznamy = db.collection('denik/' + j + '/galerie-v2').where('deleted', '==', false);
        // me221: volba deníku „Text na kartách“ (meta.kartyText). me599: když se meta nepřečte, deník se tentokrát vynechá
        // me463: meta se čte souběžně se záznamy, ne až po nich (o jednu cestu do databáze méně)
        var meta = db.doc('denik/' + j + '/galerie-v2/meta').get().then(function (m) {
          var d = m.exists ? (m.data() || {}) : {};
          return { kartyText: d.kartyText === true, skryte: skryteKolekce(d.collections), vyber: d.feedVyber === true };
        // me599: unreadable meta = the journal is skipped this time (it might say "only chosen posts")
        }).catch(function () { return null; });
        var nejnovejsi = zaznamy.orderBy('date', 'desc').limit(40).get().catch(function (err) {
          if (err && err.code === 'failed-precondition') return zaznamy.limit(40).get();
          throw err;
        });
        // me599: the owner chose "Only chosen posts" (meta.feedVyber): only posts with naNothings == true.
        // Without the composite index deleted + naNothings + date the query runs without ordering and
        // the newest are picked here (the chosen ones are few). If even that fails, nothing is shown:
        // falling back to all posts would show what the owner did not pick.
        function vybrane() {
          var q = zaznamy.where('naNothings', '==', true);
          return q.orderBy('date', 'desc').limit(40).get().catch(function (err) {
            if (err && err.code === 'failed-precondition') return q.limit(200).get();
            throw err;
          }).then(data).catch(function () { return []; });
        }
        return Promise.all([nejnovejsi, meta]).then(function (r) {
          var md = r[1];
          if (!md) return [];
          var z = md.vyber ? vybrane() : Promise.resolve(data(r[0]));
          return z.then(function (seznam) {
            var kartyText = md.kartyText;
            return kZobrazeni(seznam).filter(function (e) { return !jeVeSkryte(e, md.skryte) && (!md.vyber || e.naNothings === true); }).slice(0, zJednoho).map(function (e) {
              e._adresa = 'https://' + hostDeniku(j) + '/'; e._popisek = hostDeniku(j);
              e._kartyText = e.kartaText === true || e.kartaText === false ? e.kartaText : kartyText;
              return e;
            });
          });
        }).catch(function () { return []; }); // zablokovaný nebo nedostupný deník se přeskočí
      })).then(function (skupiny) {
        var vse = [], deniky = [], souhlasy = [];
        skupiny.forEach(function (g, n) { if (g.length) { vse = vse.concat(g); souhlasy.push(jmena[n]); deniky.push({ popisek: hostDeniku(jmena[n]), adresa: 'https://' + hostDeniku(jmena[n]) + '/' }); } });
        return { zaznamy: vse, deniky: deniky, jmena: souhlasy };
      });
    }).catch(function (err) { console.info('nothings.me: sdílené deníky se nenačetly.', err && err.message); return { zaznamy: [], deniky: [] }; });
  }

  // nothings.cz (jiný projekt Firebase). Vrací { zaznamy, deniky }.
  function zJinde(kolik) {
    var prazdno = { zaznamy: [], deniky: [] };
    if (!JINDE || !lzeCist(JINDE.firebase)) return Promise.resolve(prazdno);
    if (!/^[a-z0-9-]{1,60}$/i.test(String(JINDE.kolekce || '')) || !/^https:\/\//i.test(String(JINDE.odkaz || ''))) return Promise.resolve(prazdno);
    var popisek = String(JINDE.odkaz).replace(/^https:\/\//i, '').replace(/\/+$/, '');
    var col;
    try { col = databaze(JINDE.firebase, 'ukazka').collection(String(JINDE.kolekce)).where('deleted', '==', false); }
    catch (err) { return Promise.resolve(prazdno); }
    var hotovo = function (s) {
      var z = kZobrazeni(data(s)).slice(0, kolik).map(function (e) { e._adresa = JINDE.odkaz; e._popisek = popisek; return e; });
      return { zaznamy: z, deniky: z.length ? [{ popisek: popisek, adresa: JINDE.odkaz }] : [] };
    };
    // Úspornější dotaz potřebuje složený index deleted + date. Když chybí, načte se celá veřejná kolekce.
    return col.orderBy('date', 'desc').limit(kolik * 3).get().then(hotovo)
      .catch(function () { return col.get().then(hotovo); })
      .catch(function (err) { console.info('nothings.me: nothings.cz se nenačetlo.', err && err.message); return prazdno; });
  }

  // Všechno dohromady. volby: { deniku, zJednoho, zJinde }
  // me122: výběr se na 10 minut pamatuje v téhle záložce (sessionStorage), aby přepnutí mezi úvodem
  // a Journals nečekalo znovu na databázi. Ukládají se jen veřejné údaje karty (fotka, název, datum,
  // adresa deníku). Větší výběr ze stránky Journals poslouží i úvodní stránce.
  // me258: v paměti jsou i jména deníků (jmena) a při každém použití se ověří, že souhlas pořád platí.
  // Dřív se deník, jehož majitel ukazování právě vypnul, ukazoval z paměti ještě až 10 minut.
  // me418: nothings-vyrez-6, paměť nese i písmo textu (_kusy). Starší paměť bez písma se nepoužije.
  // me599: nothings-vyrez-8, so selections cached before "only chosen posts" existed are not reused
  // me610: nothings-vyrez-9, paměť nese i popis odkazu (_popis)
  var PAMET = 'nothings-vyrez-9', PLATI = 10 * 60 * 1000;
  function zPameti(volby) {
    try {
      var p = JSON.parse(sessionStorage.getItem(PAMET) || 'null');
      if (!p || !p.kdy || Date.now() - p.kdy > PLATI || !p.v || !Array.isArray(p.zaznamy) || !Array.isArray(p.deniky) || !Array.isArray(p.jmena)) return null;
      if (p.v.deniku < volby.deniku || p.v.zJednoho < volby.zJednoho || p.v.zJinde < volby.zJinde) return null;
      return { zaznamy: p.zaznamy.map(function (e) { e.notes = ''; e.deleted = false; return e; }), deniky: p.deniky, jmena: p.jmena, v: p.v };
    } catch (e) { return null; }
  }
  function doPameti(volby, r) {
    try {
      if (!r.zaznamy.length) return;
      var stara = JSON.parse(sessionStorage.getItem(PAMET) || 'null');
      // menší výběr nepřepíše čerstvý větší
      if (stara && stara.kdy && Date.now() - stara.kdy < PLATI && stara.v && stara.v.deniku > volby.deniku) return;
      sessionStorage.setItem(PAMET, JSON.stringify({ kdy: Date.now(), v: { deniku: volby.deniku, zJednoho: volby.zJednoho, zJinde: volby.zJinde }, deniky: r.deniky, jmena: r.jmena || [],
        zaznamy: r.zaznamy.map(function (e) {
          var rz = e.notes ? rozeber(e.notes) : null;
          var txt = (rz ? rz.text : String(e._text || '')).slice(0, 900);
          var ks = rz ? zkrat(rz.kusy, 900) : (platneKusy(e._kusy) || []);
          return { id: e.id, title: e.title || '', date: e.date, createdAt: e.createdAt || 0, hl: e.hl || '',
            cover: e.cover || e.thumb || (rz ? rz.src : '') || '', _adresa: e._adresa, _popisek: e._popisek,
            _text: txt, _kusy: ks, _kartyText: !!e._kartyText, _popis: rz ? rz.popis : String(e._popis || ''),
            _odkaz: rz ? (e.cover ? '' : rz.odkaz) : (e._odkaz || '') };
        }) }));
    } catch (e) {}
  }
  // me258: výběr z paměti projde kontrolou souhlasu (jedno čtení dokumentu sdilene/<jméno> na deník).
  // Deník bez souhlasu se z výběru vyřadí. Když kontrola selže, paměť se nepoužije a načte se všechno znovu.
  function overSouhlas(mam) {
    var hl = NAST.firebase;
    if (!mam.jmena.length) return Promise.resolve(mam);
    if (!lzeCist(hl)) return Promise.resolve(null);
    var db = databaze(hl);
    return Promise.all(mam.jmena.map(function (j) { return db.doc('sdilene/' + j).get().then(function (d) { return d.exists; }); })).then(function (plati) {
      var pryc = {};
      mam.jmena.forEach(function (j, i) { if (!plati[i]) pryc['https://' + hostDeniku(j) + '/'] = true; });
      if (!Object.keys(pryc).length) return mam;
      var v = {
        zaznamy: mam.zaznamy.filter(function (e) { return !pryc[e._adresa]; }),
        deniky: mam.deniky.filter(function (d) { return !pryc[d.adresa]; }),
        jmena: mam.jmena.filter(function (j, i) { return plati[i]; })
      };
      try { sessionStorage.removeItem(PAMET); } catch (e) {}
      doPameti(mam.v, v);
      return v;
    }).catch(function () { return null; });
  }
  // me418: obnovení stránky (F5) paměť přeskočí, aby se změna v deníku (třeba jiné písmo) ukázala hned.
  // Paměť dál slouží přechodu mezi úvodem a Journals.
  function jeObnoveni() {
    try {
      var n = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
      if (n) return n.type === 'reload';
      return !!(performance.navigation && performance.navigation.type === 1);
    } catch (e) { return false; }
  }
  function nacti(volby) {
    var mam = jeObnoveni() ? null : zPameti(volby);
    // me695: the selection comes from memory (coming back to the page within 10 minutes), so the cards do not fade in again
    if (mam) return overSouhlas(mam).then(function (v) { if (v) { try { document.documentElement.classList.add('bez-nabehu'); } catch (e) {} } return v || nactiZnovu(volby); });
    return nactiZnovu(volby);
  }
  function nactiZnovu(volby) {
    return Promise.all([zDeniku(volby.deniku, volby.zJednoho), zJinde(volby.zJinde)]).then(function (r) {
      var v = { zaznamy: r[0].zaznamy.concat(r[1].zaznamy), deniky: r[1].deniky.concat(r[0].deniky), jmena: r[0].jmena || [] };
      doPameti(volby, v);
      return v;
    });
  }

  window.NothingsVyrez = { nacti: nacti, karta: karta, zamichej: zamichej, podleData: podleData, poskladej: poskladej, hledej: hledej, azBudou: azBudou,
    // me730: the shared Everything (js/everything-vsech.js) reads the journals the same way the wall does
    databaze: function () { return lzeCist(NAST.firebase) ? databaze(NAST.firebase) : null; }, data: data, kZobrazeni: kZobrazeni, skryteKolekce: skryteKolekce, jeVeSkryte: jeVeSkryte, hostDeniku: hostDeniku, rozeber: rozeber };
})();
