const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');
const html=fs.readFileSync((process.env.ME_DIR||'/home/claude/me')+'/start.html','utf8').replace(/<script src=[^>]*><\/script>/g,'').replace(/<link[^>]*>/g,'');
let zle=0,pocet=0;const ok=(p,c)=>{pocet++;if(!c)zle++;console.log((c?'ok    | ':'ROZBITO | ')+p);};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
// me650: jméno z úvodní stránky přežije i novou načtenou stránku /start (odkaz z e-mailu)
function run({hash='',ulozeno=null,prihlasen=false}){
  const vc=new VirtualConsole();const dom=new JSDOM(html,{url:'https://nothings.me/start'+hash,runScripts:'outside-only',virtualConsole:vc});const w=dom.window;
  if(ulozeno!==null)w.localStorage.setItem('nothings-zvolene-jmeno',ulozeno);
  const log=[];let user=prihlasen?{uid:'U9',email:'a@b.c'}:null;let cb=null;
  const au={onAuthStateChanged(f){cb=f;setTimeout(()=>f(user),0)},get currentUser(){return user},signInWithPopup(){user={uid:'U9',email:'a@b.c'};setTimeout(()=>cb(user),0);return Promise.resolve({user,credential:{idToken:'T'}})},signOut(){user=null;cb(null)}};
  const db={doc:p=>({p,get:()=>Promise.resolve({exists:false,data:()=>({})})}),batch:()=>({set(){},commit(){return Promise.resolve()}})};
  w.NOTHINGS_CONFIG={firebase:{apiKey:'k'}};
  w.firebase={initializeApp(){},auth:Object.assign(()=>au,{GoogleAuthProvider:function(){this.setCustomParameters=()=>{};this.addScope=()=>{}}}),firestore:Object.assign(()=>db,{FieldValue:{serverTimestamp:()=>'SRV'}})};
  const code=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].pop()[1];
  w.eval(code.replace(/location\.replace\(/g,'window.__nav('));w.__nav=u=>log.push('NAV '+u);
  return wait(40).then(()=>{w.document.getElementById('tl-google').click();return wait(80);}).then(()=>({w,d:w.document,log}));
}
(async()=>{
  // 1) první příchod z úvodní stránky: #name se předvyplní, uloží a z adresy zmizí
  let r=await run({hash:'#name=anna'});
  ok('jméno z #name se předvyplní',r.d.getElementById('jmeno').value==='anna');
  ok('jméno se uloží do localStorage',/^anna\|\d+$/.test(r.w.localStorage.getItem('nothings-zvolene-jmeno')||''));
  ok('#name zmizí z adresy',r.w.location.hash==='');
  // 2) nová stránka bez #name (odkaz z e-mailu), uložené jméno čerstvé: předvyplní se
  r=await run({ulozeno:'anna|'+Date.now()});
  ok('po novém načtení se jméno předvyplní z paměti',r.d.getElementById('jmeno').value==='anna');
  // 3) staré jméno (3 hodiny): nepředvyplní se a paměť se vyčistí
  r=await run({ulozeno:'anna|'+(Date.now()-3*3600*1000)});
  ok('staré jméno se nepředvyplní',r.d.getElementById('jmeno').value==='');
  ok('staré jméno se z paměti smaže',r.w.localStorage.getItem('nothings-zvolene-jmeno')===null);
  // 4) poškozená paměť nic nerozbije
  r=await run({ulozeno:'<script>x|abc'});
  ok('poškozená paměť se ignoruje',r.d.getElementById('jmeno').value==='');
  // 5) po založení deníku se jméno z paměti smaže
  r=await run({ulozeno:'anna|'+Date.now()});
  await wait(100);r.d.getElementById('form-jmeno').dispatchEvent(new r.w.Event('submit',{cancelable:true}));await wait(150);
  ok('deník se založí a odejde se na jeho adresu',r.log.some(l=>/NAV https:\/\/anna\./.test(l))||(console.log(r.log),false));
  ok('po založení deníku se jméno z paměti smaže',r.w.localStorage.getItem('nothings-zvolene-jmeno')===null);
  console.log('jméno z úvodu me650: kontrol '+pocet+', nesedí '+zle);
  process.exit(zle?1:0);
})();
