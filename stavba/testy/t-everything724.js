// me724: nothings.me/everything, a short page about Everything. Not in Features. The journal name is reserved.
const fs = require('fs');
const ME = (process.env.ME_DIR || '/home/claude/me') + '/';
const r = f => fs.readFileSync(ME + f, 'utf8');
const t = r('js/texty.js'), p = r('everything.html'), n = r('netlify.toml'), ru = r('firestore.rules'), ch = r('changes.html');
let zle = 0, pocet = 0; const ok = (x, v) => { pocet++; if (!v) zle++; console.log((v ? 'ok    | ' : 'ROZBITO | ') + x); };
ok('the page is prerendered with its heading and first line', p.includes('<h1 id="nazev">Everything</h1>') && p.includes('nothings is quiet. This is the other side.'));
ok('it says the journal is not changed and how to leave', p.includes('Nothing in your journal changes.') && p.includes('Stop calms it down; the way out is the word nothings.')); // me728: it can be stopped now
ok('it says it flickers and that it is off until turned on', p.includes('It flickers.') && p.includes('It is off until you turn it on.'));
ok('it does not explain what it means', !/A quiet place needs its opposite|Why\?/.test(p)); // me738: the last lines are the owner's own words now (t-everything738)
ok('no long dashes in the text', !/\u2014/.test(t.slice(t.indexOf('everything: {'), t.indexOf('refunds: {'))));
ok('the address is served and not cached', n.includes('from = "/everything"\n  to = "/everything.html"') && n.includes('for = "/everything.html"'));
ok('nobody can start a journal with that name', ["js/denik.js", "start.html", "app.html", "index.html"].every(f => r(f).includes("'refunds', 'everything'")) && ru.includes("'refunds', 'everything'"));
ok('it is on changes under 18 December and not in Features', ch.includes('18 December 2026') && ch.includes('href="/everything"') && (r('features.html').match(/\/everything/g) || []).length === 1); // me725: only the link in the main menu
const ev = r('js/everything.js');
ok('a thing whose photo has not arrived is buried as text and never stays open', ev.includes('if(e.f&&e.im)g.drawImage(e.big||e.im') && ev.includes('}catch(x){}gone(el)}'));
ok('an opened thing always has a photo or words in it', ev.includes("const can=k=>{const x=L[k];return !!x&&(!!(x.f&&x.im)||!!String(x.t||'').trim())}"));
ok('nothing stands for long: the sentence holds only its own place, pauses are short, a mood only leans to one place', ev.includes('shield={x,y,w,h,until:t+1100+list.length*300};return ri(60,160)}') && ev.includes("if(mood=='freeze')return ri(200,700);") && ev.includes('if(!focus||r()<.45)return ri(0,max);'));
ok('an error in one step cannot stop the picture', ev.includes('try{return act()||120}catch(x){return 120}'));
ok('me726: the text is set like the other pages: Satoshi text, Spectral for nothings and the cards', ev.includes('font:18px/1.65 Satoshi,system-ui,sans-serif') && ev.includes('.ev-out,.ev-big span{font-family:Spectral,Georgia,serif}'));
ok('the sitemap knows it', r('sitemap.xml').includes('https://nothings.me/everything'));
console.log('t-everything724: ' + (pocet - zle) + '/' + pocet);
process.exit(zle ? 1 : 0);
