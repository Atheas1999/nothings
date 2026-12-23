/* me560: deník převezme přihlášení z nothings.me i custom tokenem (#nt=C.…) z funkce predani.
   Vlastník přihlašovaný e-mailem jde z Přihlásit na nothings.me/signin, ne do okna Googlu. */
const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');
const ME=(process.env.ME_DIR||process.argv[2])+'/';
let html=fs.readFileSync(ME+'app.html','utf8').replace(/<script[^>]*\ssrc=[^>]*>\s*<\/script>/g,'').replace(/<link[^>]*>/g,'');
const read=f=>fs.readFileSync(f,'utf8');
const libs=[read('node_modules/react/umd/react.production.min.js'),read('node_modules/react-dom/umd/react-dom.production.min.js'),read('node_modules/dompurify/dist/purify.min.js')];
let chyb=0;const ok=(co,p,n)=>{if(!p)chyb++;console.log((p?'ok    | ':'CHYBA | ')+co+(p?'':'   ['+(n||'')+']'));};
function app({hash='',referrer='',google=true,prihlasen=false,znacka=true,zpusob=''}){
  const errs=[],nav=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(/navigation/.test(e.message))nav.push(1);else if(!/Not implemented/.test(e.message))errs.push(e.message.slice(0,160))});
  const dom=new JSDOM(html,{url:'https://nothings.me/zoli'+hash,referrer:referrer||undefined,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc});const w=dom.window;
  w.matchMedia=w.matchMedia||(()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}}));
  w.scrollTo=()=>{};w.IntersectionObserver=class{observe(){}disconnect(){}unobserve(){}};w.ResizeObserver=class{observe(){}disconnect(){}unobserve(){}};
  const snapOf=a=>({metadata:{hasPendingWrites:false,fromCache:false},size:a.length,empty:!a.length,docs:[],forEach(){},docChanges(){return []}});
  const mkQuery=p=>{const q={where(){return q},orderBy(){return q},limit(){return q},onSnapshot(a,b){const cb=typeof a==='function'?a:b;setTimeout(()=>cb(snapOf([])),5);return ()=>{}},get(){return Promise.resolve(snapOf([]))},doc(id){return mkDoc(p+'/'+id)},add(){return Promise.resolve({id:'x'})}};return q};
  const mkDoc=p=>({path:p,get(){
      if(p==='denik/'+w.NOTHINGS_DENIK)return Promise.resolve({exists:true,data:()=>({uid:'U1',createdAt:Date.now()-86400000})});
      return Promise.resolve({exists:false,data:()=>undefined});},
    onSnapshot(cb){setTimeout(()=>cb({exists:false,id:p.split('/').pop(),data:()=>undefined,metadata:{hasPendingWrites:false}}),5);return ()=>{}},
    set(){return Promise.resolve()},update(){return Promise.resolve()},delete(){return Promise.resolve()},collection(c){return mkQuery(p+'/'+c)}});
  const fsObj={collection:mkQuery,doc:mkDoc,runTransaction:f=>Promise.resolve(f({get:r=>r.get(),set(){},update(){},delete(){}})),batch:()=>({set(){},delete(){},update(){},commit:()=>Promise.resolve()}),enablePersistence:()=>Promise.resolve(),settings(){}};
  w.firebase={apps:[],initializeApp(){},firestore:Object.assign(()=>fsObj,{FieldValue:{serverTimestamp:()=>0,delete:()=>0,increment:()=>0}})};
  if(znacka)w.localStorage.setItem('nothings-byl-prihlasen','1');
  if(zpusob)w.localStorage.setItem('nothings-vlastnik-zpusob:zoli',zpusob);
  const volani=[],posl=[];const uz={uid:'U1',email:'ja@example.com',providerData:[{providerId:google?'google.com':'password'}],metadata:{lastSignInTime:new Date().toUTCString()}};
  const prihlas=()=>{au.currentUser=uz;setTimeout(()=>posl.forEach(f=>f(uz)),10);return Promise.resolve({user:uz})};
  const au={currentUser:prihlasen?uz:null,onAuthStateChanged(cb){posl.push(cb);setTimeout(()=>cb(au.currentUser),10);return ()=>{}},
    signInWithPopup(){volani.push('popup');return prihlas()},
    signInWithCustomToken(t){volani.push('custom:'+t);return prihlas()},
    signInWithCredential(c){volani.push('cred:'+c);return prihlas()},
    signOut(){volani.push('signOut');au.currentUser=null;setTimeout(()=>posl.forEach(f=>f(null)),10);return Promise.resolve()}};
  w.firebase.auth=Object.assign(()=>au,{GoogleAuthProvider:Object.assign(function(){this.setCustomParameters=()=>{}},{credential:(i)=>'G:'+i})});
  const ev=(c,n)=>{try{w.eval(c)}catch(e){errs.push('EVAL '+n+': '+e.message)}};
  ev(read(ME+'js/denik.js'),'denik');libs.forEach((l,i)=>ev(l,'lib'+i));
  ev(read(ME+'js/config.js'),'config');
  ['jazyk','security','core','zamek','emoji','components','gallery','zmeny','odkazy','app'].forEach(n=>{const s=w.document.createElement('script');s.textContent=read(ME+'js/'+n+'.js');w.document.body.appendChild(s);});
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  return {w,au,errs,volani,nav};
}
const cekej=ms=>new Promise(r=>setTimeout(r,ms));
const vlastnik=w=>!!w.document.querySelector('.mym-new');
const klikniSignIn=w=>{const b=[...w.document.querySelectorAll('button,a')].find(x=>/^\s*Sign in\s*$/.test(x.textContent));if(b)b.click();return !!b;};
(async()=>{
  let t=app({hash:'#nt='+encodeURIComponent('C.CT123'),referrer:'https://nothings.me/signin',google:false});await cekej(700);
  ok('C. z nothings.me: přihlášení custom tokenem',t.volani.includes('custom:CT123'),t.volani.join(','));
  ok('C.: doklad hned smazaný z adresy',t.w.location.hash==='',t.w.location.href);
  ok('C.: vlastník může upravovat',vlastnik(t.w));
  ok('C.: zařízení si zapamatuje přihlašování e-mailem',t.w.localStorage.getItem('nothings-vlastnik-zpusob:zoli')==='email');
  ok('C.: bez chyb',!t.errs.length,t.errs.join(' / '));
  t.w.close();t=app({hash:'#nt='+encodeURIComponent('C.CT123'),referrer:'https://zlo.example/'});await cekej(500);
  ok('C. odjinud (cizí odkaz): nepřihlásí',!t.volani.some(v=>v.startsWith('custom'))&&t.w.location.hash==='',t.volani.join(','));
  t.w.close();t=app({hash:'#nt='+encodeURIComponent('C.CT123'),referrer:'https://mallory.nothings.me/'});await cekej(500);
  ok('C. z jiného deníku: nepřihlásí',!t.volani.some(v=>v.startsWith('custom')),t.volani.join(','));
  t.w.close();t=app({hash:'#nt='+encodeURIComponent('I.GOOG'),referrer:'https://nothings.me/signin'});await cekej(700);
  ok('I. (Google) dál funguje jako dřív',t.volani.includes('cred:G:GOOG')&&vlastnik(t.w),t.volani.join(','));
  ok('Google vlastník: zapamatováno google',t.w.localStorage.getItem('nothings-vlastnik-zpusob:zoli')==='google');
  t.w.close();t=app({hash:'#nt=C.',referrer:'https://nothings.me/signin'});await cekej(500);
  ok('prázdné C.: nic',!t.volani.length,t.volani.join(','));
  // Přihlásit v deníku
  t.w.close();t=app({zpusob:'email'});await cekej(600);
  ok('e-mailový vlastník: Přihlásit je vidět',klikniSignIn(t.w));await cekej(200);
  ok('e-mailový vlastník: jde na nothings.me/signin, okno Googlu ne',!t.volani.includes('popup')&&t.nav.length>0,t.volani.join(',')+' nav '+t.nav.length);
  t.w.close();t=app({zpusob:'google'});await cekej(600);klikniSignIn(t.w);await cekej(300);
  ok('Google vlastník: Přihlásit otevře okno Googlu jako dřív',t.volani.includes('popup'),t.volani.join(','));
  t.w.close();t=app({});await cekej(600);klikniSignIn(t.w);await cekej(300);
  ok('neznámé zařízení: okno Googlu jako dřív',t.volani.includes('popup'),t.volani.join(','));
  t.w.close();console.log(chyb?'CHYBY: '+chyb:'vše prošlo');process.exit(chyb?1:0);
})();
