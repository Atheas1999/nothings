/* nothings.me – upozornění na nové hlášení obsahu (bezpečnostní úkol, bod 6).

   Formulář na nothings.me/report zapisuje rovnou do Firestore (kolekce hlaseni).
   Tahle funkce se spustí při každém NOVÉM dokumentu v hlaseni (Eventarc, událost
   google.cloud.firestore.document.v1.created) a zapíše do logu jediný řádek:

     HLASENI: nove <id>  (bez diakritiky: do Cloud Shellu se psát nedá)

   Na ten řádek reaguje upozornění v Cloud Monitoring a pošle správci e-mail.
   Obsah hlášení se nečte ani nikam neposílá: je od cizích lidí a správce ho
   najde v administraci. Funkce proto nepotřebuje k databázi žádná práva.
   Upozornění chodí nejvýš jednou za pár minut, takže záplava hlášení schránku nezahltí. */
const functions = require('@google-cloud/functions-framework');

// Z předmětu události („documents/hlaseni/abc123“) vytáhne id dokumentu.
// Cokoli jiného než bezpečné znaky se zahodí, ať do logu nejde nic cizího.
function idHlaseni(cloudEvent) {
  const predmet = String((cloudEvent && cloudEvent.subject) || '');
  const m = /(?:^|\/)hlaseni\/([^/]+)$/.exec(predmet);
  if (!m) return null;
  return m[1].replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) || null;
}

function zpracuj(cloudEvent, log) {
  const id = idHlaseni(cloudEvent);
  if (!id) {
    log('HLASENI: udalost mimo kolekci');
    return null;
  }
  log('HLASENI: nove ' + id);
  return id;
}

functions.cloudEvent('hlaseni', cloudEvent => { zpracuj(cloudEvent, console.log); });

module.exports = { idHlaseni, zpracuj };
