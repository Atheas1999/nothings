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
(async()=>{
  global.STRANKY=[{id:'s1',nazev:'About',slug:'about',html:'<p>x</p>',vMenu:true,poradi:20,stav:'publikovano'},{id:'s2',nazev:'Links',slug:'links',html:'<p>y</p>',vPaticce:true,poradi:10,stav:'publikovano'}];
  global.META=null;global.ZAPSANO=[];
  const r=await run('https://mercatino.nothings.me/',{docs:[],authUid:'U1'});
  const d=global.OKNO.document;
  const btn=d.querySelector('.mym-mobile-menu-btn');
  if(btn){btn.click();await new Promise(k=>setTimeout(k,100));}
  const pol=[...d.querySelectorAll('.mym-mobile-menu-pop button')].map(b=>b.textContent.trim());
  ok('v menu je Settings a hned pod ním Edit pages',pol.indexOf('Edit pages')===pol.indexOf('Settings')+1&&pol.indexOf('Settings')>=0);
  ok('ozubené kolečko v hlavičce není',![...d.querySelectorAll('.mym-head-actions > button')].some(b=>/Settings|Nastaven/.test(b.getAttribute('title')||'')));
  const pg=[...d.querySelectorAll('.mym-mobile-menu-pop button')].find(b=>b.textContent.trim()==='Edit pages');
  if(pg){pg.click();await new Promise(k=>setTimeout(k,150));}
  const ov=d.querySelector('.pgs-ov');
  ok('přehled stránek se otevřel',!!ov);
  const radky=ov?[...ov.querySelectorAll('.pgs-radek')]:[];
  ok('dva řádky v pořadí podle poradi (Links, About)',radky.length===2&&/Links/.test(radky[0].textContent)&&/About/.test(radky[1].textContent));
  // me523: v řádku tlačítko se stavem, volby v nabídce pod ním (bez zapnutého seznamu tři)
  const w=t=>new Promise(k=>setTimeout(k,t));
  const tl=x=>x&&x.querySelector('.pgs-kde-stav');
  const stav=x=>{const t=tl(x);return t?t.textContent:'';};
  ok('stav Footer a Menu',radky.length===2&&stav(radky[0])==='Footer'&&stav(radky[1])==='Menu');
  ok('bez otevření žádná nabídka',!d.querySelector('.pgs-kde-pop'));
  tl(radky[0]).click();await w(60);
  ok('bez seznamu stránek tři volby Menu, Footer, Hidden',[...d.querySelectorAll('.pgs-kde-pop > .pgs-kde-volba strong')].map(b=>b.textContent).join(',')==='Menu,Footer,Hidden');
  ok('nabídka vysvětluje volby',/bottom of every page/.test((d.querySelector('.pgs-kde-pop')||{}).textContent||''));
  ok('bez seznamu stránek není sloupec skupin',!d.querySelector('.pgs-skupina-bunka')&&!!d.querySelector('.pgs-tabulka.bez-skupin'));
  ok('otevření nabídky neotevře stránku',!!d.querySelector('.pgs-ov'));
  tl(radky[0]).click();await w(60);
  const vyber=async(i,k)=>{const x=[...d.querySelectorAll('.pgs-radek')][i];tl(x).click();await w(60);const v=d.querySelector('.pgs-kde-pop .pgs-kde-volba[data-druh="'+k+'"]');v&&v.click();await w(150);};
  await vyber(1,'paticka');
  let r2=[...d.querySelectorAll('.pgs-radek')];
  ok('volba Footer u stránky v menu ji dá do patičky a nabídka se zavře',stav(r2[1])==='Footer'&&!d.querySelector('.pgs-kde-pop'));
  await vyber(1,'skryte');
  r2=[...d.querySelectorAll('.pgs-radek')];
  ok('volba Hidden ji skryje',stav(r2[1])==='Hidden');
  ok('změna se zapsala',(global.ZAPSANO||[]).some(z=>/stranky\/s1/.test(z.p)));
  const kos=d.querySelector('.pgs-radek .pgs-smazat');
  ok('u stránky je koš',!!kos);
  global.ZAPSANO=[];kos&&kos.click();await new Promise(k=>setTimeout(k,200));
  ok('koš bez chybové hlášky',!d.querySelector('.pgs-chyba'));
  ok('otevřený přehled si karta pamatuje',global.OKNO.sessionStorage.getItem('nothings-prehled-stranek')==='1');
  // me525: po obnovení stránky zůstane přehled otevřený
  {const r3=await run('https://mercatino.nothings.me/',{docs:[],authUid:'U1',predtim:w=>w.sessionStorage.setItem('nothings-prehled-stranek','1')});
   const d3=global.OKNO.document;await new Promise(k=>setTimeout(k,150));
   ok('po obnovení zůstane přehled otevřený',!!d3.querySelector('.pgs-ov'));
   const z3=d3.querySelector('.pgs-ov .mym-wordmark-pub');z3&&z3.click();await new Promise(k=>setTimeout(k,80));
   ok('zavřením se zapomene',!d3.querySelector('.pgs-ov')&&global.OKNO.sessionStorage.getItem('nothings-prehled-stranek')===null);}
  // me538: místo „‹ Journal“ je nahoře lišta s menu ≡; Edit pages je v něm označené, zpět vede logo
  ok('přehled nemá staré tlačítko Journal',!d.querySelector('.pgs-zpet'));
  {const b=d.querySelector('.pgs-ov .mym-mobile-menu-btn');b&&b.click();await new Promise(k=>setTimeout(k,80));
   const pol=[...d.querySelectorAll('.pgs-ov .mym-menu-sprava button')];
   ok('přehled má menu ≡ s Settings, Edit pages, Trash',['Settings','Edit pages'].every(x=>pol.some(p=>p.textContent.trim()===x))&&pol.some(p=>/^Trash/.test(p.textContent.trim())));
   const ed=pol.find(p=>p.textContent.trim()==='Edit pages');
   ok('Edit pages je v menu označené jako aktuální',!!ed&&ed.classList.contains('aktivni'));
   ed&&ed.click();await new Promise(k=>setTimeout(k,80));
   ok('klik na Edit pages přehled nechá otevřený',!!d.querySelector('.pgs-ov'));}
  // me539: nastavení z přehledu se otevře nad ním a přehled zůstane; Esc zavírá postupně
  {const esc=()=>{d.body.dispatchEvent(new d.defaultView.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));};
   const b=d.querySelector('.pgs-ov .mym-mobile-menu-btn');b&&b.click();await new Promise(k=>setTimeout(k,80));
   const nas=[...d.querySelectorAll('.pgs-ov .mym-menu-sprava button')].find(p=>p.textContent.trim()==='Settings');nas&&nas.click();await new Promise(k=>setTimeout(k,120));
   ok('Settings z přehledu: nastavení otevřené a přehled zůstal',!!d.querySelector('.mym-prefs')&&!!d.querySelector('.pgs-ov'));
   esc();await new Promise(k=>setTimeout(k,120));
   ok('Esc zavře jen nastavení, přehled zůstane',!d.querySelector('.mym-prefs')&&!!d.querySelector('.pgs-ov'));
   const b2=d.querySelector('.pgs-ov .mym-mobile-menu-btn');b2&&b2.click();await new Promise(k=>setTimeout(k,80));
   ok('menu ≡ v přehledu otevřené',!!d.querySelector('.pgs-ov .mym-mobile-menu-pop'));
   esc();await new Promise(k=>setTimeout(k,120));
   ok('Esc zavře jen menu, přehled zůstane',!d.querySelector('.pgs-ov .mym-mobile-menu-pop')&&!!d.querySelector('.pgs-ov'));}
  const zpet=d.querySelector('.pgs-ov .mym-wordmark-pub');if(zpet){zpet.click();await new Promise(k=>setTimeout(k,80));}
  ok('logo zavře přehled',!d.querySelector('.pgs-ov'));
  // me539: stránka z přehledu se otevře rovnou v editoru, po zavření editoru je zpátky přehled
  {const b=d.querySelector('.mym-mobile-menu-btn');b&&b.click();await new Promise(k=>setTimeout(k,80));
   const ed=[...d.querySelectorAll('.mym-mobile-menu-pop button')].find(p=>p.textContent.trim()==='Edit pages');ed&&ed.click();await new Promise(k=>setTimeout(k,150));
   const radek=d.querySelector('.pgs-ov .pgs-radek');radek&&radek.click();await new Promise(k=>setTimeout(k,250));
   ok('klik na stránku v přehledu otevře rovnou editor',!d.querySelector('.pgs-ov')&&!!d.querySelector('.se-lista'));
   const zr=d.querySelector('.se-lista button[title="Discard changes"]');zr&&zr.click();await new Promise(k=>setTimeout(k,200));
   ok('zavření editoru vrátí přehled stránek',!!d.querySelector('.pgs-ov'));
   // me540: koš rovnou v editoru stránky
   const radek2=d.querySelector('.pgs-ov .pgs-radek:not(:first-child)')||d.querySelector('.pgs-ov .pgs-radek');radek2&&radek2.click();await new Promise(k=>setTimeout(k,250));
   const kosEd=d.querySelector('.se-lista button[title="Delete page"]');
   ok('editor stránky má koš',!!kosEd);
   global.ZAPSANO=[];kosEd&&kosEd.click();await new Promise(k=>setTimeout(k,300));
   ok('koš v editoru zavře editor a vrátí přehled stránek',!!d.querySelector('.pgs-ov')&&!d.querySelector('.se-lista'));
   const logo=d.querySelector('.pgs-ov .mym-wordmark-pub');logo&&logo.click();await new Promise(k=>setTimeout(k,150));}
  ok('bez chyb skriptu',r.errs.length===0||(console.log(r.errs),false));
  console.log('stránky me513: kontrol '+pocet+', nesedí '+zle);process.exit(zle?1:0);
})();
