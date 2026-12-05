// Hrubá kontrola: jména, která se v kódu čtou, ale nikde v aplikaci nejsou zavedená.
const acorn = require('acorn'), fs = require('fs'), path = require('path');
const dir = process.argv[2];
const zname = new Set(), pouzite = new Map();
function vzor(n) { if (!n) return; if (n.type === 'Identifier') zname.add(n.name); else if (n.type === 'ObjectPattern') n.properties.forEach(p => vzor(p.value || p.argument)); else if (n.type === 'ArrayPattern') n.elements.forEach(vzor); else if (n.type === 'AssignmentPattern') vzor(n.left); else if (n.type === 'RestElement') vzor(n.argument); }
function jdi(n, rodic, klic, f) {
  if (!n || typeof n.type !== 'string') return;
  if (n.type === 'VariableDeclarator') vzor(n.id);
  if (/Function/.test(n.type)) { if (n.id) zname.add(n.id.name); n.params.forEach(vzor); }
  if (n.type === 'CatchClause') vzor(n.param);
  if (n.type === 'ClassDeclaration' && n.id) zname.add(n.id.name);
  if (n.type === 'Identifier') {
    const neCte = (rodic.type === 'MemberExpression' && klic === 'property' && !rodic.computed) || (rodic.type === 'Property' && klic === 'key' && !rodic.computed) || rodic.type === 'LabeledStatement' || rodic.type === 'BreakStatement' || rodic.type === 'ContinueStatement' || (rodic.type === 'MethodDefinition' && klic === 'key');
    if (!neCte && !pouzite.has(n.name)) pouzite.set(n.name, f + ':' + n.loc.start.line);
  }
  for (const k of Object.keys(n)) { const v = n[k]; if (Array.isArray(v)) v.forEach(x => x && jdi(x, n, k, f)); else if (v && typeof v.type === 'string') jdi(v, n, k, f); }
}
for (const f of fs.readdirSync(path.join(dir, 'js')).filter(x => x.endsWith('.js'))) jdi(acorn.parse(fs.readFileSync(path.join(dir, 'js', f), 'utf8'), { ecmaVersion: 'latest', locations: true }), {}, '', f);
const GLOB = new Set('window document navigator location history localStorage sessionStorage console setTimeout clearTimeout setInterval clearInterval requestAnimationFrame cancelAnimationFrame fetch URL URLSearchParams Blob File FileReader Image FormData AbortController Promise Object Array String Number Boolean Math JSON Date RegExp Error TypeError Map Set WeakMap WeakSet Symbol parseInt parseFloat isNaN isFinite encodeURIComponent decodeURIComponent encodeURI decodeURI undefined NaN Infinity alert confirm prompt React ReactDOM firebase DOMPurify IntersectionObserver ResizeObserver MutationObserver DOMParser Node NodeFilter Element HTMLElement getComputedStyle matchMedia crypto TextEncoder TextDecoder Uint8Array ArrayBuffer atob btoa performance Intl globalThis arguments screen CSS Event CustomEvent KeyboardEvent Range Selection createImageBitmap OffscreenCanvas caches self top open close scrollTo scrollBy innerWidth innerHeight devicePixelRatio queueMicrotask structuredClone Reflect Proxy BigInt DataTransfer ClipboardItem visualViewport HTMLImageElement HTMLCanvasElement Notification escape unescape'.split(' '));
const out = []; for (const [j, kde] of pouzite) if (!zname.has(j) && !GLOB.has(j)) out.push(j + ' (' + kde + ')');
console.log(out.length ? 'NEZNÁMÁ JMÉNA: ' + out.join(', ') : 'žádná neznámá jména');
