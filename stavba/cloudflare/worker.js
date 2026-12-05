/* nothings.me – Cloudflare Worker pro adresy jmeno.nothings.me

   Netlify (tarif zdarma) zná jen nothings.me. Tenhle Worker běží na
   trase *.nothings.me/* a každý požadavek na subdoménu přepošle na web
   na Netlify:

     test.nothings.me/            ->  <netlify>/test
     test.nothings.me/o-projektu  ->  <netlify>/test/o-projektu
     test.nothings.me/js/app.js   ->  <netlify>/js/app.js   (soubory beze změny)

   Stránky služby (start, admin, terms, privacy, refunds) na subdoméně
   nebydlí, Worker je přesměruje na nothings.me.

   Poštovní a služební subdomény (mail, imap, webmail…) Worker nechává
   být: požadavek pustí dál tam, kam ukazuje jejich DNS záznam.

   VYHLEDÁVAČE A NÁHLEDY PŘI SDÍLENÍ: kostra aplikace je pro všechny deníky stejná.
   Worker do ní proto před odesláním doplní titulek a popis toho deníku, jeho
   vlastní adresu (canonical) a značku pro vyhledávače: index jen tehdy, když to
   vlastník v Nastavení zapnul (dokument vyhledavace/<jméno>), jinak noindex.

   me78: ZÁZNAM MÁ VLASTNÍ ADRESU (jmeno.nothings.me/<slug>). Pro takovou adresu
   Worker najde záznam podle pole slug a doplní JEHO titulek, popis, obrázek a
   adresu. Deník se zapnutými vyhledávači má navíc vlastní /sitemap.xml (úvod a
   všechny záznamy s adresou) a /robots.txt, který na ni ukazuje.
   me83: obrázek pro náhled při sdílení je vybraný náhledový obrázek záznamu (pole cover),
   teprve když chybí, první fotka z textu.

   me86: DENÍK S VLASTNÍ DOMÉNOU. Vybraný deník může bydlet na vlastní doméně
   (tabulka VLASTNI níž, stejná je ve web/js/domeny.js). Worker pak musí běžet
   i na trase té domény (nothings.cz/* a www.nothings.cz/*). Na vlastní doméně se
   deník chová stejně jako na subdoméně, jen všechny adresy (canonical, sitemap)
   nesou tu doménu. Když je doména ostrá (presmerovat: true), přesměruje se na ni
   i jmeno.nothings.me, aby měl deník jedinou adresu.

   me494: ODPOJENÁ DOMÉNA (tabulka ODPOJENE níž). Bývalá vlastní doména deníku, která
   už deník neukazuje: její úvod jde trvale (301) na nothings.me, každá jiná adresa na
   stejnou cestu v deníku na jmeno.nothings.me (staré odkazy na záznamy tak vydrží).
   Trasy nothings.cz/* a www.nothings.cz/* proto musí ve Workeru zůstat.

   Údaje čte z veřejně čitelných dokumentů Firestore a chvíli si je pamatuje.
   Když se čtení nepovede, stránka odejde beze změny (tedy s noindex).

   Nic se neukládá a žádné tajné údaje tu nejsou.

   me230: JEDNORÁZOVÝ KÓD (nonce) PRO SKRIPT CLOUDFLARE. Bot Fight Mode vkládá do
   každé stránky deníku vlastní vložený skript, který se mění s každým načtením,
   takže na něj nejde otisk. Pravidlo CSP bez 'unsafe-inline' by ho zablokovalo.
   Worker proto u stránek (text/html) přidá do script-src náhodný 'nonce-…' a
   Cloudflare ho podle své dokumentace použije pro skripty, které vkládá.
   Jen u pravidla, které 'unsafe-inline' nemá (jinak by nonce 'unsafe-inline'
   vypnul a s ním vložené skripty stránky). Vlastní vložené skripty stránky
   jdou přes otisky (sha256) z netlify.toml, nonce nepotřebují. */

const PUVOD = 'https://amazing-halva-e761bf.netlify.app';
const DOMENA = 'nothings.me';
const TVAR = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;
const SLUZEBNI = ['www', 'mail', 'imap', 'pop3', 'smtp', 'webmail', 'autoconfig', 'autodiscover', 'dbadmin', 'ftp', 'ns1', 'ns2'];
const STRANKY_SLUZBY = ['/start', '/signin', '/features', '/journals', '/admin', '/terms', '/privacy', '/refunds', '/report'];
// Soubory stránek služby: na adrese deníku nemají co dělat, patří na nothings.me.
const SOUBORY_SLUZBY = { '/start.html': '/start', '/admin.html': '/admin', '/index.html': '/', '/features.html': '/features', '/journals.html': '/journals', '/stranka.html': '/terms', '/report.html': '/report' };
// Soubory, které se nevydávají vůbec (pravidla databáze, zdrojáky funkcí).
const NEVYDAVAT = ['/firestore.rules', '/storage.rules', '/netlify.toml'];

// me86: deníky s vlastní doménou. STEJNÁ TABULKA je ve web/js/domeny.js – držet v souladu.
//   presmerovat: true  = doména je ostrá, jmeno.nothings.me se na ni přesměruje
//                false = doména se chystá, deník je vidět jen na jmeno.nothings.me
const VLASTNI = {
  zoli: { domena: 'nothings.cz', presmerovat: false }
};
// me494: odpojené domény -> deník, kterému patřily. Má přednost před tabulkou VLASTNI.
const ODPOJENE = { 'nothings.cz': 'zoli' };
const PODLE_DOMENY = {};
Object.keys(VLASTNI).forEach(j => { PODLE_DOMENY[VLASTNI[j].domena] = j; });
const ma = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

const FIRESTORE = 'https://firestore.googleapis.com/v1/projects/nothings-me/databases/(default)/documents/';
const PAMET_S = 300;          // údaje deníku a záznamu: 5 minut
const PAMET_MAPY_S = 6 * 3600; // sitemap: 6 hodin (čte všechny záznamy deníku)
const NEJVIC_V_MAPE = 1000;
// Adresa záznamu: jeden úsek cesty z malých písmen, číslic a pomlček.
const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
const ZNAKY = { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
const bezZnacek = v => String(v || '').replace(/<[^>]*>/g, ' ').replace(/&(nbsp|amp|lt|gt|quot|#39);/g, z => ZNAKY[z]);
const cisty = (v, max) => bezZnacek(v).replace(/\s+/g, ' ').trim().slice(0, max);
const proXml = v => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const text = (f, klic) => (f && f[klic] && f[klic].stringValue) || '';

// Krátká paměť na okraji sítě (Cache API). Klíč je vymyšlená adresa.
async function zPameti(klic) {
  try { const z = await caches.default.match(new Request('https://seo.nothings.invalid/' + klic)); if (z) return await z.json(); } catch (e) {}
  return undefined;
}
function doPameti(klic, hodnota, sekund, ctx) {
  try {
    const ulozit = caches.default.put(new Request('https://seo.nothings.invalid/' + klic),
      new Response(JSON.stringify(hodnota), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=' + sekund } }));
    if (ctx && ctx.waitUntil) ctx.waitUntil(ulozit);
  } catch (e) {}
}

// Veřejný dotaz do záznamů deníku. Pravidla ho pustí jen s podmínkou deleted == false.
// Vrací pole dokumentů, nebo null, když se čtení nepovedlo.
async function dotazZaznamu(jmeno, podminka, dalsi) {
  const r = await fetch(FIRESTORE + 'denik/' + jmeno + ':runQuery', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: Object.assign({ from: [{ collectionId: 'galerie-v2' }], where: podminka }, dalsi) })
  });
  if (r.status !== 200) return null;
  const data = await r.json();
  return Array.isArray(data) ? data.filter(x => x && x.document).map(x => x.document) : null;
}
const rovno = (pole, hodnota) => ({ fieldFilter: { field: { fieldPath: pole }, op: 'EQUAL', value: hodnota } });
const NESMAZANE = rovno('deleted', { booleanValue: false });

// Titulek, popis a souhlas s vyhledávači pro jeden deník. Vrací null, když se čtení nepovede.
async function udajeDeniku(jmeno, ctx) {
  const z = await zPameti(jmeno);
  if (z !== undefined) return z;
  let u = null;
  try {
    const [souhlas, about] = await Promise.all([
      fetch(FIRESTORE + 'vyhledavace/' + jmeno),
      fetch(FIRESTORE + 'denik/' + jmeno + '/galerie-v2/about')
    ]);
    if (souhlas.status !== 200 && souhlas.status !== 404) return null;
    const f = about.status === 200 ? ((await about.json()).fields || {}) : {};
    u = {
      index: souhlas.status === 200,
      titulek: cisty(text(f, 'seoTitle'), 70),
      popis: cisty(text(f, 'seoDescription'), 180),
      // me568: owner's profiles elsewhere, published as rel="me"
      profily: profilyZTextu(text(f, 'profily'))
    };
  } catch (e) { return null; }
  doPameti(jmeno, u, PAMET_S, ctx);
  return u;
}

// Záznam podle adresy. Vrací { je: false }, když na té adrese záznam není
// (třeba je to stránka deníku), nebo null, když se čtení nepovedlo.
async function udajeZaznamu(jmeno, slug, ctx) {
  const klic = jmeno + '/z/' + slug;
  const z = await zPameti(klic);
  if (z !== undefined) return z;
  let u = null;
  try {
    const d = await dotazZaznamu(jmeno,
      { compositeFilter: { op: 'AND', filters: [NESMAZANE, rovno('slug', { stringValue: slug })] } }, { limit: 1 });
    if (!d) return null;
    if (!d.length) u = { je: false };
    else {
      const f = d[0].fields || {};
      const nazev = cisty(text(f, 'title'), 60);
      // me83: vybraný náhledový obrázek záznamu (pole cover) má přednost před první fotkou z textu
      const nahled = text(f, 'cover');
      const zTextu = /<img\b[^>]*\bsrc="(https:\/\/[^"]+)"/i.exec(text(f, 'notes'));
      u = {
        je: true,
        titulek: cisty(text(f, 'seoTitulek'), 70) || (nazev ? nazev + ' · ' + jmeno : ''),
        popis: cisty(text(f, 'seoPopis'), 180) || cisty(text(f, 'notes').slice(0, 4000), 160),
        obrazek: /^https:\/\/[^\s"<>]+$/i.test(nahled) ? nahled : (zTextu ? bezZnacek(zTextu[1]) : ''),
        // me568: publication date for the h-entry (createdAt, else the entry's date)
        datum: datumZaznamu(f)
      };
    }
  } catch (e) { return null; }
  doPameti(klic, u, PAMET_S, ctx);
  return u;
}

// me568: INDIEWEB. Profile links (one https address per line, max 5) become <link rel="me">,
// so Mastodon can verify the journal. Microformats (h-card for the journal, h-entry for an entry)
// go into a hidden block at the end of the page: the app renders with JavaScript, but IndieWeb
// tools and Bridgy Fed read the HTML as it comes from the server.
const PROFILY_MAX = 5;
function profilyZTextu(v) {
  return String(v || '').split(/[\s,]+/).filter(x => /^https:\/\/[^\s"'<>]{3,200}$/i.test(x))
    .filter((x, i, vse) => vse.indexOf(x) === i).slice(0, PROFILY_MAX);
}
function datumZaznamu(f) {
  const kdy = Number((f.createdAt && (f.createdAt.integerValue || f.createdAt.doubleValue)) || 0);
  if (kdy > 0) return new Date(kdy).toISOString();
  const d = text(f, 'date');
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '';
}
function mikroformaty(u) {
  const karta = '<a class="p-name u-url u-uid" href="' + proXml(u.domov) + '">' + proXml(u.jmenoDeniku) + '</a>'
    + (u.popisDeniku ? '<p class="p-note">' + proXml(u.popisDeniku) + '</p>' : '')
    + (u.profily || []).map(x => '<a class="u-url" rel="me" href="' + proXml(x) + '">' + proXml(x) + '</a>').join('');
  if (!u.clanek) return '<div hidden class="h-card">' + karta + '</div>';
  return '<div hidden class="h-entry">'
    + (u.nazevZaznamu ? '<h1 class="p-name">' + proXml(u.nazevZaznamu) + '</h1>' : '')
    + '<a class="u-url u-uid" href="' + proXml(u.adresa) + '">' + proXml(u.adresa) + '</a>'
    + (u.datum ? '<time class="dt-published" datetime="' + proXml(u.datum) + '">' + proXml(u.datum.slice(0, 10)) + '</time>' : '')
    + (u.popis ? '<p class="p-summary">' + proXml(u.popis) + '</p>' : '')
    + (u.obrazek ? '<img class="u-photo" src="' + proXml(u.obrazek) + '" alt="">' : '')
    + '<div class="p-author h-card">' + karta + '</div>'
    + '</div>';
}

// Doplní do kostry aplikace údaje deníku nebo záznamu. Výchozí texty kostry nechává,
// když vlastní nejsou.
function sUdaji(odpoved, u) {
  const obsah = hodnota => ({ element(e) { if (hodnota) e.setAttribute('content', hodnota); } });
  let r = new HTMLRewriter()
    .on('title', { element(e) { e.setInnerContent(u.titulek); } })
    .on('meta[name="description"]', obsah(u.popis))
    .on('meta[property="og:title"]', obsah(u.titulek))
    .on('meta[property="og:description"]', obsah(u.popis))
    .on('meta[property="og:url"]', obsah(u.adresa))
    .on('meta[property="og:type"]', obsah(u.clanek ? 'article' : ''))
    .on('meta[name="twitter:title"]', obsah(u.titulek))
    .on('meta[name="twitter:description"]', obsah(u.popis))
    .on('link[rel="canonical"]', { element(e) { e.setAttribute('href', u.adresa); } })
    .on('meta[name="robots"]', obsah(u.index ? 'index, follow, max-image-preview:large' : 'noindex, follow'))
    // me557: feed readers find the journal's RSS from any of its pages
    .on('head', { element(e) { if (u.feed) e.append('<link rel="alternate" type="application/rss+xml" title="' + proXml(u.feedNazev || u.titulek) + '" href="' + proXml(u.feed) + '" />', { html: true }); } })
    // me568: rel="me" profile links and microformats
    .on('head', { element(e) { (u.profily || []).forEach(x => e.append('<link rel="me" href="' + proXml(x) + '" />', { html: true })); } })
    .on('body', { element(e) { if (u.domov) e.append(mikroformaty(u), { html: true }); } });
  if (u.obrazek) {
    r = r
      .on('meta[name="twitter:card"]', obsah('summary_large_image'))
      .on('head', { element(e) { e.append('<meta property="og:image" content="' + proXml(u.obrazek) + '" />', { html: true }); } });
  }
  return r.transform(odpoved);
}

// Sitemap deníku: úvod a všechny záznamy s vlastní adresou. Jen pro deník,
// jehož vlastník zapnul vyhledávače; jinak 404.
async function mapaDeniku(jmeno, host, ctx) {
  const neni = () => new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  const u = await udajeDeniku(jmeno, ctx);
  if (!u || !u.index) return neni();
  const klic = jmeno + '/mapa';
  let polozky = await zPameti(klic);
  if (polozky === undefined) {
    let d = null;
    try {
      d = await dotazZaznamu(jmeno, NESMAZANE,
        { select: { fields: [{ fieldPath: 'slug' }, { fieldPath: 'updatedAt' }] }, limit: NEJVIC_V_MAPE });
    } catch (e) {}
    if (!d) return neni();
    polozky = [];
    d.forEach(x => {
      const f = x.fields || {};
      const slug = text(f, 'slug');
      if (!SLUG.test(slug)) return;
      const kdy = Number((f.updatedAt && (f.updatedAt.integerValue || f.updatedAt.doubleValue)) || 0);
      polozky.push([slug, kdy > 0 ? new Date(kdy).toISOString().slice(0, 10) : '']);
    });
    doPameti(klic, polozky, PAMET_MAPY_S, ctx);
  }
  const radky = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    '<url><loc>https://' + host + '/</loc></url>'];
  polozky.forEach(p => radky.push('<url><loc>https://' + host + '/' + proXml(p[0]) + '</loc>' + (p[1] ? '<lastmod>' + p[1] + '</lastmod>' : '') + '</url>'));
  radky.push('</urlset>');
  return new Response(radky.join('\n') + '\n', { status: 200, headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}

// me557: RSS FEED OF A JOURNAL (/feed.xml, also /rss.xml, /feed, /rss).
// Every journal is public, so every journal has a feed: the newest posts with their full
// text (cleaned like the prerendered blog), newest first. Settings documents (about,
// jinde, meta) are left out. A post with its own address links to /<slug>, the others to
// /#journal/<id>. Without the search-engine consent the feed carries X-Robots-Tag: noindex.
const V_FEEDU = 20;
const CESTY_FEEDU = ['/feed.xml', '/rss.xml', '/feed', '/rss'];
const NE_PRISPEVKY = ['about', 'jinde', 'meta'];
const DNY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dvou = n => (n < 10 ? '0' : '') + n;
const rfc822 = ms => { const d = new Date(ms); return DNY[d.getUTCDay()] + ', ' + dvou(d.getUTCDate()) + ' ' + MES[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ' ' + dvou(d.getUTCHours()) + ':' + dvou(d.getUTCMinutes()) + ':' + dvou(d.getUTCSeconds()) + ' GMT'; };
const cislo = v => Number(v && (v.integerValue || v.doubleValue)) || 0;
// Publication time: the post's date (YYYY-MM-DD) with the time of day it was created; without a date, createdAt.
function casPrispevku(f) {
  const vznik = cislo(f.createdAt);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text(f, 'date'));
  if (!m) return vznik;
  const den = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  return den + (vznik ? ((vznik % 86400000) + 86400000) % 86400000 : 12 * 3600000);
}
// me569: collections the owner marked "only on pages" (meta.collections[].jenStranky).
// Their posts are left out of the feed, like they are left out of the journal itself.
const retezce = v => ((v && v.arrayValue && v.arrayValue.values) || []).map(x => x.stringValue || '').filter(Boolean);
async function skryteKolekceDeniku(jmeno) {
  try {
    const r = await fetch(FIRESTORE + 'denik/' + jmeno + '/galerie-v2/meta');
    if (r.status !== 200) return [];
    const f = (await r.json()).fields || {};
    const cols = (f.collections && f.collections.arrayValue && f.collections.arrayValue.values) || [];
    return cols.map(c => (c && c.mapValue && c.mapValue.fields) || {})
      .filter(c => c.jenStranky && c.jenStranky.booleanValue === true)
      .map(c => ({ ids: retezce(c.entryIds), tags: retezce(c.tags).map(t => t.trim().toLowerCase()), bez: retezce(c.excludeIds) }));
  } catch (e) { return []; }
}
function jeVeSkryte(id, f, skryte) {
  if (!skryte || !skryte.length) return false;
  const stitky = retezce(f.tags).map(t => t.trim().toLowerCase());
  return skryte.some(c => c.bez.indexOf(id) === -1 && (c.ids.indexOf(id) !== -1 || stitky.some(t => c.tags.indexOf(t) !== -1)));
}

async function feedDeniku(jmeno, host, ctx) {
  const neni = () => new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  const u = await udajeDeniku(jmeno, ctx);
  if (!u) return neni();
  const klic = jmeno + '/feed';
  let polozky = await zPameti(klic);
  if (polozky === undefined) {
    // The ordered query needs the composite index deleted + date (galerie-v2). If the read
    // fails anyway, fall back to all public posts and sort them here.
    let d = null;
    // me569: posts in collections marked "only on pages" stay out of the feed
    const skryte = await skryteKolekceDeniku(jmeno);
    try { d = await dotazZaznamu(jmeno, NESMAZANE, { orderBy: [{ field: { fieldPath: 'date' }, direction: 'DESCENDING' }], limit: V_FEEDU + 30 }); } catch (e) {}
    if (!d) { try { d = await dotazZaznamu(jmeno, NESMAZANE, { limit: NEJVIC_V_MAPE }); } catch (e) {} }
    if (!d) return neni();
    polozky = d.map(x => {
      const f = x.fields || {};
      const id = String(x.name || '').split('/').pop();
      if (!id || NE_PRISPEVKY.includes(id) || (f.meta && f.meta.booleanValue === true) || text(f, 'systemova')) return null;
      if (jeVeSkryte(id, f, skryte)) return null;
      const slug = text(f, 'slug');
      const nazev = cisty(text(f, 'title'), 200);
      const obal = text(f, 'cover');
      const odkaz = text(f, 'titleUrl');
      let telo = (/^https:\/\/[^\s"<>]+$/i.test(obal) ? '<p><img src="' + proXml(fotkaDetailu(obal)) + '" alt="' + proXml(nazev) + '"></p>' : '')
        + (/^https?:\/\/[^\s"<>]+$/i.test(odkaz) ? '<p><a href="' + proXml(odkaz) + '">' + proXml(odkaz) + '</a></p>' : '')
        + uklidRadkyUFotek(cisteHtml(text(f, 'notes'), nazev));
      return {
        id: id,
        adresa: 'https://' + host + '/' + (SLUG.test(slug) ? slug : '#journal/' + id),
        nazev: nazev || cisty(text(f, 'notes').slice(0, 4000), 80) || datumDlouze(text(f, 'date')) || 'Untitled',
        cas: casPrispevku(f),
        telo: telo.slice(0, 200000)
      };
    }).filter(Boolean).sort((a, b) => b.cas - a.cas).slice(0, V_FEEDU);
    doPameti(klic, polozky, PAMET_S, ctx);
  }
  const nazevDeniku = u.titulek || (host.endsWith('.' + DOMENA) ? jmeno + ' · nothings.me' : host);
  const radky = ['<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">', '<channel>',
    '<title>' + proXml(nazevDeniku) + '</title>',
    '<link>https://' + host + '/</link>',
    '<description>' + proXml(u.popis || 'A journal on nothings.me') + '</description>',
    '<atom:link href="https://' + host + '/feed.xml" rel="self" type="application/rss+xml"/>',
    '<generator>nothings.me</generator>'];
  if (polozky.length && polozky[0].cas) radky.push('<lastBuildDate>' + rfc822(polozky[0].cas) + '</lastBuildDate>');
  polozky.forEach(p => radky.push('<item>'
    + '<title>' + proXml(p.nazev) + '</title>'
    + '<link>' + proXml(p.adresa) + '</link>'
    + '<guid isPermaLink="false">' + proXml(jmeno + '/' + p.id) + '</guid>'
    + (p.cas ? '<pubDate>' + rfc822(p.cas) + '</pubDate>' : '')
    + '<description>' + proXml(p.telo) + '</description>'
    + '</item>'));
  radky.push('</channel>', '</rss>');
  const hlavicky = { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=900', 'Access-Control-Allow-Origin': '*' };
  if (!u.index) hlavicky['X-Robots-Tag'] = 'noindex';
  return new Response(radky.join('\n') + '\n', { status: 200, headers: hlavicky });
}

// me399: PŘEDVYKRESLENÍ (zatím jen blog). Návštěvník dostane text článku nebo stránky
// rovnou v HTML (blok #nt-predem před #root), takže ho vidí hned, ne až po stažení
// aplikace a dat. Aplikace pak vykreslí totéž do #root a blok zmizí (app.html, app.js).
// Text z databáze se tu čistí přísným výčtem značek: žádné skripty, styly ani atributy
// kromě odkazu, obrázku a směru textu. Neuzavřené značky se uzavřou, ať blok nespolkne #root.
const PREDEM_DENIKY = ['blog'];
// popisek nad nadpisem stránky: jako JMENO_V_HLAVICCE v js/core.js (jméno ze subdomény)
const JMENO_PRO_STITEK = (sub, host) => host.endsWith('.' + DOMENA) ? sub : host;
const PREDEM_ZNACKY = new Set(['p', 'div', 'br', 'a', 'strong', 'b', 'em', 'i', 'u', 's', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote', 'span', 'img', 'hr', 'figure', 'figcaption', 'mark', 'sup', 'sub', 'small']);
const PREDEM_BEZ_OBSAHU = new Set(['script', 'style', 'iframe', 'object', 'embed', 'noscript', 'template', 'svg', 'math', 'video', 'audio', 'textarea', 'select', 'button', 'form', 'title', 'head']);
const PREDEM_PRAZDNE = new Set(['br', 'img', 'hr']);
const dekoduj = v => String(v || '').replace(/&(amp|quot|#39|lt|gt);/g, z => ({ '&amp;': '&', '&quot;': '"', '&#39;': "'", '&lt;': '<', '&gt;': '>' })[z]);
const JE_FOTKA_Z_ULOZISTE = /^https:\/\/firebasestorage\.googleapis\.com\//i;
// stejná adresa jako detailImg v js/core.js, ať si ji prohlížeč stáhne jen jednou
const fotkaDetailu = src => JE_FOTKA_Z_ULOZISTE.test(src)
  ? 'https://wsrv.nl/?url=' + encodeURIComponent(src) + '&w=1200&output=webp&q=82&we&maxage=1y' : src;
function cisteHtml(html, popisek) {
  const casti = String(html || '').slice(0, 300000).split(/(<[^>]*>)/);
  const otevrene = [];
  let ven = '', skryto = 0;
  for (const c of casti) {
    if (!c) continue;
    if (c.charCodeAt(0) === 60) { // <
      const m = /^<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>$/.exec(c);
      if (!m) continue; // komentáře, doctype
      const zavira = m[1] === '/', znacka = m[2].toLowerCase(), atributy = m[3];
      if (PREDEM_BEZ_OBSAHU.has(znacka)) { if (zavira) skryto = Math.max(0, skryto - 1); else if (!/\/\s*$/.test(atributy)) skryto++; continue; }
      if (skryto || !PREDEM_ZNACKY.has(znacka)) continue;
      if (zavira) {
        if (PREDEM_PRAZDNE.has(znacka)) continue;
        const i = otevrene.lastIndexOf(znacka);
        if (i < 0) continue;
        while (otevrene.length > i) ven += '</' + otevrene.pop() + '>';
        continue;
      }
      const atr = n => { const r = new RegExp('(?:^|\\s)' + n + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i').exec(atributy); return r ? (r[1] !== undefined ? r[1] : r[2] !== undefined ? r[2] : r[3]) : ''; };
      let a = '';
      const smer = atr('dir').toLowerCase();
      if (smer === 'ltr' || smer === 'rtl') a += ' dir="' + smer + '"';
      if (znacka === 'a') {
        const h = dekoduj(atr('href'));
        if (/^https?:\/\/[^\s"<>]+$/i.test(h)) a += ' href="' + proXml(h) + '" target="_blank" rel="noopener noreferrer"';
      }
      if (znacka === 'img') {
        const src = dekoduj(atr('src'));
        if (!/^https:\/\/[^\s"<>]+$/i.test(src)) continue;
        a += ' src="' + proXml(fotkaDetailu(src)) + '" alt="' + proXml(dekoduj(atr('alt')) || popisek || '') + '" decoding="async"';
      }
      ven += '<' + znacka + a + '>';
      if (!PREDEM_PRAZDNE.has(znacka)) otevrene.push(znacka);
    } else if (!skryto) {
      ven += c.replace(/>/g, '&gt;');
    }
  }
  while (otevrene.length) ven += '</' + otevrene.pop() + '>';
  return ven;
}
// me531: jako uklidRadkyUFotek v js/core.js. Prázdné řádky mezi fotkou a textem pryč
// (mezeru dělá styl), mezi dvěma fotkami zůstanou. Pracuje s výstupem cisteHtml.
function uklidRadkyUFotek(html) {
  if (!/<img\b/i.test(html)) return html;
  const bloky = [];
  let hloubka = 0, od = 0;
  const re = /<(\/?)([a-z][a-z0-9]*)\b[^>]*>/gi;
  let m;
  while ((m = re.exec(html))) {
    const z = m[2].toLowerCase();
    if (PREDEM_PRAZDNE.has(z)) { if (!hloubka) { bloky.push(html.slice(od, re.lastIndex)); od = re.lastIndex; } continue; }
    if (!m[1]) { if (!hloubka && m.index > od) { bloky.push(html.slice(od, m.index)); od = m.index; } hloubka++; }
    else if (hloubka && !--hloubka) { bloky.push(html.slice(od, re.lastIndex)); od = re.lastIndex; }
  }
  if (od < html.length) bloky.push(html.slice(od));
  const fotka = b => /^\s*(<img\b|<(div|p|figure)\b[^>]*>\s*<img\b)/i.test(b || '');
  const prazdny = b => { const v = String(b || '').replace(/<\/?(font|span|b|i|u|em|strong|s|mark|small|sub|sup)\b[^>]*>/gi, ''); return /^\s*<(div|p)\b[^>]*>\s*(<br\b[^>]*>)?\s*<\/(div|p)>\s*$/i.test(v) || /^\s*<(div|p)\b[^>]*>(\s|&nbsp;)*(<br\b[^>]*>)?(\s|&nbsp;)*<\/(div|p)>\s*$/i.test(v); };
  for (let i = 0; i < bloky.length; i++) {
    if (!prazdny(bloky[i])) continue;
    let j = i;
    while (j + 1 < bloky.length && prazdny(bloky[j + 1])) j++;
    if (fotka(bloky[i - 1]) !== fotka(bloky[j + 1])) for (let k = i; k <= j; k++) bloky[k] = '';
    i = j;
  }
  // obsah vložený odjinud bývá v obalu <div>…</div>: uklidit i uvnitř obalu, který má jako děti bloky
  return bloky.map(b => /^\s*<div>\s*<(div|p|figure|h[1-6]|ul|ol|blockquote|hr)\b/i.test(b) && /<\/div>\s*$/.test(b) && !fotka(b)
    ? '<div>' + uklidRadkyUFotek(b.trim().slice(5, -6)) + '</div>' : b).join('');
}
const MESICE = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// jako datumDlouze v js/gallery.js (en-GB): 15 November 2026
const datumDlouze = d => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || '')); return m ? (+m[3]) + ' ' + MESICE[+m[2] - 1] + ' ' + m[1] : ''; };

// Obsah pro předvykreslení: stránka deníku nebo záznam s touto adresou.
// Vrací { druh: '' } když tu nic není, nebo null, když se čtení nepovedlo.
async function obsahPredem(jmeno, slug, ctx) {
  const klic = jmeno + '/p/' + slug;
  const z = await zPameti(klic);
  if (z !== undefined) return z;
  let u = null;
  try {
    const [stranky, zaznamy] = await Promise.all([
      fetch(FIRESTORE + 'denik/' + jmeno + ':runQuery', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'stranky' }], where: rovno('slug', { stringValue: slug }), limit: 1 } })
      }).then(r => r.status === 200 ? r.json() : null),
      dotazZaznamu(jmeno, { compositeFilter: { op: 'AND', filters: [NESMAZANE, rovno('slug', { stringValue: slug })] } }, { limit: 1 })
    ]);
    if (!zaznamy) return null;
    // stránky se nepodařilo přečíst: záznam ukázat jde, jen si výsledek nepamatovat
    const strankyOk = Array.isArray(stranky);
    const st = strankyOk ? stranky.find(x => x && x.document) : null;
    if (st) {
      const f = st.document.fields || {};
      u = { druh: 'stranka', nazev: text(f, 'nazev'), html: text(f, 'html') };
    } else if (zaznamy.length) {
      const f = zaznamy[0].fields || {};
      const stitky = (f.tags && f.tags.arrayValue && f.tags.arrayValue.values || []).map(v => v.stringValue || '').filter(Boolean).slice(0, 12);
      const ar = Number(f.ar && (f.ar.doubleValue || f.ar.integerValue)) || 0;
      u = { druh: 'zaznam', nazev: text(f, 'title'), html: text(f, 'notes'), obal: text(f, 'cover'), datum: text(f, 'date'), stitky: stitky, ar: ar > 0.2 && ar < 5 ? Math.round(ar * 1000) / 1000 : 0 };
    } else u = { druh: '' };
    if (!strankyOk) return u;
  } catch (e) { return null; }
  doPameti(klic, u, PAMET_S, ctx);
  return u;
}

const SDILET_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"></path><path d="m7 8 5-5 5 5"></path><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"></path></svg>';
// HTML bloku #nt-predem. Kopíruje značky a styly, které pro totéž vykreslí aplikace
// (PublicDetail a StrankaDeniku v js/gallery.js), ať výměna za aplikaci nic nepohne.
function htmlPredem(o, jmeno) {
  const nazev = cisty(o.nazev, 200);
  if (o.druh === 'stranka') {
    return '<div id="nt-predem"><div class="mym-wrap about-page"><main class="about-shell">'
      + '<p class="about-stitek"><span>' + proXml(jmeno) + '</span><span class="about-stitek-linka" aria-hidden="true"></span></p>'
      + '<h1 class="about-title">' + proXml(nazev || 'Stránka') + '</h1>'
      + '<div class="about-body rte je-hotove">' + uklidRadkyUFotek(cisteHtml(o.html, nazev)) + '</div>'
      + '</main></div></div>';
  }
  const textu = bezZnacek(o.html).replace(/\s+/g, '');
  const obal = /^https:\/\/[^\s"<>]+$/i.test(o.obal || '')
    ? '<img class="pd-nahled' + (!nazev && !textu ? ' cely' : '') + '" src="' + proXml(fotkaDetailu(o.obal)) + '" alt="' + proXml(nazev) + '"' + (o.ar ? ' style="aspect-ratio: ' + o.ar + '"' : '') + ' fetchpriority="high">' : '';
  const stitky = (o.stitky || []).map(t => '<span class="pd-tecka" aria-hidden="true">·</span><button type="button" class="pd-stitek">#' + proXml(t) + '</button>').join('');
  return '<div id="nt-predem"><div class="mym-wrap"><div class="pd-wrap" style="margin: 0px auto; padding: 1.5rem 1.25rem 2rem; min-height: calc(100svh - 58px); display: flex; flex-direction: column; justify-content: center; box-sizing: border-box;">'
    + obal
    + (nazev ? '<h1 style="font-family: Satoshi, &quot;Schibsted Grotesk&quot;, sans-serif; font-size: 30px; font-weight: 500; line-height: 1.2; color: var(--ink); margin: 0px 0px 0.75rem;">' + proXml(nazev) + '</h1>' : '')
    + '<div class="pd-radek-datum"><div class="pd-meta"><span class="pd-datum">' + proXml(datumDlouze(o.datum)) + '</span>' + stitky
    + '<span class="pd-tecka" aria-hidden="true">·</span><button type="button" class="pd-sdilet">' + SDILET_SVG + '<span>Share</span></button></div></div>'
    + '<div class="rte pd-body" style="font-size: 17px; line-height: 1.7; color: var(--ink);">' + uklidRadkyUFotek(cisteHtml(o.html, nazev)) + '</div>'
    + '</div></div></div>';
}
// Blog má nahoře lištu nothings.me (js/gallery.js ji vkládá do #sl-koren před #root). me403: lišta
// přijde hned i s obsahem (podoba pro návštěvníka, jako SluzbaLista v js/gallery.js), ať se stránka
// neukazuje nadvakrát (text, a lišta až po stažení aplikace). Aplikace ji při vykreslení té své odebere
// (atribut data-predem).
// me405: lišta nese obě podoby tlačítka. Kdo má vlastní deník (localStorage nothings-muj-denik), toho
// app.html hned v hlavičce označí třídou html.nt-muj a CSS ukáže „My journal“ místo „Start“ a „Sign in“,
// jako to pak vykreslí aplikace. Adresu deníku Worker nezná, odkaz do té doby vede na nothings.me.
const U_SLUZBY = 'https://' + DOMENA + '/';
const LISTA_PREDEM = '<header class="sl-hlavicka" data-predem=""><div class="sl-lista">'
  + '<a class="sl-znacka" href="' + U_SLUZBY + '"><svg class="sl-znak" aria-hidden="true" focusable="false" width="22" height="22" viewBox="0 0 64 64"><path d="M32 0C58 0 64 6 64 32S58 64 32 64 0 58 0 32 6 0 32 0Z" fill="#f1e9dc"></path><path d="M14 52V30a18 18 0 0 1 36 0V42.5L40.5 52H39.5V30a7.5 7.5 0 0 0-15 0V52Z" fill="#3a2f24"></path><path d="M50 42.5H40.5V52Z" fill="#b8a68c"></path></svg><span class="sl-text">nothings.me</span><span class="sl-beta">beta</span></a>'
  + '<div class="sl-pravo"><a class="sl-start sl-bez-muj" href="' + U_SLUZBY + 'start">Start<span class="jen-ctecka"> your journal</span></a><a class="sl-start sl-jen-muj" href="' + U_SLUZBY + '">My journal</a>'
  + '<button type="button" class="sl-menu-tl" aria-expanded="false" aria-controls="sl-menu" aria-label="Menu"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 7h14"></path><path d="M4 11h14"></path><path d="M4 15h14"></path></svg></button></div>'
  + '<nav class="sl-menu" aria-label="Main"><a href="' + U_SLUZBY + 'features">Features</a><a href="' + U_SLUZBY + 'journals">Journals</a><a href="' + U_SLUZBY + 'pricing">Pricing</a><a href="/" class="je-tu" aria-current="page">Blog</a><a href="' + U_SLUZBY + 'signin" class="sl-bez-muj">Sign in</a><a href="' + U_SLUZBY + 'start" class="sl-menu-start sl-bez-muj">Start<span class="jen-ctecka"> your journal</span></a><a href="' + U_SLUZBY + '" class="sl-menu-start sl-jen-muj">My journal</a></nav>'
  + '</div></header>';
// me404: stránka bez ETag a Last-Modified, aby ji prohlížeč při obnovení stáhl celou (viz výše u dotazu)
function bezValidatoru(odpoved) {
  const r = new Response(odpoved.body, odpoved);
  r.headers.delete('ETag');
  r.headers.delete('Last-Modified');
  return r;
}
// me407: stránka s předvykresleným textem se kreslí jako stránky nothings.me (pricing): styl písem blokuje
// první kresbu (místo media="print") a text ani lišta nečekají pod závojem is-booting (html.nt-hned, viz
// app.html). Jinak prohlížeč při obnovení nakreslil jeden snímek prázdného pozadí a teprve pak text.
const PISMA_STRANKY = ['/fonts/spectral-latin-500-normal.woff2', '/fonts/courier-prime-latin-400-normal.woff2'];
function sPredem(odpoved, kod, sListou, druh) {
  return new HTMLRewriter()
    .on('html', { element(e) { e.setAttribute('class', ((e.getAttribute('class') || '') + ' nt-hned').trim()); } })
    .on('link[data-pismo]', { element(e) { e.removeAttribute('media'); } })
    .on('head', { element(e) { if (druh === 'stranka') e.prepend(PISMA_STRANKY.map(u => '<link rel="preload" href="' + u + '" as="font" type="font/woff2" crossorigin>').join(''), { html: true }); } })
    .on('div#root', { element(e) { e.before((sListou ? '<div id="sl-koren">' + LISTA_PREDEM + '</div>' : '') + kod, { html: true }); } }).transform(odpoved);
}

// me230: ke stránce přidá do script-src jednorázový nonce (viz úvod souboru).
function sNonce(odpoved) {
  const typ = odpoved.headers.get('Content-Type') || '';
  if (!typ.includes('text/html')) return odpoved;
  const nazvy = ['Content-Security-Policy', 'Content-Security-Policy-Report-Only'];
  if (!nazvy.some(n => odpoved.headers.has(n))) return odpoved;
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  const nonce = "'nonce-" + btoa(String.fromCharCode(...b)) + "'";
  const nova = new Response(odpoved.body, odpoved);
  for (const n of nazvy) {
    const pravidlo = nova.headers.get(n);
    if (!pravidlo) continue;
    const upravene = pravidlo.split(';').map(cast => {
      const c = cast.trim();
      if (!/^script-src\s/.test(c) || /'unsafe-inline'/.test(c)) return c;
      return c.replace(/^script-src\s/, 'script-src ' + nonce + ' ');
    }).join('; ');
    nova.headers.set(n, upravene);
  }
  return nova;
}

export default {
  async fetch(request, env, ctx) {
    return sNonce(await obsluz(request, env, ctx));
  }
};

async function obsluz(request, env, ctx) {
  {
    const url = new URL(request.url);
    const host = url.hostname.toLowerCase();
    let sub = host.endsWith('.' + DOMENA) ? host.slice(0, -DOMENA.length - 1) : '';

    // me86: vlastní doména deníku. www.domena se sjednotí na doménu bez www;
    // na doméně samotné se dál pokračuje jako na subdoméně toho deníku.
    const bezWww = host.startsWith('www.') ? host.slice(4) : host;
    if (!sub && ma(ODPOJENE, bezWww)) {
      const p = url.pathname;
      if (p === '/' || p === '' || p.toLowerCase() === '/index.html') return Response.redirect('https://' + DOMENA + '/', 301);
      return Response.redirect('https://' + ODPOJENE[bezWww] + '.' + DOMENA + p + url.search, 301);
    }
    if (!sub && ma(PODLE_DOMENY, bezWww)) {
      if (host !== bezWww) return Response.redirect('https://' + bezWww + url.pathname + url.search, 301);
      sub = PODLE_DOMENY[bezWww];
    } else if (sub && ma(VLASTNI, sub) && VLASTNI[sub].presmerovat) {
      // Deník s ostrou vlastní doménou má jedinou adresu, a to tu vlastní.
      return Response.redirect('https://' + VLASTNI[sub].domena + url.pathname + url.search, 301);
    }

    // Hlavní doména a služební subdomény: Worker do nich nezasahuje.
    if (!sub || SLUZEBNI.includes(sub)) return fetch(request);

    // Neplatné jméno (tečky, podtržítka…): pošli na úvod služby.
    if (!TVAR.test(sub)) return Response.redirect('https://' + DOMENA + '/', 302);

    const cesta = url.pathname;
    const bezLomitka = cesta.length > 1 ? cesta.replace(/\/+$/, '') : cesta;
    if (STRANKY_SLUZBY.includes(bezLomitka)) {
      return Response.redirect('https://' + DOMENA + bezLomitka + url.search, 302);
    }

    const mala = cesta.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(SOUBORY_SLUZBY, mala)) {
      return Response.redirect('https://' + DOMENA + SOUBORY_SLUZBY[mala], 302);
    }
    if (NEVYDAVAT.includes(mala) || mala.startsWith('/netlify/')) {
      return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }

    // me78: deník se zapnutými vyhledávači má vlastní sitemap a robots.txt.
    // Bez souhlasu sitemap není a robots.txt zůstává společný z Netlify.
    if (request.method === 'GET' && mala === '/sitemap.xml') {
      try { return await mapaDeniku(sub, host, ctx); }
      catch (e) { return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }); }
    }
    // me557: RSS feed of the journal
    if ((request.method === 'GET' || request.method === 'HEAD') && CESTY_FEEDU.includes(mala.replace(/\/+$/, '') || '/')) {
      try { return await feedDeniku(sub, host, ctx); }
      catch (e) { return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }); }
    }
    if (request.method === 'GET' && mala === '/robots.txt') {
      try {
        const u = await udajeDeniku(sub, ctx);
        if (u && u.index) {
          return new Response('User-agent: *\nDisallow: /.netlify/\n\nSitemap: https://' + host + '/sitemap.xml\n',
            { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
        }
      } catch (e) {}
    }

    // Soubory aplikace a funkce se berou z kořene webu, stránky deníku z /jmeno/…
    const posledni = cesta.split('/').pop() || '';
    const jeSoubor = cesta.startsWith('/js/') || cesta.startsWith('/.netlify/') || posledni.includes('.');
    const cil = PUVOD + (jeSoubor ? cesta : '/' + sub + (cesta === '/' ? '' : cesta)) + url.search;

    const dotaz = new Request(cil, request);
    dotaz.headers.set('X-Forwarded-Host', host);
    // me404: stránku deníku Worker přepisuje (údaje, u blogu i text a lišta), ale Netlify zná jen
    // app.html a jeho ETag. Prohlížeč se pak ptal „změnilo se?“, Netlify odpověděl 304 a prohlížeč
    // ukázal starou uloženou stránku (třeba předvykreslení ještě bez lišty). Proto se u stránek
    // neptá podmíněně a hotová stránka žádný ETag nenese.
    if (!jeSoubor) { dotaz.headers.delete('If-None-Match'); dotaz.headers.delete('If-Modified-Since'); }
    const odpoved = await fetch(dotaz, { redirect: 'manual' });

    // Přesměrování z Netlify (třeba doplnění lomítka) nesmí návštěvníka
    // vyvést na adresu netlify.app: vrať ho na jeho subdoménu.
    const kam = odpoved.headers.get('Location');
    if (kam && odpoved.status >= 300 && odpoved.status < 400) {
      const novy = new URL(kam, cil);
      if (novy.origin === PUVOD) {
        let p = novy.pathname;
        if (p === '/' + sub) p = '/'; else if (p.startsWith('/' + sub + '/')) p = p.slice(sub.length + 1);
        const hlavicky = new Headers(odpoved.headers);
        hlavicky.set('Location', 'https://' + host + p + novy.search);
        return new Response(null, { status: odpoved.status, headers: hlavicky });
      }
    }
    // Stránka deníku (ne soubor): doplň údaje pro vyhledávače a náhledy.
    if (!jeSoubor && request.method === 'GET' && odpoved.status === 200
        && (odpoved.headers.get('Content-Type') || '').includes('text/html')) {
      try {
        const u = await udajeDeniku(sub, ctx);
        if (u) {
          const udaje = {
            index: u.index,
            titulek: u.titulek || (host.endsWith('.' + DOMENA) ? sub + ' · nothings.me' : host),
            popis: u.popis,
            adresa: 'https://' + host + (bezLomitka === '/' ? '/' : bezLomitka),
            clanek: false, obrazek: '',
            feed: 'https://' + host + '/feed.xml',
            profily: u.profily || [],
            domov: 'https://' + host + '/'
          };
          udaje.feedNazev = udaje.titulek;
          udaje.jmenoDeniku = udaje.titulek;
          udaje.popisDeniku = u.popis || '';
          // Adresa z jednoho úseku může být záznam: pak platí jeho údaje.
          const usek = bezLomitka.slice(1);
          if (SLUG.test(usek)) {
            const z = await udajeZaznamu(sub, usek, ctx);
            if (z && z.je) {
              udaje.clanek = true;
              if (z.titulek) udaje.titulek = z.titulek;
              if (z.popis) udaje.popis = z.popis;
              udaje.obrazek = z.obrazek || '';
              udaje.nazevZaznamu = z.titulek || '';
              udaje.datum = z.datum || '';
            }
          }
          let hotova = sUdaji(odpoved, udaje);
          // me399: blog dostane text článku nebo stránky rovnou v HTML
          if (PREDEM_DENIKY.includes(sub) && SLUG.test(usek)) {
            try {
              const o = await obsahPredem(sub, usek, ctx);
              if (o && o.druh) hotova = sPredem(hotova, htmlPredem(o, JMENO_PRO_STITEK(sub, host)), sub === 'blog', o.druh);
            } catch (e) {}
          }
          return bezValidatoru(hotova);
        }
      } catch (e) {}
    }
    if (!jeSoubor && (odpoved.headers.get('Content-Type') || '').includes('text/html')) return bezValidatoru(odpoved);
    return odpoved;
  }
}
