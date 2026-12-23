/* me730: Everything on nothings.me, made of many journals.
   The same picture as /everything in a journal (js/everything.js), but its pieces come from every journal
   whose owner said yes twice: to the shared wall (document sdilene/<name>) and to this page
   (document sdilene-everything/<name>), and who has Everything on in their own journal (meta.everything).
   Only posts come here, the ones the wall may show too: public, not in a collection kept only on pages,
   and only the chosen ones where the owner chose "Only chosen posts". Never the Log, Now or Links.
   The whole picture holds as much as one journal's Everything (PHOTOS_MAX in everything.js), not more:
   the owner's decision of 18 December 2026 ("the same number of posts as on zoli").
   Nothing is counted or ranked: the journals are picked at random and mixed, the words of one post stay in order. */
(function () {
  'use strict';
  var DENIKU = 12, Z_DENIKU = 60, FOTEK_CELKEM = 150, POMER = 3 / 4;
  var TVAR = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;
  var JE_Z_ULOZISTE = /^https?:\/\/firebasestorage\.googleapis\.com\//i;
  // the same address the journal uses for an opened photo (detailImg in core.js); everything.js makes the small one from it
  var velka = function (u) { return JE_Z_ULOZISTE.test(u || '') ? 'https://wsrv.nl/?url=' + encodeURIComponent(u) + '&w=1200&output=webp&q=82&we&maxage=1y' : u; };
  var isDay = function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d || ''); };

  function zamichej(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }

  // Up to DENIKU journals with both consents, from a random place in the alphabet (as the wall does), never the whole list.
  function deniky(db) {
    var ZNAKY = 'abcdefghijklmnopqrstuvwxyz0123456789';
    var start = ZNAKY.charAt(Math.floor(Math.random() * ZNAKY.length)) + ZNAKY.charAt(Math.floor(Math.random() * ZNAKY.length));
    var col = db.collection('sdilene-everything');
    var jmena = function (s) { var v = []; s.forEach(function (d) { if (TVAR.test(d.id)) v.push(d.id); }); return v; };
    var za = col.orderBy('__name__').startAt(start).limit(DENIKU).get().then(jmena);
    var pred = col.orderBy('__name__').endBefore(start).limit(DENIKU).get().then(jmena).catch(function () { return []; });
    return Promise.all([za, pred]).then(function (r) { return zamichej(r[0].concat(r[1]).slice(0, DENIKU)); });
  }

  // Photos of a post: the chosen one first, then the ones in the text (as everything.js does in a journal).
  function fotky(e, V) {
    var out = [e.cover, e.photo].filter(function (x) { return /^https:\/\//i.test(x || ''); });
    var r = V.rozeber(e.notes);
    if (r.src && /^https:\/\//i.test(r.src) && out.indexOf(r.src) === -1) out.push(r.src);
    return out;
  }

  // Pieces of one journal: { day, at, f, t }. Only what the wall may show. me731: no journal name travels with a piece.
  function kusy(db, V, j) {
    var souhlas = db.doc('sdilene/' + j).get().then(function (d) { return d.exists; }).catch(function () { return false; });
    var meta = db.doc('denik/' + j + '/galerie-v2/meta').get().then(function (m) {
      var d = m.exists ? (m.data() || {}) : {};
      return { everything: d.everything === true, skryte: V.skryteKolekce(d.collections), vyber: d.feedVyber === true };
    }).catch(function () { return null; });
    var zaznamy = db.collection('denik/' + j + '/galerie-v2').where('deleted', '==', false);
    var vse = zaznamy.orderBy('date', 'desc').limit(Z_DENIKU).get().catch(function (err) {
      if (err && err.code === 'failed-precondition') return zaznamy.limit(Z_DENIKU).get();
      throw err;
    });
    function vybrane() {
      var q = zaznamy.where('naNothings', '==', true);
      return q.orderBy('date', 'desc').limit(Z_DENIKU).get().catch(function (err) {
        if (err && err.code === 'failed-precondition') return q.limit(200).get();
        throw err;
      }).then(V.data).catch(function () { return []; });
    }
    return Promise.all([souhlas, meta, vse]).then(function (r) {
      var md = r[1];
      if (!r[0] || !md || !md.everything) return [];
      return (md.vyber ? vybrane() : Promise.resolve(V.data(r[2]))).then(function (seznam) {
        var L = [];
        V.kZobrazeni(seznam).filter(function (e) { return !V.jeVeSkryte(e, md.skryte) && (!md.vyber || e.naNothings === true) && isDay(e.date); }).forEach(function (e) {
          var f = fotky(e, V).map(velka), t = [String(e.title || '').trim(), V.rozeber(e.notes).text || ''].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
          if (!f.length && !t) return;
          L.push({ day: e.date, at: e.createdAt || 0, f: f[0] || '', t: t });
          f.slice(1).forEach(function (x) { L.push({ day: e.date, at: e.createdAt || 0, f: x, t: '' }); });
        });
        return L;
      });
    }).catch(function () { return []; });
  }

  // As much as one journal's Everything: at most FOTEK_CELKEM pieces with a photo, taken evenly from the journals.
  function omez(poDenicich) {
    var s = poDenicich.filter(function (l) { return l.length; }).map(function (l) { return zamichej(l.slice()); });
    var out = [], fotek = 0, i = 0, zbyva = true;
    while (zbyva) {
      zbyva = false;
      for (var k = 0; k < s.length; k++) {
        var e = s[k][i]; if (!e) continue; zbyva = true;
        if (e.f) { if (fotek >= FOTEK_CELKEM) continue; fotek++; }
        out.push(e);
      }
      i++;
    }
    return out.sort(function (a, b) { return a.day < b.day ? -1 : a.day > b.day ? 1 : a.at - b.at; });
  }

  function pust() {
    var kam = document.getElementById('everything-vsech'), V = window.NothingsVyrez, EV = window.NothingsEverything;
    if (!kam || !V || !EV || !V.databaze) return;
    var db = V.databaze(); if (!db) { kam.hidden = true; return; }
    deniky(db).then(function (jmena) {
      return Promise.all(jmena.map(function (j) { return kusy(db, V, j); }));
    }).then(function (vse) {
      var L = omez(vse);
      if (!L.length) { kam.hidden = true; return; }
      // me735: 4:3 by the width (the owner's decision after the window's full height was too tall and two thirds too low)
      EV.mount(kam, { items: L, about: false, noindex: false, pomer: POMER, onLeave: function () { location.href = '/'; } });
    }).catch(function () { kam.hidden = true; });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pust); else pust();
})();
