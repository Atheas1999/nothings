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
    onSnapshot(a,b){const cb=typeof a==='function'?a:b;paths.push(p+' onSnapshot');setTimeout(()=>{try{cb(snapOf(/galerie-v2$/.test(p)?docs:(/\/stranky$/.test(p)?(global.STRANKY||[]):(/\/stranky-koncepty$/.test(p)?(global.KONCEPTY||[]):(/\/logy\/[^/]+\/zapisy$/.test(p)?(global.LOGY||[]):(/\/nyni\/[^/]+\/radky$/.test(p)?(global.NYNI||[]):[]))))))}catch(e){errs.push('snapcb '+e.message)}},5);return ()=>{}},
    get(){paths.push(p+' get');return Promise.resolve(snapOf([]))},
    doc(id){return mkDoc(p+'/'+id)},add(){return Promise.resolve({id:'x'})}};return q};
  const mkDoc=p=>({path:p,_p:p,get(){paths.push(p+' docget');return Promise.resolve(p==='denik/'+w.NOTHINGS_DENIK?{exists,data:()=>({uid:'U1',createdAt:Date.now()-(process.env.STARY?40:1)*86400000})}:{exists:false,data:()=>undefined})},
    onSnapshot(cb){paths.push(p+' doc.onSnapshot');setTimeout(()=>{try{const M=/galerie-v2\/meta$/.test(p)&&global.META;cb({exists:!!M,id:p.split('/').pop(),data:()=>M||undefined,metadata:{hasPendingWrites:false}})}catch(e){errs.push('docsnap '+e.message)}},5);return ()=>{}},
    set(d){paths.push(p+' SET');global.ZAPSANO=(global.ZAPSANO||[]).concat([{p,d}]);return Promise.resolve()},update(d){paths.push(p+' UPDATE');global.UPRAVENO=(global.UPRAVENO||[]).concat([{p,d}]);return Promise.resolve()},delete(){paths.push(p+' DELETE');global.SMAZANO=(global.SMAZANO||[]).concat([p]);return Promise.resolve()},collection(c){return mkQuery(p+'/'+c)}});
  const fsObj={collection:mkQuery,doc:mkDoc,runTransaction:f=>Promise.resolve(f({get:r=>r.get(),set:(r,d,o)=>{r.set(d,o)},update(){},delete(){}})),batch:()=>({set(){},delete(r){global.SMAZANO=(global.SMAZANO||[]).concat([r.path])},update(r,d){global.UPRAVENO=(global.UPRAVENO||[]).concat([{p:r.path,d}])},commit:()=>Promise.resolve()}),enablePersistence:()=>Promise.resolve(),settings(){}};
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
const p2=n=>String(n).padStart(2,'0');
const den=d=>{const x=new Date();x.setHours(12,0,0,0);x.setDate(x.getDate()-d);return x.getFullYear()+'-'+p2(x.getMonth()+1)+'-'+p2(x.getDate());};
const dnes=den(0);
const nastav=(el,v)=>{const W=global.OKNO;const proto=el.tagName==='TEXTAREA'?W.HTMLTextAreaElement.prototype:(el.tagName==='SELECT'?W.HTMLSelectElement.prototype:W.HTMLInputElement.prototype);Object.getOwnPropertyDescriptor(proto,'value').set.call(el,v);el.dispatchEvent(new W.Event('input',{bubbles:true}));el.dispatchEvent(new W.Event('change',{bubbles:true}));};
const tlac=(koren,re)=>[...koren.querySelectorAll('button')].find(b=>re.test(b.textContent));
(async()=>{
  global.STRANKY=[{id:'s1',nazev:'About',slug:'about',html:'<p>Me.</p>',vMenu:true,poradi:10},
    {id:'s9',nazev:'kultura',slug:'kultura',html:'',poradi:20,log:{zalozky:['Films'],uvod:''}},
    {id:'n1',nazev:'Now',slug:'now',html:'',vMenu:true,poradi:30,now:{uvod:'Short winter days.',skupiny:['Focused on','Reading','Empty'],log:'s9'}}];
  global.LOGY=[];
  global.NYNI=[
    {id:'r1',skupina:'Focused on',text:'Making nothings calm.',od:dnes,poradi:10,zmeneno:Date.now()},
    {id:'r2',skupina:'Reading',text:'Stoner by John Williams.',od:den(60),poradi:20,zmeneno:Date.now()-200*86400000,odkazy:[{t:'Stoner',u:'https://example.com/s'}]},
    {id:'r3',skupina:'Reading',text:'The Hare with Amber Eyes.',od:den(5),poradi:10,zmeneno:Date.now()-5*86400000}];
  global.META=null;global.ZAPSANO=[];global.UPRAVENO=[];global.SMAZANO=[];
  // 1) visitor
  let r=await run('https://mercatino.nothings.me/now',{docs:[]});
  let d=global.OKNO.document;
  ok('návštěvník vidí stránku Now',!!d.querySelector('.nw-stranka'));
  ok('řádky se načetly z nyni/n1/radky',r.paths.some(p=>/nyni\/n1\/radky onSnapshot/.test(p)));
  ok('štítek now · updated',/^now · updated /.test((d.querySelector('.zm-stitek')||{}).textContent||''));
  ok('nadpis Now',/^Now/.test((d.querySelector('.zm-nadpis')||{}).textContent||''));
  ok('úvodní věta',/Short winter days\./.test((d.querySelector('.zm-uvod')||{}).textContent||''));
  const nadpisy=[...d.querySelectorAll('.nw-skupina h2')].map(x=>x.textContent);
  ok('skupiny bez prázdné ('+nadpisy.join(',')+')',nadpisy.join(',')==='Focused on,Reading');
  const radky=[...d.querySelectorAll('.nw-radek')];
  ok('tři řádky',radky.length===3);
  ok('pořadí ve skupině podle poradi',/Hare/.test(radky[1].textContent)&&/Stoner/.test(radky[2].textContent));
  ok('stáří od začátku: for 2 months',/for 2 months/.test(radky[2].querySelector('.nw-jak-dlouho').textContent));
  ok('me788: stáří stojí nad textem jako první věc řádku',radky.every(x=>x.firstElementChild===x.querySelector('.nw-jak-dlouho')&&x.firstChild===x.firstElementChild)&&!d.querySelector('.nw-mezera'));
  ok('dnešní řádek: since today',/since today/.test(radky[0].textContent));
  ok('starý řádek vybledl jen do čitelné barvy',radky[2].style.color==='rgb(130, 115, 96)');
  ok('čerstvý řádek tmavý',radky[0].style.color==='rgb(79, 67, 54)');
  ok('odkaz na slovech',!!radky[2].querySelector('a.zm-odkaz.je-ven'));
  ok('dole jen sousedé z menu, odkaz na Log ani na vysvětlení now stránky už ne (me755)',[...d.querySelectorAll('.ss-pata a')].map(a=>a.textContent).join()==='← About'&&!d.querySelector('.nw-pata')&&!d.querySelector('main a[href*="nownownow"]'));
  ok('návštěvník nemá úpravy',!d.querySelector('.zm-tuzka')&&!d.querySelector('.nw-plus')&&!d.querySelector('.nw-log-volba')&&!d.querySelector('.nw-uchop'));
  ok('bez chyb (návštěvník)',!r.errs.length||console.log(r.errs)||false);
  // 2) owner
  global.ZAPSANO=[];global.SMAZANO=[];global.UPRAVENO=[];
  r=await run('https://mercatino.nothings.me/now',{docs:[],authUid:'U1'});
  d=global.OKNO.document;await w8(200);
  ok('majitel vidí i prázdnou skupinu',[...d.querySelectorAll('.nw-skupina h2')].some(x=>/Empty/.test(x.textContent)));
  ok('majitel má tužky a + Line',d.querySelectorAll('.nw-radek .zm-tuzka').length===3&&d.querySelectorAll('.nw-skupina .nw-plus').length===3);
  ok('úchyt jen ve skupině s víc řádky',d.querySelectorAll('.nw-uchop').length===2);
  const navrhy=[...d.querySelectorAll('.nw-navrhy button')].map(b=>b.textContent);
  ok('+ Group nabízí jen nepoužité názvy',navrhy.indexOf('Reading')===-1&&navrhy.indexOf('Watching')!==-1&&/Your own/.test(navrhy.join(',')));
  ok('volba Logu pro hotové řádky',!!d.querySelector('.nw-log-volba select')&&d.querySelector('.nw-log-volba select').value==='s9');
  // add a line to Focused on
  d.querySelector('.nw-skupina .nw-plus').click();await w8(50);
  const ta=d.querySelector('.nw-pole textarea');
  ok('pole nového řádku',!!ta);
  nastav(ta,'Fixing one small thing a day.');await w8(30);
  tlac(d.querySelector('.nw-pole'),/^Save$|^Uložit$/).click();await w8(150);
  const z=(global.ZAPSANO||[]).filter(x=>/nyni\/n1\/radky\//.test(x.p)).pop();
  ok('nový řádek jde do volného r4',!!z&&z.p.endsWith('/nyni/n1/radky/r4'));
  ok('nový řádek má jen povolená pole',!!z&&Object.keys(z.d).sort().join(',')==='createdAt,od,poradi,skupina,text,updatedAt,zmeneno');
  ok('nový řádek ve skupině Focused on, dnešní začátek, za posledním',!!z&&z.d.skupina==='Focused on'&&z.d.od===dnes&&z.d.poradi===20&&z.d.text==='Fixing one small thing a day.');
  // me629: links right in the field: underlined in the mirror, Unlink when the cursor is inside
  {const st=[...d.querySelectorAll('.nw-radek')].find(x=>/Stoner/.test(x.textContent));st.querySelector('.zm-tuzka').click();await w8(50);
   const u=d.querySelector('.nw-pole .zm-zrcadlo u');
   ok('odkaz podtržený přímo v poli',!!u&&u.textContent==='Stoner'&&/example\.com/.test(u.getAttribute('data-u')));
   ok('pod textem už není seznam odkazů',!d.querySelector('.nw-pole .zm-odkazy'));
   const t=d.querySelector('.nw-pole textarea');t.focus();t.setSelectionRange(2,2);t.dispatchEvent(new global.OKNO.MouseEvent('mouseup',{bubbles:true}));await w8(30);
   const lb=d.querySelector('.nw-pole .zm-tl-odkaz');
   ok('kurzor v odkazu: tlačítko Unlink',/Unlink/.test(lb.textContent));
   lb.click();await w8(30);
   ok('Unlink odkaz odebere',!d.querySelector('.nw-pole .zm-zrcadlo u')&&/Link/.test(lb.textContent)&&!/Unlink/.test(lb.textContent));
   tlac(d.querySelector('.nw-pole'),/^Cancel$|^Zrušit$/).click();await w8(50);}
  // done: Stoner goes to the Log
  global.ZAPSANO=[];
  const stoner=[...d.querySelectorAll('.nw-radek')].find(x=>/Stoner/.test(x.textContent));
  stoner.querySelector('.zm-tuzka').click();await w8(50);
  const hot=tlac(d.querySelector('.nw-pole'),/^Done$|^Hotovo$/);
  ok('u řádku je Done (Log je vybraný)',!!hot);
  hot&&hot.click();await w8(250);
  const zl=(global.ZAPSANO||[]).filter(x=>/logy\/s9\/zapisy\//.test(x.p)).pop();
  ok('Done zapíše do Logu kultura dnes',!!zl&&zl.p.endsWith('/logy/s9/zapisy/'+dnes+'-1'));
  ok('zápis nese text, začátek a odkaz',!!zl&&/^Stoner by John Williams\. \(.+ to .+\)$/.test(zl.d.text)&&zl.d.odkazy&&zl.d.odkazy[0].t==='Stoner');
  ok('Done řádek smaže',(global.SMAZANO||[]).some(p=>/nyni\/n1\/radky\/r2$/.test(p)));
  // edit only the start date: zmeneno must not be refreshed
  global.UPRAVENO=[];
  const hare=[...d.querySelectorAll('.nw-radek')].find(x=>/Hare/.test(x.textContent));
  hare.querySelector('.zm-tuzka').click();await w8(50);
  nastav(d.querySelector('.nw-pole .nw-od input'),den(30));await w8(30);
  ok('změna začátku se ukáže v poli',/for 4 weeks/.test(d.querySelector('.nw-pole .nw-od').textContent));
  tlac(d.querySelector('.nw-pole'),/^Save$|^Uložit$/).click();await w8(150);
  const u=(global.UPRAVENO||[]).filter(x=>/nyni\/n1\/radky\/r3$/.test(x.p)).pop();
  ok('nové datum začátku uloženo',!!u&&u.d.od===den(30));
  ok('jen datum: zmeneno se neobnoví',!!u&&!('zmeneno' in u.d));
  // add a group
  global.ZAPSANO=[];
  tlac(d.querySelector('.nw-navrhy'),/^Watching$/).click();await w8(200);
  const st=(global.ZAPSANO||[]).filter(x=>/stranky(-koncepty)?\/n1$/.test(x.p)).pop();
  ok('nová skupina uložena na stránku ('+(st&&JSON.stringify(st.d.now))+')',!!st&&st.d.now&&st.d.now.skupiny.join(',')==='Focused on,Reading,Empty,Watching'&&st.d.now.log==='s9');
  ok('stránka si nechala název a adresu',!!st&&st.d.nazev==='Now'&&st.d.slug==='now');
  // rename a group renames its lines
  global.ZAPSANO=[];global.UPRAVENO=[];
  const W=global.OKNO;
  ok('core: cistyNow ořízne skupiny na 6 a zahodí špatné id Logu',(()=>{const c=W.eval("cistyNow({skupiny:['a','b','c','d','e','f','g','a'],uvod:'x',log:'bad id!'})");return c.skupiny.length===6&&c.log==='';})());
  ok('core: strankaKZapisu nese now',W.eval("JSON.stringify(strankaKZapisu({nazev:'Now',slug:'now',now:{skupiny:['A'],uvod:'',log:''}}).now)")==='{"uvod":"","skupiny":["A"],"log":"","fotky":[]}');
  ok('bez chyb (majitel)',!r.errs.length||console.log(r.errs)||false);
  console.log('t-now627: pokusů '+pocet+', nesedí '+zle);
  process.exit(zle?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
