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
  ['jazyk','security','core','emoji','components','gallery','zmeny','app'].forEach(n=>{const s=w.document.createElement('script');s.textContent=read(ME+'js/'+n+'.js');w.document.body.appendChild(s);});
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  global.OKNO=w;
  return new Promise(r=>setTimeout(()=>{const d=w.document;
    r({url,denik:w.NOTHINGS_DENIK,cards:d.querySelectorAll('.mym-card').length,neni:!!d.getElementById('denik-neni'),wordmark:(d.querySelector('.mym-wordmark,.mym-wordmark-pub')||{}).textContent,
       paths:[...new Set(paths)],errs:[...new Set(errs)].slice(0,8),title:(d.querySelector('.about-title')||{}).textContent,canEdit:!!d.querySelector('.mym-new'),ucet:(d.getElementById('nothings-ucet')||{textContent:''}).textContent.slice(0,28),footHref:(d.querySelector('#mym-footer-stranky a')||{}).href,href:w.location.href,footer:(d.getElementById('mym-footer')||{}).textContent});},900));
}


let zle=0,pocet=0;const ok=(p,c)=>{pocet++;if(!c)zle++;console.log((c?'ok    | ':'ROZBITO | ')+p);};
const F='https://firebasestorage.googleapis.com/v0/b/x/o/u%2FU1%2Ff.jpg?alt=media&token=t';
const docs=[
  {id:'a',date:'2026-11-10',deleted:false,title:'Kniha s textem',notes:'<p>Uvnitř je text.</p><img src="'+F+'">',cover:F,tags:['knihy'],createdAt:1,updatedAt:1},
  {id:'b',date:'2026-11-11',deleted:false,notes:'<p>Fotka v textu bez náhledu.</p><img src="'+F+'">',createdAt:2,updatedAt:2},
  {id:'c',date:'2026-11-12',deleted:false,title:'Jen fotka s nadpisem',notes:'<img src="'+F+'">',cover:F,createdAt:3,updatedAt:3}];
const karta=(d,id)=>d.querySelector('.mym-card[data-id="'+id+'"]');
(async()=>{
  // výchozí: text schovaný
  global.META=null;
  let r=await run('https://mercatino.nothings.me/',{docs});
  let d=global.OKNO.document;
  ok('výchozí: fotka s textem a náhledem má značku',!!karta(d,'a')&&!!karta(d,'a').querySelector('.mym-textmark'));
  ok('výchozí: nadpis ani text na kartě nejsou',!karta(d,'a').querySelector('.mym-card-title')&&!karta(d,'a').querySelector('.mym-prev'));
  ok('výchozí: štítek zůstává',/#knihy/.test(karta(d,'a').textContent));
  ok('výchozí: fotka v textu bez náhledu má značku',!!karta(d,'b').querySelector('.mym-textmark'));
  ok('fotka bez textu ukazuje nadpis a nemá značku',!karta(d,'c').querySelector('.mym-textmark')&&/Jen fotka s nadpisem/.test(karta(d,'c').textContent));
  ok('výchozí: bez chyb skriptu',r.errs.length===0);
  if(r.errs.length)console.log(r.errs);
  // volba „vidět“
  global.META={meta:true,kartyText:true};
  r=await run('https://mercatino.nothings.me/',{docs});
  d=global.OKNO.document;
  ok('vidět: karta bez značky, s nadpisem a textem',!karta(d,'a').querySelector('.mym-textmark')&&/Kniha s textem/.test(karta(d,'a').textContent)&&/Uvnitř je text/.test(karta(d,'a').textContent));
  ok('vidět: fotka v textu bez náhledu ukáže text',!karta(d,'b').querySelector('.mym-textmark')&&/Fotka v textu bez náhledu/.test(karta(d,'b').textContent));
  ok('vidět: karty nejsou přes dva sloupce',!karta(d,'a').classList.contains('big')&&!karta(d,'b').classList.contains('big'));
  ok('vidět: bez chyb skriptu',r.errs.length===0);
  // přepínač v Nastavení pro vlastníka
  global.META=null;global.ZAPSANO=[];
  r=await run('https://mercatino.nothings.me/',{docs,authUid:'U1'});
  d=global.OKNO.document;
  // me512: Nastavení je v menu (≡), ne jako samostatné tlačítko v hlavičce
  const menuBtn=d.querySelector('.mym-mobile-menu-btn');
  if(menuBtn){menuBtn.click();await new Promise(k=>setTimeout(k,100));}
  const nast=[...d.querySelectorAll('.mym-mobile-menu-pop button')].find(b=>/^(Nastavení|Settings)$/.test((b.textContent||'').trim()));
  ok('vlastník má tlačítko Nastavení',!!nast);
  if(nast){nast.click();await new Promise(k=>setTimeout(k,200));}
  const panel=d.querySelector('.mym-prefs');
  ok('v Nastavení je volba Text na kartách',!!panel&&/Text na kart|Text on cards/.test(panel.textContent));
  const vid=panel&&[...panel.querySelectorAll('button')].find(b=>/^(Vidět|Shown)$/.test(b.textContent.trim()));
  if(vid){vid.click();await new Promise(k=>setTimeout(k,200));}
  ok('volba se uloží do meta jako kartyText: true',(global.ZAPSANO||[]).some(z=>/galerie-v2\/meta$/.test(z.p)&&z.d&&z.d.kartyText===true));
  ok('po přepnutí karta ukáže text',!!karta(d,'a')&&!karta(d,'a').querySelector('.mym-textmark')&&/Uvnitř je text/.test(karta(d,'a').textContent));
  ok('vlastník: bez chyb skriptu',r.errs.length===0);
  // me219: výjimka u příspěvku
  global.META={meta:true,kartyText:false};
  const docs2=docs.map(x=>x.id==='a'?{...x,kartaText:true}:x);
  r=await run('https://mercatino.nothings.me/',{docs:docs2});
  d=global.OKNO.document;
  ok('me219: příspěvek s kartaText true ukáže text i při schovaném deníku',!karta(d,'a').querySelector('.mym-textmark')&&/Uvnitř je text/.test(karta(d,'a').textContent));
  ok('me219: ostatní příspěvky se řídí deníkem',!!karta(d,'b').querySelector('.mym-textmark'));
  global.META={meta:true,kartyText:true};
  const docs3=docs.map(x=>x.id==='a'?{...x,kartaText:false}:x);
  r=await run('https://mercatino.nothings.me/',{docs:docs3});
  d=global.OKNO.document;
  ok('me219: příspěvek s kartaText false schová text i při deníku s textem',!!karta(d,'a').querySelector('.mym-textmark')&&!/Uvnitř je text/.test(karta(d,'a').textContent));
  ok('me219: ostatní ukazují text podle deníku',/Fotka v textu bez náhledu/.test(karta(d,'b').textContent));
  ok('me219: bez chyb skriptu',r.errs.length===0);
  // me219: přepínač v editoru
  global.META={meta:true,kartyText:false};global.ZAPSANO=[];
  r=await run('https://mercatino.nothings.me/',{docs,authUid:'U1'});
  d=global.OKNO.document;
  karta(d,'a').click();await new Promise(k=>setTimeout(k,300));
  let vol=d.querySelector('.jrn-karta-text input');
  ok('me219: v editoru příspěvku s fotkou je přepínač',!!vol);
  ok('me219: přepínač ve výchozím stavu kopíruje deník (nezaškrtnutý)',!!vol&&vol.checked===false&&!d.querySelector('.jrn-karta-text-pozn'));
  if(vol){vol.click();await new Promise(k=>setTimeout(k,300));}
  vol=d.querySelector('.jrn-karta-text input');
  ok('me219: po zaškrtnutí je výjimka vidět',!!vol&&vol.checked===true&&!!d.querySelector('.jrn-karta-text-pozn'));
  if(vol){vol.click();await new Promise(k=>setTimeout(k,300));}
  vol=d.querySelector('.jrn-karta-text input');
  ok('me219: vrácení zpět výjimku zruší',!!vol&&vol.checked===false&&!d.querySelector('.jrn-karta-text-pozn'));
  ok('me219: editor bez chyb skriptu',r.errs.length===0);
  if(r.errs.length)console.log(r.errs);
  // me225 + me435: telefon. Se schovaným textem jen fotka a značka; s viditelným textem (deník nebo výjimka
  // příspěvku) jde karta přes oba sloupce a ukáže nadpis i text. Fotka jen s nadpisem má nadpis dál uvnitř.
  global.MOBIL=true; global.META={meta:true,kartyText:true};
  const docs4=docs.map(x=>x.id==='b'?{...x,kartaText:true}:x);
  r=await run('https://mercatino.nothings.me/',{docs:docs4});
  d=global.OKNO.document;
  ok('me435 telefon: deník s textem, karta ukáže nadpis a text bez značky',!karta(d,'a').querySelector('.mym-textmark')&&/Uvnitř je text/.test(karta(d,'a').textContent));
  ok('me435 telefon: taková karta jde přes oba sloupce',/(^|\s)big(\s|$)/.test(karta(d,'a').className));
  ok('me435 telefon: výjimka příspěvku platí i na telefonu',!karta(d,'b').querySelector('.mym-textmark')&&/Fotka v textu bez náhledu/.test(karta(d,'b').textContent)&&/(^|\s)big(\s|$)/.test(karta(d,'b').className));
  ok('me225 telefon: fotka jen s nadpisem má značku a nadpis schovaný',!!karta(d,'c').querySelector('.mym-textmark')&&!/Jen fotka s nadpisem/.test(karta(d,'c').textContent)&&!/(^|\s)big(\s|$)/.test(karta(d,'c').className));
  ok('me225 telefon: bez chyb skriptu',r.errs.length===0);
  global.META={meta:true,kartyText:false};
  r=await run('https://mercatino.nothings.me/',{docs:docs});
  d=global.OKNO.document;
  ok('me435 telefon: schovaný text = úzká fotka se značkou',!!karta(d,'a').querySelector('.mym-textmark')&&!/Uvnitř je text/.test(karta(d,'a').textContent)&&!/(^|\s)big(\s|$)/.test(karta(d,'a').className));
  global.MOBIL=false; global.META={meta:true,kartyText:true};
  r=await run('https://mercatino.nothings.me/',{docs:docs4});
  d=global.OKNO.document;
  ok('me225 počítač: volba deníku platí dál',/Uvnitř je text/.test(karta(d,'a').textContent)&&/Jen fotka s nadpisem/.test(karta(d,'c').textContent)&&!karta(d,'c').querySelector('.mym-textmark'));
  console.log('karty me218: kontrol '+pocet+', nesedí '+zle);
  process.exit(zle?1:0);
})();
