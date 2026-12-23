// me762: the row of an e-mail and links on Me (jmeno.nothings.me/me). The harness is the one of t-links672.js.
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
  const S=(me)=>[{id:'m1',nazev:'Me',slug:'me',html:'',vMenu:true,poradi:30,createdAt:1,updatedAt:1,me:me}];
  global.KONCEPTY=[];global.META=null;global.ZAPSANO=[];global.UPRAVENO=[];global.SMAZANO=[];
  const PLNA={text:'Hello',foto:'https://firebasestorage.googleapis.com/v0/b/x/o/a.jpg?alt=media',skryt:[],email:'anna@example.com',odkazy:[{nazev:'mastodon',adresa:'https://mastodon.social/@anna'},{nazev:'my shop',adresa:'https://shop.example.com/'}]};
  const ulozene=()=>{const z=global.ZAPSANO.filter(x=>/stranky\/m1$/.test(x.p));return z.length?z[z.length-1].d.me:null;};
  global.STRANKY=S(PLNA);
  let r=await run('https://mercatino.nothings.me/me',{docs:[]}),W=global.OKNO,d=W.document;await w8(200);
  ok('no errors (visitor)',!r.errs.length);if(r.errs.length)console.log(r.errs);
  const slova=()=>[...d.querySelectorAll('.me-odkazy-rada > *')].map(x=>x.textContent).join('|');
  ok('visitor: email, then the links in order, no + Link',slova()==='email|mastodon|my shop');
  ok('the heading comes first, the photo under it, then the text and the row',[...d.querySelectorAll('.zm-nadpis, .me-fotka-radek, .me-text, .me-odkazy')].map(x=>x.className.split(' ').pop()).join()==='nw-nadpis,me-fotka-radek,me-text,me-odkazy');
  ok('visitor: the address is nowhere on the page before a tap',!d.body.innerHTML.includes('anna@example.com'));
  const a=d.querySelector('.me-odkazy a');
  ok('visitor: a link opens elsewhere and is not followed',a.href==='https://mastodon.social/@anna'&&a.target==='_blank'&&/nofollow/.test(a.rel)&&/noopener/.test(a.rel));
  d.querySelector('.me-odkazy button').click();await w8(50);
  ok('visitor: the tap turns the word into the address with mailto',slova()==='anna@example.com|mastodon|my shop'&&d.querySelector('.me-odkazy a').getAttribute('href')==='mailto:anna@example.com');
  const cm=W.eval('cistyMe'),nz=W.eval('nazevOdkazuMe'),ad=W.eval('cistaAdresaMe'),em=W.eval('cistyEmailMe');
  ok('names from addresses',nz('https://www.instagram.com/anna')==='instagram'&&nz('https://fosstodon.org/@anna')==='mastodon'&&nz('https://www.mercatino.cz/x')==='mercatino.cz');
  ok('addresses: https only, http is raised, the rest refused',ad('instagram.com/a')==='https://instagram.com/a'&&ad('http://a.cz/')==='https://a.cz/'&&!ad('javascript:alert(1)')&&!ad('data:text/html,x')&&!ad('hello'));
  ok('e-mails: no extra headers or spaces',em(' mailto:a@b.cz ')==='a@b.cz'&&!em('a@b.cz?bcc=c@d.cz')&&!em('a b@c.cz')&&!em('a@b'));
  ok('at most five links, no duplicates, bad ones dropped',cm({odkazy:Array.from({length:9},(_,i)=>({nazev:'n'+i,adresa:'https://e.com/'+i})).concat([{adresa:'javascript:1'}])}).odkazy.length===5&&cm({odkazy:[{adresa:'https://e.com/'},{adresa:'https://e.com/'}]}).odkazy.length===1);
  ok('a page saved before me762 gets empty fields',cm({text:'a'}).email===''&&cm({text:'a'}).odkazy.length===0);
  global.STRANKY=S({text:'Hello',foto:'',skryt:[]});
  r=await run('https://mercatino.nothings.me/me',{docs:[]});d=global.OKNO.document;await w8(200);
  ok('visitor: nothing filled in, no row',!d.querySelector('.me-odkazy'));
  // owner
  r=await run('https://mercatino.nothings.me/me',{docs:[],authUid:'U1'});d=global.OKNO.document;await w8(400);
  ok('no errors (owner)',!r.errs.length);if(r.errs.length)console.log(r.errs);
  ok('owner: an empty row offers + Link',slova()==='+ Link');
  const otevri=async()=>{d.querySelector('.me-odkazy-plus').click();await w8(50);};
  const pis=async(id,v)=>{nastav(d.getElementById(id),v);await w8(40);};
  const stisk=async re=>{tlac(d.querySelector('.me-pole-odkaz'),re).click();await w8(150);};
  await otevri();await pis('me-adresa','instagram.com/anna');
  ok('the name fills itself in',d.getElementById('me-nazev').value==='instagram');
  await pis('me-nazev','photos');await pis('me-adresa','instagram.com/anna2');
  ok('a typed name stays',d.getElementById('me-nazev').value==='photos');
  await stisk(/^Add$/);
  ok('Add saves the link and keeps the text',JSON.stringify(ulozene().odkazy)==='[{"nazev":"photos","adresa":"https://instagram.com/anna2"}]'&&ulozene().text==='Hello'&&ulozene().email==='');
  global.ZAPSANO=[];await otevri();await pis('me-adresa','not an address');await stisk(/^Add$/);
  ok('nonsense is refused with a sentence, nothing saved',!!d.querySelector('.me-pole-odkaz .zm-chyba')&&!ulozene());
  await pis('me-adresa','anna@example.com');
  ok('an e-mail needs no name and says how it shows',!d.getElementById('me-nazev')&&/only after a tap/.test(d.querySelector('.me-pole-odkaz').textContent));
  await stisk(/^Add$/);
  ok('the e-mail is saved on its own',ulozene()&&ulozene().email==='anna@example.com');
  global.STRANKY=S(PLNA);global.ZAPSANO=[];
  r=await run('https://mercatino.nothings.me/me',{docs:[],authUid:'U1'});d=global.OKNO.document;await w8(400);
  ok('owner: the words are buttons and + Link is last',slova()==='email|mastodon|my shop|+ Link');
  [...d.querySelectorAll('.me-slovo')][2].click();await w8(50);
  ok('a tap on a word opens it',d.getElementById('me-adresa').value==='https://shop.example.com/'&&d.getElementById('me-nazev').value==='my shop');
  await stisk(/^Remove$/);
  ok('Remove takes out only that one',ulozene().odkazy.length===1&&ulozene().odkazy[0].nazev==='mastodon'&&ulozene().email==='anna@example.com');
  global.STRANKY=S(Object.assign({},PLNA,{odkazy:Array.from({length:5},(_,i)=>({nazev:'n'+i,adresa:'https://e.com/'+i}))}));
  r=await run('https://mercatino.nothings.me/me',{docs:[],authUid:'U1'});d=global.OKNO.document;await w8(400);
  ok('a full row has no + Link',!d.querySelector('.me-odkazy-plus')&&d.querySelectorAll('.me-slovo').length===6);
  console.log('Me me762: kontrol '+pocet+', nesedí '+zle);process.exit(zle?1:0);
})();
