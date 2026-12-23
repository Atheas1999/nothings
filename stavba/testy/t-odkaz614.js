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
  const paths=[];
  const snapOf=(arr)=>({metadata:{hasPendingWrites:false,fromCache:false},size:arr.length,empty:!arr.length,docs:arr.map(d=>({id:d.id,exists:true,data:()=>({...d})})),forEach(f){this.docs.forEach(f)},docChanges(){return []}});
  const mkQuery=(p,desc)=>{const q={_p:p,where(...a){paths.push(p+' where '+a.join(''));return q},orderBy(){return q},limit(){return q},
    onSnapshot(a,b){const cb=typeof a==='function'?a:b;paths.push(p+' onSnapshot');setTimeout(()=>{try{cb(snapOf(/galerie-v2$/.test(p)?docs:(/\/stranky$/.test(p)?(global.STRANKY||[]):[])))}catch(e){errs.push('snapcb '+e.message)}},5);return ()=>{}},
    get(){paths.push(p+' get');return Promise.resolve(snapOf([]))},
    doc(id){return mkDoc(p+'/'+id)},add(){return Promise.resolve({id:'x'})}};return q};
  const mkDoc=p=>({path:p,_p:p,get(){paths.push(p+' docget');return Promise.resolve(p==='denik/'+w.NOTHINGS_DENIK?{exists,data:()=>({uid:'U1',createdAt:Date.now()-(process.env.STARY?40:1)*86400000})}:{exists:false,data:()=>undefined})},
    onSnapshot(cb){paths.push(p+' doc.onSnapshot');setTimeout(()=>{try{const M=/galerie-v2\/meta$/.test(p)&&global.META;cb({exists:!!M,id:p.split('/').pop(),data:()=>M||undefined,metadata:{hasPendingWrites:false}})}catch(e){errs.push('docsnap '+e.message)}},5);return ()=>{}},
    set(d){paths.push(p+' SET');global.ZAPSANO=(global.ZAPSANO||[]).concat([{p,d}]);return Promise.resolve()},update(){return Promise.resolve()},delete(){return Promise.resolve()},collection(c){return mkQuery(p+'/'+c)}});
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



let zle=0,pocet=0;const ok=(p,c)=>{pocet++;if(!c)zle++;console.log((c?'ok    | ':'ROZBITO | ')+p);};
const w8=t=>new Promise(k=>setTimeout(k,t));
const zaznam=(id,o)=>({id,title:'Stary',notes:'<div>x</div>',tags:[],createdAt:Date.now()-1000,updatedAt:Date.now()-1000,deleted:false,...o});
(async()=>{
  // me614: odkaz z prvního řádku jde do konceptu a otevře editor (po náhledu, nejdéle za 4 s)
  global.STRANKY=[];global.META={meta:true,credo:'Small things.',author:''};global.ZAPSANO=[];
  let r=await run('https://mercatino.nothings.me/',{docs:[zaznam('a1')],authUid:'U1'});
  let d=global.OKNO.document,w=global.OKNO;
  const inp=d.querySelector('.cap-input');
  const set=Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,'value').set;
  set.call(inp,'https://example.com/clanek');inp.dispatchEvent(new w.Event('input',{bubbles:true}));await w8(50);
  global.ZAPSANO=[];
  inp.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await w8(1500);
  const zap=global.ZAPSANO||[];
  const jeOdkaz=z=>z.d&&/example\.com\/clanek/.test(z.d.notes||'');
  ok('odkaz se uloží do konceptů',!!zap.find(z=>/galerie-v2-koncepty\//.test(z.p)&&jeOdkaz(z))||(console.log(zap.map(z=>z.p)),false));
  ok('a ne do zveřejněných',!zap.find(z=>/galerie-v2\/[^/]+$/.test(z.p)&&jeOdkaz(z)));
  ok('když náhled nepřijde, editor se otevře hned',!!d.querySelector('[contenteditable="true"]'));
  ok('editor nabízí Uložit koncept',!!d.querySelector('.jrn-koncept-tl'));
  ok('bez chyb skriptu',r.errs.length===0||(console.log(r.errs),false));

  // úspěšný náhled: editor se otevře až s názvem stránky
  r=await run('https://mercatino.nothings.me/',{docs:[zaznam('a1')],authUid:'U1'});
  d=global.OKNO.document;const w2=global.OKNO;
  w2.firebase.auth().currentUser.getIdToken=()=>Promise.resolve('t');
  w2.fetch=u=>/functions\/article/.test(u)?new Promise(k=>setTimeout(()=>k({ok:true,json:()=>Promise.resolve({title:'Pekny clanek',description:'popis',image:''})}),300)):Promise.reject(new TypeError('x'));
  const inp2=d.querySelector('.cap-input');
  set.call(inp2,'https://example.com/druhy');inp2.dispatchEvent(new w2.Event('input',{bubbles:true}));await w8(50);
  inp2.dispatchEvent(new w2.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await w8(100);
  ok('před náhledem editor ještě není',!d.querySelector('.jrn-koncept-tl'));
  await w8(1200);
  ok('po náhledu je editor otevřený',!!d.querySelector('.jrn-koncept-tl'));
  const nazev=[...d.querySelectorAll('input,textarea,[contenteditable]')].some(x=>(x.value||x.textContent||'').includes('Pekny clanek'));
  ok('a má název stránky',nazev||(console.log([...d.querySelectorAll('input,textarea')].map(x=>x.className+'='+x.value)),false));
  const a=require('fs').readFileSync(ME+'js/app.js','utf8');
  ok('pojistka 4 s a náhled se po otevření nedoplňuje',/setTimeout\(otevri, 4000\)/.test(a)&&/if \(otevreno\) return;\n      const cur/.test(a));
  console.log('odkaz do konceptu me614: kontrol '+pocet+', nesedí '+zle);
  process.exit(zle?1:0);
})();
