/* ============================================================
   nothings – výběr emoji (me128)

   Systémové okno s emoji (na Macu Ctrl + Cmd + mezerník) stránka vyvolat
   nemůže, žádné takové rozhraní prohlížeč nenabízí. Dřív tu proto bylo jen
   prázdné políčko a uživatel si okno musel vyvolat sám, což bylo neobratné.
   Tohle je vlastní okénko: mřížka, hledání česky i anglicky a políčko pro
   emoji, které v seznamu není (seznam není omezení, jen zkratka).

   Seznam je schválně krátký, zhruba dvě stě znaků, které se hodí na kolekce.
   Celá tabulka Unicode má tisíce znaků, zdržovala by načítání a stejně se v ní
   listovat nedá. Chceš další? Přidej řádek do správné skupiny:
   ['🙂', 'česká klíčová slova', 'english keywords'].
   ============================================================ */

const EMOJI_SKUPINY = [
  {
    id: 'pocity', ikona: '🙂', nazev: 'Lidé', znaky: [
      ['🙂', 'úsměv smajlík radost spokojenost', 'smile happy face'],
      ['😀', 'smích radost veselí', 'grin happy laugh'],
      ['😂', 'smích slzy legrace vtip', 'laugh tears funny'],
      ['😍', 'láska zamilovaný srdce oči', 'love heart eyes'],
      ['🤔', 'přemýšlení otázka nápad váhání', 'thinking question hmm'],
      ['😴', 'spánek únava noc odpočinek', 'sleep tired night'],
      ['🥳', 'oslava párty narozeniny', 'party celebrate birthday'],
      ['😎', 'brýle pohoda sluníčko cool', 'cool sunglasses'],
      ['🫶', 'srdce ruce díky vděčnost', 'heart hands thanks'],
      ['👋', 'ahoj pozdrav mávání', 'wave hello hi'],
      ['👍', 'palec dobré souhlas', 'thumbs up good'],
      ['✌️', 'mír vítězství dva prsty', 'peace victory'],
      ['🙏', 'díky prosba modlitba', 'thanks please pray'],
      ['👀', 'oči pohled dívat se', 'eyes look watch'],
      ['🧠', 'mozek myšlení nápad učení', 'brain think learn'],
      ['👶', 'dítě miminko', 'baby child'],
      ['👪', 'rodina děti domov', 'family kids'],
      ['🧑‍🍳', 'kuchař vaření', 'chef cook'],
      ['🧑‍💻', 'práce počítač programování', 'work computer coding'],
      ['🧑‍🎨', 'malíř umění tvoření', 'artist art'],
      ['🏃', 'běh sport pohyb', 'run sport'],
      ['🚶', 'chůze procházka', 'walk'],
      ['🧘', 'klid meditace jóga', 'calm meditation yoga'],
      ['💪', 'síla cvičení posilovna', 'strong gym workout']
    ]
  },
  {
    id: 'zvirata', ikona: '🐱', nazev: 'Zvířata', znaky: [
      ['🐱', 'kočka kocour mňau koťata', 'cat kitten'],
      ['🐶', 'pes štěně hafan', 'dog puppy'],
      ['🐰', 'králík zajíc', 'rabbit bunny'],
      ['🐴', 'kůň koně jízda', 'horse'],
      ['🐮', 'kráva dobytek', 'cow'],
      ['🐷', 'prase prasátko', 'pig'],
      ['🐸', 'žába', 'frog'],
      ['🐢', 'želva pomalu', 'turtle slow'],
      ['🐟', 'ryba rybaření akvárium', 'fish'],
      ['🐝', 'včela med', 'bee honey'],
      ['🦋', 'motýl', 'butterfly'],
      ['🐦', 'pták ptáci zpěv', 'bird'],
      ['🦉', 'sova noc', 'owl'],
      ['🐔', 'slepice kuře', 'chicken hen'],
      ['🦊', 'liška', 'fox'],
      ['🐻', 'medvěd', 'bear'],
      ['🐼', 'panda', 'panda'],
      ['🦁', 'lev', 'lion'],
      ['🐘', 'slon', 'elephant'],
      ['🐧', 'tučňák zima', 'penguin'],
      ['🐾', 'tlapky stopy zvíře', 'paws animal tracks']
    ]
  },
  {
    id: 'priroda', ikona: '🌿', nazev: 'Příroda', znaky: [
      ['🌿', 'rostlina listy zeleň bylinky', 'plant leaves herbs'],
      ['🌳', 'strom les příroda', 'tree forest'],
      ['🌲', 'jehličnan les hory', 'pine forest'],
      ['🍀', 'čtyřlístek štěstí', 'clover luck'],
      ['🌸', 'květ jaro třešeň', 'blossom spring'],
      ['🌼', 'kytka květina louka', 'flower daisy'],
      ['🌹', 'růže láska', 'rose love'],
      ['🌱', 'klíček růst začátek zahrada', 'sprout grow garden'],
      ['🍂', 'podzim listí', 'autumn leaves fall'],
      ['☀️', 'slunce léto jasno', 'sun summer'],
      ['🌙', 'měsíc noc', 'moon night'],
      ['⭐', 'hvězda oblíbené', 'star favorite'],
      ['☁️', 'mraky obloha', 'cloud sky'],
      ['🌧️', 'déšť počasí', 'rain weather'],
      ['❄️', 'sníh zima mráz', 'snow winter'],
      ['🔥', 'oheň horké oblíbené', 'fire hot'],
      ['🌊', 'moře vlny voda', 'sea waves water'],
      ['🏔️', 'hory vrchol turistika', 'mountain hiking'],
      ['🌍', 'svět země planeta', 'world earth planet'],
      ['🌈', 'duha barvy', 'rainbow colors']
    ]
  },
  {
    id: 'jidlo', ikona: '☕', nazev: 'Jídlo', znaky: [
      ['☕', 'káva kavárna ráno', 'coffee cafe morning'],
      ['🍵', 'čaj', 'tea'],
      ['🍺', 'pivo hospoda', 'beer pub'],
      ['🍷', 'víno sklenka', 'wine'],
      ['🥂', 'přípitek oslava', 'cheers celebrate'],
      ['🍰', 'dort sladké oslava', 'cake sweet'],
      ['🍪', 'sušenka pečení', 'cookie baking'],
      ['🍫', 'čokoláda sladké', 'chocolate sweet'],
      ['🍎', 'jablko ovoce', 'apple fruit'],
      ['🍓', 'jahoda ovoce', 'strawberry fruit'],
      ['🍋', 'citron ovoce', 'lemon fruit'],
      ['🥕', 'mrkev zelenina zahrada', 'carrot vegetable'],
      ['🍄', 'houby les sběr', 'mushroom forest'],
      ['🍞', 'chleba pečivo pečení', 'bread baking'],
      ['🧀', 'sýr', 'cheese'],
      ['🍲', 'polévka vaření oběd', 'soup cooking'],
      ['🍕', 'pizza', 'pizza'],
      ['🍜', 'nudle polévka asie', 'noodles ramen'],
      ['🥗', 'salát zdravé', 'salad healthy'],
      ['🍳', 'vejce snídaně vaření', 'egg breakfast cooking'],
      ['🧁', 'muffin pečení sladké', 'cupcake baking'],
      ['🍯', 'med sklenice', 'honey']
    ]
  },
  {
    id: 'cesty', ikona: '✈️', nazev: 'Cesty', znaky: [
      ['✈️', 'letadlo let dovolená cestování', 'plane flight travel'],
      ['🧳', 'kufr balení cestování', 'luggage travel'],
      ['🗺️', 'mapa plán výlet', 'map trip'],
      ['🧭', 'kompas směr objevování', 'compass direction'],
      ['📍', 'místo bod adresa', 'pin place location'],
      ['🚗', 'auto jízda', 'car drive'],
      ['🚲', 'kolo cyklistika', 'bike cycling'],
      ['🚆', 'vlak nádraží', 'train'],
      ['🚌', 'autobus', 'bus'],
      ['⛵', 'loď plachetnice moře', 'boat sailing'],
      ['🏕️', 'kemp stan příroda', 'camping tent'],
      ['🏖️', 'pláž dovolená moře', 'beach holiday'],
      ['🏠', 'dům domov bydlení', 'home house'],
      ['🏡', 'chalupa zahrada domov', 'cottage garden'],
      ['🏢', 'kancelář práce budova', 'office building'],
      ['🏪', 'obchod krám prodejna', 'shop store'],
      ['🏛️', 'muzeum historie památka', 'museum history'],
      ['⛪', 'kostel památka', 'church'],
      ['🌃', 'město noc', 'city night'],
      ['🗿', 'socha památka', 'statue monument']
    ]
  },
  {
    id: 'veci', ikona: '💡', nazev: 'Věci', znaky: [
      ['📷', 'foto fotoaparát fotky', 'photo camera'],
      ['🎞️', 'film pásek video', 'film video'],
      ['🎬', 'film klapka kino', 'movie cinema'],
      ['🎵', 'hudba písnička', 'music song'],
      ['🎸', 'kytara hudba', 'guitar music'],
      ['🎧', 'sluchátka poslech podcast', 'headphones podcast'],
      ['📻', 'rádio', 'radio'],
      ['📚', 'knihy čtení knihovna', 'books reading library'],
      ['📖', 'kniha čtení', 'book reading'],
      ['📝', 'poznámky psaní zápisky', 'notes writing'],
      ['✏️', 'tužka psaní kreslení', 'pencil writing drawing'],
      ['🖌️', 'štětec malování umění', 'brush painting art'],
      ['🎨', 'paleta umění barvy', 'art palette'],
      ['💡', 'nápad světlo', 'idea light'],
      ['🔧', 'nářadí oprava kutil', 'tools repair'],
      ['🔨', 'kladivo stavba', 'hammer build'],
      ['🧵', 'nit šití ruční práce', 'sewing thread craft'],
      ['🪴', 'kytka květináč pokojovka', 'houseplant pot'],
      ['💻', 'počítač práce', 'laptop computer work'],
      ['📱', 'telefon mobil', 'phone mobile'],
      ['⌚', 'hodinky čas', 'watch time'],
      ['🕰️', 'hodiny čas historie', 'clock time'],
      ['💼', 'práce aktovka byznys', 'work business briefcase'],
      ['📦', 'krabice balík zásilka', 'box package'],
      ['🛒', 'nákup košík', 'shopping cart'],
      ['💰', 'peníze finance', 'money finance'],
      ['🔑', 'klíč přístup', 'key access'],
      ['🎁', 'dárek narozeniny', 'gift present'],
      ['🧸', 'hračka medvídek děti', 'toy teddy kids'],
      ['🎮', 'hry hraní konzole', 'games gaming'],
      ['⚽', 'fotbal sport míč', 'football soccer sport'],
      ['🏀', 'basketbal sport', 'basketball sport'],
      ['🎯', 'cíl terč záměr', 'target goal'],
      ['🏆', 'pohár výhra úspěch', 'trophy win'],
      ['🕯️', 'svíčka klid večer', 'candle calm'],
      ['🍴', 'jídlo restaurace příbor', 'restaurant food']
    ]
  },
  {
    id: 'znacky', ikona: '❤️', nazev: 'Značky', znaky: [
      ['❤️', 'srdce láska oblíbené', 'heart love favorite'],
      ['🧡', 'srdce oranžové', 'orange heart'],
      ['💛', 'srdce žluté', 'yellow heart'],
      ['💚', 'srdce zelené', 'green heart'],
      ['💙', 'srdce modré', 'blue heart'],
      ['💜', 'srdce fialové', 'purple heart'],
      ['🤍', 'srdce bílé', 'white heart'],
      ['✨', 'jiskry nové kouzlo', 'sparkles new magic'],
      ['⚡', 'blesk rychlost energie', 'lightning fast energy'],
      ['🔖', 'záložka štítek', 'bookmark tag'],
      ['📌', 'připínáček důležité', 'pin important'],
      ['🗂️', 'složky pořádek archiv', 'folders archive'],
      ['📁', 'složka', 'folder'],
      ['🗃️', 'kartotéka archiv', 'file box archive'],
      ['📅', 'kalendář datum plán', 'calendar date'],
      ['⏳', 'čas čekání historie', 'time hourglass'],
      ['✅', 'hotovo splněno', 'done check'],
      ['❌', 'zrušeno ne', 'no cancel'],
      ['❓', 'otázka', 'question'],
      ['❗', 'důležité pozor', 'important'],
      ['⚠️', 'pozor varování', 'warning'],
      ['🔒', 'zámek soukromé', 'lock private'],
      ['🔍', 'hledání lupa', 'search'],
      ['♻️', 'recyklace výkup znovu', 'recycle'],
      ['🆕', 'nové', 'new'],
      ['🔁', 'opakování dokola', 'repeat loop'],
      ['➡️', 'šipka dál', 'arrow next'],
      ['🏷️', 'štítek cena', 'tag label price']
    ]
  }
];

/* Pro hledání: „kočka" i „kocka" musí najít totéž. */
const emojiBezDiakritiky = s => {
  let t = String(s || '').toLowerCase();
  try { t = t.normalize('NFD').replace(/[̀-ͯ]/g, ''); } catch (e) {}
  return t;
};

const emojiNajdi = dotaz => {
  const slova = emojiBezDiakritiky(dotaz).split(/\s+/).filter(Boolean);
  if (!slova.length) return [];
  const ven = [];
  EMOJI_SKUPINY.forEach(sk => sk.znaky.forEach(z => {
    const klice = emojiBezDiakritiky(z[1] + ' ' + z[2]).split(/\s+/);
    const sedi = slova.every(s => z[0] === dotaz.trim() || klice.some(k => k.indexOf(s) === 0));
    if (sedi) ven.push(z);
  }));
  return ven;
};

/* Okénko s výběrem. Otevírá se u ikony, kterou mění.
   onVyber(znak) vybere, onSlozka() vrátí výchozí složku, onZavri() zavře. */
const VyberEmoji = ({ hodnota, onVyber, onSlozka, onZavri }) => {
  const [dotaz, setDotaz] = useState('');
  const [skupina, setSkupina] = useState(() => {
    const ma = EMOJI_SKUPINY.find(sk => sk.znaky.some(z => z[0] === hodnota));
    return (ma || EMOJI_SKUPINY[0]).id;
  });
  const obalRef = useRef(null);
  const hledaniRef = useRef(null);

  useEffect(() => {
    if (hledaniRef.current) { try { hledaniRef.current.focus({ preventScroll: true }); } catch (e) { hledaniRef.current.focus(); } }
    const mimo = e => {
      const t = e.target;
      if (obalRef.current && t && obalRef.current.contains(t)) return;
      if (t && t.closest && t.closest('.kol-ikona')) return; // klik na stejnou ikonu okno zavře sám
      onZavri();
    };
    const klavesa = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onZavri(); } };
    document.addEventListener('pointerdown', mimo, true);
    document.addEventListener('keydown', klavesa, true);
    return () => {
      document.removeEventListener('pointerdown', mimo, true);
      document.removeEventListener('keydown', klavesa, true);
    };
  }, []);

  const hleda = dotaz.trim().length > 0;
  const nalezene = hleda ? emojiNajdi(dotaz) : (EMOJI_SKUPINY.find(s => s.id === skupina) || EMOJI_SKUPINY[0]).znaky;
  // vlastní emoji: co si uživatel napíše a v seznamu není (seznam je zkratka, ne hranice)
  const vlastni = hleda && !nalezene.length ? emojiKolekce(dotaz) : '';

  return /*#__PURE__*/React.createElement("div", { className: "emoji-okno", ref: obalRef, role: "dialog", "aria-label": T("Ikona kolekce") },
    /*#__PURE__*/React.createElement("input", {
      ref: hledaniRef, className: "emoji-hledani", type: "text", value: dotaz, autoComplete: "off", spellCheck: false,
      placeholder: T("Hledat emoji… nebo vlož vlastní"), "aria-label": T("Hledat emoji… nebo vlož vlastní"),
      onChange: e => setDotaz(e.target.value),
      onKeyDown: e => {
        if (e.key !== 'Enter') return;
        e.preventDefault(); e.stopPropagation();
        const prvni = vlastni || (nalezene[0] && nalezene[0][0]);
        if (prvni) onVyber(prvni);
      }
    }),
    !hleda && /*#__PURE__*/React.createElement("div", { className: "emoji-skupiny", role: "tablist" },
      EMOJI_SKUPINY.map(sk => /*#__PURE__*/React.createElement("button", {
        key: sk.id, type: "button", role: "tab", "aria-selected": sk.id === skupina ? "true" : "false",
        className: "emoji-skupina" + (sk.id === skupina ? " je-vybrana" : ""),
        title: T(sk.nazev), "aria-label": T(sk.nazev),
        onMouseDown: e => e.preventDefault(),
        onClick: () => setSkupina(sk.id)
      }, /*#__PURE__*/React.createElement("span", { "aria-hidden": "true" }, sk.ikona)))),
    /*#__PURE__*/React.createElement("div", { className: "emoji-mrizka" },
      vlastni && /*#__PURE__*/React.createElement("button", {
        type: "button", className: "emoji-znak" + (vlastni === hodnota ? " je-vybrany" : ""), title: T("Vložit vlastní emoji"),
        onMouseDown: e => e.preventDefault(), onClick: () => onVyber(vlastni)
      }, vlastni),
      nalezene.map(z => /*#__PURE__*/React.createElement("button", {
        key: z[0], type: "button", className: "emoji-znak" + (z[0] === hodnota ? " je-vybrany" : ""),
        title: z[1].split(' ')[0], "aria-label": z[1].split(' ')[0],
        onMouseDown: e => e.preventDefault(), onClick: () => onVyber(z[0])
      }, z[0])),
      (hleda && !nalezene.length && !vlastni) && /*#__PURE__*/React.createElement("p", { className: "emoji-nic" }, T("Nic takového tu není. Zkus jiné slovo nebo vlož emoji ze své klávesnice."))),
    /*#__PURE__*/React.createElement("div", { className: "emoji-pata" },
      /*#__PURE__*/React.createElement("button", {
        type: "button", className: "emoji-slozka", onMouseDown: e => e.preventDefault(), onClick: onSlozka
      }, T("Vrátit složku"))));
};
