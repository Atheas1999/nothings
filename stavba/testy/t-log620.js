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
    onSnapshot(a,b){const cb=typeof a==='function'?a:b;paths.push(p+' onSnapshot');setTimeout(()=>{try{cb(snapOf(/galerie-v2$/.test(p)?docs:(/\/stranky$/.test(p)?(global.STRANKY||[]):(/\/stranky-koncepty$/.test(p)?(global.KONCEPTY||[]):(/\/logy\/[^/]+\/zapisy$/.test(p)?(global.LOGY||[]):[])))))}catch(e){errs.push('snapcb '+e.message)}},5);return ()=>{}},
    get(){paths.push(p+' get');return Promise.resolve(snapOf([]))},
    doc(id){return mkDoc(p+'/'+id)},add(){return Promise.resolve({id:'x'})}};return q};
  const mkDoc=p=>({path:p,_p:p,get(){paths.push(p+' docget');return Promise.resolve(p==='denik/'+w.NOTHINGS_DENIK?{exists,data:()=>({uid:'U1',createdAt:Date.now()-(process.env.STARY?40:1)*86400000})}:{exists:false,data:()=>undefined})},
    onSnapshot(cb){paths.push(p+' doc.onSnapshot');setTimeout(()=>{try{const M=/galerie-v2\/meta$/.test(p)&&global.META;cb({exists:!!M,id:p.split('/').pop(),data:()=>M||undefined,metadata:{hasPendingWrites:false}})}catch(e){errs.push('docsnap '+e.message)}},5);return ()=>{}},
    set(d){paths.push(p+' SET');global.ZAPSANO=(global.ZAPSANO||[]).concat([{p,d}]);return Promise.resolve()},update(d){paths.push(p+' UPDATE');global.UPRAVENO=(global.UPRAVENO||[]).concat([{p,d}]);return Promise.resolve()},delete(){return Promise.resolve()},collection(c){return mkQuery(p+'/'+c)}});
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
const dnes=(()=>{const d=new Date();const p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());})();
(async()=>{
  global.STRANKY=[{id:'s1',nazev:'About',slug:'about',html:'<p>Me.</p>',vMenu:true,poradi:10},
    {id:'s9',nazev:'Films',slug:'films',html:'',vMenu:true,poradi:20,log:{zalozky:['Watched','Rewatch','Loved'],uvod:'What I watched.'}}];
  global.LOGY=[{id:'2026-12-10-1',zalozka:'Watched',text:'Perfect Days.\nQuiet and kind.',den:'2026-12-10'},
    {id:'2026-12-07-1',zalozka:'Loved',text:'Columbus.',den:'2026-12-07',odkazy:[{t:'Columbus',u:'https://example.com/c'}]},
    {id:'2026-12-07-2',zalozka:'Gone',text:'Old tab note.',den:'2026-12-07'}];
  global.META=null;global.ZAPSANO=[];global.UPRAVENO=[];
  // 1) návštěvník
  let r=await run('https://mercatino.nothings.me/films',{docs:[]});
  let d=global.OKNO.document;
  ok('návštěvník vidí stránku Logu',!!d.querySelector('.lg-stranka'));
  ok('nadpis Films a věta',(d.querySelector('.zm-nadpis')||{}).textContent==='Films'&&/What I watched\./.test((d.querySelector('.zm-uvod')||{}).textContent||''));
  ok('popisek a log',/a log/.test((d.querySelector('.zm-stitek')||{}).textContent||''));
  ok('zápisy se načetly z logy/s9/zapisy',r.paths.some(p=>/logy\/s9\/zapisy onSnapshot/.test(p)));
  const filtr=[...d.querySelectorAll('.lg-filtr button')].map(b=>b.textContent);
  ok('filtr návštěvníka: All a jen použité záložky ('+filtr.join(',')+')',filtr.join(',')==='All,Watched,Loved');
  ok('dva dny',d.querySelectorAll('.lg-stranka .f-sekce').length===2);
  const radky=[...d.querySelectorAll('.lg-radek')];
  ok('tři zápisy',radky.length===3);
  const st=radky[0].querySelector('.lg-stitek');
  ok('me782: záložka stojí nad zápisem jako štítek, bez dvojtečky',!!st&&st.textContent==='Watched'&&radky[0].firstChild===st&&!/Watched:/.test(radky[0].textContent));
  ok('nový řádek v textu zůstal',/Perfect Days\.\nQuiet/.test(radky[0].textContent));
  const stary=radky.find(x=>/Old tab note/.test(x.textContent)),col=radky.find(x=>/Columbus/.test(x.textContent));
  ok('zápis smazané záložky bez štítku',!!stary&&stary.textContent.indexOf('Gone')===-1);
  ok('v jednom dni pozdější zápis nahoře',radky[1]===stary);
  ok('odkaz ven na slovech',!!col&&!!col.querySelector('a.zm-odkaz.je-ven'));
  ok('návštěvník nemá pole ani tužky',!d.querySelector('.lg-pole')&&!d.querySelector('.zm-tuzka'));
  const lov=[...d.querySelectorAll('.lg-filtr button')].find(b=>b.textContent==='Loved');lov&&lov.click();await w8(50);
  ok('filtr Loved ukáže jen jeden zápis',d.querySelectorAll('.lg-radek').length===1);
  ok('me783: štítek zůstává i ve vybrané záložce',(d.querySelector('.lg-stitek')||{}).textContent==='Loved'&&/Columbus/.test(d.querySelector('.lg-radek').textContent));
  const vse=[...d.querySelectorAll('.lg-filtr button')].find(b=>b.textContent==='All');vse&&vse.click();await w8(50);
  ok('me782: po návratu na All jsou štítky u obou zápisů se záložkou',d.querySelectorAll('.lg-stitek').length===2);
  ok('bez chyb (návštěvník)',!r.errs.length||console.log(r.errs)||false);
  // 2) majitel
  global.ZAPSANO=[];
  r=await run('https://mercatino.nothings.me/films',{docs:[],authUid:'U1'});
  d=global.OKNO.document;await w8(200);
  ok('majitel má pole pro zápis',!!d.querySelector('.lg-pole textarea'));
  const zal=[...d.querySelectorAll('.lg-pole .zm-druhy button')].map(b=>b.textContent);
  ok('v poli všechny záložky a + tab ('+zal.join(',')+')',zal.join(',')==='Watched,Rewatch,Loved,+ tab');
  ok('majitel vidí Edit tabs',!!d.querySelector('.lg-uprav-zal'));
  ok('filtr majitele: všechny záložky',[...d.querySelectorAll('.lg-filtr > button:not(.lg-uprav-zal)')].map(b=>b.textContent).join(',')==='All,Watched,Rewatch,Loved');
  const ta=d.querySelector('.lg-pole textarea');
  const nastav=(el,v)=>{const pr=Object.getOwnPropertyDescriptor(global.OKNO.HTMLTextAreaElement.prototype,'value').set;pr.call(el,v);el.dispatchEvent(new global.OKNO.Event('input',{bubbles:true}));};
  nastav(ta,'Past Lives.\nLater.');await w8(30);
  const rew=[...d.querySelectorAll('.lg-pole .zm-druhy button')].find(b=>b.textContent==='Rewatch');rew&&rew.click();await w8(30);
  const tl=[...d.querySelectorAll('.lg-pole .zm-tl')].find(b=>/Add|Zapsat|Note/.test(b.textContent))||d.querySelector('.lg-pole .zm-tl');tl&&tl.click();await w8(150);
  const zap=(global.ZAPSANO||[]).filter(z=>/logy\/s9\/zapisy\//.test(z.p)).pop();
  ok('zápis jde do logy/s9/zapisy/'+dnes+'-1',!!zap&&zap.p.endsWith('/logy/s9/zapisy/'+dnes+'-1'));
  ok('zápis má záložku Rewatch a text s řádkem',!!zap&&zap.d.zalozka==='Rewatch'&&zap.d.text==='Past Lives.\nLater.');
  ok('zápis nemá pole navíc',!!zap&&Object.keys(zap.d).sort().join(',')==='createdAt,den,text,updatedAt,zalozka');
  // me621: starší datum
  global.ZAPSANO=[];
  const ta2=d.querySelector('.lg-pole textarea');nastav(ta2,'Old film.');await w8(30);
  const di=d.querySelector('.lg-den input');
  ok('pole má volbu data (Today)',!!di&&/Today|Dnes/.test(d.querySelector('.lg-den').textContent));
  if(di){const pr=Object.getOwnPropertyDescriptor(global.OKNO.HTMLInputElement.prototype,'value').set;pr.call(di,'2025-03-14');di.dispatchEvent(new global.OKNO.Event('input',{bubbles:true}));di.dispatchEvent(new global.OKNO.Event('change',{bubbles:true}));}
  await w8(30);
  ok('po výběru se ukáže datum',/14 March 2025/.test(d.querySelector('.lg-den').textContent));
  const tl2=d.querySelector('.lg-pole .zm-tl');tl2&&tl2.click();await w8(150);
  const zap2=(global.ZAPSANO||[]).filter(z=>/logy\/s9\/zapisy\//.test(z.p)).pop();
  ok('zápis se starším datem jde do 2025-03-14-1',!!zap2&&zap2.p.endsWith('/zapisy/2025-03-14-1')&&zap2.d.den==='2025-03-14');
  ok('po uložení je datum zase dnes',/Today|Dnes/.test(d.querySelector('.lg-den').textContent));
  // budoucí datum se nepustí
  if(di){const pr=Object.getOwnPropertyDescriptor(global.OKNO.HTMLInputElement.prototype,'value').set;pr.call(di,'2999-01-01');di.dispatchEvent(new global.OKNO.Event('input',{bubbles:true}));}
  await w8(30);
  ok('budoucí datum se vrátí na dnes',/Today|Dnes/.test(d.querySelector('.lg-den').textContent));
  // úprava záložek: přejmenovat Watched → Seen
  const ez=d.querySelector('.lg-uprav-zal');ez&&ez.click();await w8(50);
  const inp=d.querySelector('.lg-zu-seznam input');
  if(inp){const pr=Object.getOwnPropertyDescriptor(global.OKNO.HTMLInputElement.prototype,'value').set;pr.call(inp,'Seen');inp.dispatchEvent(new global.OKNO.Event('input',{bubbles:true}));}
  await w8(30);
  const ul=[...d.querySelectorAll('.lg-zalozky-uprava .zm-tl')].pop();ul&&ul.click();await w8(200);
  const str=(global.ZAPSANO||[]).filter(z=>/stranky(-koncepty)?\/s9$/.test(z.p)).pop();
  ok('záložky se uložily na stránku ('+(str&&JSON.stringify(str.d.log))+')',!!str&&str.d.log&&str.d.log.zalozky.join(',')==='Seen,Rewatch,Loved');
  ok('stránka si nechala html a název',!!str&&str.d.nazev==='Films'&&str.d.html==='');
  console.log('t-log620: pokusů '+pocet+', nesedí '+zle);
  process.exit(zle?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
