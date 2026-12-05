/* ============================================================
   nothings.me – nastavení
   Hodnoty jsou z projektu Firebase nothings-me.
   Tyhle hodnoty jsou veřejné záměrně; bezpečnost drží pravidla
   Firestore a přihlášení, ne utajení klíče.
   ============================================================ */
window.NOTHINGS_CONFIG = {
  // Jazyk rozhraní aplikace: 'en' nebo 'cs'.
  jazyk: 'en',
  dvojjazycne: false,
  // Firebase → Project settings → Your apps → Web app (</>)
  firebase: {
    apiKey: "AIzaSyCYWZy-dUQJ_Y4WvMr68QFAjr4tJ2ivMuU",
    authDomain: "nothings-me.firebaseapp.com",
    projectId: "nothings-me",
    storageBucket: "nothings-me.firebasestorage.app",
    messagingSenderId: "1038144696819",
    appId: "1:1038144696819:web:20e69ee103aaa89c706286"
  },
  // Firebase App Check → Fraud Defense / reCAPTCHA Enterprise (veřejný Site Key, klíč „nothings“
  // v projektu nothings-me, domény nothings.me a nothings.cz). me212: zapnuto ve sledovacím režimu,
  // vynucení se zapíná zvlášť v konzoli Firebase (App Check → APIs).
  appCheckSiteKey: "6Lf4zSQuAAAAAEQ_5xC2nC-PFapULrHTIIF836or",
  // Jméno deníku na nothings.me, který se ukazuje jako živá ukázka na úvodní
  // stránce (např. 'zoli'). Prázdné = nepoužije se.
  ukazka: '',
  // Na nothings.me se nepoužívá (značka vlevo v hlavičce deníku).
  znacka: null,
  // Pevná stránka „O projektu" se novým deníkům nezakládá: každý si přidá
  // vlastní stránky, jaké chce. (Deníky, které ji už mají, o ni nepřijdou.)
  about: { zalozit: false },
  jinde: { zalozit: false, slug: '', nazev: '', popis: '', navod: '', kod: '' }
};
