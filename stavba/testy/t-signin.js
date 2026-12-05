// Přihlášení (/signin) a registrace (/start): kam se kdo dostane a jestli se
// deníku předá doklad od Googlu. Spuštění: node t-signin.js <složka balíku>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2] + '/start.html', 'utf8').replace(/<script src=[^>]*><\/script>/g, '').replace(/<link[^>]*>/g, '');
const run = async (path, maDenik, zDrivejska) => {
  const dom = new JSDOM(html, { url: 'https://nothings.me' + path, runScripts: 'outside-only' });
  const w = dom.window; let cb; const repl = []; const U = { uid: 'U1', email: 'a@b.c' };
  const auth = { currentUser: null, onAuthStateChanged(f) { cb = f; }, signOut() {},
    signInWithPopup() { auth.currentUser = U; cb(U); return Promise.resolve({ user: U, credential: { idToken: 'TOKEN' } }); } };
  w.NOTHINGS_CONFIG = { firebase: { apiKey: 'x' } };
  w.firebase = { initializeApp() {}, auth: Object.assign(() => auth, { GoogleAuthProvider: function () { this.setCustomParameters = () => {}; } }),
    firestore: Object.assign(() => ({ doc: p => ({ get: () => Promise.resolve(p.startsWith('ucty/') ? { exists: maDenik, data: () => ({ jmeno: 'test' }) } : { exists: true, data: () => ({ otevrena: true }) }) }), batch() {} }), { FieldValue: { serverTimestamp() {} } }) };
  const src = [...w.document.querySelectorAll('script')].map(s => s.textContent).join('\n').replace(/location\.replace\(/g, 'window.__r(');
  w.__r = u => repl.push(u);
  w.eval(src);
  const vis = () => [...w.document.querySelectorAll('.krok')].filter(k => !k.hidden).map(k => k.id).join(',');
  const cekej = () => new Promise(r => setTimeout(r, 20));
  let out = [];
  if (zDrivejska) { auth.currentUser = U; cb(U); await cekej(); out.push('z drivejska: ' + vis() + ' "' + w.document.getElementById('text-prihlaseni').textContent.slice(0, 22) + '"'); }
  else { cb(null); out.push(vis() + ' "' + w.document.getElementById('nadpis-prihlaseni').textContent + '"'); }
  w.document.getElementById('tl-google').click(); await cekej();
  out.push('po okne: ' + vis() + ' ' + repl.join(','));
  if (vis() === 'krok-neni') { w.document.getElementById('tl-zacit').click(); out.push('-> ' + vis()); }
  console.log(path, maDenik ? 'ma denik' : 'bez deniku', '|', out.join(' | '));
};
(async () => { await run('/signin', true); await run('/signin', false); await run('/start', false); await run('/start', true); await run('/signin', true, true); })();
