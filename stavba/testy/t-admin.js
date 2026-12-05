const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');
const html=fs.readFileSync((process.env.ME_DIR||'/home/claude/me')+'/admin.html','utf8').replace(/<script src=[^>]*><\/script>/g,'').replace(/<link[^>]*>/g,'');
function run(isAdmin){
  const errs=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>errs.push(e.message.slice(0,120)));
  const dom=new JSDOM(html,{url:'https://nothings.me/admin',runScripts:'outside-only',virtualConsole:vc});const w=dom.window;
  const store={pozvani:{'a@b.cz':{createdAt:1}},denik:{zoli:{uid:'U1',createdAt:5},pepa:{uid:'U2',createdAt:9}},ucty:{U1:{jmeno:'zoli',email:'z@x.cz'},U2:{jmeno:'pepa',email:'a@b.cz'}},blokovane:{},predplatne:{},
    'denik/pepa/galerie-v2':{e1:{deleted:false,updatedAt:1700000000000},e2:{deleted:false,updatedAt:1800000000000},meta:{}},'denik/pepa/stranky':{s1:{}},'denik/zoli/galerie-v2':{}};
  const log=[];
  const snap=(col)=>{const o=store[col]||{};const docs=Object.keys(o).map(id=>({id,data:()=>({...o[id]}),ref:{_c:col,_id:id}}));return {size:docs.length,empty:!docs.length,docs,forEach(f){docs.forEach(f)},data:()=>({count:docs.length})}};
  const deny=()=>Promise.reject(Object.assign(new Error('x'),{code:'permission-denied'}));
  const q=col=>{const o={where(){return o},orderBy(){return o},limit(){return o},count(){return {get:()=>Promise.resolve(snap(col))}},get:()=>isAdmin?Promise.resolve(snap(col)):deny()};return o};
  const db={collection:q,doc:p=>{const [c,...r]=[p.slice(0,p.lastIndexOf('/')),p.slice(p.lastIndexOf('/')+1)];return {_c:c,_id:r[0],get(){const o=(store[c]||{})[r[0]];return Promise.resolve({exists:!!o,data:()=>o})},set(v){log.push('SET '+p);(store[c]=store[c]||{})[r[0]]=v;return Promise.resolve()},delete(){log.push('DEL '+p);if(store[c])delete store[c][r[0]];return Promise.resolve()}}},
    batch:()=>{const ops=[];return {delete(ref){ops.push(ref)},commit(){ops.forEach(r=>{if(store[r._c])delete store[r._c][r._id]});log.push('BATCH del '+ops.length);return Promise.resolve()}}}};
  const user={uid:'A',email:'admin@x.cz'};
  w.NOTHINGS_CONFIG={firebase:{apiKey:'k'}};
  w.firebase={initializeApp(){},auth:Object.assign(()=>({onAuthStateChanged(f){setTimeout(()=>f(user),0)},signOut(){}}),{GoogleAuthProvider:function(){}}),firestore:Object.assign(()=>db,{Timestamp:{fromMillis:ms=>({toMillis:()=>ms})}}),
    storage:()=>({ref:p=>({listAll:()=>Promise.resolve({items:[{delete:()=>{log.push('FOTO del');return Promise.resolve()}},{delete:()=>{log.push('FOTO del');return Promise.resolve()}}]})})})};
  w.eval([...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].pop()[1]);
  const d=w.document;const wait=ms=>new Promise(r=>setTimeout(r,ms));const vis=()=>['krok-cekam','krok-prihlaseni','krok-nespravce','krok-chyba','krok-admin'].filter(k=>!d.getElementById(k).hidden).join();
  return (async()=>{await wait(40);const out=['vis='+vis()];if(!isAdmin)return out.concat(errs);
    out.push('pozvani rows: '+[...d.querySelectorAll('#t-pozvani tr')].map(r=>r.textContent).join(' | '));
    d.querySelectorAll('#radek-zoli .akce button')[0].click();await wait(15);out.push('zoli +30: '+d.querySelector('#radek-zoli .ucet').textContent);d.querySelectorAll('#radek-zoli .akce button')[2].click();await wait(15);out.push('zoli lifetime: '+d.querySelector('#radek-zoli .ucet').textContent+' typ='+store.predplatne.zoli.typ);
    d.getElementById('text-stranky').value='## Test\n\nAhoj [DOPLNIT]';d.getElementById('tl-ulozit-text').click();await wait(15);out.push('text: '+d.getElementById('hl-texty').textContent+' | saved='+!!(store.web&&store.web.terms));
    out.push('deniky rows: '+[...d.querySelectorAll('#t-deniky > article')].map(r=>r.textContent).join(' | '));
    d.getElementById('pozvat-email').value='  Novy@Example.com ';d.getElementById('form-pozvat').dispatchEvent(new w.Event('submit',{cancelable:true}));await wait(20);
    out.push('after invite: '+d.querySelectorAll('#t-pozvani tr').length+' | '+d.getElementById('hl-pozvani').textContent.slice(0,50));
    d.getElementById('pozvat-email').value='nesmysl';d.getElementById('form-pozvat').dispatchEvent(new w.Event('submit',{cancelable:true}));await wait(10);out.push('bad: '+d.getElementById('hl-pozvani').textContent);
    d.querySelectorAll('#radek-pepa .akce button')[3].click();await wait(20);out.push('block: '+d.querySelector('#radek-pepa .stav').textContent+' store='+JSON.stringify(Object.keys(store.blokovane)));
    d.querySelectorAll('#radek-pepa .akce button')[4].click();await wait(5);const p=d.getElementById('smaz-potvrzeni');
    p.value='zoli';p.dispatchEvent(new w.Event('input'));out.push('wrong name disabled='+d.getElementById('tl-smazat').disabled);
    p.value='/pepa';p.dispatchEvent(new w.Event('input'));out.push('right name disabled='+d.getElementById('tl-smazat').disabled);
    d.getElementById('form-smazat').dispatchEvent(new w.Event('submit',{cancelable:true}));await wait(60);
    out.push('after delete: '+d.getElementById('hl-deniky').textContent+' | denik keys='+Object.keys(store.denik)+' ucty='+Object.keys(store.ucty)+' entries='+Object.keys(store['denik/pepa/galerie-v2']).length+' rows='+d.querySelectorAll('#t-deniky > article').length);
    out.push('log: '+log.join(', '));return out.concat(errs)})();
}
(async()=>{console.log((await run(true)).join('\n'));console.log('--- non-admin');console.log((await run(false)).join('\n'));})();
