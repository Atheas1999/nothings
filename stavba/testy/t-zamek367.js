/* me367: zámek aplikace v celé aplikaci (app.js + zamek.js) s podstrčeným Firebase.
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
function app({prihlasen}){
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
  ['jazyk','security','core','zamek','emoji','components','gallery','zmeny','odkazy','app'].forEach(n=>{const s=w.document.createElement('script');s.textContent=read(ME+'js/'+n+'.js');w.document.body.appendChild(s);});
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  return {w,au,errs};
}
const cekej=ms=>new Promise(r=>setTimeout(r,ms));
const stav=w=>({ciselnik:!!w.document.querySelector('.nz-zamek:not(.nz-pryc)'),upravit:!!w.document.querySelector('.nz-upravit'),edit:!!w.document.querySelector('.mym-new')});
const klikniSignIn=w=>{const b=[...w.document.querySelectorAll('button,a')].find(x=>/^\s*Sign in\s*$/.test(x.textContent));if(b)b.click();return !!b;};
(async()=>{
  // 1) běžné otevření deníku: přihlášený ze dřívějška
  let {w,au,errs}=app({prihlasen:true});await cekej(700);
  let s=stav(w);
  ok('běžné otevření: deník k prohlížení s Upravit, bez číselníku',s.upravit&&!s.ciselnik&&!s.edit,JSON.stringify(s));
  // 2) odhlásit a přihlásit kliknutím na Sign in
  au.signOut();await cekej(300);
  s=stav(w);ok('po odhlášení nic ze zámku',!s.upravit&&!s.ciselnik,JSON.stringify(s));
  ok('je vidět Sign in',klikniSignIn(w));await cekej(500);
  s=stav(w);ok('po přihlášení přes Google číselník hned (i se starým časem od Googlu)',s.ciselnik&&!s.edit,JSON.stringify(s));
  // 3) Jen prohlížet, odhlásit, znovu přihlásit
  w.document.querySelector('.nz-prohlizet').click();await cekej(300);
  au.signOut();await cekej(300);
  klikniSignIn(w);await cekej(500);
  s=stav(w);ok('opakované přihlášení: číselník zase hned',s.ciselnik&&!s.edit,JSON.stringify(s));
  // 4) potřetí
  w.document.querySelector('.nz-prohlizet').click();await cekej(300);
  au.signOut();await cekej(300);klikniSignIn(w);await cekej(500);
  s=stav(w);ok('a potřetí taky',s.ciselnik,JSON.stringify(s));
  // 5) Sign in v zamčeném deníku (přihlášený) otevře číselník, ne Google
  w.document.querySelector('.nz-prohlizet').click();await cekej(300);
  const pred=au.currentUser;klikniSignIn(w);await cekej(300);
  s=stav(w);ok('Upravit / Sign in v zamčeném deníku otevře číselník',s.ciselnik&&au.currentUser===pred,JSON.stringify(s));
  ok('bez chyb aplikace',!errs.filter(e=>!/Not implemented|navigation/i.test(e)).length,errs.join(' / '));
  w.close();
  console.log('zámek v aplikaci me367: nesedí '+chyb);
  process.exit(chyb?1:0);
})();
