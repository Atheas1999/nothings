// me759: a journal kept open loads the new version by itself, and never when somebody is in the middle of something
const {JSDOM}=require('jsdom');const fs=require('fs');const ME=(process.env.ME_DIR||'/home/claude/me')+'/';
const kod=fs.readFileSync(ME+'js/aktualizace.js','utf8');const app=fs.readFileSync(ME+'app.html','utf8');
let zle=0,pocet=0;const ok=(p,c)=>{pocet++;if(!c)zle++;console.log((c?'ok    | ':'ROZBITO | ')+p);};
const w8=ms=>new Promise(r=>setTimeout(r,ms));
const SKRIPTY=[...app.matchAll(/<script defer src="\/js\/[^"]+"><\/script>/g)].map(m=>m[0]).join('\n');
const NOVA=SKRIPTY.replace(/(zmeny\.js\?v=)[^"]+/,'$1NOVA');
function okno({telo='',html=NOVA,fetch,db,pamet={}}={}){
  const w=new JSDOM('<!doctype html><head>'+SKRIPTY+'</head><body><div id="root">'+telo+'</div></body>',{url:'https://anna.nothings.me/now',runScripts:'outside-only',pretendToBeVisual:true}).window;
  Object.keys(pamet).forEach(k=>w.sessionStorage.setItem(k,pamet[k]));
  w.DOTAZY=[];w.fetch=fetch||((u,o)=>{w.DOTAZY.push([u,o.cache]);return Promise.resolve({ok:true,text:()=>Promise.resolve(html)})});
  w.eval('var _galPamet={ftags:[],q:"",sortAsc:false,shuffleN:0,activeCol:null,limit:0};'+(db?'var fbDb={waitForPendingWrites:'+db+'};':''));
  w.eval(kod);w.NACTENO=0;w.nothingsAktualizace.nacti=()=>{w.NACTENO++};
  let stav='visible';Object.defineProperty(w.document,'visibilityState',{get:()=>stav,configurable:true});
  w.odejdi=()=>{stav='hidden';w.document.dispatchEvent(new w.Event('visibilitychange'))};
  w.vrat=min=>{const D=w.Date,p=D.now;D.now=()=>p.call(D)+min*60000;stav='visible';w.document.dispatchEvent(new w.Event('visibilitychange'));D.now=p;};
  w.pryc=async min=>{w.odejdi();w.vrat(min);await w8(30)};
  return w;
}
(async()=>{
  let w=okno();await w.pryc(5);ok('a new version: loads again once, asks the server every time',w.NACTENO===1&&w.DOTAZY.length===1&&w.DOTAZY[0][0]==='/app.html'&&w.DOTAZY[0][1]==='no-cache');
  await w.pryc(5);ok('the same new version is not tried twice in one tab',w.NACTENO===1);
  w=okno({html:SKRIPTY});await w.pryc(5);ok('the same version: nothing happens',w.DOTAZY.length===1&&w.NACTENO===0);
  w=okno({html:app});await w.pryc(5);ok('the real app.html is read as the same version',w.NACTENO===0);
  w=okno();await w.pryc(.5);ok('away for half a minute: not even a question',w.DOTAZY.length===0);
  w=okno({html:'<h1>Sorry</h1>'});await w.pryc(5);ok('an answer that is not our page: nothing',w.NACTENO===0);
  w=okno({fetch:()=>Promise.reject(new TypeError('offline'))});await w.pryc(5);ok('offline: nothing, no error',w.NACTENO===0);
  for(const [p,t] of [['post editor','<div class="se-papir"></div>'],['Settings','<div class="mym-prefs"></div>'],['a dialog','<div role="dialog"></div>'],['an editable text','<div contenteditable="true"></div>'],['a written field','<textarea>hi</textarea>'],['a field with a value','<input type="text" value="x">'],['For now or Wall','<div class="cap cap-volba"></div>'],['Removed. Undo','<span class="zm-vratka"></span>'],['an upload','<div id="nahravani-fotky"></div>'],['the PIN pad','<div class="nz-zamek"></div>']]){
    w=okno({telo:t});await w.pryc(5);ok('stays: '+p,w.NACTENO===0);
  }
  w=okno({telo:'<textarea></textarea><input type="file"><input type="checkbox" checked><input type="date" value="2026-12-20">'});await w.pryc(5);ok('empty fields and the date under the Log are no obstacle',w.NACTENO===1);
  w=okno({telo:'<input id="f" type="file">'});w.document.getElementById('f').click();await w.pryc(5);ok('back from the camera or the gallery: stays',w.NACTENO===0);
  await w.pryc(5);ok('and the next return loads the new version',w.NACTENO===1);
  let pust;w=okno({fetch:()=>new Promise(r=>{pust=()=>r({ok:true,text:()=>Promise.resolve(NOVA)})})});w.odejdi();w.vrat(5);w.dispatchEvent(new w.Event('pointerdown'));pust();await w8(30);ok('touched since coming back: stays',w.NACTENO===0);
  w.odejdi();w.vrat(5);pust();await w8(30);ok('and the next return loads the new version',w.NACTENO===1);
  w=okno({db:'()=>new Promise(()=>{})'});await w.pryc(5);ok('a write waiting for the database: stays',w.NACTENO===0);
  w=okno({db:'()=>Promise.resolve()'});await w.pryc(5);ok('all writes confirmed: loads',w.NACTENO===1);
  w=okno();w.eval('_galPamet.activeCol="k1";_galPamet.ftags=["a"];_galPamet.limit=48');w.scrollY=900;await w.pryc(5);
  const n=w.sessionStorage.getItem('nothings-verze-navrat');
  let v=okno({pamet:{'nothings-verze-navrat':n}});ok('the filter of the wall comes back, once',v.eval('_galPamet.activeCol+_galPamet.ftags+_galPamet.limit')==='k1a48'&&!v.sessionStorage.getItem('nothings-verze-navrat'));
  v=okno({pamet:{'nothings-verze-navrat':n.replace('/now','/links')}});ok('another address: nothing is brought back',v.eval('_galPamet.activeCol')===null);
  w=okno({db:'()=>Promise.resolve()',telo:'<div class="mym-prefs"></div>'});await w.nothingsAktualizace.ted();ok('me760: Refresh in Settings loads at once',w.NACTENO===1);
  const i=x=>app.indexOf('src="/js/'+x+'.js');ok('the file stands between gallery.js and app.js',i('gallery')>0&&i('gallery')<i('aktualizace')&&i('aktualizace')<i('app'));
  console.log('t-verze759: kontrol '+pocet+', nesedí '+zle);process.exit(zle?1:0);
})();
