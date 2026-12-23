const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');
const ME=(process.env.ME_DIR||'/home/claude/me')+'/';
let html=fs.readFileSync(ME+'app.html','utf8').replace(/<script[^>]*\ssrc=[^>]*>\s*<\/script>/g,'').replace(/<link[^>]*>/g,'');
const read=f=>fs.readFileSync(f,'utf8');
const libs=[read('node_modules/react/umd/react.production.min.js'),read('node_modules/react-dom/umd/react-dom.production.min.js'),read('node_modules/dompurify/dist/purify.min.js')];
function run(url,{exists=true,docs=[],authUid=null}={}){
  const errs=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Not implemented/.test(e.message))errs.push('JSDOM '+e.message.slice(0,160))});
  vc.on('error',(...a)=>errs.push('console.error '+String(a[0]).slice(0,200)));vc.on('warn',(...a)=>errs.push('warn '+a.map(String).join(' ').slice(0,200)));
  const dom=new JSDOM(html,{url,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc});const w=dom.window;
  global.STAZENO=[];w.URL.createObjectURL=b=>{global.STAZENO.push(b);return 'blob:x'};w.URL.revokeObjectURL=()=>{};
  w.fetch=u=>/dobra/.test(u)?Promise.resolve({ok:true,blob:()=>Promise.resolve({arrayBuffer:()=>Promise.resolve(new Uint8Array([255,216,255,1,2,3]).buffer)})}):Promise.reject(new TypeError('Failed to fetch'));
  w.matchMedia=(q=>({matches:!!(global.MOBIL&&/max-width/.test(String(q))),addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}}));
  w.scrollTo=()=>{};w.IntersectionObserver=class{observe(){}disconnect(){}unobserve(){}};w.ResizeObserver=class{observe(){}disconnect(){}unobserve(){}};
  const paths=[];
  const snapOf=(arr)=>({metadata:{hasPendingWrites:false,fromCache:false},size:arr.length,empty:!arr.length,docs:arr.map(d=>({id:d.id,exists:true,data:()=>({...d})})),forEach(f){this.docs.forEach(f)},docChanges(){return []}});
  const mkQuery=(p,desc)=>{const q={_p:p,where(...a){paths.push(p+' where '+a.join(''));return q},orderBy(){return q},limit(){return q},
    onSnapshot(a,b){const cb=typeof a==='function'?a:b;paths.push(p+' onSnapshot');setTimeout(()=>{try{cb(snapOf(/galerie-v2$/.test(p)?docs:(/\/stranky$/.test(p)?(global.STRANKY||[]):(/\/stranky-koncepty$/.test(p)?(global.KONCEPTY||[]):(/\/logy\/[^/]+\/zapisy$/.test(p)?(global.LOGY||[]):[])))))}catch(e){errs.push('snapcb '+e.message)}},5);return ()=>{}},
    get(){paths.push(p+' get');return Promise.resolve(snapOf([]))},
    doc(id){return mkDoc(p+'/'+id)},add(){return Promise.resolve({id:'x'})}};return q};
  const mkDoc=p=>({path:p,_p:p,get(){paths.push(p+' docget');return Promise.resolve(p==='denik/'+w.NOTHINGS_DENIK?{exists,data:()=>({uid:'U1',createdAt:Date.now()-(process.env.STARY?40:1)*86400000})}:{exists:false,data:()=>undefined})},
    onSnapshot(cb){paths.push(p+' doc.onSnapshot');setTimeout(()=>{try{const M=/galerie-v2\/meta$/.test(p)&&global.META;cb({exists:!!M,id:p.split('/').pop(),data:()=>M||undefined,metadata:{hasPendingWrites:false}})}catch(e){errs.push('docsnap '+e.message)}},5);return ()=>{}},
    set(d){paths.push(p+' SET');global.ZAPSANO=(global.ZAPSANO||[]).concat([{p,d}]);return Promise.resolve()},update(d){paths.push(p+' UPDATE');global.UPRAVENO=(global.UPRAVENO||[]).concat([{p,d}]);return Promise.resolve()},delete(){return Promise.resolve()},collection(c){return mkQuery(p+'/'+c)}});
  const fsObj={collection:mkQuery,doc:mkDoc,runTransaction:f=>Promise.resolve(f({get:r=>r.get(),set:(r,d,o)=>{r.set(d,o)},update(){},delete(){}})),batch:()=>({set(){},delete(){},update(){},commit:()=>Promise.resolve()}),enablePersistence:()=>Promise.resolve(),settings(){}};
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



// me656: the address of a published Log changes on the Log itself; the page list says it holds pages, Logs and Now
let zle=0,pocet=0;const ok=(p,c)=>{pocet++;if(!c)zle++;console.log((c?'ok    | ':'ROZBITO | ')+p);};
const w8=ms=>new Promise(k=>setTimeout(k,ms));
(async()=>{
  global.STRANKY=[{id:'s1',nazev:'About',slug:'about',html:'<p>Me.</p>',vMenu:true,poradi:10},
    {id:'s9',nazev:'Films',slug:'films',html:'',vMenu:true,poradi:20,log:{zalozky:['Watched'],uvod:''}}];
  global.KONCEPTY=[{id:'k1',nazev:'Books',slug:'books',html:'',poradi:30,log:{zalozky:[],uvod:''}}];
  global.LOGY=[{id:'2026-12-10-1',zalozka:'Watched',text:'Perfect Days.',den:'2026-12-10'}];
  global.META=null;global.ZAPSANO=[];global.UPRAVENO=[];
  let r=await run('https://mercatino.nothings.me/films',{docs:[]});
  let d=global.OKNO.document;
  ok('návštěvník adresu Logu nevidí',!!d.querySelector('.lg-stranka')&&!d.querySelector('.lg-adresa'));
  r=await run('https://mercatino.nothings.me/films',{docs:[],authUid:'U1'});
  d=global.OKNO.document;await w8(200);
  const adr=d.querySelector('.lg-adresa');
  ok('majitel vidí adresu zveřejněného Logu ('+(adr&&adr.textContent)+')',!!adr&&/mercatino\.nothings\.me\/films/.test(adr.textContent));
  const nastav=(el,v)=>{const pr=Object.getOwnPropertyDescriptor(global.OKNO.HTMLTextAreaElement.prototype,'value').set;pr.call(el,v);el.dispatchEvent(new global.OKNO.Event('input',{bubbles:true}));};
  const otevri=async()=>{const t=d.querySelector('.lg-adresa .zm-tuzka');t&&t.click();await w8(50);return d.querySelector('.lg-adresa .zm-pole-adresa textarea');};
  let ta=await otevri();
  ok('tužka otevře pole s dnešní adresou',!!ta&&ta.value==='films');
  ok('pole adresy nemá Vrátit původní',!!ta&&d.querySelectorAll('.lg-adresa .zm-pole-dole .zm-tl-tiche').length===1);
  // obsazená adresa
  global.ZAPSANO=[];
  nastav(ta,'About');await w8(30);
  d.querySelector('.lg-adresa .zm-tl').click();await w8(150);
  ok('obsazená adresa se neuloží a ukáže chybu',!(global.ZAPSANO||[]).some(z=>/stranky\/s9$/.test(z.p))&&!!d.querySelector('.lg-adresa .zm-chyba'));
  // stejná adresa nic nezapíše
  ta=d.querySelector('.lg-adresa .zm-pole-adresa textarea');
  nastav(ta,'films');await w8(30);
  d.querySelector('.lg-adresa .zm-tl').click();await w8(150);
  ok('stejná adresa nic nezapíše a pole se zavře',!(global.ZAPSANO||[]).some(z=>/stranky\/s9$/.test(z.p))&&!d.querySelector('.lg-adresa .zm-pole-adresa'));
  // nová adresa
  ta=await otevri();
  nastav(ta,'Movies I Saw');await w8(30);
  d.querySelector('.lg-adresa .zm-tl').click();await w8(200);
  const str=(global.ZAPSANO||[]).filter(z=>/stranky\/s9$/.test(z.p)).pop();
  ok('nová adresa se uloží očištěná ('+(str&&str.d.slug)+')',!!str&&str.d.slug==='movies-i-saw');
  ok('stará adresa zůstane jako alias ('+(str&&JSON.stringify(str.d.aliasy))+')',!!str&&(str.d.aliasy||[]).indexOf('films')!==-1);
  ok('Log zůstal Logem se záložkami a názvem',!!str&&str.d.nazev==='Films'&&str.d.log&&str.d.log.zalozky.join(',')==='Watched');
  ok('adresní řádek se přepsal',/\/movies-i-saw$/.test(global.OKNO.location.pathname));
  ok('bez chyb (majitel)',!r.errs.length||console.log(r.errs)||false);
  // koncept: adresa jde s názvem, řádek s adresou tam není
  r=await run('https://mercatino.nothings.me/books',{docs:[],authUid:'U1'});
  d=global.OKNO.document;await w8(200);
  ok('koncept Logu řádek s adresou nemá',!!d.querySelector('.lg-stranka')&&!!d.querySelector('.lg-koncept')&&!d.querySelector('.lg-adresa'));
  // přehled stránek: věta říká, co v něm je
  const fs2=require('fs');const comp=fs2.readFileSync(ME+'js/components.js','utf8'),jaz=fs2.readFileSync(ME+'js/jazyk.js','utf8');
  ok('přehled: věta zmiňuje Log, Now a Links (me672) a má anglický překlad',/Stránky, tvůj Log, Now, Links a Me\. Kliknutím otevřeš, přetažením změníš pořadí\./.test(comp)&&/Pages, your Log, Now, Links and Me\. Click one to open it\. Drag to change the order\./.test(jaz));
  ok('přehled: stará věta už se nepoužívá',!/T\("Klikni na stránku a uprav ji/.test(comp));
  console.log('t-adresa656: pokusů '+pocet+', nesedí '+zle);
  process.exit(zle?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
