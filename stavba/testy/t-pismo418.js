// me418: karta ve feedu (úvodní zeď, /journals) ukáže text stejným písmem jako deník.
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const ME = process.env.ME_DIR;
const dom = new JSDOM('<!doctype html><head></head><body></body>', { runScripts: 'outside-only' });
dom.window.eval(fs.readFileSync(path.join(ME, 'js/sdilene.js'), 'utf8'));
const V = dom.window.NothingsVyrez;
let spatne = 0;
const ok = (c, m) => { console.log((c ? 'ok    ' : 'ŠPATNĚ ') + m); if (!c) spatne++; };
const karta = notes => V.karta({ id: '1', date: '2026-11-23', deleted: false, notes, _adresa: 'https://a.nothings.me/' }, true);
const span = (k, slovo) => [...k.querySelectorAll('.k-text span')].find(s => s.textContent.includes(slovo));

let k = karta('<p>Obyčejný <font face="Spectral">patkový</font> text.</p><p><span style="font-family: &quot;Instrument Serif&quot;;">Nadpisové</span> dál</p>');
ok(k.querySelector('.k-text').textContent === 'Obyčejný patkový text.\nNadpisové dál', 'Text a řádky zůstanou stejné');
ok(span(k, 'patkový') && /Spectral/.test(span(k, 'patkový').style.fontFamily), 'font face="Spectral" → Spectral');
ok(span(k, 'Nadpisové') && /Instrument Serif/.test(span(k, 'Nadpisové').style.fontFamily), 'style font-family → Instrument Serif');
ok(!span(k, 'Obyčejný'), 'Bez písma zůstane výchozí Satoshi');

k = karta('<p><b>Tučně</b> a <i>kurzívou</i></p>');
ok(span(k, 'Tučně') && span(k, 'Tučně').style.fontWeight === '700', 'Tučné');
ok(span(k, 'kurzívou') && span(k, 'kurzívou').style.fontStyle === 'italic', 'Kurzíva');

k = karta('<p><font face="Comic Sans MS">cizí</font> <span style="font-family:url(x)">divné</span></p>');
ok(!k.querySelector('.k-text span'), 'Písmo mimo seznam editoru se nepřevezme');
ok(!/<script|onerror/i.test(karta('<p><font face="Spectral">a<img src=x onerror=alert(1)></font></p>').innerHTML), 'Žádné HTML z poznámky');

// paměť záložky nese písmo dál
const z = { id: '2', date: '2026-11-23', deleted: false, notes: '', _text: 'ahoj světe', _kusy: [{ t: 'ahoj ', f: '', b: false, i: false }, { t: 'světe', f: 'space mono', b: false, i: false }], _adresa: 'https://a.nothings.me/' };
k = V.karta(z, true);
ok(span(k, 'světe') && /Space Mono/.test(span(k, 'světe').style.fontFamily), 'Z paměti záložky: písmo zůstane');
k = V.karta({ ...z, _kusy: [{ t: 'jiný text', f: 'spectral' }] }, true);
ok(k.querySelector('.k-text').textContent === 'ahoj světe' && !k.querySelector('.k-text span'), 'Nesedící paměť: čistý text');

const verze = s => (s.match(/fonts\/fonts\.css\?v=([^"']+)/) || [])[1];
ok(verze(fs.readFileSync(path.join(ME, 'js/sdilene.js'), 'utf8')) === verze(fs.readFileSync(path.join(ME, 'journals.html'), 'utf8')), 'Verze fonts.css v sdilene.js sedí s journals.html');
console.log('špatně: ' + spatne);
process.exitCode = spatne ? 1 : 0;
