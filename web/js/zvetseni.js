/* me530: snímky na Features jdou rozkliknout. Klik (nebo Enter) otevře snímek přes celou obrazovku,
   klik kamkoli, Esc nebo křížek ho zavře a ohnisko se vrátí na snímek. Styly jsou ve features.html (.zv-*). */
(function () {
  var otevreny = null, odkud = null;
  function zavri() {
    if (!otevreny) return;
    var o = otevreny; otevreny = null;
    o.classList.remove('je-videt');
    document.documentElement.classList.remove('zv-zamceno');
    document.removeEventListener('keydown', klavesa, true);
    setTimeout(function () { if (o.parentNode) o.parentNode.removeChild(o); }, 180);
    if (odkud && odkud.focus) odkud.focus({ preventScroll: true });
  }
  function klavesa(e) { if (e.key === 'Escape') { e.preventDefault(); zavri(); } }
  function otevri(img) {
    if (otevreny) return;
    odkud = img;
    var o = document.createElement('div');
    o.className = 'zv-ov';
    o.setAttribute('role', 'dialog');
    o.setAttribute('aria-modal', 'true');
    o.setAttribute('aria-label', img.getAttribute('alt') || 'Screenshot');
    var velky = document.createElement('img');
    velky.src = img.currentSrc || img.src;
    velky.alt = img.getAttribute('alt') || '';
    velky.className = 'zv-img';
    var x = document.createElement('button');
    x.type = 'button'; x.className = 'zv-zavrit'; x.setAttribute('aria-label', 'Close');
    x.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    o.appendChild(velky); o.appendChild(x);
    o.addEventListener('click', zavri);
    document.body.appendChild(o);
    document.documentElement.classList.add('zv-zamceno');
    document.addEventListener('keydown', klavesa, true);
    otevreny = o;
    requestAnimationFrame(function () { o.classList.add('je-videt'); x.focus({ preventScroll: true }); });
  }
  function priprav() {
    var obrazky = document.querySelectorAll('.n-scena img');
    for (var i = 0; i < obrazky.length; i++) (function (img) {
      img.classList.add('zv-lze');
      img.setAttribute('tabindex', '0');
      img.setAttribute('role', 'button');
      img.setAttribute('title', 'Open larger');
      img.addEventListener('click', function () { otevri(img); });
      img.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); otevri(img); } });
    })(obrazky[i]);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', priprav); else priprav();
})();
