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
    onSnapshot(a,b){const cb=typeof a==='function'?a:b;paths.push(p+' onSnapshot');setTimeout(()=>{try{cb(snapOf(/galerie-v2$/.test(p)?docs:(/\/stranky$/.test(p)?(global.STRANKY||[]):(/\/stranky-koncepty$/.test(p)?(global.KONCEPTY||[]):(/\/logy\/[^/]+\/zapisy$/.test(p)?(global.LOGY||[]):(/\/nyni\/[^/]+\/radky$/.test(p)?(global.NYNI||[]):(/\/odkazy\/[^/]+\/radky$/.test(p)?(global.ODKAZY||[]):[])))))))}catch(e){errs.push('snapcb '+e.message)}},5);return ()=>{}},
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
  ['jazyk','security','core','emoji','components','gallery','zmeny','app'].forEach(n=>{const s=w.document.createElement('script');s.textContent=read(ME+'js/'+n+'.js');w.document.body.appendChild(s);});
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
  const DEN=86400000;
  const STR=()=>[{id:'s1',nazev:'About',slug:'about',html:'<p>Me.</p>',vMenu:true,poradi:10},
    {id:'s9',nazev:'Notes',slug:'notes',html:'',poradi:20,log:{zalozky:['Films'],uvod:''}},
    {id:'l1',nazev:'Links',slug:'links',html:'',vMenu:true,poradi:30,links:{uvod:'Places I keep coming back to.',skupiny:['Blogs','Tools','Empty'],log:'s9'}}];
  const ODK=()=>[
    {id:'o1',skupina:'Blogs',nazev:'A quiet notebook',adresa:'https://quiet.example.com/',poznamka:'Short notes about slow days.',poradi:20,createdAt:Date.now()-90*DEN,updatedAt:Date.now()-90*DEN},
    {id:'o2',skupina:'Blogs',nazev:'Field recordings',adresa:'https://www.fieldrecordings.example.com/a',poradi:10,createdAt:Date.now()-200*DEN,updatedAt:Date.now()-3*DEN},
    {id:'o3',skupina:'Tools',nazev:'IndieWeb',adresa:'https://indieweb.org/',poznamka:'Own your corner of the web.',poradi:10,createdAt:Date.now()-2*DEN,updatedAt:Date.now()-2*DEN},
    {id:'o5',skupina:'Tools',nazev:'Bad',adresa:'javascript:alert(1)',poradi:20,createdAt:Date.now(),updatedAt:Date.now()},
    {id:'o6',skupina:'Gone',nazev:'Orphan',adresa:'https://orphan.example.com/',poradi:10,createdAt:Date.now(),updatedAt:Date.now()}];
  global.STRANKY=STR();global.ODKAZY=ODK();global.LOGY=[];global.NYNI=[];
  global.META=null;global.ZAPSANO=[];global.UPRAVENO=[];global.SMAZANO=[];
  // 1) visitor
  let r=await run('https://mercatino.nothings.me/links',{docs:[]});
  let d=global.OKNO.document;
  ok('návštěvník vidí stránku Links',!!d.querySelector('.ln-stranka'));
  ok('vypadá jako Now (stejná třída stránky)',!!d.querySelector('.nw-stranka.ln-stranka'));
  ok('odkazy se načetly z odkazy/l1/radky',r.paths.some(p=>/odkazy\/l1\/radky onSnapshot/.test(p)));
  ok('štítek links · updated',/^links · updated /.test((d.querySelector('.zm-stitek')||{}).textContent||''));
  ok('štítek počítá od poslední změny (2 days ago)',/updated 2 days ago$/.test((d.querySelector('.zm-stitek')||{}).textContent||''));
  ok('nadpis Links',/^Links/.test((d.querySelector('.zm-nadpis')||{}).textContent||''));
  ok('úvodní věta',/Places I keep coming back to\./.test((d.querySelector('.zm-uvod')||{}).textContent||''));
  let nadpisy=[...d.querySelectorAll('.nw-skupina h2')].map(x=>x.textContent);
  ok('skupiny bez prázdné ('+nadpisy.join(',')+')',nadpisy.join(',')==='Blogs,Tools');
  let radky=[...d.querySelectorAll('.ln-radek')];
  ok('tři odkazy (javascript: a odkaz bez skupiny se neukážou): '+radky.length,radky.length===3);
  ok('nikde žádná adresa javascript:',!/javascript:/i.test(d.querySelector('.zm-main').innerHTML));
  ok('pořadí ve skupině podle poradi',/Field recordings/.test(radky[0].textContent)&&/quiet notebook/.test(radky[1].textContent));
  const a0=radky[1].querySelector('a.ln-nazev');
  ok('název je odkaz ven v nové kartě',!!a0&&a0.getAttribute('href')==='https://quiet.example.com/'&&a0.target==='_blank'&&/nofollow/.test(a0.rel)&&/noopener/.test(a0.rel));
  ok('poznámka na vlastním řádku pod názvem',(radky[1].querySelector('.ln-poznamka')||{}).textContent==='Short notes about slow days.'&&!radky[1].querySelector('.ln-domena'));
  ok('bez poznámky doména bez www',(radky[0].querySelector('.ln-domena')||{}).textContent==='fieldrecordings.example.com'&&!radky[0].querySelector('.ln-poznamka'));
  ok('žádné obrázky',!d.querySelector('.zm-main img'));
  ok('tečka jen u odkazu z posledních 30 dní',d.querySelectorAll('.ln-radek > .ln-tecka').length===1&&!!radky[2].querySelector('.ln-tecka')&&radky[2].classList.contains('je-novy'));
  ok('legenda k tečce',/added in the last 30 days/.test((d.querySelector('.ln-legenda')||{}).textContent||''));
  const zal=()=>[...d.querySelectorAll('nav.z-filtr button')];
  ok('záložky jako v Logu: All a skupiny s odkazy',zal().map(b=>b.textContent).join(',')==='All,Blogs,Tools'&&zal()[0].classList.contains('on')&&!!d.querySelector('nav.z-filtr.lg-rada'));
  zal()[2].click();await w8(40);
  ok('klepnutí na Tools ukáže jen Tools',[...d.querySelectorAll('.nw-skupina h2')].map(x=>x.textContent).join(',')==='Tools'&&zal()[2].classList.contains('on')&&d.querySelectorAll('.ln-radek').length===1);
  zal()[0].click();await w8(40);
  ok('All vrátí všechno',d.querySelectorAll('.ln-radek').length===3);
  ok('návštěvník nemá úpravy',!d.querySelector('.zm-tuzka')&&!d.querySelector('.ln-pridej')&&!d.querySelector('.nw-log-volba')&&!d.querySelector('.nw-uchop')&&!d.querySelector('.nw-nova'));
  ok('nic se nepočítá (žádné číslo u skupin ani odkazů)',![...d.querySelectorAll('.nw-skupina h2, nav.z-filtr button')].some(x=>/\d/.test(x.textContent)));
  ok('bez chyb (návštěvník)',!r.errs.length||console.log(r.errs)||false);
  // 1b) one group = no tabs; no new link = no legend
  global.STRANKY=STR();global.STRANKY[2].links.skupiny=['Blogs'];global.ODKAZY=ODK().slice(0,2);
  r=await run('https://mercatino.nothings.me/links',{docs:[]});d=global.OKNO.document;
  ok('jedna skupina: řada záložek není',!d.querySelector('nav.z-filtr'));
  ok('žádný nový odkaz: legenda není',!d.querySelector('.ln-legenda')&&!d.querySelector('.ln-tecka'));
  // 1c) empty page for a visitor
  global.ODKAZY=[];
  r=await run('https://mercatino.nothings.me/links',{docs:[]});d=global.OKNO.document;
  ok('prázdná stránka: návštěvník vidí jen tichou větu, ne ukázku',!!d.querySelector('.zm-prazdno')&&!d.querySelector('.uk-ukazka'));
  // 2) owner
  global.STRANKY=STR();global.ODKAZY=ODK();global.ZAPSANO=[];global.SMAZANO=[];global.UPRAVENO=[];
  r=await run('https://mercatino.nothings.me/links',{docs:[],authUid:'U1'});
  d=global.OKNO.document;await w8(200);
  ok('majitel vidí i prázdnou skupinu',[...d.querySelectorAll('.nw-skupina h2')].some(x=>/Empty/.test(x.textContent)));
  ok('majitel má tužku u každého odkazu a pole u každé skupiny',d.querySelectorAll('.ln-radek .zm-tuzka').length===3&&d.querySelectorAll('.ln-pridej').length===3);
  ok('úchyt jen ve skupině s víc odkazy',d.querySelectorAll('.nw-uchop').length===2);
  const navrhy=[...d.querySelectorAll('.nw-navrhy button')].map(b=>b.textContent);
  ok('+ Group nabízí názvy pro odkazy a jen nepoužité ('+navrhy.join(',')+')',navrhy.indexOf('Blogs')===-1&&navrhy.indexOf('Tools')===-1&&navrhy.indexOf('Friends')!==-1&&navrhy.indexOf('Reading')!==-1&&navrhy.indexOf('Focused on')===-1&&/Your own/.test(navrhy.join(',')));
  ok('me674: žádná volba Logu pro celou stránku',!d.querySelector('.nw-log-volba'));
  ok('žádné tmavé tlačítko, akce jsou tichá slova',!d.querySelector('.zm-main .mym-new')&&!d.querySelector('.zm-main button.bg-ink'));
  // add a link by pasting an address without https://
  const pole=()=>[...d.querySelectorAll('.ln-pridej input')];
  const otevriPole=async()=>{if(!pole().length){d.querySelectorAll('.ln-plus')[0].click();await w8(60);}};
  // me678: under each group a quiet + Link, the field shows only after a tap
  ok('me678: pod každou skupinou tiché + Link a žádné pole',[...d.querySelectorAll('.ln-plus')].map(b=>b.textContent).join('|')==='+ Link|+ Link|+ Link'&&pole().length===0&&!/add a link/.test(d.querySelector('.zm-main').textContent));
  d.querySelectorAll('.ln-plus')[0].click();await w8(60);
  ok('me678: ťuknutí na + Link ukáže pole jen u té skupiny',pole().length===1&&d.querySelectorAll('.ln-plus').length===2&&pole()[0].placeholder==='Paste an address and press Enter');
  pole()[0].dispatchEvent(new global.OKNO.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await w8(60);
  ok('me678: Esc pole zavře a vrátí + Link',pole().length===0&&d.querySelectorAll('.ln-plus').length===3);
  await otevriPole();
  nastav(pole()[0],'paper.example.org/garden');await w8(30);
  tlac(d.querySelectorAll('.ln-pridej')[0],/^Add$|^Přidat$/).click();await w8(400);
  let z=(global.ZAPSANO||[]).filter(x=>/odkazy\/l1\/radky\//.test(x.p)).pop();
  ok('nový odkaz jde do volného o4',!!z&&z.p.endsWith('/odkazy/l1/radky/o4'));
  ok('nový odkaz má jen povolená pole',!!z&&Object.keys(z.d).sort().join(',')==='adresa,createdAt,nazev,poradi,skupina,updatedAt');
  ok('adresa dostala https://, skupina Blogs, za posledním',!!z&&z.d.adresa==='https://paper.example.org/garden'&&z.d.skupina==='Blogs'&&z.d.poradi===30);
  ok('když se název nestáhne, je jím doména',!!z&&z.d.nazev==='paper.example.org');
  const zl=(global.ZAPSANO||[]).filter(x=>/logy\/s9\/zapisy\//.test(x.p)).pop();
  ok('me674: nový odkaz se do Logu sám nezapíše',!zl);
  ok('me678: po přidání zůstane pole otevřené a prázdné na další odkaz',pole().length===1&&pole()[0].value==='');
  // me674: one link goes to the Log by the quiet button in its field
  d.querySelector('.ln-radek .zm-tuzka').click();await w8(60);
  let dl=d.querySelector('.ln-pole .ln-dologu button');
  ok('me674: v poli odkazu je tiché Post to Notes',!!dl&&dl.textContent==='Post to Notes'&&dl.classList.contains('zm-tl-tiche'));
  const jmeno=d.querySelector('.ln-pole input').value,adr=d.querySelectorAll('.ln-pole input')[1].value;
  dl.click();await w8(400);
  const zl2=(global.ZAPSANO||[]).filter(x=>/logy\/s9\/zapisy\//.test(x.p));
  ok('me674: ťuknutí zapíše do Logu právě jeden zápis, dnešní den',zl2.length===1&&zl2[0].p.endsWith('/logy/s9/zapisy/'+dnes+'-1')&&zl2[0].d.text==='Added to Links: '+jmeno&&zl2[0].d.den===dnes);
  ok('me674: v Logu je název odkazem na tu adresu',zl2.length===1&&JSON.stringify(zl2[0].d.odkazy)===JSON.stringify([{t:jmeno,u:adr}]));
  ok('me674: potom tam bledě stojí in Notes a tlačítko zmizí',!d.querySelector('.ln-pole .ln-dologu button')&&!!d.querySelector('.ln-pole .ln-vlogu')&&d.querySelector('.ln-pole .ln-vlogu').textContent==='in Notes');
  tlac(d.querySelector('.ln-pole'),/^Cancel$|^Zrušit$/).click();await w8(60);
  await otevriPole();
  ok('pole se po přidání vyprázdnilo',pole()[0].value==='');
  // refused addresses
  global.ZAPSANO=[];
  for(const spatna of ['javascript:alert(1)','not an address','ftp://example.com/x','data:text/html,x']){
    nastav(pole()[0],spatna);await w8(20);pole()[0].dispatchEvent(new global.OKNO.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await w8(80);
    ok('adresa „'+spatna+'“ se neuloží a majitel vidí proč',!(global.ZAPSANO||[]).some(x=>/odkazy\//.test(x.p))&&/web address/.test((d.querySelector('.ln-pridej .zm-chyba')||{}).textContent||''));
  }
  nastav(pole()[0],'https://quiet.example.com/');await w8(20);pole()[0].dispatchEvent(new global.OKNO.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await w8(120);
  ok('stejný odkaz podruhé do stejné skupiny neprojde',!(global.ZAPSANO||[]).some(x=>/odkazy\//.test(x.p))&&/already in the group/.test((d.querySelector('.ln-pridej .zm-chyba')||{}).textContent||''));
  nastav(pole()[0],'');await w8(20);
  // edit a link: name, note, move to another group
  {const li=[...d.querySelectorAll('.ln-radek')].find(x=>/quiet notebook/.test(x.textContent));li.querySelector('.zm-tuzka').click();await w8(60);
   const p=d.querySelector('.ln-pole');
   ok('úprava: pole název, adresa, poznámka a skupina',!!p&&p.querySelectorAll('input.ln-vstup').length===2&&!!p.querySelector('textarea.ln-vstup')&&!!p.querySelector('select.ln-vyber'));
   ok('počítadlo znaků poznámky',/^28 \/ 200$/.test((p.querySelector('.ln-pocet')||{}).textContent||''));
   ok('skupiny k výběru jsou všechny tři',[...p.querySelectorAll('select.ln-vyber option')].map(o=>o.value).join(',')==='Blogs,Tools,Empty');
   ok('na telefonu místo tažení Výš a Níž',!!tlac(p,/^↑$/)&&!!tlac(p,/^↓$/));
   nastav(p.querySelectorAll('input.ln-vstup')[0],'  The quiet   notebook ');nastav(p.querySelector('textarea.ln-vstup'),'');nastav(p.querySelector('select.ln-vyber'),'Empty');await w8(30);
   global.UPRAVENO=[];tlac(p,/^Save$|^Uložit$/).click();await w8(150);
   const u=(global.UPRAVENO||[]).filter(x=>/odkazy\/l1\/radky\/o1$/.test(x.p)).pop();
   ok('úprava jde do o1 a čistí mezery v názvu',!!u&&u.d.nazev==='The quiet notebook'&&u.d.adresa==='https://quiet.example.com/');
   ok('prázdná poznámka pole smaže (ne prázdný text)',!!u&&u.d.poznamka===0);
   ok('přesun do jiné skupiny: na konec skupiny Empty',!!u&&u.d.skupina==='Empty'&&u.d.poradi===10);
   ok('čas přidání se při úpravě nemění (tečka nového zůstane poctivá)',!!u&&!('createdAt' in u.d));
   ok('pole úpravy se zavřelo',!d.querySelector('.ln-pole'));}
  // edit: a bad address is refused in the field
  {const li=[...d.querySelectorAll('.ln-radek')].find(x=>/IndieWeb/.test(x.textContent));li.querySelector('.zm-tuzka').click();await w8(60);
   const p=d.querySelector('.ln-pole');global.UPRAVENO=[];
   nastav(p.querySelectorAll('input.ln-vstup')[1],'javascript:alert(1)');await w8(20);tlac(p,/^Save$|^Uložit$/).click();await w8(100);
   ok('úprava na adresu javascript: neprojde',!(global.UPRAVENO||[]).length&&/web address/.test((p.querySelector('.zm-chyba')||{}).textContent||''));
   global.SMAZANO=[];tlac(p,/^Remove$|^Odebrat$/).click();await w8(120);
   ok('Remove smaže jen ten odkaz',(global.SMAZANO||[]).length===1&&/odkazy\/l1\/radky\/o3$/.test(global.SMAZANO[0]));}
  // order on the phone: Move down
  {const li=[...d.querySelectorAll('.ln-radek')].find(x=>/Field recordings/.test(x.textContent));li.querySelector('.zm-tuzka').click();await w8(60);
   const p=d.querySelector('.ln-pole');global.UPRAVENO=[];tlac(p,/^↓$/).click();await w8(120);
   const por=(global.UPRAVENO||[]).filter(x=>/odkazy\/l1\/radky\//.test(x.p)).map(x=>x.p.split('/').pop()+':'+x.d.poradi).join(',');
   ok('Níž prohodí pořadí ve skupině ('+por+')',por==='o1:10,o2:20');
   tlac(p,/^Cancel$|^Zrušit$/).click();await w8(40);}
  ok('bez chyb (majitel)',!r.errs.length||console.log(r.errs)||false);
  // 3) limits: 30 links in a group, 200 on the page
  global.STRANKY=STR();global.ODKAZY=Array.from({length:30},(_,i)=>({id:'o'+(i+1),skupina:'Blogs',nazev:'B'+i,adresa:'https://b'+i+'.example.com/',poradi:i*10,createdAt:Date.now()-99*DEN,updatedAt:Date.now()-99*DEN}));
  r=await run('https://mercatino.nothings.me/links',{docs:[],authUid:'U1'});d=global.OKNO.document;await w8(200);
  ok('plná skupina: místo pole věta o 30 odkazech',/At most 30 links in a group\./.test(d.querySelector('.nw-skupina').textContent)&&d.querySelectorAll('.ln-pridej').length===2);
  global.STRANKY=STR();global.STRANKY[2].links.skupiny=['G1','G2','G3','G4','G5','G6','G7','G8'];
  global.ODKAZY=Array.from({length:200},(_,i)=>({id:'o'+(i+1),skupina:'G'+(1+i%8),nazev:'L'+i,adresa:'https://l'+i+'.example.com/',poradi:i,createdAt:Date.now()-99*DEN,updatedAt:Date.now()-99*DEN}));
  r=await run('https://mercatino.nothings.me/links',{docs:[],authUid:'U1'});d=global.OKNO.document;await w8(300);
  ok('plná stránka: 200 odkazů, žádné pole pro přidání',d.querySelectorAll('.ln-radek').length===200&&!d.querySelector('.ln-pridej')&&/The Links page is full/.test(d.querySelector('.zm-main').textContent));
  ok('osm skupin: další už přidat nejde',!d.querySelector('.nw-nova'));
  ok('bez chyb (plná stránka)',!r.errs.length||console.log(r.errs)||false);
  // 4) empty page of the owner: no group yet, suggestions and a pale sample
  global.STRANKY=STR();global.STRANKY[2].links={uvod:'',skupiny:[],log:''};global.STRANKY[2].stav=undefined;global.ODKAZY=[];
  r=await run('https://mercatino.nothings.me/links',{docs:[],authUid:'U1'});d=global.OKNO.document;await w8(200);
  ok('prázdná stránka majitele: nabídka skupin a bledá ukázka',[...d.querySelectorAll('.nw-navrhy button')].map(b=>b.textContent).slice(0,6).join(',')==='Blogs,Tools,Friends,Reading,Music,Mine'&&!!d.querySelector('.uk-ukazka .uk-bledy .ln-radek'));
  ok('ukázka není odkaz, na který jde klepnout',!d.querySelector('.uk-ukazka a'));
  global.STRANKY[2].links.skupiny=[];
  [...d.querySelectorAll('.nw-navrhy button')].find(b=>b.textContent==='Friends').click();await w8(150);
  const zs=(global.ZAPSANO||[]).filter(x=>/stranky\/l1$/.test(x.p)).pop();
  ok('první skupina se uloží do stránky a typ Links zůstává',!!zs&&JSON.stringify(zs.d.links)===JSON.stringify({uvod:'',skupiny:['Friends'],log:''}));
  ok('bez chyb (prázdná stránka)',!r.errs.length||console.log(r.errs)||false);
  // 5) the rest of the app knows the Links page
  const a=read(ME+'js/app.js'),c=read(ME+'js/core.js'),k=read(ME+'js/components.js'),h=read(ME+'app.html'),pr=read(ME+'firestore.rules'),ad=read(ME+'admin.html'),j=read(ME+'js/jazyk.js'),zm=read(ME+'js/zmeny.js');
  ok('nová stránka Links začíná bez skupiny na adrese links',a.includes("zaklad.links = { uvod: '', skupiny: [], log: '' }")&&a.includes("v.links ? LINKS_SLUG")&&c.includes("const LINKS_SLUG = 'links';"));
  ok('Edit pages: + Links zmizí, jakmile stránka je (i v koši)',k.includes("!stranky.concat(kos || []).some(s => s.links) && h(\"button\"")&&k.includes('T("+ Links")'));
  ok('menu majitele: bledá ukázka Links',a.includes("ukazkaVMenu('links') ? [{ id: '_uk-links', nazev: 'Links', ukazka: true, akce: () => otevriNeboZaloz('links') }]"));
  ok('smazání stránky uklidí i její odkazy',c.includes("_smazKolekciDeniku(zakladDeniku + '/odkazy/' + id + '/radky')"));
  ok('smazání deníku v administraci uklidí i odkazy',ad.includes("smazKolekci('denik/' + jmeno + '/odkazy/' + x.id + '/radky')"));
  ok('záloha: odkazy v backup.json i na stránce zálohy',a.includes('odkazy: zalohaLinks,')&&a.includes('zalohaLinks[s.id] = oo.map('));
  ok('limity v jádru: 8 skupin, 30 ve skupině, 200 celkem, poznámka 200',/LINKS_SKUPIN_MAX = 8;/.test(c)&&/LINKS_VE_SKUPINE = 30;/.test(c)&&/LINKS_CELKEM = 200;/.test(c)&&/LINKS_POZNAMKA_MAX = 200;/.test(c));
  ok('pravidla: stejná čísla a jen adresy http(s)',pr.includes("g.skupiny.size() <= 8")&&pr.includes("id.matches('^o([1-9]|[1-9][0-9]|1[0-9][0-9]|200)$')")&&pr.includes("d.poznamka.size() <= 200")&&pr.includes("d.adresa.matches('^https?://[^ <>\"]+$')"));
  ok('pravidla: typ stránky Links nejde omylem smazat',pr.includes("stary.get('links', null) == null || request.resource.data.get('links', null) != null"));
  ok('pravidla: čas přidání jen ze serveru a při úpravě beze změny',pr.includes("platnyOdkazLinks(documentId)\n          && request.resource.data.createdAt == request.time")&&pr.includes("platnyOdkazLinks(documentId)\n          && request.resource.data.createdAt == resource.data.createdAt"));
  ok('odkazy se neposílají do Journals ani na zeď (žádná zmínka v sdilene.js)',!/odkazy\/|LINKS_/.test(read(ME+'js/sdilene.js')));
  ok('žádná šipka za odkazem',!/ln-nazev[^\n]*→/.test(zm)&&!/\.ln-nazev[^}]*content:/.test(h));
  ok('anglické texty',j.includes("'přidat odkaz': 'add a link'")&&j.includes("'Poslat do': 'Post to'")&&!j.includes('Nové odkazy zapisovat i do')&&j.includes("'Stránka Links je plná (200 odkazů).': 'The Links page is full (200 links).'"));
  ok('telefon: řada skupin v jednom řádku posouvaném do strany',h.includes('.ln-stranka .lg-rada { flex-wrap: nowrap !important; overflow-x: auto;'));
  ['jazyk','core','components','gallery','zmeny','app'].forEach(f=>ok(f+'.js má v app.html číslo me672 nebo novější',(m=>!!m&&+m[1]>=672)(h.match(new RegExp('/js/'+f+'\\.js\\?v=\\d{8}me(\\d+)')))));
  {
    const zm=read(ME+'js/zmeny.js'),ap=read(ME+'js/app.js');
    ok('me674: koncept Links nebo deník bez zveřejněného Logu tlačítko nedostane',zm.includes("const log = stranka.stav === 'koncept' || stranka.stav === 'kos' ? null : (logyVenku.find(l => l.id === links.log) || logyVenku[0] || null);")&&zm.includes("const logyVenku = logy.filter(l => (l.stav || 'publikovano') === 'publikovano');"));
    ok('me674: přidání odkazu do Logu nepíše, zápis jen z posliOdkazDoLogu a jen ze zveřejněné stránky',!/links log/.test(ap)&&ap.includes("if (otevrenaStranka.stav === 'koncept' || otevrenaStranka.stav === 'kos') throw new Error(T('Nejdřív stránku zveřejni.'));")&&!ap.includes('ulozLogLinks'));
  }
  console.log('t-links672: '+(pocet-zle)+'/'+pocet);
  process.exit(zle?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
