/* me417: přihlášení v deníku bez zbytečných kroků.
   1) Vlastník: poprvé výběr účtu, potom Google dostane jeho e-mail jako nápovědu (login_hint).
   2) Zařízení správce, teď odhlášené: knihovna přihlašování se načte dopředu, bez kliknutí.
      Návštěvník (Přihlásit nevidí) ji nenačítá.
   3) Zámek se čte souběžně se stavem účtu, ne až po něm. */
const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');
const ME=(process.env.ME_DIR||'/home/claude/me')+'/';
let html=fs.readFileSync(ME+'app.html','utf8').replace(/<script[^>]*\ssrc=[^>]*>\s*<\/script>/g,'').replace(/<link[^>]*>/g,'');
const read=f=>fs.readFileSync(f,'utf8');
const libs=[read('node_modules/react/umd/react.production.min.js'),read('node_modules/react-dom/umd/react-dom.production.min.js'),read('node_modules/dompurify/dist/purify.min.js')];
const ZAMEK={sul:'c29sMTIzNDU2Nzg5MDEyMw==',hash:'aGFzaA==',it:150000,od:1};
const STARY=new Date(Date.now()-3600*1000).toUTCString(); // Google vrací starý čas přihlášení
let chyb=0;const ok=(co,p,n)=>{if(!p)chyb++;console.log((p?'OK   ':'FAIL ')+co+(p?'':' | '+(n||'')));};
function app({prihlasen,byl=true,ukaz=false,authHned=true,predplatneMs=0,email=''}){
  const log=[];
  const errs=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Not implemented/.test(e.message))errs.push(e.message.slice(0,160))});
  const dom=new JSDOM(html,{url:'https://nothings.me/zoli',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc});const w=dom.window;
  w.matchMedia=w.matchMedia||(()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}}));
  w.scrollTo=()=>{};w.IntersectionObserver=class{observe(){}disconnect(){}unobserve(){}};w.ResizeObserver=class{observe(){}disconnect(){}unobserve(){}};
  const snapOf=a=>({metadata:{hasPendingWrites:false,fromCache:false},size:a.length,empty:!a.length,docs:[],forEach(){},docChanges(){return []}});
  const mkQuery=p=>{const q={where(){return q},orderBy(){return q},limit(){return q},onSnapshot(a,b){const cb=typeof a==='function'?a:b;setTimeout(()=>cb(snapOf([])),5);return ()=>{}},get(){return Promise.resolve(snapOf([]))},doc(id){return mkDoc(p+'/'+id)},add(){return Promise.resolve({id:'x'})}};return q};
  const mkDoc=p=>({path:p,get(){
      log.push('get '+p);
      if(p.indexOf('predplatne/')===0)return new Promise(r=>setTimeout(()=>{log.push('hotovo '+p);r({exists:false,data:()=>undefined})},predplatneMs));
      if(p==='denik/'+w.NOTHINGS_DENIK)return Promise.resolve({exists:true,data:()=>({uid:'U1',createdAt:Date.now()-86400000})});
      if(p==='zamky/U1')return Promise.resolve({exists:true,data:()=>({...ZAMEK})});
      return Promise.resolve({exists:false,data:()=>undefined});},
    onSnapshot(cb){setTimeout(()=>cb({exists:false,id:p.split('/').pop(),data:()=>undefined,metadata:{hasPendingWrites:false}}),5);return ()=>{}},
    set(){return Promise.resolve()},update(){return Promise.resolve()},delete(){return Promise.resolve()},collection(c){return mkQuery(p+'/'+c)}});
  const fsObj={collection:mkQuery,doc:mkDoc,runTransaction:f=>Promise.resolve(f({get:r=>r.get(),set(){},update(){},delete(){}})),batch:()=>({set(){},delete(){},update(){},commit:()=>Promise.resolve()}),enablePersistence:()=>Promise.resolve(),settings(){}};
  w.firebase={apps:[],initializeApp(){},firestore:Object.assign(()=>fsObj,{FieldValue:{serverTimestamp:()=>0,delete:()=>0}})};
  if(byl)w.localStorage.setItem('nothings-byl-prihlasen','1');
  if(ukaz)w.localStorage.setItem('nothings-ukaz-prihlaseni','1');
  if(email)w.localStorage.setItem('nothings-vlastnik-ucet:zoli',email);
  const posl=[];const uz={uid:'U1',email:'x@example.com',metadata:{lastSignInTime:STARY}};
  const au={currentUser:prihlasen?uz:null,onAuthStateChanged(cb){posl.push(cb);setTimeout(()=>cb(au.currentUser),10);return ()=>{}},
    signInWithPopup(pr){log.push('popup '+JSON.stringify(pr&&pr.p||null));au.currentUser=uz;setTimeout(()=>posl.forEach(f=>f(uz)),10);return Promise.resolve({user:uz})},
    signOut(){au.currentUser=null;setTimeout(()=>posl.forEach(f=>f(null)),10);return Promise.resolve()}};
  const authObj=Object.assign(()=>au,{GoogleAuthProvider:function(){this.p=null;this.setCustomParameters=function(x){this.p=x;};}});
  if(authHned)w.firebase.auth=authObj;
  // knihovna přihlašování přichází až jako <script src>: zachytíme ji a „stáhneme“
  const puvodni=w.document.head.appendChild.bind(w.document.head);
  w.document.head.appendChild=el=>{if(el&&el.tagName==='SCRIPT'&&/firebase-auth-compat/.test(el.src||'')){log.push('auth-skript');setTimeout(()=>{w.firebase.auth=authObj;el.onload&&el.onload();},20);return el;}return puvodni(el);};
  const ev=(c,n)=>{try{w.eval(c)}catch(e){errs.push('EVAL '+n+': '+e.message)}};
  ev(read(ME+'js/denik.js'),'denik');libs.forEach((l,i)=>ev(l,'lib'+i));
  ev(read(ME+'js/config.js'),'config');
  // kopie otisku v zařízení, jako by zámek už jednou naskočil
  w.localStorage.setItem('nothings-zamek-ucet:U1',JSON.stringify(ZAMEK));
  ['jazyk','security','core','zamek','emoji','components','gallery','zmeny','odkazy','app'].forEach(n=>{const s=w.document.createElement('script');s.textContent=read(ME+'js/'+n+'.js');w.document.body.appendChild(s);});
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  return {w,au,errs,log};
}
const cekej=ms=>new Promise(r=>setTimeout(r,ms));
const klikniSignIn=w=>{const b=[...w.document.querySelectorAll('button,a')].find(x=>/^\s*Sign in\s*$/.test(x.textContent));if(b)b.click();return !!b;};
(async()=>{
  // 1) nápověda účtu
  let {w,au,errs,log}=app({prihlasen:false});await cekej(500);
  ok('je vidět Sign in',klikniSignIn(w));await cekej(500);
  ok('poprvé výběr účtu',log.includes('popup {"prompt":"select_account"}'),log.filter(x=>/popup/.test(x)).join(' '));
  ok('vlastník se zapamatoval',w.localStorage.getItem('nothings-vlastnik-ucet:zoli')==='x@example.com');
  w.document.querySelector('.nz-prohlizet')&&w.document.querySelector('.nz-prohlizet').click();await cekej(200);
  au.signOut();await cekej(300);klikniSignIn(w);await cekej(500);
  ok('podruhé login_hint, bez vynuceného výběru',log.includes('popup {"login_hint":"x@example.com"}'),log.filter(x=>/popup/.test(x)).join(' '));
  ok('bez chyb aplikace (1)',!errs.filter(e=>!/Not implemented|navigation/i.test(e)).length,errs.join(' / '));
  w.close();
  // 2) přednačtení knihovny
  ({w,au,errs,log}=app({prihlasen:false,byl:false,ukaz:true,authHned:false}));await cekej(2000);
  ok('zařízení správce: knihovna se načte sama dopředu',log.includes('auth-skript'),log.join(' '));
  ok('bez chyb aplikace (2)',!errs.filter(e=>!/Not implemented|navigation/i.test(e)).length,errs.join(' / '));
  w.close();
  ({w,au,errs,log}=app({prihlasen:false,byl:false,ukaz:false,authHned:false}));await cekej(2000);
  ok('návštěvník: knihovnu nenačítá',!log.includes('auth-skript'),log.join(' '));
  w.close();
  // 3) zámek souběžně se stavem účtu
  ({w,au,errs,log}=app({prihlasen:true,predplatneMs:300}));await cekej(900);
  const iZ=log.indexOf('get zamky/U1'),iH=log.indexOf('hotovo predplatne/zoli');
  ok('zámek se čte dřív, než doběhne stav účtu',iZ>=0&&iH>=0&&iZ<iH,log.join(' '));
  ok('zámek se čte jen jednou',log.filter(x=>x==='get zamky/U1').length===1,log.join(' '));
  ok('bez chyb aplikace (3)',!errs.filter(e=>!/Not implemented|navigation/i.test(e)).length,errs.join(' / '));
  w.close();
  console.log('přihlášení me417: nesedí '+chyb);
  process.exit(chyb?1:0);
})();
