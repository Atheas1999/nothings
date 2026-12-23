// me776: a photo in a post grows over the white veil. The harness is the one of t-me750.js.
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
  const FOTO='https://firebasestorage.googleapis.com/v0/b/x/o/u%2FU1%2Fa.jpg?alt=media';
  global.LOGY=[];global.NYNI=[];global.ODKAZY=[];global.KONCEPTY=[];global.META=null;global.ZAPSANO=[];
  global.STRANKY=[{id:'o1',nazev:'Shop',slug:'shop',html:'<p>Words</p><div><img src="'+FOTO+'"></div><div><a href="https://example.com/"><img src="'+FOTO+'&b=1"></a></div>',vMenu:true,poradi:30,createdAt:1,updatedAt:1}];
  const r=await run('https://mercatino.nothings.me/shop',{docs:[]});const W=global.OKNO,d=W.document;await w8(150);W.requestAnimationFrame=f=>setTimeout(f,0);
  ok('no errors',r.errs.length===0);if(r.errs.length)console.log(r.errs);
  const f=d.querySelector('.about-body img');const klik=e=>e.dispatchEvent(new W.MouseEvent('click',{bubbles:true,cancelable:true}));
  const nacti=(w,h)=>{const im=d.querySelector('.photo-lightbox img');Object.defineProperty(im,'naturalWidth',{value:w});Object.defineProperty(im,'naturalHeight',{value:h});im.dispatchEvent(new W.Event('load'));return im;};
  klik(f);await w8(20);let im=nacti(1200,800);await w8(60);
  ok('a tap on a photo of a page grows it over the white veil, in its own shape, without a cross',d.querySelector('.photo-lightbox.me-zavoj.je-velka')&&parseInt(im.style.width)===960&&parseInt(im.style.height)===640&&!d.querySelector('.photo-lightbox button'));
  let doslo=0;d.addEventListener('keydown',()=>doslo++);d.body.dispatchEvent(new W.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));await w8(300);
  ok('Esc takes it back and nothing under it hears that Esc',!d.querySelector('.photo-lightbox')&&doslo===0);
  klik(f);await w8(20);im=nacti(200,100);await w8(60);ok('a small picture grows by half at most',parseInt(im.style.width)===300);
  W.dispatchEvent(new W.Event('scroll'));await w8(300);ok('scrolling takes it back',!d.querySelector('.photo-lightbox'));
  klik(f);await w8(20);nacti(1200,800);await w8(60);klik(d.querySelector('.photo-lightbox'));await w8(300);ok('a tap takes it back',!d.querySelector('.photo-lightbox'));
  const a=d.querySelector('.about-body a img');a.addEventListener('click',e=>e.preventDefault());klik(a);await w8(20);ok('a linked picture keeps its link',!d.querySelector('.photo-lightbox'));
  ok('no black veil is left in the styles',!/rgba\(15,12,10,\.94\)/.test(read(ME+'app.html')));
  console.log('Fotka me776: kontrol '+pocet+', nesedí '+zle);process.exit(zle?1:0);
})();
