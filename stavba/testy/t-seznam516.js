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
  ['jazyk','security','core','emoji','components','gallery','zmeny','odkazy','app'].forEach(n=>{const s=w.document.createElement('script');s.textContent=read(ME+'js/'+n+'.js');w.document.body.appendChild(s);});
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  global.OKNO=w;
  return new Promise(r=>setTimeout(()=>{const d=w.document;
    r({url,denik:w.NOTHINGS_DENIK,cards:d.querySelectorAll('.mym-card').length,neni:!!d.getElementById('denik-neni'),wordmark:(d.querySelector('.mym-wordmark,.mym-wordmark-pub')||{}).textContent,
       paths:[...new Set(paths)],errs:[...new Set(errs)].slice(0,8),title:(d.querySelector('.about-title')||{}).textContent,canEdit:!!d.querySelector('.mym-new'),ucet:(d.getElementById('nothings-ucet')||{textContent:''}).textContent.slice(0,28),footHref:(d.querySelector('#mym-footer-stranky a')||{}).href,href:w.location.href,footer:(d.getElementById('mym-footer')||{}).textContent});},900));
}


let zle=0,pocet=0;const ok=(p,c)=>{pocet++;if(!c)zle++;console.log((c?'ok    | ':'ROZBITO | ')+p);};
const w8=ms=>new Promise(k=>setTimeout(k,ms));
(async()=>{
  global.STRANKY=[{id:'s1',nazev:'About',slug:'about',html:'<p>Who I am and why.</p>',vMenu:true,poradi:10,stav:'publikovano'},
    {id:'s2',nazev:'Links',slug:'links',html:'<p>x</p>',seoPopis:'All my links',vPaticce:true,poradi:20,stav:'publikovano'},
    {id:'s3',nazev:'Secret',slug:'secret',html:'<p>hidden</p>',poradi:30,stav:'publikovano'}];
  // 1) majitel: přehled, zapnout seznam, dát skupinu
  global.META=null;global.ZAPSANO=[];
  let r=await run('https://mercatino.nothings.me/',{docs:[],authUid:'U1'});
  let d=global.OKNO.document;
  const btn=d.querySelector('.mym-mobile-menu-btn');btn&&btn.click();await w8(80);
  const nas=[...d.querySelectorAll('.mym-mobile-menu-pop button')].find(b=>b.textContent.trim()==='Settings');nas&&nas.click();await w8(150);
  const panel=d.querySelector('.mym-prefs');
  ok('v Nastavení je Page list',!!panel&&/Page list/.test(panel.textContent));
  const row=panel?[...panel.querySelectorAll('*')].find(x=>x.children.length&&/^Page list/.test(x.textContent||'')&&x.querySelector('button')):null;
  const yes=row?[...row.querySelectorAll('button')].find(b=>/^(Yes|Ano)$/.test(b.textContent.trim())):null;
  yes&&yes.click();await w8(150);
  const zap=(global.ZAPSANO||[]).filter(z=>/meta$/.test(z.p)&&z.d.strankySeznam).pop();
  ok('zapnutí se zapsalo do meta a seznam jde do menu',!!zap&&zap.d.strankySeznam.zapnuto===true&&zap.d.strankySeznam.vMenu===true);
  const zav=d.querySelector('.mym-prefs-close');zav&&zav.click();await w8(60);
  const btn2=d.querySelector('.mym-mobile-menu-btn');btn2&&btn2.click();await w8(80);
  if(!d.querySelector('.mym-mobile-menu-pop')){btn2.click();await w8(80);}
  const pg=[...d.querySelectorAll('.mym-mobile-menu-pop button')].find(b=>b.textContent.trim()==='Edit pages');pg&&pg.click();await w8(120);
  ok('přehled už nemá vlastní přepínač',!d.querySelector('.pgs-spinac'));
  const radky=[...d.querySelectorAll('.pgs-radek')];
  ok('v přehledu přibyl řádek seznamu',radky.some(x=>/list of pages/.test(x.textContent)));
  // me523: se zapnutým seznamem má nabídka čtyři volby; u samotného seznamu je volba Pages vypnutá
  const rs=radky.find(x=>/list of pages/.test(x.textContent)), rp=radky.find(x=>!/list of pages/.test(x.textContent));
  const otevri=async x=>{x.querySelector('.pgs-kde-stav').click();await w8(60);return [...d.querySelectorAll('.pgs-kde-pop > .pgs-kde-volba')];};
  let vol=rs?await otevri(rs):[];
  ok('volba se jmenuje List only (me615)',vol.some(v=>v.dataset.druh==='seznam'&&/List only/.test(v.textContent)));
  ok('u seznamu je volba Pages vypnutá',vol.length===4&&vol.find(v=>v.dataset.druh==='seznam').getAttribute('aria-disabled')==='true');
  rs&&rs.querySelector('.pgs-kde-stav').click();await w8(60);
  vol=rp?await otevri(rp):[];
  ok('čtyři volby u stránky',vol.length===4);
  global.ZAPSANO=[];const vs=vol.find(v=>v.dataset.druh==='seznam');vs&&vs.click();await w8(150);
  const zapS=(global.ZAPSANO||[]).filter(z=>/meta$/.test(z.p)&&z.d.strankySeznam).pop();
  ok('volba Pages zapíše naSeznamu',!!zapS&&JSON.stringify(zapS.d.strankySeznam.naSeznamu||{}).indexOf('true')!==-1);
  const sk=d.querySelector('.pgs-skupina');
  ok('stránka bez skupiny vyzývá Pick a group',!!sk&&/Pick a group/.test(sk.textContent));
  sk&&sk.click();await w8(60);
  ok('skupina se vybírá z nabídky jako Kde se ukazuje',!!d.querySelector('.pgs-skup-pop'));
  ok('v nabídce není Bez skupiny',!d.querySelector('.pgs-skup-pop [data-skupina=""]')&&!/No group/.test(d.querySelector('.pgs-skup-pop').textContent));
  const pole=d.querySelector('.pgs-skup-pop .pgs-skupina-pole');
  if(pole){const set=Object.getOwnPropertyDescriptor(global.OKNO.HTMLInputElement.prototype,'value').set;set.call(pole,'Shop');pole.dispatchEvent(new global.OKNO.Event('input',{bubbles:true}));await w8(30);
    const pr=d.querySelector('.pgs-skup-pridat');pr&&pr.click();await w8(150);}
  ok('po přidání se nabídka zavře',!d.querySelector('.pgs-skup-pop'));
  const zap2=(global.ZAPSANO||[]).filter(z=>/meta$/.test(z.p)&&z.d.strankySeznam).pop();
  ok('skupina se zapsala',!!zap2&&JSON.stringify(zap2.d.strankySeznam.skupiny||{}).indexOf('Shop')!==-1);
  ok('bez chyb skriptu (majitel)',r.errs.length===0||(console.log(r.errs),false));
  // 2) návštěvník na /pages
  global.META={meta:true,strankySeznam:{zapnuto:true,vPaticce:true,poradi:40,skupiny:{s1:'Me'}}};global.ZAPSANO=[];
  r=await run('https://mercatino.nothings.me/pages',{docs:[]});
  d=global.OKNO.document;await w8(150);
  ok('stránka /pages se ukázala',!!d.querySelector('.sz-stranka'));
  const li=[...d.querySelectorAll('.sz-stranka li')].map(x=>x.textContent);
  ok('ukazuje About a Links, ne Secret',li.length===2&&li.some(t=>/About/.test(t))&&li.some(t=>/Links/.test(t)&&/All my links/.test(t))&&!li.some(t=>/Secret/.test(t)));
  const tabs=[...d.querySelectorAll('.sz-stranka .z-filtr button')].map(b=>b.textContent);
  // me523: název a pod ním popisek, návštěvník bez tužky
  const liL=[...d.querySelectorAll('.sz-stranka li')].find(x=>/Links/.test(x.textContent));
  ok('popisek je pod názvem (vlastní odstavec)',!!liL&&(liL.querySelector('.sz-popis')||{}).textContent==='All my links'&&liL.querySelector('.sz-odkaz').textContent==='Links');
  ok('návštěvník popisek nepřepisuje',!d.querySelector('.sz-popis .zm-tuzka'));
  ok('záložky All, Me, Other',tabs.join(',')==='All,Me,Other');
  const me=[...d.querySelectorAll('.sz-stranka .z-filtr button')].find(b=>b.textContent==='Me');me&&me.click();await w8(60);
  ok('záložka Me zúží seznam',d.querySelectorAll('.sz-stranka li').length===1);
  ok('nadpis All pages a věta',/All pages/.test((d.querySelector('.sz-stranka h1')||{}).textContent||'')&&/besides the posts/.test(d.querySelector('.sz-stranka .zm-uvod').textContent));
  ok('seznam je v patičce',/All pages/.test((d.getElementById('mym-footer-stranky')||{textContent:''}).textContent));
  ok('bez chyb skriptu (návštěvník)',r.errs.length===0||(console.log(r.errs),false));
  // 2a) majitel na /pages přepíše popisek (uloží se do seoPopis stránky)
  global.META={meta:true,strankySeznam:{zapnuto:true,vPaticce:true,poradi:40,skupiny:{s2:'Me'}}};global.ZAPSANO=[];
  r=await run('https://mercatino.nothings.me/pages',{docs:[],authUid:'U1'});d=global.OKNO.document;await w8(150);
  const liA=[...d.querySelectorAll('.sz-stranka li')].find(x=>/About/.test(x.textContent));
  ok('u stránky bez popisku je začátek textu a tužka',!!liA&&/Who I am/.test(liA.textContent)&&!!liA.querySelector('.sz-popis .zm-tuzka'));
  liA&&liA.querySelector('.sz-popis .zm-tuzka').click();await w8(60);
  const ta=d.querySelector('.sz-pole-popis textarea');
  if(ta){const set=Object.getOwnPropertyDescriptor(global.OKNO.HTMLTextAreaElement.prototype,'value').set;set.call(ta,'Kdo jsem');ta.dispatchEvent(new global.OKNO.Event('input',{bubbles:true}));await w8(30);
    const ul=[...d.querySelectorAll('.sz-pole-popis button')].find(b=>b.textContent==='Save');ul&&ul.click();await w8(200);}
  const zapP=(global.ZAPSANO||[]).find(z=>/stranky\/s1$/.test(z.p));
  ok('popisek se zapsal jako seoPopis stránky',!!zapP&&zapP.d.seoPopis==='Kdo jsem'&&zapP.d.nazev==='About');
  // me526: přejmenování skupiny tužkou u nadpisu
  const h2t=d.querySelector('.sz-skupina-nadpis .zm-tuzka');
  ok('u nadpisu skupiny je tužka',!!h2t);
  global.ZAPSANO=[];h2t&&h2t.click();await w8(60);
  const ta2=d.querySelector('.sz-pole-skupina textarea');
  if(ta2){const set=Object.getOwnPropertyDescriptor(global.OKNO.HTMLTextAreaElement.prototype,'value').set;set.call(ta2,'Contact');ta2.dispatchEvent(new global.OKNO.Event('input',{bubbles:true}));await w8(30);
    const ul=[...d.querySelectorAll('.sz-pole-skupina button')].find(b=>b.textContent==='Save');ul&&ul.click();await w8(200);}
  const zapR=(global.ZAPSANO||[]).filter(z=>/meta$/.test(z.p)&&z.d.strankySeznam).pop();
  ok('skupina se přejmenovala u jejích stránek',!!zapR&&zapR.d.strankySeznam.skupiny.s2==='Contact');
  ok('nadpis i záložka mají nový název',/Contact/.test((d.querySelector('.sz-skupina-nadpis')||{}).textContent||'')&&[...d.querySelectorAll('.sz-stranka .z-filtr button')].some(b=>b.textContent==='Contact'));
  ok('bez chyb skriptu (majitel na /pages)',r.errs.length===0||(console.log(r.errs),false));
  // 2b) stránka jen na seznamu (štítek Pages)
  global.META={meta:true,strankySeznam:{zapnuto:true,vPaticce:true,poradi:40,naSeznamu:{s3:true}}};
  r=await run('https://mercatino.nothings.me/pages',{docs:[]});d=global.OKNO.document;await w8(150);
  ok('stránka jen na seznamu se ukáže na /pages',[...d.querySelectorAll('.sz-stranka li')].some(x=>/Secret/.test(x.textContent)));
  ok('a není v patičce',!/Secret/.test((d.getElementById('mym-footer-stranky')||{textContent:''}).textContent));
  // 3) vypnutý seznam: /pages není
  global.META={meta:true,strankySeznam:{zapnuto:false}};
  r=await run('https://mercatino.nothings.me/pages',{docs:[]});d=global.OKNO.document;await w8(150);
  ok('vypnutý seznam se neukáže',!d.querySelector('.sz-stranka'));
  console.log('seznam stránek me516: kontrol '+pocet+', nesedí '+zle);process.exit(zle?1:0);
})();
