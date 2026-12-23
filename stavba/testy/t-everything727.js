// me727: Everything is made of small photos; the full photo comes only when one fills the picture or is opened.
const fs = require('fs'), vm = require('vm');
const ME = (process.env.ME_DIR || '/home/claude/me') + '/';
const r = f => fs.readFileSync(ME + f, 'utf8');
const ev = r('js/everything.js'), core = r('js/core.js'), h = r('app.html');
let zle = 0, pocet = 0; const ok = (x, v) => { pocet++; if (!v) zle++; console.log((v ? 'ok    | ' : 'ROZBITO | ') + x); };
const detailImg = new Function('const JE_FOTKA_Z_ULOZISTE = /^https?:\\/\\/firebasestorage\\.googleapis\\.com\\//i;' + core.match(/const detailImg = [\s\S]*?: src;/)[0] + 'return detailImg;')();
const kus = ev.slice(ev.indexOf('const SMALL_W'), ev.indexOf('const CSS'));
// a small browser: images load when the test says so
const obr = []; function Image() { obr.push(this); }
const svet = vm.runInNewContext(kus + '; ({ small, want, fullSize, SMALL_W, BIG_KEEP })', { Image });
const plna = detailImg('https://firebasestorage.googleapis.com/v0/b/x/o/u%2Fa%2Ff.jpg?alt=media&token=1');
ok('a photo from the storage gets a small address at half the width, everything else the same', svet.small(plna) === plna.replace('&w=1200&', '&w=600&') && svet.small(plna) !== plna && svet.SMALL_W === 600);
ok('a photo from elsewhere keeps its address', svet.small('https://example.com/a.jpg') === 'https://example.com/a.jpg' && svet.small('') === '');
const nacti = (i, w) => { i.naturalWidth = w; i.naturalHeight = w; i.onload(); };
const e1 = { f: plna }; let dostal = 0; svet.want(e1, () => dostal++); svet.want(e1, () => dostal++);
ok('the full photo is asked for once, however many wait for it', obr.length === 1 && obr[0].src === plna);
nacti(obr[0], 1200); ok('everyone waiting gets it and it is kept', dostal === 2 && e1.big === obr[0]);
svet.want(e1, () => dostal++); ok('a kept one is given at once without a new download', dostal === 3 && obr.length === 1);
const dalsi = []; for (let i = 0; i < svet.BIG_KEEP; i++) { const e = { f: plna + '&n=' + i }; dalsi.push(e); svet.want(e); nacti(obr[obr.length - 1], 1200); }
ok('only a few full photos are kept, the oldest is let go', e1.big === null && dalsi.every(e => e.big) && svet.BIG_KEEP <= 8);
const cizi = { f: 'https://example.com/a.jpg', im: { naturalWidth: 800 } }; svet.want(cizi);
ok('a photo with no small version is its own full one', cizi.big === cizi.im && obr.length === 1 + svet.BIG_KEEP);
const e3 = { f: plna + '&x' }; svet.want(e3); obr[obr.length - 1].onerror(); svet.want(e3);
ok('a failed download can be tried again', obr.length === 3 + svet.BIG_KEEP);
ok('the size of the full photo is told from the small one', String(svet.fullSize({ naturalWidth: 600, naturalHeight: 450 })) === '1200,900' && String(svet.fullSize({ naturalWidth: 600, naturalHeight: 800 })) === '900,1200' && String(svet.fullSize({ naturalWidth: 400, naturalHeight: 300 })) === '400,300');
ok('the noise downloads small photos, picked from the whole journal', ev.includes('im.src = small(e.f);') && ev.includes('all.slice(0, PHOTOS_MAX)') && !ev.includes('seen++ < first'));
ok('a photo that fills the picture and a buried one use the full photo when it is here', ev.includes('im=L[n].big||L[n].im,') && ev.includes('g.drawImage(e.big||e.im,-W/2,-H/2,W,H)') && ev.includes('want(L[G.next]);'));
ok('an opened photo shows at once and gets the full one', ev.includes('want(e,b=>{m.src=b.src;') && ev.includes('if(el._fit)el._fit();'));
ok('everything.js carries this version', +core.match(/EVERYTHING_JS = '\/js\/everything\.js\?v=\d{8}me(\d+)'/)[1] >= 727 && (m => !!m && +m[1] >= 727)(h.match(/\/js\/core\.js\?v=\d{8}me(\d+)/)));
console.log('t-everything727: ' + (pocet - zle) + '/' + pocet);
process.exit(zle ? 1 : 0);
