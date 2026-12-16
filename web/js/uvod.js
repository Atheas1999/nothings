/* me682: tabs above the list "In every journal" on the front page. They only show or hide
   the groups (Write, Keep, Yours). Without this script the tabs stay hidden and the whole list shows. */
(function () {
  'use strict';
  var nav = document.querySelector('.us-zalozky');
  if (!nav) return;
  var tlacitka = Array.prototype.slice.call(nav.querySelectorAll('button'));
  var skupiny = Array.prototype.slice.call(document.querySelectorAll('.us-skupina'));
  function ukaz(b) {
    var co = b.getAttribute('data-skupina');
    tlacitka.forEach(function (t) { var on = t === b; t.classList.toggle('on', on); t.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    skupiny.forEach(function (g) { g.hidden = !!co && g.getAttribute('data-skupina') !== co; });
  }
  nav.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button');
    if (b) ukaz(b);
  });
  nav.hidden = false;
})();
