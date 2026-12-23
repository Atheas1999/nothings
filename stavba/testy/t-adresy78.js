const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');
const ME=(process.env.ME_DIR||'/home/claude/me')+'/';
let html=fs.readFileSync(ME+'app.html','utf8').replace(/<script[^>]*\ssrc=[^>]*>\s*<\/script>/g,'').replace(/<link[^>]*>/g,'').replace('</head>','<link rel="canonical" href="https://nothings.me/"></head>');
const read=f=>fs.readFileSync(f,'utf8');
const libs=[read('node_modules/react/umd/react.production.min.js'),read('node_modules/react-dom/umd/react-dom.production.min.js'),read('node_modules/dompurify/dist/purify.min.js')];
function run(url,{exists=true,docs=[],authUid=null}={}){
  const errs=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Not implemented/.test(e.message))errs.push('JSDOM '+e.message.slice(0,160))});
  vc.on('error',(...a)=>errs.push('console.error '+String(a[0]).slice(0,200)));vc.on('warn',(...a)=>errs.push('warn '+a.map(String).join(' ').slice(0,200)));
  const dom=new JSDOM(html,{url,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc});const w=dom.window;
  w.matchMedia=w.matchMedia||(()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}}));
  w.scrollTo=()=>{};w.IntersectionObserver=class{observe(){}disconnect(){}unobserve(){}};w.ResizeObserver=class{observe(){}disconnect(){}unobserve(){}};
  const paths=[];const zapisy=[];
  const snapOf=(arr)=>({metadata:{hasPendingWrites:false,fromCache:false},size:arr.length,empty:!arr.length,docs:arr.map(d=>({id:d.id,exists:true,data:()=>({...d})})),forEach(f){this.docs.forEach(f)},docChanges(){return []}});
  const mkQuery=(p,desc)=>{const q={_p:p,where(...a){paths.push(p+' where '+a.join(''));return q},orderBy(){return q},limit(){return q},
    onSnapshot(a,b){const cb=typeof a==='function'?a:b;paths.push(p+' onSnapshot');setTimeout(()=>{try{cb(snapOf(/galerie-v2$/.test(p)?docs:[]))}catch(e){errs.push('snapcb '+e.message)}},5);return ()=>{}},
    get(){paths.push(p+' get');return Promise.resolve(snapOf([]))},
    doc(id){return mkDoc(p+'/'+id)},add(){return Promise.resolve({id:'x'})}};return q};
  const mkDoc=p=>({path:p,_p:p,get(){paths.push(p+' docget');return Promise.resolve(p==='denik/'+w.NOTHINGS_DENIK?{exists,data:()=>({uid:'U1',createdAt:Date.now()-(process.env.STARY?40:1)*86400000})}:{exists:false,data:()=>undefined})},
    onSnapshot(cb){paths.push(p+' doc.onSnapshot');setTimeout(()=>{try{cb({exists:false,id:p.split('/').pop(),data:()=>undefined,metadata:{hasPendingWrites:false}})}catch(e){errs.push('docsnap '+e.message)}},5);return ()=>{}},
    set(d){paths.push(p+' SET');zapisy.push([p,d]);return Promise.resolve()},update(){return Promise.resolve()},delete(){return Promise.resolve()},collection(c){return mkQuery(p+'/'+c)}});
  const fsObj={collection:mkQuery,doc:mkDoc,runTransaction:f=>Promise.resolve(f({get:r=>r.get(),set:(r,d,o)=>{r.set(d,o)},update(){},delete(){}})),batch:()=>({set(){},delete(){},update(){},commit:()=>Promise.resolve()}),enablePersistence:()=>Promise.resolve(),settings(){}};
  w.firebase={apps:[],initializeApp(){},firestore:Object.assign(()=>fsObj,{FieldValue:{serverTimestamp:()=>0,delete:()=>0}})};
  if(authUid){w.localStorage.setItem('nothings-byl-prihlasen','1');const au={currentUser:{uid:authUid,email:'x@example.com'},onAuthStateChanged(cb){setTimeout(()=>cb(au.currentUser),10);return ()=>{}},signOut(){return Promise.resolve()}};w.firebase.auth=Object.assign(()=>au,{GoogleAuthProvider:function(){}});}
  const ev=(c,n)=>{try{w.eval(c)}catch(e){errs.push('EVAL '+n+': '+e.message)}};
  ev(read(ME+'js/denik.js'),'denik');libs.forEach((l,i)=>ev(l,'lib'+i));
  ev(read(ME+'js/config.js').replace(/PASTE_API_KEY/,'k').replace(/"PASTE/g,'"x'),'config');
  // jeden společný rozsah jako u klasických <script>: slepit do jednoho eval nejde kvůli const, proto přes script elementy
  ['jazyk','security','core','emoji','components','gallery','zmeny','odkazy','app'].forEach(n=>{const s=w.document.createElement('script');s.textContent=read(ME+'js/'+n+'.js');w.document.body.appendChild(s);});
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  return {w,errs,zapisy,paths,cekej:ms=>new Promise(r=>setTimeout(r,ms)),konec:()=>dom.window.close()};
}

let chyb=0;const ok=(co,p,n)=>{if(!p)chyb++;console.log((p?'OK   ':'FAIL ')+co+(n!==undefined&&!p?' | '+n:''));};
const meta=w=>({title:w.document.title,canon:(w.document.querySelector('link[rel="canonical"]')||{}).href,desc:(w.document.querySelector('meta[name="description"]')||{}).content,cesta:w.location.pathname+w.location.hash});
(async()=>{
 const docs=()=>[
  {id:'a',date:'2026-11-10',deleted:false,title:'Kavárna',slug:'kavarna',notes:'<p>Dobrá káva &amp; klid na rohu ulice.</p>',createdAt:1,updatedAt:1},
  {id:'b',date:'2026-11-12',deleted:false,title:'',notes:'<p>„Citát.“</p>',createdAt:2,updatedAt:2},
  {id:'c',date:'2026-11-13',deleted:false,title:'Nový článek',notes:'<p>text článku</p>',createdAt:3,updatedAt:3},
  {id:'d',date:'2026-11-14',deleted:false,title:'S vlastním SEO',slug:'vlastni',seoTitulek:'Můj titulek',seoPopis:'Můj popis',notes:'<p>x</p>',createdAt:4,updatedAt:4}];
 let r,m;

 // --- pomocné funkce
 r=run('https://zoli.nothings.me/',{docs:docs()});await r.cekej(400);
 const v=(k)=>r.w.eval(k);
 ok('slug z názvu s diakritikou',v("volnySlugZaznamu('Proč nothings?','x',[],[])")==='proc-nothings');
 ok('obsazená adresa dostane -2',v("volnySlugZaznamu('Kavárna','x',[{id:'a',slug:'kavarna'}],[])")==='kavarna-2');
 ok('vlastní záznam si adresu nechá',v("volnySlugZaznamu('Kavárna','a',[{id:'a',slug:'kavarna'}],[])")==='kavarna');
 ok('adresa stránky deníku je obsazená',v("volnySlugZaznamu('O projektu','x',[],['o-projektu'])")==='o-projektu-2');
 ok('vyhrazené slovo je obsazené',v("volnySlugZaznamu('Admin','x',[],[])")==='admin-2'&&v("volnySlugZaznamu('journal','x',[],[])")==='journal-2');
 ok('prázdný název = žádná adresa',v("volnySlugZaznamu('  ','x',[],[])")===''&&v("volnySlugZaznamu('???','x',[],[])")==='');
 ok('popis se zkrátí na celé slovo',v("popisZeZaznamu({notes:'<p>'+'slovo '.repeat(60)+'</p>'},160)").length<=160&&/…$/.test(v("popisZeZaznamu({notes:'<p>'+'slovo '.repeat(60)+'</p>'},160)")));
 ok('úvod deníku: bez chyb, karty vidět',r.errs.length===0&&r.w.document.querySelectorAll('.mym-card').length>=3,r.errs.join(' ; '));
 const domovTitle=r.w.document.title;r.konec();

 // --- návštěvník otevře adresu záznamu
 r=run('https://zoli.nothings.me/kavarna',{docs:docs()});await r.cekej(500);m=meta(r.w);
 ok('návštěvník: /kavarna otevře záznam',/Kavárna/.test(r.w.document.body.textContent)&&/Dobrá káva/.test(r.w.document.body.textContent)&&!r.w.document.querySelector('.mym-card'),r.w.document.body.textContent.slice(0,200));
 ok('návštěvník: adresa zůstane /kavarna',m.cesta==='/kavarna',m.cesta);
 ok('návštěvník: titulek, popis a canonical záznamu',m.title==='Kavárna · zoli'&&m.desc==='Dobrá káva & klid na rohu ulice.'&&m.canon==='https://zoli.nothings.me/kavarna',JSON.stringify(m));
 ok('návštěvník: nic se nezapisuje, bez chyb',r.zapisy.length===0&&r.errs.length===0,r.errs.join(' ; ')+' '+JSON.stringify(r.zapisy).slice(0,200));
 // zpět do deníku vrátí údaje deníku
 r.w.history.pushState(null,'','/');r.w.dispatchEvent(new r.w.PopStateEvent('popstate'));await r.cekej(200);m=meta(r.w);
 ok('zpět na úvod: údaje deníku se vrátí',m.title===domovTitle&&m.canon==='https://zoli.nothings.me/'&&r.w.document.querySelectorAll('.mym-card').length>=3,JSON.stringify(m));
 // a tlačítkem Zpět zase na záznam
 r.w.history.pushState(null,'','/vlastni');r.w.dispatchEvent(new r.w.PopStateEvent('popstate'));await r.cekej(200);m=meta(r.w);
 ok('přechod na /vlastni: vlastní titulek a popis',m.title==='Můj titulek'&&m.desc==='Můj popis'&&m.canon==='https://zoli.nothings.me/vlastni',JSON.stringify(m));
 r.konec();

 // --- starý odkaz #journal/<id>
 r=run('https://zoli.nothings.me/#journal/a',{docs:docs()});await r.cekej(500);m=meta(r.w);
 ok('starý odkaz #journal/a se přepíše na /kavarna',m.cesta==='/kavarna'&&/Dobrá káva/.test(r.w.document.body.textContent),m.cesta);r.konec();
 r=run('https://zoli.nothings.me/#journal/b',{docs:docs()});await r.cekej(500);m=meta(r.w);
 ok('záznam bez adresy zůstává na #journal/b',m.cesta==='/#journal/b'&&/Citát/.test(r.w.document.body.textContent)&&r.errs.length===0,m.cesta+' '+r.errs.join(';'));r.konec();
 r=run('https://zoli.nothings.me/neexistuje',{docs:docs()});await r.cekej(500);
 ok('neznámá adresa: ukáže se deník, bez chyb',r.w.document.querySelectorAll('.mym-card').length>=3&&r.errs.length===0,r.errs.join(';'));r.konec();
 // zkušební adresa Netlify (deník v cestě)
 r=run('https://amazing-halva-e761bf.netlify.app/zoli/kavarna',{docs:docs()});await r.cekej(500);m=meta(r.w);
 ok('adresa /zoli/kavarna (bez subdomény) otevře záznam',/Dobrá káva/.test(r.w.document.body.textContent)&&m.cesta==='/zoli/kavarna',m.cesta);r.konec();

 // --- vlastník
 r=run('https://zoli.nothings.me/#journal/c',{docs:docs(),authUid:'U1'});await r.cekej(1500);m=meta(r.w);
 const sl=r.zapisy.filter(z=>z[1]&&z[1].slug);
 ok('vlastník: záznam s názvem dostane adresu sám',sl.length>=1&&sl[sl.length-1][1].slug==='novy-clanek'&&/galerie-v2\/c$/.test(sl[sl.length-1][0]),JSON.stringify(r.zapisy.map(z=>[z[0],z[1]&&z[1].slug])).slice(0,300));
 ok('vlastník: adresa v řádku se změní na /novy-clanek',m.cesta==='/novy-clanek',m.cesta);
 const hl=r.w.document.querySelector('.jrn-seo-hlava');
 ok('vlastník: řádek „Adresa a vyhledávače" je v editoru',!!hl&&/zoli\.nothings\.me\/novy-clanek/.test(hl.textContent),hl&&hl.textContent);
 hl.click();await r.cekej(100);
 const pole=r.w.document.querySelectorAll('.jrn-seo-telo input, .jrn-seo-telo textarea');
 ok('vlastník: po otevření tři pole',pole.length===3&&pole[0].value==='novy-clanek',pole.length+' '+(pole[0]&&pole[0].value));
 // ruční změna adresy na obsazenou
 const nastav=(el,h)=>{const d=Object.getOwnPropertyDescriptor(el.tagName==='TEXTAREA'?r.w.HTMLTextAreaElement.prototype:r.w.HTMLInputElement.prototype,'value');d.set.call(el,h);el.dispatchEvent(new r.w.Event('input',{bubbles:true}));};
 pole[0].focus();nastav(pole[0],'Kavárna');await r.cekej(50);pole[1].focus();await r.cekej(1200);m=meta(r.w);
 const po=r.zapisy.filter(z=>z[1]&&z[1].slug).pop();
 ok('vlastník: obsazená adresa se uloží jako kavarna-2',po&&po[1].slug==='kavarna-2'&&m.cesta==='/kavarna-2',(po&&po[1].slug)+' '+m.cesta);
 nastav(pole[1],'Titulek ručně');await r.cekej(50);pole[2].focus();await r.cekej(1200);m=meta(r.w);
 const pt=r.zapisy.filter(z=>z[1]&&z[1].seoTitulek).pop();
 ok('vlastník: titulek se uloží a projeví',pt&&pt[1].seoTitulek==='Titulek ručně'&&m.title==='Titulek ručně',(pt&&pt[1].seoTitulek)+' '+m.title);
 ok('vlastník: bez chyb',r.errs.length===0,r.errs.join(' ; '));r.konec();

 r=run('https://zoli.nothings.me/#journal/b',{docs:docs(),authUid:'U1'});await r.cekej(1200);
 ok('vlastník: záznam bez názvu adresu nedostane',r.zapisy.filter(z=>z[1]&&z[1].slug).length===0&&meta(r.w).cesta==='/#journal/b'&&r.errs.length===0,JSON.stringify(r.zapisy).slice(0,200)+r.errs.join(';'));r.konec();
 r=run('https://zoli.nothings.me/kavarna',{docs:docs(),authUid:'U1'});await r.cekej(1200);
 ok('vlastník: záznam s adresou se při otevření nepřepisuje',r.zapisy.filter(z=>/galerie-v2\/a$/.test(z[0])).length===0&&!!r.w.document.querySelector('.jrn-seo-hlava'),JSON.stringify(r.zapisy.map(z=>z[0])));r.konec();

 console.log(chyb?'\nCHYB: '+chyb:'\nVše v pořádku.');process.exit(chyb?1:0);
})();
