/* Escale — les repas (petit-déjeuner, déjeuner, dîner) : envie générale, puis précise, puis l'adresse.
   Et le parcours guidé d'un voyage : vols → style → repas → programme. */

/* [id, emoji, nom, motif OpenStreetMap (cuisine / type), types Google Places] */
const REPAS = {
  familles: [
    { id: 'italien', e: '🍕', n: 'Pizza & pâtes', sous: [['pizza', '🍕', 'Pizza', /pizza/i, ['pizza_restaurant']], ['pates', '🍝', 'Pâtes', /pasta|italian/i, ['italian_restaurant']]] },
    { id: 'local', e: '🏠', n: 'Cuisine locale', sous: [['typique', '🏠', 'Typique', 'LOCAL', null], ['bistrot', '🍷', 'Bistrot, trattoria, tapas', /regional|local|trattoria|osteria|taverna|tavern|bistro|tapas|brasserie/i, null]] },
    { id: 'mer', e: '🐟', n: 'Poisson & fruits de mer', sous: [['fruitsmer', '🦐', 'Fruits de mer', /seafood|oyster/i, ['seafood_restaurant']], ['poisson', '🐟', 'Poisson', /fish|seafood/i, ['seafood_restaurant']], ['sushi', '🍣', 'Sushi', /sushi|japanese/i, ['sushi_restaurant', 'japanese_restaurant']]] },
    { id: 'viande', e: '🥩', n: 'Viande & grillades', sous: [['grill', '🥩', 'Grill, steak', /steak|grill|barbecue|bbq|churrasc|asado|meat/i, ['steak_house', 'barbecue_restaurant']], ['burger', '🍔', 'Burger', /burger/i, ['hamburger_restaurant']], ['kebab', '🥙', 'Kebab, gyros', /kebab|doner|shawarma|gyro/i, ['middle_eastern_restaurant', 'turkish_restaurant']]] },
    { id: 'leger', e: '🥗', n: 'Léger & végé', sous: [['vege', '🥦', 'Végétarien', /vegetarian|vegan/i, ['vegetarian_restaurant', 'vegan_restaurant']], ['salade', '🥗', 'Salades, bowls', /salad|poke|bowl|healthy|juice/i, ['vegetarian_restaurant']]] },
    { id: 'monde', e: '🌍', n: 'Cuisine du monde', sous: [['asiatique', '🥢', 'Asiatique', /asian|chinese|thai|vietnamese|korean|japanese|ramen/i, ['asian_restaurant', 'chinese_restaurant', 'thai_restaurant', 'vietnamese_restaurant']], ['indien', '🍛', 'Indien', /indian|pakistani|nepal/i, ['indian_restaurant']], ['mexicain', '🌮', 'Mexicain', /mexican|tex/i, ['mexican_restaurant']], ['oriental', '🧆', 'Libanais, grec, oriental', /lebanese|middle_eastern|turkish|greek|moroccan|persian/i, ['lebanese_restaurant', 'middle_eastern_restaurant', 'greek_restaurant']]] },
    { id: 'pouce', e: '🥪', n: 'Sur le pouce', sous: [['sandwich', '🥪', 'Sandwich, street food', 'POUCE', ['sandwich_shop', 'fast_food_restaurant']], ['boulangerie', '🥖', 'Boulangerie', 'BOULANGERIE', ['bakery']], ['piquenique', '🧺', 'Pique-nique', 'PIQUENIQUE', null]] }
  ],
  petitdej: [['cafe', '☕', 'Café-croissant', 'CAFE', ['cafe', 'coffee_shop']], ['boulangerie', '🥐', 'Boulangerie-pâtisserie', 'BOULANGERIE', ['bakery']], ['brunch', '🥞', 'Brunch', /breakfast|brunch|pancake/i, ['breakfast_restaurant', 'brunch_restaurant']], ['hotel', '🏨', 'À mon hôtel', 'HOTEL', null]],
  /* Cuisine « du pays » dans OpenStreetMap (ancienne table, gardée pour les outils d'essai : Repas.origine décide). */
  PAYS: { IT: /italian|pizza|neapolitan|regional/i, FR: /french|regional|crepe|bistro/i, ES: /spanish|tapas|regional/i, PT: /portuguese|regional/i, GR: /greek|gyros|souvlaki|ouzeri|meze/i, JP: /japanese|ramen|sushi/i, MA: /moroccan/i, DE: /german|regional/i, GB: /british|fish_and_chips/i, MX: /mexican/i, TH: /thai/i, VN: /vietnamese/i, TR: /turkish|kebab|doner|pide|lahmacun/i, HR: /croatian|regional/i, IE: /irish/i, BE: /belgian/i, CZ: /czech/i, HU: /hungarian/i, AT: /austrian/i }
};

/* D'où vient une cuisine. Chaque ligne : [motif (cuisine OpenStreetMap, en anglais), pays où elle est chez elle].
   Un pays peut être suivi d'une région (« FR/bretagne ») : la cuisine est alors celle de cette région seulement ;
   ailleurs dans le même pays, ce n'est ni « du pays » ni « étranger » (une crêperie bretonne en Provence).
   Ce n'est pas une liste de destinations : c'est le vocabulaire des cuisines du monde, valable partout. */
const HISPA = 'ES MX AR CL PE CO UY VE EC BO PY CU DO GT HN SV NI CR PA PR';
const AFRIQUE = 'DZ AO BJ BW BF BI CM CV CF TD KM CD CG CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW RE YT';
const LEVANT = 'LB SY JO IL PS IQ SA AE QA KW BH OM YE EG TR CY';
const CUISINES_MONDE = [
  [/\bitalian|\bpizz|\bpasta\b|piadin|\bgelat|\bpanin[io]?\b/, 'IT SM VA CH/tessin|ticino'],
  [/neapolitan|napolet/, 'IT/campan'], [/sicilian/, 'IT/sicil'], [/tuscan|florentin/, 'IT/toscan|tuscan'],
  [/\broman\b|\blazio|romana/, 'IT/lazio|latium'], [/venetian|veneto/, 'IT/venet(?!ie_jul|o_jul)'], [/ligurian|genoese/, 'IT/ligur'],
  [/apulian|pugliese|puglia/, 'IT/pouill|puglia|apul'], [/sardinian/, 'IT/sard'], [/piedmont/, 'IT/piemont'], [/emilian|bolognese/, 'IT/emili'],
  [/lombard|milanese/, 'IT/lombard'], [/calabrian/, 'IT/calabr'], [/friulian/, 'IT/frioul|friul'], [/abruzz/, 'IT/abruz'],
  [/\bfrench\b|\bbistro|\bbrasserie/, 'FR MC BE LU CH CA/quebec'], [/cr[eê]pe|galette/, 'FR/bretagne|brittany|normandie'],
  [/breton/, 'FR/bretagne|brittany'], [/proven[cç]/, 'FR/provence'], [/lyonn/, 'FR/rhone'], [/alsac|alsatian/, 'FR/alsace|grand_est'],
  [/savoy|savoyard/, 'FR/savoie'], [/corsican/, 'FR/corse'], [/normand/, 'FR/normandie'], [/auvergn/, 'FR/auvergne'], [/bourguignon|burgund/, 'FR/bourgogne'],
  [/ni[cç]oise/, 'FR/alpes_maritimes|provence'], [/sud.ouest|south.?west.french|occitan/, 'FR/occitanie|aquitaine'],
  [/\bspanish|\btapas|paella|tortilla espa/, 'ES'], [/catalan/, 'ES/catalogn|catalu|catalon AD FR/pyrenees_orientales|roussillon'],
  [/\bbasque/, 'ES/basque|euskadi|navarr|vasco FR/basque|pyrenees_atlantiques'], [/andalu/, 'ES/andalou|andaluc'], [/galician/, 'ES/galic'],
  [/asturian/, 'ES/asturi'], [/valencian/, 'ES/valenc'], [/canarian/, 'ES/canar'],
  [/portuguese/, 'PT'], [/\bgreek|gyros|souvlaki|ouzeri/, 'GR CY'], [/\bmeze/, 'GR CY TR LB'],
  [/\bgerman|schnitzel|bratwurst|\bwurst/, 'DE AT CH LI'], [/bavarian|franconian/, 'DE/bayern|bavi AT'], [/swabian/, 'DE/bade|baden|wurt'],
  [/austrian|viennese|wiener/, 'AT'], [/tyrol/, 'AT/tyrol|tirol IT/trent|adige|bolzan'], [/\bswiss|fondue|raclette|r[oö]sti/, 'CH FR/savoie|jura'],
  [/british|english|fish.and.chips|gastropub|\bpub\b/, 'GB IE'], [/scottish/, 'GB/ecosse|scotland'], [/welsh/, 'GB/galles|wales'], [/irish/, 'IE GB/irlande_du_nord|northern_ireland'],
  [/belgian/, 'BE'], [/dutch/, 'NL'], [/danish|sm[oø]rrebr[oø]d/, 'DK'], [/swedish/, 'SE'], [/norwegian/, 'NO'], [/finnish/, 'FI'], [/icelandic/, 'IS'],
  [/scandinavian|nordic/, 'DK SE NO FI IS'], [/polish|pierogi/, 'PL'], [/czech/, 'CZ'], [/slovak/, 'SK'], [/hungarian|goulash/, 'HU'],
  [/romanian|moldovan/, 'RO MD'], [/bulgarian/, 'BG'], [/serbian/, 'RS BA ME'], [/croatian|dalmatian/, 'HR BA'], [/bosnian|cevap|ćevap/, 'BA RS HR ME'],
  [/sloven/, 'SI'], [/montenegrin/, 'ME'], [/macedonian/, 'MK'], [/albanian/, 'AL XK MK'], [/balkan/, 'RS HR BA ME MK SI AL XK BG'],
  [/russian/, 'RU BY'], [/ukrainian/, 'UA'], [/belarus/, 'BY'], [/georgian/, 'GE'], [/armenian/, 'AM'], [/azerbaijani/, 'AZ'],
  [/lithuanian/, 'LT'], [/latvian/, 'LV'], [/estonian/, 'EE'], [/uzbek/, 'UZ'], [/kazakh/, 'KZ'],
  [/turkish|kebab|kebap|d[oö]ner|\bpide\b|lahmacun|k[oö]fte/, 'TR CY'], [/lebanese/, 'LB'], [/syrian/, 'SY'], [/israeli|jewish|kosher/, 'IL'],
  [/palestinian/, 'PS'], [/jordanian/, 'JO'], [/iranian|persian/, 'IR'], [/iraqi/, 'IQ'], [/afghan/, 'AF'], [/yemeni/, 'YE'],
  [/\barab|middle.eastern|shawarma|falafel|hummus/, LEVANT], [/egyptian/, 'EG'], [/moroccan|tajine|tagine/, 'MA'], [/tunisian/, 'TN'], [/algerian/, 'DZ'],
  [/maghreb|couscous|north.african/, 'MA DZ TN LY'], [/ethiopian|eritrean/, 'ET ER'], [/senegal/, 'SN'], [/nigerian/, 'NG'], [/south.african/, 'ZA'],
  [/\bafrican/, AFRIQUE], [/indian|curry|tandoor|biryani|masala|\bdosa/, 'IN'], [/punjabi/, 'IN/punjab PK'], [/south.indian|kerala/, 'IN/kerala|tamil|karnat|andhra|telang'],
  [/pakistani/, 'PK'], [/nepal|himalayan|tibetan/, 'NP BT'], [/bangladesh/, 'BD'], [/sri.lankan/, 'LK'],
  [/chinese|dim.sum|dumpling|hot.pot/, 'CN TW HK MO SG'], [/cantonese/, 'CN/guangdong HK MO'], [/sichuan|szechuan/, 'CN/sichuan|chongqing'],
  [/japanese|sushi|ramen|izakaya|\budon|\bsoba\b|yakitori|tempura|teppanyaki|okonomiyaki|tonkatsu/, 'JP'],
  [/korean|bibimbap|bulgogi|kimchi/, 'KR'], [/\bthai/, 'TH'], [/vietnamese|\bpho\b|banh.mi/, 'VN'], [/cambodian|khmer/, 'KH'], [/\blao\b|laotian/, 'LA'],
  [/burmese/, 'MM'], [/malaysian/, 'MY SG'], [/indonesian|balinese/, 'ID'], [/filipino/, 'PH'], [/singaporean/, 'SG'], [/taiwanese/, 'TW'], [/mongolian/, 'MN'],
  [/\basian\b|\bwok\b|\bnoodles?\b/, 'CN TW HK MO SG TH VN JP KR MY ID LA KH MM PH'],
  [/american|burger|hot.dog|\bdiner\b|tex.mex|cajun|\bsouthern\b|bagel|donut|doughnut/, 'US'], [/canadian|poutine/, 'CA'], [/hawaiian|\bpoke\b/, 'US/hawai'],
  [/mexican|\btacos?\b|burrito|taqueria/, 'MX'], [/cuban/, 'CU'], [/jamaican/, 'JM'], [/caribbean|creole|cr[eé]ole/, 'HT GP MQ RE GF MU SC JM TT LC DM BB FR/martinique|guadeloupe|reunion|guyane|mayotte US/louisian'],
  [/peruvian|ceviche/, 'PE'], [/brazilian|rodizio/, 'BR'], [/churrasc/, 'BR PT'], [/argentin|\basado|parrilla/, 'AR UY'], [/uruguay/, 'UY'], [/chilean/, 'CL'],
  [/colombian/, 'CO'], [/venezuelan|arepa/, 'VE CO'], [/ecuador/, 'EC'], [/bolivian/, 'BO'], [/latin.american|south.american/, HISPA + ' BR'],
  [/australian/, 'AU'], [/new.zealand/, 'NZ']
];
/* Mots du nom d'un restaurant qui disent sa cuisine (« Trattoria », « Kafana », « Taverna »…). typ = c'est une adresse typique là où le mot est chez lui. */
const NOMS_MONDE = [
  [/\b(trattoria|osteria|hostaria|enoteca|vineria|fraschetta|rosticceria|friggitoria|tavola calda|forno|bottega|antica|locanda)\b/, 'IT SM VA CH/tessin|ticino', 1],
  [/\b(pizzeria|pizza|ristorante|pasta|gelateria|piadineria)\b/, 'IT SM VA CH/tessin|ticino', 0],
  [/\b(psistaria|ouzeri|mezedopoleio|estiatorio|psarotaverna|kafeneio|tsipouradiko|souvlatzidiko)\b/, 'GR CY', 1],
  [/\btaverna\b/, 'GR CY IT ES/catalogn|catalu|balear|valenc AD MT', 2],
  [/\b(taberna|mes[oó]n|asador|bodeg[oó]n|cervecer[ií]a)\b/, HISPA, 1], [/\b(bodega|cantina|fonda)\b/, HISPA + ' IT', 2],
  [/\b(tapas|sidrer[ií]a|txoko|chiringuito|marisquer[ií]a|tasca)\b/, 'ES', 1],
  [/\b(tasca|tasquinha|casa de pasto|marisqueira|churrasqueira|cervejaria|petiscaria)\b/, 'PT', 1], [/\badega\b/, 'PT BR', 2], [/\b(churrascaria|boteco|botequim)\b/, 'BR', 1],
  [/\bparrilla\b/, 'AR UY CL', 1], [/\b(taquer[ií]a|antojitos|cocina economica)\b/, 'MX', 1], [/\b(picanter[ií]a|cevicher[ií]a)\b/, 'PE', 1],
  [/\bbistrot\b/, 'FR MC BE LU CH CA/quebec', 1], [/\b(auberge|brasserie)\b/, 'FR MC BE LU CH CA/quebec', 2], [/\bbouchon\b/, 'FR/rhone', 1], [/\bwinstub\b/, 'FR/alsace|grand_est', 1],
  [/\bestaminet\b/, 'FR/nord|hauts_de_france BE', 1], [/\bcr[eê]perie\b/, 'FR/bretagne|brittany|normandie', 1],
  [/\b(wirtshaus|gasthaus|gasthof|brauhaus|bierstube|weinstube|stube|ratskeller|biergarten|hofbr[aä]u)\b/, 'DE AT CH LI IT/trent|adige|bolzan', 1],
  [/\b(beisl|heuriger)\b/, 'AT', 1], [/\bkafana\b/, 'RS BA ME MK', 1], [/\bkonoba\b/, 'HR ME BA', 1], [/\b(gostilna|gostilnica)\b/, 'SI', 1],
  [/\b(kr[cč]ma)\b/, 'HR RS BA SI CZ SK', 1], [/\b(meyhane|lokanta|lokantas[iı]|kebap[cç][iı]|ocakba[sş][iı])\b/, 'TR CY', 1],
  [/\b(karczma|bar mleczny)\b/, 'PL', 1], [/\bgospoda\b/, 'PL', 2], [/\b(hospoda|pivnice|hostinec)\b/, 'CZ SK', 1], [/\b(cs[aá]rda|kocsma)\b/, 'HU', 1],
  [/\bkro\b/, 'DK', 2], [/\bkrog\b/, 'SE', 2], [/\b(eetcaf[eé]|bruin caf[eé])\b/, 'NL BE', 1], [/\b(pub|gastropub)\b/, 'GB IE', 1], [/\b(inn|tavern)\b/, 'GB IE', 2],
  [/\b(traktir|stolovaya|korchma)\b/, 'RU UA BY', 1], [/\b(izakaya|shokudo|ramen.?ya)\b/, 'JP', 1],
  [/\bsushi\b/, 'JP', 0], [/\b(kebab|d[oö]ner)\b/, 'TR CY', 0], [/\bburgers?\b/, 'US', 0], [/\bdim sum\b/, 'CN TW HK MO SG', 0], [/\b(wok|noodles?)\b/, 'CN TW HK MO SG TH VN JP KR MY ID LA KH MM PH', 0]
];
/* « FR MC FR/bretagne » → [['FR'], ['MC'], ['FR', /bretagne/]] (motifs de région lus sur des noms sans accents, mots
   séparés par des espaces ; « _ » = une espace dans le motif). Un motif doit commencer un mot du nom de la région :
   « roma » ne se lit pas dans « Romagne » une fois le motif réduit au nom de la région (« lazio|latium »), et
   « alpes » ne sert plus à reconnaître la Savoie dans « Provence-Alpes-Côte d'Azur ». */
const lirePays = s => s.split(/\s+/).filter(Boolean).map(x => { const [cc, re] = x.split('/'); return re ? [cc, new RegExp('\\b(?:' + re.replace(/_/g, ' ') + ')')] : [cc]; });
CUISINES_MONDE.forEach(l => { l[2] = lirePays(l[1]); });
NOMS_MONDE.forEach(l => { l[3] = lirePays(l[1]); });
/* Une clé de nom qui ne vide pas un nom écrit dans un autre alphabet (norm() n'en garde rien). */
const cleNom = n => norm(n) || String(n || '').toLowerCase().trim();
/* Texte en minuscules sans accents, lettres spéciales ramenées à l'alphabet simple (ı, ł, ø, ß…), pour les motifs ci-dessus. */
const plat = s => String(s || '').toLowerCase().replace(/ı/g, 'i').replace(/ł/g, 'l').replace(/[øœ]/g, 'o').replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/đ/g, 'd')
  .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[_'’]/g, ' ');

const CUISINE_FR = { pizza: 'pizza', italian: 'italien', regional: 'régional', local: 'local', seafood: 'fruits de mer', fish: 'poisson', sushi: 'sushi', japanese: 'japonais', burger: 'burger', sandwich: 'sandwich', kebab: 'kebab', steak_house: 'grill', 'steak house': 'grill', grill: 'grill', barbecue: 'barbecue', vegetarian: 'végétarien', vegan: 'végan', salad: 'salades', chinese: 'chinois', thai: 'thaï', vietnamese: 'vietnamien', korean: 'coréen', asian: 'asiatique', indian: 'indien', mexican: 'mexicain', lebanese: 'libanais', greek: 'grec', turkish: 'turc', moroccan: 'marocain', french: 'français', spanish: 'espagnol', tapas: 'tapas', portuguese: 'portugais', coffee_shop: 'café', 'coffee shop': 'café', breakfast: 'petit-déjeuner', brunch: 'brunch', ice_cream: 'glaces', 'ice cream': 'glaces', pasta: 'pâtes', neapolitan: 'napolitain', mediterranean: 'méditerranéen', international: 'international', crepe: 'crêpes', bakery: 'boulangerie', pastry: 'pâtisserie', cake: 'gâteaux', chicken: 'poulet', fried_food: 'friture', 'fried food': 'friture', fast_food: 'rapide', friture: 'friture' };
Object.assign(CUISINE_FR, { roman: 'cuisine romaine', neapolitan: 'cuisine napolitaine', sicilian: 'cuisine sicilienne', tuscan: 'cuisine toscane', venetian: 'cuisine vénitienne', ligurian: 'cuisine ligure', lazio: 'cuisine du Latium', regional: 'cuisine régionale', local: 'cuisine locale', catalan: 'cuisine catalane', basque: 'cuisine basque', andalusian: 'cuisine andalouse', bavarian: 'cuisine bavaroise', piadina: 'piadina', 'pizza al taglio': 'pizza à la part', 'italian pizza': 'pizza' });
const cuisineFr = c => (c || '').split(/,\s*/).filter(Boolean).slice(0, 2).map(x => CUISINE_FR[x.toLowerCase()] || x).join(', ');
const distTxt = km => km < 1 ? Math.round(km * 100) * 10 + ' m' : String(km.toFixed(1)).replace('.', ',') + ' km';

const Repas = {
  /* Mots à chercher sur Google Maps pour une envie. */
  recherche(s){ return { pizza: 'pizzeria', pates: 'restaurant italien', typique: 'restaurant typique', bistrot: 'trattoria', fruitsmer: 'fruits de mer', poisson: 'restaurant poisson', sushi: 'sushi', grill: 'grill steak', burger: 'burger', kebab: 'kebab', vege: 'restaurant végétarien', salade: 'salad bar', asiatique: 'restaurant asiatique', indien: 'restaurant indien', mexicain: 'restaurant mexicain', oriental: 'restaurant libanais', sandwich: 'sandwich', boulangerie: 'boulangerie', cafe: 'café', brunch: 'brunch', piquenique: 'épicerie' }[s[0]] || s[2]; },
  sous(id){
    for(const f of REPAS.familles) for(const s of f.sous) if(s[0] === id) return { s, f };
    const p = REPAS.petitdej.find(x => x[0] === id);
    return p ? { s: p, f: null } : null;
  },
  /* Toutes les adresses où manger d'une destination (guide des voyageurs + OpenStreetMap). */
  adresses(st){
    if(st.miam) return st.miam;
    const out = [];
    /* Le guide range parfois un supermarché dans « Manger » : il sert au pique-nique, pas au déjeuner. */
    (st.derive.restos || []).forEach(r => r.lat != null && out.push(Object.assign({}, r, { genre: Repas.COMMERCE.test(plat(r.nom)) ? 'epicerie' : 'resto' })));
    const guide = new Set(out.map(x => cleNom(x.nom)));
    const osm = (st.data.osm || []).concat(st.zone || []).filter(o => o && o.lat != null && o.nom);
    /* Une même enseigne à plusieurs endroits du coin (à plus de 300 m l'une de l'autre) : c'est une chaîne, même quand
       OpenStreetMap ne donne pas sa marque. Deux adresses : on la fait passer derrière ; trois ou plus : écartée. */
    const sites = new Map();
    osm.forEach(o => {
      if(o.shop) return;
      const k = cleNom(o.nom), l = sites.get(k) || [];
      if(!l.some(p => distKm(p.lat, p.lon, o.lat, o.lon) < 0.3)) l.push(o);
      sites.set(k, l);
    });
    osm.forEach(o => {
      const k = cleNom(o.nom), n = (sites.get(k) || []).length;
      if(guide.has(k) || out.some(x => cleNom(x.nom) === k && distKm(x.lat, x.lon, o.lat, o.lon) < 0.3)) return;
      /* Chaînes, cantines, restaurants réservés (clients d'un hôtel, personnel) : pas des idées de repas pour un voyageur. */
      if(o.chaine || o.prive || n >= 3 || (typeof Marques !== 'undefined' && Marques.connue(o.nom)) || (!o.shop && Repas.PAS_RESTO.test(plat(o.nom)))) return;
      const genre = o.shop ? (/bakery|pastry/.test(o.shop) ? 'boulangerie' : 'epicerie') : o.amenity === 'cafe' ? 'cafe' : o.amenity === 'fast_food' ? 'pouce' : o.amenity === 'restaurant' ? 'resto' : null;
      if(genre) out.push(Object.assign({ src: 'osm', type: 'manger' }, o, { genre }, n === 2 ? { _branches: 2 } : {}));
    });
    if(st.derive.restos && st.data.osm && st.zoneFini) st.miam = out;
    return out;
  },
  correspond(r, s, cc){
    const m = s[3], txt = (r.cuisine || '') + ' ' + r.nom + ' ' + (r.desc || '');
    if(m === 'CAFE') return !/pizz|ristorante|trattoria|osteria|restaurante|kebab|burger|sushi/i.test(r.nom + ' ' + (r.cuisine || '')) && (r.genre === 'cafe' || /\b(caf[eé]|bar|pasticceria|p[aâ]tisserie|pastelaria|konditorei|coffee)\b/i.test(r.nom));
    if(m === 'BOULANGERIE') return r.genre === 'boulangerie' || /boulang|bakery|panific|forno|padaria|panader|b[äa]cker|pasticceria|pastelaria/i.test(txt);
    if(m === 'POUCE') return r.genre === 'pouce' || /sandwich|street|kebab|panini|friture/i.test(txt);
    if(m === 'LOCAL'){ if(r.genre !== 'resto') return false; const og = Repas.origine(r, cc); return (r.src === 'guide' && !og.ailleurs) || og.dupays || og.typ; }
    if(m instanceof RegExp){ const fr = { pizza: /pizz/i, italian: /p[aâ]tes|pasta|trattoria|osteria/i, seafood: /poisson|fruits de mer|crustac|pesce|marisc|peixe/i, fish: /poisson|pesce|peixe|pescado/i, burger: /burger/i, steak: /viande|grill|steak|bistecc|carne/i, vegetarian: /v[ée]g[ée]/i }; const extra = Object.keys(fr).some(k => m.source.includes(k) && fr[k].test(txt)); return (r.genre === 'resto' || r.genre === 'pouce' || r.genre === 'cafe') && (m.test(txt) || extra); }
    return false;
  },
  /* Les meilleures adresses pour une envie, près d'un point. */
  proposer(st, pt, sousId, pris){
    const x = Repas.sous(sousId); if(!x || !pt) return [];
    const s = x.s, cc = st.D;
    const g = Avis.cle() && s[4] ? Avis.typesPour(st, pt, s[4]) : null;
    let liste;
    if(Array.isArray(g) && g.length) liste = g.map(r => ({ nom: r.nom, lat: r.lat, lon: r.lon, type: 'manger', src: 'google', g: r, cuisine: [r.type, r.prix ? '€'.repeat(r.prix) : ''].filter(Boolean).join(' · ') }));
    else liste = Repas.adresses(st).filter(r => Repas.correspond(r, s, cc));
    const d = r => distKm(pt.lat, pt.lon, r.lat, r.lon);
    const libres = liste.filter(r => !(pris && pris.has(r.nom)));
    const rayon = libres.some(r => d(r) < 1.6) ? 1.6 : 3.5;
    return libres.filter(r => d(r) < rayon)
      .sort((a, b) => (d(a) - (a.g ? (a.g.note - 4) * 0.8 : 0) - (a.src === 'guide' ? 0.4 : 0)) - (d(b) - (b.g ? (b.g.note - 4) * 0.8 : 0) - (b.src === 'guide' ? 0.4 : 0)))
      .map(r => Object.assign({}, r, { envie: sousId, dist: d(r) }));
  },
  /* Pique-nique : on achète chez un commerçant, on mange dans un parc ou face à la vue. */
  piquenique(st, pt, lieux){
    const achat = Repas.adresses(st).filter(r => (r.genre === 'boulangerie' || r.genre === 'epicerie') && distKm(pt.lat, pt.lon, r.lat, r.lon) < 1)
      .sort((a, b) => distKm(pt.lat, pt.lon, a.lat, a.lon) - distKm(pt.lat, pt.lon, b.lat, b.lon))[0];
    const spot = (lieux || []).filter(l => l.lat != null && /nature|vue/.test(l.cat) && !/plage/i.test('') && distKm(pt.lat, pt.lon, l.lat, l.lon) < 1.5)
      .sort((a, b) => distKm(pt.lat, pt.lon, a.lat, a.lon) - distKm(pt.lat, pt.lon, b.lat, b.lon))[0];
    return { piquenique: true, nom: 'Pique-nique' + (spot ? ' · ' + spot.nom : ''), lat: (spot || achat || pt).lat, lon: (spot || achat || pt).lon, achat, spot, envie: 'piquenique', type: 'manger' };
  },
  /* Idées pour un déjeuner ou un dîner près d'un point : les adresses bien notées (Google) ou
     recommandées par les voyageurs du guide passent devant ; on ne choisit pas à la place de la personne. */
  /* Ce qui fait une bonne adresse pour un voyageur : tout près d'où l'on est, typique du pays, pas une chaîne,
     pas collée au monument le plus touristique, et si possible conseillée par le guide ou bien notée. */
  /* Petits prix : des mots entiers (« Capital » ne contient pas « pita »), lus sur le texte sans accents. */
  PETITPRIX: /\b(rosticceria|friggitoria|tavola calda|al taglio|piadin\w*|forno|tasca|tasquinha|casa de pasto|bifana|bocadillo\w*|bar mleczny|lokanta\w*|gyros|souvlaki\w*|pita|kebap\w*|street food|panin[io]\w*|pizza a portafoglio|cevap\w*|burek\w*|empanad\w*|taqueria|tacos|banh mi|noodle bar|dhaba|hawker)\b/,
  /* Pas des restaurants ouverts aux voyageurs : cantines d'université, d'entreprise ou d'école. */
  PAS_RESTO: /\b(mensa|canteen|cantine|kantine|comedor (universitario|escolar|social)|cafeteria universitari\w*|restaurant universitaire|resto u|crous|restaurant d entreprise|restaurant administratif|restaurant inter ?entreprises?|betriebsrestaurant|staff canteen|refeitorio|menza|stolowka|jikwonsikdang|gunaesikdang|haksaengsikdang|shain shokudo|gakusei shokudo)\b/,
  /* Le guide range parfois un commerce dans « Manger ». */
  COMMERCE: /\b(supermarch\w*|supermarket|superette|supermercado|supermercato|supermarkt|hypermarch\w*|minimarket|mini ?market|mini ?mart|epicerie|grocery|groceries|boucherie|butcher|alimentation generale|convenience|drogerie|pharmacie|bazar|bazaar|kiosk|kiosque)\b/,
  HOTEL: /\b(hotel|hostel|resort|motel|hotellerie)\b/,
  /* Cuisines OpenStreetMap qui ne font pas un déjeuner ni un dîner. */
  DOUCEURS: /^(ice cream|gelato|frozen yogh?urt|cake|cakes|dessert|desserts|pastry|confectionery|chocolate|donut|doughnut|bubble tea|tea|coffee shop|coffee|juice|smoothie|waffle|waffles)$/,
  /* Le nom sans les mots qui disent seulement « restaurant » (dans toutes les langues), ni les articles. */
  coeurNom(n){ return plat(n).replace(/\b(the|le|la|les|l|el|il|lo|restaurant|restaurants|ristorante|restaurante|restoran|restauracja|restaurace|resto|cafe|bar|grill|brasserie)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim(); },
  /* Cuisines « d'ailleurs » qui ne sont rattachées à aucun pays en particulier. */
  AILLEURS: /\b(international|fusion|world)\b/,
  /* La cuisine d'une adresse par rapport à la destination : celle du pays (ou de sa région), celle d'une autre région
     du même pays (ni locale ni étrangère), ou celle d'ailleurs ; et si son nom dit une adresse typique de chez soi
     (« Taverna » en Grèce, « Kafana » en Serbie). Règle générale : CUISINES_MONDE et NOMS_MONDE valent pour tous les pays. */
  origine(r, D){
    D = D && typeof D === 'object' ? D : { cc: D };
    const cc = String(D.cc || '').toUpperCase(), reg = plat([D.region, D.name, D.admin2].filter(Boolean).join(' ')).replace(/[^a-z0-9]+/g, ' ').trim();
    /* Région inconnue (la recherche ne l'a pas donnée) : on ne peut pas dire « autre région », la cuisine du pays compte. */
    const sansRegion = !D.region && !D.admin2;
    const chez = codes => {
      let pays = false, region = false;
      codes.forEach(([c, re]) => { if(c !== cc) return; if(!re || sansRegion || re.test(reg)) region = true; else pays = true; });
      return region ? 'ici' : pays ? 'pays' : 'ailleurs';
    };
    const o = { local: false, autreRegion: false, etranger: false, nomIci: false, nomEtranger: false, nomTyp: false };
    String(r.cuisine || '').split(/[,;·]\s*/).map(plat).map(x => x.trim()).filter(Boolean).forEach(tok => {
      if(/\b(regional|local)\b/.test(tok)){ o.local = true; return; }
      const l = CUISINES_MONDE.filter(x => x[0].test(tok));
      if(!l.length){ if(Repas.AILLEURS.test(tok)) o.etranger = true; return; }
      const v = l.map(x => chez(x[2]));
      if(v.includes('ici')) o.local = true; else if(v.includes('pays')) o.autreRegion = true; else o.etranger = true;
    });
    const nom = plat(r.nom);
    /* Un même mot partagé par deux langues (« Tasca » en Espagne et au Portugal) : s'il est chez lui ici, il n'est pas étranger. */
    const chezSoi = new Set(), etrangers = [];
    NOMS_MONDE.forEach(x => {
      const m = nom.match(x[0]); if(!m) return;
      const w = chez(x[3]);
      if(w === 'ici'){ o.nomIci = true; chezSoi.add(m[0]); if(x[2]) o.nomTyp = true; }
      else if(w === 'pays'){ o.autreRegion = true; chezSoi.add(m[0]); }
      /* Un mot qui n'est typique que chez lui (« Inn », « Auberge », « Bodega ») ne dit rien d'une cuisine étrangère ailleurs. */
      else if(x[2] !== 2) etrangers.push(m[0]);
    });
    o.nomEtranger = etrangers.some(m => !chezSoi.has(m));
    /* Une cuisine d'un autre pays (même mêlée à la cuisine locale : « italian, irish ») n'est pas du typique ;
       « Trattoria da Zhong » qui sert de la cuisine chinoise non plus. */
    const ailleurs = o.etranger || (o.nomEtranger && !o.local);
    const autre = o.autreRegion && !o.local;
    return { ailleurs, autreRegion: autre, dupays: !ailleurs && !autre && (o.local || o.nomIci), typ: !ailleurs && !autre && o.nomTyp };
  },
  /* Mots trop courants dans les noms de monuments pour dire qu'une enseigne porte le nom de l'un d'eux. */
  MOTS_COURANTS: /^(basilique|eglise|palais|musee|chapelle|cathedrale|chateau|jardin|jardins|piazza|place|plaza|fontaine|grand|grande|saint|sainte|santa|santo|notre|porte|ponte|torre|tower|palace|museum|museo|church|chiesa|iglesia|square|street|vieux|vieille|ancien|ancienne|nouveau|nouvelle|royal|royale|central|centre|parc|park|marche|market|mercado|mercato|quartier|maison|house|casa|villa)$/,
  /* L'enseigne reprend le nom d'un des grands lieux de la destination (« Café Eiffel », « Pizzeria Pantheon ») :
     souvent pour les touristes de passage. Règle lue sur les lieux du voyage, valable partout. */
  vitrine(nom, lieux, D){
    const mots = ' ' + norm(nom) + ' ';
    /* Le nom de la ville elle-même (« Cathédrale de Strasbourg ») ne fait pas d'une brasserie une vitrine. */
    const ville = new Set(norm([D && D.name, D && D.region].filter(Boolean).join(' ')).split(' '));
    return (lieux || []).some(l => norm(l.nom).split(' ').some(w => w.length >= 5 && !ville.has(w) && !Repas.MOTS_COURANTS.test(w) && mots.includes(' ' + w.slice(0, 6))));
  },
  RUE: /pizza|panin|piadin|suppl|friggit|taglio|gyros|souvlaki|bifana|bocadillo|kebap|crepe|crêpe|bratwurst|wurst|langos|lángos|pastel|empanad|arancin|focacc|sandwich/i,
  score(r, pt, cc, soir, pieges){
    if(!r || r.lat == null || r.chaine || r.prive) return null;
    if(Repas.COMMERCE.test(plat(r.nom)) || Repas.PAS_RESTO.test(plat(r.nom))) return null;
    /* Un glacier ou un salon de thé (cuisine seulement « glaces », « gâteaux », « café »…) n'est pas un repas. */
    const toks = String(r.cuisine || '').split(/[,;·]\s*/).map(x => plat(x).trim()).filter(x => x && !/^€+$/.test(x));
    if(toks.length && toks.every(x => Repas.DOUCEURS.test(x))) return null;
    const km = distKm(pt.lat, pt.lon, r.lat, r.lon) * 1.3, min = Math.max(1, Math.round(km / 4.5 * 60));
    const cui = r.cuisine || '', txt = r.nom + ' ' + cui + ' ' + (r.desc || '') + ' ' + (r.g && r.g.type || '');
    const R = [];
    /* La distance compte de plus en plus au-delà de 12 min : une adresse conseillée à 25 min ne passe plus devant
       un bon restaurant à 8 min. */
    let s = 50 - min * 1.1 - Math.max(0, min - 12) * 1.2;
    const og = Repas.origine(r, cc);
    const ailleurs = og.ailleurs, dupays = og.dupays, typ2 = og.typ;
    if(r.amenity === 'fast_food' || r.genre === 'pouce'){
      if(soir || !(typ2 || dupays || Repas.RUE.test(txt)) || ailleurs) return null;
      s -= 3; R.push('🥪 Sur le pouce');
    }
    if(r.src === 'guide'){ s += 14; R.push('📖 Conseillé par le guide'); }
    if(r.g && r.g.note){ s += (r.g.note - 4.2) * 35 + Math.min(8, Math.log10((r.g.nb || 0) + 1) * 2.5); }
    /* Le bonus « typique » ne fait pas marcher un quart d'heure de plus. */
    const pres = min <= 15 ? 1 : 0.5;
    if(typ2){ s += 12 * pres; R.push('🏠 Typique'); } else if(dupays){ s += 7 * pres; R.push('🏠 Cuisine du pays'); }
    if(ailleurs) s -= 9;
    /* Deux adresses du même nom dans le coin (petite chaîne), un restaurant d'hôtel, un nom qu'on ne sait pas lire : derrière. */
    if(r._branches >= 2) s -= 10;
    if(Repas.HOTEL.test(plat(r.nom))) s -= 6;
    if(r.illisible) s -= 10;
    const petit = r.budget === 1 || (r.g && r.g.prix && r.g.prix <= 1) || Repas.PETITPRIX.test(plat(txt));
    if(petit){ s += 6; R.push('💶 Petit budget'); }
    else if(r.budget === 3 || (r.g && r.g.prix >= 3)){ s -= 5; R.push('✨ Pour se faire plaisir'); }
    if(pieges && pieges.some(l => distKm(l.lat, l.lon, r.lat, r.lon) < 0.12)) s -= 8;
    /* Le nom du monument d'à côté dans l'enseigne (« … al Colosseo ») : souvent un attrape-touristes. */
    if(Repas.vitrine(r.nom, pieges && (pieges.celebres || pieges), cc)) s -= 9;
    if(r.terrasse && R.length < 3){ s += 2; R.push('☀️ Terrasse'); }
    return { s, raisons: R.slice(0, 3), min, petit, typ: typ2 };
  },
  idees(st, pt, meal, pris, base, n = 2){
    if(!pt) return base ? [base] : [];
    const soir = meal === 'diner', cc = st.D || {};
    /* Les monuments les plus courus : les terrasses collées dessus sont souvent des pièges à touristes. */
    const connus = (st.derive.lieux || []).filter(l => l.lat != null);
    const pieges = connus.slice(0, 8);
    pieges.celebres = connus.slice(0, 15);
    const cands = [];
    const ajouter = (r, libre, deja) => {
      if(!r || !r.nom || r.lat == null || (soir && Plan.PAS_LE_SOIR.test(r.nom)) || (!libre && !deja && pris && pris.has(r.nom))) return;
      const sc = Repas.score(r, pt, cc, soir, pieges);
      /* Le soir, pas plus d'un quart d'heure à pied : s'il n'y a rien autour d'une visite excentrée, l'écran cherche
         autour de la visite d'avant puis du centre, où l'on dîne de toute façon. */
      if(!sc || sc.min > (soir ? 15 : 25) || (deja && sc.min > 10)) return;
      const c = Object.assign({}, r, { raisons: sc.raisons, min: sc.min, _s: sc.s + (libre ? 3 : 0) - (deja ? 12 : 0), _petit: sc.petit, _typ: sc.typ });
      /* Même enseigne à deux endroits : on garde la plus proche ; « Restaurant L'Archipel » et « L'Archipel » au même endroit
         ne font qu'une adresse. */
      const k = cands.findIndex(x => cleNom(x.nom) === cleNom(r.nom) || (distKm(x.lat, x.lon, r.lat, r.lon) < 0.08 && Repas.coeurNom(x.nom) && Repas.coeurNom(x.nom) === Repas.coeurNom(r.nom)));
      if(k < 0) cands.push(c); else if(c._s > cands[k]._s) cands[k] = c;
    };
    if(base) ajouter(base, true);
    const g = Avis.restosPour(st, pt);
    const gl = Array.isArray(g) ? g.filter(r => r.note >= 4.2 && r.nb >= 50).map(r => ({ nom: r.nom, lat: r.lat, lon: r.lon, type: 'manger', src: 'google', g: r, cuisine: [r.type, r.prix ? '€'.repeat(r.prix) : ''].filter(Boolean).join(' · ') })) : [];
    const tous = Repas.adresses(st).filter(r => r.genre === 'resto' || r.genre === 'pouce');
    gl.forEach(r => ajouter(r));
    tous.forEach(r => ajouter(r));
    /* Peu d'adresses tout près (déjà conseillées un autre jour) : une adresse à 10 min au plus déjà proposée vaut mieux
       qu'une inconnue à 20 min. Seulement en cas de manque : les grandes villes ne changent pas. */
    const proche = () => cands.filter(c => c.min <= 12).length;
    if(pris && proche() < n) gl.concat(tous).forEach(r => { if(pris.has(r.nom) && !cands.some(x => cleNom(x.nom) === cleNom(r.nom))) ajouter(r, false, true); });
    cands.sort((a, b) => b._s - a._s);
    /* D'abord les adresses à 15 min au plus ; plus loin seulement s'il en manque. */
    const pres = cands.filter(c => c.min <= 15);
    const liste = pres.length >= n ? pres : cands;
    const out = [];
    for(const c of liste){
      if(out.length >= n) break;
      /* Au-delà d'un quart d'heure, une autre idée ne vaut que si elle n'est pas nettement plus loin que la première. */
      if(out.length && c.min > 15 && c.min >= out[0].min + 5) continue;
      /* La 2e idée change d'ambiance : une petite adresse pas chère si la 1re ne l'est pas, et inversement. */
      const i = liste.indexOf(c);
      if(out.length === 1 && i < 6 && c._petit === out[0]._petit && liste.slice(i + 1, 6).some(x => x._petit !== out[0]._petit && x._s > c._s - 10)) continue;
      out.push(c); if(pris) pris.add(c.nom);
    }
    return out;
  },
  /* Les adresses autour de chaque repas du programme (chargées en une fois, puis on redessine). */
  zone(st, points){
    const pts = (points || []).filter(p => p && p.lat != null);
    const k = pts.map(p => (+p.lat).toFixed(3) + ',' + (+p.lon).toFixed(3)).sort().join(';');
    if(!k || st.zoneK === k) return;
    st.zoneK = k; st.zoneFini = false;
    st.zoneRate = false;
    Api.restosAutour(pts).then(v => { st.zone = (st.zone || []).concat(v || []); })
      /* Serveurs indisponibles (une vraie panne : « aucun restaurant ici » est une réponse, pas une erreur) :
         on le note (pas de « pique-nique » au cœur d'une ville faute de données) et on réessaiera au prochain affichage. */
      .catch(() => { st.zoneRate = true; st.zoneK = null; }).then(() => {
      st.zoneFini = true; st.miam = null;
      st.subs.forEach(f => { try { f(); } catch(e){} });
    });
  },
  /* Choix automatique (petit-déjeuner). */
  auto(st, pt, pref, pris, lieux){
    if(!pt || !pref) return null;
    if(pref === 'hotel') return { hotel: true, nom: 'Petit-déjeuner à ton hôtel', envie: 'hotel' };
    if(pref === 'piquenique') return Repas.piquenique(st, pt, lieux);
    const r = Repas.proposer(st, pt, pref, pris)[0];
    if(r && pris) pris.add(r.nom);
    return r || null;
  }
};

/* Avec la clé Google : restaurants d'un type précis autour d'un point. */
Avis.typesPour = function(st, pt, types){
  const gr = st.gtypes = st.gtypes || {};
  const k = types.join('|') + (+pt.lat).toFixed(3) + ',' + (+pt.lon).toFixed(3);
  if(!(k in gr)){
    gr[k] = null;
    cached('gtype.' + k, 24, async () => {
      const j = await Avis.places('places:searchNearby', { includedTypes: types, maxResultCount: 10, rankPreference: 'POPULARITY', languageCode: 'fr',
        locationRestriction: { circle: { center: { latitude: +pt.lat, longitude: +pt.lon }, radius: 1200 } } },
        'places.id,places.displayName,places.rating,places.userRatingCount,places.priceLevel,places.googleMapsUri,places.location,places.primaryTypeDisplayName');
      return (j.places || []).map(Avis.forme).filter(r => r && r.note);
    }).then(r => { gr[k] = r; }).catch(() => { gr[k] = []; }).then(() => { if(st.repasMaj) st.repasMaj(); });
  }
  return gr[k];
};

/* ---------- La fenêtre « Qu'est-ce qu'on mange ? » ---------- */
function choisirRepas(ctx){
  /* ctx : { st, pt, repas: 'petitdej'|'dej'|'diner', titre, store, cle, lieux, apres } */
  const o = { famille: null, sous: null };
  const estPdj = ctx.repas === 'petitdej';
  ctx.st.repasMaj = () => { if(!$('#sheet').hidden) ouvrirSheet(r); };
  const garder = (choix) => { ctx.store[ctx.cle] = choix; sauver(); fermerSheet(); toast('C\'est noté 😋'); ctx.apres(); };
  const tuile = (on, e, n, f) => `<button class="opt tap ${on ? 'on' : ''}" ${act(f, 'sheet')}><div class="e">${e}</div><b>${n}</b></button>`;
  const r = () => {
    let h = `<h2>${esc(ctx.titre)}</h2>`;
    if(estPdj){
      h += `<div class="opts mt2">${REPAS.petitdej.map(s => tuile(o.sous === s[0], s[1], s[2], () => { if(s[0] === 'hotel') return garder({ hotel: true, nom: 'Petit-déjeuner à ton hôtel', envie: 'hotel' }); o.sous = s[0]; ouvrirSheet(r); })).join('')}</div>`;
    } else {
      h += `<div class="opts mt2">${tuile(o.sous === 'piquenique', '🧺', 'Pique-nique', () => { o.famille = null; o.sous = 'piquenique'; ouvrirSheet(r); })}${tuile(o.sous === 'conseil', '📌', 'Une adresse qu\'on m\'a conseillée', () => { o.famille = null; o.sous = 'conseil'; ouvrirSheet(r); })}${tuile(false, '🤷', 'Je verrai sur place', () => garder({ libre: true, nom: 'Je verrai sur place' }))}</div>@@DETAIL@@
        <p class="small mute mt2" style="font-weight:700">OU UNE ENVIE</p><div class="opts">${REPAS.familles.map(f => tuile(o.famille === f.id, f.e, f.n, () => { o.famille = f.id; o.sous = f.sous[0][0]; ouvrirSheet(r); })).join('')}</div>`;
      const f = REPAS.familles.find(x => x.id === o.famille);
      if(f) h += `<div class="chips mt2">${f.sous.map(s => `<button class="chip ${o.sous === s[0] ? 'on' : ''}" ${act(() => { o.sous = s[0]; ouvrirSheet(r); }, 'sheet')}>${s[1]} ${esc(s[2])}</button>`).join('')}</div>`;
    }
    const avant = h.length;
    if(o.sous === 'conseil'){
      h += `<div class="card p mt"><p class="small mute">Le nom du restaurant qu'on t'a recommandé :</p><input class="inp mt" id="conseilNom" placeholder="Ex. Chez Toni" autocomplete="off">
        <button class="btn a w mt" ${act(() => { const v = ($('#conseilNom').value || '').trim(); if(!v) return toast('Écris le nom du restaurant'); garder({ conseil: true, nom: v, lat: ctx.pt.lat, lon: ctx.pt.lon }); }, 'sheet')}>📌 C'est noté</button></div>`;
    } else if(o.sous === 'piquenique'){
      const pq = Repas.piquenique(ctx.st, ctx.pt, ctx.lieux);
      h += `<div class="card p mt">${pq.achat ? `<p>🛒 Achète ton repas chez <b>${esc(pq.achat.nom)}</b> (${distTxt(distKm(ctx.pt.lat, ctx.pt.lon, pq.achat.lat, pq.achat.lon))})</p>` : '<p>🛒 Prends de quoi manger dans une boulangerie ou une épicerie du coin.</p>'}
        ${pq.spot ? `<p class="mt">🌳 Installe-toi à <b>${esc(pq.spot.nom)}</b></p>` : ''}
        <button class="btn a w mt" ${act(() => garder(pq), 'sheet')}>🧺 Va pour un pique-nique</button></div>`;
    } else if(o.sous){
      const props = Repas.proposer(ctx.st, ctx.pt, o.sous, null);
      const attente = Avis.cle() && Repas.sous(o.sous).s[4] && Avis.typesPour(ctx.st, ctx.pt, Repas.sous(o.sous).s[4]) === null;
      h += attente ? '<div class="sk mt" style="height:120px"></div>' : props.length ? `<div class="col mt" style="gap:8px">${props.slice(0, 6).map(p => `<button class="resto tap" ${act(() => garder(p), 'sheet')}>
          <div class="flex1"><b>${esc(p.nom)}</b><div class="small mute">${[p.g && p.g.note ? Avis.txt(p.g) : '', p.cuisine ? esc(p.src === 'google' ? p.cuisine : cuisineFr(p.cuisine)) : '', distTxt(p.dist)].filter(Boolean).join(' · ')}</div>${p.src === 'guide' && p.desc ? `<div class="small mt" style="margin-top:4px">💬 ${esc(Plan.court(p.desc, 110))}</div>` : ''}</div><span class="go">Choisir</span></button>`).join('')}</div>`
        : `<p class="small mute mt">Rien trouvé tout près pour cette envie.</p><button class="btn s w mt" ${act(() => ouvrir(`https://www.google.com/maps/search/${encodeURIComponent(Repas.recherche(Repas.sous(o.sous).s))}/@${ctx.pt.lat},${ctx.pt.lon},16z`), 'sheet')}>Chercher sur Google Maps ↗</button>`;
    }
    const detail = h.slice(avant);
    if(!o.famille && (o.sous === 'conseil' || o.sous === 'piquenique')) h = h.slice(0, avant).replace('@@DETAIL@@', detail);
    else h = h.replace('@@DETAIL@@', '');
    h += `<button class="small mt2" style="color:var(--accent);font-weight:650" ${act(() => { delete ctx.store[ctx.cle]; sauver(); fermerSheet(); ctx.apres(); }, 'sheet')}>↩️ Revenir aux idées d'Escale</button>`;
    return h;
  };
  ouvrirSheet(r);
}

/* ---------- Parcours guidé d'un voyage ---------- */
const STYLE_ENVIES = [['culture', '🏛️', 'Culture'], ['gourmand', '🍝', 'Gourmand'], ['nature', '🌿', 'Nature'], ['flanerie', '🧭', 'Flâner'], ['photo', '📸', 'Belles vues'], ['plage', '🏖️', 'Plage'], ['fete', '🎉', 'Sortir'], ['shopping', '🛍️', 'Shopping']];
function etatParcours(t){
  const v = t.vol || {};
  return {
    vols: t.avion === false || (v.aller && v.retour) || t.volsPasses,
    style: !!t.style
  };
}
function parcoursCarte(t, p){
  const e = etatParcours(t);
  const etapes = [['vols', '✈️', 'Tes vols', 'Le programme se cale sur tes heures'], ['style', '🎯', 'Ton style', 'Rythme, envies, budget']];
  const fait = etapes.filter(x => e[x[0]]).length;
  const go = k => k === 'vols' ? (() => { p.tab = 'trajets'; Nav.render(); window.scrollTo(0, 0); }) : () => feuilleStyle(t);
  if(fait === 2) return `<div class="parcours-ok">${etapes.map(x => `<button class="chip on" ${act(go(x[0]))}>${x[1]} ${x[2].replace('Tes ', '').replace('Ton ', '')} ✓</button>`).join('')}<span class="small mute">Touche pour modifier</span></div>`;
  const cur = etapes.find(x => !e[x[0]]);
  return `<div class="card p parcours-c"><p class="small mute" style="font-weight:700">TON PROGRAMME EN 2 ÉTAPES · ${fait}/2</p>
    <div class="barre"><span style="width:${fait / 2 * 100}%"></span></div>
    <div class="col mt" style="gap:8px">${etapes.map((x, i) => `<button class="pas-p tap ${e[x[0]] ? 'ok' : x === cur ? 'cur' : ''}" ${act(go(x[0]))}><span class="rond">${e[x[0]] ? '✓' : i + 1}</span><span style="font-size:22px">${x[1]}</span><div class="flex1"><b>${x[2]}</b><div class="small mute">${x[3]}</div></div>${x === cur ? '<span class="go">C\'est parti →</span>' : ''}</button>`).join('')}</div>
    ${cur[0] === 'vols' ? `<button class="small mt" style="color:var(--accent);font-weight:650" ${act(() => { t.volsPasses = true; sauver(); Nav.render(); })}>Je n'ai pas encore mes vols (heures estimées)</button>` : ''}</div>`;
}
function suiteParcours(t){
  const e = etatParcours(t);
  if(!e.style) return setTimeout(() => feuilleStyle(t), 350);
  if(e.vols){ confettis(); toast('Ton programme est prêt 🎉'); }
}
function feuilleStyle(t){
  const s = Object.assign({ rythme: 'equilibre', envies: [], avec: 'couple', budget: 2 }, S.profil || {}, t.style || {});
  s.envies = (s.envies || []).slice();
  const opt = (on, e, b, sub, f) => `<button class="opt tap ${on ? 'on' : ''}" ${act(f, 'sheet')}><div class="e">${e}</div><b>${b}</b>${sub ? `<span>${sub}</span>` : ''}</button>`;
  const r = () => `<h2>🎯 Ton style pour ce voyage</h2>
    <p class="small mute mt" style="font-weight:700">RYTHME</p><div class="opts">${[['cool', '🐢', 'Tranquille', '10 h → 17 h 45, sans courir'], ['equilibre', '🚶', 'Équilibré', '9 h 30 → 18 h 30'], ['intense', '⚡', 'À fond', '9 h → 19 h, un max de visites']].map(x => opt(s.rythme === x[0], x[1], x[2], x[3], () => { s.rythme = x[0]; ouvrirSheet(r); })).join('')}</div>
    <p class="small mute mt2" style="font-weight:700">ENVIES</p><div class="chips wrap">${STYLE_ENVIES.map(x => `<button class="chip ${s.envies.includes(x[0]) ? 'on' : ''}" ${act(() => { const i = s.envies.indexOf(x[0]); i < 0 ? s.envies.push(x[0]) : s.envies.splice(i, 1); ouvrirSheet(r); }, 'sheet')}>${x[1]} ${x[2]}</button>`).join('')}</div>
    <p class="small mute mt2" style="font-weight:700">AVEC QUI</p><div class="chips wrap">${[['solo', '🎒 Solo'], ['couple', '💕 En couple'], ['amis', '🍻 Entre amis'], ['famille', '🧸 En famille']].map(x => `<button class="chip ${s.avec === x[0] ? 'on' : ''}" ${act(() => { s.avec = x[0]; ouvrirSheet(r); }, 'sheet')}>${x[1]}</button>`).join('')}</div>
    <p class="small mute mt2" style="font-weight:700">BUDGET REPAS</p><div class="chips">${[[1, '€ Malin'], [2, '€€ Normal'], [3, '€€€ Plaisir']].map(x => `<button class="chip ${s.budget === x[0] ? 'on' : ''}" ${act(() => { s.budget = x[0]; ouvrirSheet(r); }, 'sheet')}>${x[1]}</button>`).join('')}</div>
    <button class="btn a w mt2" ${act(() => { t.style = s; sauver(); fermerSheet(); Nav.render(); suiteParcours(t); }, 'sheet')}>Valider</button>`;
  ouvrirSheet(r);
}
