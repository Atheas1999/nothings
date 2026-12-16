// me648: přehled konceptů a koše v administraci (jen počty, až po kliknutí)
const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');
const html=fs.readFileSync((process.env.ME_DIR||'/home/claude/me')+'/admin.html','utf8').replace(/<script src=[^>]*><\/script>/g,'').replace(/<link[^>]*>/g,'');
let bad=0,n=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('NE    | '+t)}else console.log('ok    | '+t)};
(async()=>{
  const errs=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>errs.push(e.message.slice(0,120)));
  const dom=new JSDOM(html,{url:'https://nothings.me/admin',runScripts:'outside-only',virtualConsole:vc});const w=dom.window;
  const store={denik:{zoli:{uid:'U1',createdAt:5},pepa:{uid:'U2',createdAt:9}},ucty:{U1:{jmeno:'zoli',email:'z@x.cz'},U2:{jmeno:'pepa',email:'a@b.cz'}},blokovane:{},predplatne:{},
    'denik/pepa/galerie-v2-koncepty':{a:{},b:{},c:{}},'denik/pepa/stranky-koncepty':{a:{}},'denik/pepa/galerie-v2-kos':{a:{},b:{}},'denik/pepa/stranky-kos':{},
    'denik/zoli/galerie-v2-koncepty':{a:{}},'denik/zoli/stranky-koncepty':{},'denik/zoli/galerie-v2-kos':{a:{},b:{},c:{},d:{},e:{}},'denik/zoli/stranky-kos':{a:{}}};
  const cteni=[];
  const snap=col=>{const o=store[col]||{};const docs=Object.keys(o).map(id=>({id,data:()=>({...o[id]}),ref:{}}));return {size:docs.length,empty:!docs.length,docs,forEach(f){docs.forEach(f)},data:()=>({count:docs.length})}};
  const q=col=>{const o={where(){return o},orderBy(){return o},limit(){return o},count(){return {get:()=>{cteni.push(col);return Promise.resolve(snap(col))}}},get:()=>{cteni.push(col);return Promise.resolve(snap(col))}};return o};
  const db={collection:q,doc:p=>{const c=p.slice(0,p.lastIndexOf('/')),i=p.slice(p.lastIndexOf('/')+1);return {get(){const o=(store[c]||{})[i];return Promise.resolve({exists:!!o,data:()=>o})},set(){return Promise.resolve()},delete(){return Promise.resolve()}}},batch:()=>({delete(){},commit(){return Promise.resolve()}})};
  w.NOTHINGS_CONFIG={firebase:{apiKey:'k'}};
  w.firebase={initializeApp(){},auth:Object.assign(()=>({onAuthStateChanged(f){setTimeout(()=>f({uid:'A',email:'admin@x.cz'}),0)},signOut(){}}),{GoogleAuthProvider:function(){}}),firestore:Object.assign(()=>db,{Timestamp:{fromMillis:ms=>({toMillis:()=>ms})}}),storage:()=>({ref:()=>({listAll:()=>Promise.resolve({items:[]})})})};
  w.eval([...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].pop()[1]);
  const d=w.document,wait=ms=>new Promise(r=>setTimeout(r,ms));
  await wait(60);
  ok(!cteni.some(c=>/koncepty|kos$/.test(c)),'před kliknutím se koncepty ani koš nečtou');
  ok(d.getElementById('kos-souhrn').hidden&&d.getElementById('kos-obal').hidden,'před kliknutím nejsou čísla vidět');
  d.getElementById('tl-kos-nacist').click();await wait(60);
  const t=id=>d.getElementById(id).textContent;
  ok(t('k-kp')==='4'&&t('k-ks')==='1'&&t('k-op')==='7'&&t('k-os')==='1','součty: '+['k-kp','k-ks','k-op','k-os'].map(t).join('/'));
  const radky=[...d.querySelectorAll('#t-kos tr')].map(r=>[...r.children].map(c=>c.textContent).join(','));
  ok(radky.length===2&&radky[0]==='zoli,1,0,5,1'&&radky[1]==='pepa,3,1,2,0','řádky po denících, nejvíc nahoře: '+radky.join(' | '));
  ok(!d.getElementById('kos-souhrn').hidden&&!d.getElementById('kos-obal').hidden&&/Stav k/.test(t('hl-kos')),'po kliknutí se čísla ukážou a je tam čas');
  ok(d.getElementById('tl-kos-nacist').textContent==='Načíst znovu'&&!d.getElementById('tl-kos-nacist').disabled,'tlačítko nabídne Načíst znovu');
  ok(errs.length===0,'bez chyb ve skriptu '+errs.join(';'));
  console.log('t-kos648: pokusů '+n+', nesedí '+bad);process.exit(bad?1:0);
})();
