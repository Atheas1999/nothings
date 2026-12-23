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
  ['jazyk','security','core','emoji','components','gallery','zmeny','odkazy','app'].forEach(n=>{const s=w.document.createElement('script');s.textContent=read(ME+'js/'+n+'.js');w.document.body.appendChild(s);});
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
  // me780: no ticking; Me, Now and Log as links, a place with something in it leaves the list, Hide is kept with the journal
  const mista=()=>[...global.OKNO.document.querySelectorAll('.pk-misto')].map(x=>x.textContent).join('|');
  const tl=t=>[...global.OKNO.document.querySelectorAll('.pk-misto')].find(b=>b.textContent===t);
  global.STRANKY=[];global.META=null;global.ZAPSANO=[];
  let r=await run('https://mercatino.nothings.me/',{docs:[],authUid:'U1'});
  let d=global.OKNO.document;
  ok('nový deník: majitel vidí uvítání',!!d.querySelector('.pk')&&d.querySelector('.pk-nadpis').textContent==='Welcome, mercatino.');
  ok('tři místa ve správném pořadí',mista()==='Me|Now|Log');
  ok('každé má jednu větu',[...d.querySelectorAll('.pk-seznam p')].map(x=>x.textContent).join('|')==='A photo and a few words about who you are.|What you are into these days.|One short line about your day, then another.');
  ok('nic se neodškrtává',!d.querySelector('.pk svg'));
  ok('ukázky příspěvků pod uvítáním, bez „No entries yet“',!!d.querySelector('.uk-zed')&&d.querySelector('.uk-popis').textContent==='how it can look'&&!d.querySelector('.mym-empty'));
  tl('Me').click();await w8(400);
  let zap=(global.ZAPSANO||[]).find(z=>/koncepty\//.test(z.p)&&z.d.me);
  ok('Me založí koncept a otevře /me',!!zap&&/\/me$/.test(global.OKNO.location.pathname));
  ok('bez chyb skriptu (1)',r.errs.length===0||(console.log(r.errs),false));

  global.ZAPSANO=[];
  r=await run('https://mercatino.nothings.me/',{docs:[],authUid:'U1'});
  tl('Now').click();await w8(400);
  zap=(global.ZAPSANO||[]).find(z=>/koncepty\//.test(z.p)&&z.d.now);
  ok('Now založí koncept a otevře /now',!!zap&&zap.d.nazev==='Now'&&/\/now$/.test(global.OKNO.location.pathname));

  // a renamed Log keeps its name and opens where it is
  global.STRANKY=[{id:'s7',nazev:'Notes',slug:'notes',html:'',log:{zalozky:[],uvod:''},vMenu:true,poradi:20,stav:'publikovano'}];
  r=await run('https://mercatino.nothings.me/',{docs:[zaznam('a1',{title:'Hi'})],authUid:'U1'});await w8(200);d=global.OKNO.document;
  ok('přejmenovaný Log má v seznamu svůj název',mista()==='Me|Now|Notes');
  ok('po prvním příspěvku uvítání zůstává, ukázky ne',!!d.querySelector('.pk')&&!d.querySelector('.uk-zed')&&r.cards===1);
  tl('Notes').click();await w8(300);
  ok('a otevře se na své adrese',/\/notes$/.test(global.OKNO.location.pathname));

  // done places leave
  global.PLNE=[/logy\/s7\/zapisy$/];
  r=await run('https://mercatino.nothings.me/',{docs:[],authUid:'U1'});await w8(200);
  ok('Log se zápisem v seznamu není',mista()==='Me|Now');
  const me=o=>({id:'s9',nazev:'Me',slug:'me',html:'',me:{text:'',foto:'',skryt:[],...o},poradi:22,stav:'publikovano'});
  const log=global.STRANKY[0];
  for (const [co,o,ceka] of [['prázdná Me v seznamu zůstává',{},'Me|Now'],['Me s textem ne',{text:'I like tea.'},'Now'],['Me jen s e-mailem ne',{email:'a@example.com'},'Now'],['Me jen s odkazem ne',{odkazy:[{nazev:'x',adresa:'https://example.com'}]},'Now']]) {
    global.STRANKY=[log,me(o)];
    r=await run('https://mercatino.nothings.me/',{docs:[],authUid:'U1'});await w8(200);
    ok(co,mista()===ceka);
  }
  global.STRANKY=[log,me({text:'I like tea.'}),{id:'s8',nazev:'Now',slug:'now',html:'',now:{uvod:'',skupiny:['Reading'],log:''},poradi:21,stav:'koncept'}];
  global.PLNE=[/logy\/s7\/zapisy$/,/nyni\/s8\/radky$/];
  r=await run('https://mercatino.nothings.me/',{docs:[zaznam('a1',{title:'Hi'})],authUid:'U1'});await w8(200);
  ok('vše hotové: uvítání zmizí',!global.OKNO.document.querySelector('.pk')&&r.cards===1);
  global.PLNE=[];global.STRANKY=[];

  // Hide: at once, with the samples, kept with the journal
  global.ZAPSANO=[];
  r=await run('https://mercatino.nothings.me/',{docs:[],authUid:'U1'});d=global.OKNO.document;
  d.querySelector('.pk-zavri').click();await w8(120);
  ok('Hide schová uvítání i ukázky',!d.querySelector('.pk')&&!d.querySelector('.uk-zed'));
  zap=(global.ZAPSANO||[]).find(z=>/galerie-v2\/meta$/.test(z.p)&&z.d.pruvodce);
  ok('Hide se uloží k deníku',!!zap&&zap.d.pruvodce.kroky===true);
  ok('a průvodce tím nevypne',!!zap&&zap.d.pruvodce.vypnuto!==true);
  global.META={meta:true,pruvodce:{kroky:true}};
  r=await run('https://mercatino.nothings.me/',{docs:[],authUid:'U1'});d=global.OKNO.document;
  ok('na jiném zařízení je schované taky',!d.querySelector('.pk')&&!d.querySelector('.uk-zed')&&/No entries yet/.test((d.querySelector('.mym-empty')||{}).textContent||''));
  global.META=null;
  r=await run('https://mercatino.nothings.me/',{docs:[],authUid:'U1',predtim:w=>w.localStorage.setItem('nothings-prvni-kroky-skryte:mercatino','1')});
  ok('starší schování v prohlížeči platí dál',!global.OKNO.document.querySelector('.pk'));

  // phone in the browser: the home screen is the fourth place
  r=await run('https://mercatino.nothings.me/',{docs:[],authUid:'U1',predtim:w=>{w.__spusteno=0;w.nothingsInstalace={dostupna:()=>true,spust:()=>{w.__spusteno++;}};}});
  ok('na telefonu je čtvrtá plocha',mista()==='Me|Now|Log|On your home screen');
  tl('On your home screen').click();await w8(50);
  ok('ťuknutí spustí přidání na plochu',global.OKNO.__spusteno===1);
  global.OKNO.dispatchEvent(new global.OKNO.Event('appinstalled'));await w8(80);
  ok('po instalaci plocha ze seznamu zmizí',mista()==='Me|Now|Log');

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
  console.log('uvítání me566 a me780: kontrol '+pocet+', nesedí '+zle);process.exit(zle?1:0);
})();
