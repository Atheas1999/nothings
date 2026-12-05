const {JSDOM}=require('jsdom');const fs=require('fs');
const code=fs.readFileSync((process.env.ME_DIR||'/home/claude/me')+'/js/instalace.js','utf8').replace(/2500|3500/g,'5');
function run(name,{ua,signed=true,coarse=true,standalone=false,bip=false,dismissed=false}){
  const d=new JSDOM('<!doctype html><body></body>',{url:'https://nothings.me/zoli',runScripts:'outside-only',pretendToBeVisual:true});const w=d.window;Object.defineProperty(w.navigator,'userAgent',{value:ua,configurable:true});
  w.matchMedia=q=>({matches:/coarse/.test(q)?coarse:/standalone/.test(q)?standalone:false});
  if(signed)w.localStorage.setItem('nothings-byl-prihlasen','1'); if(dismissed)w.localStorage.setItem('nothings-instalace-skryta','1');
  w.NOTHINGS_CONFIG={jazyk:'en'};
  w.eval(code);
  let prompted=false;
  if(bip){const e=new w.Event('beforeinstallprompt',{cancelable:true});e.prompt=()=>{prompted=true};e.userChoice=Promise.resolve({outcome:'accepted'});w.dispatchEvent(e);}
  w.dispatchEvent(new w.Event('load'));
  return new Promise(r=>setTimeout(async()=>{const p=w.document.getElementById('nothings-instalace');let out=name+': '+(p?('BAR "'+p.querySelector('span').textContent.slice(0,40)+'" buttons='+p.querySelectorAll('button').length):'none');
    if(p&&bip){p.querySelector('button').click();await new Promise(x=>setTimeout(x,10));out+=' prompted='+prompted+' after='+!!w.document.getElementById('nothings-instalace')+' saved='+w.localStorage.getItem('nothings-instalace-skryta');}
    else if(p){p.querySelectorAll('button')[p.querySelectorAll('button').length-1].click();out+=' closed→'+!!w.document.getElementById('nothings-instalace')+' saved='+w.localStorage.getItem('nothings-instalace-skryta');}
    r(out)},40));
}
const IOS='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const AND='Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
(async()=>{for(const [n,o] of [['ios owner',{ua:IOS}],['ios visitor',{ua:IOS,signed:false}],['ios dismissed',{ua:IOS,dismissed:true}],['ios standalone',{ua:IOS,standalone:true}],['ios chrome',{ua:IOS.replace('Version/18.0','CriOS/130.0')}],['android no event',{ua:AND}],['android event',{ua:AND,bip:true}],['desktop event',{ua:'Mozilla/5.0 (Macintosh) Chrome/130',coarse:false,bip:true}]])console.log(await run(n,o));})();
