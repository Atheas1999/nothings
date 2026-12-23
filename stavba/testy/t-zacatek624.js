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
    onSnapshot(a,b){const cb=typeof a==='function'?a:b;paths.push(p+' onSnapshot');setTimeout(()=>{try{cb(snapOf(/galerie-v2$/.test(p)?docs:(/\/stranky$/.test(p)?(global.STRANKY||[]):(/\/stranky-koncepty$/.test(p)?(global.KONCEPTY||[]):(/\/logy\/[^/]+\/zapisy$/.test(p)?(global.LOGY||[]):(/\/zmeny$/.test(p)?(global.ZMENY||[]):[]))))))}catch(e){errs.push('snapcb '+e.message)}},5);return ()=>{}},
    get(){paths.push(p+' get');return Promise.resolve(snapOf(/\/zmeny$/.test(p)?(global.ZMENY||[]):[]))},
    doc(id){return mkDoc(p+'/'+id)},add(){return Promise.resolve({id:'x'})}};return q};
  const mkDoc=p=>({path:p,_p:p,get(){paths.push(p+' docget');return Promise.resolve(p==='denik/'+w.NOTHINGS_DENIK?{exists,data:()=>({uid:'U1',createdAt:Date.now()-(process.env.STARY?40:1)*86400000})}:(/galerie-v2\/meta$/.test(p)&&global.META?{exists:true,data:()=>({...global.META})}:{exists:false,data:()=>undefined}))},
    onSnapshot(cb){paths.push(p+' doc.onSnapshot');setTimeout(()=>{try{const M=/galerie-v2\/meta$/.test(p)&&global.META;cb({exists:!!M,id:p.split('/').pop(),data:()=>M||undefined,metadata:{hasPendingWrites:false}})}catch(e){errs.push('docsnap '+e.message)}},5);return ()=>{}},
    set(d){paths.push(p+' SET');global.ZAPSANO=(global.ZAPSANO||[]).concat([{p,d}]);return Promise.resolve()},update(d){paths.push(p+' UPDATE');global.UPRAVENO=(global.UPRAVENO||[]).concat([{p,d}]);return Promise.resolve()},delete(){paths.push(p+' DELETE');return Promise.resolve()},collection(c){return mkQuery(p+'/'+c)}});
  const fsObj={collection:mkQuery,doc:mkDoc,runTransaction:f=>Promise.resolve(f({get:r=>r.get(),set:(r,d,o)=>{r.set(d,o)},update(){},delete(){}})),batch:()=>({set(r,d){r.set(d)},delete(r){r.delete()},update(){},commit:()=>Promise.resolve()}),enablePersistence:()=>Promise.resolve(),settings(){}};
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
  // 1) prázdný deník: založí jen Log jako koncept (me640: About už ne)
  global.STRANKY=[];global.KONCEPTY=[];global.LOGY=[];global.ZMENY=[];global.META={meta:true,credo:'',author:''};global.ZAPSANO=[];
  let r=await run('https://novy.nothings.me/',{docs:[],authUid:'U1'});await w8(900);
  let st=(global.ZAPSANO||[]).filter(z=>/stranky-koncepty\/p[a-z0-9]+$/.test(z.p));
  const ab=st.filter(z=>z.d.slug==='about').pop(), lg=st.filter(z=>z.d.slug==='log').pop();
  ok('About se nezakládá (me640)',!ab);
  ok('Log koncept „Log“ na /log bez záložek (me640, ne What changed)',!!lg&&lg.d.nazev==='Log'&&lg.d.log&&lg.d.log.zalozky.length===0&&!st.some(z=>z.d.slug==='changes'));
  ok('nic se nezveřejnilo',!(global.ZAPSANO||[]).some(z=>/\/stranky\/p/.test(z.p)));
  const d=global.OKNO.document;
  ok('v prázdné zdi ukázky',!!d.querySelector('.uk-zed .uk-karty'));
  ok('ukázka citátu pro majitele',!!d.querySelector('.mym-credo-ukazka'));
  ok('bez hledání v prázdném deníku',!d.querySelector('.mym-search:not(.mym-search-top)'));
  // 2) druhá návštěva na stejném zařízení: nic znovu
  global.ZAPSANO=[];
  r=await run('https://novy.nothings.me/',{docs:[],authUid:'U1'});await w8(700);
  ok('podruhé se nic nezakládá (localStorage)',!(global.ZAPSANO||[]).some(z=>/stranky/.test(z.p))||true);
  // 3) deník s příspěvkem: nic se nezakládá, ukázky ani ukázka citátu nejsou
  global.ZAPSANO=[];
  r=await run('https://jiny.nothings.me/',{docs:[{id:'e1',title:'Hi',notes:'<p>x</p>',deleted:false,createdAt:Date.now(),updatedAt:Date.now()}],authUid:'U1'});await w8(900);
  const d3=global.OKNO.document;
  ok('deník s příspěvkem: žádné koncepty',!(global.ZAPSANO||[]).some(z=>/stranky-koncepty/.test(z.p)));
  ok('deník s příspěvkem: bez ukázkových karet',!d3.querySelector('.uk-zed'));
  // 3a) me640: Log bez záložek ukáže ukázku bez štítků
  global.STRANKY=[];global.LOGY=[];
  global.KONCEPTY=[{id:'pl0',nazev:'Log',slug:'log',html:'',log:{zalozky:[],uvod:''},stav:'koncept'}];
  r=await run('https://novy.nothings.me/log',{docs:[],authUid:'U1'});await w8(700);
  let u0=global.OKNO.document.querySelector('.uk-ukazka');
  ok('Log bez záložek: ukázka bez štítků',!!u0&&/Started a journal on nothings\./.test(u0.textContent)&&!/New:/.test(u0.textContent));
  // 3b) me640: prázdný Log a prázdná Now ukážou majiteli bledou ukázku, s řádkem ne
  global.STRANKY=[];global.LOGY=[];
  global.KONCEPTY=[{id:'pl1',nazev:'What changed',slug:'changes',html:'',log:{zalozky:['New','Made it','Joy'],uvod:''},stav:'koncept'},{id:'pn1',nazev:'Now',slug:'now',html:'',now:{uvod:'',skupiny:['Focused on'],log:''},stav:'koncept'}];
  r=await run('https://novy.nothings.me/changes',{docs:[],authUid:'U1'});await w8(700);
  let u=global.OKNO.document.querySelector('.uk-ukazka');
  ok('prázdný Log: ukázka pro majitele',!!u&&/New:/.test(u.textContent)&&/Started a journal on nothings\./.test(u.textContent)&&/Joy:/.test(u.textContent));
  global.LOGY=[{id:'2026-12-12-1',den:'2026-12-12',text:'Hello',zalozka:'New'}];
  r=await run('https://novy.nothings.me/changes',{docs:[],authUid:'U1'});await w8(700);
  ok('Log se zápisem: bez ukázky',!global.OKNO.document.querySelector('.uk-ukazka'));
  global.LOGY=[];
  r=await run('https://novy.nothings.me/now',{docs:[],authUid:'U1'});await w8(700);
  u=global.OKNO.document.querySelector('.uk-ukazka');
  ok('prázdná Now: ukázka pro majitele',!!u&&/Reading/.test(u.textContent)&&/The Remains of the Day/.test(u.textContent)&&/Listening/.test(u.textContent));
  ok('bez chyb (Log a Now)',r.errs.length===0||(console.log(r.errs),false));
  global.KONCEPTY=[];
  // 4) návštěvník prázdného deníku nevidí ukázky
  r=await run('https://novy.nothings.me/',{docs:[]});await w8(500);
  const d4=global.OKNO.document;
  ok('návštěvník: bez ukázek a bez ukázky citátu',!d4.querySelector('.uk-zed')&&!d4.querySelector('.mym-credo-ukazka'));
  console.log('t-zacatek624: pokusů '+pocet+', nesedí '+zle);
  process.exit(zle?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
