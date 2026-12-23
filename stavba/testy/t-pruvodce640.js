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
  w.fetch=u=>/features-[a-z]+\.html/.test(u)?Promise.resolve({ok:true,status:200,text:()=>Promise.resolve(fs.readFileSync(ME+u.split('?')[0].replace(/^https?:\/\/[^/]+/,'').replace(/^\//,''),'utf8'))}):/dobra/.test(u)?Promise.resolve({ok:true,blob:()=>Promise.resolve({arrayBuffer:()=>Promise.resolve(new Uint8Array([255,216,255,1,2,3]).buffer)})}):Promise.reject(new TypeError('Failed to fetch'));
  w.matchMedia=(q=>({matches:!!(global.MOBIL&&/max-width/.test(String(q))),addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}}));
  w.scrollTo=()=>{};w.IntersectionObserver=class{observe(){}disconnect(){}unobserve(){}};w.ResizeObserver=class{observe(){}disconnect(){}unobserve(){}};
  const paths=[];
  const snapOf=(arr)=>({metadata:{hasPendingWrites:false,fromCache:false},size:arr.length,empty:!arr.length,docs:arr.map(d=>({id:d.id,exists:true,data:()=>({...d})})),forEach(f){this.docs.forEach(f)},docChanges(){return []}});
  const mkQuery=(p,desc)=>{const q={_p:p,where(...a){paths.push(p+' where '+a.join(''));return q},orderBy(){return q},limit(){return q},
    onSnapshot(a,b){const cb=typeof a==='function'?a:b;paths.push(p+' onSnapshot');setTimeout(()=>{try{cb(snapOf(/galerie-v2$/.test(p)?docs:(/\/stranky$/.test(p)?(global.STRANKY||[]):[])))}catch(e){errs.push('snapcb '+e.message)}},5);return ()=>{}},
    get(){paths.push(p+' get');return Promise.resolve(snapOf((global.PLNE||[]).some(r=>r.test(p))?[{id:'r1',text:'x'}]:[]))},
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
const texty=d=>[...d.querySelectorAll('.mym-stranky-rada button, .mym-pagemenu-pop button, .jen-mobil')].map(b=>b.className+':'+b.textContent);
(async()=>{
  // 1) majitel nového deníku: v menu ukázky Now, Log a Guide
  global.STRANKY=[];global.META=null;global.PLNE=[];
  let r=await run('https://mercatino.nothings.me/',{docs:[],authUid:'U1'});let d=global.OKNO.document;
  let html=d.body.innerHTML;
  ok('majitel: ukázka Now v menu',/je-ukazka[^>]*>Now</.test(html));
  ok('majitel: ukázka Log v menu',/je-ukazka[^>]*>Log</.test(html));
  ok('majitel: Guide v menu',/je-pruvodce[^>]*>Guide</.test(html));
  ok('bez chyb (1)',r.errs.length===0||(console.log(r.errs),false));
  // 2) návštěvník nic z toho nevidí
  r=await run('https://mercatino.nothings.me/',{docs:[]});d=global.OKNO.document;html=d.body.innerHTML;
  ok('návštěvník: žádné ukázky ani Guide',!d.querySelector('button.je-ukazka, button.je-pruvodce'));
  // 3) deník po prvních krocích (víc než 3 příspěvky): me664 ukázky zůstávají, dokud Log a Now nejsou; Guide ano
  r=await run('https://mercatino.nothings.me/',{docs:[1,2,3,4].map(i=>({id:'b'+i,title:'P'+i,notes:'',tags:[],createdAt:Date.now(),updatedAt:Date.now(),deleted:false})),authUid:'U1'});d=global.OKNO.document;html=d.body.innerHTML;
  ok('starší deník bez Logu a Now: ukázky zůstávají (me664)',d.querySelectorAll('button.je-ukazka').length>=2);
  ok('starší deník: Guide zůstává',/je-pruvodce[^>]*>Guide</.test(html));
  // 4) stránka průvodce /guide/pages
  r=await run('https://mercatino.nothings.me/guide/pages',{docs:[],authUid:'U1'});await w8(400);d=global.OKNO.document;
  const pv=d.querySelector('.pv-stranka');
  ok('průvodce se otevře na /guide/pages',!!pv);
  const tab=pv&&[...pv.querySelectorAll('.pv-temata button')].map(b=>b.textContent);
  ok('devět témat Posts, Collections, Backlinks, Pages, Settings, Log, Now, Links, Me (me785)',tab&&tab.join('|')==='Posts|Collections|Backlinks|Pages|Settings|Log|Now|Links|Me');
  ok('zapnuté téma Pages',pv&&pv.querySelector('.pv-temata button.on').textContent==='Pages');
  const sr=d.querySelector('.pv-obsah')&&d.querySelector('.pv-obsah').shadowRoot;
  ok('obsah ze stránky Features (The editor)',!!sr&&/The editor/.test(sr.textContent));
  ok('bez odkazu zpět na všechny Features',!!sr&&!sr.querySelector('.r-zpet'));
  ok('viděné téma se zapamatuje',/"pages":"2026-/.test(global.OKNO.localStorage.getItem('nothings-pruvodce-mercatino')||''));
  // 5) schovat průvodce
  [...d.querySelectorAll('.pv-pata button')][0].click();await w8(300);
  ok('Schovat: Guide zmizí z menu',!d.querySelector('button.je-pruvodce'));
  ok('Schovat: zapamatováno',/"vypnuto":true/.test(global.OKNO.localStorage.getItem('nothings-pruvodce-mercatino')||''));
  ok('Schovat: zapsáno do meta',(global.ZAPSANO||[]).some(z=>/galerie-v2\/meta$/.test(z.p)&&z.d.pruvodce&&z.d.pruvodce.vypnuto===true));
  // 6) návštěvník na /guide průvodce nevidí
  r=await run('https://mercatino.nothings.me/guide/posts',{docs:[]});d=global.OKNO.document;
  ok('návštěvník na /guide: žádný průvodce',!d.querySelector('.pv-stranka'));
  // 7) štítek updated u tématu viděného ve starší verzi
  r=await run('https://mercatino.nothings.me/',{docs:[],authUid:'U1',predtim:w=>w.localStorage.setItem('nothings-pruvodce-mercatino',JSON.stringify({posts:'2026-01-01'}))});d=global.OKNO.document;
  ok('me679: u Guide v menu malá tečka místo slova updated',/je-pruvodce[^>]*>Guide<span class="mym-menu-novinka je-tecka" title="updated" role="img" aria-label="updated"><\/span>/.test(d.body.innerHTML));
  console.log('t-pruvodce640: pokusů '+pocet+', nesedí '+zle);process.exit(zle?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
