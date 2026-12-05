/* nothings.me – manifest webové aplikace pro konkrétní deník.

   Ikona přidaná na plochu telefonu si pamatuje adresu, kterou má otevřít.
   Ta adresa je v manifestu (start_url). Protože každý deník má adresu
   jinou (nothings.me/jmeno), nemůže být manifest jeden pevný soubor:
   tahle funkce ho vyrobí pro deník, jehož jméno dostane v parametru d.

   Volá ji js/denik.js: /.netlify/functions/manifest?d=jmeno
   Nic nečte ani nezapisuje, jen poskládá krátký JSON. */

const TVAR = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;

exports.handler = async event => {
  const jmeno = String((event.queryStringParameters || {}).d || '').toLowerCase();
  if (!TVAR.test(jmeno)) {
    return { statusCode: 400, headers: { 'Content-Type': 'text/plain; charset=utf-8' }, body: 'bad name' };
  }
  // s=1: deník běží na vlastní subdoméně, začíná tedy na '/'
  const sub = String((event.queryStringParameters || {}).s || '') === '1';
  const manifest = {
    name: 'nothings',
    short_name: 'nothings',
    // id odlišuje aplikace na jedné doméně: dva deníky = dvě samostatné ikony
    id: sub ? '/' : '/' + jmeno,
    start_url: sub ? '/' : '/' + jmeno,
    // celá doména, aby přihlášení (/start) zůstalo uvnitř aplikace
    scope: '/',
    display: 'standalone',
    theme_color: '#f8f3e8',
    background_color: '#f8f3e8',
    icons: [
      { src: '/icon-m-192.png?6', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-m-512.png?6', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-m-512-maska.png?6', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ]
  };
  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff'
    },
    body: JSON.stringify(manifest)
  };
};
