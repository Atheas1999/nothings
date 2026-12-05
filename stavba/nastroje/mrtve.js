// Najde a odstraní deklarace na nejvyšší úrovni, na které se nikde neodkazuje. Opakuje, dokud je co mazat.
const acorn = require('acorn'), fs = require('fs'), path = require('path');
const dir = process.argv[2], pis = process.argv[3] === 'pis';
const soubory = ['core.js','security.js','jazyk.js','components.js','gallery.js','denik.js','instalace.js','app.js'].filter(f => fs.existsSync(path.join(dir,'js',f)));
const NECH = new Set(['T','App']);
let kolo = 0, pryc = [];
for (;;) {
  kolo++;
  const src = {}; soubory.forEach(f => src[f] = fs.readFileSync(path.join(dir,'js',f),'utf8'));
  const html = ['app.html','admin.html','start.html'].map(f => { try { return fs.readFileSync(path.join(dir,f),'utf8'); } catch(e) { return ''; } }).join('\n');
  const vse = Object.values(src).join('\n') + '\n' + html;
  const smazat = [];
  for (const f of soubory) {
    const ast = acorn.parse(src[f], { ecmaVersion: 'latest', sourceType: 'script' });
    for (const n of ast.body) {
      let jmena = [];
      if (n.type === 'FunctionDeclaration') jmena = [n.id.name];
      else if (n.type === 'VariableDeclaration' && n.declarations.length === 1 && n.declarations[0].id.type === 'Identifier') jmena = [n.declarations[0].id.name];
      else continue;
      const j = jmena[0]; if (NECH.has(j)) continue;
      // vedlejší účinky v inicializaci: mazat jen funkce, literály, pole a objekty
      if (n.type === 'VariableDeclaration') {
        const i = n.declarations[0].init;
        if (i && !['ArrowFunctionExpression','FunctionExpression','Literal','ArrayExpression','ObjectExpression','TemplateLiteral'].includes(i.type)) continue;
      }
      const re = new RegExp('(?<![\\w$])(?<!(?<!\\.)\\.)' + j.replace(/\$/g,'\\$') + '(?![\\w$])', 'g');
      const vlastni = (src[f].slice(n.start, n.end).match(re) || []).length;
      const celkem = (vse.match(re) || []).length;
      if (celkem - vlastni <= 0) smazat.push({ f, j, start: n.start, end: n.end });
    }
  }
  if (!smazat.length) break;
  smazat.sort((a,b) => b.start - a.start);
  for (const s of smazat) {
    let t = src[s.f], a = s.start, b = s.end;
    while (t[b] === ' ') b++; if (t[b] === '\n') b++;
    src[s.f] = t.slice(0, a) + t.slice(b); pryc.push(s.f + ':' + s.j);
  }
  if (pis) soubory.forEach(f => fs.writeFileSync(path.join(dir,'js',f), src[f])); else break;
}
console.log('kol ' + kolo + ', pryč ' + pryc.length + ': ' + pryc.join(' '));
