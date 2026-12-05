/* ============================================================
   nothings.me – nápověda „přidej si deník na plochu"

   Deník se dá používat jako aplikace i bez obchodu: stačí ho přidat
   na plochu telefonu. Lidé o tom většinou nevědí, proto jim to
   jednou nenápadně nabídneme.

   Kdy se pruh ukáže:
   - jen na dotykovém zařízení (telefon, tablet),
   - jen když deník ještě neběží jako aplikace z plochy,
   - jen tomu, kdo se na tomhle prohlížeči už někdy přihlásil
     (běžnému návštěvníkovi cizího deníku se nevnucuje),
   - jen dokud ho člověk nezavře; zavření si pamatuje napořád.
   Od me561 má vlastník v menu deníku (≡) položku „Přidat na plochu“,
   která funguje i po zavření pruhu (window.nothingsInstalace).

   Android (Chrome): tlačítko, které spustí instalaci.
   iPhone a iPad (Safari): krátký návod, tlačítko tam udělat nejde.
   ============================================================ */
(function () {
  var KLIC = 'nothings-instalace-skryta';
  var cti = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var zapis = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };

  var zPlochy = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true;
  var dotyk = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  if (zPlochy || !dotyk) return;
  // me561: pruh sám se ukáže jen jednou; položka „Přidat na plochu“ v menu vlastníka funguje vždycky
  var pruhSam = !(cti(KLIC) === '1' || cti('nothings-byl-prihlasen') !== '1');

  var cs = ((window.NOTHINGS_CONFIG || {}).jazyk === 'cs') && cti('nothings-jazyk') !== 'en';
  if (cti('nothings-jazyk') === 'cs') cs = true;
  var TEXT = cs ? {
    android: 'Měj deník na ploše jako aplikaci.',
    tlacitko: 'Nainstalovat',
    ios: 'Přidej si deník na plochu: klepni na Sdílet a pak na „Přidat na plochu“.',
    jinde: 'Otevři menu prohlížeče (⋮) a klepni na „Přidat na plochu“ nebo „Nainstalovat aplikaci“.',
    zavrit: 'Zavřít nápovědu'
  } : {
    android: 'Keep your journal on your home screen, like an app.',
    tlacitko: 'Install',
    ios: 'Add your journal to your Home Screen: tap Share, then “Add to Home Screen”.',
    jinde: 'Open your browser menu (⋮) and tap “Add to home screen” or “Install app”.',
    zavrit: 'Close this tip'
  };

  var ua = navigator.userAgent || '';
  var jeIos = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  // Na iPhonu umí přidání na plochu Safari; v Chromu a Firefoxu pro iOS je cesta jiná.
  var jeSafariIos = jeIos && !/CriOS|FxiOS|EdgiOS/.test(ua);

  var pruh = null;
  function schovej(natrvalo) {
    if (natrvalo) zapis(KLIC, '1');
    if (pruh && pruh.parentNode) pruh.parentNode.removeChild(pruh);
    pruh = null;
  }

  var zMenu = false; // pruh otevřený z menu: zavření křížkem si nepamatujeme
  function ukaz(text, akce, zNabidky) {
    if (!document.body) return;
    if (zNabidky) { schovej(false); zMenu = true; }
    else {
      if (pruh || !pruhSam) return;
      // Když je dole pruh se stavem účtu, s nápovědou k instalaci počkáme.
      if (document.getElementById('nothings-ucet')) return;
      zMenu = false;
    }
    pruh = document.createElement('div');
    pruh.id = 'nothings-instalace';
    pruh.setAttribute('role', 'region');
    pruh.setAttribute('aria-label', akce ? TEXT.tlacitko : 'Tip');
    pruh.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom, 0px));z-index:60;' +
      'display:flex;align-items:center;gap:10px;max-width:520px;margin:0 auto;padding:10px 10px 10px 16px;' +
      'background:#fffdf9;color:#3a2f24;border:1px solid #d9cdb8;border-radius:14px;box-shadow:0 8px 28px -12px rgba(58,47,36,.35);' +
      "font-family:'Satoshi','Schibsted Grotesk',system-ui,sans-serif;font-size:14px;line-height:1.4;";
    var p = document.createElement('span');
    p.textContent = text;
    p.style.cssText = 'flex:1 1 auto;min-width:0;';
    pruh.appendChild(p);
    if (akce) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = TEXT.tlacitko;
      b.style.cssText = 'flex:0 0 auto;min-height:44px;padding:0 16px;border:0;border-radius:10px;background:#7a5230;color:#fff;font:inherit;font-weight:600;cursor:pointer;';
      b.addEventListener('click', akce);
      pruh.appendChild(b);
    }
    var x = document.createElement('button');
    x.type = 'button';
    x.setAttribute('aria-label', TEXT.zavrit);
    x.textContent = '×';
    x.style.cssText = 'flex:0 0 auto;width:44px;height:44px;border:0;border-radius:10px;background:transparent;color:#6b5d4b;font-size:24px;line-height:1;cursor:pointer;';
    x.addEventListener('click', function () { schovej(!zMenu); });
    pruh.appendChild(x);
    document.body.appendChild(pruh);
  }

  // Android: prohlížeč dá vědět, že instalaci umí, a nechá si ji spustit tlačítkem.
  var nabidka = null;
  var nainstalovano = false;
  function instaluj() {
    var n = nabidka;
    nabidka = null;
    if (!n) { schovej(false); return; }
    n.prompt();
    var konec = function () { schovej(true); };
    if (n.userChoice && n.userChoice.then) n.userChoice.then(konec, konec); else konec();
  }
  window.addEventListener('beforeinstallprompt', function (ev) {
    ev.preventDefault();
    nabidka = ev;
    // chvíli počkej, ať pruh nevyskočí do načítání stránky
    setTimeout(function () { if (nabidka) ukaz(TEXT.android, instaluj); }, 2500);
  });
  window.addEventListener('appinstalled', function () { nainstalovano = true; nabidka = null; schovej(true); });

  // me561: pro položku „Přidat na plochu“ v menu deníku (js/gallery.js).
  // Android: rovnou systémové okno instalace. iPhone a iPad: krátký návod (jedním klepnutím to Apple nedovolí).
  window.nothingsInstalace = {
    // me562: položka je na telefonu v prohlížeči vždycky. Chrome na Androidu instalační okno nenabídne,
    // když už je deník na ploše nebo v jiném prohlížeči (Samsung, Firefox); pak ukáže, kde to najít v menu.
    dostupna: function () { return !nainstalovano; },
    spust: function () {
      if (nabidka) { instaluj(); return; }
      ukaz(jeIos ? TEXT.ios : TEXT.jinde, null, true);
    }
  };

  // iPhone a iPad: jen návod.
  if (jeSafariIos) {
    var spust = function () { setTimeout(function () { ukaz(TEXT.ios, null); }, 3500); };
    if (document.readyState === 'complete') spust(); else window.addEventListener('load', spust);
  }
})();
