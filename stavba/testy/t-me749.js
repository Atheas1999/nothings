// me749: Me puts itself together from Now, Log and Links (jmeno.nothings.me/me). The harness is the one of t-links672.js.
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
  const TED=Date.now();
  const NOW={id:'n1',nazev:'Now',slug:'now',html:'',vMenu:true,poradi:20,createdAt:1,updatedAt:1,now:{uvod:'',skupiny:['Reading','Making'],log:''}};
  const LOG={id:'l1',nazev:'Notes',slug:'notes',html:'',vMenu:true,poradi:15,createdAt:1,updatedAt:1,log:{uvod:'',zalozky:[]}};
  const LINKS={id:'k1',nazev:'Links',slug:'links',html:'',vMenu:false,poradi:40,createdAt:1,updatedAt:1,links:{uvod:'',skupiny:['Blogs','Empty','Tools'],log:''}};
  const MESTR=(me,x)=>Object.assign({id:'m1',nazev:'Me',slug:'me',html:'',vMenu:true,poradi:30,createdAt:1,updatedAt:1,me:me},x||{});
  const PLNA={text:'I repair <b>bikes</b> and take photos of <i>the same street</i>. <a href="https://example.com/x">My shop</a>',foto:'https://firebasestorage.googleapis.com/v0/b/x/o/u%2FU1%2Fa.jpg?alt=media',skryt:[]};
  const naplnit=()=>{
    global.NYNI=[{id:'r2',skupina:'Reading',text:'Second book',od:'2026-12-01',poradi:20},{id:'r1',skupina:'Reading',text:'The Master and Margarita',od:'2026-12-01',poradi:10},{id:'r3',skupina:'Making',text:'A shelf for records',od:'2026-12-10',poradi:10},{id:'r4',skupina:'Gone',text:'Not a group any more',od:'2026-12-10',poradi:10}];
    global.LOGY=[{id:'2026-12-18-1',den:'2026-12-18',text:'Older entry'},{id:'2026-12-19-1',den:'2026-12-19',text:'First of the day'},{id:'2026-12-19-2',den:'2026-12-19',text:'The newest one'}];
    global.ODKAZY=[{id:'o1',skupina:'Blogs',nazev:'A blog',adresa:'https://a.example/',poradi:10},{id:'o2',skupina:'Tools',nazev:'A tool',adresa:'https://t.example/',poradi:10}];
  };
  global.KONCEPTY=[];global.META=null;global.ZAPSANO=[];global.UPRAVENO=[];global.SMAZANO=[];
  naplnit();global.STRANKY=[NOW,LOG,LINKS,MESTR(PLNA)];
  let r=await run('https://mercatino.nothings.me/me',{docs:[]});
  let W=global.OKNO,d=W.document;await w8(200);
  ok('no errors on the visitor page',r.errs.length===0);if(r.errs.length)console.log(r.errs);
  const cm=W.eval('cistyMe');
  ok('me keeps text, photo and the hidden parts, nothing else',JSON.stringify(Object.keys(cm({text:'a',foto:'',skryt:['log','x'],odpovedi:[{id:'a'}],y:1}))).includes('skryt')&&JSON.stringify(cm({skryt:['log','x','now','log']}).skryt)==='["now","log"]'&&!('odpovedi' in cm({odpovedi:[1]})));
  ok('the text cleaner still drops scripts and keeps marks',W.eval('cistyTextMe')('<p onclick="x()">Hi <script>1</script><b>you</b></p>')==='Hi <b>you</b>');
  ok('the visitor sees the photo, the text and three parts in the order now, log, links',!!d.querySelector('img.me-fotka')&&!!d.querySelector('.me-text strong')&&[...d.querySelectorAll('.me-cast')].map(x=>x.getAttribute('data-cast')).join()==='now,log,links');
  ok('the labels are the page names, small letters',[...d.querySelectorAll('.me-cast-stitek')].map(x=>x.textContent).join()==='now,notes,links');
  const nowLi=[...d.querySelectorAll('.me-now li')];
  ok('now: the first line of each group in the order of the groups, a stray group not shown',nowLi.length===2&&nowLi[0].querySelector('.me-now-skupina').textContent==='Reading'&&nowLi[0].querySelector('.me-now-text').textContent==='The Master and Margarita'&&nowLi[1].textContent.includes('A shelf for records'));
  ok('log: the newest entry with its day',d.querySelector('.me-log-text').textContent==='The newest one'&&/19/.test(d.querySelector('.me-log-den').textContent));
  const ln=[...d.querySelectorAll('.me-links a')];
  ok('links: only groups that hold a link, each into its group',ln.map(a=>a.textContent).join()==='Blogs,Tools'&&ln[0].getAttribute('href')==='/links#Blogs');
  ok('Now and Log have an Open link to their page, Links does not (me762)',[...d.querySelectorAll('a.me-cast-dal')].map(a=>a.getAttribute('href')).join()==='/now,/notes'&&d.querySelector('a.me-cast-dal').textContent==='Open Now');
  ok('no counts anywhere on the page',!/\b\d+\s+(links?|entries|posts|lines)\b/i.test(d.querySelector('.zm-main').textContent));
  ok('the visitor has no Hide and no pencils',!d.querySelector('.me-cast-skryt')&&!d.querySelector('.zm-tuzka'));
  ok('no questions are left',!d.querySelector('.me-otazky')&&!/\+ Question/.test(d.body.textContent));
  // a hidden part
  global.STRANKY=[NOW,LOG,LINKS,MESTR(Object.assign({},PLNA,{skryt:['log']}))];
  r=await run('https://mercatino.nothings.me/me',{docs:[]});d=global.OKNO.document;await w8(200);
  ok('a hidden part is not shown to a visitor',[...d.querySelectorAll('.me-cast')].map(x=>x.getAttribute('data-cast')).join()==='now,links'&&!d.querySelector('.me-log-text'));
  // drafts are never used
  global.STRANKY=[LOG,LINKS,MESTR(PLNA)];global.KONCEPTY=[Object.assign({},NOW)];
  r=await run('https://mercatino.nothings.me/me',{docs:[]});d=global.OKNO.document;await w8(200);
  ok('a Now that is only a draft does not appear',!d.querySelector('[data-cast="now"]')&&!!d.querySelector('[data-cast="log"]'));
  global.KONCEPTY=[];
  // nothing in the journal
  global.NYNI=[];global.LOGY=[];global.ODKAZY=[];global.STRANKY=[MESTR({text:'',foto:'',skryt:[]})];
  r=await run('https://mercatino.nothings.me/me',{docs:[]});d=global.OKNO.document;await w8(200);
  ok('an empty page with an empty journal tells the visitor there is nothing yet',/Nothing here yet/.test(d.querySelector('.zm-main').textContent)&&!d.querySelector('.me-cast'));
  // owner
  naplnit();global.STRANKY=[NOW,LOG,LINKS,MESTR(PLNA)];global.ZAPSANO=[];
  r=await run('https://mercatino.nothings.me/me',{docs:[],authUid:'U1'});W=global.OKNO;d=W.document;await w8(400);
  ok('no errors on the owner page',r.errs.length===0);if(r.errs.length)console.log(r.errs);
  ok('the owner has Hide at each part and pencils at the page name, the heading (me790) and the text',d.querySelectorAll('.me-cast-skryt').length===3&&d.querySelectorAll('.me-stranka .zm-tuzka').length===3);
  const ulozene=()=>{const z=(global.ZAPSANO||[]).filter(x=>/stranky\/m1$/.test(x.p));return z.length?z[z.length-1].d:null;};
  d.querySelector('[data-cast="log"] .me-cast-skryt').click();await w8(150);
  ok('Hide saves the part into skryt and keeps the rest',ulozene()&&JSON.stringify(ulozene().me.skryt)==='["log"]'&&/<b>bikes<\/b>/.test(ulozene().me.text)&&ulozene().me.foto===PLNA.foto);
  global.STRANKY=[NOW,LOG,LINKS,MESTR(Object.assign({},PLNA,{skryt:['log']}))];
  r=await run('https://mercatino.nothings.me/me',{docs:[],authUid:'U1'});d=global.OKNO.document;await w8(400);
  ok('the owner still sees a hidden part, pale, with Show',!!d.querySelector('.me-cast.je-skryta[data-cast="log"]')&&d.querySelector('[data-cast="log"] .me-cast-skryt').textContent==='Show'&&/Visitors do not see/.test(d.querySelector('[data-cast="log"]').textContent));
  global.ZAPSANO=[];d.querySelector('[data-cast="log"] .me-cast-skryt').click();await w8(150);
  ok('Show takes it out of skryt',ulozene()&&JSON.stringify(ulozene().me.skryt)==='[]');
  // owner with nothing to put together
  global.NYNI=[];global.LOGY=[];global.ODKAZY=[];global.STRANKY=[MESTR({text:'',foto:'',skryt:[]})];
  r=await run('https://mercatino.nothings.me/me',{docs:[],authUid:'U1'});d=global.OKNO.document;await w8(300);
  ok('without Now, Log and Links the owner reads one quiet line about them',/Once your Now, Log or Links is published/.test(d.querySelector('.zm-main').textContent)&&!!d.querySelector('.me-fotka-tl.je-prazdna'));
  d.querySelector('.me-text .zm-tuzka').click();await w8(60);
  ok('the small editor still has bold, italic and link',d.querySelectorAll('.me-nastroj').length===3&&!!d.querySelector('.me-psani[contenteditable]'));
  // Links opens on the group from the address
  naplnit();global.STRANKY=[NOW,LOG,Object.assign({},LINKS,{vMenu:true}),MESTR(PLNA)];
  r=await run('https://mercatino.nothings.me/links#Tools',{docs:[]});d=global.OKNO.document;await w8(300);
  ok('/links#Tools opens Links on that group',r.errs.length===0&&[...d.querySelectorAll('.ln-odkaz, .ln-radek, li[data-id]')].map(x=>x.textContent).join('|').includes('A tool')&&!/A blog/.test(d.querySelector('.zm-main').textContent));
  // the code and the rules
  const p=fs.readFileSync(ME+'firestore.rules','utf8'),a=fs.readFileSync(ME+'admin.html','utf8'),c=fs.readFileSync(ME+'js/core.js','utf8');
  ok('the rules: me is name, text, photo, skryt, email and odkazy only, no answers, no questions list',/hasOnly\(\['jmeno', 'text', 'foto', 'skryt', 'email', 'odkazy'\]\)/.test(p)&&/g\.skryt\.hasOnly\(\['wall', 'now', 'log', 'links'\]\)/.test(p)&&!/odpoved/.test(p)&&!/co == 'otazky'/.test(p));
  ok('the admin has no questions block any more',!/otazk/.test(a));
  ok('the app has no questions any more',!/ME_OTAZKY|cisteOtazkyMe|odpovedi/.test(c));
  console.log('Me me749: kontrol '+pocet+', nesedí '+zle);process.exit(zle?1:0);
})();
