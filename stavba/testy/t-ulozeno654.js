// me654: Saved až po potvrzení z cloudu; nabídka obnovy a „No entries yet“ až po snímku ze serveru (B062).
const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');
const ME=(process.env.ME_DIR||'/home/claude/me')+'/';
let html=fs.readFileSync(ME+'app.html','utf8').replace(/<script[^>]*\ssrc=[^>]*>\s*<\/script>/g,'').replace(/<link[^>]*>/g,'');
const read=f=>fs.readFileSync(f,'utf8');
const libs=[read('node_modules/react/umd/react.production.min.js'),read('node_modules/react-dom/umd/react-dom.production.min.js'),read('node_modules/dompurify/dist/purify.min.js')];
function run(url,{exists=true,docs=[],authUid=null,predtim=null}={}){
  const errs=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Not implemented/.test(e.message))errs.push('JSDOM '+e.message.slice(0,160))});
  vc.on('error',(...a)=>errs.push('console.error '+String(a[0]).slice(0,200)));vc.on('warn',(...a)=>errs.push('warn '+a.map(String).join(' ').slice(0,200)));
  const dom=new JSDOM(html,{url,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc});const w=dom.window;if(predtim)predtim(w);
  global.STAZENO=[];w.URL.createObjectURL=b=>{global.STAZENO.push(b);return 'blob:x'};w.URL.revokeObjectURL=()=>{};
  w.fetch=u=>/dobra/.test(u)?Promise.resolve({ok:true,blob:()=>Promise.resolve({arrayBuffer:()=>Promise.resolve(new Uint8Array([255,216,255,1,2,3]).buffer)})}):Promise.reject(new TypeError('Failed to fetch'));
  w.matchMedia=(q=>({matches:!!(global.MOBIL&&/max-width/.test(String(q))),addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}}));
  w.scrollTo=()=>{};w.IntersectionObserver=class{observe(){}disconnect(){}unobserve(){}};w.ResizeObserver=class{observe(){}disconnect(){}unobserve(){}};
  const paths=[];const brana=()=>global.CEKEJ?new Promise((ok,zle)=>global.CEKAJICI.push({ok,zle})):Promise.resolve();
  const snapOf=(arr,zCache)=>({metadata:{hasPendingWrites:false,fromCache:!!zCache},size:arr.length,empty:!arr.length,docs:arr.map(d=>({id:d.id,exists:true,data:()=>({...d})})),forEach(f){this.docs.forEach(f)},docChanges(){return []}});
  const mkQuery=(p,desc)=>{const q={_p:p,where(...a){paths.push(p+' where '+a.join(''));return q},orderBy(){return q},limit(){return q},
    onSnapshot(a,b){const cb=typeof a==='function'?a:b;paths.push(p+' onSnapshot');const posli=(arr,zCache)=>{try{cb(snapOf(arr,zCache))}catch(e){errs.push('snapcb '+e.message)}};if(/galerie-v2$/.test(p)&&global.SERVER_ZA){setTimeout(()=>posli([],true),5);setTimeout(()=>posli(docs,false),global.SERVER_ZA);}else if(/galerie-v2-koncepty$/.test(p)){setTimeout(()=>posli(global.KONCEPTY_Z||[],false),global.KONCEPTY_ZA||5);}else setTimeout(()=>posli(/galerie-v2$/.test(p)?docs:(/\/stranky$/.test(p)?(global.STRANKY||[]):[]),false),5);return ()=>{}},
    get(){paths.push(p+' get');return Promise.resolve(snapOf([]))},
    doc(id){return mkDoc(p+'/'+id)},add(){return Promise.resolve({id:'x'})}};return q};
  const mkDoc=p=>({path:p,_p:p,get(){paths.push(p+' docget');return Promise.resolve(p==='denik/'+w.NOTHINGS_DENIK?{exists,data:()=>({uid:'U1',createdAt:Date.now()-(process.env.STARY?40:1)*86400000})}:{exists:false,data:()=>undefined})},
    onSnapshot(cb){paths.push(p+' doc.onSnapshot');setTimeout(()=>{try{const M=/galerie-v2\/meta$/.test(p)&&global.META;cb({exists:!!M,id:p.split('/').pop(),data:()=>M||undefined,metadata:{hasPendingWrites:false}})}catch(e){errs.push('docsnap '+e.message)}},5);return ()=>{}},
    set(d){paths.push(p+' SET');global.ZAPSANO=(global.ZAPSANO||[]).concat([{p,d}]);return brana()},update(){return Promise.resolve()},delete(){return Promise.resolve()},collection(c){return mkQuery(p+'/'+c)}});
  const fsObj={collection:mkQuery,doc:mkDoc,runTransaction:f=>Promise.resolve(f({get:r=>r.get(),set:(r,d,o)=>{global.ZAPSANO=(global.ZAPSANO||[]).concat([{p:r.path,d}])},update(){},delete(){}})).then(()=>brana()),batch:()=>({set(r,d){global.ZAPSANO=(global.ZAPSANO||[]).concat([{p:r.path,d,davka:true}])},delete(){},update(){},commit:()=>brana()}),enablePersistence:()=>Promise.resolve(),settings(){}};
  w.firebase={apps:[],initializeApp(){},firestore:Object.assign(()=>fsObj,{FieldValue:{serverTimestamp:()=>0,delete:()=>0}})};
  if(authUid){w.localStorage.setItem('nothings-byl-prihlasen','1');const au={currentUser:{uid:authUid,email:'x@example.com'},onAuthStateChanged(cb){setTimeout(()=>cb(au.currentUser),10);return ()=>{}},signOut(){return Promise.resolve()}};w.firebase.auth=Object.assign(()=>au,{GoogleAuthProvider:function(){}});}
  const ev=(c,n)=>{try{w.eval(c)}catch(e){errs.push('EVAL '+n+': '+e.message)}};
  ev(read(ME+'js/denik.js'),'denik');libs.forEach((l,i)=>ev(l,'lib'+i));
  ev(read(ME+'js/config.js').replace(/PASTE_API_KEY/,'k').replace(/"PASTE/g,'"x'),'config');
  // jeden společný rozsah jako u klasických <script>: slepit do jednoho eval nejde kvůli const, proto přes script elementy
  ['jazyk','security','core','emoji','components','gallery','zmeny','odkazy','app'].forEach(n=>{const s=w.document.createElement('script');s.textContent=read(ME+'js/'+n+'.js');w.document.body.appendChild(s);});
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  global.OKNO=w;
  return new Promise(r=>setTimeout(()=>{const d=w.document;
    r({url,denik:w.NOTHINGS_DENIK,cards:d.querySelectorAll('.mym-card').length,neni:!!d.getElementById('denik-neni'),wordmark:(d.querySelector('.mym-wordmark,.mym-wordmark-pub')||{}).textContent,
       paths:[...new Set(paths)],errs:[...new Set(errs)].slice(0,8),title:(d.querySelector('.about-title')||{}).textContent,canEdit:!!d.querySelector('.mym-new'),ucet:(d.getElementById('nothings-ucet')||{textContent:''}).textContent.slice(0,28),footHref:(d.querySelector('#mym-footer-stranky a')||{}).href,href:w.location.href,footer:(d.getElementById('mym-footer')||{}).textContent});},900));
}

let zle=0,pocet=0;const ok=(p,c)=>{pocet++;if(!c)zle++;console.log((c?'ok    | ':'ROZBITO | ')+p);};
const w8=t=>new Promise(k=>setTimeout(k,t));
const zaznam=(id,o)=>({id,title:'Stary',notes:'<div>x</div>',tags:[],date:'2026-12-10',createdAt:Date.now()-1000,updatedAt:Date.now()-1000,deleted:false,...o});
const pust=()=>{const c=global.CEKAJICI.splice(0);c.forEach(x=>x.ok());return c.length;};
const odmitni=()=>{const c=global.CEKAJICI.splice(0);c.forEach(x=>x.zle(Object.assign(new Error('offline'),{code:'unavailable'})));return c.length;};
const reset=()=>{global.STRANKY=[];global.META={meta:true,credo:'Small things.',author:''};global.ZAPSANO=[];global.CEKEJ=false;global.CEKAJICI=[];global.SERVER_ZA=0;global.KONCEPTY_Z=[];global.KONCEPTY_ZA=0;};
(async()=>{
  let d,w,r;
  const novy=async()=>{reset();r=await run('https://mercatino.nothings.me/',{docs:[zaznam('a1')],authUid:'U1'});w=global.OKNO;d=w.document;
    d.querySelector('.mym-new').click();await w8(1200);
    const t=d.querySelector('.jrn-titlerow input');Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,'value').set.call(t,'First post');t.dispatchEvent(new w.Event('input',{bubbles:true}));await w8(40);};
  const tlK=()=>d.querySelector('.jrn-koncept-tl'),tlU=()=>d.querySelector('.jrn-ulozit'),otevreno=()=>!!d.querySelector('.jrn-zpet'),stav=()=>d.querySelector('.jrn-uloz-stav');

  // 1) Save draft: Saved až po potvrzení z cloudu
  await novy();
  ok('editor nového příspěvku je otevřený',otevreno()&&!!tlK());
  global.CEKEJ=true;global.ZAPSANO=[];
  tlK().click();await w8(150);
  ok('po kliknutí tlačítko říká Saving… ('+tlK().textContent+')',tlK().textContent==='Saving…');
  ok('zápis odešel hned, nečeká 0,6 s',global.ZAPSANO.some(z=>/galerie-v2-koncepty\//.test(z.p)&&z.d.title==='First post')&&global.CEKAJICI.length>0);
  await w8(1100);
  ok('bez potvrzení z cloudu se Saved neukáže',!/Saved/.test(tlK().textContent));
  ok('bez potvrzení z cloudu zůstává editor otevřený',otevreno());
  pust();await w8(120);
  ok('po potvrzení tlačítko říká Saved ('+(tlK()&&tlK().textContent)+')',!!tlK()&&/Saved/.test(tlK().textContent));
  await w8(900);
  ok('po potvrzení se editor zavře',!otevreno());
  ok('bez chyb skriptu (1)',r.errs.length===0||(console.log(r.errs),false));

  // 2) cloud zápis odmítne: žádné Saved, věta o chybě, editor zůstane; druhý pokus projde
  await novy();
  global.CEKEJ=true;
  tlK().click();await w8(150);
  odmitni();await w8(150);
  ok('po odmítnutí se Saved neukáže a tlačítko je zpět ('+tlK().textContent+')',tlK().textContent==='Save draft');
  ok('ukáže se věta o chybě',!!stav()&&/je-chyba/.test(stav().className)&&/did not work/.test(stav().textContent));
  ok('editor zůstal otevřený',otevreno());
  global.CEKEJ=false;global.ZAPSANO=[];
  tlK().click();await w8(200);
  ok('druhý pokus zapíše znovu a řekne Saved',global.ZAPSANO.some(z=>/galerie-v2-koncepty\//.test(z.p))&&/Saved/.test(tlK().textContent));
  ok('věta o chybě zmizela',!stav());
  await w8(900);
  ok('po druhém pokusu se editor zavře',!otevreno());

  // 3) Publish: Published až po uložení textu i po přesunu mezi veřejné
  await novy();
  global.CEKEJ=true;global.ZAPSANO=[];
  ok('tlačítko říká Publish',/Publish/.test(tlU().textContent));
  tlU().click();await w8(150);
  ok('po kliknutí Saving…',/Saving…/.test(tlU().textContent));
  pust();await w8(150);
  ok('po uložení textu ještě není Published (čeká se na přesun)',!/Published/.test(tlU().textContent)&&otevreno()&&global.CEKAJICI.length>0);
  ok('přesun mezi veřejné odešel dávkou',global.ZAPSANO.some(z=>z.davka&&/galerie-v2\/[^/]+$/.test(z.p)&&z.d.title==='First post'));
  pust();await w8(150);
  ok('po přesunu Published',/Published/.test(tlU().textContent));
  await w8(900);
  ok('po Published se editor zavře',!otevreno());
  ok('bez chyb skriptu (3)',r.errs.length===0||(console.log(r.errs),false));

  // 4) cloud dlouho neodpovídá: po 8 s věta o připojení, pořád žádné Saved
  await novy();
  global.CEKEJ=true;
  tlK().click();await w8(8300);
  ok('po 8 s věta o připojení',!!stav()&&!/je-chyba/.test(stav().className)&&/No answer from the cloud yet/.test(stav().textContent));
  ok('pořád Saving… a editor otevřený',tlK().textContent==='Saving…'&&otevreno());
  pust();await w8(150);
  ok('po pozdním potvrzení Saved a věta zmizí',/Saved/.test(tlK().textContent)&&!stav());

  // 5) nový deník, první příspěvek je koncept, v prohlížeči leží místní záloha s ním
  const zaloha=arr=>win=>{win.localStorage.setItem('galerie-eshop-v1',JSON.stringify(arr));};
  const text=()=>d.getElementById('root').textContent;
  reset();global.SERVER_ZA=500;global.KONCEPTY_ZA=700;global.KONCEPTY_Z=[zaznam('k1',{title:'My first post',koncept:true})];
  let hotovo=run('https://mercatino.nothings.me/',{docs:[],authUid:'U1',predtim:zaloha([zaznam('k1',{title:'My first post',koncept:true})])});
  await w8(300);w=global.OKNO;d=w.document;
  ok('před snímkem ze serveru: žádná nabídka obnovy',!d.querySelector('.mym-recover-btn')&&!/A backup was found/.test(text()));
  ok('před snímkem ze serveru: neříká No entries yet',!/No entries yet/.test(text()));
  ok('před snímkem ze serveru: Loading',!!d.querySelector('.mym-nacitam'));
  await w8(330);
  ok('po snímku příspěvků, před koncepty: pořád žádná nabídka obnovy',!d.querySelector('.mym-recover-btn')&&!/A backup was found/.test(text()));
  r=await hotovo;await w8(200);
  ok('po všech snímcích: žádná nabídka obnovy (koncept do obnovy nepatří)',!d.querySelector('.mym-recover-btn')&&!/A backup was found/.test(text()));
  ok('koncept je na zdi',d.querySelectorAll('.mym-card').length===1||(console.log(d.querySelectorAll('.mym-card').length,text().slice(0,400)),false));
  ok('bez chyb skriptu (5)',r.errs.length===0||(console.log(r.errs),false));

  // 6) skutečná ztráta: cloud je podle serveru prázdný, v prohlížeči je záloha zveřejněného příspěvku
  reset();global.SERVER_ZA=400;
  hotovo=run('https://mercatino.nothings.me/',{docs:[],authUid:'U1',predtim:win=>{zaloha([zaznam('x1',{title:'Lost post'})])(win);win.localStorage.setItem('nothings-prvni-kroky-skryte:mercatino','1');}});
  await w8(250);w=global.OKNO;d=w.document;
  ok('ztráta: před snímkem ze serveru žádná nabídka',!d.querySelector('.mym-recover-btn'));
  r=await hotovo;await w8(200);
  ok('ztráta: po snímku ze serveru nabídka obnovy zůstává',!d.querySelector('.pk')&&!!d.querySelector('.mym-recover-btn')&&/A backup was found \(1 entries\)/.test(text()));
  let dotaz='';w.confirm=t=>{dotaz=t;return false;};
  if(d.querySelector('.mym-recover-btn'))d.querySelector('.mym-recover-btn').click();
  ok('ztráta: dotaz před obnovou nezmiňuje Firestore ('+dotaz+')',(/^Restore 1 posts from the backup kept in this browser\?/.test(dotaz)&&!/Firestore/.test(dotaz)));
  console.log('t-ulozeno654: pokusů '+pocet+', nesedí '+zle);
  process.exit(zle?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
