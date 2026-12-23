// me766: lines on Now fade within two months, to a colour that stays readable on white (at least 4.5:1).
const fs=require('fs'),vm=require('vm');const ME=(process.env.ME_DIR||'web').replace(/\/?$/,'/');
let zle=0,pocet=0;const ok=(p,c)=>{pocet++;if(!c)zle++;console.log((c?'ok    | ':'ROZBITO | ')+p);};
const src=fs.readFileSync(ME+'js/zmeny.js','utf8');
const kus=src.slice(src.indexOf('const NOW_BLEDNE_DNI'),src.indexOf('const radekNowZDokumentu'));
const c={};vm.runInNewContext(kus+';this.f=inkoustNow;this.D=NOW_BLEDNE_DNI;',c);
const rgb=s=>s.match(/\d+/g).map(Number);
const L=a=>{const x=a.map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});return .2126*x[0]+.7152*x[1]+.0722*x[2];};
const kontrast=a=>1.05/(L(a)+.05);
ok('two months',c.D===60);
ok('fresh line is the dark ink',c.f(0)==='rgb(79,67,54)');
ok('a month is halfway',c.f(30)==='rgb(105,91,75)');
ok('after two months it stops',c.f(60)===c.f(400));
ok('the palest stays readable (at least 4.5:1 on white)',kontrast(rgb(c.f(400)))>=4.5);
ok('me767: the Now lines on Me fade the same way',src.includes('className: "me-now-text", style: { color: inkoustNow(dnuOdCasu(r.zmeneno)) }'));
console.log('Blednutí me766: kontrol '+pocet+', nesedí '+zle);process.exit(zle?1:0);
