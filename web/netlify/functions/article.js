const crypto = require('node:crypto');
const dns = require('node:dns').promises;
const net = require('node:net');

// nothings.me: ID projektu Firebase. Bud ho sem vepis misto TVUJ-PROJECT-ID,
// nebo ho nastav v Netlify jako promennou prostredi FIREBASE_PROJECT_ID.
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'nothings-me';
// Funkci smi volat jen ucet, ktery ma na nothings.me zalozeny denik.
// Overuje se to dotazem do Firestore tokenem volajiciho: dokument ucty/<uid>
// smi podle pravidel precist jen jeho majitel, takze uspesne cteni = ma denik.
const denikCache = new Map(); // uid -> cas, do kdy overeni plati
const GOOGLE_CERTS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const MAX_HTML_BYTES = 2 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 9000;
const MAX_REDIRECTS = 4;
let certCache = { expiresAt: 0, values: null };
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const PREVIEW_UA = 'Mozilla/5.0 (compatible; nothings-preview/1.0; +https://nothings.me)';
const BLOCK_RE = /Attention Required!|cf-browser-verification|_cf_chl|Just a moment\.\.\.|Enable JavaScript and cookies to continue|you have been blocked|Access denied|Please verify you are a human/i;

// Náhled odkazu + čtečka článků (původně z Lumenu, me579 přepsané čtení stránek).
// Stáhne stránku (server-side, bez CORS), vytáhne metadata (název, obrázek, popis)
// a pročistí hlavní text do čitelné podoby. Vrací JSON.
exports.handler = async event => {
  if (event.httpMethod && event.httpMethod !== 'GET') {
    return { statusCode: 405, headers: { Allow: 'GET', 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify({ error: 'method_not_allowed' }) };
  }
  const url = (event.queryStringParameters && event.queryStringParameters.url) || '';
  const metaOnly = (event.queryStringParameters && event.queryStringParameters.meta) === '1';
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'private, max-age=300',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Vary': 'Authorization'
  };
  if (!/^https?:\/\//i.test(url) || url.length > 2048) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'bad url' }) };
  }
  let kdo;
  try {
    kdo = await requireAllowedUser(event.headers || {});
  } catch (e) {
    return { statusCode: 401, headers, body: JSON.stringify({ error: 'unauthorized' }) };
  }
  // me587: daily cap per account, so nobody can use up the site's function quota on purpose
  if (!(await vejdeSeDoLimitu(String(kdo.sub)))) {
    return { statusCode: 429, headers, body: JSON.stringify({ error: 'limit' }) };
  }
  try {
    // me579: nejdřív jako prohlížeč; když web vrátí ověřovací stránku nebo 403/429/503,
    // ještě jednou s poctivým označením náhledového robota (Cloudflare a spol. ho často pustí).
    let page = await loadPage(url, BROWSER_UA, metaOnly);
    if (page.error === 'blocked' || page.error === 'unsupported_response') {
      const znovu = await loadPage(url, PREVIEW_UA, metaOnly).catch(() => null);
      if (znovu && !znovu.error) page = znovu;
    }
    if (page.error) return { statusCode: 200, headers, body: JSON.stringify({ error: page.error }) };
    const out = extract(page.html, page.finalUrl, metaOnly);
    // chybí název nebo obrázek: zkus oEmbed, když ho stránka nabízí (Vimeo, SoundCloud, Flickr, blogy…)
    if ((!out.image || !out.title) && out.oembed) {
      const o = await fetchOembed(out.oembed).catch(() => null);
      if (o) {
        if (!out.title && o.title) out.title = o.title;
        if (!out.image && o.image) out.image = o.image;
        if (!out.byline && o.author) out.byline = o.author;
        if (!out.siteName && o.provider) out.siteName = o.provider;
      }
    }
    delete out.oembed;
    // ověř, že náhledový obrázek opravdu jde načíst; jinak vezmi obrázek z obsahu článku
    if (out.image || out.contentImage) {
      if (!(await imgOk(out.image))) {
        out.image = (await imgOk(out.contentImage)) ? out.contentImage : (out.image || out.contentImage || '');
      }
    }
    if (!metaOnly) {
      const textLen = (out.html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
      if (textLen < 200) return { statusCode: 200, headers, body: JSON.stringify({ error: 'thin', title: out.title, image: out.image, description: out.description, url: out.url }) };
    }
    return { statusCode: 200, headers, body: JSON.stringify(out) };
  } catch (e) {
    console.warn('article fetch failed:', e && e.message || e);
    return { statusCode: 200, headers, body: JSON.stringify({ error: 'fetch_failed' }) };
  }
};

function decodeBase64Url(value) {
  const normalized = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '='), 'base64');
}

async function getGoogleCerts() {
  if (certCache.values && certCache.expiresAt > Date.now()) return certCache.values;
  const response = await fetch(GOOGLE_CERTS_URL, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('cert_fetch_failed');
  const values = await response.json();
  const cacheControl = response.headers.get('cache-control') || '';
  const maxAge = Number((cacheControl.match(/max-age=(\d+)/i) || [])[1] || 1800);
  certCache = { values, expiresAt: Date.now() + Math.max(300, maxAge - 60) * 1000 };
  return values;
}

async function requireAllowedUser(headers) {
  const auth = String(headers.authorization || headers.Authorization || '');
  const match = auth.match(/^Bearer\s+([^\s]+)$/i);
  if (!match) throw new Error('missing_token');
  const parts = match[1].split('.');
  if (parts.length !== 3) throw new Error('bad_token');
  const header = JSON.parse(decodeBase64Url(parts[0]).toString('utf8'));
  const payload = JSON.parse(decodeBase64Url(parts[1]).toString('utf8'));
  if (header.alg !== 'RS256' || !header.kid) throw new Error('bad_token');
  const certs = await getGoogleCerts();
  const cert = certs[header.kid];
  if (!cert) throw new Error('unknown_key');
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(parts[0] + '.' + parts[1]);
  verifier.end();
  if (!verifier.verify(cert, decodeBase64Url(parts[2]))) throw new Error('bad_signature');
  const now = Math.floor(Date.now() / 1000);
  if (payload.aud !== FIREBASE_PROJECT_ID ||
      payload.iss !== 'https://securetoken.google.com/' + FIREBASE_PROJECT_ID ||
      !payload.sub || String(payload.sub).length > 128 ||
      typeof payload.exp !== 'number' || payload.exp <= now ||
      typeof payload.iat !== 'number' || payload.iat > now + 60 ||
      payload.email_verified !== true) {
    throw new Error('invalid_claims');
  }
  await requireJournal(match[1], String(payload.sub));
  return payload;
}

async function requireJournal(idToken, uid) {
  const ted = Date.now();
  if ((denikCache.get(uid) || 0) > ted) return;
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) throw new Error('bad_uid');
  const adresa = 'https://firestore.googleapis.com/v1/projects/' + FIREBASE_PROJECT_ID +
    '/databases/(default)/documents/ucty/' + uid + '?mask.fieldPaths=jmeno';
  const res = await fetch(adresa, { headers: { Authorization: 'Bearer ' + idToken } });
  if (res.status !== 200) throw new Error('no_journal');
  if (denikCache.size > 5000) denikCache.clear();
  denikCache.set(uid, ted + 10 * 60 * 1000);
}

// me587: DAILY CAP. One account may ask for at most LIMIT_NAHLEDU previews and articles a day.
// Counted in Firestore (limity-nahledu/<uid>-<day>) with an atomic increment, written by the
// service account (rules keep clients out). If counting fails, the preview still goes through:
// the cap is a safety net, a broken counter must not break link previews.
const LIMIT_NAHLEDU = 300;
let _token = null;
async function vejdeSeDoLimitu(uid, f = globalThis.fetch, ted = Date.now()) {
  if (!process.env.FIREBASE_SA_JSON || !/^[A-Za-z0-9_-]{1,128}$/.test(uid)) return true;
  try {
    if (!_token) _token = require('./posli-odkaz.js')._token;
    const den = new Date(ted).toISOString().slice(0, 10).replace(/-/g, '');
    const koren = 'projects/' + FIREBASE_PROJECT_ID + '/databases/(default)/documents';
    const r = await f('https://firestore.googleapis.com/v1/' + koren + ':commit', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + await _token(f), 'Content-Type': 'application/json' },
      body: JSON.stringify({ writes: [{
        update: { name: koren + '/limity-nahledu/' + uid + '-' + den, fields: { vyprsi: { timestampValue: new Date(ted + 2 * 86400000).toISOString() } } },
        updateMask: { fieldPaths: ['vyprsi'] },
        updateTransforms: [{ fieldPath: 'pocet', increment: { integerValue: '1' } }]
      }] })
    });
    if (!r.ok) return true;
    const j = await r.json();
    const n = Number((((j.writeResults || [])[0] || {}).transformResults || [])[0] && j.writeResults[0].transformResults[0].integerValue);
    return !(n > LIMIT_NAHLEDU);
  } catch (e) {
    console.warn('article limit:', e && e.message || e);
    return true;
  }
}
exports._vejdeSeDoLimitu = vejdeSeDoLimitu;

// me579: stáhne stránku a vrátí { html, finalUrl } nebo { error }.
// U náhledu (metaOnly) se čte jen do konce <head>, pokud v něm už je název i obrázek.
async function loadPage(url, ua, metaOnly) {
  const res = await fetchPublic(url, {
    headers: {
      'User-Agent': ua,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'cs,en;q=0.8'
    }
  });
  const type = (res.headers.get('content-type') || '').toLowerCase();
  if (type && !/(?:text\/html|application\/(?:xhtml\+xml|xml)|text\/xml)/i.test(type)) {
    if (res.body) await res.body.cancel().catch(() => {});
    return { error: 'unsupported_response' };
  }
  const bad = !res.ok;
  const buf = await readBytesLimited(res, MAX_HTML_BYTES, metaOnly && !bad);
  const html = decodeHtml(buf, type);
  const finalUrl = res.url || url;
  const head = html.slice(0, 20000);
  const maMeta = /<meta[^>]+(?:property|name)\s*=\s*["']?(?:og:title|og:image|twitter:title)/i.test(head);
  // ověřovací / blokační stránka → radši chyba než balast; stránka s metadaty ale projde
  if ((res.status === 403 || res.status === 429 || res.status === 503 || BLOCK_RE.test(html.slice(0, 6000))) && !maMeta) return { error: 'blocked' };
  if (bad && !maMeta) return { error: 'unsupported_response' };
  return { html, finalUrl };
}

// Čte odpověď po kouscích do limitu. stopAtHead: skončí za </head>, když hlavička
// už obsahuje název i obrázek (šetří čas i přenos u velkých stránek).
async function readBytesLimited(res, maxBytes, stopAtHead) {
  const declared = Number(res.headers.get('content-length') || 0);
  if (declared > maxBytes && !stopAtHead) throw new Error('response_too_large');
  if (!res.body || !res.body.getReader) {
    const b = Buffer.from(await res.arrayBuffer());
    if (b.length > maxBytes) throw new Error('response_too_large');
    return b;
  }
  const reader = res.body.getReader();
  const parts = [];
  let size = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    size += part.value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      if (stopAtHead) break; // na náhled stačí, co už máme
      throw new Error('response_too_large');
    }
    parts.push(Buffer.from(part.value));
    if (stopAtHead) {
      const sofar = Buffer.concat(parts).toString('latin1');
      const konec = sofar.search(/<\/head\s*>/i);
      if (konec !== -1) {
        const hl = sofar.slice(0, konec);
        if (/(?:og:title|twitter:title)/i.test(hl) && /(?:og:image|twitter:image)/i.test(hl)) {
          await reader.cancel().catch(() => {});
          break;
        }
      }
    }
  }
  return Buffer.concat(parts);
}

// Kódování: hlavička Content-Type → BOM → <meta charset> / http-equiv → UTF-8.
// Starší české weby jsou často ve windows-1250 nebo iso-8859-2; bez tohohle z nich lezla rozsypaná diakritika.
function decodeHtml(buf, contentType) {
  let cs = ((contentType || '').match(/charset\s*=\s*["']?([\w.:-]+)/i) || [])[1] || '';
  if (!cs) {
    if (buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF) cs = 'utf-8';
    else if (buf[0] === 0xFF && buf[1] === 0xFE) cs = 'utf-16le';
    else if (buf[0] === 0xFE && buf[1] === 0xFF) cs = 'utf-16be';
  }
  if (!cs) {
    const zacatek = buf.subarray(0, 4096).toString('latin1');
    cs = (zacatek.match(/<meta[^>]+charset\s*=\s*["']?\s*([\w.:-]+)/i) || [])[1] || '';
  }
  cs = (cs || 'utf-8').toLowerCase();
  if (cs === 'cp1250' || cs === 'win-1250') cs = 'windows-1250';
  try { return new TextDecoder(cs).decode(buf); }
  catch (e) { return new TextDecoder('utf-8').decode(buf); }
}

async function fetchOembed(href) {
  const res = await fetchPublic(href, { headers: { 'User-Agent': PREVIEW_UA, Accept: 'application/json' } });
  if (!res.ok) { if (res.body) await res.body.cancel().catch(() => {}); return null; }
  const txt = decodeHtml(await readBytesLimited(res, 256 * 1024, false), 'charset=utf-8');
  const j = JSON.parse(txt);
  if (!j || typeof j !== 'object') return null;
  const s = v => (typeof v === 'string' ? decode(v).trim().slice(0, 600) : '');
  return { title: s(j.title), image: httpsImg(abs(s(j.thumbnail_url), href)), author: s(j.author_name), provider: s(j.provider_name) };
}

async function fetchPublic(rawUrl, options, redirectCount) {
  const count = redirectCount || 0;
  if (count > MAX_REDIRECTS) throw new Error('too_many_redirects');
  const target = await assertPublicUrl(rawUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  let res;
  try {
    res = await fetch(target.href, { ...options, redirect: 'manual', signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
  if ([301, 302, 303, 307, 308].includes(res.status)) {
    const location = res.headers.get('location');
    if (!location) throw new Error('redirect_without_location');
    if (res.body) await res.body.cancel().catch(() => {});
    return fetchPublic(new URL(location, target).href, options, count + 1);
  }
  return res;
}

async function assertPublicUrl(rawUrl) {
  let parsed;
  try { parsed = new URL(rawUrl); } catch (e) { throw new Error('bad_url'); }
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error('bad_url');
  if (parsed.port && !['80', '443'].includes(parsed.port)) throw new Error('blocked_port');
  const host = parsed.hostname.replace(/\.$/, '').toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) throw new Error('blocked_host');
  const resolved = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true, verbatim: true });
  if (!resolved.length || resolved.some(x => isPrivateAddress(x.address))) throw new Error('blocked_host');
  return parsed;
}

function isPrivateAddress(address) {
  const value = String(address || '').toLowerCase().split('%')[0];
  const mappedHex = value.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (mappedHex) {
    const high = parseInt(mappedHex[1], 16);
    const low = parseInt(mappedHex[2], 16);
    return isPrivateAddress([high >> 8, high & 255, low >> 8, low & 255].join('.'));
  }
  if (value.startsWith('::ffff:')) return isPrivateAddress(value.slice(7));
  if (net.isIP(value) === 4) {
    const p = value.split('.').map(Number);
    return p[0] === 0 || p[0] === 10 || p[0] === 127 || p[0] >= 224 ||
      (p[0] === 100 && p[1] >= 64 && p[1] <= 127) ||
      (p[0] === 169 && p[1] === 254) ||
      (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
      (p[0] === 192 && (p[1] === 0 || p[1] === 168)) ||
      (p[0] === 198 && (p[1] === 18 || p[1] === 19 || p[1] === 51 && p[2] === 100)) ||
      (p[0] === 203 && p[1] === 0 && p[2] === 113);
  }
  if (net.isIP(value) === 6) {
    return value === '::' || value === '::1' || value.startsWith('fc') || value.startsWith('fd') ||
      /^fe[89ab]/.test(value) || value.startsWith('ff') || value.startsWith('2001:db8:');
  }
  return true;
}

// rychlé ověření, že URL vrací obrázek (HTTP 200 + content-type image/*)
async function imgOk(u) {
  if (!/^https?:\/\//i.test(u || '')) return false;
  try {
    let r = await fetchPublic(u, {
      method: 'HEAD',
      headers: { 'User-Agent': BROWSER_UA }
    });
    let ok = r.ok && /^image\//i.test(r.headers.get('content-type') || '');
    if (r.body) await r.body.cancel().catch(() => {});
    if (!ok && [403, 405].includes(r.status)) {
      r = await fetchPublic(u, { method: 'GET', headers: { 'User-Agent': 'Mozilla/5.0', Range: 'bytes=0-1023' } });
      ok = r.ok && /^image\//i.test(r.headers.get('content-type') || '');
      if (r.body) await r.body.cancel().catch(() => {});
    }
    return ok;
  } catch (e) { return false; }
}
const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…',
  laquo: '«', raquo: '»', bdquo: '„', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', sbquo: '‚', copy: '©', reg: '®', trade: '™',
  middot: '·', bull: '•', times: '×', euro: '€', shy: '' };
function decode(s) {
  return String(s || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n < 0x110000 && !(n >= 0xD800 && n <= 0xDFFF) ? String.fromCodePoint(n) : '';
    }
    const v = ENTITY[e.toLowerCase()];
    return v === undefined ? m : v;
  });
}
const clean = s => decode(s).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
function abs(u, base) {
  const v = String(u || '').trim();
  if (!v) return ''; // prázdná hodnota by se jinak stala adresou samotné stránky
  try {
    const parsed = new URL(v, base);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : '';
  } catch (e) { return ''; }
}
// CSP appky pouští obrázky jen přes https; http obrázek by se nezobrazil
const httpsImg = u => (u && /^http:\/\//i.test(u) ? 'https://' + u.slice(7) : u || '');

// me579: atributy značky. Hodnota v uvozovkách smí obsahovat ten druhý druh uvozovek
// (dřív „Hrabal's Praha“ skončilo jako „Hrabal“).
function attrs(tag) {
  const out = {};
  const re = /([a-z_:][-a-z0-9_:.]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/gi;
  const telo = tag.replace(/^<\s*[a-z0-9]+/i, '').replace(/\/?>$/, '');
  let m;
  while ((m = re.exec(telo))) {
    const k = m[1].toLowerCase();
    if (!(k in out)) out[k] = m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4] !== undefined ? m[4] : '';
  }
  return out;
}
function collectMeta(html) {
  const map = {};
  const tags = html.match(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi) || [];
  for (const t of tags) {
    const a = attrs(t);
    const key = (a.property || a.name || a.itemprop || '').toLowerCase().trim();
    const val = a.content !== undefined ? a.content : a.value;
    if (key && val && !(key in map)) map[key] = clean(val);
  }
  return map;
}
const pick = (m, names) => { for (const n of names) if (m[n]) return m[n]; return ''; };

// JSON-LD (schema.org): články, produkty, knihy, události… Bere první rozumný objekt.
function jsonLd(html) {
  const out = {};
  const bloky = html.match(/<script[^>]+type\s*=\s*["']?application\/ld\+json["']?[^>]*>[\s\S]*?<\/script>/gi) || [];
  const imgOf = v => {
    if (!v) return '';
    if (typeof v === 'string') return v;
    if (Array.isArray(v)) return imgOf(v[0]);
    return typeof v === 'object' ? (v.url || v.contentUrl || v['@id'] || '') : '';
  };
  const nameOf = v => {
    if (!v) return '';
    if (typeof v === 'string') return v;
    if (Array.isArray(v)) return v.map(nameOf).filter(Boolean).slice(0, 3).join(', ');
    return typeof v === 'object' ? (v.name || '') : '';
  };
  const visit = (o, depth) => {
    if (!o || typeof o !== 'object' || depth > 4) return;
    if (Array.isArray(o)) { o.forEach(x => visit(x, depth + 1)); return; }
    if (o['@graph']) visit(o['@graph'], depth + 1);
    const typ = [].concat(o['@type'] || []).join(' ');
    if (/WebSite|Organization|BreadcrumbList|SearchAction|ImageObject|Person/i.test(typ) && !/Article|Posting|Product|Book|Event|Recipe|Movie|Music|Video|Creative/i.test(typ)) {
      if (/WebSite|Organization/i.test(typ) && o.name && !out.siteName) out.siteName = String(o.name);
      return;
    }
    if (!out.title && (o.headline || o.name)) out.title = String(o.headline || o.name);
    if (!out.description && o.description) out.description = String(o.description);
    if (!out.image) out.image = imgOf(o.image || o.thumbnailUrl);
    if (!out.author) out.author = nameOf(o.author || o.creator || o.byArtist);
    if (!out.siteName && o.publisher) out.siteName = nameOf(o.publisher);
  };
  for (const b of bloky.slice(0, 8)) {
    const txt = b.replace(/^<script[^>]*>/i, '').replace(/<\/script>$/i, '').trim();
    try { visit(JSON.parse(txt), 0); } catch (e) { /* rozbitý JSON-LD se přeskočí */ }
  }
  for (const k of Object.keys(out)) out[k] = clean(out[k]);
  return out;
}

// „Název článku | iDNES.cz“ → „Název článku“. Jen když za oddělovačem je jméno webu
// (nebo u <title> krátký konec za svislou čarou), aby se neusekl skutečný název.
function trimSiteName(title, siteName, zTitle) {
  if (!title) return title;
  const sep = '\\s+(?:\\||-|–|—|·|::|»)\\s+';
  if (siteName) {
    const esc = siteName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const t = title.replace(new RegExp(sep + esc + '\\s*$', 'i'), '').replace(new RegExp('^' + esc + sep, 'i'), '');
    if (t.length >= 4) return t;
  }
  if (zTitle) {
    const m = title.match(/^(.{12,}?)\s+[|·]\s+[^|·]{2,40}$/);
    if (m) return m[1];
  }
  return title;
}

function extract(html, url, metaOnly) {
  const m = collectMeta(html);
  const ld = jsonLd(html);
  const links = (html.match(/<link\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi) || []).map(attrs);
  const siteName = pick(m, ['og:site_name', 'application-name', 'twitter:site']).replace(/^@/, '') || ld.siteName || '';
  let title = pick(m, ['og:title', 'twitter:title']);
  let zTitle = false;
  if (!title) title = ld.title || '';
  if (!title) { title = clean((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || ''); zTitle = true; }
  title = trimSiteName(title, siteName, zTitle).slice(0, 300);
  const byline = pick(m, ['author', 'article:author', 'twitter:creator']).replace(/^https?:\/\/\S+$/, '') || ld.author || '';
  let description = pick(m, ['og:description', 'twitter:description', 'description']) || ld.description || '';
  if (!description) {
    // poslední záchrana: první delší odstavec textu
    const reg = (html.match(/<article[\s\S]*?<\/article>/i) || html.match(/<main[\s\S]*?<\/main>/i) || [html])[0];
    for (const p of (reg.match(/<p\b[^>]*>[\s\S]*?<\/p>/gi) || []).slice(0, 30)) {
      const t = clean(p.replace(/<[^>]+>/g, ' '));
      if (t.length >= 80) { description = t; break; }
    }
  }
  if (description.length > 400) description = description.slice(0, 400).replace(/\s+\S*$/, '') + '…';
  const imgLink = (links.find(a => /(^|\s)image_src(\s|$)/i.test(a.rel || '')) || {}).href || '';
  let image = pick(m, ['og:image:secure_url', 'og:image', 'og:image:url', 'twitter:image', 'twitter:image:src', 'image', 'thumbnailurl']) || ld.image || imgLink;
  image = httpsImg(abs(image, url));
  const oe = links.find(a => /alternate/i.test(a.rel || '') && /json\+oembed/i.test(a.type || '') && a.href);
  const oembed = oe ? abs(decode(oe.href), url) : '';
  // záložní obrázek = největší rozumná fotka z hlavního obsahu (kdyby og:image neexistoval/nenačítal se)
  let contentImage = '';
  {
    const region = (html.match(/<article[\s\S]*?<\/article>/i) || html.match(/<main[\s\S]*?<\/main>/i) || [html])[0];
    const imgs = region.match(/<img\b(?:[^>"']|"[^"]*"|'[^']*')*>/ig) || [];
    let best = '', bestW = 0;
    for (const tag of imgs) {
      const at = attrs(tag);
      const raw = at['data-src'] || at['data-original'] || at['data-lazy-src'] || at.src || '';
      if (!raw || /^data:/i.test(raw)) continue;
      const u = abs(decode(raw), url);
      if (!u || /sprite|logo|icon|avatar|favicon|pixel|1x1|blank|placeholder|\.svg(\?|$)/i.test(u)) continue;
      // odhad šířky z URL (např. w-1180) nebo atributu width – přeskoč malé (avatary/ikony)
      let w = 0;
      const wu = u.match(/[?&/]w-?(\d{2,4})/i);
      if (wu) w = +wu[1];
      if (/^\d{2,4}$/.test(at.width || '')) w = Math.max(w, +at.width);
      if (w && w < 300) continue;
      if (!best) best = u;
      if (w > bestW) { bestW = w; best = u; }
    }
    contentImage = httpsImg(best);
  }
  const result = { title, byline, image, contentImage, description, siteName, url, oembed };
  if (metaOnly) return result;

  // hlavní obsah: nejdřív <article>, pak <main>, pak <body>
  const artM = html.match(/<article[\s\S]*?<\/article>/i);
  const mainM = html.match(/<main[\s\S]*?<\/main>/i);
  const bodyM = html.match(/<body[\s\S]*?<\/body>/i);
  let body = artM ? artM[0] : mainM ? mainM[0] : bodyM ? bodyM[0] : html;

  body = body
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, '')
    .replace(/<svg[\s\S]*?<\/svg>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, '')
    .replace(/<header[\s\S]*?<\/header>/gi, '')
    .replace(/<footer[\s\S]*?<\/footer>/gi, '')
    .replace(/<aside[\s\S]*?<\/aside>/gi, '')
    .replace(/<form[\s\S]*?<\/form>/gi, '');

  const allowed = /^(p|h1|h2|h3|h4|ul|ol|li|blockquote|a|b|strong|i|em|img|br|figure|figcaption|pre|code)$/i;
  body = body.replace(/<(\/?)([a-z0-9]+)((?:[^>"']|"[^"]*"|'[^']*')*)>/gi, (m, slash, tag, attrs) => {
    const t = tag.toLowerCase();
    if (!allowed.test(t)) return '';
    if (slash) return '</' + t + '>';
    if (t === 'a') { const h = (attrs.match(/href=["']([^"']*)["']/i) || [])[1]; return '<a href="' + abs(h || '#', url) + '" target="_blank" rel="noopener">'; }
    if (t === 'img') { const s = (attrs.match(/(?:data-src|data-original|src)=["']([^"']*)["']/i) || [])[1]; return s ? '<img src="' + abs(s, url) + '">' : ''; }
    return '<' + t + '>';
  });

  body = body
    .replace(/(<br\s*\/?>\s*){2,}/gi, '<br>')
    .replace(/<p>\s*(<br>)?\s*<\/p>/gi, '')
    .replace(/[\t ]{2,}/g, ' ')
    .trim();

  result.html = body;
  return result;
}
