// me704: schránky AI agentů: obrazovka na /start a seznam domén v administraci
const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');
const cti=f=>fs.readFileSync((process.env.ME_DIR||'/home/claude/me')+'/'+f,'utf8');
const holy=h=>h.replace(/<script src=[^>]*><\/script>/g,'').replace(/<link[^>]*>/g,'');
const kod=h=>[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].pop()[1];
let zle=0,pocet=0;const ok=(p,c)=>{pocet++;if(!c)zle++;console.log((c?'ok    | ':'ROZBITO | ')+p);};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const SEZNAM={'nastaveni/agenti':{domeny:['agentmail.to','mail.grokbot.com','nylas.email']}};
async function start(email,data,{cesta='/start',spadne=false}={}){
  const html=holy(cti('start.html'));const w=new JSDOM(html,{url:'https://nothings.me'+cesta,runScripts:'outside-only',virtualConsole:new VirtualConsole()}).window;
  const log=[];let user=null,cb=null;
  const au={onAuthStateChanged(f){cb=f;setTimeout(()=>f(user),0)},get currentUser(){return user},signInWithPopup(){user={uid:'U9',email};setTimeout(()=>cb(user),0);return Promise.resolve({user,credential:{idToken:'T'}})},signOut(){user=null;cb(null);return Promise.resolve()}};
  const db={doc:p=>({get:()=>spadne&&p==='nastaveni/agenti'?Promise.reject(new Error('x')):Promise.resolve({exists:!!data[p],data:()=>data[p]})}),batch:()=>({set(){},commit:()=>Promise.resolve()})};
  w.NOTHINGS_CONFIG={firebase:{apiKey:'k'}};
  w.firebase={initializeApp(){},auth:Object.assign(()=>au,{GoogleAuthProvider:function(){this.setCustomParameters=()=>{};this.addScope=()=>{}}}),firestore:Object.assign(()=>db,{FieldValue:{serverTimestamp:()=>'S'}})};
  w.__nav=u=>log.push(u);w.eval(kod(html).replace(/location\.replace\(/g,'window.__nav('));
  await wait(40);w.document.getElementById('tl-google').click();await wait(90);
  const d=w.document,vidim=()=>[...d.querySelectorAll('.krok')].filter(k=>!k.hidden).map(k=>k.id).join();
  return {d,log,vidim};
}
async function admin(ulozeno){
  const html=holy(cti('admin.html'));const w=new JSDOM(html,{url:'https://nothings.me/admin',runScripts:'outside-only',virtualConsole:new VirtualConsole()}).window;
  const store=ulozeno?{'nastaveni/agenti':ulozeno}:{};const prazdno={size:0,empty:true,docs:[],forEach(){},data:()=>({count:0})};
  const q={where:()=>q,orderBy:()=>q,limit:()=>q,count:()=>q,get:()=>Promise.resolve(prazdno)};
  const db={collection:()=>q,doc:p=>({get:()=>Promise.resolve({exists:!!store[p],data:()=>store[p]}),set(v){store[p]=v;return Promise.resolve()}})};
  w.NOTHINGS_CONFIG={firebase:{apiKey:'k'}};
  w.firebase={initializeApp(){},auth:Object.assign(()=>({onAuthStateChanged(f){setTimeout(()=>f({uid:'A',email:'a@x.cz'}),0)},signOut(){}}),{GoogleAuthProvider:function(){}}),firestore:Object.assign(()=>db,{Timestamp:{fromMillis:m=>({toMillis:()=>m})}}),storage:()=>({})};
  w.eval(kod(html));await wait(60);const d=w.document;
  return {d,store,uloz:async t=>{d.getElementById('agenti-domeny').value=t;d.getElementById('tl-ulozit-agenti').click();await wait(20);return d.getElementById('hl-agenti').textContent;}};
}
(async()=>{
  let r=await start('bot7+nothings@agentmail.to',SEZNAM);
  ok('schránka agenta vidí vysvětlení, ne volbu adresy',r.vidim()==='krok-agent');
  ok('text říká, co dělat a kam napsat',/Please sign up with your own email address\. Nothings is for people\./.test(r.d.getElementById('krok-agent').textContent)&&/Think this is a mistake\? Write to info@nothings\.me/.test(r.d.getElementById('krok-agent').textContent));
  r.d.getElementById('tl-odhlasit4').click();await wait(40);
  ok('Use a different account vrátí přihlášení',r.vidim()==='krok-prihlaseni');
  ok('velká písmena a subdoména se poznají',(await start('A@X.Nylas.Email',SEZNAM)).vidim()==='krok-agent');
  ok('běžný e-mail jde na volbu adresy',(await start('anna@example.com',SEZNAM)).vidim()==='krok-jmeno');
  ok('podobná doména jde na volbu adresy',(await start('a@notagentmail.to',SEZNAM)).vidim()==='krok-jmeno');
  ok('bez uloženého seznamu se nic nemění',(await start('x@agentmail.to',{})).vidim()==='krok-jmeno');
  ok('nenačtený seznam nikoho nezastaví',(await start('anna@example.com',SEZNAM,{spadne:true})).vidim()==='krok-jmeno');
  ok('pozvaný jde dál',(await start('x@agentmail.to',{...SEZNAM,'pozvani/x@agentmail.to':{createdAt:1}})).vidim()==='krok-jmeno');
  r=await start('x@agentmail.to',{...SEZNAM,'ucty/U9':{jmeno:'stary'}});
  ok('kdo už deník má, jde do něj',r.log.some(u=>/^https:\/\/stary\./.test(u)));
  r=await start('x@agentmail.to',SEZNAM,{cesta:'/signin'});const pred=r.vidim();r.d.getElementById('tl-zacit').click();await wait(40);
  ok('i cesta přes /signin skončí vysvětlením',pred==='krok-neni'&&r.vidim()==='krok-agent');
  let a=await admin(null);const navrh=a.d.getElementById('agenti-domeny').value.split('\n');
  ok('administrace nabídne návrh a řekne, že ještě neplatí',navrh.includes('agentmail.to')&&navrh.includes('mail.grokbot.com')&&!navrh.includes('lumbox.co')&&/jen návrh/.test(a.d.getElementById('hl-agenti').textContent)&&!a.store['nastaveni/agenti']);
  await a.uloz('@AgentMail.to\nagentmail.to, mail.grokbot.com');
  ok('uloží malými písmeny, bez zavináče a bez opakování',JSON.stringify(a.store['nastaveni/agenti'].domeny)==='["agentmail.to","mail.grokbot.com"]');
  ok('gmail.com zakázat nejde',/běžní lidé/.test(await a.uloz('agentmail.to\ngmail.com'))&&a.store['nastaveni/agenti'].domeny.length===2);
  ok('celý e-mail není doména',/není doména/.test(await a.uloz('joe@agentmail.to')));
  a=await admin({domeny:['jen.tahle']});
  ok('uložený seznam má přednost před návrhem',a.d.getElementById('agenti-domeny').value==='jen.tahle');
  const t=cti('js/texty.js');
  ok('Terms i Privacy o tom mluví',/Journals are started by people\. We may refuse sign-ups from email services made for AI agents\./.test(t)&&/we check whether your address comes from an email service made for AI agents/.test(t));
  console.log('schránky agentů me704: kontrol '+pocet+', nesedí '+zle);process.exit(zle?1:0);
})();
