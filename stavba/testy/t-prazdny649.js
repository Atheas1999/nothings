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
    get(){paths.push(p+' get');return Promise.resolve(snapOf([]))},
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
const zaznam=(id,o)=>({id,title:'Stary',notes:'<div>x</div>',tags:[],createdAt:Date.now()-1000,updatedAt:Date.now()-1000,deleted:false,...o});
(async()=>{
  // me649: prázdný příspěvek zavřený bez psaní se neukládá (zdroj: zpětná vazba z Redditu, 14. 12.)
  global.STRANKY=[];global.META={meta:true,credo:'Small things.',author:''};global.ZAPSANO=[];
  let r=await run('https://mercatino.nothings.me/',{docs:[zaznam('a1')],authUid:'U1'});
  let d=global.OKNO.document,w=global.OKNO;
  const pred=d.querySelectorAll('.mym-card').length;
  ok('zeď má jednu kartu',pred===1);
  d.querySelector('.mym-new').click();await w8(1200);
  ok('otevře se editor nového příspěvku',!!d.querySelector('.jrn-zpet'));
  ok('koncept se založí (ukládání za chodu)',(global.ZAPSANO||[]).some(z=>/galerie-v2-koncepty\//.test(z.p)));
  d.querySelector('.jrn-zpet').click();await w8(900);
  ok('po zavření prázdného příspěvku je zeď beze změny',d.querySelectorAll('.mym-card').length===pred||(console.log(d.querySelectorAll('.mym-card').length),false));
  let purged=[];try{purged=JSON.parse(w.localStorage.getItem('galerie-purged-v1')||'[]')}catch(e){}
  ok('prázdný koncept je smazaný natrvalo (ne v koši)',purged.length===1);
  ok('bez chyb skriptu',r.errs.length===0||(console.log(r.errs),false));
  // pravidlo, co je prázdný koncept: nic jiného než prázdný text nesmí projít
  const src=require('fs').readFileSync(ME+'js/app.js','utf8');
  const m=/const jePrazdnyKoncept = e => \{[^]*?\n  \};\n/.exec(src);
  ok('funkce jePrazdnyKoncept je v app.js',!!m);
  const f=w.eval(m[0]+';jePrazdnyKoncept');
  const z=(o)=>({id:'k',date:'2026-12-14',title:'',notes:'',deleted:false,koncept:true,createdAt:1,updatedAt:1,...o});
  ok('prázdný koncept je prázdný',f(z({})));
  ok('prázdné řádky a mezery jsou prázdné',f(z({notes:'<div><br></div><p>&nbsp; </p>'})));
  ok('prázdné pole štítků a kolekcí jsou prázdné',f(z({tags:[],kolekce:[],cover:''})));
  ok('text znamená neprázdné',!f(z({notes:'<div>Ahoj</div>'})));
  ok('nadpis znamená neprázdné',!f(z({title:'Nadpis'})));
  ok('fotka v textu znamená neprázdné',!f(z({notes:'<div><img src="https://x.test/a.jpg"></div>'})));
  ok('karta odkazu znamená neprázdné',!f(z({notes:'<div class="linkcard"><a href="https://x.test">x</a></div>'})));
  ok('náhledová fotka znamená neprázdné',!f(z({cover:'https://x.test/a.jpg'})));
  ok('štítek znamená neprázdné',!f(z({tags:['kocky']})));
  ok('neznámé vyplněné pole znamená neprázdné',!f(z({pripnuto:true})));
  ok('zveřejněný příspěvek se nikdy nemaže',!f(z({koncept:false})));
  ok('smazaný příspěvek se nepočítá',!f(z({deleted:true})));
  console.log('prázdný koncept me649: kontrol '+pocet+', nesedí '+zle);
  process.exit(zle?1:0);
})();
