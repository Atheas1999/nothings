const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');
const ME=(process.env.ME_DIR||'/home/claude/me')+'/';
let html=fs.readFileSync(ME+'app.html','utf8').replace(/<script[^>]*\ssrc=[^>]*>\s*<\/script>/g,'').replace(/<link[^>]*>/g,'');
const read=f=>fs.readFileSync(f,'utf8');
const libs=[read('node_modules/react/umd/react.production.min.js'),read('node_modules/react-dom/umd/react-dom.production.min.js'),read('node_modules/dompurify/dist/purify.min.js')];
function run(url,{exists=true,docs=[],authUid=null}={}){
  const errs=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Not implemented/.test(e.message))errs.push('JSDOM '+e.message.slice(0,160))});
  vc.on('error',(...a)=>errs.push('console.error '+String(a[0]).slice(0,200)));vc.on('warn',(...a)=>errs.push('warn '+a.map(String).join(' ').slice(0,200)));
  const dom=new JSDOM(html,{url,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc});const w=dom.window;
  w.matchMedia=w.matchMedia||(()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}}));
  w.scrollTo=()=>{};w.IntersectionObserver=class{observe(){}disconnect(){}unobserve(){}};w.ResizeObserver=class{observe(){}disconnect(){}unobserve(){}};
  const paths=[];
  const snapOf=(arr)=>({metadata:{hasPendingWrites:false,fromCache:false},size:arr.length,empty:!arr.length,docs:arr.map(d=>({id:d.id,exists:true,data:()=>({...d})})),forEach(f){this.docs.forEach(f)},docChanges(){return []}});
  const mkQuery=(p,desc)=>{const q={_p:p,where(...a){paths.push(p+' where '+a.join(''));return q},orderBy(){return q},limit(){return q},
    onSnapshot(a,b){const cb=typeof a==='function'?a:b;paths.push(p+' onSnapshot');setTimeout(()=>{try{cb(snapOf(/galerie-v2$/.test(p)?docs:[]))}catch(e){errs.push('snapcb '+e.message)}},5);return ()=>{}},
    get(){paths.push(p+' get');return Promise.resolve(snapOf([]))},
    doc(id){return mkDoc(p+'/'+id)},add(){return Promise.resolve({id:'x'})}};return q};
  const mkDoc=p=>({path:p,_p:p,get(){paths.push(p+' docget');return Promise.resolve(p==='denik/'+w.NOTHINGS_DENIK?{exists,data:()=>({uid:'U1',createdAt:Date.now()-(process.env.STARY?40:1)*86400000})}:{exists:false,data:()=>undefined})},
    onSnapshot(cb){paths.push(p+' doc.onSnapshot');setTimeout(()=>{try{cb({exists:false,id:p.split('/').pop(),data:()=>undefined,metadata:{hasPendingWrites:false}})}catch(e){errs.push('docsnap '+e.message)}},5);return ()=>{}},
    set(){paths.push(p+' SET');return Promise.resolve()},update(){return Promise.resolve()},delete(){return Promise.resolve()},collection(c){return mkQuery(p+'/'+c)}});
  const fsObj={collection:mkQuery,doc:mkDoc,runTransaction:f=>Promise.resolve(f({get:r=>r.get(),set:(r,d,o)=>{r.set(d,o)},update(){},delete(){}})),batch:()=>({set(){},delete(){},update(){},commit:()=>Promise.resolve()}),enablePersistence:()=>Promise.resolve(),settings(){}};
  w.firebase={apps:[],initializeApp(){},firestore:Object.assign(()=>fsObj,{FieldValue:{serverTimestamp:()=>0,delete:()=>0}})};
  if(authUid){w.localStorage.setItem('nothings-byl-prihlasen','1');const au={currentUser:{uid:authUid,email:'x@example.com'},onAuthStateChanged(cb){setTimeout(()=>cb(au.currentUser),10);return ()=>{}},signOut(){return Promise.resolve()}};w.firebase.auth=Object.assign(()=>au,{GoogleAuthProvider:function(){}});}
  const ev=(c,n)=>{try{w.eval(c)}catch(e){errs.push('EVAL '+n+': '+e.message)}};
  ev(read(ME+'js/denik.js'),'denik');libs.forEach((l,i)=>ev(l,'lib'+i));
  ev(read(ME+'js/config.js').replace(/PASTE_API_KEY/,'k').replace(/"PASTE/g,'"x'),'config');
  // jeden společný rozsah jako u klasických <script>: slepit do jednoho eval nejde kvůli const, proto přes script elementy
  ['jazyk','security','core','emoji','components','gallery','zmeny','odkazy','app'].forEach(n=>{const s=w.document.createElement('script');s.textContent=read(ME+'js/'+n+'.js');w.document.body.appendChild(s);});
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  return new Promise(r=>setTimeout(()=>{const d=w.document;
    r({pataSluzby:!!d.querySelector('#mym-footer.pata-sluzby [data-pata-odkazy]'),pataPrihlasit:!!d.querySelector('#mym-footer-cil #mym-footer-prihlasit'),pataNahlasit:!!d.getElementById('mym-footer-nahlasit'),hledani:!!d.querySelector('.mym-search,.sl-lupa,.sl-hledani'),sl:!!d.querySelector('.sl-hlavicka'),slBlog:!!d.querySelector('.sl-menu a.je-tu[href="/"]'),head:!!d.querySelector('.mym-head'),url,denik:w.NOTHINGS_DENIK,cards:d.querySelectorAll('.mym-card').length,neni:!!d.getElementById('denik-neni'),wordmark:(d.querySelector('.mym-wordmark,.mym-wordmark-pub')||{}).textContent,
       paths:[...new Set(paths)],errs:[...new Set(errs)].slice(0,8),title:(d.querySelector('.about-title')||{}).textContent,canEdit:!!d.querySelector('.mym-new'),ucet:(d.getElementById('nothings-ucet')||{textContent:''}).textContent.slice(0,28),footHref:(d.querySelector('#mym-footer-stranky a')||{}).href,href:w.location.href,footer:(d.getElementById('mym-footer')||{}).textContent});dom.window.close()},700));
}

(async()=>{
 let spatne=0;const ok=(c,m)=>{console.log((c?'ok    ':'ŠPATNĚ ')+m);if(!c)spatne++;};
 const docs=[{id:'a',date:'2026-11-10',deleted:false,title:'Post',notes:'<p>text</p>',createdAt:1,updatedAt:1}];
 const anon=await run('https://blog.nothings.me/',{docs});
 ok(anon.denik==='blog','blog se pozná podle adresy');
 ok(anon.sl&&anon.slBlog,'blog návštěvník: lišta nothings.me, Blog označený');
 ok(!anon.head,'blog návštěvník: bez lišty deníku');
 ok(!anon.hledani,'blog návštěvník: bez hledání (me275)');
 ok(anon.pataSluzby&&!anon.pataNahlasit,'blog: patička nothings.me (me276)');
 ok(!anon.pataPrihlasit,'blog: patička bez Přihlásit, jako stránky nothings.me (me362)');
 ok(!anon.errs.length,'blog návštěvník: bez chyb '+anon.errs.join(' | '));
 const own=await run('https://blog.nothings.me/',{docs,authUid:'U1'});
 ok(own.sl&&own.head&&own.canEdit,'blog vlastník: lišta nothings.me i lišta s nástroji');
 ok(!own.errs.length,'blog vlastník: bez chyb '+own.errs.join(' | '));
 const jiny=await run('https://zoli.nothings.me/',{docs});
 ok(!jiny.sl&&jiny.head,'jiný deník: beze změny, jen jeho lišta');
 ok(jiny.hledani,'jiný deník: hledání zůstává');
 ok(!jiny.pataSluzby&&jiny.pataNahlasit,'jiný deník: svoje patička s Nahlásit');
 console.log('špatně: '+spatne);process.exitCode=spatne?1:0;
})();
