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
  w.matchMedia=w.matchMedia||(()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}}));
  w.scrollTo=()=>{};w.IntersectionObserver=class{observe(){}disconnect(){}unobserve(){}};w.ResizeObserver=class{observe(){}disconnect(){}unobserve(){}};
  const paths=[];
  const snapOf=(arr)=>({metadata:{hasPendingWrites:false,fromCache:false},size:arr.length,empty:!arr.length,docs:arr.map(d=>({id:d.id,exists:true,data:()=>({...d})})),forEach(f){this.docs.forEach(f)},docChanges(){return []}});
  const mkQuery=(p,desc)=>{const q={_p:p,where(...a){paths.push(p+' where '+a.join(''));return q},orderBy(){return q},limit(){return q},
    onSnapshot(a,b){const cb=typeof a==='function'?a:b;paths.push(p+' onSnapshot');setTimeout(()=>{try{cb(snapOf(/galerie-v2$/.test(p)?docs:(/\/stranky$/.test(p)?(global.STRANKY||[]):[])))}catch(e){errs.push('snapcb '+e.message)}},5);return ()=>{}},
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
  global.OKNO=w;
  return new Promise(r=>setTimeout(()=>{const d=w.document;
    r({url,denik:w.NOTHINGS_DENIK,cards:d.querySelectorAll('.mym-card').length,neni:!!d.getElementById('denik-neni'),wordmark:(d.querySelector('.mym-wordmark,.mym-wordmark-pub')||{}).textContent,
       paths:[...new Set(paths)],errs:[...new Set(errs)].slice(0,8),title:(d.querySelector('.about-title')||{}).textContent,canEdit:!!d.querySelector('.mym-new'),ucet:(d.getElementById('nothings-ucet')||{textContent:''}).textContent.slice(0,28),footHref:(d.querySelector('#mym-footer-stranky a')||{}).href,href:w.location.href,footer:(d.getElementById('mym-footer')||{}).textContent});},900));
}

const rozbal=async blob=>{const b=new Uint8Array(await blob.arrayBuffer());const dv=new DataView(b.buffer);const out={};let i=0;
  while(i+30<=b.length&&dv.getUint32(i,true)===0x04034b50){const n=dv.getUint32(i+18,true),jl=dv.getUint16(i+26,true);const jm=new TextDecoder().decode(b.slice(i+30,i+30+jl));out[jm]=b.slice(i+30+jl,i+30+jl+n);i+=30+jl+n;}return out;};
let zle=0,pocet=0;const ok=(p,c)=>{pocet++;if(!c)zle++;console.log((c?'ok    | ':'ROZBITO | ')+p);};
(async()=>{
 const DOBRA='https://firebasestorage.googleapis.com/v0/b/x/o/u%2FU1%2Fdobra1.jpg?alt=media&token=t1';
 const SPATNA='https://firebasestorage.googleapis.com/v0/b/x/o/u%2FU1%2Fspatna.jpg?alt=media&token=t2';
 const DOBRA2='https://firebasestorage.googleapis.com/v0/b/x/o/u%2FU1%2Fdobra2.jpg?alt=media&token=t3';
 const docs=[{id:'a',date:'2026-11-10',deleted:false,title:'Kavárna <b>',notes:'<p>text</p><div><img src="'+DOBRA.replace(/&/g,'&amp;')+'"></div>',cover:DOBRA,tags:['kava'],createdAt:1,updatedAt:1},
   {id:'b',date:'2026-11-12',deleted:false,title:'Ztracená',notes:'<p>„Citát.“</p><img src="'+SPATNA+'">',createdAt:2,updatedAt:2}];
 global.STRANKY=[{id:'s1',nazev:'About',slug:'about',html:'<p>Já <img src="'+DOBRA2.replace(/&/g,'&amp;')+'"></p>',vMenu:true}];
 const r=await run('https://zoli.nothings.me/',{docs,authUid:'U1'});
 const w=global.OKNO,d=w.document;
 const tl=d.querySelector('.mym-backup');
 ok('vlastník má tlačítko zálohy s novým popisem',!!tl&&/ZIP/.test(tl.getAttribute('title')));
 tl.click();await new Promise(k=>setTimeout(k,300));
 ok('stáhne se právě jeden soubor, ZIP',global.STAZENO.length===1&&global.STAZENO[0].type==='application/zip');
 const z=await rozbal(global.STAZENO[0]);const jm=Object.keys(z);const txt=n=>new TextDecoder().decode(z[n]||new Uint8Array());
 ok('v ZIPu je index, style.css, README.txt a backup.json (me581)',['index.html','style.css','README.txt','backup.json'].every(n=>jm.includes(n)));
 ok('fotky jsou soubory ve složce photos/',jm.includes('photos/dobra1.jpg')&&jm.includes('photos/dobra2.jpg')&&z['photos/dobra1.jpg'].length===6);
 const za=jm.filter(n=>/^posts\//.test(n));
 ok('každý záznam má svou stránku',za.length===2);
 const kav=txt(za.find(n=>/kavarna/.test(n)));
 ok('fotka v záznamu vede na místní soubor',kav.includes('src="../photos/dobra1.jpg"')&&!kav.includes('firebasestorage'));
 ok('název záznamu je bezpečně vypsaný',kav.includes('Kavárna &lt;b&gt;')&&!/<b>/.test(kav.split('<h1>')[1].split('</h1>')[0]));
 const zt=txt(za.find(n=>/ztracena/.test(n)));
 ok('nestažená fotka zůstane jako odkaz',zt.includes(SPATNA.replace(/&/g,'&amp;'))||zt.includes(SPATNA));
 ok('stránka About je v záloze s místní fotkou',jm.includes('pages/about.html')&&txt('pages/about.html').includes('../photos/dobra2.jpg'));
 const ix=txt('index.html');
 ok('úvod odkazuje na záznamy a stránky, nejnovější první',ix.indexOf('Ztracená')<ix.indexOf('Kavárna')&&ix.includes('pages/about.html'));
 const j=JSON.parse(txt('backup.json'));
 ok('JSON má verzi 3, stránky a mapu fotek',j.verzeZalohy===3&&j.stranky.length===1&&j.fotky.find(f=>f.adresa===DOBRA).soubor==='photos/dobra1.jpg'&&j.fotky.find(f=>f.adresa===SPATNA).soubor==='');
 ok('README.txt vypíše nestaženou fotku',txt('README.txt').includes(SPATNA));
 ok('hláška řekne, kolik fotek chybí',/1 fotek se nepodařilo|1 photos could not/.test((d.querySelector('.mym-toast')||{}).textContent||''));
 ok('bez chyb skriptu',r.errs.filter(e=>!/warn/.test(e)).length===0);
 if(r.errs.length)console.log(r.errs);
 console.log('záloha me144: kontrol '+pocet+', nesedí '+zle);
 process.exit(zle?1:0);
})().catch(e=>{console.error('TEST SPADL',e);process.exit(2)});
