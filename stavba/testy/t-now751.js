// me751: photos on Now (three, seven days, fading) and the question For now / Wall in the quick row. Harness of t-me750.js.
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
  ['jazyk','security','core','emoji','components','gallery','zmeny','odkazy','app'].forEach(n=>{const s=w.document.createElement('script');s.textContent=read(ME+'js/'+n+'.js').replace('const uploadImageGetUrl = (file','const uploadImageGetUrl = (f, ok, zle) => window.__nahraj(f, ok, zle); const __puvodni = (file');w.document.body.appendChild(s);});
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
const D=86400000,U=n=>'https://firebasestorage.googleapis.com/v0/b/x/o/u%2FU1%2F'+n+'.jpg?alt=media';
const F=(n,d)=>({url:U(n),kdy:Date.now()-d*D});
const NOWSTR=(fotky,x)=>Object.assign({id:'n1',nazev:'Now',slug:'now',html:'',vMenu:true,poradi:30,createdAt:1,updatedAt:1,now:Object.assign({uvod:'Hi.',skupiny:['Reading'],log:''},fotky?{fotky}:{})},x||{});
const posledni=()=>(global.ZAPSANO||[]).filter(z=>/stranky(-koncepty)?\/n1$/.test(z.p)).map(z=>z.d.now.fotky.map(f=>/%2F(\w+)\.jpg/.exec(f.url)[1]).join()).pop();
const bezMeta=()=>(global.ZAPSANO||[]).filter(z=>!/\/meta$/.test(z.p));
const soubor=(W,input)=>{const f=new W.File(['x'],'a.jpg',{type:'image/jpeg'});Object.defineProperty(input,'files',{value:[f],configurable:true});input.dispatchEvent(new W.Event('change',{bubbles:true}));};
const zed=async(stranky,koncepty)=>{global.STRANKY=stranky;global.KONCEPTY=koncepty||[];global.ZAPSANO=[];const r=await run('https://mercatino.nothings.me/',{docs:[{id:'a1',title:'Old',notes:'<div>x</div>',tags:[],createdAt:1,updatedAt:1,deleted:false}],authUid:'U1'});const W=global.OKNO;W.__nahraj=(f,o)=>setTimeout(()=>o(U('nova')),20);await w8(200);return {r,W,d:W.document};};
(async()=>{
  global.LOGY=[];global.NYNI=[{id:'r1',skupina:'Reading',text:'A book',od:dnes,poradi:10}];global.ODKAZY=[];global.KONCEPTY=[];global.META=null;
  // ---- visitor
  global.STRANKY=[NOWSTR([F('a',0),F('b',3),F('c',8)])];
  let r=await run('https://mercatino.nothings.me/now',{docs:[]});let W=global.OKNO,d=W.document;await w8(150);
  ok('visitor: no errors',r.errs.length===0);if(r.errs.length)console.log(r.errs);
  let k=[...d.querySelectorAll('.nf-kus')];
  ok('visitor: two photos, the one older than seven days is not there',k.length===2&&!/%2Fc\.jpg|%252Fc\.jpg/.test(d.querySelector('.nf-fotky').innerHTML));
  ok('visitor: ages today and 3 days ago, nothing else',k.map(x=>x.textContent).join('|')==='today|3 days ago');
  ok('visitor: the older photo is paler',k[0].style.getPropertyValue('--sila')==='1'&&k[1].style.getPropertyValue('--sila')==='0.84');
  ok('visitor: no cross, no plus, no file field',!d.querySelector('.nf-krizek,.nf-plus,.nf-nechat,.nf-fotky input'));
  const poradi=()=>[...d.querySelector('.zm-text').children].map(x=>x.matches('.nf-fotky')?'fotky':x.matches('.zm-uvod')?'uvod':x.matches('.f-sekce-vse')?'skupiny':'').filter(Boolean).join();
  ok('me752: photos right under the heading, then the sentence',poradi()==='fotky,uvod,skupiny');
  W.requestAnimationFrame=f=>setTimeout(f,0);
  d.querySelector('.me-fotka-ukaz').click();await w8(20);{const im=d.querySelector('.me-zavoj-fotka');Object.defineProperty(im,'naturalWidth',{value:800});Object.defineProperty(im,'naturalHeight',{value:1200});im.dispatchEvent(new W.Event('load'));}await w8(60);
  ok('visitor: a tap shows the whole photo over the white veil, as on Me (me756)',!!d.querySelector('.me-zavoj.je-velka')&&/w=1400&fit=inside/.test(d.querySelector('.me-zavoj-fotka').src));
  global.STRANKY=[NOWSTR([F('c',8)])];r=await run('https://mercatino.nothings.me/now',{docs:[]});d=global.OKNO.document;await w8(100);
  ok('visitor: only old photos = no row at all',!d.querySelector('.nf-fotky'));
  global.STRANKY=[NOWSTR()];r=await run('https://mercatino.nothings.me/now',{docs:[]});d=global.OKNO.document;await w8(100);
  ok('visitor: a page from before me751 works',!d.querySelector('.nf-fotky')&&r.errs.length===0);
  global.STRANKY=[NOWSTR([F('a',6),F('b',7)])];r=await run('https://mercatino.nothings.me/now',{docs:[]});d=global.OKNO.document;await w8(100);
  ok('visitor: day 6 is still there, day 7 is not',d.querySelectorAll('.nf-kus').length===1&&/6 days ago/.test(d.querySelector('.nf-kus').textContent));
  // ---- owner on Now
  const maj=async f=>{global.STRANKY=[NOWSTR(f)];global.ZAPSANO=[];const x=await run('https://mercatino.nothings.me/now',{docs:[],authUid:'U1'});W=global.OKNO;d=W.document;W.__nahraj=(f,o)=>setTimeout(()=>o(U('nova')),20);await w8(250);return x;};
  r=await maj([]);
  ok('me752: without photos the sentence comes first, + Photo under it',poradi()==='uvod,fotky,skupiny');
  ok('owner: without photos only a quiet + Photo',!!tlac(d,/^\+ Photo$/)&&!d.querySelector('.nf-rada'));
  soubor(W,d.querySelector('.nf-fotky input'));await w8(120);
  ok('owner: the picked photo is saved on Now',posledni()==='nova');
  ok('owner: 7 days on Now. Undo',/7 days on Now/.test(d.querySelector('.nf-hlaska').textContent));
  r=await maj([F('a',0),F('c',9)]);
  k=[...d.querySelectorAll('.nf-kus')];
  ok('owner: the old one is there pale, only for you, with Keep; the fresh one says 7 days left',k.length===3&&/only for you.*Keep/.test(k[1].textContent)&&k[1].classList.contains('je-stara')&&/7 days left/.test(k[0].textContent)&&!/Keep/.test(k[0].textContent));
  ok('owner: the dashed plus while there is room',!!d.querySelector('.nf-plus'));
  soubor(W,d.querySelector('.nf-fotky input'));await w8(120);
  ok('owner: with room nothing is replaced',posledni()==='nova,a,c');
  global.ZAPSANO=[];tlac(k[1],/Keep/).click();await w8(1100);
  ok('Keep: a draft post with the photo, and the photo leaves Now',(global.ZAPSANO||[]).some(z=>/galerie-v2-koncepty\//.test(z.p)&&z.d.cover===U('c'))&&posledni()==='a');
  r=await maj([F('a',0),F('b',8),F('c',9)]);
  ok('owner: three with an old one = + Photo under the row, no plus square',!d.querySelector('.nf-plus')&&!!tlac(d,/^\+ Photo$/));
  soubor(W,d.querySelector('.nf-fotky input'));await w8(120);
  ok('the new photo takes the place of the oldest faded one',posledni()==='nova,a,b');
  r=await maj([F('a',0),F('b',1),F('c',2)]);
  ok('me760: three fresh photos = + Photo under the row, no plus square',!d.querySelector('.nf-plus')&&/^\+ Photo$/.test(d.querySelector('.nf-fotky .nw-plus').textContent));
  soubor(W,d.querySelector('.nf-fotky input'));await w8(120);
  ok('me760: the new photo takes the place of the oldest fresh one',posledni()==='nova,a,b');
  tlac(d.querySelector('.nf-hlaska'),/Undo/).click();await w8(120);
  ok('me760: Undo brings the oldest back',posledni()==='a,b,c');
  r=await maj([F('a',0),F('b',1),F('c',2)]);
  d.querySelector('.nf-krizek').click();await w8(60);
  ok('the cross: Removed. Undo, nothing saved yet',/Removed\. Undo/.test(d.querySelector('.nf-kus').textContent)&&!posledni());
  tlac(d.querySelector('.nf-kus'),/Undo/).click();await w8(60);
  ok('Undo brings it back',d.querySelectorAll('.nf-krizek').length===3);
  d.querySelector('.nf-krizek').click();await w8(6400);
  ok('after six seconds it is gone',posledni()==='b,c');
  r=await maj([F('a',0)]);
  ok('saving the sentence keeps the photos (cistyNow)',W.eval('JSON.stringify(cistyNow({uvod:"x",skupiny:[],fotky:[{url:"https://a.cz/1.jpg",kdy:5},{url:"javascript:1",kdy:5},{url:"https://a.cz/2.jpg"},7]}).fotky)')==='[{"url":"https://a.cz/1.jpg","kdy":5}]');
  // ---- the quick row on the wall
  const vstup=x=>x.d.querySelectorAll('.cap input[type=file]')[1];
  let x=await zed([NOWSTR([])]);
  soubor(x.W,vstup(x));await w8(60);
  ok('wall: For now and Wall after picking a photo, nothing saved yet',[...x.d.querySelectorAll('.cap-volba .cap-kam')].map(b=>b.textContent).join()==='For now,Wall'&&!bezMeta().length);
  tlac(x.d,/^For now$/).click();await w8(150);
  ok('For now: saved on Now, no post, still on the wall',posledni()==='nova'&&!global.ZAPSANO.some(z=>/galerie-v2/.test(z.p)&&z.d.cover)&&/7 days on Now/.test(x.d.querySelector('.cap-volba').textContent)&&!!x.d.querySelector('.mym-card'));
  await w8(6200);ok('the row comes back by itself',!x.d.querySelector('.cap-volba')&&!!x.d.querySelector('.cap-input'));
  x=await zed([NOWSTR([])]);soubor(x.W,vstup(x));await w8(60);tlac(x.d,/^Wall$/).click();await w8(1100);
  ok('Wall: a draft post with the photo as before',global.ZAPSANO.some(z=>/galerie-v2-koncepty\//.test(z.p)&&z.d.cover===U('nova'))&&!posledni());
  x=await zed([NOWSTR([])]);soubor(x.W,vstup(x));await w8(60);x.d.querySelector('.cap-zrus').click();await w8(100);
  ok('the cross cancels, nothing is saved',!!x.d.querySelector('.cap-input')&&!bezMeta().length);
  x=await zed([NOWSTR([])]);x.W.__nahraj=(f,o,z)=>setTimeout(()=>z(new Error('no')),20);soubor(x.W,vstup(x));await w8(60);tlac(x.d,/^For now$/).click();await w8(150);
  ok('a failed upload brings the row back',!!x.d.querySelector('.cap-input')&&!posledni());
  for(const [co,s,c] of [['without Now',[],[]],['Now is a draft',[],[NOWSTR([])]]]){
    x=await zed(s,c);soubor(x.W,vstup(x));await w8(1100);
    ok(co+': no question, straight to the editor',!x.d.querySelector('.cap-volba')&&global.ZAPSANO.some(z=>/galerie-v2-koncepty\//.test(z.p)&&z.d.cover));
  }
  x=await zed([NOWSTR([F('a',0),F('b',1),F('c',2)])]);soubor(x.W,vstup(x));await w8(60);
  ok('me760: three fresh photos: the question is asked all the same',[...x.d.querySelectorAll('.cap-volba .cap-kam')].map(b=>b.textContent).join()==='For now,Wall'&&!bezMeta().length);
  x.d.querySelector('.cap-volba .cap-kam').click();await w8(150);
  ok('me760: the oldest one makes room',posledni()==='nova,a,b');
  tlac(x.d.querySelector('.cap-volba'),/Undo/).click();await w8(150);
  ok('me760: Undo in the row brings it back',posledni()==='a,b,c');
  x=await zed([NOWSTR([F('a',0),F('b',8),F('c',9)])]);soubor(x.W,vstup(x));await w8(60);
  ok('me760: a full Now with faded photos asks too',[...x.d.querySelectorAll('.cap-volba .cap-kam')].map(b=>b.textContent).join()==='For now,Wall');
  console.log('Now fotky me751: kontrol '+pocet+', nesedí '+zle);process.exit(zle?1:0);
})();
