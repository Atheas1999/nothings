// me655: datum při úpravě zápisu v Logu a datum na tlačítku (Post to 1 Dec, Move to 7 Dec).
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
  const fsObj={collection:mkQuery,doc:mkDoc,runTransaction:f=>Promise.resolve(f({get:r=>r.get(),set:(r,d,o)=>{r.set(d,o)},update(){},delete(){}})),batch:()=>{const k=[];return{set(r,d){k.push({co:'set',p:r.path,d})},delete(r){k.push({co:'delete',p:r.path})},update(r,d){k.push({co:'update',p:r.path,d})},commit(){global.DAVKY=(global.DAVKY||[]).concat([k]);return Promise.resolve()}}},enablePersistence:()=>Promise.resolve(),settings(){}};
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
const w8=ms=>new Promise(k=>setTimeout(k,ms));
(async()=>{
  global.STRANKY=[{id:'s9',nazev:'Films',slug:'films',html:'',vMenu:true,poradi:20,log:{zalozky:['Watched','Loved'],uvod:'What I watched.'}}];
  global.LOGY=[{id:'2026-12-10-1',zalozka:'Watched',text:'Perfect Days.',den:'2026-12-10',odkazy:[{t:'Perfect Days',u:'https://example.com/p'}]},
    {id:'2026-12-07-1',zalozka:'Loved',text:'Columbus.',den:'2026-12-07'},
    {id:'2026-12-07-2',text:'Second.',den:'2026-12-07'}];
  global.META=null;global.ZAPSANO=[];global.UPRAVENO=[];global.DAVKY=[];
  const r=await run('https://mercatino.nothings.me/films',{docs:[],authUid:'U1'});
  const W=global.OKNO,d=W.document;await w8(200);
  const nastavDatum=(el,v)=>{const pr=Object.getOwnPropertyDescriptor(W.HTMLInputElement.prototype,'value').set;pr.call(el,v);el.dispatchEvent(new W.Event('input',{bubbles:true}));el.dispatchEvent(new W.Event('change',{bubbles:true}));};
  const nastavText=(el,v)=>{const pr=Object.getOwnPropertyDescriptor(W.HTMLTextAreaElement.prototype,'value').set;pr.call(el,v);el.dispatchEvent(new W.Event('input',{bubbles:true}));};
  const hlavni=k=>k.querySelector('.zm-pole-akce .zm-tl');
  const otevri=async text=>{const li=[...d.querySelectorAll('.lg-radek')].find(x=>x.textContent.indexOf(text)!==-1);li.querySelector('.zm-tuzka').click();await w8(60);return d.querySelector('.zm-radek.je-uprava');};

  // 1) nový zápis: tlačítko říká den, když není dnešní
  const nove=d.querySelector('.lg-pole:not(.je-uprava)');
  nastavText(nove.querySelector('textarea'),'Old film.');await w8(30);
  ok('nový zápis dnes: tlačítko je Post',hlavni(nove).textContent==='Post');
  nastavDatum(nove.querySelector('.lg-den input'),'2025-03-14');await w8(30);
  ok('nový zápis se starším dnem: Post to 14 Mar 2025 ('+hlavni(nove).textContent+')',hlavni(nove).textContent==='Post to 14 Mar 2025');
  hlavni(nove).click();await w8(150);
  const z1=(global.ZAPSANO||[]).filter(z=>/logy\/s9\/zapisy\//.test(z.p)).pop();
  ok('uložil se pod 2025-03-14-1',!!z1&&z1.p.endsWith('/zapisy/2025-03-14-1')&&z1.d.den==='2025-03-14');
  ok('po uložení je tlačítko zase Post',hlavni(d.querySelector('.lg-pole:not(.je-uprava)')).textContent==='Post');

  // 2) úprava: pole s datem zápisu
  let up=await otevri('Perfect Days');
  const di=up&&up.querySelector('.lg-den input');
  ok('úprava má pole s datem',!!di);
  ok('v poli je den zápisu 2026-12-10',!!di&&di.value==='2026-12-10');
  ok('u data je napsaný den zápisu',!!up&&/10 December 2026/.test(up.querySelector('.lg-den').textContent));
  ok('beze změny dne je tlačítko Save',!!up&&hlavni(up).textContent==='Save');

  // 3) uložení beze změny dne: obyčejná úprava na místě, nic se nestěhuje
  global.UPRAVENO=[];global.DAVKY=[];
  nastavText(up.querySelector('textarea'),'Perfect Days. Again.');await w8(30);
  hlavni(up).click();await w8(150);
  const u1=(global.UPRAVENO||[]).filter(z=>/logy\/s9\/zapisy\//.test(z.p)).pop();
  ok('beze změny dne: update téhož zápisu',!!u1&&u1.p.endsWith('/zapisy/2026-12-10-1')&&u1.d.text==='Perfect Days. Again.');
  ok('beze změny dne: update nemění den ani createdAt',!!u1&&!('den' in u1.d)&&!('createdAt' in u1.d));
  ok('beze změny dne: žádná dávka',global.DAVKY.length===0);
  ok('úprava se po uložení zavřela',!d.querySelector('.zm-radek.je-uprava'));

  // 4) změna dne: tlačítko Move to, zápis se přestěhuje jednou dávkou
  up=await otevri('Perfect Days');
  nastavDatum(up.querySelector('.lg-den input'),'2026-12-07');await w8(30);
  ok('po změně dne: Move to 7 Dec ('+hlavni(up).textContent+')',/^Move to 7 Dec( 2026)?$/.test(hlavni(up).textContent));
  ok('datum je zvýrazněné',/\bjine\b/.test(up.querySelector('.lg-den').className));
  global.UPRAVENO=[];global.DAVKY=[];global.ZAPSANO=[];
  hlavni(up).click();await w8(200);
  const dav=global.DAVKY[0]||[];
  const sset=dav.find(k=>k.co==='set'),sdel=dav.find(k=>k.co==='delete');
  ok('jedna dávka se dvěma kroky',global.DAVKY.length===1&&dav.length===2);
  ok('nový zápis na prvním volném místě dne (2026-12-07-3)',!!sset&&sset.p.endsWith('/logy/s9/zapisy/2026-12-07-3'));
  ok('nový zápis má nový den, text, záložku a odkaz',!!sset&&sset.d.den==='2026-12-07'&&sset.d.text==='Perfect Days.'&&sset.d.zalozka==='Watched'&&JSON.stringify(sset.d.odkazy)==='[{"t":"Perfect Days","u":"https://example.com/p"}]');
  ok('nový zápis nemá pole navíc',!!sset&&Object.keys(sset.d).sort().join(',')==='createdAt,den,odkazy,text,updatedAt,zalozka');
  ok('starý zápis se ve stejné dávce smaže',!!sdel&&sdel.p.endsWith('/logy/s9/zapisy/2026-12-10-1'));
  ok('při stěhování žádný update starého zápisu',!(global.UPRAVENO||[]).some(z=>/zapisy\//.test(z.p)));
  ok('úprava se po přesunu zavřela',!d.querySelector('.zm-radek.je-uprava'));

  // 5) budoucí den se v úpravě nepustí, vrátí se den zápisu
  up=await otevri('Columbus');
  nastavDatum(up.querySelector('.lg-den input'),'2999-01-01');await w8(30);
  ok('budoucí den se vrátí na den zápisu',/7 December 2026/.test(up.querySelector('.lg-den').textContent)&&hlavni(up).textContent==='Save');
  ok('bez chyb',!r.errs.length||console.log(r.errs)||false);
  console.log('t-datum655: pokusů '+pocet+', nesedí '+zle);
  process.exit(zle?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
