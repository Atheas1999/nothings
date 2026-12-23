/* ============================================================
   nothings.me: a journal kept open gets the new version by itself (me759)

   The icon on a phone only opens the web, so a fresh start always has the newest version.
   But a phone (and a tab on a computer) can keep a journal in memory for days, and then the old
   scripts keep running. When somebody comes back after at least a minute, this file quietly asks
   for /app.html and compares the numbers (?v=) of the scripts with the ones that are running.
   When they differ, the page loads again: no window, no button, no message.

   It never loads again when:
   - something is being written, uploaded, saved or chosen (see pracuje below),
   - the person has touched the page since coming back (it waits for the next return),
   - the same new version was already tried in this tab (no endless circle).
   The place on the page and the chosen filter of the wall come back after it.

   The file stands after gallery.js (it needs _galPamet) and before app.js (which draws the wall).
   ============================================================ */
(function () {
  var MIN_PRYC = 60 * 1000;      // a shorter absence is not worth a question
  var CAS_DOTAZU = 8000;
  var ZKUSENO = 'nothings-verze-zkusena';
  var NAVRAT = 'nothings-verze-navrat';
  var cti = function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } };
  var zapis = function (k, v) { try { sessionStorage.setItem(k, v); return true; } catch (e) { return false; } };
  var smaz = function (k) { try { sessionStorage.removeItem(k); } catch (e) {} };

  /* ---------- after the new load: the same place, the same filter ---------- */
  var dotek = 0;
  ['pointerdown', 'touchstart', 'wheel', 'keydown'].forEach(function (d) {
    window.addEventListener(d, function () { dotek++; }, { capture: true, passive: true });
  });
  (function () {
    var n = null;
    try { n = JSON.parse(cti(NAVRAT) || 'null'); } catch (e) {}
    smaz(NAVRAT);
    if (!n || n.url !== location.href || !(Date.now() - n.kdy < 30000)) return;
    try { if (n.zed && typeof _galPamet !== 'undefined') Object.assign(_galPamet, n.zed); } catch (e) {}
    if (!(n.y > 0)) return;
    var zacatek = Date.now(), pred = dotek, drzi = 0;
    var t = setInterval(function () {
      if (dotek !== pred || Date.now() - zacatek > 8000) { clearInterval(t); return; }
      if (document.documentElement.scrollHeight - window.innerHeight < n.y) return;
      if (Math.abs(window.scrollY - n.y) > 2) { window.scrollTo(0, n.y); drzi = 0; }
      else if (++drzi >= 8) clearInterval(t);   // stayed there for a second, the page has settled
    }, 120);
  })();

  /* ---------- which scripts are running ---------- */
  var bezi = {};
  Array.prototype.forEach.call(document.querySelectorAll('script[src^="/js/"]'), function (s) {
    var m = /^(\/js\/[^?]+)\?v=(.+)$/.exec(s.getAttribute('src'));
    if (m) bezi[m[1]] = m[2];
  });
  // '' = the same version (or an answer that is not our page), otherwise a signature of the new one
  var jina = function (html) {
    var re = /<script[^>]*\ssrc="(\/js\/[^"?]+)\?v=([^"]+)"/g, m, vse = [], lisi = false;
    while ((m = re.exec(html))) { vse.push(m[1] + '=' + m[2]); if (bezi[m[1]] !== m[2]) lisi = true; }
    return lisi && vse.some(function (x) { return x.indexOf('/js/app.js=') === 0; }) ? vse.join('|') : '';
  };

  /* ---------- is anybody in the middle of something? ---------- */
  var vybiraSoubor = false;      // a camera or a gallery hides the page too; the photo must not be lost
  document.addEventListener('click', function (e) {
    var t = e.target; if (t && t.tagName === 'INPUT' && t.type === 'file') vybiraSoubor = true;
  }, true);
  var OTEVRENO = '.se-papir, .mym-prefs, [contenteditable="true"], [role="dialog"], dialog[open], .nz-zamek, .cap-volba, .zm-vratka, #nahravani-fotky';
  var pracuje = function () {
    try {
      if (document.querySelector(OTEVRENO)) return true;
      var a = document.activeElement;
      if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return true;
      return Array.prototype.some.call(document.querySelectorAll('textarea, input'), function (p) {
        // the date stands filled in under every Log of the owner, on its own it is no work
        return !/^(hidden|checkbox|radio|range|color|date|button|submit)$/.test(p.type) && !!p.value;
      });
    } catch (e) { return true; }
  };
  // resolves to true once the database has confirmed every write; without an answer it stays false
  var ulozeno = function () {
    try {
      if (typeof fbDb === 'undefined' || !fbDb || !fbDb.waitForPendingWrites) return Promise.resolve(true);
      return Promise.race([
        fbDb.waitForPendingWrites().then(function () { return true; }, function () { return false; }),
        new Promise(function (r) { setTimeout(function () { r(false); }, 4000); })
      ]);
    } catch (e) { return Promise.resolve(false); }
  };

  var nacti = function () { location.reload(); };
  var obnov = function (verze) {
    if (cti(ZKUSENO) === verze || !zapis(ZKUSENO, verze)) return;
    var zed = null;
    try {
      if (typeof _galPamet !== 'undefined') zed = { ftags: _galPamet.ftags, q: _galPamet.q, sortAsc: _galPamet.sortAsc, shuffleN: _galPamet.shuffleN, activeCol: _galPamet.activeCol, limit: _galPamet.limit };
    } catch (e) {}
    zapis(NAVRAT, JSON.stringify({ url: location.href, kdy: Date.now(), y: Math.round(window.scrollY || 0), zed: zed }));
    api.nacti();
  };

  var ptaSe = false;
  var zkontroluj = function () {
    if (ptaSe || pracuje()) return Promise.resolve();
    ptaSe = true;
    var pred = dotek, stop = window.AbortController ? new AbortController() : null;
    var t = setTimeout(function () { if (stop) stop.abort(); }, CAS_DOTAZU);
    // no-cache: the browser asks the server every time, an unchanged page is a short "nothing new" (304)
    return fetch('/app.html', { cache: 'no-cache', credentials: 'same-origin', signal: stop ? stop.signal : undefined })
      .then(function (r) { return r.ok ? r.text() : ''; })
      .then(function (html) {
        var verze = jina(html);
        if (!verze || cti(ZKUSENO) === verze) return;
        return ulozeno().then(function (ano) {
          if (ano && dotek === pred && document.visibilityState !== 'hidden' && !pracuje()) obnov(verze);
        });
      })
      .catch(function () { /* offline: next time */ })
      .then(function () { clearTimeout(t); ptaSe = false; });
  };

  var pryc = 0;
  var odesel = function () { if (!pryc) pryc = Date.now(); };
  var vratilSe = function () {
    if (document.visibilityState === 'hidden' || !pryc) return;
    var jak = Date.now() - pryc; pryc = 0;
    if (vybiraSoubor) { vybiraSoubor = false; return; }
    if (jak >= MIN_PRYC) zkontroluj();
  };
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') odesel(); else vratilSe(); });
  window.addEventListener('pagehide', odesel);
  window.addEventListener('pageshow', function (e) { if (e.persisted) vratilSe(); });

  // me760: Refresh in Settings. It waits for the writes (4 s at most), then loads whatever is the newest.
  var ted = function () { return ulozeno().then(function () { api.nacti(); }); };

  var api = window.nothingsAktualizace = { zkontroluj: zkontroluj, pracuje: pracuje, nacti: nacti, ted: ted };
})();
