/* ============================================================
   me362: volitelný zámek aplikace (PIN, otisk prstu / Face ID)
   me365: zámek patří k účtu, ne k zařízení.

   - Zapíná se v Nastavení a platí na všech zařízeních vlastníka se stejným
     PINem. Výchozí stav je vypnuto.
   - Zamkne se při otevření deníku, po 5 minutách mimo něj a po odhlášení.
   - Zamčený vlastník vidí deník jako každý návštěvník. Upravovat (editor,
     koncepty, Nastavení) jde až po zadání PINu přes tlačítko „Upravit“.
   - PIN se nikam neposílá jako číslice. V databázi (zamky/<uid>, číst smí jen
     majitel) je jen jeho otisk: PBKDF2-SHA-256 se solí. Otisk prstu / Face ID
     řeší prohlížeč přes passkey a platí jen v zařízení, kde se přidal.
   - Zapomenutý PIN: vlastník se odhlásí a po novém přihlášení přes Google se
     zámek účtu zruší. 5 špatných pokusů: odhlášení, zámek zůstává.
   - Je to ochrana před člověkem, který vezme odemčený telefon nebo počítač.
     Proti někomu s nástroji vývojáře to ochrana není; na to je dvoufázové
     ověření u Google účtu.
   ============================================================ */
(function () {
  'use strict';
  var PO_CASE = 5 * 60 * 1000; // zamknout po 5 minutách mimo deník
  var POKUSU = 5;
  var ITERACE = 150000;
  var DELKA = 4;

  var tr = function (s) { try { return typeof T === 'function' ? T(s) : s; } catch (e) { return s; } };

  /* ---------- uložená data ----------
     me365: zámek patří k účtu. Otisk PINu ({sul, hash, it, od}) je v databázi
     v dokumentu zamky/<uid> a číst ho smí jen majitel. Zařízení si drží:
     - kopii otisku (zamek-ucet), ať zámek naskočí hned i bez spojení,
     - svůj passkey a počet špatných pokusů (zamek-zarizeni).
     Úložiště účtu předává app.js ve vlastnik(true, odhlas, ucet). */
  var ucet = null;      // { uid, nacti, uloz, smaz, prihlasenOd }
  var data = null;      // platný otisk PINu pro aktuální účet
  var RESET = 'nothings-zamek-reset';
  var STARY = 'nothings-zamek:' + location.hostname; // me362–me364, jen v zařízení

  var ctiLS = function (k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  var pisLS = function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  var platny = function (d) { return !!(d && typeof d.sul === 'string' && typeof d.hash === 'string'); };
  var klicUcet = function () { return ucet ? 'nothings-zamek-ucet:' + ucet.uid : null; };
  var klicZarizeni = function () { return ucet ? 'nothings-zamek-zarizeni:' + ucet.uid : null; };
  // me387: odemčení přežije obnovení stránky. Čas, kdy byl vlastník naposledy
  // u odemčeného deníku; do 5 minut od něj se po načtení stránky nezamyká.
  var klicOdemceno = function () { return ucet ? 'nothings-zamek-odemceno:' + ucet.uid : null; };
  var zarizeni = function () { return (ucet && ctiLS(klicZarizeni())) || { cred: null, chyby: 0 }; };
  var ulozZarizeni = function (z) { if (ucet) pisLS(klicZarizeni(), z); };
  var nastavData = function (d) {
    data = platny(d) ? { sul: d.sul, hash: d.hash, it: d.it || ITERACE, od: d.od || 0 } : null;
    if (ucet) pisLS(klicUcet(), data);
    if (!data && ucet) pisLS(klicZarizeni(), null);
  };
  var nacti = function () { return data; };

  var naB64 = function (buf) {
    var b = new Uint8Array(buf), s = '';
    for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s);
  };
  var zB64 = function (t) {
    var s = atob(t), b = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  };
  var nahodne = function (n) { var b = new Uint8Array(n); crypto.getRandomValues(b); return b; };

  var podporovano = function () {
    try { return !!(window.isSecureContext && window.crypto && crypto.subtle && window.localStorage); }
    catch (e) { return false; }
  };

  var otisk = function (pin, sul, iterace) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits'])
      .then(function (k) { return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sul, iterations: iterace }, k, 256); })
      .then(naB64);
  };
  var stejne = function (a, b) {
    if (a.length !== b.length) return false;
    var r = 0;
    for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return r === 0;
  };
  var sCasem = function (slib, ms) {
    return Promise.race([slib, new Promise(function (_, ne) { setTimeout(function () { ne(new Error('cas')); }, ms); })]);
  };

  /* ---------- otisk prstu / Face ID (passkey jen v tomhle zařízení) ---------- */
  var umiBiometrii = function () {
    try {
      if (!window.PublicKeyCredential || !PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) return Promise.resolve(false);
      return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(function () { return false; });
    } catch (e) { return Promise.resolve(false); }
  };
  var pridejBiometrii = function () {
    if (!data || !ucet) return Promise.resolve(false);
    var jmeno = location.hostname;
    return navigator.credentials.create({
      publicKey: {
        challenge: nahodne(32),
        rp: { name: 'nothings' },
        user: { id: nahodne(16), name: jmeno, displayName: jmeno },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
        timeout: 60000,
        attestation: 'none'
      }
    }).then(function (c) {
      if (!c || !ucet) return false;
      var z = zarizeni(); z.cred = naB64(c.rawId); ulozZarizeni(z);
      return true;
    }).catch(function () { return false; });
  };
  var odeberBiometrii = function () { var z = zarizeni(); z.cred = null; ulozZarizeni(z); };
  var overBiometrii = function () {
    var z = zarizeni();
    if (!z.cred) return Promise.resolve(false);
    return navigator.credentials.get({
      publicKey: {
        challenge: nahodne(32),
        allowCredentials: [{ type: 'public-key', id: zB64(z.cred) }],
        userVerification: 'required',
        timeout: 60000
      }
    }).then(function (a) {
      if (!a || !a.response || !a.response.authenticatorData) return false;
      // příznak UV: zařízení opravdu ověřilo člověka (otisk, obličej, kód zařízení)
      return (new Uint8Array(a.response.authenticatorData)[32] & 4) === 4;
    }).catch(function () { return false; });
  };

  /* ---------- zapnutí, vypnutí, ověření PINu ---------- */
  var udelejData = function (pin) {
    var sul = nahodne(16);
    return otisk(pin, sul, ITERACE).then(function (h) { return { sul: naB64(sul), hash: h, it: ITERACE, od: Date.now() }; });
  };
  var zapni = function (pin) {
    if (!podporovano() || !ucet || !new RegExp('^\\d{' + DELKA + '}$').test(pin)) return Promise.resolve(false);
    var u = ucet;
    return udelejData(pin).then(function (d) {
      return sCasem(u.uloz(d), 10000).then(function () {
        if (ucet !== u) return false;
        nastavData(d);
        ulozZarizeni({ cred: null, chyby: 0 });
        zamceno = false; // kdo právě zapíná, je u zařízení
        poznamenejOdemceni();
        return true;
      });
    }).catch(function () { return false; });
  };
  var vypni = function () {
    if (!ucet) return Promise.resolve(false);
    var u = ucet;
    return sCasem(u.smaz(), 10000).then(function () {
      if (ucet === u) nastavData(null);
      return true;
    }).catch(function () { return false; });
  };
  var overPin = function (pin) {
    var d = data;
    if (!d) return Promise.resolve({ ok: true, zbyva: POKUSU });
    return otisk(pin, zB64(d.sul), d.it || ITERACE).then(function (h) {
      var z = zarizeni();
      if (stejne(h, d.hash)) { z.chyby = 0; ulozZarizeni(z); return { ok: true, zbyva: POKUSU }; }
      z.chyby = (z.chyby || 0) + 1;
      ulozZarizeni(z);
      return { ok: false, zbyva: Math.max(0, POKUSU - z.chyby) };
    });
  };

  /* ---------- stav ---------- */
  var zamceno = true;   // po načtení stránky je zamčeno, dokud vlastník neodemkne
  var vlastnikJe = false;
  var odhlas = null;
  var skrytoOd = 0;
  var ov = null;        // překryv
  var psano = '';
  var bezi = false;     // probíhá ověření

  // me365: zamčený vlastník vidí deník jako návštěvník. Upravovat jde až po
  // zadání PINu: dole je tlačítko „Upravit“, které otevře číselník.
  // naZmenu(odemceno) říká app.js, jestli má být vlastník (true), nebo návštěvník.
  var naZmenu = null;
  var hlasZmenu = function () { try { if (naZmenu) naZmenu(!zamcenoTed()); } catch (e) {} };
  var zamcenoTed = function () { return !!(vlastnikJe && data && zamceno); };
  var poznamenejOdemceni = function (cas) {
    if (ucet && vlastnikJe && data && !zamceno) pisLS(klicOdemceno(), cas || Date.now());
  };
  var zapomenOdemceni = function () { if (ucet) pisLS(klicOdemceno(), null); };
  var srovnej = function () {
    if (zamcenoTed()) ukazTlacitko(); else { skryjTlacitko(); if (ov) skryj(); }
    hlasZmenu();
  };

  // Vlastník přihlášen (ano) nebo pryč. Vrací slib s hodnotou true, když smí
  // rovnou upravovat (zámek vypnutý nebo odemčený); app.js na něj čeká.
  var vlastnik = function (ano, fnOdhlas, noveUcet, fnZmena) {
    if (!ano) {
      // me364: odhlášením se zámek zase zamkne, ať nové přihlášení chce PIN.
      if (vlastnikJe) zapomenOdemceni(); // me387: odhlášení ruší i odemčení pro obnovení stránky
      vlastnikJe = false; zamceno = true; ucet = null; data = null; naZmenu = null;
      skryj(); skryjTlacitko();
      return Promise.resolve(false);
    }
    vlastnikJe = true;
    if (typeof fnOdhlas === 'function') odhlas = fnOdhlas;
    if (typeof fnZmena === 'function') naZmenu = fnZmena;
    if (!noveUcet || !noveUcet.uid) { if (zamcenoTed()) ukazTlacitko(); return Promise.resolve(!zamcenoTed()); }
    var u = ucet = noveUcet;
    // 1) hned podle kopie v zařízení, ať se editor neukáže ani na okamžik
    data = platny(ctiLS(klicUcet())) ? ctiLS(klicUcet()) : null;
    // me387: odemčeno před chvílí (obnovení stránky, nová záložka): PIN znovu nechtít
    var odemcenoV = ctiLS(klicOdemceno());
    if (zamceno && typeof odemcenoV === 'number' && Date.now() - odemcenoV >= 0 && Date.now() - odemcenoV < PO_CASE) zamceno = false;
    else if (zamceno) zapomenOdemceni();
    // 2) zapomenutý PIN: po čerstvém přihlášení přes Google se zámek zruší
    var reset = ctiLS(RESET);
    if (reset && reset.uid === u.uid && Date.now() - reset.cas < 60 * 60 * 1000 && (u.prihlasenOd || 0) > reset.cas) {
      // me587: only a real sign-in clears the lock. A hand-over from nothings.me counts only
      // when the person really signed in there just now (claim "cerstve" from the predani function),
      // not when they were still signed in from before.
      var skutecne = typeof u.skutecnePrihlaseni === 'function'
        ? sCasem(u.skutecnePrihlaseni(), 6000).then(function (a) { return a === true; }, function () { return false; })
        : Promise.resolve(true);
      return skutecne.then(function (ano) {
        if (ucet !== u) return !zamcenoTed();
        if (!ano) return pokracujZamek(u);
        pisLS(RESET, null);
        return sCasem(u.smaz(), 8000).then(function () { if (ucet === u) nastavData(null); })
          .catch(function () {}).then(function () { if (ucet === u) srovnej(); return !zamcenoTed(); });
      });
    }
    return pokracujZamek(u);
  };
  var pokracujZamek = function (u) {
    if (zamcenoTed()) {
      // Kopie v zařízení říká „zamčeno“: hned návštěvník, databáze to jen upřesní.
      ukazTlacitko();
      vyzviPoPrihlaseni(u);
      zkontrolujUcet(u);
      return Promise.resolve(false);
    }
    // 3) bez kopie: zeptat se databáze (zapnuto na jiném zařízení?)
    return zkontrolujUcet(u).then(function () { if (ucet === u && zamcenoTed()) { ukazTlacitko(); vyzviPoPrihlaseni(u); } return !zamcenoTed(); });
  };
  // me366: kdo se právě přihlásil přes Google, přišel upravovat: číselník
  // vyskočí hned (jednou na každé přihlášení). Při běžném otevření deníku
  // zůstává jen tlačítko „Upravit“.
  var VYZVA = 'nothings-zamek-vyzva';
  var vyzviPoPrihlaseni = function (u) {
    var od = u.prihlasenOd || 0;
    if (!zamcenoTed() || !od || Date.now() - od > 3 * 60 * 1000) return;
    try { if (sessionStorage.getItem(VYZVA) === String(od)) return; sessionStorage.setItem(VYZVA, String(od)); } catch (e) {}
    ukaz(false);
  };
  var zkontrolujUcet = function (u) {
    return sCasem(u.nacti(), 6000).then(function (d) {
      if (ucet !== u) return;
      var predtim = zamcenoTed();
      if (!platny(d)) {
        // me365: převod zámku z verzí, kdy platil jen v zařízení
        var stary = ctiLS(STARY);
        if (platny(stary)) {
          pisLS(STARY, null);
          var nove = { sul: stary.sul, hash: stary.hash, it: stary.it || ITERACE, od: Date.now() };
          return sCasem(u.uloz(nove), 8000).then(function () { if (ucet === u) nastavData(nove); }).catch(function () {})
            .then(function () { if (ucet === u && zamcenoTed() !== predtim) srovnej(); });
        }
        nastavData(null);
      } else {
        nastavData(d);
      }
      if (zamcenoTed() !== predtim) srovnej();
    }).catch(function () { /* bez spojení: platí kopie v zařízení */ });
  };

  var zamkniTed = function () {
    if (!vlastnikJe || !data || zamceno) return;
    zamceno = true;
    zapomenOdemceni();
    // Otevřený editor se nezavírá (rozepsaný text by se ztratil): přikryje ho
    // číselník a „Jen prohlížet“ tam není. Jinak se deník vrátí do prohlížení.
    if (rozepsano()) { ukaz(true); return; }
    srovnej();
  };
  var rozepsano = function () {
    try { return !!document.querySelector('#root .se-papir, #root [contenteditable="true"], .mym-prefs'); } catch (e) { return false; }
  };

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') { if (!skrytoOd) skrytoOd = Date.now(); poznamenejOdemceni(skrytoOd); return; }
    if (skrytoOd && Date.now() - skrytoOd >= PO_CASE) zamkniTed();
    skrytoOd = 0;
    poznamenejOdemceni();
  });
  window.addEventListener('pagehide', function () { if (!skrytoOd) skrytoOd = Date.now(); poznamenejOdemceni(skrytoOd); });
  // me387: dokud je deník odemčený a na očích, čas se průběžně obnovuje
  setInterval(function () { if (document.visibilityState !== 'hidden') poznamenejOdemceni(); }, 30000);
  window.addEventListener('pageshow', function (e) {
    if (e.persisted && skrytoOd && Date.now() - skrytoOd >= PO_CASE) zamkniTed();
    if (document.visibilityState !== 'hidden') skrytoOd = 0;
  });

  /* ---------- vzhled ---------- */
  var CSS = [
    'html.nz-zamceno, html.nz-zamceno body { overflow: hidden !important; }',
    '.nz-zamek { position: fixed; inset: 0; z-index: 2147483000; background: #fdfbf6; color: #3a2f24; display: flex; align-items: flex-start; justify-content: center; overflow-y: auto; padding: 24px; box-sizing: border-box; font-family: "Satoshi", system-ui, sans-serif; -webkit-user-select: none; user-select: none; opacity: 1; transition: opacity .18s ease; }',
    '.nz-zamek.nz-pryc { opacity: 0; pointer-events: none; }',
    '.nz-in { margin: auto 0; width: 100%; max-width: 300px; display: flex; flex-direction: column; align-items: center; text-align: center; }',
    '.nz-ikona { display: flex; align-items: center; justify-content: center; width: 52px; height: 52px; margin-bottom: 16px; border-radius: 50%; background: #f1e8d8; color: #7a5230; }',
    '.nz-ikona svg { width: 22px; height: 22px; }',
    '.nz-znacka { font-family: "Spectral", Georgia, serif; font-size: 26px; font-weight: 500; letter-spacing: .01em; }',
    '.nz-kdo { margin-top: 2px; font-family: "Courier Prime", "Courier New", monospace; font-size: 13px; color: #8a7a63; }',
    '.nz-vysvetleni { margin: 14px 0 0; max-width: 240px; font-size: 13.5px; line-height: 1.5; color: #8a7a63; }',
    '.nz-vyzva { margin: 26px 0 14px; font-size: 16px; font-weight: 500; }',
    '.nz-tecky { display: flex; gap: 18px; height: 14px; }',
    '.nz-tecky span { width: 13px; height: 13px; border-radius: 50%; border: 1.5px solid #7a5230; box-sizing: border-box; transition: background .12s; }',
    '.nz-tecky span.on { background: #7a5230; }',
    '.nz-tecky.nz-spatne { animation: nz-tres .36s ease; }',
    '@keyframes nz-tres { 0%,100% { transform: translateX(0); } 20% { transform: translateX(-9px); } 40% { transform: translateX(8px); } 60% { transform: translateX(-6px); } 80% { transform: translateX(4px); } }',
    '.nz-chyba { min-height: 20px; margin: 12px 0 6px; font-size: 13px; color: #a23b2a; }',
    '.nz-klav { display: grid; grid-template-columns: repeat(3, 72px); gap: 14px 22px; justify-content: center; }',
    '.nz-klav button { width: 72px; height: 72px; border-radius: 50%; border: 0; background: #f3ece0; color: #3a2f24; font: inherit; font-size: 26px; font-weight: 400; cursor: pointer; -webkit-tap-highlight-color: transparent; touch-action: manipulation; }',
    '.nz-klav button:active { background: #e6dac6; }', '@media (hover: hover) { .nz-klav button:hover { background: #ece3d3; } }',
    '.nz-klav button:focus-visible, .nz-odkaz:focus-visible, .nz-bio:focus-visible { outline: 2px solid #7a5230; outline-offset: 2px; }',
    '.nz-klav .nz-zpet, .nz-klav .nz-zpet:hover { background: none; font-size: 20px; color: #6b5d4b; }',
    '.nz-klav .nz-prazdne { visibility: hidden; }',
    '.nz-bio { margin-top: 24px; min-height: 44px; padding: 0 20px; border: 1px solid #d9cdb8; border-radius: 999px; background: #fffdf9; color: #3a2f24; font: inherit; font-size: 15px; cursor: pointer; }',
    '.nz-prohlizet { margin-top: 22px; min-height: 44px; padding: 0 20px; border: 1px solid #d9cdb8; border-radius: 999px; background: #fffdf9; color: #3a2f24; font: inherit; font-size: 15px; cursor: pointer; }',
    '.nz-prohlizet:focus-visible { outline: 2px solid #7a5230; outline-offset: 2px; }',
    '.nz-upravit { position: fixed; left: max(16px, env(safe-area-inset-left)); bottom: max(16px, env(safe-area-inset-bottom)); z-index: 2147482000; display: inline-flex; align-items: center; gap: 8px; height: 42px; padding: 0 16px 0 14px; border: 1px solid #d9cdb8; border-radius: 999px; background: rgba(255,253,249,.96); color: #3a2f24; font-family: "Satoshi", system-ui, sans-serif; font-size: 14.5px; font-weight: 600; box-shadow: 0 6px 20px -10px rgba(58,47,36,.45); cursor: pointer; -webkit-tap-highlight-color: transparent; }',
    '.nz-upravit svg { width: 16px; height: 16px; color: #7a5230; }',
    '.nz-upravit:hover { background: #fff; border-color: #c9b89c; }',
    '.nz-upravit:focus-visible { outline: 2px solid #7a5230; outline-offset: 2px; }',
    '.nz-odkaz { margin-top: 18px; min-height: 40px; padding: 0 6px; border: 0; background: none; color: #6b5d4b; font: inherit; font-size: 14px; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }',
    '.nz-zapom { margin-top: 18px; font-size: 14px; line-height: 1.5; color: #3a2f24; }',
    '.nz-zapom-tl { display: flex; gap: 14px; justify-content: center; align-items: center; margin-top: 10px; }',
    '.nz-zapom-tl .nz-ano { min-height: 44px; padding: 0 18px; border: 0; border-radius: 10px; background: #7a5230; color: #fff; font: inherit; font-size: 15px; cursor: pointer; }',
    '.nz-zapom-tl .nz-odkaz { margin-top: 0; }',
    '@media (max-height: 600px) { .nz-vyzva { margin-top: 14px; } .nz-klav { grid-template-columns: repeat(3, 60px); gap: 10px 18px; } .nz-klav button { width: 60px; height: 60px; font-size: 22px; } }',
    '@media (max-height: 460px) { .nz-zamek { padding: 12px; } .nz-kdo, .nz-ikona, .nz-vysvetleni { display: none; } .nz-znacka { font-size: 20px; } .nz-vyzva { margin: 6px 0 8px; } .nz-chyba { margin: 6px 0 4px; } .nz-klav { grid-template-columns: repeat(3, 48px); gap: 6px 16px; } .nz-klav button { width: 48px; height: 48px; font-size: 19px; } .nz-odkaz, .nz-bio, .nz-prohlizet { margin-top: 8px; } }',
    '@media (prefers-reduced-motion: reduce) { .nz-zamek, .nz-tecky span { transition: none; } .nz-tecky.nz-spatne { animation: none; } }'
  ].join('\n');

  var pridejStyl = function () {
    if (document.getElementById('nz-styl')) return;
    var s = document.createElement('style');
    s.id = 'nz-styl';
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  };

  var el = function (tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  var tecky, chyba, bioTl, zapomBlok, odkazZapom;

  var vykresliTecky = function () {
    if (!tecky) return;
    for (var i = 0; i < DELKA; i++) tecky.children[i].className = i < psano.length ? 'on' : '';
  };

  var odemkni = function () {
    zamceno = false;
    poznamenejOdemceni();
    skryj();
    skryjTlacitko();
    hlasZmenu();
  };

  var poPokusu = function (vysledek) {
    bezi = false;
    if (vysledek.ok) { odemkni(); return; }
    psano = '';
    vykresliTecky();
    tecky.classList.remove('nz-spatne');
    void tecky.offsetWidth; // znovu spustit animaci
    tecky.classList.add('nz-spatne');
    if (vysledek.zbyva <= 0) {
      chyba.textContent = tr('Pět špatných pokusů. Odhlašuji…');
      bezi = true;
      var z = zarizeni(); z.chyby = 0; ulozZarizeni(z);
      setTimeout(odhlasTed, 900);
      return;
    }
    chyba.textContent = tr('Špatný PIN. Zbývá pokusů: ') + vysledek.zbyva;
  };

  var cislice = function (c) {
    if (bezi || psano.length >= DELKA) return;
    psano += c;
    chyba.textContent = '';
    vykresliTecky();
    if (psano.length === DELKA) {
      bezi = true;
      var pin = psano;
      // krátká pauza, ať je vidět i čtvrtá tečka
      setTimeout(function () { overPin(pin).then(poPokusu).catch(function () { poPokusu({ ok: false, zbyva: POKUSU }); }); }, 120);
    }
  };
  var zpet = function () {
    if (bezi || !psano) return;
    psano = psano.slice(0, -1);
    vykresliTecky();
  };

  var odhlasTed = function () {
    zamceno = true;
    zapomenOdemceni();
    var f = odhlas;
    try { if (f) f(); } catch (e) {}
    // pojistka, kdyby se odhlášení neozvalo
    setTimeout(function () { if (!vlastnikJe) skryj(); }, 1500);
  };
  // Zapomenutý PIN: odhlásit a zapamatovat si, že po příštím skutečném přihlášení
  // se má zámek účtu zrušit (vlastnik() to pozná podle času a způsobu přihlášení).
  var zapomenuty = function () {
    if (ucet) pisLS(RESET, { uid: ucet.uid, cas: Date.now() });
    odhlasTed();
    // me587: sign out on nothings.me too, so a new sign-in is really needed
    // (otherwise the sign-in there from before would hand itself over without asking anything)
    try {
      var uvod = typeof UVOD_SLUZBY === 'string' ? UVOD_SLUZBY : '/';
      setTimeout(function () { location.href = uvod + 'signin?odhlasit'; }, 400);
    } catch (e) {}
  };

  var naKlavesu = function (e) {
    if (!ov) return;
    var k = e.key;
    if (/^[0-9]$/.test(k)) { cislice(k); e.preventDefault(); e.stopPropagation(); return; }
    if (k === 'Backspace') { zpet(); e.preventDefault(); e.stopPropagation(); return; }
    if (k === 'Escape' && !povinny) { zavriBezOdemceni(); e.preventDefault(); e.stopPropagation(); return; }
    if (k === 'Tab' || k === 'Enter' || k === ' ') return; // pohyb po tlačítkách v překryvu
    e.preventDefault(); e.stopPropagation(); // nic nesmí projít do deníku pod zámkem
  };

  var vyrobPrekryv = function (nutne) {
    var o = el('div', 'nz-zamek');
    o.setAttribute('role', 'dialog');
    o.setAttribute('aria-modal', 'true');
    o.setAttribute('aria-label', tr('Deník je zamčený'));
    var vnitrek = el('div', 'nz-in');
    var ikona = el('div', 'nz-ikona');
    ikona.setAttribute('aria-hidden', 'true');
    ikona.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></svg>';
    vnitrek.appendChild(ikona);
    vnitrek.appendChild(el('div', 'nz-znacka', 'nothings'));
    vnitrek.appendChild(el('div', 'nz-kdo', location.hostname));
    vnitrek.appendChild(el('p', 'nz-vysvetleni', tr('Prohlížet může každý. Upravovat jde po zadání PINu.')));
    vnitrek.appendChild(el('p', 'nz-vyzva', tr('Zadej PIN')));
    tecky = el('div', 'nz-tecky');
    tecky.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < DELKA; i++) tecky.appendChild(el('span'));
    vnitrek.appendChild(tecky);
    chyba = el('p', 'nz-chyba');
    chyba.setAttribute('role', 'alert');
    vnitrek.appendChild(chyba);

    var klav = el('div', 'nz-klav');
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'zpet'].forEach(function (c) {
      var b = el('button');
      b.type = 'button';
      if (c === '') { b.className = 'nz-prazdne'; b.tabIndex = -1; b.setAttribute('aria-hidden', 'true'); }
      else if (c === 'zpet') { b.className = 'nz-zpet'; b.textContent = '⌫'; b.setAttribute('aria-label', tr('Smazat číslici')); b.addEventListener('click', zpet); }
      else { b.textContent = c; b.addEventListener('click', function () { cislice(c); }); }
      klav.appendChild(b);
    });
    vnitrek.appendChild(klav);

    bioTl = el('button', 'nz-bio', tr('Odemknout otiskem prstu / Face ID'));
    bioTl.type = 'button';
    bioTl.hidden = true;
    bioTl.addEventListener('click', function () {
      if (bezi) return;
      bezi = true;
      overBiometrii().then(function (ok) {
        bezi = false;
        if (ok) { var z = zarizeni(); z.chyby = 0; ulozZarizeni(z); odemkni(); }
      });
    });
    vnitrek.appendChild(bioTl);

    odkazZapom = el('button', 'nz-odkaz', tr('Zapomenutý PIN?'));
    odkazZapom.type = 'button';
    zapomBlok = el('div', 'nz-zapom');
    zapomBlok.hidden = true;
    zapomBlok.appendChild(el('div', null, tr('Odhlásíš se. Až se znovu přihlásíš, zámek se zruší a můžeš si nastavit nový PIN.')));
    var tl = el('div', 'nz-zapom-tl');
    var ano = el('button', 'nz-ano', tr('Odhlásit'));
    ano.type = 'button';
    ano.addEventListener('click', function () { bezi = true; zapomenuty(); });
    var ne = el('button', 'nz-odkaz', tr('Nechat být'));
    ne.type = 'button';
    ne.addEventListener('click', function () { zapomBlok.hidden = true; odkazZapom.hidden = false; });
    tl.appendChild(ano);
    tl.appendChild(ne);
    zapomBlok.appendChild(tl);
    odkazZapom.addEventListener('click', function () { odkazZapom.hidden = true; zapomBlok.hidden = false; });
    if (!nutne) {
      var jenProhlizet = el('button', 'nz-prohlizet', tr('Jen prohlížet'));
      jenProhlizet.type = 'button';
      jenProhlizet.addEventListener('click', zavriBezOdemceni);
      vnitrek.appendChild(jenProhlizet);
    }
    vnitrek.appendChild(odkazZapom);
    vnitrek.appendChild(zapomBlok);

    o.appendChild(vnitrek);
    return o;
  };

  var nastavPozadi = function (zamknout) {
    var root = document.getElementById('root');
    if (root) {
      try { root.inert = zamknout; } catch (e) {}
      if (zamknout) root.setAttribute('aria-hidden', 'true'); else root.removeAttribute('aria-hidden');
    }
    document.documentElement.classList.toggle('nz-zamceno', zamknout);
  };

  var povinny = false; // číselník přes rozepsaný editor: bez „Jen prohlížet“
  var ukaz = function (nutne) {
    if (ov) return;
    if (!data) return;
    pridejStyl();
    psano = '';
    bezi = false;
    povinny = !!nutne;
    ov = vyrobPrekryv(povinny);
    skryjTlacitko();
    var cred = zarizeni().cred;
    bioTl.hidden = !cred;
    if (cred) umiBiometrii().then(function (a) { if (bioTl && !a) bioTl.hidden = true; });
    document.body.appendChild(ov);
    nastavPozadi(true);
    document.addEventListener('keydown', naKlavesu, true);
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) {}
  };

  var skryj = function () {
    if (!ov) return;
    var o = ov;
    ov = null;
    tecky = chyba = bioTl = zapomBlok = odkazZapom = null;
    document.removeEventListener('keydown', naKlavesu, true);
    nastavPozadi(false);
    o.classList.add('nz-pryc');
    setTimeout(function () { if (o.parentNode) o.parentNode.removeChild(o); }, 200);
  };

  // Číselník zavřený bez PINu: deník zůstává k prohlížení, dole je zase „Upravit“.
  var zavriBezOdemceni = function () {
    if (povinny) return;
    skryj();
    if (zamcenoTed()) ukazTlacitko();
  };

  /* ---------- tlačítko „Upravit“ v zamčeném deníku ---------- */
  var tl = null;
  var ukazTlacitko = function () {
    if (tl || ov || !zamcenoTed()) return;
    pridejStyl();
    tl = el('button', 'nz-upravit');
    tl.type = 'button';
    tl.setAttribute('aria-label', tr('Upravit deník (zadat PIN)'));
    tl.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></svg>';
    tl.appendChild(el('span', null, tr('Upravit')));
    tl.addEventListener('click', function () { ukaz(false); });
    document.body.appendChild(tl);
  };
  var skryjTlacitko = function () {
    if (!tl) return;
    if (tl.parentNode) tl.parentNode.removeChild(tl);
    tl = null;
  };

  window.nothingsZamek = {
    podporovano: podporovano,
    zapnuty: function () { return !!data; },
    maBiometrii: function () { return !!(data && zarizeni().cred); },
    umiBiometrii: umiBiometrii,
    zapni: zapni,
    vypni: vypni,
    pridejBiometrii: pridejBiometrii,
    odeberBiometrii: odeberBiometrii,
    vlastnik: vlastnik,
    zamceno: zamcenoTed,
    odemknout: function () { if (zamcenoTed()) ukaz(false); },
    DELKA: DELKA
  };
})();
