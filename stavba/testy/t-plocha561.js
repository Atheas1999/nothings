// me561: položka „Přidat na plochu“ v menu vlastníka (window.nothingsInstalace z js/instalace.js)
const {JSDOM}=require('jsdom');const fs=require('fs');
const code=fs.readFileSync(process.env.ME_DIR+'/js/instalace.js','utf8').replace(/2500|3500/g,'5');
const IOS='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const AND='Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
let chyby=0;const ok=(c,m)=>{if(!c){chyby++;console.log('CHYBA: '+m)}};
function okno({ua,coarse=true,standalone=false,dismissed=true,signed=true}){
  const d=new JSDOM('<!doctype html><body></body>',{url:'https://zoli.nothings.me/',runScripts:'outside-only',pretendToBeVisual:true});const w=d.window;
  Object.defineProperty(w.navigator,'userAgent',{value:ua,configurable:true});
  w.matchMedia=q=>({matches:/coarse/.test(q)?coarse:/standalone/.test(q)?standalone:false});
  if(signed)w.localStorage.setItem('nothings-byl-prihlasen','1');if(dismissed)w.localStorage.setItem('nothings-instalace-skryta','1');
  w.NOTHINGS_CONFIG={jazyk:'en'};w.eval(code);return w;
}
const pauza=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  // počítač: žádná položka
  let w=okno({ua:'Mozilla/5.0 (Macintosh) Chrome/130',coarse:false});ok(!w.nothingsInstalace,'počítač má položku');
  // z plochy: žádná položka
  w=okno({ua:IOS,standalone:true});ok(!w.nothingsInstalace,'z plochy má položku');
  // iPhone, pruh dřív zavřený: položka je, otevře návod, zavření nic neukládá navíc
  w=okno({ua:IOS});ok(w.nothingsInstalace&&w.nothingsInstalace.dostupna(),'iPhone nemá položku');
  w.dispatchEvent(new w.Event('load'));await pauza(30);ok(!w.document.getElementById('nothings-instalace'),'zavřený pruh se vrátil sám');
  w.nothingsInstalace.spust();let p=w.document.getElementById('nothings-instalace');ok(p&&/Share/.test(p.textContent),'iPhone: návod se neukázal');
  p.querySelector('button').click();ok(!w.document.getElementById('nothings-instalace'),'návod nejde zavřít');
  // iPhone, pruh nikdy nezavřený: zavření návodu z menu nesmí schovat pruh napořád
  w=okno({ua:IOS,dismissed:false,signed:false});w.nothingsInstalace.spust();w.document.querySelector('#nothings-instalace button').click();
  ok(w.localStorage.getItem('nothings-instalace-skryta')!=='1','zavření z menu se zapamatovalo');
  // Android bez události: položka není
  w=okno({ua:AND});ok(w.nothingsInstalace.dostupna(),'Android bez okna instalace nemá položku');w.nothingsInstalace.spust();ok(/⋮/.test(w.document.getElementById('nothings-instalace').textContent),'Android bez okna: návod s menu se neukázal');
  // Android s událostí: položka spustí systémové okno, po instalaci zmizí
  w=okno({ua:AND});let prompted=false;const e=new w.Event('beforeinstallprompt',{cancelable:true});e.prompt=()=>{prompted=true};e.userChoice=Promise.resolve({outcome:'accepted'});w.dispatchEvent(e);
  ok(w.nothingsInstalace.dostupna(),'Android s událostí nemá položku');w.nothingsInstalace.spust();ok(prompted,'Android: okno instalace se nespustilo');
  w.dispatchEvent(new w.Event('appinstalled'));ok(!w.nothingsInstalace.dostupna(),'po instalaci položka zůstala');
  // gallery.js má položku v obou menu
  const g=fs.readFileSync(process.env.ME_DIR+'/js/gallery.js','utf8');ok((g.match(/T\("Přidat na plochu"\)/g)||[]).length===2,'položka není v obou menu');
  console.log(chyby?('t-plocha561: '+chyby+' chyb'):'t-plocha561: vše v pořádku');process.exitCode=chyby?1:0;
})();
