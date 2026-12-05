/* ============================================================
   nothings.me – deníky s vlastní doménou (me86)

   Deník běží na adrese jmeno.nothings.me. Vybraný deník může mít navíc
   vlastní doménu: návštěvník pak vidí jen ji (nothings.cz), ale pod kapotou
   je to pořád tentýž deník ve stejném systému.

   Tabulka je schválně tady na jednom místě a je krátká. Načítá se jako první
   skript na každé stránce, která skládá adresu deníku.
   STEJNÁ TABULKA je ve Workeru (stavba/cloudflare/worker.js) – držet v souladu.
   Úvodní stránka (index.html) má tenhle soubor vložený přímo v sobě: po změně spusť
   node stavba/nastroje/vlozit-uvod.js web --zapis (hlídá to pust-testy.sh).

   Pole:
     domena       vlastní doména deníku (bez www, malými písmeny)
     jazyk        jazyk rozhraní deníku ('cs' nebo 'en'); bez něj platí js/config.js
     presmerovat  true  = doména je ostrá: jmeno.nothings.me se přesměruje na ni
                          a odkazy na deník vedou na ni
                  false = doména se teprve chystá (nebo je odpojená): deník se dá
                          prohlížet na jmeno.nothings.me a nikam se nepřesměrovává
     odpojena     true  = me494: bývalá vlastní doména, deník už neukazuje. Worker
                          pošle její úvod na nothings.me a ostatní adresy na stejnou
                          cestu v jmeno.nothings.me. Staré odkazy tvaru
                          doména/#journal/<id> (mřížku Worker nevidí) skončí na
                          nothings.me/#journal/<id> a odtud je níž pošle tenhle soubor.
   ============================================================ */
(function () {
  var DENIKY = {
    zoli: { domena: 'nothings.cz', jazyk: 'en', presmerovat: false, odpojena: true }
  };

  var ma = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  var podleDomeny = {};
  Object.keys(DENIKY).forEach(function (j) { podleDomeny[DENIKY[j].domena] = j; });
  var bezWww = function (host) { return String(host || '').toLowerCase().replace(/^www\./, ''); };

  window.NOTHINGS_VLASTNI_DOMENY = DENIKY;

  // me494: starý odkaz na záznam z odpojené domény (nothings.cz/#journal/<id>) přijde
  // přes Worker na úvod nothings.me i s mřížkou. Pošli ho do deníku, kam záznam patří.
  try {
    var h0 = String(location.hostname || '').toLowerCase();
    if ((h0 === 'nothings.me' || h0 === 'www.nothings.me') && location.pathname === '/' &&
        /^#journal\/[A-Za-z0-9_-]+$/.test(location.hash || '')) {
      var odp = Object.keys(DENIKY).filter(function (j) { return DENIKY[j].odpojena; });
      // Pojistka proti kolečku: prohlížeč, který si pamatuje staré trvalé přesměrování
      // jmeno.nothings.me -> doména, by se sem vracel pořád dokola. Pošli ho jen jednou za minutu.
      var KLIC = 'nothings-odpojena-skok', ted = Date.now(), byl = 0;
      try { byl = Number(sessionStorage.getItem(KLIC)) || 0; } catch (e) {}
      if (odp.length === 1 && !(ted - byl < 60000)) {
        try { sessionStorage.setItem(KLIC, String(ted)); } catch (e) {}
        location.replace('https://' + odp[0] + '.nothings.me/' + location.hash);
      }
    }
  } catch (e) {}

  // Jméno deníku, který bydlí na téhle doméně (s www i bez), nebo ''.
  window.nothingsDenikNaDomene = function (host) {
    var h = bezWww(host);
    return ma(podleDomeny, h) ? podleDomeny[h] : '';
  };
  // Nastavení deníku z tabulky, nebo null.
  window.nothingsVlastniDomena = function (jmeno) {
    return ma(DENIKY, jmeno) ? DENIKY[jmeno] : null;
  };
  // Hostitel, na kterém se má deník otevírat a odkazovat: ostrá vlastní
  // doména, jinak jmeno.nothings.me.
  window.nothingsHostDeniku = function (jmeno) {
    var d = ma(DENIKY, jmeno) ? DENIKY[jmeno] : null;
    return d && d.presmerovat ? d.domena : jmeno + '.nothings.me';
  };
  // Jméno deníku podle adresy, ze které návštěvník přišel (referrer): pozná
  // jmeno.nothings.me i vlastní doménu. Jinak ''.
  window.nothingsDenikZAdresy = function (adresa) {
    var m = /^https:\/\/([a-z0-9.-]+)\//i.exec(String(adresa || ''));
    if (!m) return '';
    var h = m[1].toLowerCase();
    var vlastni = window.nothingsDenikNaDomene(h);
    if (vlastni) return vlastni;
    var s = /^([a-z0-9-]+)\.nothings\.me$/.exec(h);
    return s && s[1] !== 'www' ? s[1] : '';
  };
})();
