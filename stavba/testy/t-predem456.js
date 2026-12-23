const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');
const ME=(process.env.ME_DIR||'/home/claude/me')+'/';
let html=fs.readFileSync(ME+'app.html','utf8').replace(/<script[^>]*\ssrc=[^>]*>\s*<\/script>/g,'').replace(/<link[^>]*>/g,'');
const read=f=>fs.readFileSync(f,'utf8');
const libs=[read('node_modules/react/umd/react.production.min.js'),read('node_modules/react-dom/umd/react-dom.production.min.js'),read('node_modules/dompurify/dist/purify.min.js')];
function run(url,{exists=true,docs=[],predem=null,zpozdeni=5,cekej=700,bylPrihlasen=false}={}){
  const errs=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Not implemented/.test(e.message))errs.push('JSDOM '+e.message.slice(0,160))});
  vc.on('error',(...a)=>errs.push('console.error '+String(a[0]).slice(0,200)));vc.on('warn',(...a)=>errs.push('warn '+a.map(String).join(' ').slice(0,200)));
  const dom=new JSDOM(html,{url,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc});const w=dom.window;
  w.matchMedia=w.matchMedia||(()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}}));
  w.scrollTo=()=>{};w.IntersectionObserver=class{observe(){}disconnect(){}unobserve(){}};w.ResizeObserver=class{observe(){}disconnect(){}unobserve(){}};
  const paths=[];
  const snapOf=(arr)=>({metadata:{hasPendingWrites:false,fromCache:false},size:arr.length,empty:!arr.length,docs:arr.map(d=>({id:d.id,exists:true,data:()=>({...d})})),forEach(f){this.docs.forEach(f)},docChanges(){return []}});
  const mkQuery=(p,desc)=>{const q={_p:p,where(...a){paths.push(p+' where '+a.join(''));return q},orderBy(){return q},limit(){return q},
    onSnapshot(a,b){const cb=typeof a==='function'?a:b;paths.push(p+' onSnapshot');setTimeout(()=>{try{cb(snapOf(/galerie-v2$/.test(p)?docs:[]))}catch(e){errs.push('snapcb '+e.message)}},/galerie-v2$/.test(p)?zpozdeni:5);return ()=>{}},
    get(){paths.push(p+' get');return Promise.resolve(snapOf([]))},
    doc(id){return mkDoc(p+'/'+id)},add(){return Promise.resolve({id:'x'})}};return q};
  const mkDoc=p=>({path:p,_p:p,get(){paths.push(p+' docget');return Promise.resolve(p==='denik/'+w.NOTHINGS_DENIK?{exists,data:()=>({uid:'U1',createdAt:Date.now()-(process.env.STARY?40:1)*86400000})}:{exists:false,data:()=>undefined})},
    onSnapshot(cb){paths.push(p+' doc.onSnapshot');setTimeout(()=>{try{cb({exists:false,id:p.split('/').pop(),data:()=>undefined,metadata:{hasPendingWrites:false}})}catch(e){errs.push('docsnap '+e.message)}},5);return ()=>{}},
    set(){paths.push(p+' SET');return Promise.resolve()},update(){return Promise.resolve()},delete(){return Promise.resolve()},collection(c){return mkQuery(p+'/'+c)}});
  const fsObj={collection:mkQuery,doc:mkDoc,runTransaction:f=>Promise.resolve(f({get:r=>r.get(),set:(r,d,o)=>{r.set(d,o)},update(){},delete(){}})),batch:()=>({set(){},delete(){},update(){},commit:()=>Promise.resolve()}),enablePersistence:()=>Promise.resolve(),settings(){}};
  w.firebase={apps:[],initializeApp(){},firestore:Object.assign(()=>fsObj,{FieldValue:{serverTimestamp:()=>0,delete:()=>0}})};
  if(predem)w.__ntPredemData=Promise.resolve(predem);
  if(bylPrihlasen)w.localStorage.setItem('nothings-byl-prihlasen','1');
  const ev=(c,n)=>{try{w.eval(c)}catch(e){errs.push('EVAL '+n+': '+e.message)}};
  ev(read(ME+'js/denik.js'),'denik');libs.forEach((l,i)=>ev(l,'lib'+i));
  ev(read(ME+'js/config.js').replace(/PASTE_API_KEY/,'k').replace(/"PASTE/g,'"x'),'config');
  // jeden společný rozsah jako u klasických <script>: slepit do jednoho eval nejde kvůli const, proto přes script elementy
  ['jazyk','security','core','emoji','components','gallery','zmeny','odkazy','app'].forEach(n=>{const s=w.document.createElement('script');s.textContent=read(ME+'js/'+n+'.js');w.document.body.appendChild(s);});
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  return new Promise(r=>setTimeout(()=>{const d=w.document;
    r({url,denik:w.NOTHINGS_DENIK,cards:d.querySelectorAll('.mym-card').length,nacitam:!!d.querySelector('.mym-nacitam'),texty:[...d.querySelectorAll('.mym-card')].map(c=>c.textContent.trim().slice(0,30)),neni:!!d.getElementById('denik-neni'),wordmark:(d.querySelector('.mym-wordmark,.mym-wordmark-pub')||{}).textContent,
       paths:[...new Set(paths)],errs:[...new Set(errs)].slice(0,8),title:(d.querySelector('.about-title')||{}).textContent,footer:(d.getElementById('mym-footer')||{}).textContent});dom.window.close()},cekej));
}
(async()=>{
 const ok=(c,m)=>{console.log((c?'ok   ':'ŠPATNĚ')+' | '+m);if(!c)process.exitCode=1};
 const docs=[{id:'a',date:'2026-11-10',deleted:false,title:'Kavárna',notes:'<p>text</p>',createdAt:1,updatedAt:1},{id:'b',date:'2026-11-12',deleted:false,title:'Nová',notes:'<p>x</p>',createdAt:2,updatedAt:2}];
 const predem={meta:{credo:'Citát předem'},docs:[{id:'a',data:{date:'2026-11-10',deleted:false,title:'Kavárna',notes:'<p>text<img src=x onerror=alert(1)></p>',createdAt:1}},{id:'meta',data:{meta:true,credo:'c'}},{id:'about',data:{page:'about',html:'x'}}]};
 let r=await run('https://zoli.nothings.me/',{docs,predem,zpozdeni:3000,cekej:500});
 ok(r.cards===1,'předem: karta je vidět dřív, než se ozve knihovna ('+r.cards+')');
 ok(!r.nacitam,'předem: žádné „Načítám záznamy…“');
 ok(r.errs.length===0,'předem: bez chyb '+JSON.stringify(r.errs));
 r=await run('https://zoli.nothings.me/',{docs,predem,zpozdeni:200,cekej:700});
 ok(r.cards===2,'snímek knihovny převezme a doplní seznam ('+r.cards+')');
 r=await run('https://zoli.nothings.me/',{docs,predem:null,zpozdeni:3000,cekej:500});
 ok(r.cards===0,'bez dat předem se čeká na knihovnu jako dřív');
 r=await run('https://zoli.nothings.me/',{docs,predem:{meta:{},docs:[]},zpozdeni:200,cekej:700});
 ok(r.cards===2,'prázdná data předem nevadí');
 r=await run('https://zoli.nothings.me/',{docs,predem:null,zpozdeni:5,cekej:700});
 ok(r.cards===2,'bez předem jako dřív ('+r.cards+')');
 // vložený skript v app.html: převod REST tvaru
 const {JSDOM}=require('jsdom');
 const html=fs.readFileSync(ME+'app.html','utf8');
 const skript=html.match(/<script>\s*\/\* me456:[\s\S]*?<\/script>/)[0].replace(/^<script>|<\/script>$/g,'');
 const volani=[];
 const d=new JSDOM('<!doctype html>',{url:'https://zoli.nothings.me/',runScripts:'outside-only'});const w=d.window;
 w.NOTHINGS_DENIK='zoli';
 w.fetch=(u,o)=>{volani.push(u+' '+(o&&o.body||''));const run=/runQuery$/.test(u);
   const body=run?[{readTime:'x'},{document:{name:'projects/p/databases/(default)/documents/denik/zoli/galerie-v2/a',fields:{title:{stringValue:'T'},createdAt:{integerValue:'5'},deleted:{booleanValue:false},tags:{arrayValue:{values:[{stringValue:'k'}]}},article:{mapValue:{fields:{html:{stringValue:'<p>h</p>'}}}},kdy:{timestampValue:'2026-11-01T00:00:00Z'}}}}]:{fields:{credo:{stringValue:'C'}}};
   return Promise.resolve({ok:true,status:200,json:()=>Promise.resolve(body)})};
 w.eval(skript);
 const x=await w.__ntPredemData;
 ok(volani.length===2&&/denik\/zoli:runQuery/.test(volani[0])&&/"deleted"/.test(volani[0])&&/EQUAL/.test(volani[0]),'dotaz jde na denik/zoli, jen deleted == false');
 ok(/denik\/zoli\/galerie-v2\/meta/.test(volani[1]),'meta z denik/zoli/galerie-v2/meta');
 const a=x&&x.docs[0];
 ok(a&&a.id==='a'&&a.data.title==='T'&&a.data.createdAt===5&&a.data.deleted===false&&a.data.tags[0]==='k'&&a.data.article.html==='<p>h</p>'&&a.data.kdy.toMillis()===Date.parse('2026-11-01T00:00:00Z'),'převod hodnot');
 ok(x.meta.credo==='C','meta převedena');
 const d2=new JSDOM('<!doctype html>',{url:'https://zoli.nothings.me/',runScripts:'outside-only'});d2.window.NOTHINGS_DENIK='zoli';d2.window.localStorage.setItem('nothings-byl-prihlasen','1');let n=0;d2.window.fetch=()=>{n++;return Promise.reject()};d2.window.eval(skript);
 ok(n===0&&!d2.window.__ntPredemData,'správce (byl přihlášen): nic se nestahuje');
 const d3=new JSDOM('<!doctype html>',{url:'https://zoli.nothings.me/',runScripts:'outside-only'});d3.window.NOTHINGS_DENIK='zoli';d3.window.fetch=()=>Promise.resolve({ok:false,status:403,json:()=>Promise.resolve({})});d3.window.eval(skript);
 ok((await d3.window.__ntPredemData)===null,'chyba dotazu: null, aplikace čeká na knihovnu');
})();
