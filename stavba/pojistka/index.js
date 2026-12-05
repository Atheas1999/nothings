/* nothings.me – mírná pojistka na rozpočet.

   Rozpočet v Google Cloud posílá několikrát denně zprávu do tématu Pub/Sub:
   kolik se v tomhle období utratilo (costAmount) a jaký je rozpočet
   (budgetAmount). Když útrata rozpočtu dosáhne, funkce ZAMKNE pravidla
   Firestore a Storage: nikdo kromě správců nic nepřečte ani nezapíše.
   Nic se nemaže a platby se nevypínají.

   ODEMČENÍ: konzole Firebase > Firestore > Rules > v historii vlevo vybrat
   poslední verzi před zamčením > Publish. Totéž ve Storage > Rules.
   (Nebo zveřejnit firestore.rules a storage.rules z balíku.)

   V jednom měsíci zamyká jen jednou (pozná to podle značky, viz ZNACKA).
   Po ručním odemčení tedy do konce měsíce znovu nezamkne.

   Nastavení přes proměnné prostředí:
     SPRAVCI   e-maily správců oddělené čárkou (ti mají přístup i po zamčení)
     KBELIK    název kbelíku úložiště (nothings-me.firebasestorage.app)
     ZKOUSKA   "1" = nic nezamykat, jen zapsat do protokolu, co by se stalo
     NANECISTO "1" = projít celý postup doopravdy, ale zamčená pravidla vydat
               pod cvičnými jmény (pojistka-nanecisto/…), ne do živé služby.
               Slouží k ověření, že účet funkce má potřebná oprávnění.
     PRAH      volitelně: zamknout už při tomto podílu rozpočtu (výchozí 1.0)
*/
const functions = require('@google-cloud/functions-framework');
const { GoogleAuth } = require('google-auth-library');

const API = 'https://firebaserules.googleapis.com/v1';
const projekt = () => process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT || process.env.PROJEKT || '';

function zamcenaPravidla(spravci, mesic) {
  const seznam = spravci.map(e => "'" + e.replace(/[^a-zA-Z0-9@._+-]/g, '') + "'").join(', ');
  const spravce = cim => [
    '    function spravce() {',
    '      return request.auth != null && request.auth.token.email_verified == true',
    "        && request.auth.token.firebase.sign_in_provider == 'google.com'",
    '        && request.auth.token.email in [' + seznam + '];',
    '    }'
  ].join('\n');
  const hlavicka = "rules_version = '2';\n// POJISTKA " + mesic + ': rozpočet byl překročen, služba je zamčená.\n// Odemčení: v historii verzí vlevo vyber poslední verzi před touto a dej Publish.\n';
  return {
    firestore: hlavicka + 'service cloud.firestore {\n  match /databases/{database}/documents {\n' + spravce() +
      '\n    match /{document=**} {\n      allow read, write: if spravce();\n    }\n  }\n}\n',
    storage: hlavicka + 'service firebase.storage {\n  match /b/{bucket}/o {\n' + spravce() +
      '\n    match /{allPaths=**} {\n      allow read, write: if spravce();\n    }\n  }\n}\n'
  };
}

// volani: (metoda, cesta, telo) -> { stav, data }
async function vyrobVolani() {
  const klient = await new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] }).getClient();
  return async (metoda, cesta, telo) => {
    const hl = await klient.getRequestHeaders();
    const r = await fetch(API + cesta, { method: metoda, headers: Object.assign({ 'Content-Type': 'application/json' }, hl), body: telo ? JSON.stringify(telo) : undefined });
    let data = null; try { data = await r.json(); } catch (e) {}
    return { stav: r.status, data: data };
  };
}

async function zverejni(volani, p, vydani, soubor, obsah) {
  const rs = await volani('POST', '/projects/' + p + '/rulesets', { source: { files: [{ name: soubor, content: obsah }] } });
  if (rs.stav !== 200 || !rs.data || !rs.data.name) throw new Error('pravidla ' + soubor + ' se nepodařilo uložit (' + rs.stav + ')');
  const jmeno = 'projects/' + p + '/releases/' + vydani;
  let up = await volani('PATCH', '/' + jmeno, { release: { name: jmeno, rulesetName: rs.data.name } });
  // cvičné vydání napoprvé ještě neexistuje: založit
  if (up.stav === 404) up = await volani('POST', '/projects/' + p + '/releases', { name: jmeno, rulesetName: rs.data.name });
  if (up.stav !== 200) throw new Error('vydání ' + vydani + ' se nepodařilo přepnout (' + up.stav + ')');
  return rs.data.name;
}

// Jádro: dostane obsah zprávy rozpočtu a funkci pro volání API. Vrací, co udělalo.
// Rozpočtový měsíc počítá Google v pacifickém čase (America/Los_Angeles), ne v UTC ani v našem.
function mesicLA(d) {
  if (!(d instanceof Date) || isNaN(d)) return '';
  const c = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit' }).formatToParts(d);
  return c.find(x => x.type === 'year').value + '-' + c.find(x => x.type === 'month').value;
}

async function rozhodni(zprava, volani, env) {
  const utrata = Number(zprava.costAmount), rozpocet = Number(zprava.budgetAmount);
  const prah = Number(env.PRAH) > 0 ? Number(env.PRAH) : 1;
  const dnes = mesicLA(env.TED ? new Date(env.TED) : new Date());
  const mesic = zprava.costIntervalStart ? mesicLA(new Date(zprava.costIntervalStart)) : '';
  const popis = 'útrata ' + utrata + ' z rozpočtu ' + rozpocet + ' ' + (zprava.currencyCode || '') + ' za ' + mesic;
  if (!isFinite(utrata) || !isFinite(rozpocet) || rozpocet <= 0) return { akce: 'nic', duvod: 'zpráva nemá čitelné částky' };
  if (!mesic) return { akce: 'chyba', duvod: 'CHYBA zpráva nemá platné datum období (costIntervalStart), nezpracovávám ji' };
  if (utrata < rozpocet * prah) return { akce: 'nic', duvod: 'pod rozpočtem: ' + popis };
  // opožděná zpráva za jiný měsíc nesmí zamknout ten dnešní
  if (mesic !== dnes) return { akce: 'nic', duvod: 'zpráva je za jiný měsíc (' + mesic + '), nezamykám' };
  const p = env.PROJEKT, spravci = String(env.SPRAVCI || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  if (!p) throw new Error('chybí projekt');
  if (!spravci.length) throw new Error('chybí SPRAVCI: bez nich bych zamkl i správce');
  if (!env.KBELIK) throw new Error('chybí KBELIK');
  const cvicne = env.NANECISTO === '1';
  // Dva stupně: první zásah na rozpočtu (PRAH), druhý na dvojnásobku (PRAH2). Každý stupeň nejvýš jednou za měsíc.
  // Značka = vydání pravidel se jménem pojistka-RRRR-MM (1. stupeň) a pojistka-RRRR-MM-2 (2. stupeň).
  const prah2 = Number(env.PRAH2) > prah ? Number(env.PRAH2) : prah * 2;
  const stupen = utrata >= rozpocet * prah2 ? 2 : 1;
  const Z1 = (cvicne ? 'pojistka-nanecisto/znacka-' : 'pojistka-') + mesic, Z2 = Z1 + '-2';
  const ziveF = cvicne ? 'pojistka-nanecisto/firestore' : 'cloud.firestore';
  const ziveS = cvicne ? 'pojistka-nanecisto/storage' : 'firebase.storage/' + env.KBELIK;
  const znacka = async jmeno => {
    const z = await volani('GET', '/projects/' + p + '/releases/' + jmeno);
    if (z.stav !== 200 && z.stav !== 404) throw new Error('nejde zjistit, jestli už bylo zamčeno (' + z.stav + ')');
    return z;
  };
  // Značka se zkouší zapsat třikrát. Když to nejde, skončím chybou: Pub/Sub zprávu pošle znovu
  // a příští běh pozná, že web už zamčený je, a jen značku doplní (nezamyká podruhé).
  const zapisZnacku = async (jmeno, sada) => {
    let stav = 0;
    for (let i = 0; i < 3; i++) {
      const zn = await volani('POST', '/projects/' + p + '/releases', { name: 'projects/' + p + '/releases/' + jmeno, rulesetName: sada });
      stav = zn.stav;
      if (stav === 200 || stav === 409) return;
    }
    throw new Error('značku ' + jmeno + ' se nepodařilo zapsat (' + stav + '), zkusím to s příští zprávou');
  };
  // Je živé vydání už zamčené pojistkou? Pozná se podle hlavičky v pravidlech. Vrací jméno sady, nebo null.
  const jeZamceno = async vydani => {
    const r = await volani('GET', '/projects/' + p + '/releases/' + vydani);
    if (r.stav !== 200 || !r.data || !r.data.rulesetName) return null;
    const sada = await volani('GET', '/' + r.data.rulesetName);
    const soubory = (sada.stav === 200 && sada.data && sada.data.source && sada.data.source.files) || [];
    return soubory.some(f => /\/\/ POJISTKA /.test(f.content || '')) ? r.data.rulesetName : null;
  };
  const m1 = await znacka(Z1);
  if (m1.stav === 200 && stupen === 1) return { akce: 'nic', duvod: 'v měsíci ' + mesic + ' už bylo zamčeno, znovu nezamykám (' + popis + ')' };
  const m2 = stupen === 2 ? await znacka(Z2) : null;
  if (m1.stav === 200 && m2.stav === 200) return { akce: 'nic', duvod: 'v měsíci ' + mesic + ' už proběhly oba zásahy, znovu nezamykám (' + popis + ')' };
  const druhy = m1.stav === 200; // první zásah už byl, teď jde o druhý stupeň
  if (env.ZKOUSKA === '1') return { akce: 'zkouska', duvod: 'ZKOUŠKA: teď bych zamkl pravidla' + (druhy ? ' podruhé' : '') + ' (' + popis + ')' };
  // Je web už zamčený (z prvního zásahu, nebo z běhu, kterému se nepovedlo zapsat značku)?
  // Pak nic nepřepisuji a jen doplním značky, aby po pozdějším ručním odemčení nepřišlo nečekané zamčení.
  const uzF = await jeZamceno(ziveF), uzS = uzF ? await jeZamceno(ziveS) : null;
  let rsF = uzF;
  if (!(uzF && uzS)) {
    const pravidla = zamcenaPravidla(spravci, mesic);
    rsF = await zverejni(volani, p, ziveF, 'firestore.rules', pravidla.firestore);
    await zverejni(volani, p, ziveS, 'storage.rules', pravidla.storage);
  }
  // značky nakonec: kdyby něco výše selhalo, příští zpráva to zkusí znovu.
  // Když už první zpráva přišla nad druhým stupněm, zapíšu obě: zamkne se jen jednou.
  if (stupen === 2) await zapisZnacku(Z2, rsF);
  if (!druhy) await zapisZnacku(Z1, rsF);
  if (uzF && uzS) return { akce: 'nic', duvod: (druhy ? 'druhý stupeň: web je ještě zamčený z prvního zásahu, nic neměním (' : 'web už je zamčený, jen jsem doplnil značku (') + popis + ')' };
  return { akce: cvicne ? 'nanecisto' : 'zamceno', duvod: (cvicne ? 'NANEČISTO: cvičná pravidla vydána, živá služba beze změny: ' : 'ZAMČENO' + (druhy ? ' PODRUHÉ: ' : ': ')) + popis };
}

// Zpráva chodí z Pub/Sub přímým doručením (HTTP POST, tělo { message: { data } }).
// Rozumíme i podobě CloudEvent z Eventarc ({ data: { message: { data } } }).
functions.http('pojistka', async (req, res) => {
  const telo = req.body || {};
  const zabalena = (telo.message && telo.message.data) || (telo.data && telo.data.message && telo.data.message.data) || '';
  let zprava = null;
  try { zprava = JSON.parse(Buffer.from(String(zabalena), 'base64').toString('utf8')); } catch (e) {}
  if (!zprava) { console.error('POJISTKA: zprávu nejde přečíst'); res.status(204).send(''); return; }
  const env = { PROJEKT: projekt(), SPRAVCI: process.env.SPRAVCI, KBELIK: process.env.KBELIK, ZKOUSKA: process.env.ZKOUSKA, NANECISTO: process.env.NANECISTO, PRAH: process.env.PRAH, PRAH2: process.env.PRAH2 };
  try {
    const v = await rozhodni(zprava, await vyrobVolani(), env);
    (v.akce === 'chyba' ? console.error : console.log)('POJISTKA: ' + v.duvod);
    res.status(204).send('');
  } catch (e) {
    // chyba = Pub/Sub zprávu doručí znovu
    console.error('POJISTKA: CHYBA ' + (e && e.message));
    res.status(500).send('chyba');
  }
});

module.exports = { rozhodni, zamcenaPravidla, mesicLA };
