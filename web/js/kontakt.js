/* ============================================================
   nothings.me – kontakt v patičce stránek služby (me80)

   Výchozí popis, e-mail a telefon jsou napsané přímo v patičce každé stránky,
   takže jsou vidět hned a i bez skriptů. Správce je může změnit na
   stránce /admin (dokument nastaveni/kontakt). Tenhle soubor si uložené
   údaje přečte a patičku podle nich přepíše. Prázdné pole = údaj se neukáže,
   popis včetně: me134 ho správce smazal a pořád se mu ukazoval, protože se
   prázdná hodnota brala jako „použij výchozí". Výchozí věta v HTML platí jen
   do chvíle, než se ozve databáze, a když se čtení nepovede.
   ============================================================ */
(function () {
  var ADRESA = 'https://firestore.googleapis.com/v1/projects/nothings-me/databases/(default)/documents/nastaveni/kontakt';
  function vykresli(email, telefon) {
    var mista = document.querySelectorAll('[data-kontakt]');
    Array.prototype.slice.call(mista).forEach(function (misto) {
      misto.textContent = '';
      var casti = [];
      if (/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(email)) casti.push(['mailto:' + email, email]);
      var cislo = telefon.replace(/[^0-9+]/g, '');
      if (/^\+?[0-9]{6,15}$/.test(cislo)) casti.push(['tel:' + cislo, telefon]);
      casti.forEach(function (c) {
        misto.appendChild(document.createTextNode(' · '));
        var a = document.createElement('a');
        a.href = c[0];
        a.textContent = c[1];
        a.style.cssText = 'color: #6b5d4b; white-space: nowrap';
        misto.appendChild(a);
      });
    });
  }
  // me133: patička si pamatuje, jak vypadala naposled, a vykreslí ji hned.
  // Bez toho při každém obnovení probliknul výchozí text z HTML, než dorazila
  // odpověď z databáze: správce smazal telefon, a ten se mu pořád ukazoval.
  var PAMET = 'nothings-kontakt-1';
  function vykresliPopis(popis) {
    Array.prototype.slice.call(document.querySelectorAll('[data-pata-popis]')).forEach(function (m) {
      m.textContent = popis;
      m.style.display = popis ? '' : 'none';
    });
  }
  function zPameti() {
    try {
      var p = JSON.parse(localStorage.getItem(PAMET) || 'null');
      if (!p) return;
      vykresliPopis(String(p.popis || ''));
      vykresli(String(p.email || ''), String(p.telefon || ''));
    } catch (e) {}
  }
  function doPameti(popis, email, telefon) {
    try { localStorage.setItem(PAMET, JSON.stringify({ popis: popis, email: email, telefon: telefon })); } catch (e) {}
  }

  // me131: rok v copyrightu se drží dneška, ať patička nezestárne sama od sebe.
  try {
    var rok = new Date().getFullYear();
    Array.prototype.slice.call(document.querySelectorAll('[data-pata-copyright]')).forEach(function (m) {
      // me769: only the text before the name, the name itself is a link
      var t = m.firstChild;
      if (t && t.nodeType === 3) t.nodeValue = t.nodeValue.replace(/\b20\d\d\b/, String(rok));
    });
  } catch (e) {}
  zPameti();

  // me142: odkazy a vlastník v patičce (dokument nastaveni/paticka, píše se v /admin).
  // Odkazy jsou řádky „text | adresa". Projde jen adresa na téže stránce (/terms),
  // https nebo mailto, nic jiného se nevykreslí. Nic uloženého = platí patička z HTML.
  var PAMET_PATICKA = 'nothings-paticka-1';
  function odkazyZTextu(text) {
    return String(text || '').split('\n').map(function (radek) {
      var i = radek.indexOf('|');
      if (i < 0) return null;
      var napis = radek.slice(0, i).replace(/\s+/g, ' ').trim().slice(0, 40);
      var adresa = radek.slice(i + 1).trim();
      if (!napis || !(/^\/[A-Za-z0-9\-_\/.#]*$/.test(adresa) || /^https:\/\/[^\s"'<>]+$/.test(adresa) || /^mailto:[^\s"'<>]+$/.test(adresa))) return null;
      return [napis, adresa];
    }).filter(Boolean).slice(0, 8);
  }
  function vykresliPaticku(odkazy, vlastnik) {
    var seznam = odkazyZTextu(odkazy);
    if (seznam.length) {
      Array.prototype.slice.call(document.querySelectorAll('[data-pata-odkazy]')).forEach(function (nav) {
        nav.textContent = '';
        seznam.forEach(function (o) {
          var a = document.createElement('a');
          // me276: na blogu (jiná doména) vedou odkazy „/terms“ apod. na nothings.me
          a.href = (o[1].charAt(0) === '/' && /^https:/i.test(window.NOTHINGS_UVOD || '')) ? String(window.NOTHINGS_UVOD).replace(/\/+$/, '') + o[1] : o[1];
          a.textContent = o[0];
          a.style.cssText = 'color: #6b5d4b; padding: 12px 0';
          nav.appendChild(a);
        });
      });
    }
    vlastnik = String(vlastnik || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    // me188: jméno vlastníka vede tam, kam odkaz „about“ z patičky (kdo službu provozuje)
    var oMne = seznam.filter(function (o) { return /^about$/i.test(o[0]); })[0];
    if (vlastnik) {
      Array.prototype.slice.call(document.querySelectorAll('[data-pata-copyright]')).forEach(function (m) {
        // me769: "© 2026 by zoli": a journal name leads to that journal, anything else to the about link as before
        m.textContent = '© ' + new Date().getFullYear() + ' by ';
        var jeDenik = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(vlastnik);
        var cil = jeDenik ? 'https://' + vlastnik + '.nothings.me/' : (oMne ? oMne[1] : '');
        if (cil) {
          var a = document.createElement('a');
          a.href = cil;
          a.textContent = vlastnik;
          a.className = 'pata-jmeno';
          m.appendChild(a);
        } else {
          m.appendChild(document.createTextNode(vlastnik));
        }
      });
    }
  }
  try {
    var ulozena = JSON.parse(localStorage.getItem(PAMET_PATICKA) || 'null');
    if (ulozena) vykresliPaticku(ulozena.odkazy, ulozena.vlastnik);
  } catch (e) {}
  try {
    fetch(ADRESA.replace(/kontakt$/, 'paticka')).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var f = d && d.fields;
      if (!f) return;
      var odkazy = String((f.odkazy && f.odkazy.stringValue) || '');
      var vlastnik = String((f.vlastnik && f.vlastnik.stringValue) || '');
      vykresliPaticku(odkazy, vlastnik);
      try { localStorage.setItem(PAMET_PATICKA, JSON.stringify({ odkazy: odkazy, vlastnik: vlastnik })); } catch (e) {}
    }).catch(function () {});
  } catch (e) {}
  try {
    fetch(ADRESA).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var f = d && d.fields;
      if (!f) return; // nic uloženého: platí výchozí text v patičce
      // popis vlevo v patičce: prázdný = schovat, správce ho smazal
      var popis = String((f.popis && f.popis.stringValue) || '').replace(/\s+/g, ' ').trim().slice(0, 160);
      vykresliPopis(popis);
      var email = String((f.email && f.email.stringValue) || '').trim().slice(0, 120);
      var telefon = String((f.telefon && f.telefon.stringValue) || '').trim().slice(0, 40);
      vykresli(email, telefon);
      doPameti(popis, email, telefon);
    }).catch(function () {});
  } catch (e) {}
})();
