/* me721: everything, the opposite of nothings.
   The same photos and words as the journal, all at once: a torn picture that never settles.
   Loaded only when somebody opens /everything in a journal whose owner switched it on.
   It never counts, ranks or picks: every published word passes, in the order it was written.
   Safety: no spot on the picture changes more often than about twice a second, it stands still
   for people who asked their device for less motion, and Stop and the way out are always in view.
   me730: the same picture can be made of many journals (nothings.me/everything): the page hands over the
   pieces it gathered itself (o.items), and no noindex (o.noindex false);
   me731: nothing says which journal a piece comes from (the owner's decision).
   me736: on a phone the picture measures the visible screen (100dvh, safe area), so the row with Stop and nothings is not hidden under the browser's bar.
   me729: the warning in front of it is gone (the owner's decision); the page opens straight into the picture
   (me741: the few words under it are gone too). Less motion in the system still means a picture that stands.
   me728: Stop is back. The storm stops and calms down within a few seconds, the colours lose their
   edge, and the picture becomes a box of memories: tap a piece and the whole thing opens and stays,
   nobody takes it. Go on brings the storm back, and the storm takes what was left open. */
(function () {
  'use strict';
  const BLACK = '#120d0a', PAPER = '#fdfbf6', RED = '#e8261c', INKS = [RED, BLACK, PAPER, '#f3ebdd'], FOCUS = [.5, .45];
  const lum = c => { const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(x => x <= .04 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  const ratio = (a, b) => { const x = lum(a) + .05, y = lum(b) + .05; return Math.max(x, y) / Math.min(x, y); };
  const PAIRS = INKS.flatMap(a => INKS.filter(b => ratio(a, b) >= 3.4).map(b => [a, b]));
  // The typefaces of nothings. [style, family, size, share]
  const FACES = [['900', 'Satoshi', 1.2, 5], ['400', 'Satoshi', 1.2, 1], ['600', 'Spectral', 1.28, 4], ['italic 400', 'Spectral', 1.3, 3], ['700', '"Space Mono"', 1.12, 3], ['700', '"Courier Prime"', 1.25, 2]];
  const BAG = FACES.flatMap(f => Array(f[3]).fill(f));
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const GROUP_PHOTOS = 8; // thin months are joined with their neighbours until there is enough to tear

  // Every word of a piece, in order. [bare word, piece, word as written]
  const wordsOf = L => L.flatMap((e, n) => e.t ? e.t.split(/\s+/).filter(Boolean).map(w => [w.replace(/^[^\p{L}\p{N}\p{Emoji}]+|[^\p{L}\p{N}\p{Emoji}\uFE0F]+$/gu, '') || w, n, w]) : []);
  const plain = html => {
    const d = new DOMParser().parseFromString('<body>' + String(html || '').replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/blockquote)\b[^>]*>/gi, '$& ') + '</body>', 'text/html');
    d.querySelectorAll('script,style,img,iframe,video').forEach(x => x.remove());
    return (d.body.textContent || '').replace(/\s+/g, ' ').trim();
  };
  // The chosen preview photo first, then every photo in the text.
  const photosOf = e => {
    const s = String(e.notes || ''), out = [e.cover, e.photo].filter(x => /^https:\/\//i.test(x || ''));
    (s.match(/<img[^>]+>/ig) || []).forEach(t => { if (/lc-fav|s2\/favicons/i.test(t)) return; const m = t.match(/\ssrc=["']([^"']+)["']/i); if (m && /^https:\/\//i.test(m[1]) && out.indexOf(m[1]) === -1) out.push(m[1].replace(/&amp;/g, '&')); });
    if (!out.length) { const yt = s.match(/(?:youtube\.com\/(?:watch\?[^"'<>\s]*v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i); if (yt) out.push('https://i.ytimg.com/vi/' + yt[1] + '/hqdefault.jpg'); }
    return out;
  };
  const isDay = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
  const dayOf = ms => { const d = new Date(ms || Date.now()), p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };

  // Everything published in the journal, oldest first. Drafts and the trash never come here.
  async function gather(o) {
    const L = [];
    (o.posts || []).forEach(e => {
      if (!e || e.deleted || e.purged || e.koncept || e.meta || e.page || !isDay(e.date)) return;
      const f = photosOf(e).map(o.photo), t = [String(e.title || '').trim(), plain(e.notes)].filter(Boolean).join(' ');
      if (!f.length && !t) return;
      L.push({ day: e.date, at: e.createdAt || 0, f: f[0] || '', t: t });
      f.slice(1).forEach(x => L.push({ day: e.date, at: e.createdAt || 0, f: x, t: '' }));
    });
    const rows = async (path, fn) => { try { (await o.db.collection(path).get()).docs.forEach(d => { const p = fn(d.data() || {}); if (p && p.t && isDay(p.day)) L.push(Object.assign({ at: 0, f: '' }, p)); }); } catch (e) {} };
    const ms = v => v && typeof v.toMillis === 'function' ? v.toMillis() : (typeof v === 'number' ? v : 0);
    await Promise.all((o.pages || []).map(s =>
      s.log ? rows(o.paths.log(s.id), x => ({ day: String(x.den || ''), t: ((typeof x.zalozka === 'string' && x.zalozka ? x.zalozka + ': ' : '') + String(x.text || '')).trim() }))
      : s.now ? rows(o.paths.now(s.id), x => ({ day: isDay(x.od) ? x.od : dayOf(ms(x.createdAt)), t: String(x.text || '').trim() }))
      : s.links ? rows(o.paths.links(s.id), x => ({ day: dayOf(ms(x.createdAt)), t: [String(x.nazev || '').trim(), String(x.poznamka || '').trim()].filter(Boolean).join('. ') }))
      : null));
    /* me758: the photos on Now belong here too, but only as long as a visitor sees them there (the page decides which
       ones live). Only in the journal's own picture; the shared one on nothings.me never asks for them. */
    if (o.nowPhotos) (o.pages || []).forEach(s => { if (s && s.now) try { (o.nowPhotos(s) || []).forEach(x => { if (x && x.url) L.push({ day: dayOf(x.kdy), at: x.kdy || 0, f: o.photo(x.url), t: '' }); }); } catch (e) {} });
    return L.sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : a.at - b.at);
  }
  // Months, newest first. A month with little in it is joined with older ones, so nothing is left out.
  function groups(L) {
    const keys = []; L.forEach(e => { const k = e.day.slice(0, 7); if (keys.indexOf(k) === -1) keys.push(k); });
    keys.sort().reverse();
    const out = []; let cur = [];
    const photos = ks => L.filter(e => e.f && ks.indexOf(e.day.slice(0, 7)) !== -1).length;
    keys.forEach(k => { cur.push(k); if (photos(cur) >= GROUP_PHOTOS) { out.push(cur); cur = []; } });
    if (cur.length) { if (out.length) out[out.length - 1] = out[out.length - 1].concat(cur); else out.push(cur); }
    const year = String(new Date().getFullYear()), name = k => MONTHS[+k.slice(5) - 1] + (k.slice(0, 4) === year ? '' : ' ' + k.slice(0, 4));
    // me723: no months to choose from any more. It takes the whole journal at once.
    return L.length ? [{ label: '', L: L, ph: [], asked: false }] : [];
  }

  const PHOTOS_MAX = 150;
  /* me727: the noise is made of small photos (half the width), so a phone downloads and holds about a quarter of what it did.
     The full photo is fetched one at a time, only when one fills the picture or is opened; a few of them are kept. */
  const SMALL_W = 600, BIG_KEEP = 6;
  const small = u => /^https:\/\/wsrv\.nl\/\?/.test(u || '') && u.indexOf('&w=1200&') > 0 ? u.replace('&w=1200&', '&w=' + SMALL_W + '&') : u;
  const bigs_kept = [];
  // want(e, done): the full photo of e, kept in e.big; the oldest kept one is let go
  function want(e, done) {
    if (!e || !e.f) return; if (e.big) { if (done) done(e.big); return; }
    if (small(e.f) === e.f) { if (e.im) { e.big = e.im; if (done) done(e.big); } return; }
    if (e.asking) { if (done) e.asking.push(done); return; }
    e.asking = done ? [done] : []; const b = new Image;
    b.onload = () => { const q = e.asking || []; e.asking = null; if (!b.naturalWidth) return; e.big = b; bigs_kept.push(e); while (bigs_kept.length > BIG_KEEP) bigs_kept.shift().big = null; q.forEach(f => { try { f(b); } catch (x) {} }); };
    b.onerror = () => { e.asking = null; }; b.src = e.f;
  }
  // how large the full photo will be, told from the small one (uploads are at most 1200 px on the longer side)
  const fullSize = im => { const w = im.naturalWidth, h = im.naturalHeight, k = w >= SMALL_W ? Math.min(2, 1200 / Math.max(w, h) ) : 1; return [w * Math.max(1, k), h * Math.max(1, k)]; };
  const CSS = `
/* me722: no longer over the whole screen. A picture on the journal's page, as wide as the text on Features (952 px), never taller than the screen. */
.ev{--bw:min(100vw,952px);--bx:min(var(--bw),70vh);color:#3a2f24;font:18px/1.65 Satoshi,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.ev *{box-sizing:border-box}.ev [hidden]{display:none!important}
.ev button{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;min-height:44px;cursor:pointer;border-radius:0}
.ev button:focus-visible,.ev canvas:focus-visible{outline:2px solid #8a5a34;outline-offset:3px}
/* me726: the text reads like any other page of the journal: Satoshi text, the same column and sizes */
.ev-link{color:#7a5230!important;text-decoration:underline;text-decoration-color:#dccdb2;text-decoration-thickness:1px;text-underline-offset:4px}
.ev-link:hover{text-decoration-color:#7a5230}
@media (max-width:639px){.ev{font-size:17px}}
.ev-out,.ev-big span{font-family:Spectral,Georgia,serif}
.ev-storm{display:flex;flex-direction:column;align-items:center;padding:24px 0 32px}
.ev-box{position:relative;flex:none;width:var(--bw);height:var(--bx);overflow:hidden;border-radius:6px;background:${BLACK}}.ev-box>canvas{position:absolute;inset:0;width:100%;height:100%;cursor:pointer}
.ev-bar{flex:none;width:var(--bw);display:flex;align-items:center;gap:20px;padding:6px 16px;font-size:17px;color:#6b5d4b}
@media (min-width:1000px){.ev-bar{padding-left:0;padding-right:0}}
@media (max-width:999px){.ev-storm{padding-top:0}.ev-box{border-radius:0}}
/* on a phone it takes the whole screen, as in me721 */
@media (max-width:700px){.ev-storm{position:fixed;inset:0;height:100vh;height:100dvh;z-index:2147483000;padding:0;background:${BLACK}}.ev-box{flex:1;width:100%;height:auto;min-height:0}.ev-bar{width:100%;background:${PAPER};padding-bottom:calc(6px + env(safe-area-inset-bottom,0px))}}
/* me736: on a phone the picture is as tall as the visible part of the screen (dvh), so Stop and nothings stay above the browser's own bottom bar */
.ev-tabs{display:flex;gap:20px;overflow-x:auto;scrollbar-width:none;min-width:0}.ev-tabs::-webkit-scrollbar{display:none}.ev-tabs button{white-space:nowrap}
.ev-bar [aria-pressed=true]{color:#3b2c20;box-shadow:inset 0 -2px #8a5a34}.ev-out{margin-left:auto!important;color:#3b2c20!important;font-size:19px}
.ev-run{font-family:Spectral,Georgia,serif;font-size:19px;color:#6b5d4b!important}.ev-box.ev-still .ev-big{cursor:grab}.ev-run:hover{color:#3b2c20!important}
@keyframes ev-rest{0%{opacity:0;transform:scale(.96) rotate(var(--r))}100%{opacity:1;transform:rotate(var(--r))}}
.ev-big{position:absolute;inset:0;margin:auto!important;overflow:hidden;border-radius:6px!important;background:#fbf4e4!important;max-width:92%;max-height:92%;width:fit-content;height:fit-content;min-height:0!important;display:block;text-align:left}
.ev-big img{display:block;pointer-events:none;-webkit-user-drag:none;user-select:none;max-width:calc(var(--bw)*.92*var(--k,1));max-height:calc(var(--bx)*.92*var(--k,1))}.ev-big span{display:block;padding:28px;max-width:calc(34em*var(--k,1));font-size:20px;line-height:1.5;max-height:calc(var(--bx)*.8);overflow:hidden}
.ev-quiet{min-height:60vh}
@media (prefers-reduced-motion:reduce){.ev *,.ev *::before,.ev *::after{animation:none!important;transition:none!important}}
.ev-big{transform:rotate(var(--r,0deg));animation:var(--a) var(--d,.6s) both}
.ev-box.ev-quake>canvas{animation:ev-quake .38s}
@keyframes ev-quake{0%,100%{transform:none}15%{transform:translate(-14px,9px)}30%{transform:translate(12px,-10px)}45%{transform:translate(-9px,-6px)}60%{transform:translate(7px,8px)}80%{transform:translate(-4px,3px)}}
@keyframes ev-bounce{0%{transform:scale(.15)}45%{transform:scale(1.14) rotate(var(--r))}65%{transform:scale(.93) rotate(var(--r))}82%{transform:scale(1.04) rotate(var(--r))}100%{transform:rotate(var(--r))}}
@keyframes ev-slam{0%{transform:scale(3.4);opacity:0}28%{transform:scale(1) rotate(var(--r));opacity:1}40%{transform:translate(-13px,8px) rotate(var(--r))}52%{transform:translate(11px,-7px) rotate(var(--r))}66%{transform:translate(-7px,-4px) rotate(var(--r))}82%{transform:translate(4px,3px) rotate(var(--r))}100%{transform:rotate(var(--r))}}
@keyframes ev-drop{0%{transform:translateY(-130vh) rotate(-9deg)}45%{transform:translateY(0) rotate(var(--r))}60%{transform:translateY(-13vh) rotate(var(--r))}74%{transform:translateY(0) rotate(var(--r))}85%{transform:translateY(-4vh) rotate(var(--r))}100%{transform:rotate(var(--r))}}
@keyframes ev-spin{0%{transform:rotate(-620deg) scale(0)}70%{transform:rotate(12deg) scale(1.1)}100%{transform:rotate(var(--r))}}
@keyframes ev-side{0%{transform:translateX(var(--from)) skewX(24deg)}55%{transform:translateX(calc(var(--from)*-.06)) skewX(-9deg) rotate(var(--r))}78%{transform:translateX(calc(var(--from)*.02)) skewX(3deg) rotate(var(--r))}100%{transform:rotate(var(--r))}}
@keyframes ev-punch{0%{transform:scale(0)}55%{transform:scale(1.42) rotate(var(--r))}100%{transform:rotate(var(--r))}}
@keyframes ev-flip{0%{transform:perspective(900px) rotateX(-96deg)}55%{transform:perspective(900px) rotateX(22deg) rotate(var(--r))}78%{transform:perspective(900px) rotateX(-9deg) rotate(var(--r))}100%{transform:rotate(var(--r))}}
@keyframes ev-slices{0%{clip-path:inset(0 0 88% 0);transform:translateX(-18%)}20%{clip-path:inset(30% 0 45% 0);transform:translateX(14%)}40%{clip-path:inset(62% 0 8% 0);transform:translateX(-9%)}60%{clip-path:inset(10% 0 30% 0);transform:translateX(6%)}80%{clip-path:inset(0 0 12% 0);transform:translateX(-3%) rotate(var(--r))}100%{clip-path:inset(0);transform:rotate(var(--r))}}
@keyframes ev-creep{0%{transform:scale(.9);opacity:0}100%{transform:rotate(var(--r));opacity:1}}
@keyframes ev-stretch{0%{transform:scale(2.6,.04)}40%{transform:scale(.8,1.25) rotate(var(--r))}65%{transform:scale(1.1,.92) rotate(var(--r))}100%{transform:rotate(var(--r))}}
@keyframes ev-yank{0%{transform:rotate(var(--r))}22%{transform:translate(calc(var(--tx)*-.03),calc(var(--ty)*-.03)) rotate(var(--r)) scale(1.03)}100%{transform:translate(var(--tx),var(--ty)) rotate(var(--spin))}}
@keyframes ev-tug{0%{transform:rotate(var(--r))}14%{transform:translate(calc(var(--tx)*.07),calc(var(--ty)*.07)) rotate(var(--r))}26%{transform:translate(calc(var(--tx)*.02),calc(var(--ty)*.02)) rotate(var(--r))}42%{transform:translate(calc(var(--tx)*.13),calc(var(--ty)*.13)) rotate(calc(var(--r) + 4deg))}56%{transform:translate(calc(var(--tx)*.06),calc(var(--ty)*.06)) rotate(var(--r))}68%{transform:translate(calc(var(--tx)*.2),calc(var(--ty)*.2)) rotate(calc(var(--r) - 5deg))}100%{transform:translate(var(--tx),var(--ty)) rotate(var(--spin))}}
@keyframes ev-pluck{0%{transform:rotate(var(--r))}30%{transform:scale(1.06) rotate(var(--r))}100%{transform:scale(0) rotate(var(--spin))}}
@keyframes ev-drag{0%{transform:rotate(var(--r))}70%{transform:translate(calc(var(--tx)*.12),calc(var(--ty)*.12)) rotate(calc(var(--r) + 3deg))}100%{transform:translate(var(--tx),var(--ty)) rotate(var(--spin))}}
@keyframes ev-crumple{0%{transform:rotate(var(--r))}35%{transform:scale(.7,.85) rotate(calc(var(--r) + 8deg))}60%{transform:scale(.45,.5) rotate(calc(var(--r) - 12deg))}100%{transform:translate(var(--tx),var(--ty)) scale(.1) rotate(var(--spin))}}`;

  function mount(el, o) {
    let dead = false, still = matchMedia('(prefers-reduced-motion:reduce)').matches, timer = 0, big = null, own, CX, CY, S, L = [], G = null, GS = [], wait = 0;
    const EV = api.ev = {}, passed = v => EV.onWord && EV.onWord(v);
    const h = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text) x.textContent = text; return x; };
    const style = h('style'); style.textContent = CSS; document.head.appendChild(style);
    const robots = h('meta'); robots.name = 'robots'; robots.content = 'noindex'; if (o.noindex !== false) document.head.appendChild(robots);
    const title = document.title; document.title = 'Everything';
    const root = h('div', 'ev'); el.appendChild(root);

    // me729: no warning in front of it any more (the owner's decision). The page opens straight into the picture.
    // People who asked their system for less motion still get a picture that stands still.
    // 1) everything
    const storm = h('main', 'ev-storm'), box = h('div', 'ev-box'), cv = h('canvas'), g = cv.getContext('2d');
    storm.setAttribute('aria-label', 'Everything');
    cv.tabIndex = 0; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Torn photos and words from this journal, always changing');
    // me723 took the months and Stop away; me728 brings Stop back as a quiet word beside nothings. nothings is still the way out.
    const bar = h('div', 'ev-bar'), run = h('button', 'ev-run', 'Stop'), out = h('button', 'ev-out', 'nothings');
    box.append(cv); bar.append(run, out); storm.append(box, bar);
    // me741: the words under the picture are gone (the owner's decision); only Stop and nothings stand under it.
    let stopped = false, calming = 0;
    // 2) and back: nothing
    const quiet = h('main', 'ev-quiet'); quiet.hidden = true;
    root.append(storm, quiet);

    const shown = new Set; let lastShown = -1, lastWay = '', burn = null;
    // Several can be open at once. The more of them, the faster the noise underneath and the sooner someone takes them, all of them.
    let bigs=[],raiding=0;const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches,rnd=(a,b)=>a+Math.random()*(b-a);
    function gone(el){const i=bigs.indexOf(el);if(i<0)return;bigs.splice(i,1);el.remove();big=bigs[bigs.length-1]||null}
    function close(){bigs.forEach(x=>x.remove());bigs=[];big=null}
    // me728: every card can be dragged around like on a table once the picture is stopped; a short tap closes it, a longer pull moves it.
    // The position changes, not the transform, so Go on can still take it from where it lies.
    let zTop=1;function handy(el){el.style.touchAction='none';el.style.zIndex=++zTop;let p0=null,moved=false;
      el.onpointerdown=w=>{if(!stopped)return;w.preventDefault();p0=[w.clientX,w.clientY,el.offsetLeft,el.offsetTop];moved=false;try{el.setPointerCapture(w.pointerId)}catch(x){}el.style.zIndex=++zTop;const i=bigs.indexOf(el);if(i>=0)bigs.splice(i,1);bigs.push(el);big=el;el.style.cursor='grabbing'};
      el.onpointermove=w=>{if(!p0)return;const dx=w.clientX-p0[0],dy=w.clientY-p0[1];if(!moved&&Math.hypot(dx,dy)<6)return;moved=true;el.style.inset='auto';el.style.left=p0[2]+dx+'px';el.style.top=p0[3]+dy+'px'};
      el.onpointerup=el.onpointercancel=w=>{if(!p0)return;p0=null;el.style.cursor='';if(!moved&&w.type==='pointerup')gone(el)};el.onlostpointercapture=()=>{p0=null;el.style.cursor=''};
      el.onclick=()=>{if(!stopped)gone(el)}}
    function shake(){box.classList.remove('ev-quake');void box.offsetWidth;box.classList.add('ev-quake')}
    function take(el,quick){if(stopped||el._out||bigs.indexOf(el)<0)return;el._out=1;const a=Math.random()*Math.PI*2,outs=[['yank',.22,'ease-in'],['tug',.75,'ease-in'],['pluck',.2,'ease-in'],['drag',.9,'cubic-bezier(.7,0,1,.6)'],['crumple',.4,'ease-in']],o=outs[Math.floor(Math.random()*(quick?3:outs.length))*(quick?2:1)%outs.length],d=quick?Math.min(o[1],.3):o[1];
      el.style.setProperty('--tx',Math.cos(a)*130+'vmax');el.style.setProperty('--ty',Math.sin(a)*130+'vmax');el.style.setProperty('--spin',rnd(-70,70)+'deg');el.style.transformOrigin=['0 0','100% 0','0 100%','100% 100%','50% 50%'][Math.floor(Math.random()*5)];
      el.style.setProperty('--a','ev-'+o[0]);el.style.setProperty('--d',d+'s');el.style.animationTimingFunction=o[2];el.onclick=null;el.onanimationend=()=>gone(el);setTimeout(()=>gone(el),d*1000+300)}
    function bury(el){if(stopped||el._out||bigs.indexOf(el)<0)return;if(!burn)return take(el);el._out=1;const a=el.getBoundingClientRect(),b=cv.getBoundingClientRect(),k=cv.width/b.width;try{burn(el._e,el._n,(a.left+a.width/2-b.left)*k,(a.top+a.height/2-b.top)*k,el.offsetWidth*k,el.offsetHeight*k,el._rot*Math.PI/180,k)}catch(x){}gone(el)} // me724: a photo that had not arrived used to stop here and the thing stayed open
    // Too many held at once: they all go, one after another, and a hole of silence is left where they were.
    function raid(){if(stopped||raiding||calm()||bigs.length<2)return;raiding=1;const all=bigs.slice();shake();let t=0;all.forEach(el=>{setTimeout(()=>Math.random()<.75?take(el,1):bury(el),t);t+=rnd(50,140)});
      setTimeout(()=>{raiding=0;shake();EV.force='hole';if(EV.cut)EV.cut()},t+320)}
    function start(){
      clearTimeout(timer);close();shown.clear();if(dead)return;
      const R=Math.min(2,devicePixelRatio||1),W0=box.clientWidth,H0=box.clientHeight;if(!W0||!H0)return;
      cv.width=Math.round(W0*R);cv.height=Math.round(H0*R);const s=S=Math.max(9,Math.min(18,Math.sqrt(W0*H0)/50))*R,q=n=>Math.round(n*s);
      CX=Math.ceil(cv.width/s);CY=Math.ceil(cv.height/s);own=new Int16Array(CX*CY);L=G.L;g.fillStyle=BLACK;g.fillRect(0,0,cv.width,cv.height);
      const r=Math.random,ri=(a,b)=>a+Math.floor(r()*(b-a+1)),ph=G.ph,tx=L.map((e,i)=>e.t?i:-1).filter(i=>i>=0);
      const ZX=Math.ceil(CX/4),ZY=Math.ceil(CY/4),hot=new Float64Array(ZX*ZY).fill(-1e9),area=CX*CY/2300;
      let focus=null,size=1,shield=null,live=false;
      const spot=(max,c,c0)=>{if(max<=0)return 0;if(!focus||r()<.45)return ri(0,max);return Math.max(0,Math.min(max,Math.round(c*c0+(r()+r()+r()-1.5)*c0*focus.wide)))-0};
      const px=w=>spot(CX-w,focus&&focus.x,CX),py=h=>spot(CY-h,focus&&focus.y,CY);
      const mark=(x,y,w,h,n)=>{for(let j=Math.max(0,y);j<Math.min(CY,y+h);j++)for(let i=Math.max(0,x);i<Math.min(CX,x+w);i++)own[j*CX+i]=n};
      // No spot changes more than about twice a second, so it never strobes.
      const free=(x,y,w,h,t)=>{if(shield&&t<shield.until&&x<shield.x+shield.w&&x+w>shield.x&&y<shield.y+shield.h&&y+h>shield.y)return false;const z=[];for(let j=Math.max(0,y>>2);j<=Math.min(ZY-1,(y+h-1)>>2);j++)for(let i=Math.max(0,x>>2);i<=Math.min(ZX-1,(x+w-1)>>2);i++)z.push(j*ZX+i);
        if(z.filter(k=>t-hot[k]<480).length>z.length*.2)return false;z.forEach(k=>hot[k]=t);return true};
      const heat=(x,y,w,h,t)=>{for(let j=Math.max(0,y>>2);j<=Math.min(ZY-1,(y+h-1)>>2);j++)for(let i=Math.max(0,x>>2);i<=Math.min(ZX-1,(x+w-1)>>2);i++)hot[j*ZX+i]=t};
      const ragged=(x,y,w,h,fn)=>{g.save();g.beginPath();g.rect(q(x+1),q(y+1),q(x+w-1)-q(x+1),q(y+h-1)-q(y+1));
        for(let i=0;i<w;i++)for(const j of[0,h-1])if(r()<.55)g.rect(q(x+i),q(y+j),q(x+i+1)-q(x+i),q(y+j+1)-q(y+j));
        for(let j=1;j<h-1;j++)for(const i of[0,w-1])if(r()<.55)g.rect(q(x+i),q(y+j),q(x+i+1)-q(x+i),q(y+j+1)-q(y+j));
        g.clip();fn(q(x),q(y),q(x+w)-q(x),q(y+h)-q(y));g.restore()};
      function shard(x,y,w,h,n,zoom){const e=L[n];if(!e||!e.im)return;const im=e.im,W=im.naturalWidth,H=im.naturalHeight;if(!W)return;const k=Math.min(W/w,H/h)/zoom,cw=w*k,ch=h*k,c=FOCUS,u=r();
        const sx=Math.max(0,Math.min(W-cw,c[0]*W-cw/2+(r()-.5)*cw*.35)),sy=Math.max(0,Math.min(H-ch,c[1]*H-ch/2+(r()-.5)*ch*.35));
        ragged(x,y,w,h,(X,Y,Q,Z)=>{if(r()<.3){g.save();g.translate(2*X+Q,0);g.scale(-1,1);g.drawImage(im,sx,sy,cw,ch,X,Y,Q,Z);g.restore()}else g.drawImage(im,sx,sy,cw,ch,X,Y,Q,Z);
          if(u<.22){g.globalCompositeOperation='saturation';g.fillStyle='#777';g.fillRect(X,Y,Q,Z);g.globalCompositeOperation=u<.12?'multiply':'hard-light';g.fillStyle=u<.12?RED:'#5b5048';g.fillRect(X,Y,Q,Z)}});
        mark(x,y,w,h,n)}
      const words=wordsOf(L);let at=0;
      const ends=w=>/[.!?…][”“"')\]]*$/.test(w)&&w!='Dr.',atStart=()=>{if(!words.length)return false;const k=at%words.length;return k==0||words[k-1][1]!==words[k][1]||ends(words[k-1][2])};
      // One whole sentence, readable, while everything else holds still. It is the next one in line, so no word is skipped.
      function say(t){const len=words.length,k=at%len,n=words[k][1],list=[];
        for(let j=k;j<len&&words[j][1]===n&&list.length<26;j++){list.push(words[j]);if(ends(words[j][2]))break}
        const nxt=words[k+list.length];if(list.length<3||!(ends(list[list.length-1][2])||!nxt||nxt[1]!==n))return 0;
        const text=list.map(w=>w[2]).join(' '),maxW=cv.width*.8;let fs=Math.min(44*R,Math.max(19*R,cv.width/26)),lines;
        for(;;){g.font=`400 ${fs}px Spectral,serif`;lines=[];let line='';for(const w of text.split(' ')){const tr=line?line+' '+w:w;if(line&&g.measureText(tr).width>maxW){lines.push(line);line=w}else line=tr}lines.push(line);if(lines.length*fs*1.4<cv.height*.6||fs<=14*R)break;fs*=.9}
        const tw=Math.max(...lines.map(l=>g.measureText(l).width)),w=Math.min(CX,Math.ceil((tw+fs*2.6)/s)),h=Math.min(CY,Math.ceil((lines.length*fs*1.4+fs*2.2)/s)),x=Math.max(0,Math.round((CX-w)/2)),y=Math.max(0,Math.min(CY-h,Math.round((CY-h)/2+(r()-.5)*CY*.2)));
        heat(x,y,w,h,t);ragged(x,y,w,h,(X,Y,Q,Z)=>{g.fillStyle=PAPER;g.fillRect(X,Y,Q,Z);g.fillStyle='#3b2c20';g.font=`400 ${fs}px Spectral,serif`;g.textAlign='center';g.textBaseline='middle';lines.forEach((l,i)=>g.fillText(l,X+Q/2,Y+Z/2+(i-(lines.length-1)/2)*fs*1.4))});
        mark(x,y,w,h,n);for(const w of list)passed(w[0]);at+=list.length;EV.said=text;shield={x,y,w,h,until:t+1100+list.length*300};return ri(60,160)}
      // Words go strictly in order. echo repeats the last one without moving on.
      function word(t,echo){if(!words.length)return false;const[v0,n]=words[(echo?Math.max(0,at-1):at)%words.length],v=r()<.72?v0.toLocaleUpperCase():v0,turn=r()<.2,face=BAG[ri(0,BAG.length-1)];
        let h=Math.max(2,Math.round((v.length<4?ri(3,11):v.length<8?ri(2,9):ri(2,6))*size));const room=(turn?CY:CX)-1,font=k=>`${face[0]} ${k*s*face[2]}px ${face[1]},monospace`,wide=()=>{g.font=font(h);return Math.ceil(g.measureText(v).width/s)+1};
        h=Math.min(h,(turn?CX:CY)-1);let w=wide();while(w>room&&h>1){h--;w=wide()}w=Math.min(Math.max(w,2),room);
        const bw=turn?h:w,bh=turn?w:h;
        for(let k=0;k<16;k++){const x=k<9?px(bw):ri(0,Math.max(0,CX-bw)),y=k<9?py(bh):ri(0,Math.max(0,CY-bh));if(!free(x,y,bw,bh,t))continue;
          const c=PAIRS[ri(0,PAIRS.length-1)],lean=r()<.4?(r()-.5)*.5:0,bare=r()<.16;
          ragged(x,y,bw,bh,(X,Y,Q,Z)=>{if(!bare){g.fillStyle=c[0];g.fillRect(X,Y,Q,Z)}g.font=font(h);g.textAlign='center';g.textBaseline='middle';g.translate(X+Q/2,Y+Z/2);if(turn)g.rotate(r()<.5?Math.PI/2:-Math.PI/2);g.rotate(lean);
            if(bare){g.lineWidth=s*.5;g.lineJoin='round';g.strokeStyle=c[0];g.strokeText(v,0,h*s*.05)}g.fillStyle=c[1];g.fillText(v,echo?.01:0,h*s*.05)});
          mark(x,y,bw,bh,n);if(!echo){at++;if(live)passed(v0)}return true}
        return false}
      function letters(t){if(!tx.length)return;const n=tx[ri(0,tx.length-1)],T=[...L[n].t+' '],w=ri(6,18),h=ri(1,8),x=px(w),y=py(h);if(!free(x,y,w,h,t))return;
        g.font=`700 ${s*.82}px ${r()<.6?'"Space Mono"':'"Courier Prime"'},monospace`;g.textAlign='center';g.textBaseline='middle';const ink=PAIRS[ri(0,PAIRS.length-1)];
        for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k++){const c=T[k%T.length];if(c==' '&&r()<.6)continue;const X=q(x+i),Y=q(y+j);g.fillStyle=ink[0];g.fillRect(X,Y,q(x+i+1)-X,q(y+j+1)-Y);g.fillStyle=ink[1];g.fillText(c,X+s/2,Y+s*.56)}
        mark(x,y,w,h,n)}
      function tear(t){const h=ri(1,4),y=ri(0,CY-h),d=ri(2,14)*(r()<.5?-1:1),w=Math.min(CX,ri(8,70)),x=ri(0,CX-w);if(!free(x,y,w,h,t))return;
        const X=q(x),Y=q(y),W=q(x+w)-X,H=q(y+h)-Y,D=q(Math.abs(d))*Math.sign(d),c=document.createElement('canvas');c.width=W;c.height=H;c.getContext('2d').drawImage(cv,X,Y,W,H,0,0,W,H);
        g.save();g.beginPath();g.rect(X,Y,W,H);g.clip();g.drawImage(c,X+D,Y);g.drawImage(c,X+D-Math.sign(D)*W,Y);g.restore();
        for(let j=y;j<y+h;j++){const a=own.slice(j*CX+x,j*CX+x+w);for(let i=0;i<w;i++)own[j*CX+x+(i+d+w)%w]=a[i]}}
      function drop(t){const h=ri(10,40),y=ri(0,Math.max(0,CY-h)),w=ri(1,4),x=ri(0,CX-w),H0=Math.min(h,CY),d=ri(2,12);if(!free(x,y,w,H0,t))return;
        const X=q(x),Y=q(y),W=q(x+w)-X,H=q(y+H0)-Y,D=q(d),c=document.createElement('canvas');c.width=W;c.height=H;c.getContext('2d').drawImage(cv,X,Y,W,H,0,0,W,H);
        g.save();g.beginPath();g.rect(X,Y,W,H);g.clip();g.drawImage(c,X,Y+D);g.drawImage(c,X,Y+D-H);g.restore()}
      function stutter(t){const k=ri(3,5),w=ri(5,10),h=ri(4,9),dx=ri(1,3)*(r()<.5?-1:1),dy=ri(1,3),W=w+Math.abs(dx)*(k-1),H=h+dy*(k-1),x=px(W),y=py(H);if(!free(x,y,W,H,t))return;
        const n=ph[ri(0,ph.length-1)],zoom=1.4+r()*2;for(let i=0;i<k;i++)shard(x+(dx>0?i*dx:(k-1-i)*-dx),y+i*dy,w,h,n,zoom)}
      function step(t){const u=r();
        if(u<.52){const b=r()<.22,w=b?ri(14,26):ri(4,13),h=b?ri(12,22):ri(3,12),x=px(w),y=py(h);if(free(x,y,w,h,t))shard(x,y,w,h,ph[ri(0,ph.length-1)],1+r()*(b?1.4:2.6))}
        else if(u<.66)stutter(t);else if(u<.76)letters(t);else if(u<.88)tear(t);else drop(t)}
      for(let y=0,k=0;y<CY;y+=12)for(let x=0;x<CX;x+=12,k++)shard(x-1,y-1,14,14,ph[k%ph.length],1.2);
      for(let i=0;i<240*Math.max(1,area);i++){step(i*500);if(i%3==0)word(i*500+250)}hot.fill(-1e9);at=0;live=true;
      // An opened thing is painted into the picture itself, so the noise can cover it.
      burn=(e,n,cx,cy,W,H,rot,k)=>{g.save();g.translate(cx,cy);g.rotate(rot);
        if(e.f&&e.im)g.drawImage(e.big||e.im,-W/2,-H/2,W,H);else{g.fillStyle='#fbf4e4';g.fillRect(-W/2,-H/2,W,H);g.fillStyle='#3b2c20';const fs=20*k,pad=28*k;g.font=`400 ${fs}px Spectral,serif`;g.textAlign='left';g.textBaseline='middle';
          let line='',y=-H/2+pad+fs*.75;for(const w of String(e.t||'').split(/\s+/)){const tr=line?line+' '+w:w;if(line&&g.measureText(tr).width>W-pad*2){g.fillText(line,-W/2+pad,y);y+=fs*1.5;line=w}else line=tr}g.fillText(line,-W/2+pad,y)}
        g.restore();mark(Math.floor((cx-W/2)/s),Math.floor((cy-H/2)/s),Math.ceil(W/s),Math.ceil(H/s),n)};
      // Nothing here repeats: the mood, its length, its speed and its place are drawn anew every time.
      let mood='',left=0,only=-1,over=null;EV.cut=()=>{left=0;over=null};
      const MOODS={rush:[14,60],run:[20,40],crawl:[3,9],freeze:[1,1],shout:[2,6],whisper:[12,45],stammer:[4,10],swarm:[12,34],corner:[14,50],takeover:[1,1],rip:[8,24],hole:[1,1],sentence:[40,40]};let hole=null,nextHole=performance.now()+ri(9000,20000);;
      function turnOver(){const now=performance.now(),k=Object.keys(MOODS).filter(m=>m!=mood&&(m!='hole'||now>nextHole)&&(m!='sentence'||!(shield&&now<shield.until))&&((m!='takeover'&&m!='swarm')||ph.length));mood=EV.force||k[ri(0,k.length-1)];EV.force=null;EV.mood=mood;if(mood=='hole')dig();const[a,b]=MOODS[mood];left=ri(a,b);size=1;focus=null;
        if(mood=='shout')size=2+r()*1.4;if(mood=='whisper')size=.45;
        if(mood=='corner'||mood=='swarm'||(mood!='freeze'&&r()<.15))focus={x:r(),y:r(),wide:.25+r()*.4};
        if(mood=='swarm')only=ph[ri(0,ph.length-1)];
        if(mood=='takeover'){const n=G.next>=0&&L[G.next]&&L[G.next].big?G.next:ph[ri(0,ph.length-1)],z=[],e=ri(6,11);G.next=ph[ri(0,ph.length-1)];want(L[G.next]);for(let y=0;y<CY;y+=e)for(let x=0;x<CX;x+=e)z.push([x,y]);over={n,e,z:z.sort(()=>r()-.5),stop:r()<.4?Math.floor(z.length*r()*.7):0};left=1}}
      // A hole into silence: clean paper tears open, holds against the noise for a few seconds, then is swallowed again.
      function dig(){const w=ri(Math.round(CX*.35),Math.round(CX*.6)),h=ri(Math.round(CY*.28),Math.round(CY*.5)),x=ri(Math.round(CX*.08),Math.max(0,Math.round(CX*.92)-w)),y=ri(Math.round(CY*.08),Math.max(0,Math.round(CY*.92)-h)),z=[];
        for(let j=0;j<h;j++)for(let i=0;i<w;i++){if((i==0||j==0||i==w-1||j==h-1)&&r()<.45)continue;z.push([x+i,y+j,Math.hypot((i-w/2)/w,(j-h/2)/h)+r()*.12])}
        hole={x,y,w,h,z:z.sort((a,b)=>a[2]-b[2]),per:Math.ceil(z.length/7)}}
      function open(t){g.fillStyle=PAPER;for(const c of hole.z.splice(0,hole.per)){g.fillRect(q(c[0]),q(c[1]),q(c[0]+1)-q(c[0]),q(c[1]+1)-q(c[1]));own[c[1]*CX+c[0]]=-1}
        if(hole.z.length)return ri(45,90);
        g.fillStyle='#3b2c20';g.font=`400 ${Math.max(15*R,s*1.25)}px Spectral,serif`;g.textAlign='center';g.textBaseline='middle';g.fillText('nothings',(q(hole.x)+q(hole.x+hole.w))/2,(q(hole.y)+q(hole.y+hole.h))/2);
        heat(hole.x,hole.y,hole.w,hole.h,t);shield={...hole,until:t+ri(2600,5200)};hole=null;nextHole=t+ri(40000,90000);EV.hole='open';return ri(500,900)}
      function cover(t){const{n,e,z}=over,im=L[n].big||L[n].im,[sx,sy,sw,sh]=(()=>{const W=im.naturalWidth,H=im.naturalHeight,k=Math.min(W/CX,H/CY),c=FOCUS,a=CX*k,b=CY*k;return[Math.max(0,Math.min(W-a,c[0]*W-a/2)),Math.max(0,Math.min(H-b,c[1]*H-b/2)),a,b]})();
        let todo=Math.max(2,Math.ceil(z.length/9)),tries=z.length;while(todo&&tries--&&z.length>over.stop){const c=z.shift(),w=Math.min(e,CX-c[0]),h=Math.min(e,CY-c[1]);if(!free(c[0],c[1],w,h,t)){z.push(c);continue}
          g.drawImage(im,sx+c[0]/CX*sw,sy+c[1]/CY*sh,w/CX*sw,h/CY*sh,q(c[0]),q(c[1]),q(c[0]+w)-q(c[0]),q(c[1]+h)-q(c[1]));mark(c[0],c[1],w,h,n);todo--}
        if(z.length<=over.stop){over=null;return ri(150,600)}return ri(60,170)}
      function act(){const t=performance.now(),many=(a,b)=>{const n=Math.ceil(ri(a,b)*Math.max(.6,Math.min(2,area)));for(let i=0;i<n;i++)step(t)};
        if(hole)return open(t);
        if(over)return cover(t);
        if(left--<=0)turnOver();
        if(hole)return open(t);
        if(mood=='takeover'&&over)return cover(t);
        if(mood=='sentence'){const d=atStart()&&say(t);if(d){left=0;return d}word(t);if(r()<.4)many(0,2);return ri(70,220)}

        if(mood=='freeze')return ri(200,700);
        if(mood=='rush'){word(t);if(r()<.5)word(t);many(2,6);return ri(30,75)}
        if(mood=='run'){word(t);many(0,4);return ri(60,260)}
        if(mood=='crawl'){word(t);many(0,1);return ri(260,700)}
        if(mood=='shout'){word(t);if(r()<.6)many(1,3);return ri(200,650)}
        if(mood=='whisper'){word(t);if(r()<.6)word(t);return ri(35,150)}
        if(mood=='stammer'){if(r()<.25)word(t);else word(t,true);if(r()<.2)many(1,5);return ri(70,420)}
        if(mood=='swarm'){const w=ri(3,12),h=ri(3,12),x=px(w),y=py(h);if(free(x,y,w,h,t))shard(x,y,w,h,only,1+r()*4);if(r()<.4)word(t);return ri(35,130)}
        if(mood=='rip'){for(let i=ri(1,4);i--;)r()<.5?tear(t):drop(t);if(r()<.5)word(t);return ri(40,320)}
        if(r()<.7)word(t);many(1,5);return ri(40,180)}
            // me728: Stop. The picture calms down in about three seconds: the colours lose their edge and it fades towards old paper.
      // Opened things keep their colours; it is the storm around them that goes quiet.
      EV.calm=()=>{const steps=48;let i=0;clearInterval(calming);calming=setInterval(()=>{if(dead||!stopped||i++>=steps){clearInterval(calming);return}
        g.save();g.globalCompositeOperation='saturation';g.fillStyle='rgba(128,128,128,.07)';g.fillRect(0,0,cv.width,cv.height);
        g.globalCompositeOperation='color';g.fillStyle='rgba(150,118,88,.035)';g.fillRect(0,0,cv.width,cv.height);
        g.globalCompositeOperation='screen';g.fillStyle='rgba(60,44,32,.045)';g.fillRect(0,0,cv.width,cv.height);g.restore()},65)};
      if(stopped)EV.calm();
      (function loop(){if(dead)return;const n=bigs.length;timer=setTimeout(loop,still||stopped||document.hidden?200:Math.max(12,(()=>{try{return act()||120}catch(x){return 120}})()/(n>1?n*1.5:1)))})()}
    cv.onclick=v=>{const b=cv.getBoundingClientRect(),i=Math.floor((v.clientX-b.left)/b.width*cv.width/S),j=Math.floor((v.clientY-b.top)/b.height*cv.height/S),under=own[j*CX+i];
      // Every tap opens something else: nothing comes twice until everything else has been seen.
      const can=k=>{const x=L[k];return !!x&&(!!(x.f&&x.im)||!!String(x.t||'').trim())};let n=under;if(!(n>=0)||shown.has(n)||!can(n)){let rest=L.map((_,k)=>k).filter(k=>!shown.has(k)&&can(k));if(!rest.length){shown.clear();rest=L.map((_,k)=>k).filter(k=>k!==lastShown&&can(k))}if(!rest.length)return;n=rest[Math.floor(Math.random()*rest.length)]}
      shown.add(n);lastShown=n;const e=L[n];if(!e)return;
      const el=document.createElement('button'),more=bigs.length;el.className='ev-big';el.setAttribute('aria-label','Close');el._e=e;el._n=n;
      if(e.f&&e.im){const m=new Image;m.alt='';if(e.big)m.src=e.big.src;else{m.src=e.im.src;const[fw,fh]=fullSize(e.im);el._fit=()=>{const k=+el.style.getPropertyValue('--k')||1,q=Math.min(1,box.clientWidth*.92*k/fw,box.clientHeight*.92*k/fh);m.style.width=Math.round(fw*q)+'px';m.style.height=Math.round(fh*q)+'px'};want(e,b=>{m.src=b.src;m.style.width=m.style.height='';el._fit=null})}el.append(m)}else{const d=document.createElement('span');d.textContent=e.t;el.append(d)}
      // the first one sits in the middle; the next ones are smaller and land wherever there is room, over each other
      if(more){const k=Math.max(.42,.78-more*.09),ox=rnd(-.3,.3)*box.clientWidth,oy=rnd(-.28,.28)*box.clientHeight;el.style.setProperty('--k',k);el.style.inset=oy+'px '+(-ox)+'px '+(-oy)+'px '+ox+'px'}
      if(el._fit)el._fit();
      // me728: in the stopped picture a thing opens quietly where the hand is, and stays until it is tapped again
      if(stopped){const k=more?Math.max(.5,.8-more*.06):.86,bx=v.clientX-b.left-b.width/2,by=v.clientY-b.top-b.height/2;el.style.setProperty('--k',k);if(more){el.style.inset=by*.6+'px '+(-bx*.6)+'px '+(-by*.6)+'px '+bx*.6+'px'}if(el._fit)el._fit();
        el._rot=+(Math.random()*(more?8:3)-(more?4:1.5)).toFixed(1);el.style.setProperty('--a','ev-rest');el.style.setProperty('--d','.9s');el.style.animationTimingFunction='ease-out';el.style.setProperty('--r',el._rot+'deg');
        handy(el);box.append(el);bigs.push(el);big=el;return}
      // It never arrives the same way twice in a row: [name, seconds, timing, shakes the picture]
      const ways=[['bounce',.7,'ease-out'],['slam',.5,'ease-out',1],['drop',.85,'ease-in-out'],['spin',.65,'cubic-bezier(.2,.9,.3,1)'],['side',.5,'ease-out'],['punch',.24,'ease-out',1],['flip',.6,'ease-out'],['slices',.5,'steps(1)'],['creep',1.9,'ease-out'],['stretch',.45,'ease-out',1]].filter(w=>w[0]!==lastWay&&(!more||w[0]!=='creep')),way=ways[Math.floor(Math.random()*ways.length)];lastWay=way[0];
      el._rot=+(Math.random()*(more?18:7)-(more?9:3.5)).toFixed(1);
      el.style.setProperty('--a','ev-'+way[0]);el.style.setProperty('--d',way[1]+'s');el.style.animationTimingFunction=way[2];el.style.setProperty('--r',el._rot+'deg');el.style.setProperty('--from',(Math.random()<.5?'-':'')+'115vw');
      box.classList.remove('ev-quake');if(way[3]||more){void box.offsetWidth;box.classList.add('ev-quake')}
      handy(el);box.append(el);bigs.push(el);big=el;
      // Nothing stays: someone takes it away or the noise swallows it. With more of them open there is less time for each.
      if(calm())return;
      const hurry=1+more*.6,wait=way[1]*1000+rnd(60,more?500:1100)/hurry;
      setTimeout(()=>Math.random()<.6?take(el):bury(el),wait);
      if(more&&(bigs.length>=5||Math.random()<.22*bigs.length))setTimeout(raid,way[1]*1000*.6+rnd(150,700))};
    // Photos come in while it already runs; it starts as soon as a few are here.
    function pick(i) {
      G = GS[i]; if (!G) return;
      // every word passes; of the photos PHOTOS_MAX are fetched, small, from anywhere in the journal and others each time (me727)
      if (!G.asked) { G.asked = true; G.next = -1; const all = []; G.L.forEach((e, n) => { if (e.f) all.push(n); }); for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)), x = all[i]; all[i] = all[j]; all[j] = x; } all.slice(0, PHOTOS_MAX).forEach(n => { const e = G.L[n], im = new Image; im.onload = () => { if (im.naturalWidth) { e.im = im; G.ph.push(n); if (G.next < 0) { G.next = n; want(e); } } }; im.src = small(e.f); }); }
      const need = Math.min(4, G.L.filter(e => e.f).length), since = Date.now(), mine = G;
      clearTimeout(timer); clearTimeout(wait);
      (function go() { if (dead || G !== mine) return; if (mine.ph.length >= need || Date.now() - since > 3500) start(); else wait = setTimeout(go, 120); })();
    }
    const leave = () => { clearTimeout(timer); clearTimeout(wait); close(); storm.hidden = true; quiet.hidden = false; setTimeout(() => { if (!dead) o.onLeave(); }, 2400); };
    // me722: the picture is as tall as it is wide when the screen has room, otherwise as tall as fits with the row under it
    const fit = () => { if (matchMedia('(max-width:700px)').matches) { root.style.setProperty('--bx', box.clientHeight + 'px'); return; } const w = box.clientWidth, top = box.getBoundingClientRect().top + (window.scrollY || 0); /* me735: nothings.me asks for a shape instead (o.pomer, height as a share of the width), because a title stands above the picture there and the window's height misled twice */ root.style.setProperty('--bx', Math.round(o.pomer ? Math.max(Math.min(w, 260), w * o.pomer) : Math.max(Math.min(w, 260), Math.min(w, innerHeight - top - bar.offsetHeight - 12))) + 'px'); };
    let fitW = 0, fitH = 0;
    // me729: it starts by itself, nothing has to be pressed first
    (async () => {
      fit(); fitW = box.clientWidth; fitH = box.clientHeight;
      await Promise.all(FACES.map(f => document.fonts.load(f[0] + ' 12px ' + f[1], 'Ařě').catch(() => 0)));
      GS = groups(o.items ? o.items.slice() : await gather(o)); if (dead) return;
      if (!GS.length) return leave();
      pick(0);
    })();
    out.onclick = leave;
    // me728: Stop and Go on. Stopping calms the picture; going on lets the storm take back what was left open.
    run.hidden = still;
    run.onclick = () => { stopped = !stopped; run.textContent = stopped ? 'Go on' : 'Stop'; EV.stopped = stopped;
      if (stopped) { box.classList.remove('ev-quake'); box.classList.add('ev-still'); if (EV.calm) EV.calm(); }
      else { box.classList.remove('ev-still'); clearInterval(calming); let t = 400; bigs.slice().forEach(el => { setTimeout(() => Math.random() < .6 ? take(el) : bury(el), t); t += rnd(300, 1400); }); } };
    const key = v => { if (v.key === 'Escape' && !storm.hidden) { v.preventDefault(); big ? (stopped ? gone(big) : close()) : leave(); } };
    let again = 0; const size = () => { clearTimeout(again); again = setTimeout(() => { if (storm.hidden || dead) return; fit(); if (box.clientWidth === fitW && box.clientHeight === fitH) return; fitW = box.clientWidth; fitH = box.clientHeight; if (G) start(); }, 200); };
    document.addEventListener('keydown', key, true); addEventListener('resize', size);
    return () => { dead = true; clearTimeout(timer); clearTimeout(wait); clearTimeout(again); clearInterval(calming); document.removeEventListener('keydown', key, true); removeEventListener('resize', size); root.remove(); style.remove(); robots.remove(); document.title = title; };
  }
  const api = window.NothingsEverything = { mount: mount, ev: {} };
})();
