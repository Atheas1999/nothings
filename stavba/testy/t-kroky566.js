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
  ['jazyk','security','core','emoji','components','gallery','zmeny','app'].forEach(n=>{const s=w.document.createElement('script');s.textContent=read(ME+'js/'+n+'.js');w.document.body.appendChild(s);});
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  global.OKNO=w;
  return new Promise(r=>setTimeout(()=>{const d=w.document;
    r({url,denik:w.NOTHINGS_DENIK,cards:d.querySelectorAll('.mym-card').length,neni:!!d.getElementById('denik-neni'),wordmark:(d.querySelector('.mym-wordmark,.mym-wordmark-pub')||{}).textContent,
       paths:[...new Set(paths)],errs:[...new Set(errs)].slice(0,8),title:(d.querySelector('.about-title')||{}).textContent,canEdit:!!d.querySelector('.mym-new'),ucet:(d.getElementById('nothings-ucet')||{textContent:''}).textContent.slice(0,28),footHref:(d.querySelector('#mym-footer-stranky a')||{}).href,href:w.location.href,footer:(d.getElementById('mym-footer')||{}).textContent});},900));
}



let zle=0,pocet=0;const ok=(p,c)=>{pocet++;if(!c)zle++;console.log((c?'ok    | ':'ROZBITO | ')+p);};
const w8=t=>new Promise(k=>setTimeout(k,t));
const zaznam=(id,o)=>({id,title:'',notes:'',tags:[],createdAt:Date.now()-1000,updatedAt:Date.now()-1000,deleted:false,...o});
(async()=>{
  // 1) owner, empty journal: four open steps instead of "No entries yet"
  global.STRANKY=[];global.META=null;global.ZAPSANO=[];
  let r=await run('https://mercatino.nothings.me/',{docs:[],authUid:'U1'});
  let d=global.OKNO.document;
  let pk=d.querySelector('.pk');
  ok('nový deník: majitel vidí první kroky',!!pk);
  ok('nadpis Welcome, mercatino.',pk&&d.querySelector('.pk-nadpis').textContent==='Welcome, mercatino.');
  const texty=pk?[...pk.querySelectorAll('.pk-text')].map(x=>x.textContent):[];
  ok('čtyři kroky ve správném pořadí (me640: příspěvek, citát, Log, Now; bez About)',texty.join('|')==='Add your first post|Add your quote at the top|Write the first line in your Log|Say what you are into now');
  ok('žádný krok není hotový a každý má tlačítko',pk&&pk.querySelectorAll('li.je-hotovo').length===0&&pk.querySelectorAll('.pk-akce').length===4);
  ok('místo prázdného „No entries yet“ jen kroky',!d.querySelector('.mym-empty'));
  // quote step opens Settings at the quote section
  [...d.querySelectorAll('.pk-akce')].find(b=>b.textContent==='Add quote').click();await w8(250);
  ok('Add quote otevře Nastavení s citátem',!!d.querySelector('.mym-prefs')&&!!d.getElementById('nastaveni-citat'));
  d.body.dispatchEvent(new d.defaultView.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await w8(120);
  ok('krok About už není (me640)',![...d.querySelectorAll('.pk-text')].some(b=>/About/.test(b.textContent)));
  // Now step creates a draft Now page and opens it
  global.ZAPSANO=[];
  [...d.querySelectorAll('.pk-akce')].find(b=>b.textContent==='Start').click();await w8(400);
  const zap=(global.ZAPSANO||[]).find(z=>/koncepty\//.test(z.p)&&z.d.now);
  ok('Start založí koncept stránky Now',!!zap&&zap.d.nazev==='Now');
  ok('a otevře ji na adrese /now',/\/now$/.test(global.OKNO.location.pathname));
  ok('bez chyb skriptu (1)',r.errs.length===0||(console.log(r.errs),false));

  // 2) Write opens the entry editor
  r=await run('https://mercatino.nothings.me/',{docs:[],authUid:'U1'});d=global.OKNO.document;
  [...d.querySelectorAll('.pk-akce')].find(b=>b.textContent==='Write').click();await w8(300);
  ok('Write otevře editor nového záznamu',!!d.querySelector('[contenteditable="true"]'));

  // 3) photo post + quote: two steps ticked, the others still open
  global.META={meta:true,credo:'Small things.',author:''};
  r=await run('https://mercatino.nothings.me/',{docs:[zaznam('a1',{notes:'<img src="https://x/y.jpg">'})],authUid:'U1'});d=global.OKNO.document;
  pk=d.querySelector('.pk');
  const hotove=pk?[...pk.querySelectorAll('li.je-hotovo .pk-text')].map(x=>x.textContent.replace(' (done)','')):[];
  ok('příspěvek a citát jsou odškrtnuté',hotove.join('|')==='Add your first post|Add your quote at the top');
  ok('hotový krok nemá tlačítko',pk&&pk.querySelectorAll('.pk-akce').length===2);
  ok('kroky jsou nad příspěvky a příspěvek se ukazuje',!!pk&&r.cards===1);
  // me640: Log with one line counts as done, Log button opens the existing Log
  global.PLNE=[/logy\/s7\/zapisy$/];
  global.STRANKY=[{id:'s7',nazev:'What changed',slug:'changes',html:'',log:{zalozky:['New'],uvod:''},vMenu:true,poradi:20,stav:'publikovano'}];
  r=await run('https://mercatino.nothings.me/',{docs:[zaznam('a1',{notes:'<img src="https://x/y.jpg">'})],authUid:'U1'});d=global.OKNO.document;await w8(200);
  const hot2=[...d.querySelectorAll('li.je-hotovo .pk-text')].map(x=>x.textContent.replace(' (done)',''));
  ok('Log s jedním zápisem je odškrtnutý',hot2.indexOf('Write the first line in your Log')!==-1);
  global.PLNE=[];
  r=await run('https://mercatino.nothings.me/',{docs:[zaznam('a1',{notes:'<img src="https://x/y.jpg">'})],authUid:'U1'});d=global.OKNO.document;await w8(200);
  ok('prázdný Log hotový není',![...d.querySelectorAll('li.je-hotovo .pk-text')].some(x=>/Log/.test(x.textContent)));
  [...d.querySelectorAll('.pk-akce')].find(b=>b.textContent==='Open').click();await w8(300);
  ok('Open otevře existující Log /changes',/\/changes$/.test(global.OKNO.location.pathname));
  global.STRANKY=[];
  r=await run('https://mercatino.nothings.me/',{docs:[zaznam('a1',{notes:'<img src="https://x/y.jpg">'})],authUid:'U1'});d=global.OKNO.document;pk=d.querySelector('.pk');
  // close: hidden and remembered
  d.querySelector('.pk-zavri').click();await w8(80);
  ok('× kroky schová',!d.querySelector('.pk'));
  ok('schování se pamatuje v prohlížeči',global.OKNO.localStorage.getItem('nothings-prvni-kroky-skryte:mercatino')==='1');
  r=await run('https://mercatino.nothings.me/',{docs:[],authUid:'U1',predtim:w=>w.localStorage.setItem('nothings-prvni-kroky-skryte:mercatino','1')});d=global.OKNO.document;
  ok('po schování se už neukážou, zůstane obyčejné „No entries yet“',!d.querySelector('.pk')&&/No entries yet/.test((d.querySelector('.mym-empty')||{}).textContent||''));

  // 4) everything done: nothing shown
  global.META={meta:true,credo:'Small things.',author:''};
  global.STRANKY=[{id:'s7',nazev:'Log',slug:'log',html:'',log:{zalozky:[],uvod:''},poradi:20,stav:'publikovano'},{id:'s8',nazev:'Now',slug:'now',html:'',now:{uvod:'',skupiny:['Reading'],log:''},poradi:21,stav:'koncept'}];
  global.PLNE=[/logy\/s7\/zapisy$/,/nyni\/s8\/radky$/];
  r=await run('https://mercatino.nothings.me/',{docs:[zaznam('a1',{notes:'<img src="https://x/y.jpg">'}),zaznam('a2',{title:'Hello'})],authUid:'U1'});d=global.OKNO.document;
  await w8(200);
  ok('vše hotové: kroky zmizí',!d.querySelector('.pk')&&r.cards===2);
  global.PLNE=[];

  // 4b) phone in the browser: sixth step, Add starts the home-screen install
  global.META=null;global.STRANKY=[];
  r=await run('https://mercatino.nothings.me/',{docs:[],authUid:'U1',predtim:w=>{w.__spusteno=0;w.nothingsInstalace={dostupna:()=>true,spust:()=>{w.__spusteno++;}};}});d=global.OKNO.document;
  const t6=[...d.querySelectorAll('.pk-text')].map(x=>x.textContent);
  ok('na telefonu je pátý krok s plochou',t6.length===5&&t6[4]==='Put your journal on your home screen');
  [...d.querySelectorAll('.pk-akce')].find(b=>b.textContent==='Add').click();await w8(50);
  ok('Add spustí přidání na plochu',global.OKNO.__spusteno===1);
  global.OKNO.dispatchEvent(new global.OKNO.Event('appinstalled'));await w8(80);
  ok('po instalaci se krok odškrtne',[...d.querySelectorAll('li.je-hotovo .pk-text')].some(x=>/home screen/.test(x.textContent)));

  // 5) a journal with more than 3 posts (an existing journal) never shows them
  global.STRANKY=[];global.META=null;
  r=await run('https://mercatino.nothings.me/',{docs:[1,2,3,4].map(i=>zaznam('b'+i,{title:'Post '+i})),authUid:'U1'});d=global.OKNO.document;
  ok('deník se 4 příspěvky kroky neukazuje',!d.querySelector('.pk'));

  // 6) visitor of an empty journal
  r=await run('https://mercatino.nothings.me/',{docs:[]});d=global.OKNO.document;
  ok('návštěvník kroky nevidí',!d.querySelector('.pk'));
  const pr=d.querySelector('.mym-empty');
  ok('návštěvník vidí „Just getting started.“ a „Come back soon.“',!!pr&&/Just getting started\./.test(pr.textContent)&&/Come back soon\./.test(pr.textContent)&&!/button above/.test(pr.textContent));
  ok('bez chyb skriptu (6)',r.errs.length===0||(console.log(r.errs),false));
  console.log('první kroky me566: kontrol '+pocet+', nesedí '+zle);process.exit(zle?1:0);
})();
