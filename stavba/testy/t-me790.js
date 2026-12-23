// me790: the owner's name in the heading of Me, the newest photos from the wall and three groups of Now. The harness is the one of t-links672.js.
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
    get(){paths.push(p+' get');return Promise.resolve(snapOf(/\/logy\/[^/]+\/zapisy$/.test(p)?(global.LOGY||[]):(/\/nyni\/[^/]+\/radky$/.test(p)?(global.NYNI||[]):(/\/odkazy\/[^/]+\/radky$/.test(p)?(global.ODKAZY||[]):[]))))},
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
  const F=n=>'https://firebasestorage.googleapis.com/v0/b/x/o/'+n+'.jpg?alt=media';
  const Z=(id,date,x)=>Object.assign({id,date,title:'',notes:'',deleted:false,createdAt:1,updatedAt:1},x||{});
  const NOW={id:'n1',nazev:'Now',slug:'now',html:'',vMenu:true,poradi:20,createdAt:1,updatedAt:1,now:{uvod:'',skupiny:['A','B','C','D','E'],log:''}};
  const MESTR=(me,x)=>Object.assign({id:'m1',nazev:'Me',slug:'me',html:'',vMenu:true,poradi:10,createdAt:1,updatedAt:1,me:Object.assign({text:'Hi',foto:F('face'),skryt:[],email:'',odkazy:[]},me||{})},x||{});
  const DOCS=[Z('p1','2026-12-10',{cover:F('jedna'),slug:'jedna',title:'One'}),Z('p2','2026-12-20',{notes:'<p>x</p><img src="'+F('dva')+'">'}),Z('p3','2026-12-01',{cover:F('stara'),pinned:true}),Z('p4','2026-12-15',{cover:F('tri')}),
    Z('k1','2026-12-22',{cover:F('koncept'),koncept:true}),Z('s1','2026-12-22',{cover:F('smazana'),deleted:true}),Z('t1','2026-12-22',{notes:'<p>only words</p>'}),
    Z('o1','2026-12-22',{cover:F('karta'),notes:'<a class="linkcard" href="https://x.example/"><img class="lc-img" src="'+F('karta')+'"></a>'}),Z('c1','2026-12-22',{cover:'https://elsewhere.example/a.jpg'}),Z('j1','2026-12-22',{cover:F('jenstranky'),tags:['Shop']})];
  const META={meta:true,collections:[{id:'kk',name:'Shop',tags:['shop'],jenStranky:true}]};
  global.KONCEPTY=[];global.LOGY=[];global.ODKAZY=[];global.UPRAVENO=[];global.SMAZANO=[];global.ZAPSANO=[];global.META=META;
  global.NYNI=['E','D','C','B','A'].map((g,i)=>({id:'r'+i,skupina:g,text:'line '+g,od:'2026-12-01',poradi:10}));
  const otevri=async(me,x,o)=>{global.STRANKY=[NOW,MESTR(me,x)];const r=await run('https://mercatino.nothings.me/me',Object.assign({docs:DOCS},o||{}));const d=global.OKNO.document;await w8(o&&o.authUid?400:250);if(r.errs.length)console.log(r.errs);ok('no errors on the page',r.errs.length===0);return d;};
  const casti=d=>[...d.querySelectorAll('.me-cast')].map(x=>x.getAttribute('data-cast')).join();
  const obrazky=d=>[...d.querySelectorAll('.me-zed img')].map(i=>decodeURIComponent(i.src).match(/o\/(\w+)\.jpg/)[1]).join();
  const pata=d=>(d.querySelector('.ss-pata')||{textContent:''}).textContent;
  let d=await otevri({jmeno:'Zoli'});
  ok('the name is the heading and the label keeps the name of the page',d.querySelector('h1.zm-nadpis').textContent==='Zoli'&&d.querySelector('.zm-stitek').textContent==='Me');
  ok('the menu still says Me',[...d.querySelectorAll('nav button, nav a')].some(b=>b.textContent==='Me')&&![...d.querySelectorAll('nav button, nav a')].some(b=>b.textContent==='Zoli'));
  ok('the photo follows the name in one block',d.querySelector('h1.zm-nadpis').nextElementSibling.className==='me-fotka-radek');
  ok('now comes first, the wall is the last part (me791)',casti(d)==='now,wall');
  ok('the three newest own photos by day: no draft, trash, words, link card, foreign picture or a post only on pages; a pinned one has no advantage',obrazky(d)==='dva,tri,jedna');
  ok('the first three groups of Now in their order',[...d.querySelectorAll('.me-now-skupina')].map(x=>x.textContent).join()==='A,B,C');
  ok('Open Wall leads to the journal address when the wall is home',d.querySelector('[data-cast="wall"] .me-cast-dal').textContent==='Open Wall'&&d.querySelector('[data-cast="wall"] .me-cast-dal').getAttribute('href')==='/');
  ok('a photo leads to its post',d.querySelectorAll('.me-zed a')[2].getAttribute('href')==='/jedna'&&d.querySelectorAll('.me-zed a')[0].getAttribute('href')==='/#journal/p2');
  ok('a visitor has no pencil and no Hide',!d.querySelector('.zm-tuzka')&&!d.querySelector('.me-cast-skryt'));
  d.querySelectorAll('.me-zed a')[1].click();await w8(200);
  ok('a tap on a photo opens the post',global.OKNO.location.hash==='#journal/p4');
  d=await otevri({},{nazev:'About me'});
  ok('without a name the heading is the name of the page, as before',d.querySelector('h1.zm-nadpis').textContent==='About me');
  d=await otevri({jmeno:'Zoli'},{domov:true});
  ok('with Me as home, Open Wall leads to /wall and the bottom does not repeat it',d.querySelector('[data-cast="wall"] .me-cast-dal').getAttribute('href')==='/wall'&&!/wall/i.test(pata(d)));
  d.querySelector('[data-cast="wall"] .me-cast-dal').click();await w8(200);
  ok('Open Wall opens the wall',global.OKNO.location.pathname==='/wall'&&d.querySelectorAll('.mym-card').length>0);
  d=await otevri({jmeno:'Zoli',skryt:['wall']},{domov:true});
  ok('a hidden wall is gone for the visitor and the bottom leads there again',casti(d)==='now'&&/wall/i.test(pata(d)));
  const docs0=DOCS.splice(0,DOCS.length);
  d=await otevri({jmeno:'Zoli'},{domov:true});
  ok('no photos: no empty part, the bottom leads to the wall',casti(d)==='now'&&/wall/i.test(pata(d)));
  DOCS.push(docs0[0]);d=await otevri({});ok('one photo is one square',d.querySelectorAll('.me-zed a').length===1);
  DOCS.splice(0,1,...docs0);
  // owner
  d=await otevri({},{},{authUid:'U1'});
  const ulozene=()=>{const z=(global.ZAPSANO||[]).filter(x=>/stranky\/m1$/.test(x.p));return z.length?z[z.length-1].d:null;};
  d.querySelector('h1 .zm-tuzka').click();await w8(60);
  nastav(d.querySelector('.zm-pole-nazev textarea'),'  Zoli  ');await w8(30);tlac(d.querySelector('.zm-pole-nazev'),/^Save$/).click();await w8(150);
  ok('the pencil at the heading saves the name into me and leaves the page name alone',ulozene()&&ulozene().me.jmeno==='Zoli'&&ulozene().nazev==='Me'&&ulozene().me.text==='Hi');
  global.ZAPSANO=[];d=await otevri({jmeno:'Zoli'},{},{authUid:'U1'});
  d.querySelector('.zm-stitek .zm-tuzka').click();await w8(60);
  nastav(d.querySelector('.me-pole-stitek textarea'),'About');await w8(30);tlac(d.querySelector('.me-pole-stitek'),/^Save$/).click();await w8(150);
  ok('the pencil at the label saves the name of the page and keeps the owner\'s name',ulozene()&&ulozene().nazev==='About'&&ulozene().me.jmeno==='Zoli');
  global.ZAPSANO=[];d=await otevri({jmeno:'Zoli'},{},{authUid:'U1'});
  d.querySelector('[data-cast="wall"] .me-cast-skryt').click();await w8(150);
  ok('Hide at the wall saves it',ulozene()&&JSON.stringify(ulozene().me.skryt)==='["wall"]'&&ulozene().me.jmeno==='Zoli');
  ok('the name is cut to 60 characters and one line',global.OKNO.eval('cistyMe')({jmeno:' a\n b'+'x'.repeat(90)}).jmeno.length===60);
  console.log('Me me790: kontrol '+pocet+', nesedí '+zle);process.exit(zle?1:0);
})();
