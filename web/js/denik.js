/* ============================================================
   nothings.me – který deník se právě otevírá

   Jedna aplikace slouží všem. Deník se pozná z adresy jmeno.nothings.me.
   Stará podoba nothings.me/jmeno se sem přesměruje; na zkušební adrese
   Netlify (bez subdomén) zůstává /jmeno. Tenhle soubor se načítá jako úplně první
   (bez defer), aby jméno deníku znaly všechny ostatní skripty
   už ve chvíli, kdy se spouštějí.

   Dělá čtyři věci:
   1) vytáhne jméno deníku z adresy a ověří jeho tvar,
   2) připojí manifest webové aplikace pro tenhle deník,
   3) oddělí místní úložiště prohlížeče po denících,
   4) když adresa žádný deník neoznačuje, pošle návštěvníka na úvod.
   ============================================================ */
(function () {
  // Slova, která nesmí být jménem deníku: patří souborům a stránkám služby.
  // STEJNÝ SEZNAM je ve firestore.rules a ve start.html – držet v souladu.
  var REZERVOVANA = ['js', 'netlify', 'start', 'app', 'index', 'admin', 'api',
    'journals', 'pricing', 'terms', 'privacy', 'about', 'help', 'support',
    'signin', 'login', 'signup', 'account', 'settings', 'blog', 'www',
    'nothings', 'static', 'assets', 'u', 'denik',
    'navod', 'robots', 'sitemap', 'favicon', 'manifest', 'root', 'administrator', 'moderator', 'refunds', 'everything',
    'mail', 'imap', 'pop3', 'smtp', 'webmail', 'autoconfig', 'autodiscover', 'dbadmin', 'send', 'rsend', 'resend', 'ftp', 'ns1', 'ns2', 'cdn', 'email', 'status', 'dev',
    'features', 'billing', 'payment', 'payments', 'pay', 'checkout', 'subscribe', 'subscription', 'security', 'secure', 'abuse', 'postmaster', 'hostmaster', 'webmaster', 'noreply', 'no-reply', 'contact', 'info', 'team', 'staff', 'official', 'auth', 'oauth', 'sso', 'password', 'verify', 'verification', 'news', 'press', 'legal', 'dmca', 'docs', 'download', 'downloads', 'shop', 'store', 'sign-in', 'log-in', 'sign-up', 'register', 'registration', 'premium', 'upgrade', 'invoice', 'invoices', 'paypal', 'stripe', 'paddle', 'google', 'firebase', 'cloudflare', 'nothingsme', 'owner', 'system', 'service', 'server', 'pop', 'mx', 'ns', 'ns3', 'ns4', 'vpn', 'img', 'images', 'media', 'files', 'upload', 'uploads', 'storage', 'backup', 'beta', 'staging', 'preview', 'localhost', 'well-known', 'report', 'changes'];
  var TVAR = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;
  // Deníky samotné služby. Jméno zůstává vyhrazené (nikdo si ho nezaloží, hlídají to
  // pravidla Firestore), ale deník na té adrese se normálně otevírá: blog.nothings.me.
  var DENIKY_SLUZBY = ['blog'];
  var jeVolneNeboSluzby = function (j) { return REZERVOVANA.indexOf(j) === -1 || DENIKY_SLUZBY.indexOf(j) !== -1; };

  // Hlavní doména služby. Na jmeno.nothings.me je jméno deníku v názvu
  // hostitele a adresy uvnitř deníku začínají rovnou lomítkem. Poštovní a
  // jiné služební subdomény jsou mezi vyhrazenými slovy.
  var DOMENA = 'nothings.me';
  var host = (location.hostname || '').toLowerCase();
  var sub = host.length > DOMENA.length + 1 && host.slice(-DOMENA.length - 1) === '.' + DOMENA
    ? host.slice(0, -DOMENA.length - 1) : '';
  window.NOTHINGS_UVOD = sub ? 'https://' + DOMENA + '/' : '/';
  window.NOTHINGS_REZERVOVANA = REZERVOVANA;

  // me86: DENÍK S VLASTNÍ DOMÉNOU (tabulka v js/domeny.js). Na vlastní doméně je
  // jméno deníku dané tabulkou a adresy uvnitř deníku začínají rovnou lomítkem,
  // stejně jako na subdoméně. Úvod služby je na nothings.me.
  var naVlastni = typeof window.nothingsDenikNaDomene === 'function' ? window.nothingsDenikNaDomene(host) : '';
  if (naVlastni) {
    window.NOTHINGS_UVOD = 'https://' + DOMENA + '/';
    // www.domena -> domena, ať má deník jedinou adresu
    if (host.indexOf('www.') === 0) { location.replace('https://' + host.slice(4) + location.pathname + location.search + location.hash); return; }
    window.NOTHINGS_DENIK = naVlastni;
    try { document.documentElement.setAttribute('data-denik', naVlastni); } catch (e) {}
    window.NOTHINGS_DENIK_ZAKLAD = '';
    priprav(naVlastni, true);
    return;
  }

  if (sub && sub !== 'www') {
    var subPlati = TVAR.test(sub) && jeVolneNeboSluzby(sub);
    window.NOTHINGS_DENIK = subPlati ? sub : '';
    try { if (window.NOTHINGS_DENIK) document.documentElement.setAttribute('data-denik', window.NOTHINGS_DENIK); } catch (e) {}
    window.NOTHINGS_DENIK_ZAKLAD = '';
    if (!subPlati) { location.replace(window.NOTHINGS_UVOD); return; }
    // me86: deník s ostrou vlastní doménou má jedinou adresu, a to tu vlastní.
    // (Hlavně to dělá Worker; tohle je pojistka, kdyby stránka přišla z paměti.)
    var vl = typeof window.nothingsVlastniDomena === 'function' ? window.nothingsVlastniDomena(sub) : null;
    if (vl && vl.presmerovat) { location.replace('https://' + vl.domena + location.pathname + location.search + location.hash); return; }
    priprav(sub, true);
    return;
  }

  var casti = (location.pathname || '/').split('/');
  var prvni = casti[1] || '';
  var jmeno = prvni.toLowerCase();

  // Velká písmena v adrese sjednotíme na malá, ať má deník jedinou adresu.
  if (prvni && prvni !== jmeno && TVAR.test(jmeno)) {
    casti[1] = jmeno;
    location.replace(casti.join('/') + location.search + location.hash);
    return;
  }

  var plati = TVAR.test(jmeno) && jeVolneNeboSluzby(jmeno);
  window.NOTHINGS_DENIK = plati ? jmeno : '';
  try { if (window.NOTHINGS_DENIK) document.documentElement.setAttribute('data-denik', window.NOTHINGS_DENIK); } catch (e) {}
  window.NOTHINGS_DENIK_ZAKLAD = plati ? '/' + jmeno : '';

  // Deník má jedinou adresu, a to jmeno.nothings.me. Stará podoba
  // nothings.me/jmeno/cokoli se přesměruje na jmeno.nothings.me/cokoli.
  // (Na zkušební adrese Netlify zůstává /jmeno, tam subdomény nejsou.)
  if (plati && (host === DOMENA || host === 'www.' + DOMENA)) {
    var zbytek = '/' + casti.slice(2).join('/');
    location.replace('https://' + jmeno + '.' + DOMENA + zbytek + location.search + location.hash);
    return;
  }

  if (!plati) {
    // Aplikace otevřená bez jména deníku nemá co ukázat.
    location.replace('/');
    return;
  }
  priprav(jmeno, false);

  function priprav(jmeno, naSubdomene) {
  // me86: jazyk rozhraní může mít deník s vlastní doménou jiný než zbytek služby.
  try {
    var nast = typeof window.nothingsVlastniDomena === 'function' ? window.nothingsVlastniDomena(jmeno) : null;
    if (nast && (nast.jazyk === 'cs' || nast.jazyk === 'en')) window.NOTHINGS_JAZYK_DENIKU = nast.jazyk;
  } catch (e) {}
  // Manifest webové aplikace pro tenhle deník: ikona přidaná na plochu
  // pak otevírá deník, ne úvodní stránku služby. Vyrábí ho funkce
  // netlify/functions/manifest.js (s=1 znamená adresu na subdoméně).
  try {
    var man = document.createElement('link');
    man.rel = 'manifest';
    man.href = '/.netlify/functions/manifest?d=' + encodeURIComponent(jmeno) + (naSubdomene ? '&s=1' : '');
    document.head.appendChild(man);
  } catch (e) {}

  // Místní úložiště prohlížeče je společné pro celou doménu. Bez oddělení by
  // se záloha a rozepsané texty jednoho deníku mohly objevit v jiném.
  // Klíče aplikace proto dostanou před sebe jméno deníku. Klíčů Firebase
  // (přihlášení) a obecných voleb (jazyk) se to netýká.
  var PRED = 'n/' + jmeno + '/';
  var jeDenikovy = function (k) {
    return typeof k === 'string' &&
      (k.indexOf('galerie-') === 0 || k.indexOf('teuxdeux-') === 0 || k.indexOf('nothings-link-draft-') === 0);
  };
  try {
    ['getItem', 'setItem', 'removeItem'].forEach(function (fn) {
      var puvodni = Storage.prototype[fn];
      Storage.prototype[fn] = function (k) {
        var a = Array.prototype.slice.call(arguments);
        if (jeDenikovy(k)) a[0] = PRED + k;
        return puvodni.apply(this, a);
      };
    });
  } catch (e) {}
  }
})();
