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
const w8=ms=>new Promise(k=>setTimeout(k,ms));
const polozky=d=>[...d.querySelectorAll('.mym-mobile-menu-pop .mym-menu-sprava button')].map(b=>b.textContent.trim());
(async()=>{
  global.STRANKY=[{id:'s1',nazev:'About',slug:'about',html:'<p>Who I am.</p>',vMenu:true,poradi:10,stav:'publikovano'}];
  global.META={meta:true,strankySeznam:{zapnuto:true,vMenu:true,poradi:40,skupiny:{}}};
  // me521: majitel má stejné menu (≡) na hlavní stránce, na /pages, na vlastní stránce i na /changes
  let hlavni=null;
  for(const cesta of ['/','/pages','/about','/changes']){
    global.ZAPSANO=[];
    const r=await run('https://mercatino.nothings.me'+cesta,{docs:[],authUid:'U1'});
    const d=global.OKNO.document;await w8(150);
    const btn=[...d.querySelectorAll('.mym-mobile-menu-btn')].pop();
    btn&&btn.click();await w8(80);
    const p=polozky(d);
    if(cesta==='/')hlavni=p.filter(x=>!/^Trash/.test(x)).map(x=>x).join(',');
    ok(cesta+': menu ≡ má Settings, Edit pages, Trash, Sign out',['Settings','Edit pages','Sign out'].every(x=>p.includes(x))&&p.some(x=>/^Trash/.test(x)));
    if(cesta!=='/'){
      ok(cesta+': stejné položky jako na hlavní',p.filter(x=>!/^Trash/.test(x)).join(',')===hlavni||(console.log(p,hlavni),false));
      const nas=[...d.querySelectorAll('.mym-mobile-menu-pop button')].find(b=>b.textContent.trim()==='Settings');nas&&nas.click();await w8(150);
      ok(cesta+': Settings se otevře rovnou',!!d.querySelector('.mym-prefs'));
      ok(cesta+': žádné samostatné Sign out v liště',!d.querySelector('.mym-page-actions > .mym-odhlasit'));
    }
    if(cesta==='/about'){
      const zav=d.querySelector('.mym-prefs-close');zav&&zav.click();await w8(60);
      const b2=[...d.querySelectorAll('.mym-mobile-menu-btn')].pop();b2.click();await w8(80);
      const kos=[...d.querySelectorAll('.mym-mobile-menu-pop button')].find(b=>/^Trash/.test(b.textContent.trim()));kos&&kos.click();await w8(250);
      ok('/about: Trash vede na hlavní stránku a otevře koš',global.OKNO.location.pathname==='/'&&/Trash|Koš/.test(d.body.textContent)&&!!d.querySelector('.mym-wrap:not(.about-page)'));
    }
    ok(cesta+': bez chyb skriptu',r.errs.length===0||(console.log(r.errs),false));
  }
  // návštěvník: žádné menu vlastníka
  const r=await run('https://mercatino.nothings.me/about',{docs:[]});const d=global.OKNO.document;await w8(150);
  ok('návštěvník na stránce nemá ≡',!d.querySelector('.mym-page-actions .mym-mobile-menu-btn'));
  ok('bez chyb skriptu (návštěvník)',r.errs.length===0||(console.log(r.errs),false));
  console.log('menu vlastníka me521: kontrol '+pocet+', nesedí '+zle);process.exit(zle?1:0);
})();
