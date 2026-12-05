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

// Lumen – serverový náhled + čtečka článků.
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
  try {
    await requireAllowedUser(event.headers || {});
  } catch (e) {
    return { statusCode: 401, headers, body: JSON.stringify({ error: 'unauthorized' }) };
  }
  try {
    const res = await fetchPublic(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'cs,en;q=0.8'
      }
    });
    const type = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || (type && !/(?:text\/html|application\/(?:xhtml\+xml|xml)|text\/xml)/i.test(type))) {
      if (res.body) await res.body.cancel().catch(() => {});
      return { statusCode: 200, headers, body: JSON.stringify({ error: 'unsupported_response' }) };
    }
    const finalUrl = res.url || url;
    const html = await readTextLimited(res, MAX_HTML_BYTES);
    // rozpoznání blokační / ověřovací stránky (Cloudflare apod.) → radši chyba než balast
    const blocked = res.status === 403 || res.status === 429 || res.status === 503 ||
      /Attention Required!|cf-browser-verification|_cf_chl|Just a moment\.\.\.|Enable JavaScript and cookies to continue|you have been blocked|Access denied|Please verify you are a human/i.test(html.slice(0, 6000));
    if (blocked) return { statusCode: 200, headers, body: JSON.stringify({ error: 'blocked' }) };
    const out = extract(html, finalUrl, metaOnly);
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

async function readTextLimited(res, maxBytes) {
  const declared = Number(res.headers.get('content-length') || 0);
  if (declared > maxBytes) throw new Error('response_too_large');
  if (!res.body || !res.body.getReader) {
    const text = await res.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) throw new Error('response_too_large');
    return text;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    size += part.value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new Error('response_too_large');
    }
    text += decoder.decode(part.value, { stream: true });
  }
  return text + decoder.decode();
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
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36' }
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
function decode(s) {
  return (s || '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&apos;/g, "'").replace(/&nbsp;/g, ' ');
}
function abs(u, base) {
  try {
    const parsed = new URL(u, base);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : '';
  } catch (e) { return ''; }
}
function meta(html, names) {
  for (const n of names) {
    const re = new RegExp('<meta[^>]+(?:property|name)=["\']' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '["\'][^>]*>', 'i');
    const m = html.match(re);
    if (m) { const c = m[0].match(/content=["']([^"']*)["']/i); if (c && c[1]) return decode(c[1]).trim(); }
  }
  return '';
}

function extract(html, url, metaOnly) {
  const title = meta(html, ['og:title', 'twitter:title']) || decode(((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '')).trim();
  const byline = meta(html, ['author', 'article:author']);
  const description = meta(html, ['og:description', 'twitter:description', 'description']);
  let image = meta(html, ['og:image', 'twitter:image', 'twitter:image:src']);
  if (image) image = abs(image, url);
  // záložní obrázek = největší rozumná fotka z hlavního obsahu (kdyby og:image neexistoval/nenačítal se)
  let contentImage = '';
  {
    const region = (html.match(/<article[\s\S]*?<\/article>/i) || html.match(/<main[\s\S]*?<\/main>/i) || [html])[0];
    const imgs = region.match(/<img[^>]+>/ig) || [];
    let best = '', bestW = 0;
    for (const tag of imgs) {
      const sm = tag.match(/(?:data-src|data-original|src)=["']([^"']+)["']/i);
      if (!sm) continue;
      const u = abs(sm[1], url);
      if (/sprite|logo|icon|avatar|favicon|pixel|1x1|blank|placeholder|\.svg(\?|$)/i.test(u)) continue;
      // odhad šířky z URL (např. w-1180) nebo atributu width – přeskoč malé (avatary/ikony)
      let w = 0;
      const wu = u.match(/[?&/]w-?(\d{2,4})/i);
      if (wu) w = +wu[1];
      const wa = tag.match(/width=["']?(\d{2,4})/i);
      if (wa) w = Math.max(w, +wa[1]);
      if (w && w < 300) continue;
      if (!best) best = u;
      if (w > bestW) { bestW = w; best = u; }
    }
    contentImage = best;
  }
  const result = { title, byline, image, contentImage, description, url };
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
