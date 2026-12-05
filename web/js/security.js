/* ============================================================
   Bezpečné HTML pro záznamy, náhledy a čtečku článků.
   DOMPurify provede první průchod, místní pravidla pak omezí URL,
   styly a prvky přesně na funkce, které aplikace používá.
   ============================================================ */
const SAFE_RICH_TAGS = new Set([
  'A', 'B', 'BLOCKQUOTE', 'BR', 'CODE', 'DEL', 'DIV', 'EM', 'FIGCAPTION',
  'FIGURE', 'FONT', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HR', 'I', 'IFRAME',
  'IMG', 'INS', 'LI', 'MARK', 'OL', 'P', 'PATH', 'PRE', 'S', 'SMALL', 'SOURCE',
  'SPAN', 'STRIKE', 'STRONG', 'SUB', 'SUP', 'SVG', 'U', 'UL', 'VIDEO'
]);

const DROP_RICH_TAGS = new Set([
  'APPLET', 'BASE', 'BUTTON', 'EMBED', 'FORM', 'INPUT', 'LINK', 'META',
  'NOSCRIPT', 'OBJECT', 'OPTION', 'SCRIPT', 'SELECT', 'STYLE', 'TEMPLATE',
  'TEXTAREA'
]);

const SAFE_RICH_ATTRS = [
  'alt', 'aria-hidden', 'class', 'color', 'contenteditable',
  'controls', 'd', 'data-fallback-src', 'data-fb', 'data-hid', 'data-jid',
  'data-shot', 'data-url', 'data-ytid', 'data-kol', 'data-stitek', 'data-pocet', 'data-ids', 'dir', 'face', 'fill', 'focusable', 'allowfullscreen',
  'height', 'href', 'lang', 'loading', 'loop', 'muted', 'playsinline', 'poster',
  'preload', 'referrerpolicy', 'rel', 'size', 'src', 'style',
  'target', 'title', 'type', 'viewbox', 'width'
];

const SAFE_DATA_ATTRS = new Set([
  'data-fallback-src', 'data-fb', 'data-hid', 'data-jid', 'data-shot',
  'data-url', 'data-ytid',
  'data-kol', 'data-stitek', 'data-pocet', 'data-ids' // me569/me571: Posts block on a page
]);

const SAFE_STYLE_PROPS = new Set([
  'background-color', 'color', 'font-family', 'font-size', 'font-style',
  'font-weight', 'letter-spacing', 'line-height', 'text-align',
  'text-decoration', 'text-decoration-color', 'text-decoration-line',
  'text-decoration-style', 'text-indent', 'text-transform', 'white-space'
]);

const SAFE_IFRAME_HOST = host => /(^|\.)((youtube(-nocookie)?\.com)|(mapy\.(cz|com)))$/i.test(host || '');

const safeRichUrl = (raw, kind) => {
  const value = String(raw || '').trim().replace(/[\u0000-\u001f\u007f]/g, '');
  if (!value) return '';
  if (kind === 'href' && value.charAt(0) === '#') return value;
  // nothings.me: obrázek vložený přímo do textu (data:…) se nepřijímá. Obešel by
  // limit fotek a nafukoval databázi; fotky patří do úložiště.
  try {
    const parsed = new URL(value, location.origin);
    const protocol = parsed.protocol.toLowerCase();
    if (kind === 'href' && (protocol === 'mailto:' || protocol === 'tel:')) return parsed.href;
    if (protocol !== 'http:' && protocol !== 'https:') return '';
    if (kind === 'iframe' && !SAFE_IFRAME_HOST(parsed.hostname)) return '';
    return parsed.href;
  } catch (e) {
    return '';
  }
};

const sanitizeInlineStyle = el => {
  const kept = [];
  Array.from(el.style || []).forEach(prop => {
    const name = String(prop || '').toLowerCase();
    const value = el.style.getPropertyValue(prop).trim();
    if (!SAFE_STYLE_PROPS.has(name) || !value || /url\s*\(|expression\s*\(|@import|javascript:|behavior\s*:|-moz-binding/i.test(value)) return;
    kept.push(name + ': ' + value);
  });
  return kept.join('; ');
};

// me394: obrázkům bez vlastního popisku dá jako popisek název příspěvku nebo stránky (čtečky, vyhledávače)
const doplnPopiskyFotek = (html, nazev) => {
  const t = String(nazev || '').trim();
  if (!t || !html || !/<img\b/i.test(html)) return html;
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  tpl.content.querySelectorAll('img').forEach(img => { if (!String(img.getAttribute('alt') || '').trim()) img.setAttribute('alt', t); });
  return tpl.innerHTML;
};

const sanitizeRichHtml = html => {
  if (!html) return '';
  const source = String(html);
  const purified = window.DOMPurify && typeof window.DOMPurify.sanitize === 'function'
    ? window.DOMPurify.sanitize(source, {
      ALLOWED_TAGS: Array.from(SAFE_RICH_TAGS, tag => tag.toLowerCase()),
      ALLOWED_ATTR: SAFE_RICH_ATTRS,
      ALLOW_ARIA_ATTR: false,
      ALLOW_DATA_ATTR: false,
      KEEP_CONTENT: true,
      FORBID_TAGS: Array.from(DROP_RICH_TAGS, tag => tag.toLowerCase())
    })
    : source;
  const tpl = document.createElement('template');
  tpl.innerHTML = purified;
  Array.from(tpl.content.querySelectorAll('*')).forEach(el => {
    const tag = el.tagName.toUpperCase();
    if (!SAFE_RICH_TAGS.has(tag)) {
      if (DROP_RICH_TAGS.has(tag)) el.remove();
      else el.replaceWith(...Array.from(el.childNodes));
      return;
    }

    Array.from(el.attributes).forEach(attr => {
      const name = attr.name.toLowerCase();
      const global = ['class', 'title', 'lang', 'dir', 'style', 'contenteditable'].includes(name);
      const tagSpecific =
        (tag === 'A' && ['href', 'target', 'rel'].includes(name)) ||
        (tag === 'IMG' && ['src', 'alt', 'width', 'height', 'loading', 'referrerpolicy'].includes(name)) ||
        (tag === 'VIDEO' && ['src', 'poster', 'controls', 'preload', 'playsinline', 'muted', 'loop'].includes(name)) ||
        (tag === 'SOURCE' && ['src', 'type'].includes(name)) ||
        (tag === 'IFRAME' && ['src', 'loading', 'allow', 'allowfullscreen', 'referrerpolicy'].includes(name)) ||
        (tag === 'SVG' && ['width', 'height', 'viewbox', 'fill', 'aria-hidden', 'focusable'].includes(name)) ||
        (tag === 'PATH' && ['d', 'fill'].includes(name)) ||
        (tag === 'FONT' && ['face', 'size', 'color'].includes(name));
      if (name.startsWith('on') || (!global && !tagSpecific && !SAFE_DATA_ATTRS.has(name))) el.removeAttribute(attr.name);
    });
    // me394: obrázek bez popisku dostane prázdný alt (ozdoba); u příspěvku a stránky ho pak doplní název
    if (tag === 'IMG' && !el.hasAttribute('alt')) el.setAttribute('alt', '');

    if (el.hasAttribute('class')) {
      const classes = String(el.getAttribute('class') || '').split(/\s+/).filter(x => /^[a-z0-9_-]{1,64}$/i.test(x)).slice(0, 24);
      if (classes.length) el.setAttribute('class', classes.join(' ')); else el.removeAttribute('class');
    }
    if (el.hasAttribute('style')) {
      const style = sanitizeInlineStyle(el);
      if (style) el.setAttribute('style', style); else el.removeAttribute('style');
    }
    if (el.hasAttribute('contenteditable') && el.getAttribute('contenteditable') !== 'false') el.removeAttribute('contenteditable');

    ['data-fallback-src', 'data-fb', 'data-shot'].forEach(name => {
      if (!el.hasAttribute(name)) return;
      const safe = safeRichUrl(el.getAttribute(name), 'src');
      if (safe) el.setAttribute(name, safe); else el.removeAttribute(name);
    });
    if (el.hasAttribute('data-url')) {
      const safe = safeRichUrl(el.getAttribute('data-url'), 'href');
      if (/^https?:/i.test(safe)) el.setAttribute('data-url', safe); else el.removeAttribute('data-url');
    }
    if (el.hasAttribute('data-ytid') && !/^[\w-]{11}$/.test(el.getAttribute('data-ytid'))) el.removeAttribute('data-ytid');
    // me569: Posts block: collection id, tag (plain text) and number of cards
    if (el.hasAttribute('data-kol') && !/^[a-z0-9_-]{1,80}$/i.test(el.getAttribute('data-kol'))) el.removeAttribute('data-kol');
    if (el.hasAttribute('data-stitek')) {
      const st = String(el.getAttribute('data-stitek') || '').replace(/[<>"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
      if (st) el.setAttribute('data-stitek', st); else el.removeAttribute('data-stitek');
    }
    if (el.hasAttribute('data-ids')) {
      const ids = String(el.getAttribute('data-ids') || '').split(',').map(x => x.trim()).filter(x => /^[a-z0-9_-]{1,80}$/i.test(x)).slice(0, 24);
      el.setAttribute('data-ids', ids.join(','));
    }
    if (el.hasAttribute('data-pocet') && !/^([1-9]|1[0-9]|2[0-4])$/.test(el.getAttribute('data-pocet'))) el.removeAttribute('data-pocet');
    ['data-jid', 'data-hid'].forEach(name => {
      if (el.hasAttribute(name) && !/^[a-z0-9_-]{1,80}$/i.test(el.getAttribute(name))) el.removeAttribute(name);
    });

    if (tag === 'A') {
      const href = safeRichUrl(el.getAttribute('href'), 'href');
      if (href) {
        el.setAttribute('href', href);
        if (/^https?:/i.test(href)) {
          el.setAttribute('target', '_blank');
          el.setAttribute('rel', 'noopener noreferrer');
        } else {
          el.removeAttribute('target');
          el.removeAttribute('rel');
        }
      } else {
        el.removeAttribute('href');
        el.removeAttribute('target');
        el.removeAttribute('rel');
      }
    }

    if (tag === 'IMG' || tag === 'VIDEO' || tag === 'SOURCE') {
      const src = safeRichUrl(el.getAttribute('src'), 'src');
      if (src) el.setAttribute('src', src); else el.removeAttribute('src');
      if (el.hasAttribute('poster')) {
        const poster = safeRichUrl(el.getAttribute('poster'), 'src');
        if (poster) el.setAttribute('poster', poster); else el.removeAttribute('poster');
      }
    }

    if (tag === 'IFRAME') {
      const src = safeRichUrl(el.getAttribute('src'), 'iframe');
      if (!src) {
        el.remove();
        return;
      }
      el.setAttribute('src', src);
      el.setAttribute('loading', 'lazy');
      el.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      el.removeAttribute('srcdoc');
      el.removeAttribute('allow');
      if (/(^|\.)youtube(-nocookie)?\.com$/i.test(new URL(src).hostname)) {
        el.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
      }
    }

    if (tag === 'FONT') {
      if (el.hasAttribute('size') && !/^[1-7]$/.test(el.getAttribute('size'))) el.removeAttribute('size');
      if (el.hasAttribute('face') && !/^[\w\s,'".-]{1,120}$/.test(el.getAttribute('face'))) el.removeAttribute('face');
      if (el.hasAttribute('color') && /url\s*\(|expression|javascript:/i.test(el.getAttribute('color'))) el.removeAttribute('color');
    }
  });
  return tpl.innerHTML;
};

const sanitizeJournalEntry = entry => {
  if (!entry || typeof entry !== 'object') return entry;
  const safe = { ...entry, notes: sanitizeRichHtml(entry.notes || '') };
  // me83: náhledový obrázek záznamu smí být jen běžná webová adresa (https)
  if ('cover' in entry) {
    const nahled = safeRichUrl(String(entry.cover || ''), 'src');
    safe.cover = /^https:\/\//i.test(nahled) ? nahled : '';
  }
  if (entry.article && typeof entry.article === 'object') {
    safe.article = { ...entry.article, html: sanitizeRichHtml(entry.article.html || '') };
    const image = safeRichUrl(entry.article.image || '', 'src');
    safe.article.image = image || '';
    const url = safeRichUrl(entry.article.url || '', 'href');
    safe.article.url = /^https?:/i.test(url) ? url : '';
  }
  return safe;
};

// Náhradní náhledy bez inline onerror atributů.
document.addEventListener('error', event => {
  const img = event.target;
  if (!img || img.tagName !== 'IMG') return;
  const fallback = safeRichUrl(img.getAttribute('data-fallback-src') || '', 'src');
  const contentFallback = safeRichUrl(img.getAttribute('data-fb') || '', 'src');
  const shotFallback = safeRichUrl(img.getAttribute('data-shot') || '', 'src');
  if (fallback && img.src !== fallback) {
    img.removeAttribute('data-fallback-src');
    img.src = fallback;
  } else if (contentFallback && img.src !== contentFallback) {
    img.removeAttribute('data-fb');
    img.src = contentFallback;
  } else if (shotFallback && img.src !== shotFallback) {
    img.removeAttribute('data-shot');
    img.src = shotFallback;
  } else {
    const wrap = img.closest && img.closest('.lc-img');
    if (wrap) wrap.style.display = 'none';
  }
}, true);
