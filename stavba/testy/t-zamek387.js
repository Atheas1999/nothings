/* me387: obnovení stránky v odemčeném deníku nechce PIN znovu (do 5 minut).
   Kostra převzatá z t-zamek367.js.
   me367: zámek aplikace v celé aplikaci (app.js + zamek.js) s podstrčeným Firebase.
   Vlastník se zapnutým zámkem se přihlásí kliknutím na Sign in, odhlásí a přihlásí
   znovu. Číselník musí naskočit hned po každém přihlášení, i když Google vrací
   starý čas posledního přihlášení. Běžné otevření deníku: jen tlačítko Upravit. */
const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');
const ME=(process.env.ME_DIR||'/home/claude/me')+'/';
let html=fs.readFileSync(ME+'app.html','utf8').replace(/<script[^>]*\ssrc=[^>]*>\s*<\/script>/g,'').replace(/<link[^>]*>/g,'');
const read=f=>fs.readFileSync(f,'utf8');
const libs=[read('node_modules/react/umd/react.production.min.js'),read('node_modules/react-dom/umd/react-dom.production.min.js'),read('node_modules/dompurify/dist/purify.min.js')];
const ZAMEK={sul:'c29sMTIzNDU2Nzg5MDEyMw==',hash:'aGFzaA==',it:150000,od:1};
const STARY=new Date(Date.now()-3600*1000).toUTCString(); // Google vrací starý čas přihlášení
let chyb=0;const ok=(co,p,n)=>{if(!p)chyb++;console.log((p?'OK   ':'FAIL ')+co+(p?'':' | '+(n||'')));};
function app({prihlasen,odemcenoPred}){
  const errs=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Not implemented/.test(e.message))errs.push(e.message.slice(0,160))});
  const dom=new JSDOM(html,{url:'https://nothings.me/zoli',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc});const w=dom.window;
  w.matchMedia=w.matchMedia||(()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}}));
  w.scrollTo=()=>{};w.IntersectionObserver=class{observe(){}disconnect(){}unobserve(){}};w.ResizeObserver=class{observe(){}disconnect(){}unobserve(){}};
  const snapOf=a=>({metadata:{hasPendingWrites:false,fromCache:false},size:a.length,empty:!a.length,docs:[],forEach(){},docChanges(){return []}});
  const mkQuery=p=>{const q={where(){return q},orderBy(){return q},limit(){return q},onSnapshot(a,b){const cb=typeof a==='function'?a:b;setTimeout(()=>cb(snapOf([])),5);return ()=>{}},get(){return Promise.resolve(snapOf([]))},doc(id){return mkDoc(p+'/'+id)},add(){return Promise.resolve({id:'x'})}};return q};
  const mkDoc=p=>({path:p,get(){
      if(p==='denik/'+w.NOTHINGS_DENIK)return Promise.resolve({exists:true,data:()=>({uid:'U1',createdAt:Date.now()-86400000})});
      if(p==='zamky/U1')return Promise.resolve({exists:true,data:()=>({...ZAMEK})});
      return Promise.resolve({exists:false,data:()=>undefined});},
    onSnapshot(cb){setTimeout(()=>cb({exists:false,id:p.split('/').pop(),data:()=>undefined,metadata:{hasPendingWrites:false}}),5);return ()=>{}},
    set(){return Promise.resolve()},update(){return Promise.resolve()},delete(){return Promise.resolve()},collection(c){return mkQuery(p+'/'+c)}});
  const fsObj={collection:mkQuery,doc:mkDoc,runTransaction:f=>Promise.resolve(f({get:r=>r.get(),set(){},update(){},delete(){}})),batch:()=>({set(){},delete(){},update(){},commit:()=>Promise.resolve()}),enablePersistence:()=>Promise.resolve(),settings(){}};
  w.firebase={apps:[],initializeApp(){},firestore:Object.assign(()=>fsObj,{FieldValue:{serverTimestamp:()=>0,delete:()=>0}})};
  w.localStorage.setItem('nothings-byl-prihlasen','1');
  const posl=[];const uz={uid:'U1',email:'x@example.com',metadata:{lastSignInTime:STARY}};
  const au={currentUser:prihlasen?uz:null,onAuthStateChanged(cb){posl.push(cb);setTimeout(()=>cb(au.currentUser),10);return ()=>{}},
    signInWithPopup(){au.currentUser=uz;setTimeout(()=>posl.forEach(f=>f(uz)),10);return Promise.resolve({user:uz})},
    signOut(){au.currentUser=null;setTimeout(()=>posl.forEach(f=>f(null)),10);return Promise.resolve()}};
  w.firebase.auth=Object.assign(()=>au,{GoogleAuthProvider:function(){}});
  const ev=(c,n)=>{try{w.eval(c)}catch(e){errs.push('EVAL '+n+': '+e.message)}};
  ev(read(ME+'js/denik.js'),'denik');libs.forEach((l,i)=>ev(l,'lib'+i));
  ev(read(ME+'js/config.js'),'config');
  // kopie otisku v zařízení, jako by zámek už jednou naskočil
  w.localStorage.setItem('nothings-zamek-ucet:U1',JSON.stringify(ZAMEK));
  if(odemcenoPred!=null)w.localStorage.setItem('nothings-zamek-odemceno:U1',String(Date.now()-odemcenoPred));
  ['jazyk','security','core','zamek','emoji','components','gallery','zmeny','odkazy','app'].forEach(n=>{const s=w.document.createElement('script');s.textContent=read(ME+'js/'+n+'.js');w.document.body.appendChild(s);});
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  return {w,au,errs};
}
const cekej=ms=>new Promise(r=>setTimeout(r,ms));
const stav=w=>({ciselnik:!!w.document.querySelector('.nz-zamek:not(.nz-pryc)'),upravit:!!w.document.querySelector('.nz-upravit'),edit:!!w.document.querySelector('.mym-new')});
(async()=>{
  // 1) obnovení stránky minutu po odemčení: rovnou upravovat
  let {w,au,errs}=app({prihlasen:true,odemcenoPred:60*1000});await cekej(700);
  let s=stav(w);
  ok('obnovení do 5 min: bez číselníku i bez Upravit, editor je',!s.ciselnik&&!s.upravit&&s.edit,JSON.stringify(s));
  const t1=+w.localStorage.getItem('nothings-zamek-odemceno:U1');
  w.dispatchEvent(new w.Event('pagehide'));
  const t2=+w.localStorage.getItem('nothings-zamek-odemceno:U1');
  ok('odchod ze stránky čas obnoví',t2>t1&&Date.now()-t2<2000,t1+' / '+t2);
  ok('bez chyb aplikace',!errs.filter(e=>!/Not implemented|navigation/i.test(e)).length,errs.join(' / '));
  // 2) odhlášení čas smaže
  au.signOut();await cekej(300);
  ok('odhlášení zruší odemčení',w.localStorage.getItem('nothings-zamek-odemceno:U1')===null,w.localStorage.getItem('nothings-zamek-odemceno:U1'));
  w.close();
  // 3) obnovení po 6 minutách: zamčeno jako dřív
  ({w,au,errs}=app({prihlasen:true,odemcenoPred:6*60*1000}));await cekej(700);
  s=stav(w);ok('po 5 min: zamčeno, jen Upravit',s.upravit&&!s.ciselnik&&!s.edit,JSON.stringify(s));
  ok('starý čas je pryč',w.localStorage.getItem('nothings-zamek-odemceno:U1')===null);
  w.close();
  // 4) čas z budoucnosti (posunuté hodiny) neodemyká
  ({w,au,errs}=app({prihlasen:true,odemcenoPred:-60*1000}));await cekej(700);
  s=stav(w);ok('čas z budoucnosti: zamčeno',s.upravit&&!s.edit,JSON.stringify(s));
  w.close();
  console.log('zámek po obnovení me387: nesedí '+chyb);
  process.exit(chyb?1:0);
})();
