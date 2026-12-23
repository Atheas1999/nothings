// me755: the neighbours from the menu at the bottom of every page that is in the menu. The harness is the one of t-me749.js.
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
    onSnapshot(a,b){const cb=typeof a==='function'?a:b;paths.push(p+' onSnapshot');setTimeout(()=>{try{cb(snapOf(/galerie-v2$/.test(p)?docs:(/\/stranky$/.test(p)?(global.STRANKY||[]):(/\/stranky-koncepty$/.test(p)?(global.KONCEPTY||[]):(/\/logy\/[^/]+\/zapisy$/.test(p)?(global.LOGY||[]):(/\/nyni\/[^/]+\/radky$/.test(p)?(global.NYNI||[]):(/\/odkazy\/[^/]+\/radky$/.test(p)?(global.ODKAZY||[]):[])))))))}catch(e){errs.push('snapcb '+e.message)}},5);return ()=>{}},
    get(){paths.push(p+' get');return Promise.resolve(snapOf(/\/logy\/[^/]+\/zapisy$/.test(p)?(global.LOGY||[]):(/\/nyni\/[^/]+\/radky$/.test(p)?(global.NYNI||[]):(/\/odkazy\/[^/]+\/radky$/.test(p)?(global.ODKAZY||[]):[]))))},
    doc(id){return mkDoc(p+'/'+id)},add(){return Promise.resolve({id:'x'})}};return q};
  const mkDoc=p=>({path:p,_p:p,get(){paths.push(p+' docget');return Promise.resolve(p==='denik/'+w.NOTHINGS_DENIK?{exists,data:()=>({uid:'U1',createdAt:Date.now()-(process.env.STARY?40:1)*86400000})}:{exists:false,data:()=>undefined})},
    onSnapshot(cb){paths.push(p+' doc.onSnapshot');setTimeout(()=>{try{const M=/galerie-v2\/meta$/.test(p)&&global.META;cb({exists:!!M,id:p.split('/').pop(),data:()=>M||undefined,metadata:{hasPendingWrites:false}})}catch(e){errs.push('docsnap '+e.message)}},5);return ()=>{}},
    set(d){paths.push(p+' SET');global.ZAPSANO=(global.ZAPSANO||[]).concat([{p,d}]);return Promise.resolve()},update(d){paths.push(p+' UPDATE');global.UPRAVENO=(global.UPRAVENO||[]).concat([{p,d}]);return Promise.resolve()},delete(){paths.push(p+' DELETE');global.SMAZANO=(global.SMAZANO||[]).concat([p]);return Promise.resolve()},collection(c){return mkQuery(p+'/'+c)}});
  const fsObj={collection:mkQuery,doc:mkDoc,runTransaction:f=>Promise.resolve(f({get:r=>r.get(),set:(r,d,o)=>{r.set(d,o)},update(){},delete(){}})),batch:()=>({set(){},delete(r){global.SMAZANO=(global.SMAZANO||[]).concat([r.path])},update(r,d){global.UPRAVENO=(global.UPRAVENO||[]).concat([{p:r.path,d}])},commit:()=>Promise.resolve()}),enablePersistence:()=>Promise.resolve(),settings(){}};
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
const p2=n=>String(n).padStart(2,'0');
const den=d=>{const x=new Date();x.setHours(12,0,0,0);x.setDate(x.getDate()-d);return x.getFullYear()+'-'+p2(x.getMonth()+1)+'-'+p2(x.getDate());};
const dnes=den(0);
const nastav=(el,v)=>{const W=global.OKNO;const proto=el.tagName==='TEXTAREA'?W.HTMLTextAreaElement.prototype:(el.tagName==='SELECT'?W.HTMLSelectElement.prototype:W.HTMLInputElement.prototype);Object.getOwnPropertyDescriptor(proto,'value').set.call(el,v);el.dispatchEvent(new W.Event('input',{bubbles:true}));el.dispatchEvent(new W.Event('change',{bubbles:true}));};
const tlac=(koren,re)=>[...koren.querySelectorAll('button')].find(b=>re.test(b.textContent));
(async()=>{
  global.LOGY=[];global.NYNI=[];global.ODKAZY=[];global.KONCEPTY=[];global.META=null;global.ZAPSANO=[];
  const S=(id,nazev,slug,poradi,x)=>Object.assign({id,nazev,slug,html:'',vMenu:true,poradi,createdAt:1,updatedAt:1},x);
  const VSE=()=>[S('m','Me','me',10,{me:{text:'Hi',foto:'',skryt:[]}}),S('n','Now','now',20,{now:{uvod:'Winter.',skupiny:['Reading'],log:'l'}}),
    S('w','My shop','shop',25,{odkaz:'https://example.com'}),S('l','Notes','notes',30,{log:{zalozky:['Films'],uvod:''}}),
    S('a','Simon','simon',40,{html:'<p>Text.</p>'}),S('k','Links','links',50,{links:{uvod:'Good ones.',skupiny:['Blogs'],log:''},vMenu:false,vPaticce:true})];
  const dole=async(cesta,opt)=>{const r=await run('https://mercatino.nothings.me'+cesta,Object.assign({docs:[]},opt));await w8(200);const d=global.OKNO.document;if(r.errs.length)console.log(r.errs);return {d,r,t:[...d.querySelectorAll('.ss-pata a')].map(a=>a.textContent).join('|')};};
  global.STRANKY=VSE();let x=await dole('/me');
  ok('the first page has only the next one',x.t==='Now →'&&!x.r.errs.length);
  x=await dole('/now');
  ok('Now: the one before and the next one; a link to another website is skipped',x.t==='← Me|Notes →');
  ok('real addresses with rel prev and next',[...x.d.querySelectorAll('.ss-pata a')].map(a=>a.getAttribute('href')+a.rel).join()==='/meprev,/notesnext');
  x.d.querySelector('.ss-next').click();await w8(250);
  ok('a click opens the neighbour inside the journal',!!x.d.querySelector('.lg-stranka')&&global.OKNO.location.pathname==='/notes');
  ok('the Log has its own neighbours',[...x.d.querySelectorAll('.ss-pata a')].map(a=>a.textContent).join('|')==='← Now|Simon →');
  x=await dole('/simon');ok('an ordinary page, the last in the menu',x.t==='← Notes');
  x=await dole('/links');ok('a page outside the menu has nothing at the bottom',!!x.d.querySelector('.ln-stranka')&&!x.d.querySelector('.ss-pata'));
  global.STRANKY=VSE().map(s=>s.id==='l'?Object.assign(s,{poradi:5}):s);x=await dole('/now');
  ok('the order follows the menu',x.t==='← Me|Simon →');
  global.STRANKY=[VSE()[1]];x=await dole('/now');ok('one page in the menu: no row at all',!!x.d.querySelector('.nw-stranka')&&!x.d.querySelector('.ss-pata'));
  global.STRANKY=VSE();x=await dole('/now',{authUid:'U1'});
  ok('the owner sees the same row under the Log choice, samples and Guide are not neighbours',x.t==='← Me|Notes →'&&!!x.d.querySelector('.nw-log-volba + .ss-pata'));
  const co=x.d.querySelector('.nw-log-volba .nw-co-je');
  ok('only the owner has What is a now page?, and it opens the guide in the journal',!!co&&co.textContent==='What is a now page?'&&co.getAttribute('href')==='/guide/now');
  co.click();await w8(250);ok('the guide opens on Now',global.OKNO.location.pathname==='/guide/now');
  global.META={pruvodce:{vypnuto:true}};x=await dole('/now',{authUid:'U1'});const c2=x.d.querySelector('.nw-co-je');
  ok('with the guide hidden it leads to Features in a new tab',!!c2&&c2.href==='https://nothings.me/features/now'&&c2.target==='_blank');
  global.META=null;x=await dole('/now');ok('a visitor does not see it',!x.d.querySelector('.nw-co-je'));
  console.log('Sousedi me755: kontrol '+pocet+', nesedí '+zle);process.exit(zle?1:0);
})();
