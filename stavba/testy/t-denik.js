const {JSDOM}=require('jsdom');const fs=require('fs');
const code=fs.readFileSync((process.env.ME_DIR||'/home/claude/me')+'/js/denik.js','utf8');
function run(url){const d=new JSDOM('<!doctype html><body></body>',{url,runScripts:'outside-only'});const w=d.window;
 let red=null; 
 try{w.eval(code);}catch(e){return url+' ERR '+e.message}
 w.localStorage.setItem('galerie-credo','x'); w.localStorage.setItem('nothings-jazyk','en');
 const keys=[];for(let i=0;i<w.localStorage.length;i++)keys.push(w.localStorage.key(i));
 return url+' -> denik='+JSON.stringify(w.NOTHINGS_DENIK)+' keys='+keys.join(',')+' get='+w.localStorage.getItem('galerie-credo');}
['https://nothings.me/zoli','https://nothings.me/zoli/o-projektu','https://nothings.me/js','https://nothings.me/a','https://nothings.me/my-journal/','https://nothings.me/-bad'].forEach(u=>console.log(run(u)));
