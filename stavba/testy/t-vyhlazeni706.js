// me706: every page of the site draws its text with the same smoothing as the journals,
// otherwise macOS renders the same font heavier than in a journal.
const fs = require('fs'), path = require('path');
const dir = process.env.ME_DIR;
let spatne = 0;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.html') && f !== 'app.html')) {
  const s = fs.readFileSync(path.join(dir, f), 'utf8');
  const ok = /^html\{[^}]*-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale/m.test(s);
  console.log((ok ? 'ok  ' : 'ROZBITO  ') + f);
  if (!ok) spatne++;
}
process.exit(spatne ? 1 : 0);
