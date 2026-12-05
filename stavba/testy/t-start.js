const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');
const html=fs.readFileSync((process.env.ME_DIR||'/home/claude/me')+'/start.html','utf8').replace(/<script src=[^>]*><\/script>/g,'').replace(/<link[^>]*>/g,'');
function run({ucet=null,taken=[]}){
  const vc=new VirtualConsole();const dom=new JSDOM(html,{url:'https://nothings.me/start',runScripts:'outside-only',virtualConsole:vc});const w=dom.window;
  const log=[];let user=null;let cb=null;
  const au={onAuthStateChanged(f){cb=f;setTimeout(()=>f(user),0)},signInWithPopup(){user={uid:'U9',email:'a@b.c'};setTimeout(()=>cb(user),0);return Promise.resolve()},signOut(){user=null;cb(null)}};
  const db={doc:p=>({p,get:()=>Promise.resolve(p==='ucty/U9'?{exists:!!ucet,data:()=>({jmeno:ucet})}:{exists:taken.includes(p.split('/')[1]),data:()=>({})})}),
    batch:()=>{const ops=[];return {set(d,v){ops.push(d.p+'='+JSON.stringify(v).replace(/\d{10,}/g,'T'))},commit(){log.push('commit '+ops.join(' | '));return ops.some(o=>taken.some(t=>o.startsWith('denik/'+t+'=')))?Promise.reject(new Error('denied')):Promise.resolve()}}}};
  w.NOTHINGS_CONFIG={firebase:{apiKey:'k'}};
  w.firebase={initializeApp(){},auth:Object.assign(()=>au,{GoogleAuthProvider:function(){}}),firestore:Object.assign(()=>db,{FieldValue:{serverTimestamp:()=>'SRV'}})};
  const code=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].pop()[1];
  // location.replace v jsdom neumi navigovat: zachytime
  w.eval(code.replace(/location\.replace\(/g,'window.__nav('));w.__nav=u=>log.push('NAV '+u);
  const d=w.document;const vis=()=>['krok-cekam','krok-prihlaseni','krok-jmeno','krok-chyba'].filter(k=>!d.getElementById(k).hidden).join();
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  return (async()=>{await wait(20);log.push('1:'+vis());d.getElementById('tl-google').click();await wait(30);log.push('2:'+vis());
    const p=d.getElementById('jmeno');const type=v=>{p.value=v;p.dispatchEvent(new w.Event('input'))};
    type('Ab');log.push('"Ab"→'+p.value+' dis='+d.getElementById('tl-zalozit').disabled+' | '+d.getElementById('hl-jmeno').textContent);
    type('admin');log.push('admin dis='+d.getElementById('tl-zalozit').disabled);
    type('My Journal!');log.push('→'+p.value+' dis='+d.getElementById('tl-zalozit').disabled);
    type('obsazeno');d.getElementById('form-jmeno').dispatchEvent(new w.Event('submit',{cancelable:true}));await wait(30);log.push('taken: '+d.getElementById('hl-jmeno').textContent);
    type('zoli');d.getElementById('form-jmeno').dispatchEvent(new w.Event('submit',{cancelable:true}));await wait(30);
    return log;})();
}
(async()=>{console.log((await run({taken:['obsazeno']})).join('\n'));console.log('--- existing');console.log((await run({ucet:'zoli'})).slice(0,4).join('\n'));})();
