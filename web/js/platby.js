/* ============================================================
   nothings.me – placení přes Paddle (me408), jen stránka /pricing

   Pokladna Paddle se smí otevírat jen z domény, kterou Paddle schválil
   (nothings.me), proto je na ceníku a ne v deníku. Kdo má v prohlížeči
   svůj deník (localStorage nothings-muj-denik, zapisuje ho přihlášení
   a deník sám), uvidí místo „Start…“ tlačítka k zaplacení. Ostatní
   vidí stránku beze změny.

   Do Paddle jde customData { jmeno, uid }. uid se čte z veřejného
   dokumentu denik/{jmeno} a webhook (netlify/functions/paddle-webhook.js)
   ho stejně ověří. Předplatné zapisuje jen webhook, nikdy prohlížeč.

   Postup zapnutí:
     1. prostredi 'sandbox', token test_… a dvě ceny pri_… ze sandboxu (ročně, měsíčně).
        Vyzkoušet na https://nothings.me/pricing#zkouska-plateb (vidí jen ten,
        kdo adresu zná; testovací karta 4242 4242 4242 4242).
     2. Naostro: prostredi 'production', token live_…, ceny z ostrého účtu,
        zapnuto: true. Proměnné v Netlify (PADDLE_*) přepnout na ostré.
   ============================================================ */
(function () {
  var NASTAVENI = {
    zapnuto: false,              // true = tlačítka vidí každý majitel deníku
    prostredi: 'sandbox',        // 'sandbox' nebo 'production'
    token: 'test_e9be198ba3b258e3b10fb9282a6',                   // client-side token z Paddle (Developer tools → Authentication)
    ceny: {                      // ID cen pri_… (stejná jako PADDLE_CENA_* v Netlify)
      rocni: 'pri_01m8kfqq5k7sb9bxhschfxmmwj',
      mesicni: 'pri_01m8kfpzgjtdg5jxe4amxbketj'
    }
  };
  var PADDLE_JS = 'https://cdn.paddle.com/paddle/v2/paddle.js';
  var FIRESTORE = 'https://firestore.googleapis.com/v1/projects/nothings-me/databases/(default)/documents/denik/';
  var TVAR = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;

  var zkouska = false;
  try { zkouska = location.hash === '#zkouska-plateb'; } catch (e) {}
  var n = NASTAVENI;
  var pripraveno = n.token && n.ceny.rocni && n.ceny.mesicni;
  if (!pripraveno || !(n.zapnuto || zkouska)) return;

  var jmeno = '';
  try { jmeno = localStorage.getItem('nothings-muj-denik') || ''; } catch (e) {}
  if (!TVAR.test(jmeno)) return;
  var host = typeof window.nothingsHostDeniku === 'function' ? window.nothingsHostDeniku(jmeno) : jmeno + '.nothings.me';

  // uid majitele z veřejného dokumentu deníku
  function nactiUid() {
    return fetch(FIRESTORE + encodeURIComponent(jmeno)).then(function (r) {
      return r.ok ? r.json() : null;
    }).then(function (d) {
      var uid = d && d.fields && d.fields.uid && d.fields.uid.stringValue;
      return (typeof uid === 'string' && /^[A-Za-z0-9]{10,128}$/.test(uid)) ? uid : '';
    }).catch(function () { return ''; });
  }

  var paddleSlib = null;
  function nactiPaddle() {
    if (paddleSlib) return paddleSlib;
    paddleSlib = new Promise(function (hotovo, chyba) {
      var s = document.createElement('script');
      s.src = PADDLE_JS;
      s.onload = function () {
        try {
          if (n.prostredi === 'sandbox') window.Paddle.Environment.set('sandbox');
          window.Paddle.Initialize({ token: n.token });
          hotovo(window.Paddle);
        } catch (e) { chyba(e); }
      };
      s.onerror = function () { chyba(new Error('paddle.js')); };
      document.head.appendChild(s);
    });
    paddleSlib.catch(function () { paddleSlib = null; });
    return paddleSlib;
  }

  function zaplat(idCeny, uid, tlacitko) {
    if (tlacitko) tlacitko.setAttribute('aria-busy', 'true');
    nactiPaddle().then(function (Paddle) {
      Paddle.Checkout.open({
        items: [{ priceId: idCeny, quantity: 1 }],
        customData: { jmeno: jmeno, uid: uid },
        settings: {
          displayMode: 'overlay',
          theme: 'light',
          locale: 'en',
          successUrl: 'https://' + host + '/#moje'
        }
      });
    }).catch(function () {
      ukazChybu('The checkout could not be opened. Please try again in a moment.');
    }).then(function () {
      if (tlacitko) tlacitko.removeAttribute('aria-busy');
    });
  }

  var hlaska = null;
  function ukazChybu(text) {
    if (!hlaska) return;
    hlaska.textContent = text;
  }

  function uprav(uid) {
    var karta = document.querySelector('.c-karta-hlavni');
    var puvodni = karta && karta.querySelector('.c-tl');
    var rok = document.getElementById('obdobi-rok');
    if (!puvodni || !rok) return;

    var tl = document.createElement('button');
    tl.type = 'button';
    tl.className = 'c-tl c-tl-platba';
    var popis = function () { tl.textContent = rok.checked ? 'Choose yearly · $36' : 'Choose monthly · $4'; };
    popis();
    Array.prototype.slice.call(document.querySelectorAll('input[name="obdobi"]')).forEach(function (r) {
      r.addEventListener('change', popis);
    });
    tl.addEventListener('click', function () { zaplat(rok.checked ? n.ceny.rocni : n.ceny.mesicni, uid, tl); });
    puvodni.parentNode.replaceChild(tl, puvodni);

    var karty = document.querySelector('.c-ceny');
    if (karty) {
      var pro = document.createElement('p');
      pro.className = 'c-platba-pro';
      pro.appendChild(document.createTextNode('For ' + host + '. Checkout is handled by Paddle, our reseller and Merchant of Record. '));
      hlaska = document.createElement('span');
      hlaska.setAttribute('role', 'status');
      pro.appendChild(hlaska);
      karty.parentNode.insertBefore(pro, karty.nextSibling);
    }

    // Rámeček „Nobody pays yet“ platí jen, dokud placení není zapnuté.
    if (n.zapnuto) {
      var beta = document.querySelector('.c-beta');
      if (beta) beta.style.display = 'none';
    }
  }

  function start() { nactiUid().then(function (uid) { if (uid) uprav(uid); }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
