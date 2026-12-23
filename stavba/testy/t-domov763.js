// me763: a page as the journal's home, the wall on /wall. The harness is the one of t-me749.js.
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
(async()=>{
  global.LOGY=[];global.NYNI=[];global.ODKAZY=[];global.KONCEPTY=[];global.META=null;global.ZAPSANO=[];
  const S=(id,nazev,slug,poradi,x)=>Object.assign({id,nazev,slug,html:'',vMenu:true,poradi,createdAt:1,updatedAt:1},x);
  const VSE=(x)=>[S('m','Me','me',10,Object.assign({me:{text:'Hi there',foto:'',skryt:[]}},x)),S('n','Now','now',20,{now:{uvod:'Winter.',skupiny:['Reading'],log:''}}),
    S('l','Notes','notes',30,{log:{zalozky:['Films'],uvod:''}})];
  const DOCS=[1,2,3].map(i=>({id:'p'+i,date:'2026-12-0'+i,deleted:false,title:'Post '+i,notes:'<p>Text</p>',createdAt:1,updatedAt:1}));
  const MENU=d=>[...d.querySelectorAll('.mym-stranky-rada button')].map(b=>b.textContent.trim()+(b.classList.contains('je-aktivni')?'*':'')).join('|');
  const jdi=async(cesta,opt)=>{const r=await run('https://zoli.nothings.me'+cesta,Object.assign({docs:DOCS},opt));await w8(250);if(r.errs.length)console.log(r.errs);return {d:global.OKNO.document,r};};
  global.STRANKY=VSE({domov:true});
  let x=await jdi('/');
  ok('the address opens Me',!!x.d.querySelector('.me-stranka')&&!x.r.errs.length);
  ok('the address stays bare',global.OKNO.location.pathname==='/');
  ok('the menu has Wall right after Me, Me chosen',MENU(x.d)==='Me*|Wall|Now|Notes');
  ok('me765: Me leads on to the wall, as in the menu',[...x.d.querySelectorAll('.ss-pata a')].map(a=>a.textContent+a.getAttribute('href')).join('|')==='Wall →/wall');
  x.d.querySelector('.ss-next').click();await w8(250);
  ok('me765: the link opens the wall',global.OKNO.location.pathname==='/wall'&&x.d.querySelectorAll('.mym-card').length===3);
  x=await jdi('/wall');
  ok('/wall shows the wall',!x.d.querySelector('.me-stranka')&&x.d.querySelectorAll('.mym-card').length===3);
  ok('Wall chosen in the menu',MENU(x.d)==='Me|Wall*|Now|Notes');
  { const a=x.d.getElementById('mym-footer-autor'),t=x.d.getElementById('mym-footer').textContent.replace(/\s+/g,' ').trim();
    ok('me768: footer is © year zoli · RSS · Report · Sign in · nothings',/^(· )?© 20\d\d zoli · RSS · Report · (Sign in · )?nothings$/.test(t));
    ok('me768: the name leads to Me',a&&a.getAttribute('href')==='/me');
    a.click();await w8(250);ok('me768: tapping the name opens Me',global.OKNO.location.pathname==='/me'&&!!x.d.querySelector('.me-stranka')); }
  // me770: a post opened from the wall while Me is home (it used to throw the reader to Me)
  global.STRANKY=VSE({domov:true});
  const DOCS2=DOCS.map((e,i)=>i===2?Object.assign({},e,{slug:'third'}):e);
  const jeZed=()=>global.OKNO.location.pathname==='/wall'&&!global.OKNO.location.hash&&!x.d.querySelector('.me-stranka')&&x.d.querySelectorAll('.mym-card').length===3;
  const jePost=n=>!x.d.querySelector('.me-stranka')&&!x.d.querySelector('.mym-card')&&x.d.body.textContent.includes('Post '+n);
  const karta=n=>[...x.d.querySelectorAll('.mym-card')].find(k=>k.textContent.includes('Post '+n));
  const klik=async n=>{const k=karta(n);(k.matches('a,button')?k:k.querySelector('a,button,[role=button]')||k).click();await w8(350);};
  for(const [n,cil] of [[1,'/#journal/p1'],[3,'/third']]){
    x=await jdi('/wall',{docs:DOCS2});await klik(n);
    const l=global.OKNO.location;ok('me770: post '+n+' opens from the wall at '+cil,jePost(n)&&l.pathname+l.hash===cil);
    global.OKNO.history.back();await w8(350);ok('me770: Back from post '+n+' returns to the wall',jeZed());
    await klik(n);x.d.querySelector('.mym-wordmark-pub').click();await w8(350);
    ok('me770: closing post '+n+' returns to the wall',jeZed());
    x=await jdi(cil,{docs:DOCS2});ok('me770: a direct link to post '+n+' opens it',jePost(n));
  }
  // me771: the way back to the wall
  x=await jdi('/wall',{docs:DOCS2});await klik(1);
  ok('me771: an open post has the Wall link and the dot under Wall',(x.d.querySelector('.pd-zpet')||{textContent:''}).textContent.trim()==='Wall'&&MENU(x.d)==='Me|Wall*|Now|Notes');
  x.d.querySelector('.pd-wrap').click();await w8(300);ok('me771: a tap beside a post with words does nothing',jePost(1));
  x.d.querySelector('.pd-zpet').click();await w8(350);ok('me771: the link returns to the wall',jeZed());
  await klik(1);x.d.dispatchEvent(new global.OKNO.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await w8(350);ok('me771: Esc returns to the wall',jeZed());
  const FOTO=DOCS.map((e,i)=>i?e:Object.assign({},e,{title:'',notes:'',cover:'https://firebasestorage.googleapis.com/v0/b/x/o/a.jpg',ar:1.4}));
  x=await jdi('/#journal/p1',{docs:FOTO});const f0=x.d.querySelector('.pd-nahled');f0.click();await w8(200);
  ok('me771: a tap on the photo does not leave the post',!!x.d.querySelector('.pd-wrap'));
  x=await jdi('/#journal/p1',{docs:FOTO});x.d.querySelector('.pd-wrap').click();await w8(350);ok('me771: a tap beside a photo returns to the wall',jeZed());
  const esc=async()=>{x.d.dispatchEvent(new global.OKNO.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await w8(450);};
  x=await jdi('/wall',{docs:DOCS2,authUid:'U1'});await klik(1);
  ok('me770: the owner opens a post in the editor',!x.d.querySelector('.me-stranka')&&[...x.d.querySelectorAll('input')].some(i=>i.value==='Post 1')&&!x.r.errs.length);
  await esc();ok('me770: the owner closes it back to the wall',jeZed());
  await esc();ok('me770: Esc on the wall stays on the wall',jeZed());
  x=await jdi('/me');ok('/me still opens Me',!!x.d.querySelector('.me-stranka'));
  x=await jdi('/now');ok('me765: Now has the wall before it',[...x.d.querySelectorAll('.ss-pata a')].map(a=>a.textContent).join('|')==='← Wall|Notes →');
  global.STRANKY=VSE();x=await jdi('/');
  global.STRANKY=VSE().filter(p=>p.id!=='m');x=await jdi('/');
  ok('me768: without Me the name leads home',x.d.getElementById('mym-footer-autor').getAttribute('href')==='/');
  global.STRANKY=VSE();x=await jdi('/');
  ok('without a home the wall is at the address and Wall is not in the menu',x.d.querySelectorAll('.mym-card').length===3&&MENU(x.d)==='Me|Now|Notes');
  x=await jdi('/wall');ok('without a home /wall is nothing special',!x.d.querySelector('.me-stranka')&&!/Wall/.test(MENU(x.d)));
  global.STRANKY=[S('w','Shop','site-w',5,{odkaz:'https://example.com/',domov:true})].concat(VSE());x=await jdi('/');
  ok('a link to another site is never home',!x.d.querySelector('.me-stranka')&&x.d.querySelectorAll('.mym-card').length===3);
  global.STRANKY=VSE({vMenu:false,vPaticce:true,domov:true});x=await jdi('/');
  ok('a home outside the menu: Wall stands first',!!x.d.querySelector('.me-stranka')&&MENU(x.d)==='Wall|Now|Notes');
  // the owner: Edit pages, Make home on Now takes home from Me
  global.STRANKY=VSE({domov:true});global.ZAPSANO=[];x=await jdi('/',{authUid:'U1'});
  const W=global.OKNO;W.history.pushState(null,'','/');
  const otevri=async()=>{x.d.querySelector('.mym-mobile-menu-btn').click();await w8(150);const m=[...x.d.querySelectorAll('button')].find(b=>/^Edit pages/.test(b.textContent.trim()));m.click();await w8(300);};
  await otevri();
  const radek=n=>[...x.d.querySelectorAll('.pgs-radek')].find(r=>r.querySelector('.pgs-nazev-t').textContent===n);
  ok('Edit pages: Me says home with the bare address',!!radek('Me').querySelector('.pgs-znak.je-domov')&&radek('Me').querySelector('.pgs-adresa').textContent==='zoli.nothings.me');
  radek('Now').querySelector('.pgs-kde-tl').click();await w8(100);
  const volba=x.d.querySelector('.pgs-kde-volba.je-domov');
  ok('the menu of Now offers Make home',!!volba&&/Make home/.test(volba.textContent));
  volba.click();await w8(300);
  const zap=global.ZAPSANO.filter(z=>/\/stranky\//.test(z.p));
  const pro=id=>zap.filter(z=>z.p.endsWith('/'+id)).pop();
  ok('Now is saved as home',pro('n')&&pro('n').d.domov===true);
  ok('Me is saved without home',pro('m')&&!('domov' in pro('m').d));
  ok('nothing else is written',zap.every(z=>/\/(n|m)$/.test(z.p)));
  const app=fs.readFileSync(ME+'js/app.js','utf8');
  ok('me764: the address waits for the pages, so the wall does not flash before the home page',app.includes("|| (!slugCesty && !journalEdit && FIREBASE_ON && DENIK !== 'blog' && !strankyNacteno)"));
  console.log('Domov me763: kontrol '+pocet+', nesedí '+zle);process.exit(zle?1:0);
})();
