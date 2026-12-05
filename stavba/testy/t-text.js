// Prevod prosteho textu na stranku: nesmi propustit HTML ani skript.
const {JSDOM}=require('jsdom');const fs=require('fs');
const ME=(process.env.ME_DIR||'/home/claude/me')+'/';
const d=new JSDOM('<!doctype html><body><div id="k"></div></body>',{runScripts:'outside-only'});const w=d.window;
w.eval(fs.readFileSync(ME+'js/texty.js','utf8'));
const k=w.document.getElementById('k');
w.nothingsVykresliText(k,'Ahoj <img src=x onerror=alert(1)> <script>window.X=1</script>\n\n## Nadpis\n- jedna\n- dva https://example.com/a.\n\nPiste na a@b.cz nebo javascript:alert(1)');
console.log('tags:',[...k.children].map(e=>e.tagName+(e.children.length?'('+[...e.children].map(c=>c.tagName).join(',')+')':'')).join(' '));
console.log('img/script in DOM:',k.querySelectorAll('img,script').length,'X=',w.X,'links:',[...k.querySelectorAll('a')].map(a=>a.getAttribute('href')).join(' | '));
for(const s of ['terms','privacy','refunds']){w.nothingsVykresliText(k,w.NOTHINGS_TEXTY[s].text);console.log(s,'h2:',k.querySelectorAll('h2').length,'p:',k.querySelectorAll('p').length,'li:',k.querySelectorAll('li').length,'doplnit:',(w.NOTHINGS_TEXTY[s].text.match(/\[[A-Z][^\]]*\](?!\()/g)||[]).length,'dlouha pomlcka:',/—/.test(w.NOTHINGS_TEXTY[s].text));}
// me234: odkaz s popiskem [text](https://...) jen pro https, jinak zůstane textem
w.nothingsVykresliText(k,'[a](https://ok.cz/x) [b](javascript:alert(1)) [c](http://x.cz)');
const odk=[...k.querySelectorAll('a')].map(a=>a.textContent+'='+a.getAttribute('href')).join(' ');
console.log('popiskove odkazy:',odk, odk==='a=https://ok.cz/x'?'OK':'ŠPATNĚ');
