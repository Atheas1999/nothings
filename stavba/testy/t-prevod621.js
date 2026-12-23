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
  global.STRANKY=[{id:'s1',nazev:'About',slug:'about',html:'<p>Me.</p>',vMenu:true,poradi:10}];
  global.META={meta:true,credo:'x',author:'',zmenyStranka:true,zmenyUvod:'Little steps.',zmenyNazev:'Steps'};
  global.ZMENY=[{id:'2026-11-20-1',druh:'Better',text:'Finally home.',den:'2026-11-20'},
    {id:'2026-12-05-2',druh:'Tip',text:'Read this book.',den:'2026-12-05',odkazy:[{t:'this book',u:'https://example.com/b'}]},
    {id:'2026-12-05-1',druh:'New',text:'New bike.',den:'2026-12-05'}];
  global.ZAPSANO=[];global.SMAZANO=[];
  const r=await run('https://mercatino.nothings.me/',{docs:[],authUid:'U1'});
  await w8(1200);
  const zap=global.ZAPSANO||[];
  const str=zap.filter(z=>/stranky(-koncepty)?\/p[a-z0-9]+$/.test(z.p));
  const posl=str[str.length-1];
  ok('založil se Log na adrese changes ('+(posl&&posl.p)+')',!!posl&&posl.d.slug==='changes'&&!!posl.d.log);
  ok('název a věta z meta',!!posl&&posl.d.nazev==='Steps'&&posl.d.log.uvod==='Little steps.');
  ok('záložky z použitých druhů v pořadí',!!posl&&posl.d.log.zalozky.join(',')==='New,Joy,Tip');
  ok('zveřejněný (byl zapnutý) a v menu',!!posl&&/\/stranky\/p/.test(posl.p)&&posl.d.vMenu===true);
  const zapisy=zap.filter(z=>/\/logy\/p[a-z0-9]+\/zapisy\//.test(z.p));
  ok('tři zápisy zkopírované se stejnými id',zapisy.map(z=>z.p.split('/').pop()).sort().join(',')==='2026-11-20-1,2026-12-05-1,2026-12-05-2');
  const tip=zapisy.find(z=>z.p.endsWith('2026-12-05-2'));
  ok('Tip i s odkazem a dnem',!!tip&&tip.d.zalozka==='Tip'&&tip.d.den==='2026-12-05'&&tip.d.odkazy&&tip.d.odkazy[0].u==='https://example.com/b');
  const joy=zapisy.find(z=>z.p.endsWith('2026-11-20-1'));
  ok('Better je Joy',!!joy&&joy.d.zalozka==='Joy');
  ok('staré zápisy smazané',(r.paths||[]).filter(p=>/\/zmeny\/.* DELETE|zmeny\/[0-9-]+ delete/i.test(p)).length===3||console.log(r.paths.filter(p=>/zmeny/.test(p)))||false);
  console.log('t-prevod621: pokusů '+pocet+', nesedí '+zle);
  process.exit(zle?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
