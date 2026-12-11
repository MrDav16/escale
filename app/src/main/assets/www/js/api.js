/* Escale — sources de données (toutes gratuites, sans compte) et mémoire hors ligne.
   Open-Meteo (lieux, météo, climat), Wikivoyage et Wikipédia (guides, photos), ExchangeRate-API (devises). */
'use strict';

const Store = {
  get(k, def){ try { const v = localStorage.getItem('esc.' + k); return v == null ? def : JSON.parse(v); } catch(e){ return def; } },
  set(k, v){
    try { localStorage.setItem('esc.' + k, JSON.stringify(v)); }
    catch(e){ Store.purge(); try { localStorage.setItem('esc.' + k, JSON.stringify(v)); } catch(e2){ if(k === 'trips' && typeof toast === 'function') toast('Mémoire pleine : ton voyage n\'a pas pu être enregistré'); } }
  },
  del(k){ localStorage.removeItem('esc.' + k); },
  /* Plus de place : on oublie les guides les plus anciens (les voyages enregistrés gardent les leurs). */
  purge(){
    /* Les guides des voyages enregistrés, quelle que soit la version de la clé (guide3., guide7.…). */
    const keep = new Set((Store.get('trips', []) || []).flatMap(t => (t.etapes || [{ dest: t.dest }]).map(e => e.dest && e.dest.wv)).filter(Boolean));
    const garde = k => { const m = /^esc\.cache\.guide\d+\.(.+)$/.exec(k); return !!m && keep.has(m[1]); };
    const items = [];
    for(let i = 0; i < localStorage.length; i++){
      const k = localStorage.key(i);
      if(k && k.startsWith('esc.cache.') && !garde(k)){
        let at = 0; try { at = JSON.parse(localStorage.getItem(k)).at || 0; } catch(e){}
        items.push([k, at]);
      }
    }
    items.sort((a, b) => a[1] - b[1]);
    items.slice(0, Math.max(3, Math.ceil(items.length / 2))).forEach(([k]) => localStorage.removeItem(k));
  }
};

/* Mémoire : garde une réponse pendant `ttl` heures, et la ressort hors ligne même périmée. */
/* o.frais : une réponse incomplète déjà gardée n'est pas reprise, on redemande (nouvel essai après une panne). */
async function cached(key, ttlH, fn, o){
  const c = Store.get('cache.' + key);
  if(c && Date.now() - c.at < (c.court ? 1 : ttlH) * 3600e3 && !(c.court && o && o.frais)){
    /* Une liste gardée perd sa marque « incomplète » à l'enregistrement (JSON) : on la remet. */
    if(c.court && c.v && typeof c.v === 'object' && !c.v._partiel) c.v._partiel = true;
    return c.v;
  }
  try {
    const v = await fn();
    /* Réponse incomplète (un serveur n'a pas répondu) : gardée 1 h seulement, puis on retente. */
    if(v != null) Store.set('cache.' + key, { at: Date.now(), v, court: !!(v && v._partiel) });
    return v;
  } catch(e){
    if(c) return c.v;
    throw e;
  }
}

/* Geoapify : les mêmes données OpenStreetMap, servies par un serveur professionnel rapide (clé gratuite,
   3 000 crédits par jour, 5 requêtes par seconde au plus). Les serveurs Overpass gratuits restent le secours. */
function cleGeo(){
  try {
    if(typeof window !== 'undefined' && window.Android && Android.geoapify) return Android.geoapify() || '';
    if(typeof process !== 'undefined' && process.env) return process.env.GEOAPIFY || '';
  } catch(e){}
  return '';
}
const GEO_TYPES = [['catering.fast_food', 'fast_food'], ['catering.ice_cream', 'ice_cream'], ['catering.restaurant', 'restaurant'], ['catering.cafe', 'cafe'], ['catering.bar', 'bar'], ['catering.pub', 'pub'], ['catering.biergarten', 'pub']];
const GEO_SHOPS = [['commercial.food_and_drink.bakery', 'bakery'], ['commercial.food_and_drink.deli', 'deli'], ['commercial.food_and_drink.fruit_and_vegetable', 'greengrocer'], ['commercial.supermarket', 'supermarket'], ['commercial.convenience', 'convenience']];
async function geoapify(points, rayon, cats, limite){
  const cle = cleGeo();
  if(!cle) throw new Error('sans clé');
  const out = [], vus = new Set();
  let ok = 0;
  for(let i = 0; i < points.length; i += 5){
    if(i) await new Promise(r => setTimeout(r, 1100));
    const lot = await Promise.allSettled(points.slice(i, i + 5).map(p => getJSON('https://api.geoapify.com/v2/places?categories=' + cats + '&filter=circle:' + p.lon + ',' + p.lat + ',' + rayon + '&bias=proximity:' + p.lon + ',' + p.lat + '&limit=' + limite + '&lang=fr&apiKey=' + encodeURIComponent(cle), 15000)));
    lot.forEach(r => {
      if(r.status !== 'fulfilled' || !r.value || !r.value.features) return;
      ok++;
      r.value.features.forEach(f => {
        const q = f.properties || {}, g = (q.datasource && q.datasource.raw) || {}, c = q.categories || [];
        if(!q.name || vus.has(q.place_id)) return;
        vus.add(q.place_id);
        const am = g.amenity || (GEO_TYPES.find(([k]) => c.includes(k)) || [])[1];
        const sh = am ? null : g.shop || (GEO_SHOPS.find(([k]) => c.includes(k)) || [])[1];
        if(!am && !sh) return;
        /* Un nom tout en chiffres (« 365 ») arrive comme un nombre : on le garde en texte. */
        out.push(Object.assign({ amenity: am || undefined, shop: sh || undefined, cuisine: String(g.cuisine || (q.catering && q.catering.cuisine) || '').replace(/_/g, ' ').replace(/;/g, ', '),
          desc: g.description || '', horaire: g.opening_hours || q.opening_hours || '', tel: g.phone || g['contact:phone'] || '', url: g.website || g['contact:website'] || q.website || '',
          adresse: [q.housenumber, q.street].filter(Boolean).join(' '), lat: q.lat, lon: q.lon,
          terrasse: g.outdoor_seating === 'yes', vege: /yes|only/.test(g['diet:vegetarian'] || ''), emporter: g.takeaway === 'yes' }, ficheResto(String(q.name), g, q.name_international, q.brand)));
      });
    });
  }
  if(!ok) throw new Error('geoapify');
  /* Certains points sans réponse : le résultat est incomplet. */
  if(ok < points.length) out._partiel = true;
  return out;
}

async function getJSON(url, timeout = 20000, essai = 0){
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  let j;
  try {
    const wm = /^https:\/\/[a-z.]*(wikipedia|wikivoyage|wikidata|wikimedia)\.org\//.test(url);
    const r = await fetch(url, wm ? { signal: ctl.signal, headers: { 'Api-User-Agent': 'EscaleApp/1.1 (application de voyage Android)' } } : { signal: ctl.signal });
    if(r.status === 429 || r.status === 503) j = { error: { code: 'busy-' + r.status } };
    else if(!r.ok) throw new Error('HTTP ' + r.status + ' ' + url.split('?')[0]);
    else j = await r.json();
  } finally { clearTimeout(t); }
  /* Wikipédia / Wikivoyage répondent « 200 » même quand ils sont surchargés : on le traite comme une erreur
     (sinon une réponse vide serait gardée en cache pendant des jours). Serveur occupé : on réessaie un peu plus tard. */
  if(j && j.error && j.error.code){
    if(essai < 2 && /busy|ratelimit|maxlag|toomany/i.test(j.error.code)){
      await new Promise(ok => setTimeout(ok, 1500 * (essai + 1)));
      return getJSON(url, timeout, essai + 1);
    }
    throw new Error('API ' + j.error.code + ' ' + url.split('?')[0]);
  }
  return j;
}

const WV = 'https://fr.wikivoyage.org/w/api.php?format=json&formatversion=2&origin=*&';
const WP = 'https://fr.wikipedia.org/w/api.php?format=json&formatversion=2&origin=*&';

function distKm(a, b, c, d){
  const R = 6371, r = Math.PI / 180;
  const x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/* Lien direct vers une photo de Wikimedia Commons, à la bonne taille. */
function commons(file, w = 600){ return file ? 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(file.replace(/ /g, '_')) + '?width=' + w : null; }

/* Mémorisé : les mêmes noms sont comparés des milliers de fois pendant le rendu du programme. */
const NORM = new Map();
function norm(s){ s = s || ''; let r = NORM.get(s); if(r === undefined){ r = s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); if(NORM.size > 20000) NORM.clear(); NORM.set(s, r); } return r; }

/* Noms lisibles pour un Français. Un restaurant écrit dans un autre alphabet (grec, cyrillique, coréen, arabe…)
   prend le nom en lettres latines que donne OpenStreetMap (name:fr, name:en, int_name, name:xx-Latn) ;
   sinon une transcription lettre à lettre quand l'alphabet s'y prête (grec, cyrillique, géorgien, coréen).
   Le nom d'origine reste dans nomLocal (à montrer sur place) ; un nom qu'on ne sait pas lire est marqué illisible. */
const NON_LATIN = /[^\P{L}\p{Script=Latin}]/u;
const TRANSLIT = (() => {
  const t = {}, add = (lettres, sons) => [...lettres].forEach((c, i) => { t[c] = sons[i]; });
  add('αβγδεζηθικλμνξοπρσςτυφχψω', ['a', 'v', 'g', 'd', 'e', 'z', 'i', 'th', 'i', 'k', 'l', 'm', 'n', 'x', 'o', 'p', 'r', 's', 's', 't', 'y', 'f', 'ch', 'ps', 'o']);
  add('абвгдеёжзийклмнопрстуфхцчшщъыьэюяђјљњћџіїєґѓќѕў', ['a', 'b', 'v', 'g', 'd', 'e', 'yo', 'zh', 'z', 'i', 'y', 'k', 'l', 'm', 'n', 'o', 'p', 'r', 's', 't', 'u', 'f', 'kh', 'ts', 'ch', 'sh', 'shch', '', 'y', '', 'e', 'yu', 'ya', 'đ', 'j', 'lj', 'nj', 'ć', 'dž', 'i', 'yi', 'ye', 'g', 'gj', 'kj', 'dz', 'w']);
  add('აბგდევზთიკლმნოპჟრსტუფქღყშჩცძწჭხჯჰ', ['a', 'b', 'g', 'd', 'e', 'v', 'z', 't', 'i', 'k', 'l', 'm', 'n', 'o', 'p', 'zh', 'r', 's', 't', 'u', 'p', 'k', 'gh', 'q', 'sh', 'ch', 'ts', 'dz', 'ts', 'ch', 'kh', 'j', 'h']);
  return t;
})();
const HANGUL = {
  L: ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'],
  V: ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'],
  T: ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'l', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't']
};
function translitere(s){
  let r = String(s || '')
    /* Grec : accents retirés, « ου » se lit « ou ». */
    .replace(/[Ͱ-Ͽἀ-῿]/g, c => c.normalize('NFD').replace(/[̀-ͯ͂-ͅ]/g, ''))
    .replace(/ου/g, 'ou').replace(/Ου/g, 'Ou').replace(/ΟΥ/g, 'OU')
    .replace(/([A-Za-z0-9])(?=[가-힣])|([가-힣])(?=[A-Za-z0-9])/g, '$1$2 ')
    .replace(/[가-힣]+/g, m => [...m].map(c => { const k = c.charCodeAt(0) - 0xAC00; return HANGUL.L[Math.floor(k / 588)] + HANGUL.V[Math.floor(k % 588 / 28)] + HANGUL.T[k % 28]; }).join(''));
  /* Une majuscule donne « Ps » en début de mot (« Ψάρι » → « Psari »), mais « PS » au milieu d'un mot écrit tout en majuscules. */
  const lettres = [...r], maj = c => !!c && c !== c.toLowerCase();
  r = lettres.map((c, i) => { const b = c.toLowerCase(), v = TRANSLIT[b]; if(v == null) return c; if(c === b || !v) return v;
    return maj(lettres[i - 1]) || maj(lettres[i + 1]) ? v.toUpperCase() : v[0].toUpperCase() + v.slice(1); }).join('');
  /* Chaque mot commence par une majuscule (« taverna vrachos » → « Taverna Vrachos »). */
  r = r.replace(/(^|[\s(«"'-])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase());
  return NON_LATIN.test(r) ? null : r.replace(/\s+/g, ' ').trim();
}
function nomLisible(brut, tags, intl){
  const n = String(brut == null ? '' : brut).trim();
  if(!NON_LATIN.test(n)) return { nom: n };
  const g = tags || {}, i = intl || {};
  const alts = [i.fr, g['name:fr'], i.en, g['name:en'], g.int_name, g['name:latin'], g['alt_name:en']]
    .concat(Object.keys(g).filter(k => /^name:[a-z]{2,3}-Latn$/i.test(k)).map(k => g[k]));
  const alt = alts.find(a => a && !NON_LATIN.test(String(a)) && /\p{L}/u.test(String(a)));
  if(alt) return { nom: String(alt).trim(), nomLocal: n };
  const t = translitere(n);
  return t && /\p{L}/u.test(t) ? { nom: t, nomLocal: n } : { nom: n, illisible: true };
}
/* Enseignes déjà vues avec une marque dans OpenStreetMap (tag brand), retenues d'une ville à l'autre : la même
   enseigne sans tag ailleurs reste reconnue comme une chaîne. */
const Marques = {
  _s: null,
  tout(){ if(!Marques._s) Marques._s = new Set(Store.get('marques', []) || []); return Marques._s; },
  noter(noms){
    const s = Marques.tout(); let n = 0;
    noms.forEach(x => { const k = norm(x); if(k.length >= 3 && !s.has(k)){ s.add(k); n++; } });
    if(n) Store.set('marques', [...s].slice(-3000));
  },
  connue(nom){ const k = norm(nom); return k.length >= 3 && Marques.tout().has(k); }
};
/* Ce qu'on garde d'un restaurant OpenStreetMap (Geoapify ou Overpass) : nom lisible, marque, accès réservé. */
function ficheResto(nom, g, intl, brand){
  const f = nomLisible(nom, g, intl), marque = g.brand || brand || '';
  const chaine = !!(marque || g['brand:wikidata'] || g['brand:wikipedia']);
  if(chaine) Marques.noter([marque, nom, f.nom].filter(Boolean));
  const o = { nom: f.nom, chaine };
  if(f.nomLocal) o.nomLocal = f.nomLocal;
  if(f.illisible) o.illisible = true;
  if(/^(private|customers|members|no)$/.test(g.access || '')) o.prive = true;
  return o;
}

/* Description Wikipédia d'une localité ou d'un quartier (pas un lieu à visiter). */
const LIEU_LOC = /^(ville|village|localit[ée]|commune|hameau|bourg|quartier|frazione|town|city|municipality|human settlement|neighbou?rhood|district|settlement)\b/i;

/* Nature d'un lieu, en clair : « 🏝️ Île », « 🏘️ Ville · sur l'île de Capri ». */
function typeLieu(r){
  const c = r.code || '', p = r.pop || 0;
  /* Population inconnue (0) mais lieu connu dans le monde entier (r.sl : langues de Wikipédia) : pas un « village ». */
  /* PCLD / PCLF : territoire rattaché à un autre pays (La Réunion, la Polynésie française) ; PCLH : pays disparu. */
  let t = /^ISL/.test(c) ? '🏝️ Île' : c === 'PPLC' ? '🏛️ Capitale' : /^PCL[DF]/.test(c) ? '🗺️ Territoire' : /^PCL/.test(c) ? '🗺️ Pays' :/^ADM|^RGN/.test(c) ? '🗺️ Région' : /^PPL/.test(c) ? (p >= 100000 ? '🏙️ Grande ville' : p >= 5000 || /^PPLA[12]?$/.test(c) || (!p && r.sl >= 30) ? '🏘️ Ville' : '🏡 Village') : /^(PRK|RES)/.test(c) ? '🌿 Parc naturel' : /^(BCH|BAY|CAPE|LK|MT)/.test(c) ? '🌊 Site naturel' : '';
  if(r.surIle) t += " · sur l'île de " + r.surIle;
  return t;
}
/* Photos à écarter : cartes, plans de métro, logos, drapeaux, vues satellite.
   Mots courts entourés de séparateurs : « lage » seul attraperait « village », « relief » seul les bas-reliefs. */
const MAUVAISE_PHOTO = /map|carte|plan[_ .-]|metro|m%C3%A9tro|subway|rail|transit|locator|location|logo|flag|drapeau|blason|coat[_ ]of[_ ]arms|wappen|\.svg|diagram|schema|sch%C3%A9ma|montage|montagem|collage|mosaic|composite|satellite|landsat|sentinel-?2|[_ .-]ISS\d|[_ ./-]nasa[_ .-]|topograph|relief[_ .-]map|orthophoto|karte[_ .-]|lageplan|_in_[^/]*\.(png|gif)/i;
/* (« Corfou_in_Greece.png », « X_in_Europe.png » : une image dessinée « tel lieu dans tel pays » est une carte de situation.) */
const photoOk = u => !!u && !MAUVAISE_PHOTO.test(u);

/* Auteur et licence d'une photo de Wikimedia (obligatoire pour les licences CC BY et CC BY-SA). */
function fichierPhoto(u){
  if(!u) return null;
  let m = u.match(/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/[^/]+\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?#]+)/);
  if(m) return decodeURIComponent(m[1]);
  m = u.match(/Special:FilePath\/([^?#]+)/);
  return m ? decodeURIComponent(m[1]).replace(/_/g, ' ') : null;
}
const CREDITS = {};
function creditPhoto(u){
  const f = fichierPhoto(u);
  if(!f) return Promise.resolve(null);
  if(CREDITS[f]) return CREDITS[f];
  return CREDITS[f] = cached('credit.' + f, 24 * 60, async () => {
    const wiki = /(?:upload|thumb)\.wikimedia\.org\/wikipedia\/(fr|en)\//.exec(u);
    const base = wiki ? `https://${wiki[1]}.wikipedia.org` : 'https://commons.wikimedia.org';
    const j = await getJSON(base + '/w/api.php?action=query&format=json&formatversion=2&origin=*&prop=imageinfo&iiprop=extmetadata&iiextmetadatafilter=Artist|LicenseShortName|LicenseUrl&titles=' + encodeURIComponent('File:' + f), 12000);
    const p = j.query && j.query.pages && j.query.pages[0], m = p && p.imageinfo && p.imageinfo[0] && p.imageinfo[0].extmetadata;
    if(!m) return { fichier: f, page: base + '/wiki/File:' + encodeURIComponent(f.replace(/ /g, '_')) };
    const txt = h => (h || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#039;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
    return { auteur: txt(m.Artist && m.Artist.value).slice(0, 60), licence: txt(m.LicenseShortName && m.LicenseShortName.value), page: base + '/wiki/File:' + encodeURIComponent(f.replace(/ /g, '_')) };
  }).catch(() => null);
}

/* Lieux du même continent que le téléphone (d'après son fuseau horaire, « Europe/Paris ») : ils passent devant
   leurs homonymes lointains (Porto avant Porto-Novo pour quelqu'un en Europe). */
function continentDe(tz){ return tz && /^[A-Za-z]+\//.test(tz) ? tz.split('/')[0] : ''; }
function continentChezSoi(){ try { return continentDe(Intl.DateTimeFormat().resolvedOptions().timeZone); } catch(e){ return ''; } }
/* Codes GeoNames qui ne sont pas des destinations : aéroports, gares, hôtels, écoles, parcs aquatiques, karting,
   centres commerciaux, stades, zoos, restaurants, bâtiments, lieux de culte, musées, quartiers détruits… */
const CODES_HORS = /^(AIR|RSTN|RSTP|BUSTN|HTL|PRT|MT$|SCH|HSP|PPLX|PPLH|PPLQ|PPLW|AMUS|MALL|STDM|ZOO|REST|BLDG|CMP|RECG|RECR|SPA|THTR|MUS$|CH$|CTRS|OBPT|MKT|CSNO|GDN|TMB|UNIV|LIBR|PO$|BANK|PS$|FY$)/;
/* Nom du pays en français à partir de son code (Open-Meteo le laisse vide pour les îles Féroé). */
function nomPays(cc){
  if(!cc) return '';
  if(typeof PAYS !== 'undefined' && PAYS[cc] && PAYS[cc].n) return PAYS[cc].n;
  try { return new Intl.DisplayNames(['fr'], { type: 'region' }).of(cc) || ''; } catch(e){ return ''; }
}
/* Nature d'un lieu d'après sa description (« île grecque », « région d'Italie », « ancienne cité nabatéenne ») :
   c'est le premier mot qui parle qui décide (« municipalité et capitale de la province… » = une ville). */
const NATURES = [
  ['pays', /(^| )(pays(?! historique)|etat (insulaire|souverain|enclave|federal|transcontinental|sans littoral|d europe|d asie|d afrique|d amerique|d oceanie)|royaume|republique|principaute|emirat|sultanat)( |$)/, '🗺️ Pays', 'PCLI'],
  ['ile', /(^| )(ile|iles|archipel|atoll|ilot)( |$)/, '🏝️ Île', 'ISL'],
  ['site', /(^| )(site archeologique|cite antique|ancienne cite|ancienne ville|ville antique|ruines|vestiges|necropole|temple|sanctuaire|abbaye|monastere|chateau|forteresse|citadelle|monument|site historique|site du patrimoine)( |$)/, '🏛️ Site', 'SITE'],
  ['parc', /(^| )(parc national|parc naturel|reserve naturelle|reserve de biosphere|aire protegee|geoparc)( |$)/, '🌿 Parc naturel', 'PRK'],
  ['nature', /(^| )(lac|massif|montagne|mont|cote|baie|golfe|gorges?|vallee|peninsule|presqu ile|chaine|glacier|cascade|chutes|canyon|desert|fjord|volcan|plage|littoral|delta|lagune|foret)( |$)/, '🌊 Site naturel', 'NAT'],
  ['region', /(^| )(region|province|departement|comte|district|canton|land|etat federe|communaute autonome|territoire|collectivite|subdivision|oblast|prefecture|gouvernorat|voivodie|pays historique|vallee|etat|paroisse|deme|peripherie|municipalite regionale)( |$)/, '🗺️ Région', 'RGN'],
  ['quartier', /(^| )(quartier|arrondissement|faubourg|vieille ville|centre historique)( |$)/, '🏘️ Quartier', 'PPL'],
  ['capitale', /(^| )capitale( |$)/, '🏛️ Capitale', 'PPLC'],
  ['village', /(^| )(village|hameau|frazione|localite)( |$)/, '🏡 Village', 'PPL'],
  ['ville', /(^| )(ville|commune|municipalite|cite|metropole|bourg|agglomeration|chef lieu|freguesia|town|city|municipality|station balneaire|station de ski|station de sports d hiver|station thermale|port)( |$)/, '🏘️ Ville', 'PPL']
];
function natureDe(desc){
  const d = norm(desc);
  let best = null, i0 = Infinity;
  for(const x of NATURES){ const m = x[1].exec(d); if(m && m.index < i0){ i0 = m.index; best = x; } }
  return best;
}
/* Trop vaste ou pas un lieu où aller passer la journée : un océan, une mer, un continent, un ensemble de territoires,
   une division administrative (« kabupaten d'Indonésie », « océan de la Terre »). On regarde le premier mot qui dit
   ce que c'est : « village au bord de la mer » reste un village. */
const VASTE = /(^| )(ocean|mer|continent|territoires|kabupaten|regence|province|departement|division administrative|subdivision|pays)( |$)/;
function tropVaste(desc){
  const d = norm(desc || '');
  if(!d) return false;
  const m = VASTE.exec(d);
  if(!m) return false;
  const n = natureDe(desc), iN = n ? n[1].exec(d).index : Infinity;
  return m.index <= iN;
}
/* Fiches Wikidata qui ne sont pas des destinations, même avec une page de guide. */
const NON_DEST = /^(aeroport|gare|station (de |du |d )?(metro|tramway|tram|bus|train)|station ferroviaire|ligne|itineraire|stade|club|equipe|entreprise|universite|film|album|chanson|groupe|nom de famille|prenom|page d homonymie|page de liste|liste|personnage|parti|langue|dialecte|peuple|ethnie|cuisine|jeux|competition|evenement|edition|festival|bataille|guerre|civilisation|periode|epoque|religion|organisation|course|championnat|tournoi)( |$)/;
/* Pages de Wikivoyage qui ne sont pas le guide d'un lieu : thèmes (Plan.PAGE_THEME : « Gastronomie de… », « Itinéraire… »)
   et pages d'une division administrative qui porte le nom d'une ville (« Agrigente (province) »). */
const PAGE_ADMIN = /\((province|r[ée]gion|d[ée]partement|comt[ée]|district|canton|m[ée]tropole|pays|[ée]tat|municipalit[ée]|r[ée]gion m[ée]tropolitaine|gouvernorat|pr[ée]fecture|oblast)\)\s*$/i;
/* Wikivoyage dans toutes ses langues : un lieu qui y a une page est une destination de voyage. */
const WIKIVOYAGES = 'en de fr it es nl pt pl ru zh he fa sv vi uk ja el fi ro tr eo bn hi ps shn'.split(' ').map(l => l + 'wikivoyage');
const WDQ = 'https://www.wikidata.org/w/api.php?format=json&formatversion=2&origin=*&';
const WDE = 'https://www.wikidata.org/w/api.php?format=json&origin=*&';
const MEMO_WD = new Map(), MEMO_PAYS = new Map();
const Api = {
  /* ---------- Lieux ---------- */
  /* Recherche d'une destination. ctx.pres = étapes déjà prévues du voyage ({lat, lon, cc}) : à nom égal,
     le lieu proche du reste du voyage passe devant (Lagos au Portugal après Coimbra et Évora).
     Sources : Open-Meteo (annuaire des lieux habités), Wikidata (toutes les langues, notoriété, régions, îles, pays,
     sites), Geoapify (fautes de frappe), Wikipédia en dernier recours. */
  async chercher(q, ctx){
    if(!q || q.trim().length < 2) return [];
    q = q.trim();
    const n = norm(q);
    /* Wikidata en même temps qu'Open-Meteo : aucune attente en plus. Panne de Wikidata = recherche comme avant. */
    const pWd = n.length >= 3 ? Api.lieuxWikidata(q).catch(() => []) : Promise.resolve([]);
    let j, errOm = null;
    try { j = await getJSON('https://geocoding-api.open-meteo.com/v1/search?count=15&language=fr&format=json&name=' + encodeURIComponent(q), 10000); }
    catch(e){ errOm = e; j = {}; }
    const brut = j.results || [];
    /* Un code vide n'est gardé que si la source n'en donne aucun. */
    const avecCode = brut.some(r => r.feature_code);
    const res = brut.filter(r => r.feature_code ? !CODES_HORS.test(r.feature_code) : !avecCode).map(r => {
      const cc = (r.country_code || '').toUpperCase();
      return { name: r.name, cc, country: r.country || nomPays(cc), region: r.admin1 || '', lat: r.latitude, lon: r.longitude, tz: r.timezone, pop: r.population || 0, code: r.feature_code || '' };
    });
    const rang = new Map(res.map((r, i) => [r, Math.max(0, 10 - i)]));

    /* Noms du lieu dans toutes les langues (Corfu = Corfou, Cusco = Cuzco, Den Haag = La Haye, île Maurice = Maurice). */
    const mot = new RegExp('(^|[^a-z])' + n.replace(/[^a-z0-9 ]/g, '') + '([^a-z]|$)');
    const nomsDe = r => r.noms || [norm(r.name)];
    const partiel = x => mot.test(x) ? 28 : x.includes(n) ? 10 : 0;
    const nomOk = r => nomsDe(r).includes(n) ? 60 : (r.nomsP || nomsDe(r)).reduce((b, x) => Math.max(b, partiel(x)), 0);

    /* Wikidata : on rattache chaque fiche au lieu d'Open-Meteo qui lui correspond (même nom ou même endroit),
       en préférant la même nature (l'île avec l'île, la ville avec la ville). Les autres fiches qui ont une page
       dans un guide Wikivoyage (= de vraies destinations : régions, îles, pays, sites) sont ajoutées. */
    const wd = await pWd;
    if(errOm && !wd.length) throw errOm;
    const vaste = c => /^(ADM|RGN|PCL|ISL)/.test(c || '');
    /* Les fiches les plus connues choisissent d'abord (la ville de Cuzco avant la petite subdivision au même endroit). */
    const prisW = new Set(), prisR = new Set();
    [...wd].sort((a, b) => b.sl - a.sl).forEach(w => {
      let best = null, bestP = Infinity, bestNom = false;
      res.forEach(r => {
        if(prisR.has(r)) return;
        const d = distKm(w.lat, w.lon, r.lat, r.lon);
        const memeNom = w.noms.includes(norm(r.name));
        const large = ['pays', 'region', 'ile'].includes(w.nature) && vaste(r.code);
        if(!(d < 3 || (memeNom && (d < 30 || (large && d < 150))))) return;
        const memeNature = (w.nature === 'ile') === /^ISL/.test(r.code);
        const p = d + (memeNature ? 0 : 50) + (memeNom ? 0 : 20);
        if(p < bestP){ bestP = p; best = r; bestNom = memeNom; }
      });
      if(!best) return;
      prisW.add(w); prisR.add(best);
      Object.assign(best, { sl: w.sl, nwv: w.nwv, qid: w.qid, pageWv: w.wv || undefined, noms: [...new Set(nomsDe(best).concat(w.noms))], nomsP: [...new Set([norm(best.name)].concat(w.nomsP))] });
      /* Même lieu, nom étranger dans l'annuaire (« Zanzibar Archipelago ») : le nom français de Wikidata. */
      if(bestNom && w.nomFr && norm(w.nomFr) !== norm(best.name) && w.nomsP.includes(norm(best.name))) best.name = w.nomFr;
    });
    /* Fiche qui double un lieu déjà proposé (« Paphos Municipality » à côté de Paphos) : un nom qui contient
       l'autre, au même endroit. Les zones (île, région, pays) ne sont pas des doublons de leur ville. */
    const mots = s => new RegExp('(^| )' + s.replace(/[^a-z0-9 ]/g, '') + '( |$)');
    const doublon = (w, x) => !['ile', 'region', 'pays', 'parc', 'nature'].includes(w.nature) && !/^(ISL|ADM|RGN|PCL)/.test(x.code || '')
      && !['ile', 'region', 'pays'].includes(x.nature) && distKm(x.lat, x.lon, w.lat, w.lon) < 5 && nomsDe(x).some(a => a.length >= 3 && w.nomsP.some(b => mots(a).test(b) || mots(b).test(a)));
    /* Une même île vue par plusieurs fiches (Saint-Martin : l'île, la partie française, la partie néerlandaise) : une seule ligne. */
    const ajout = [];
    [...wd].sort((a, b) => b.sl + 4 * b.nwv - a.sl - 4 * a.nwv).forEach(w => {
      /* Une vraie destination : une page de guide, une nature de lieu reconnue (ville, île, région, site…). */
      if(prisW.has(w) || w.nwv < 1 || !w.nat || !nomOk(w)) return;
      if(ajout.concat(res).some(x => (distKm(x.lat, x.lon, w.lat, w.lon) < 15 && nomsDe(x).includes(norm(w.name))) || doublon(w, x))) return;
      ajout.push(w);
    });
    const ajoutes = new Set();
    ajout.forEach(w => {
      const N = w.nat;
      const r = { name: w.name, cc: '', country: '', region: '', lat: w.lat, lon: w.lon, tz: null, pop: 0, code: N ? N[3] : '',
        sl: w.sl, nwv: w.nwv, qid: w.qid, pageWv: w.wv || undefined, nature: w.nature || undefined, noms: w.noms, nomsP: w.nomsP, type: N ? N[2] : '', ile: w.ile };
      res.push(r); rang.set(r, 0); ajoutes.add(r);
    });

    /* Nom exact : bonus plein pour un lieu qui compte, moitié pour un hameau (Cusco au Pérou, 0 habitant). */
    const petit = r => r.sl != null ? r.sl < 15 && r.pop < 1000 && !r.nwv
      : !(r.pop >= 1000 || r.code === 'PPLC' || /^PPLA2?$/.test(r.code) || (/^ISL/.test(r.code) && r.pop > 1000) || /^(ADM|RGN|PCL)/.test(r.code));
    const nomPts = r => { const b = nomOk(r); return b === 60 && petit(r) ? 30 : b; };
    /* Sans Wikidata : un lieu peuplé qu'Open-Meteo met en tête sous un autre nom (Valletta = La Valette, Cusco = Cuzco)
       compte presque comme le bon nom. */
    const autreNom = r => r.sl != null ? 0 : r.code === 'PPLC' ? 35 : rang.get(r) >= 8 && (r.pop >= 20000 || (/^ISL/.test(r.code) && r.pop > 1000)) ? 45 : 0;
    /* Notoriété : nombre de langues de Wikipédia et de guides Wikivoyage qui en parlent ; sinon la population. */
    const noto = r => r.sl != null
      ? 10 * Math.log2(r.sl + 1) + 4 * Math.min(r.nwv || 0, 8) + (r.code === 'PPLC' ? 20 : 0)
      : Math.log10(r.pop + 1) * 6 + (/^ISL/.test(r.code) ? (r.pop > 1000 ? 30 : 4) : 0) + (r.code === 'PPLC' ? 20 : /^PPLA[12]?$/.test(r.code) ? 8 : 0);
    /* Voyage en plusieurs étapes : un lieu proche des autres étapes passe devant ses homonymes lointains. */
    const pres = ((ctx && ctx.pres) || []).filter(p => p && p.lat != null && p.lon != null);
    const proche = r => {
      if(!pres.length) return 0;
      const d = Math.min(...pres.map(p => distKm(p.lat, p.lon, r.lat, r.lon)));
      return (d < 400 ? 45 : d < 1000 ? 20 : 0) + (r.cc && pres.some(p => p.cc === r.cc) ? 10 : 0);
    };
    const chezSoi = continentChezSoi();
    const score0 = r => rang.get(r) + (nomPts(r) || autreNom(r)) + noto(r) + (chezSoi && continentDe(r.tz) === chezSoi ? 12 : 0) + (r.geo || 0) + proche(r);
    /* Une zone (île, archipel, région, pays) et une vraie ville du même nom à l'intérieur (Zanzibar, Corfou, Luxembourg) :
       la ville passe devant, c'est là qu'on dort et qu'on trouve à manger ; la zone reste proposée juste après. */
    const zone = r => /^(ISL|ADM|RGN|PCL)/.test(r.code || '') || ['ile', 'region', 'pays'].includes(r.nature);
    const vraiNom = r => (r.nomsP || nomsDe(r)).includes(n);
    const villeDe = z => res.find(v => v !== z && /^PPL/.test(v.code || '') && !zone(v) && vraiNom(v) && !petit(v)
      && (v.pop >= 5000 || v.sl >= 30 || /^PPL(C|A[12]?)$/.test(v.code)) && distKm(v.lat, v.lon, z.lat, z.lon) < 150);
    const scoreZ = r => {
      const s = score0(r);
      if(!zone(r) || nomOk(r) < 28) return s;
      const v = villeDe(r);
      return v ? Math.min(s, score0(v) - 1) : s;
    };
    /* Une fiche Wikidata ajoutée qui ne porte le nom tapé qu'en partie ou comme surnom (Munich : « Monaco di Baviera »,
       surnom « Monaco ») ne passe pas devant un lieu connu dont c'est le vrai nom (Monaco). */
    const exacts = res.filter(r => vraiNom(r) && !petit(r) && (r.pop >= 5000 || r.sl >= 30 || r.code === 'PPLC'));
    const score = r => {
      const s = scoreZ(r);
      return ajoutes.has(r) && !vraiNom(r) && exacts.length ? Math.min(s, Math.max(...exacts.map(scoreZ)) - 1) : s;
    };

    /* Résultats faibles (une faute de frappe : « Lisbone », « Marakech ») : Geoapify corrige l'orthographe.
       Pas de lieu connu portant exactement ce nom (« Roma », « Lisboa », « Venice », « Lisbone ») :
       Geoapify reconnaît les noms étrangers et les fautes, et dit quel lieu est le plus connu. */
    const sur = res.some(r => nomOk(r) === 60 && (r.pop >= 100000 || r.code === 'PPLC' || (/^ISL/.test(r.code) && r.pop > 1000) || (r.nwv >= 5 && r.sl >= 50)));
    if(!sur && n.length >= 4 && cleGeo()){
      try {
        const g = await getJSON('https://api.geoapify.com/v1/geocode/search?type=city&lang=fr&limit=3&text=' + encodeURIComponent(q) + '&apiKey=' + encodeURIComponent(cleGeo()), 8000);
        for(const f of g.features || []){
          const p = f.properties || {}, nom = p.city || p.name, imp = (p.rank && p.rank.importance) || 0;
          if(!nom) continue;
          const bonus = imp >= 0.65 ? Math.round(imp * 150) : 0;
          const cc = (p.country_code || '').toUpperCase();
          const deja = res.find(r => (r.cc === cc || !r.cc) && distKm(r.lat, r.lon, p.lat, p.lon) < 20);
          if(deja){ deja.geo = Math.max(deja.geo || 0, bonus); continue; }
          /* Population inconnue : jamais « village » pour une ville que Geoapify dit connue (La Haye). */
          const r = { name: nom, cc, country: p.country || nomPays(cc), region: p.state || '', lat: p.lat, lon: p.lon, tz: null, pop: 0, code: 'PPL', geo: bonus, type: bonus ? '🏙️ Grande ville' : '🏘️ Ville' };
          res.push(r); rang.set(r, 0);
        }
      } catch(e){}
    }
    /* Rien de solide (ni nom exact d'un lieu qui compte, ni lieu connu reconnu par Geoapify ou Wikidata) :
       Wikipédia en renfort, même quand la liste n'est pas vide. */
    if(!sur && n.length >= 4 && !res.some(r => (nomOk(r) === 60 && !petit(r)) || r.geo || (r.sl >= 30 && nomOk(r) >= 10))){
      try {
        const w = (await Api.chercherWiki(q))[0];
        if(w && !res.some(r => distKm(r.lat, r.lon, w.lat, w.lon) < 15)){
          const ok = nomOk(w);
          w.geo = ok >= 28 ? 70 : 0;
          res.push(w); rang.set(w, 0);
        }
      } catch(e){}
    }
    if(!res.length) return Api.chercherWiki(q);

    /* Pays des fiches Wikidata ajoutées (les mieux placées seulement), par leur position. */
    const sansPays = res.filter(r => !r.cc).sort((a, b) => score(b) - score(a)).slice(0, 5);
    await Promise.all(sansPays.map(r => Api.paysDe(r.lat, r.lon).then(o => {
      if(!o || !o.cc) return;
      r.cc = o.cc; r.country = nomPays(o.cc) || o.country;
      /* Un pays ou un territoire n'a pas de « région » : celle du point central (Moka pour Maurice) serait fausse. */
      if(!r.region && o.region && norm(o.region) !== norm(r.name) && !/^PCL/.test(r.code || '') && r.nature !== 'pays') r.region = o.region;
    })));
    res.forEach(r => { if(/^PCL/.test(r.code || '') || r.nature === 'pays') r.region = ''; });

    res.forEach(r => {
      if(r.type){ if(r.ile == null) r.ile = /^ISL/.test(r.code); return; }
      const ile = res.find(x => x !== r && /^ISL/.test(x.code) && distKm(x.lat, x.lon, r.lat, r.lon) < 12);
      if(ile && /^PPL/.test(r.code)) r.surIle = ile.name;
      r.ile = r.ile || /^ISL/.test(r.code);
      r.type = typeLieu(r);
    });
    /* Doublons : un lieu au même endroit qu'un lieu mieux placé, dont le nom contient l'autre (« Paphos Municipality »). */
    const tries = res.sort((a, b) => score(b) - score(a));
    const out = tries.filter((r, i) => !tries.slice(0, i).some(x => doublon({ nature: zone(r) ? 'region' : r.nature, lat: r.lat, lon: r.lon, nomsP: r.nomsP || nomsDe(r) }, x))).slice(0, 6);
    out.forEach(r => { delete r.noms; delete r.nomsP; });
    return out;
  },

  /* Fiches Wikidata dont un nom (dans une des grandes langues, ou un autre nom connu) commence par le texte tapé :
     position, nombre de langues de Wikipédia (sl), nombre de guides Wikivoyage (nwv), page du guide français. */
  async lieuxWikidata(q){
    const k = norm(q);
    if(MEMO_WD.has(k)) return MEMO_WD.get(k);
    if(MEMO_WD.size > 150) MEMO_WD.clear();
    const p = (async () => {
      const s = await getJSON(WDQ + 'action=query&generator=wbsearch&gwbssearch=' + encodeURIComponent(q) + '&gwbslanguage=fr&gwbslimit=20&prop=coordinates|pageprops&ppprop=wb-sitelinks', 10000);
      const pages = ((s && s.query && s.query.pages) || []).filter(x => /^Q\d+$/.test(x.title || ''));
      if(!pages.length) return [];
      const e = await getJSON(WDE + 'action=wbgetentities&props=labels|aliases|descriptions|sitelinks&languages=fr|en|es|it|de|pt|nl&sitefilter=frwiki|enwiki|' + WIKIVOYAGES.join('|') + '&ids=' + pages.map(x => x.title).join('|'), 10000);
      const ents = (e && e.entities) || {};
      const out = [];
      for(const pg of pages){
        const en = ents[pg.title];
        if(!en || !en.labels) continue;
        const sites = en.sitelinks || {}, lab = en.labels || {}, des = en.descriptions || {};
        /* Nom en français d'abord : le libellé, sinon le titre de l'article de Wikipédia en français. */
        const nomFr = (lab.fr && lab.fr.value) || (sites.frwiki ? String(sites.frwiki.title || '').replace(/\s*\(.*\)$/, '') : '');
        const nom = nomFr || (lab.en || Object.values(lab)[0] || {}).value;
        if(!nom) continue;
        /* Noms principaux (libellés, titres des articles) ; les autres noms (« la Rome française » pour Nîmes) ne comptent
           que s'ils sont exactement le texte tapé. */
        const nomsP = new Set(), noms = new Set();
        Object.values(lab).forEach(l => nomsP.add(norm(l.value)));
        Object.values(sites).forEach(x => nomsP.add(norm(String(x.title || '').replace(/\s*\(.*\)$/, ''))));
        nomsP.forEach(x => noms.add(x));
        Object.values(en.aliases || {}).forEach(a => (a || []).forEach(l => noms.add(norm(l.value))));
        nomsP.delete(''); noms.delete('');
        const desc = (des.fr || des.en || {}).value || '';
        /* Pas une destination : aéroport, gare, stade, entreprise, film… */
        if(NON_DEST.test(norm(desc))) continue;
        const nat = natureDe(desc), c = pg.coordinates && pg.coordinates[0];
        out.push({ qid: pg.title, name: nom, nomFr: nomFr || null, desc, nat, nature: nat ? nat[0] : null, ile: !!nat && (nat[0] === 'ile' || (['pays', 'region'].includes(nat[0]) && /(^| )(ile|iles|insulaire|archipel)( |$)/.test(norm(desc)))),
          sl: +(pg.pageprops && pg.pageprops['wb-sitelinks']) || 0, nwv: Object.keys(sites).filter(x => /wikivoyage$/.test(x)).length,
          wv: sites.frwikivoyage ? sites.frwikivoyage.title : null, wp: sites.frwiki ? sites.frwiki.title : null, wpen: sites.enwiki ? sites.enwiki.title : null,
          lat: c ? c.lat : null, lon: c ? c.lon : null, noms: [...noms], nomsP: [...nomsP] });
      }
      /* Pas de position lisible dans Wikidata (Pétra en a deux) : celle de l'article Wikipédia. */
      for(const [base, champ] of [[WP, 'wp'], [WP.replace('//fr.', '//en.'), 'wpen']]){
        const lot = out.filter(x => x.lat == null && x.nwv && x[champ]);
        if(!lot.length) continue;
        try {
          const g = await getJSON(base + 'action=query&prop=coordinates&colimit=max&redirects=1&titles=' + encodeURIComponent(lot.map(x => x[champ]).join('|')), 10000);
          const qq = (g && g.query) || {}, alias = {}, pos = {};
          (qq.normalized || []).concat(qq.redirects || []).forEach(r => { alias[r.from] = r.to; });
          (qq.pages || []).forEach(x => { if(x.coordinates && x.coordinates[0]) pos[x.title] = x.coordinates[0]; });
          lot.forEach(x => { let t = x[champ]; for(let i = 0; i < 3 && alias[t]; i++) t = alias[t]; if(pos[t]){ x.lat = pos[t].lat; x.lon = pos[t].lon; } });
        } catch(err){}
      }
      return out.filter(x => x.lat != null && x.lon != null);
    })();
    MEMO_WD.set(k, p);
    p.catch(() => MEMO_WD.delete(k));
    return p;
  },

  /* Pays et région d'un point (pour un lieu venu de Wikidata). */
  async paysDe(lat, lon){
    const k = (+lat).toFixed(2) + ',' + (+lon).toFixed(2);
    if(!MEMO_PAYS.has(k)) MEMO_PAYS.set(k, getJSON(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${(+lat).toFixed(2)}&longitude=${(+lon).toFixed(2)}&localityLanguage=fr`, 8000)
      .then(j => ({ cc: String((j && j.countryCode) || '').toUpperCase(), country: (j && j.countryName) || '', region: (j && j.principalSubdivision) || '' }))
      .catch(() => { MEMO_PAYS.delete(k); return null; }));
    return MEMO_PAYS.get(k);
  },

  /* Recherche de secours dans Wikipédia (noms français : Taormine, Cracovie…), le pays par la position. */
  async chercherWiki(q){
    const s = await getJSON(WP + 'action=query&generator=search&gsrlimit=5&gsrsearch=' + encodeURIComponent(q) + '&prop=coordinates|description', 10000);
    const p = ((s.query && s.query.pages) || []).sort((a, b) => a.index - b.index).find(x => x.coordinates && x.coordinates[0]);
    if(!p) return [];
    const c = p.coordinates[0];
    const o = await Api.ouSuisJe(c.lat, c.lon).catch(() => null);
    const name = p.title.replace(/\s*\(.*\)$/, '');
    const nat = natureDe(p.description || '');
    const ile = !!nat && nat[0] === 'ile';
    const cc = o ? String(o.cc || '').toUpperCase() : '';
    const r = { name, cc, country: o ? o.country || nomPays(cc) : '', region: o && norm(o.region) !== norm(name) ? o.region : '', lat: c.lat, lon: c.lon, tz: null, pop: 0, code: nat ? nat[3] : 'PPL', ile, nature: nat ? nat[0] : undefined };
    r.type = nat ? nat[2] : '';
    return [r];
  },

  async ouSuisJe(lat, lon){
    const la = (+lat).toFixed(2), lo = (+lon).toFixed(2);
    try {
      const n = await getJSON(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=fr&lat=${la}&lon=${lo}`, 10000);
      const a = n.address || {};
      const nom = a.city || a.town || a.village || a.municipality || n.name;
      if(nom) return { name: nom, cc: (a.country_code || '').toUpperCase(), country: a.country || '', region: a.state || a.county || '', lat, lon };
    } catch(e){}
    const j = await getJSON(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${(+lat).toFixed(2)}&longitude=${(+lon).toFixed(2)}&localityLanguage=fr`, 10000);
    return { name: j.city || j.locality || j.principalSubdivision, cc: j.countryCode, country: j.countryName, region: j.principalSubdivision || '', lat, lon };
  },

  /* Trouve l'article Wikivoyage qui parle de ce lieu (même nom, tout près). */
  /* o.frais : une réponse lue en partie (gardée 1 h) est redemandée. */
  async pageGuide(name, lat, lon, exclure = [], connue = null, o){
    /* Page déjà connue par la recherche (lien Wikidata du lieu : « Île de Corfou » pour l'île de Corfou) : on la prend. */
    if(connue){
      const p = await cached('wvt.' + connue, 24 * 30, async () => {
        const j = await getJSON(WV + 'action=query&prop=info|pageimages&piprop=thumbnail&pithumbsize=1400&redirects=1&titles=' + encodeURIComponent(connue));
        const x = ((j.query && j.query.pages) || [])[0];
        return x && !x.missing ? { title: x.title, img: x.thumbnail && photoOk(x.thumbnail.source) ? x.thumbnail.source : null } : { title: null };
      }).catch(() => null);
      if(p && p.title) return p;
    }
    /* On écarte la page de la région ou du pays… sauf si elle porte le nom de la ville (Porto, dans le district de Porto). */
    const exclu = new Set(exclure.filter(Boolean).map(norm).filter(x => x !== norm(name)));
    /* wv6 : les pages thématiques et les pages de province ne sont plus prises pour le guide d'un lieu. */
    return cached('wv6.' + norm(name) + '.' + lat.toFixed(1) + '.' + lon.toFixed(1), 24 * 30, async () => {
      const props = 'prop=coordinates|info|pageimages&piprop=thumbnail&pithumbsize=1400&colimit=max&redirects=1';
      const n = norm(name);
      /* Le nom du titre, sans sa précision entre parenthèses… sauf une précision administrative :
         « Agrigente (province) » n'est pas la ville d'Agrigente. */
      const nomDe = title => PAGE_ADMIN.test(title) ? norm(title) : norm(title.replace(/\(.*\)/, ''));
      /* Le nom tapé peut mener à une page d'un autre nom (Zakynthos → Zante) : c'est la même destination. */
      const [s, r] = await Promise.all([
        getJSON(WV + 'action=query&generator=search&gsrlimit=10&gsrsearch=' + encodeURIComponent(name) + '&' + props),
        /* Le nom tel quel et sans accents (« Zákynthos » → « Zakynthos » → « Zante »). */
        getJSON(WV + 'action=query&redirects=1&titles=' + encodeURIComponent([...new Set([name, name.normalize('NFD').replace(/[̀-ͯ]/g, '')])].join('|'))).catch(() => null)]);
      const rq = (r && r.query) || {};
      const cible = ((rq.redirects || [])[0] || {}).to;
      const renvoi = cible && !((rq.pages || []).find(x => x.title === cible) || {}).missing ? cible : null;
      let best = null, bestScore = -1;
      for(const p of (s.query && s.query.pages) || []){
        if(exclu.has(norm(p.title)) || Plan.PAGE_THEME.test(p.title)) continue;
        const t = nomDe(p.title), exact = t === n || p.title === renvoi;
        /* Une page courte n'est gardée que si elle porte exactement ce nom (la ville d'Agrigente, l'île de Zante). */
        if(p.length < (exact ? 1500 : 2500)) continue;
        const c = p.coordinates && p.coordinates[0];
        /* Page sans coordonnées : acceptée seulement si elle porte exactement ce nom. */
        const d = c ? distKm(lat, lon, c.lat, c.lon) : (exact ? 30 : 999);
        if(d > (p.title === renvoi ? 150 : 60)) continue;
        /* Une page d'un autre nom (Naples pour Positano) n'est acceptée que si elle est vraiment au même endroit. */
        const memeNom = exact || t.startsWith(n) || n.startsWith(t);
        if(!memeNom && d > 8) continue;
        let score = 100 - Math.min(d, 100);
        if(exact) score += 200; else if(t.startsWith(n) || n.startsWith(t)) score += 80;
        if(score > bestScore){ bestScore = score; best = p; }
      }
      /* La page vers laquelle le nom renvoie, même absente de la recherche. */
      if(!best && renvoi && !Plan.PAGE_THEME.test(renvoi) && !PAGE_ADMIN.test(renvoi) && !exclu.has(norm(renvoi))) best = { title: renvoi };
      if(!best){
        /* Dernier recours : la page la plus proche, vraiment au même endroit (5 km), ou qui partage un mot du nom
           (« Parc naturel régional du Verdon » pour les gorges du Verdon). Jamais une page thématique. */
        const mots = n.split(' ').filter(w => w.length >= 4 && !/^(gorges?|lac|mont|monte|ile|iles|cote|parc|vallee|baie|golfe|plage|ville|grand|grande|saint|sainte|santa|san|lago|lake|isla|isola)$/.test(w));
        const g = await getJSON(WV + `action=query&generator=geosearch&ggscoord=${lat}|${lon}&ggsradius=10000&ggslimit=10&` + props);
        const pages = ((g.query && g.query.pages) || []).filter(p => p.length >= 2500 && !exclu.has(norm(p.title)) && !Plan.PAGE_THEME.test(p.title) && !PAGE_ADMIN.test(p.title) && p.coordinates && p.coordinates[0])
          .map(p => ({ p, d: distKm(lat, lon, p.coordinates[0].lat, p.coordinates[0].lon), mot: mots.some(w => norm(p.title).split(' ').includes(w)) }))
          .filter(x => x.d <= 5 || x.mot)
          .sort((a, b) => (b.mot - a.mot) || (a.d - b.d));
        best = pages.length ? pages[0].p : null;
      }
      /* Rien trouvé alors que la lecture des renvois a échoué (serveur occupé) : réponse incomplète, gardée 1 h
         seulement (sinon Zakynthos resterait « sans guide » un mois). */
      return best ? { title: best.title, img: best.thumbnail && photoOk(best.thumbnail.source) ? best.thumbnail.source : null } : r ? { title: null } : { title: null, _partiel: true };
    }, o);
  },

  /* Le guide complet : sections + adresses (voir, faire, manger, sortir…). */
  async guide(title, o){
    if(!title) return null;
    /* guide5 : le guide garde aussi ses villes et destinations (dests), pour les régions et les îles.
       guide6 : les fiches sans position sont situées (Wikipédia, puis Wikidata autour de la ville), avec leur nom
       français et leurs natures Wikidata. */
    return cached('guide7.' + title, 24 * 14, async () => {
      const j = await getJSON(WV + 'action=parse&prop=wikitext&page=' + encodeURIComponent(title) + '&redirects=1');
      let wt = j.parse.wikitext;
      let g = Guide.parse(wt);
      /* Grandes villes découpées en quartiers : on lit aussi les pages de quartiers. */
      const liens = [...new Set((wt.match(/\[\[([^\]|#]+)/g) || []).map(s => s.slice(2).trim()))];
      const base = title.replace(/\s*\(.*\)$/, '');
      const subs = liens.filter(s => s.startsWith(title + '/') || s.endsWith('(' + title + ')')
        || ((s.endsWith(' de ' + base) || s.endsWith(" d'" + base)) && /arrondissement|quartier|district|centre|vieux|vieille/i.test(s)));
      /* … et les liens de la section « Quartiers » (Prague : « Vieille Ville et Josefov », « Malá Strana et le Château »). */
      const sq = wt.match(/\n==+\s*(Quartiers|Arrondissements|Districts)\s*==+\s*\n([\s\S]*?)(?=\n==[^=])/i);
      if(sq) [...new Set((sq[2].match(/\[\[([^\]|#]+)/g) || []).map(s => s.slice(2).trim()))]
        .filter(s => !/^(Fichier|File|Image|Catégorie|w:|wikipedia:)/i.test(s) && !/a[ée]roport|gare|m[ée]tro|bus\b/i.test(s) && !subs.includes(s))
        .forEach(s => subs.push(s));
      subs.splice(16);
      /* On compte les lieux à voir, pas les hôtels ni les restaurants (Rome : 0 lieu à voir sur sa page principale). */
      if(subs.length && g.listings.filter(l => l.type === 'voir' || l.type === 'faire').length < 25){
        const r = await Promise.allSettled(subs.map(s => getJSON(WV + 'action=parse&prop=wikitext&page=' + encodeURIComponent(s))));
        r.forEach((x, i) => {
          /* Une page de quartier qui n'existe pas (lien rouge : « Centre nord » à Rome) n'est pas une panne : le guide
             reste complet. Seul un échec du serveur rend le guide incomplet. */
          if(x.status !== 'fulfilled'){ if(!/missingtitle|nosuchpage|invalidtitle|pagecannotexist/i.test(String(x.reason))) g._partiel = true; return; }
          if(!x.value.parse) return;
          const sg = Guide.parse(x.value.parse.wikitext);
          const q = subs[i].split('/').pop();
          sg.listings.forEach((l, k) => { l.quartier = l.quartier || q; l.ordre = k; g.listings.push(l); });
        });
      }
      g.title = title;
      /* Notoriété des lieux à voir (nombre de langues de Wikipédia qui en parlent). */
      /* Sans identifiant Wikidata dans le guide : on le retrouve via l'article Wikipédia du même nom. */
      /* Le lien Wikipédia de la fiche est plus fiable que son identifiant Wikidata (parfois faux dans le guide). */
      const vf0 = g.listings.filter(l => l.type === 'voir' || l.type === 'faire');
      /* Nom de fiche sans article ni précision entre parenthèses (« le monastère Antim » → « monastère Antim »). */
      const nomNu = l => l.nom.replace(/\s*\(.*\)$/, '').replace(/^(?:(?:le|la|les|the)\s+|l['’]\s*)/i, '').trim();
      /* Le cœur de la ville du guide : le milieu de ses adresses situées, sinon la position de la page. Une position
         trouvée par le nom à plus de 40 km de là est celle d'un homonyme (la « Rue Française » de Paris à Bucarest). */
      let c = null;
      const pts = g.listings.filter(l => l.lat != null);
      if(pts.length >= 3){
        const med = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
        c = { lat: med(pts.map(l => l.lat)), lon: med(pts.map(l => l.lon)) };
      } else if(vf0.some(l => l.lat == null)){
        try {
          const j = await getJSON(WV + 'action=query&prop=coordinates&redirects=1&titles=' + encodeURIComponent(title), 10000);
          const p = ((j.query && j.query.pages) || [])[0], co = p && p.coordinates && p.coordinates[0];
          if(co) c = { lat: co.lat, lon: co.lon };
        } catch(e){}
      }
      const pres = (lat, lon) => !c || distKm(c.lat, c.lon, lat, lon) <= 40;
      const sans = vf0.filter(l => l.wp || !l.qid).slice(0, 150);
      for(let i = 0; i < sans.length; i += 50){
        const lot = sans.slice(i, i + 50), titre = l => l.wp || l.nom;
        try {
          /* La position de l'article aussi : beaucoup de fiches n'en ont pas (Château de Nijō, Palais du Parlement). */
          const k = await getJSON(WP + 'action=query&prop=pageprops|coordinates&colimit=max&ppprop=wikibase_item|disambiguation&redirects=1&titles=' + encodeURIComponent(lot.map(titre).join('|')));
          const q = k.query || {}, alias = {};
          (q.normalized || []).concat(q.redirects || []).forEach(r => { alias[r.from] = r.to; });
          const parTitre = {}, pos = {};
          (q.pages || []).forEach(p => {
            if(!p.pageprops || 'disambiguation' in p.pageprops) return;
            if(p.pageprops.wikibase_item) parTitre[p.title] = p.pageprops.wikibase_item;
            if(p.coordinates && p.coordinates[0]) pos[p.title] = p.coordinates[0];
          });
          lot.forEach(l => {
            let t = titre(l); for(let n = 0; n < 3 && alias[t]; n++) t = alias[t];
            /* Homonyme lointain : rien n'est repris. Une fiche déjà située (Machu Picchu, dans « Aux environs ») se
               compare à sa propre position. */
            if(pos[t] && (l.lat != null ? distKm(l.lat, l.lon, pos[t].lat, pos[t].lon) > 5 : !pres(pos[t].lat, pos[t].lon))) return;
            if(parTitre[t]) l.qid = parTitre[t];
            if(l.lat == null && pos[t]){ l.lat = pos[t].lat; l.lon = pos[t].lon; l.posWp = true; }
          });
        } catch(e){ g._partiel = true; }
      }
      /* Fiches encore sans position ni fiche Wikidata (« Ateneul Român », « Hanul lui Manuc ») : on cherche, autour
         de la ville, un lieu de Wikidata qui porte ce nom dans n'importe quelle langue. */
      const orph = vf0.filter(l => l.lat == null && !l.qid && nomNu(l).length >= 4).slice(0, 25);
      if(orph.length && c){
        for(const l of orph){
          const nom = nomNu(l).replace(/["~*?\\]/g, ' ').replace(/\s+/g, ' ').trim();
          const cherche = async s => {
            const j = await getJSON(WDQ + 'action=query&list=search&srlimit=1&srprop=&srnamespace=0&srsearch=' + encodeURIComponent(s + ' haswbstatement:P625 nearcoord:20km,' + c.lat.toFixed(4) + ',' + c.lon.toFixed(4)), 10000);
            const r = (j.query && j.query.search) || [];
            return r[0] && /^Q\d+$/.test(r[0].title) ? r[0].title : null;
          };
          try {
            /* Un seul mot mal orthographié (« Stravopoleos ») : recherche approchée. */
            /* Le nom exact dans un libellé (toutes langues), pas un mot dans une description (« centre historique de
               Bucarest » ne doit pas donner l'Athénée roumain). */
            const exact = await cherche('inlabel:"' + nom + '"');
            const approx = exact ? null : !/\s/.test(nom) && nom.length >= 7 ? await cherche(nom + '~') : null;
            l.qid = exact || approx || '';
            if(l.qid) l.qidCherche = exact ? 'nom' : 'approx';
          } catch(e){ g._partiel = true; }
        }
      }
      const vf = vf0.filter(l => l.qid);
      /* Natures Wikidata : position des fiches qui n'en ont pas, ce qu'est le lieu, ensembles dont il fait partie.
         Une fiche Wikidata sans position n'est pas un lieu (« Visite guidée », « Golf », « Fouille archéologique »
         reliés à la notion générale) : on l'oublie. */
      const nat = await Api.natures(vf.map(l => l.qid)).catch(() => ({}));
      vf.forEach(l => {
        const x = nat[l.qid];
        if(!x) return;
        if(x.lat == null){ l.qid = ''; l.notion = true; return; }
        if(l.lat == null){ if(!pres(x.lat, x.lon)){ l.qid = ''; return; } l.lat = x.lat; l.lon = x.lon; l.posWd = true; }
        if(x.t) l.types = x.t;
        if(x.p && x.p.length) l.parents = x.p;
        if(x.s) l.surf = x.s;
      });
      const vf2 = vf.filter(l => l.qid);
      const n = await Api.notoriete(vf2.map(l => l.qid));
      vf2.forEach(l => {
        l.sites = n[l.qid] || 0;
        if(n._fr && n._fr[l.qid]) l.nomFr = n._fr[l.qid];
        else if(n._frwp && n._frwp[l.qid]) l.nomFr = n._frwp[l.qid];
        if(n._desc && n._desc[l.qid]) l.wdDesc = n._desc[l.qid];
      });
      if(n._partiel) g._partiel = true;
      return g;
    }, o);
  },

  /* Lieux notables autour (Wikipédia) : monuments, rues, places, avec photo. */
  async autour(lat, lon, rayon = 8000, o){
    const top = await Api.autourFr(lat, lon, rayon, o);
    /* Ville moyenne (Rovaniemi, Agrigente, Trapani) : Wikipédia en français n'a que quelques articles autour.
       On ajoute ceux de Wikipédia en anglais qui manquent (même fiche Wikidata = déjà là). */
    if(!top || top.some(p => p.lang === 'en') || top.filter(p => !LIEU_LOC.test(p.desc || '')).length >= 60) return top;
    /* Wikipédia en anglais en panne : la liste est incomplète (gardée 1 h seulement, puis redemandée). */
    let rate = false;
    const en = await Api.autourEn(lat, lon, rayon, top, o).catch(() => { rate = true; return []; });
    if(!en.length && !rate) return top;
    const out = top.concat(en);
    if(top._partiel || en._partiel || rate) out._partiel = true;
    return out;
  },
  async autourEn(lat, lon, rayon, fr, o){
    const qids = new Set(fr.map(p => p.qid).filter(Boolean));
    const l = await cached('wp.nearEn1.' + lat.toFixed(3) + '.' + lon.toFixed(3) + '.' + rayon, 24 * 14, async () => {
      const WPEN = 'https://en.wikipedia.org/w/api.php?format=json&formatversion=2&origin=*&';
      const e = await getJSON(WPEN + `action=query&generator=geosearch&ggscoord=${lat}|${lon}&ggsradius=${Math.min(10000, rayon)}&ggslimit=500&prop=coordinates|description|info|pageprops&colimit=max&ppprop=disambiguation|wikibase_item`);
      let tous = ((e.query && e.query.pages) || []).filter(p => p.coordinates && !(p.pageprops && 'disambiguation' in p.pageprops) && !LIEU_LOC.test(p.description || ''));
      if(typeof Plan !== 'undefined' && Plan.pasUnLieu) tous = tous.filter(p => !Plan.pasUnLieu(p.title, p.description || ''));
      const top = tous.sort((a, b) => (b.length || 0) - (a.length || 0)).slice(0, 80)
        .map(p => ({ title: p.title, lang: 'en', desc: p.description || '', lat: p.coordinates[0].lat, lon: p.coordinates[0].lon, img: null, taille: p.length || 0, qid: p.pageprops && p.pageprops.wikibase_item, d: distKm(lat, lon, p.coordinates[0].lat, p.coordinates[0].lon) }));
      for(let i = 0; i < top.length; i += 50){
        const lot = top.slice(i, i + 50);
        try {
          const k = await getJSON(WPEN + 'action=query&prop=pageimages&piprop=thumbnail&pithumbsize=500&pilimit=50&titles=' + encodeURIComponent(lot.map(p => p.title).join('|')));
          const parTitre = {};
          ((k.query && k.query.pages) || []).forEach(p => { if(p.thumbnail) parTitre[p.title] = p.thumbnail.source; });
          lot.forEach(p => { p.img = photoOk(parTitre[p.title]) ? parTitre[p.title] : null; });
        } catch(err){}
      }
      const n = await Api.notoriete(top.map(p => p.qid));
      top.forEach(p => { p.sites = n[p.qid] || 0; const f = (n._fr && n._fr[p.qid]) || (n._frwp && n._frwp[p.qid]); if(f) p.nomFr = f; });
      const nat = await Api.natures(top.map(p => p.qid)).catch(() => ({}));
      top.forEach(p => { const x = nat[p.qid]; if(x){ if(x.t) p.types = x.t; if(x.p && x.p.length) p.parents = x.p; if(x.s) p.surf = x.s; } });
      return top;
    }, o);
    return (l || []).filter(p => !p.qid || !qids.has(p.qid));
  },
  async autourFr(lat, lon, rayon = 8000, o){
    /* near9 : les articles qui ne sont pas des lieux sont écartés avant de garder les plus fournis ; noms français
       et natures Wikidata en plus. */
    return cached('wp.near9.' + lat.toFixed(3) + '.' + lon.toFixed(3) + '.' + rayon, 24 * 14, async () => {
      /* 1) Jusqu'à 500 articles dans le rayon ; on garde les 100 plus fournis (= les plus notables) parmi ceux
         qui peuvent être des lieux à visiter : à Kyoto, les rues, les gares et les batailles prenaient presque toutes
         les places, et le monastère Stavropoleos n'entrait pas à Bucarest. */
      const base = `action=query&generator=geosearch&ggscoord=${lat}|${lon}&ggsradius=${Math.min(10000, rayon)}&ggslimit=500&prop=coordinates|description|info|pageprops&colimit=max&ppprop=disambiguation|wikibase_item`;
      const j = await getJSON(WP + base);
      let tous = ((j.query && j.query.pages) || [])
        .filter(p => p.coordinates && !(p.pageprops && 'disambiguation' in p.pageprops));
      let wpBase = WP;
      /* On compte les vrais lieux, pas les villages voisins : Kotor a 50 articles en français, presque tous des villages. */
      const LOC = LIEU_LOC;
      const utiles = l => l.filter(p => !LOC.test(p.description || '')).length;
      if(utiles(tous) < 25){
        try {
          const WPEN = 'https://en.wikipedia.org/w/api.php?format=json&formatversion=2&origin=*&';
          const e = await getJSON(WPEN + base);
          const en = ((e.query && e.query.pages) || []).filter(p => p.coordinates && !(p.pageprops && 'disambiguation' in p.pageprops));
          if(utiles(en) > utiles(tous) * 1.5){ tous = en; wpBase = WPEN; }
        } catch(err){ var enRate = true; }
      }
      /* Les villages et quartiers voisins (longs articles sur une commune) ne doivent pas chasser les monuments :
         à Kotor, ils prenaient presque toutes les places. */
      const poidsP = p => (p.length || 0) * (LOC.test(p.description || '') ? 0.2 : 1);
      /* Ce qui n'est sûrement pas une visite (gare, bataille, entreprise, diocèse…) ne prend pas de place. */
      if(typeof Plan !== 'undefined' && Plan.pasUnLieu) tous = tous.filter(p => !Plan.pasUnLieu(p.title, p.description || ''));
      const top = tous.sort((a, b) => poidsP(b) - poidsP(a)).slice(0, 100)
        .map(p => ({ title: p.title, lang: wpBase === WP ? '' : 'en', desc: p.description || '', lat: p.coordinates[0].lat, lon: p.coordinates[0].lon, img: null, taille: p.length || 0, qid: p.pageprops && p.pageprops.wikibase_item, d: distKm(lat, lon, p.coordinates[0].lat, p.coordinates[0].lon) }))
        .sort((a, b) => a.d - b.d);
      top.forEach((p, i) => { p.idx = i; });
      /* 2) Les photos, par paquets de 50. */
      for(let i = 0; i < top.length; i += 50){
        const lot = top.slice(i, i + 50);
        try {
          const k = await getJSON(wpBase + 'action=query&prop=pageimages&piprop=thumbnail&pithumbsize=500&pilimit=50&titles=' + encodeURIComponent(lot.map(p => p.title).join('|')));
          const parTitre = {};
          ((k.query && k.query.pages) || []).forEach(p => { if(p.thumbnail) parTitre[p.title] = p.thumbnail.source; });
          lot.forEach(p => { p.img = photoOk(parTitre[p.title]) ? parTitre[p.title] : null; });
        } catch(e){ top._partiel = true; }
      }
      const n = await Api.notoriete(top.map(p => p.qid));
      /* Article de Wikipédia en anglais : on affiche le nom français de Wikidata quand il existe (sinon le titre
         de l'article de Wikipédia en français, s'il y en a un). */
      top.forEach(p => {
        p.sites = n[p.qid] || 0;
        if(p.lang === 'en'){ const f = (n._fr && n._fr[p.qid]) || (n._frwp && n._frwp[p.qid]); if(f) p.nomFr = f; }
      });
      /* Natures Wikidata (musée d'art, rue, parc d'attractions…) et ensembles dont le lieu fait partie. */
      const nat = await Api.natures(top.map(p => p.qid)).catch(() => ({}));
      top.forEach(p => { const x = nat[p.qid]; if(x){ if(x.t) p.types = x.t; if(x.p && x.p.length) p.parents = x.p; if(x.s) p.surf = x.s; } });
      if(n._partiel || (typeof enRate !== 'undefined' && enRate)) top._partiel = true;
      return top;
    }, o);
  },

  /* Notoriété : pour chaque élément Wikidata, le nombre de Wikipédia (langues) qui ont un article dessus.
     Fourvière ou Kiyomizu-dera en ont des dizaines, une petite église de quartier 2 ou 3. */
  /* Deux noms du même lieu ont-ils un mot en commun (3 lettres au moins, ou un nombre) ? Un nom sans mot de cette
     taille (« Ō ») n'est pas jugé. */
  nomsVoisins(a, b){
    const mots = s => norm(String(s || '').replace(/\s*\(.*\)$/, '')).split(' ').filter(w => w.length >= 3 || /\d/.test(w));
    const ma = mots(a), mb = mots(b);
    if(!ma.length || !mb.length) return true;
    /* (Un mot qui commence pareil compte : « Colosseo » et « Colisée » non, « Notre-Dame » et « Notre » oui.) */
    return ma.some(w => mb.some(v => v === w || (w.length >= 4 && v.length >= 4 && (v.startsWith(w.slice(0, 4)) || w.startsWith(v.slice(0, 4))))));
  },

  async notoriete(qids){
    const ids = [...new Set((qids || []).filter(q => /^Q\d+$/.test(q || '')))];
    const out = {};
    /* Noms en français (rangés à part : la forme {qid: nombre} sert aussi au guide). */
    const fr = {}, wv = {}, desc = {}, frwp = {};
    Object.defineProperty(out, '_fr', { value: fr });
    Object.defineProperty(out, '_desc', { value: desc });
    /* Titre de l'article de Wikipédia en français : un nom français quand Wikidata n'a pas de libellé français. */
    Object.defineProperty(out, '_frwp', { value: frwp });
    /* Nombre de guides Wikivoyage (langues) : un lieu touristique en a beaucoup, une ville administrative peu. */
    Object.defineProperty(out, '_wv', { value: wv });
    for(let i = 0; i < ids.length; i += 50){
      const lot = ids.slice(i, i + 50);
      try {
        const j = await getJSON('https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&origin=*&props=sitelinks|labels|descriptions&languages=fr&ids=' + lot.join('|'));
        Object.entries(j.entities || {}).forEach(([q, e]) => {
          out[q] = Object.keys(e.sitelinks || {}).filter(k => /wiki$/.test(k) && k !== 'commonswiki' && k !== 'specieswiki').length;
          wv[q] = Object.keys(e.sitelinks || {}).filter(k => /wikivoyage$/.test(k)).length;
          if(e.descriptions && e.descriptions.fr && e.descriptions.fr.value) desc[q] = e.descriptions.fr.value;
          if(e.labels && e.labels.fr && e.labels.fr.value) fr[q] = e.labels.fr.value;
          if(e.sitelinks && e.sitelinks.frwiki && e.sitelinks.frwiki.title) frwp[q] = e.sitelinks.frwiki.title;
          /* Libellé saboté (une phrase à la place du nom du lac Rose) : s'il n'a aucun mot en commun avec le titre de
             l'article de Wikipédia en français, c'est le titre qui sert de nom. */
          if(fr[q] && frwp[q] && !Api.nomsVoisins(fr[q], frwp[q])) fr[q] = frwp[q].replace(/\s*\(.*\)$/, '');
        });
      } catch(e){ Object.defineProperty(out, '_partiel', { value: true }); }
    }
    return out;
  },

  /* Ce qu'est vraiment chaque lieu, d'après Wikidata : ses natures (« nature de l'élément » : musée d'art, rue,
     parc d'attractions, sommet…), les ensembles dont il fait partie (« partie de » : l'enceinte d'Amon-Rê fait partie
     de Karnak) et sa position. { qid: { t: 'musée d'art|…', p: [qids], lat, lon } } ; lat = null : la fiche n'a pas
     de position (une notion comme « fouille archéologique », pas un lieu). Une panne renvoie {} (rien n'est jugé). */
  async natures(qids){
    const ids = [...new Set((qids || []).filter(q => /^Q\d+$/.test(q || '')))].sort();
    const out = {};
    for(let i = 0; i < ids.length; i += 120){
      const lot = ids.slice(i, i + 120);
      let h = 0; for(const c of lot.join('')) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      try {
        /* nat2 : « situé dans » (P276 : le couvent Santo Domingo est bâti dans le Coricancha) compte comme « partie de »,
           et la surface (P2046, en m²) dit la taille d'un grand site. */
        const r = await cached('nat2.' + lot.length + '.' + h.toString(36), 24 * 30, async () => {
          const q = `SELECT ?item (SAMPLE(?c) AS ?coord) (GROUP_CONCAT(DISTINCT ?tl; separator="|") AS ?types) (GROUP_CONCAT(DISTINCT ?par; separator="|") AS ?parents) (MAX(?s) AS ?surf) WHERE {
  VALUES ?item { ${lot.map(x => 'wd:' + x).join(' ')} }
  OPTIONAL { ?item wdt:P625 ?c }
  OPTIONAL { ?item wdt:P31 ?t. ?t rdfs:label ?tl FILTER(lang(?tl) = "fr" || lang(?tl) = "en") }
  OPTIONAL { ?item wdt:P361|wdt:P276 ?par }
  OPTIONAL { ?item p:P2046/psn:P2046/wikibase:quantityAmount ?s }
} GROUP BY ?item`;
          const u = 'https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q);
          let j;
          if(typeof window !== 'undefined' && window.Android && Android.http && typeof httpTexte === 'function') j = JSON.parse(await httpTexte(u));
          else j = await getJSON(u, 45000);
          const m = {};
          (j.results.bindings || []).forEach(b => {
            const id = b.item.value.split('/').pop();
            const c = b.coord && /Point\(([-\d.eE]+) ([-\d.eE]+)\)/.exec(b.coord.value);
            m[id] = { t: b.types ? b.types.value : '', p: b.parents && b.parents.value ? b.parents.value.split('|').map(x => x.split('/').pop()) : [], lat: c ? +c[2] : null, lon: c ? +c[1] : null };
            if(b.surf && +b.surf.value > 0) m[id].s = +b.surf.value;
          });
          return m;
        });
        Object.assign(out, r);
      } catch(e){}
    }
    return out;
  },

  /* Photo d'un lieu qui n'en a pas (image principale de Wikidata) : { qid: adresse }. */
  async photosWikidata(qids){
    const ids = [...new Set((qids || []).filter(q => /^Q\d+$/.test(q || '')))].slice(0, 100).sort();
    const out = {};
    for(let i = 0; i < ids.length; i += 50){
      const lot = ids.slice(i, i + 50);
      try {
        const r = await cached('p18.' + lot.join('.'), 24 * 30, async () => {
          const j = await getJSON('https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&origin=*&props=claims&ids=' + lot.join('|'));
          const m = {};
          Object.entries(j.entities || {}).forEach(([q, e]) => {
            const c = e.claims && e.claims.P18 && e.claims.P18[0], f = c && c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value;
            const u = f ? commons(f, 500) : null;
            if(photoOk(u)) m[q] = u;
          });
          return m;
        });
        Object.assign(out, r);
      } catch(e){}
    }
    return out;
  },

  /* Lieux qui valent le détour à côté (villes, villages, îles, sites) : ceux qui ont une page dans un guide
     Wikivoyage, classés par notoriété (nombre de langues de Wikipédia). Source : Wikidata. */
  async voisins(lat, lon, rayon = 70){
    /* Pas une langue, un peuple, une cuisine… (les guides de conversation ont des pages Wikivoyage) : filtré après
       la mémoire, pour que les listes déjà gardées soient nettoyées aussi. */
    const l = await Api.voisinsBruts(lat, lon, rayon);
    return (l || []).filter(v => !NON_DEST.test(norm(v.desc || '')) && !tropVaste(v.desc));
  },
  async voisinsBruts(lat, lon, rayon){
    return cached('voisins3.' + lat.toFixed(2) + '.' + lon.toFixed(2) + '.' + rayon, 24 * 30, async () => {
      /* nwv = nombre de guides Wikivoyage (toutes langues) qui ont une page sur le lieu : un vrai lieu touristique
         en a beaucoup, une banlieue un seul. */
      const q = `SELECT ?item (COUNT(DISTINCT ?x) AS ?nwv) (SAMPLE(?sl0) AS ?sl) (SAMPLE(?nom0) AS ?nom) (SAMPLE(?desc0) AS ?desc)
  (SAMPLE(?lat0) AS ?lat) (SAMPLE(?lon0) AS ?lon) (SAMPLE(?frwv0) AS ?frwv) (SAMPLE(?img0) AS ?img) (MAX(?surface0) AS ?surface) WHERE {
  SERVICE wikibase:around { ?item wdt:P625 ?loc. bd:serviceParam wikibase:center "Point(${lon} ${lat})"^^geo:wktLiteral; wikibase:radius "${rayon}". }
  ?x schema:about ?item; schema:isPartOf/wikibase:wikiGroup "wikivoyage".
  ?item wikibase:sitelinks ?sl0. FILTER(?sl0 >= 20)
  OPTIONAL { ?f schema:about ?item; schema:isPartOf <https://fr.wikivoyage.org/>; schema:name ?frwv0. }
  OPTIONAL { ?item rdfs:label ?nom0 FILTER(lang(?nom0) = "fr") }
  OPTIONAL { ?item schema:description ?desc0 FILTER(lang(?desc0) = "fr") }
  OPTIONAL { ?item wdt:P18 ?img0 }
  OPTIONAL { ?item wdt:P2046 ?surface0 }
  BIND(geof:latitude(?loc) AS ?lat0) BIND(geof:longitude(?loc) AS ?lon0)
} GROUP BY ?item ORDER BY DESC(?nwv) LIMIT 60`;
      const u = 'https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q);
      /* Sur le téléphone, la requête passe par Android (les réponses d'erreur de Wikidata n'ont pas l'en-tête CORS). */
      let j;
      if(typeof window !== 'undefined' && window.Android && Android.http && typeof httpTexte === 'function'){
        try { j = JSON.parse(await httpTexte(u)); }
        catch(e){ await new Promise(r => setTimeout(r, 2500)); j = JSON.parse(await httpTexte(u)); }
      } else j = await getJSON(u, 45000);
      const vus = new Set();
      return (j.results.bindings || []).map(b => ({
        qid: b.item.value.split('/').pop(), nom: b.nom ? b.nom.value : '', desc: b.desc ? b.desc.value : '',
        lat: +b.lat.value, lon: +b.lon.value, sl: +b.sl.value, nwv: +b.nwv.value, wv: b.frwv ? b.frwv.value : null,
        img: b.img ? commons(decodeURIComponent(b.img.value.split('/').pop()), 600) : null, surface: b.surface ? +b.surface.value : 0
      })).filter(v => {
        if(v.nwv < 3 && !(v.nwv >= 2 && v.wv)) return false;
        if(!v.nom || vus.has(v.qid)) return false;
        vus.add(v.qid);
        v.d = distKm(lat, lon, v.lat, v.lon);
        /* Pas la destination elle-même, ni une région, une province ou un pays. */
        if(v.d < 4) return false;
        if(v.surface > 1500) return false;
        if(/^(province|r[ée]gion|d[ée]partement|comt[ée]|district|canton|arrondissement|m[ée]tropole|europe|c[ôo]te |p[ée]ninsule|golfe|mer |archipel)/i.test(v.nom)) return false;
        if(/r[ée]gion|province|pays |continent|subdivision|arrondissement|quartier|division administrative|zone g[ée]ographique|mer |golfe|a[ée]roport|gare|ligne ferroviaire|autoroute|club/i.test(v.desc)) return false;
        v.ile = /(^|[^a-zà-ÿ])[îi]les?([^a-zà-ÿ]|$)|insulaire|archipel/i.test(v.desc + ' ' + (v.wv || ''));
        v.score = Math.pow(v.nwv, 1.5) * Math.sqrt(v.sl) / (1 + v.d / 35);
        return true;
      }).sort((a, b) => b.score - a.score).slice(0, 20);
    });
  },

  /* Sites célèbres autour d'une ville d'appui, même sans page de guide (château, falaise, cascade, site antique) :
     une île ou une région que les guides présentent mal (Skye : 2 villes) garde de quoi remplir ses journées.
     Classés par notoriété (nombre de Wikipédia). Source : Wikidata. */
  async sitesCelebres(lat, lon, rayon = 60){
    /* Les lieux habités (ceux qui ont une population : communes, villages) sont écartés dès la demande : ils viennent
       des guides (Api.voisins), et en Italie ou en Espagne leurs centaines d'articles créés par des robots prenaient
       toute la place (l'Etna et Médina Azahara n'arrivaient plus). */
    /* nwv : nombre de guides Wikivoyage qui ont une page sur le site (l'Etna en a beaucoup) : il compte comme pour
       les villes voisines, sinon une grande ville passerait toujours devant le site le plus connu. */
    const l = await cached('sites3.' + lat.toFixed(2) + '.' + lon.toFixed(2) + '.' + rayon, 24 * 30, async () => {
      const q = `SELECT ?item (SAMPLE(?sl0) AS ?sl) (SAMPLE(?nom0) AS ?nom) (SAMPLE(?desc0) AS ?desc)
  (SAMPLE(?lat0) AS ?lat) (SAMPLE(?lon0) AS ?lon) (SAMPLE(?img0) AS ?img) (MAX(?surface0) AS ?surface) (COUNT(DISTINCT ?wv0) AS ?nwv) WHERE {
  SERVICE wikibase:around { ?item wdt:P625 ?loc. bd:serviceParam wikibase:center "Point(${lon} ${lat})"^^geo:wktLiteral; wikibase:radius "${rayon}". }
  ?item wikibase:sitelinks ?sl0. FILTER(?sl0 >= 12)
  FILTER NOT EXISTS { ?item wdt:P1082 ?pop0 }
  OPTIONAL { ?wv0 schema:about ?item; schema:isPartOf/wikibase:wikiGroup "wikivoyage". }
  ?item rdfs:label ?nom0 FILTER(lang(?nom0) = "fr")
  OPTIONAL { ?item schema:description ?desc0 FILTER(lang(?desc0) = "fr") }
  OPTIONAL { ?item wdt:P18 ?img0 }
  OPTIONAL { ?item wdt:P2046 ?surface0 }
  BIND(geof:latitude(?loc) AS ?lat0) BIND(geof:longitude(?loc) AS ?lon0)
} GROUP BY ?item ORDER BY DESC(?sl) LIMIT 60`;
      const u = 'https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q);
      let j;
      if(typeof window !== 'undefined' && window.Android && Android.http && typeof httpTexte === 'function'){
        try { j = JSON.parse(await httpTexte(u)); }
        catch(e){ await new Promise(r => setTimeout(r, 2500)); j = JSON.parse(await httpTexte(u)); }
      } else j = await getJSON(u, 45000);
      return (j.results.bindings || []).map(b => ({
        qid: b.item.value.split('/').pop(), nom: b.nom ? b.nom.value : '', desc: b.desc ? b.desc.value : '',
        lat: +b.lat.value, lon: +b.lon.value, sl: +b.sl.value, nwv: b.nwv ? +b.nwv.value : 0,
        img: b.img ? commons(decodeURIComponent(b.img.value.split('/').pop()), 600) : null, surface: b.surface ? +b.surface.value : 0
      }));
    });
    const vus = new Set();
    return (l || []).filter(v => {
      if(!v.nom || vus.has(v.qid)) return false;
      vus.add(v.qid);
      v.d = distKm(lat, lon, v.lat, v.lon);
      const d = norm(v.desc);
      /* (Une grande surface dit une région ; un volcan, un massif ou un parc peuvent être grands et se visiter : l'Etna.) */
      if(v.d < 4 || (v.surface > 1500 && !/(^| )(volcans?|stratovolcan|parcs? (national|naturel|regional)|parc|reserves?|lacs?|loch|deserts?|canyons?|glaciers?)( |$)/.test(d))) return false;
      /* Seulement ce qui se visite : un site, un monument, un lieu naturel, un village ; pas une division
         administrative, une langue, une bataille, une gare, un club… ni une ville (celles-là viennent des guides). */
      if(NON_DEST.test(d) || tropVaste(v.desc) || /(^| )(region|province|pays|continent|subdivision|arrondissement|quartier|division administrative|zone geographique|circonscription|paroisse civile|council|comte|district|aeroport|gare|ligne|autoroute|route|pont routier|club|ecole|universite|hopital|cimetiere|bataille|navire|epave|personne|famille|clan)( |$)/.test(d)) return false;
      const nat = natureDe(v.desc);
      if(nat && ['region', 'pays', 'quartier', 'ville', 'capitale'].includes(nat[0])) return false;
      /* … et il faut que la description dise ce qu'on y voit (pas un vol, un stade, une époque géologique, une épidémie). */
      return (nat && ['site', 'parc', 'nature', 'ile', 'village'].includes(nat[0]))
        || /(^| )(chateau|falaise|phare|cascade|grotte|musee|jardin|tour|eglise|cathedrale|basilique|abbaye|ruines|fort|palais|plage|lac|loch|mont|montagne|pic|sommet|col|volcan|stratovolcan|canyon|gorges?|reserve|baie|cap|pointe|vallee|fjord|glacier|temple|mosquee|souterraine|formation rocheuse|rocher|recif|monolithe|dolmen|menhir|cercle de pierres|broch|pont|aqueduc|amphitheatre|theatre antique|ile|ilot|archipel|pyramides?|necropoles?|sites? archeologiques?|complexes? (funeraire|monumental|religieux|archeologique)s?|tombeaux?|mausolees?|sphinx|sanctuaires?|monasteres?|citadelles?|forteresses?)( |$)/.test(d);
    }).slice(0, 20);
  },

  /* Ville d'appui d'une région, d'une île ou d'un lac (Héraklion pour la Crète, Faro pour l'Algarve) : la plus connue
     des villes que le guide présente, la capitale ou le chef-lieu passant devant. Sans guide : la localité la plus connue
     parmi les voisins. Renvoie aussi toutes les villes et destinations du guide, avec leur position. */
  async baseEtendue(g, D, vois){
    const cible = norm(D.name || '');
    const liste = Plan.destsDuGuide(g);
    /* Positions manquantes (liens simples « [[Fira]] ») : celles des pages du guide. */
    /* … et fiche Wikidata manquante (villes du modèle {{Ville}}, déjà situées) : sans elle, pas de notoriété. */
    const sans = liste.filter(x => (x.lat == null || !x.qid) && x.page).slice(0, 50);
    if(sans.length){
      try {
        /* colimit=max : sans lui, Wikimedia ne donne la position que des 10 premières pages. */
        const j = await getJSON(WV + 'action=query&prop=coordinates|pageprops&colimit=max&ppprop=wikibase_item&redirects=1&titles=' + encodeURIComponent(sans.map(x => x.page).join('|')), 10000);
        const q = j.query || {}, alias = {}, pos = {};
        (q.normalized || []).concat(q.redirects || []).forEach(r => { alias[r.from] = r.to; });
        (q.pages || []).forEach(p => { pos[p.title] = { c: p.coordinates && p.coordinates[0], qid: p.pageprops && p.pageprops.wikibase_item }; });
        sans.forEach(x => { let t = x.page; for(let i = 0; i < 3 && alias[t]; i++) t = alias[t]; const v = pos[t]; if(!v) return; if(v.c && x.lat == null){ x.lat = v.c.lat; x.lon = v.c.lon; } if(!x.qid && v.qid) x.qid = v.qid; });
      } catch(e){}
    }
    /* Noms sans page du guide (« '''Thira''', la capitale ») : la position de l'article de Wikipédia du même nom,
       s'il est dans les parages (150 km). */
    const nus = liste.filter(x => x.lat == null || !x.qid).slice(0, 50);
    if(nus.length){
      try {
        const j = await getJSON(WP + 'action=query&prop=coordinates|pageprops&colimit=max&ppprop=wikibase_item|disambiguation&redirects=1&titles=' + encodeURIComponent(nus.map(x => x.nom).join('|')), 10000);
        const q = j.query || {}, alias = {}, pos = {};
        (q.normalized || []).concat(q.redirects || []).forEach(r => { alias[r.from] = r.to; });
        (q.pages || []).forEach(p => { if(p.coordinates && p.coordinates[0] && !(p.pageprops && 'disambiguation' in p.pageprops)) pos[p.title] = { c: p.coordinates[0], qid: p.pageprops && p.pageprops.wikibase_item }; });
        nus.forEach(x => {
          let t = x.nom; for(let i = 0; i < 3 && alias[t]; i++) t = alias[t]; const v = pos[t];
          if(!v || distKm(D.lat, D.lon, v.c.lat, v.c.lon) > 150) return;
          /* Déjà situé : l'article n'est le même lieu que s'il est au même endroit (10 km). */
          if(x.lat != null){ if(!x.qid && v.qid && distKm(x.lat, x.lon, v.c.lat, v.c.lon) <= 10) x.qid = v.qid; return; }
          x.lat = v.c.lat; x.lon = v.c.lon; if(!x.qid && v.qid) x.qid = v.qid;
        });
      } catch(e){}
    }
    const villes = liste.filter(x => x.ville && x.lat != null);
    /* Notoriété (nombre de Wikipédia) de toutes les villes et destinations : elle classe aussi les excursions. */
    const n = liste.some(x => x.qid) ? await Api.notoriete(liste.map(x => x.qid)).catch(() => ({})) : {};
    if(Object.keys(n).length) liste.forEach(x => {
      if(!x.qid) return;
      x.sl = n[x.qid] || 0; if(n._wv) x.nwv = n._wv[x.qid] || 0;
      /* « Océan Indien » dans les « Autres destinations » de La Réunion : pas une excursion. */
      if(n._desc && n._desc[x.qid] && (tropVaste(n._desc[x.qid]) || NON_DEST.test(norm(n._desc[x.qid])))) x.vaste = true;
    });
    const CHEF = /capitale|chef-lieu|pr[ée]fecture|principale|plus grande ville|grande ville|ville la plus/i;
    let base = null, bs = -1e9;
    /* La destination choisie est elle-même une des villes du guide (la ville de Zante dans le guide de l'île) : on y loge. */
    /* Note d'une ville : son attrait pour les voyageurs (Wikipédia + guides Wikivoyage), le nombre de villes et sites
       du guide qu'on peut visiter dans la journée depuis elle (60 km), et un recul si elle est loin du cœur de la
       destination : bien plus loin du point donné que les autres villes du guide (Aksaray à 78 km du cœur de la
       Cappadoce quand Göreme et Ürgüp sont à moins de 10 km ; Cagliari, à 88 km du milieu de la Sardaigne, est à
       une distance ordinaire pour une si grande île). */
    const situes = liste.filter(x => x.lat != null);
    const dists = D.lat != null ? situes.map(x => distKm(D.lat, D.lon, x.lat, x.lon)).sort((a, b) => a - b) : [];
    const seuil = Math.max(50, 2 * (dists[Math.floor(dists.length / 2)] || 0));
    villes.forEach((x, i) => {
      if(x.vaste) return;
      const portee = situes.filter(y => y !== x && distKm(x.lat, x.lon, y.lat, y.lon) <= 60).length;
      const loin = D.lat != null ? Math.max(0, distKm(D.lat, D.lon, x.lat, x.lon) - seuil) * 0.5 : 0;
      const s = (norm(x.nom) === cible ? 1000 : 0) + Plan.attrait(x) + (CHEF.test(x.desc || '') ? 25 : 0) + portee * 4 - loin - i * 1.5;
      if(s > bs){ bs = s; base = x; }
    });
    if(!base && g && g.title && !villes.length){
      /* Le guide trouvé pour la destination est celui d'une ville proche (Amalfi pour la côte amalfitaine) : c'est elle. */
      try {
        const j = await getJSON(WV + 'action=query&prop=coordinates&redirects=1&titles=' + encodeURIComponent(g.title), 10000);
        const p = ((j.query && j.query.pages) || [])[0], c = p && p.coordinates && p.coordinates[0];
        if(c && distKm(D.lat, D.lon, c.lat, c.lon) <= 30) base = { nom: g.title.replace(/\s*\(.*\)$/, ''), page: g.title, lat: c.lat, lon: c.lon };
      } catch(e){}
    }
    if(!base){
      /* Pas de ville dans le guide : la localité connue (avec un guide) la plus proche du lieu, à 30 km au plus
         (Moustiers ou Castellane pour les gorges du Verdon, pas Cannes à 70 km). */
      const pres = v => distKm(D.lat, D.lon, v.lat, v.lon);
      const loc = (vois || []).filter(v => v.wv && pres(v) <= 30 && natureDe(v.desc) && ['ville', 'capitale', 'village'].includes(natureDe(v.desc)[0]))
        /* La proximité compte double : pour un site naturel, on loge au plus près (Moustiers, pas Draguignan). */
        .sort((a, b) => b.score / Math.pow(1 + pres(b) / 5, 2) - a.score / Math.pow(1 + pres(a) / 5, 2));
      if(loc.length) base = { nom: loc[0].nom, page: loc[0].wv, lat: loc[0].lat, lon: loc[0].lon, qid: loc[0].qid, img: loc[0].img, ville: true };
    }
    return { base: base ? { nom: base.nom, page: base.page || null, lat: base.lat, lon: base.lon, qid: base.qid || null, img: base.img || (base.image ? commons(base.image, 900) : null) } : null, dests: liste };
  },

  /* Petites intros Wikipédia pour une liste de titres (20 max par appel). */
  async intros(titles){
    const out = {};
    const need = titles.filter(t => !Store.get('cache.wpx.' + t));
    for(let i = 0; i < need.length; i += 20){
      const part = need.slice(i, i + 20);
      try {
        const j = await getJSON(WP + 'action=query&prop=extracts&exintro=1&explaintext=1&exsentences=3&exlimit=20&redirects=1&titles=' + encodeURIComponent(part.join('|')));
        const map = {};
        ((j.query && j.query.redirects) || []).forEach(r => map[r.to] = r.from);
        ((j.query && j.query.pages) || []).forEach(p => { if(p.extract) Store.set('cache.wpx.' + (map[p.title] || p.title), { at: Date.now(), v: p.extract }); });
      } catch(e){}
    }
    titles.forEach(t => { const c = Store.get('cache.wpx.' + t); if(c) out[t] = c.v; });
    return out;
  },

  async resume(name, lat, lon){
    /* Clé « wp.sum2. » : les anciens résumés gardés en mémoire (longs, mal nettoyés) ne sont plus relus. */
    return cached('wp.sum2.' + norm(name) + lat.toFixed(1), 24 * 30, async () => {
      const s = await getJSON(WP + 'action=query&generator=search&gsrlimit=5&gsrsearch=' + encodeURIComponent(name) + '&prop=coordinates|extracts|pageimages&exintro=1&explaintext=1&exsentences=3&exlimit=5&piprop=thumbnail&pithumbsize=1400&redirects=1');
      const pages = ((s.query && s.query.pages) || []).sort((a, b) => a.index - b.index);
      for(const p of pages){
        const c = p.coordinates && p.coordinates[0];
        if(c && distKm(lat, lon, c.lat, c.lon) < 50 && p.extract) return { title: p.title, text: Api.nettoyerResume(p.extract), img: p.thumbnail ? p.thumbnail.source : null };
      }
      return null;
    });
  },

  /* Retire la prononciation et les noms étrangers entre parenthèses, même imbriqués : « (/edɛ̃buʁ/ ; en anglais : Edinburgh /ˈɛdɪnb(ə)ɹə/) ». */
  nettoyerResume(txt){
    let s = String(txt || '').replace(/\s*\[[^\]]*\]/g, '').replace(/\((?![^()]*[0-9A-Z])[^()\/\s]{0,4}\)/g, ''), t;
    do { t = s; s = s.replace(/\s*\([^()]*(\/|\bAPI\b|[Pp]rononc|[ÉéEe]couter|en anglais|en gaélique|en scots)[^()]*\)/g, ''); } while(s !== t);
    return s.replace(/\(\s*[;,]?\s*\)/g, '').replace(/[ \t]{2,}/g, ' ').replace(/\s+([,;.])/g, '$1').replace(/([,;])\1+/g, '$1').trim();
  },

  /* Photo de secours quand le guide n'en a pas de bonne : Wikipédia (français puis anglais), puis l'image Wikidata. */
  async photoLieu(name, lat, lon){
    return cached('photo2.' + norm(name) + '.' + lat.toFixed(2) + '.' + lon.toFixed(2), 24 * 30, async () => {
      let ok = 0, secours = null;
      for(const lang of ['fr', 'en']){
        let s;
        try { s = await getJSON(`https://${lang}.wikipedia.org/w/api.php?format=json&formatversion=2&origin=*&action=query&generator=search&gsrlimit=5&gsrsearch=${encodeURIComponent(name)}&prop=coordinates|pageimages|pageprops&ppprop=wikibase_item&piprop=thumbnail&pithumbsize=1400`, 12000); ok++; }
        catch(e){ continue; }
        const pages = ((s.query && s.query.pages) || []).sort((a, b) => a.index - b.index);
        for(const p of pages){
          const c = p.coordinates && p.coordinates[0];
          if(!c || distKm(lat, lon, c.lat, c.lon) > 30) continue;
          const th = p.thumbnail;
          if(th && photoOk(th.source)){ if(th.width >= th.height) return th.source; secours = secours || th.source; }
          const q = p.pageprops && p.pageprops.wikibase_item;
          if(q){
            try {
              const w = await getJSON('https://www.wikidata.org/w/api.php?action=wbgetclaims&format=json&origin=*&property=P18&entity=' + q, 12000);
              const f = w.claims && w.claims.P18 && w.claims.P18[0] && w.claims.P18[0].mainsnak.datavalue && w.claims.P18[0].mainsnak.datavalue.value;
              if(f && photoOk(f)) return commons(f, 1400);
            } catch(e){}
          }
        }
      }
      if(!ok) throw new Error('photo');
      return secours;
    });
  },

  /* Restaurants, cafés et bars d'OpenStreetMap (serveurs parfois saturés : on essaie plusieurs miroirs). */
  async adressesOSM(lat, lon, rayon = 1200){
    /* « osm3 » : noms lisibles et marques (les anciennes réponses gardées sont oubliées). */
    return cached('osm3.' + lat.toFixed(3) + '.' + lon.toFixed(3), 24 * 7, async () => {
      /* Geoapify a répondu, même sans rien trouver : c'est une vraie réponse (lieu isolé), pas une panne. */
      try {
        return await geoapify([{ lat: +lat.toFixed(5), lon: +lon.toFixed(5) }], rayon, GEO_TYPES.map(x => x[0]).concat(GEO_SHOPS.map(x => x[0])).join(','), 300);
      } catch(e){}
      let repondu = false;
      const q = `[out:json][timeout:15];(nwr["amenity"~"^(restaurant|cafe|bar|pub|ice_cream|fast_food)$"]["name"](around:${rayon},${lat},${lon});nwr["shop"~"^(bakery|pastry|deli|greengrocer|supermarket|convenience)$"]["name"](around:${rayon},${lat},${lon}););out center qt 300;`;
      const hosts = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
      let lastErr;
      /* Tous les miroirs en même temps : le premier qui répond correctement gagne (9 s au plus). */
      const essai = async h => {
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), /overpass-api\.de/.test(h) ? 45000 : 15000);
        try {
          const r = await fetch(h, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctl.signal });
          if(!r.ok) throw new Error('HTTP ' + r.status);
          const j = await r.json();
          if(!Array.isArray(j.elements) || /error|timeout|abort/i.test(j.remark || '')) throw new Error('format');
          return j;
        } finally { clearTimeout(t); }
      };
      /* Un serveur après l'autre : le principal (lent mais fiable), puis les miroirs. */
      const unParUn = async () => { for(const h of hosts){ try { return await essai(h); } catch(e){ lastErr = e; } } return null; };
      for(const j of [await unParUn()]){
        if(!j) break;
        /* Liste vide : le serveur a répondu, il n'y a rien autour. */
        if(!j.elements.length){ repondu = true; break; }
        {
          return (j.elements || []).map(e => {
            const g = e.tags || {};
            return Object.assign({
              amenity: g.amenity, shop: g.shop, cuisine: (g.cuisine || '').replace(/_/g, ' ').replace(/;/g, ', '),
              horaire: g.opening_hours || '', tel: g.phone || g['contact:phone'] || '', url: g.website || g['contact:website'] || '',
              adresse: [g['addr:housenumber'], g['addr:street']].filter(Boolean).join(' '),
              lat: e.lat || (e.center && e.center.lat), lon: e.lon || (e.center && e.center.lon),
              terrasse: g.outdoor_seating === 'yes', vege: /yes|only/.test(g['diet:vegetarian'] || ''), emporter: g.takeaway === 'yes'
            }, ficheResto(g.name, g));
          }).filter(x => x.nom && x.lat);
        }
      }
      if(repondu) return [];
      /* Secours : Photon (OpenStreetMap aussi) donne les adresses les plus proches de chaque type. */
      const types = [['restaurant', 60], ['cafe', 25], ['bar', 20], ['pub', 10], ['ice_cream', 10]];
      const res = await Promise.allSettled(types.map(([t, n]) => getJSON(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lon}&osm_tag=amenity:${t}&limit=${n}&radius=${(rayon / 1000 + 0.6).toFixed(1)}&lang=fr`, 12000)));
      const out = [];
      res.forEach((r, i) => {
        if(r.status !== 'fulfilled') return;
        (r.value.features || []).forEach(f => {
          const p = f.properties || {};
          if(!p.name) return;
          out.push(Object.assign({ amenity: types[i][0], cuisine: '', horaire: '', tel: '', url: '', adresse: [p.housenumber, p.street].filter(Boolean).join(' '), lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] }, ficheResto(p.name, {})));
        });
      });
      if(out.length || res.some(r => r.status === 'fulfilled')) return out;
      throw lastErr || new Error('osm');
    });
  },

  /* Restaurants autour des endroits où l'on sera à l'heure des repas : une seule requête pour tout le programme,
     500 m autour de chaque point (le guide d'une grande ville ne couvre que le centre). */
  async restosAutour(points){
    const pts = [];
    (points || []).forEach(p => { if(p && p.lat != null && !pts.some(q => distKm(q.lat, q.lon, p.lat, p.lon) < 0.3)) pts.push({ lat: +(+p.lat).toFixed(4), lon: +(+p.lon).toFixed(4) }); });
    if(!pts.length) return [];
    const liste = pts.slice(0, 24);
    /* « osmz2 » : noms lisibles et marques (les anciennes réponses gardées sont oubliées). */
    return cached('osmz2.' + liste.map(p => p.lat.toFixed(3) + ',' + p.lon.toFixed(3)).sort().join(';'), 24 * 7, async () => {
      /* Un serveur qui répond « rien ici » a bien répondu : ce n'est pas une panne (lieu isolé, pleine nature). */
      let repondu = false;
      const resto = x => x.amenity === 'restaurant' || x.amenity === 'fast_food';
      try {
        const brut = await geoapify(liste, 500, 'catering.restaurant,catering.fast_food', 40), v = brut.filter(resto);
        /* Un lot de points sans réponse : gardé 1 h seulement (cached), on retentera. */
        if(brut._partiel) v._partiel = true;
        /* Presque rien à 500 m d'un point (quartier excentré, ville pauvre en données) : on regarde jusqu'à 1,2 km. */
        const pauvres = liste.filter(p => v.filter(x => distKm(p.lat, p.lon, x.lat, x.lon) < 0.5).length < 3).slice(0, 10);
        if(pauvres.length){
          try {
            (await geoapify(pauvres, 1200, 'catering.restaurant,catering.fast_food', 30)).filter(resto)
              .forEach(x => { if(!v.some(y => y.nom === x.nom && distKm(y.lat, y.lon, x.lat, x.lon) < 0.05)) v.push(x); });
          } catch(e){}
        }
        return v;
      } catch(e){}
      const q = '[out:json][timeout:25];' + liste.map(p => `nwr["amenity"~"^(restaurant|fast_food)$"]["name"](around:500,${p.lat},${p.lon});out center 70;`).join('');
      const hosts = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
      /* Le serveur principal est parfois lent (près d'une minute) : on l'attend, c'est en arrière-plan. */
      for(const h of hosts){
        const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), /overpass-api\.de/.test(h) ? 80000 : 25000);
        try {
          const r = await fetch(h, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctl.signal });
          if(!r.ok) throw new Error('HTTP ' + r.status);
          const j = await r.json(), vus = new Set();
          if(!Array.isArray(j.elements) || /error|timeout|abort/i.test(j.remark || '')) throw new Error('format');
          /* Liste vide : le serveur a répondu, il n'y a rien. Inutile d'essayer les autres miroirs. */
          if(!j.elements.length){ repondu = true; break; }
          return j.elements.filter(e => { const k = e.type + e.id; if(vus.has(k)) return false; vus.add(k); return true; }).map(e => {
            const g = e.tags || {};
            return Object.assign({ amenity: g.amenity, cuisine: (g.cuisine || '').replace(/_/g, ' ').replace(/;/g, ', '), desc: g.description || '',
              horaire: g.opening_hours || '', tel: g.phone || g['contact:phone'] || '', url: g.website || g['contact:website'] || '',
              adresse: [g['addr:housenumber'], g['addr:street']].filter(Boolean).join(' '),
              lat: e.lat || (e.center && e.center.lat), lon: e.lon || (e.center && e.center.lon),
              terrasse: g.outdoor_seating === 'yes', vege: /yes|only/.test(g['diet:vegetarian'] || '') }, ficheResto(g.name, g));
          }).filter(x => x.nom && x.lat);
        } catch(e){} finally { clearTimeout(tm); }
      }
      if(repondu) return [];
      /* Secours : Photon, les restaurants les plus proches de chaque point (sans le type de cuisine). */
      const res = await Promise.allSettled(liste.slice(0, 10).map(p => getJSON(`https://photon.komoot.io/reverse?lat=${p.lat}&lon=${p.lon}&osm_tag=amenity:restaurant&limit=25&radius=0.6&lang=fr`, 12000)));
      const out = [];
      res.forEach(r => { if(r.status === 'fulfilled'){ repondu = true; (r.value.features || []).forEach(f => { const p = f.properties || {}; if(p.name && !out.some(x => x.nomLocal === p.name || x.nom === p.name)) out.push(Object.assign({ amenity: 'restaurant', cuisine: '', adresse: [p.housenumber, p.street].filter(Boolean).join(' '), lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] }, ficheResto(p.name, {}))); }); } });
      if(out.length || repondu) return out;
      throw new Error('osm');
    });
  },

  /* ---------- Météo ---------- */
  async previsions(lat, lon){
    return cached('fc.' + lat.toFixed(2) + '.' + lon.toFixed(2), 1, () => getJSON(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&timezone=auto&forecast_days=16` +
      '&current=temperature_2m,weather_code,is_day,wind_speed_10m' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,sunrise,sunset,uv_index_max,wind_speed_10m_max'));
  },

  /* Climat de chaque mois, calculé sur les 10 dernières années réelles. */
  async climat(lat, lon){
    return cached('clim.' + lat.toFixed(1) + '.' + lon.toFixed(1), 24 * 180, async () => {
      const j = await getJSON(`https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&start_date=${new Date().getFullYear() - 10}-01-01&end_date=${new Date().getFullYear() - 1}-12-31&timezone=auto` +
        '&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,sunshine_duration', 40000);
      const d = j.daily, m = Array.from({ length: 12 }, () => ({ tx: 0, tn: 0, pr: 0, rd: 0, sun: 0, n: 0 }));
      for(let i = 0; i < d.time.length; i++){
        if(d.temperature_2m_max[i] == null) continue;
        const k = +d.time[i].slice(5, 7) - 1, o = m[k];
        o.tx += d.temperature_2m_max[i]; o.tn += d.temperature_2m_min[i];
        o.pr += d.precipitation_sum[i] || 0; o.rd += (d.precipitation_sum[i] || 0) >= 1 ? 1 : 0;
        o.sun += (d.sunshine_duration[i] || 0) / 3600; o.n++;
      }
      const jours = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
      return m.map((o, k) => {
        const f = jours[k] / Math.max(1, o.n);
        return { tx: o.tx / o.n, tn: o.tn / o.n, pluie: o.pr * f, jp: Math.round(o.rd * f), soleil: o.sun / o.n };
      });
    });
  },

  /* ---------- Devises ---------- */
  async taux(){
    return cached('fx', 12, async () => {
      const j = await getJSON('https://open.er-api.com/v6/latest/EUR');
      if(j.result !== 'success') throw new Error('taux');
      return { date: j.time_last_update_utc, rates: Object.assign({}, j.rates, TAUX_FIXES) };
    });
  }
};

/* ---------- Lecture des pages Wikivoyage ---------- */
const Guide = {
  TYPES: { voir: 'voir', faire: 'faire', acheter: 'acheter', manger: 'manger', sortir: 'sortir', boire: 'sortir', 'se loger': 'dormir', dormir: 'dormir', listing: 'autre', aller: 'aller', circuler: 'circuler' },

  parse(wt){
    wt = wt.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '');
    const heads = [];
    const re = /^(={2,5})\s*(.+?)\s*\1\s*$/gm;
    let m;
    while((m = re.exec(wt))) heads.push({ lvl: m[1].length, name: Guide.clean(m[2]), at: m.index, end: m.index + m[0].length });
    const pathAt = pos => {
      const path = [];
      for(const h of heads){ if(h.at > pos) break; path.length = Math.max(0, h.lvl - 2); path[h.lvl - 2] = h.name; }
      return path.filter(Boolean);
    };
    /* Adresses */
    const listings = [];
    const tpl = /\{\{\s*(voir|faire|acheter|manger|sortir|boire|se loger|dormir|listing)\s*\|/gi;
    while((m = tpl.exec(wt))){
      const start = m.index, body = Guide.matchBraces(wt, start);
      if(!body) continue;
      const params = Guide.params(body.slice(2, -2));
      const path = pathAt(start);
      let type = Guide.TYPES[m[1].toLowerCase()] || 'autre';
      /* Fiche générique ({{listing}}) rangée dans « Voir » ou « Faire » : c'est un lieu à voir ou une activité
         (Buenos Aires n'utilise que ce modèle). */
      if(type === 'autre' && /^(voir|[àa] voir|faire|[àa] faire)\b/i.test(path[0] || '')) type = /faire/i.test(path[0]) ? 'faire' : 'voir';
      const nom = Guide.clean(params.nom || '');
      if(!nom) continue;
      const lat = parseFloat(params.latitude || params.lat), lon = parseFloat(params.longitude || params.long || params.lon);
      listings.push({
        type, nom, path, alt: Guide.clean(params.alt || ''),
        adresse: Guide.clean(params.adresse || ''), direction: Guide.clean(params.direction || ''),
        tel: Guide.clean(params['téléphone'] || params.telephone || '').replace(/[^\d+ ]/g, '').trim(),
        url: (params.url || '').trim(), horaire: Guide.clean(params.horaire || ''), prix: Guide.clean(params.prix || ''),
        maj: (params['mise à jour'] || '').trim().slice(0, 4), desc: Guide.clean(params.description || ''),
        wp: Guide.clean(params['wikipédia'] || params.wikipedia || ''), qid: (params.wikidata || '').trim(), image: (params.image || '').replace(/^(Fichier|File|Image):/i, '').trim(),
        lat: isFinite(lat) ? lat : null, lon: isFinite(lon) ? lon : null
      });
      tpl.lastIndex = start + body.length;
    }
    /* Monuments cités dans le texte avec leur position (« {{Marqueur|nom=Panthéon|latitude=…}} ») dans « Voir » ou « Faire ». */
    const mq = /\{\{\s*Marqueur\s*\|/gi;
    let nM = 0;
    while((m = mq.exec(wt))){
      const start = m.index, body = Guide.matchBraces(wt, start);
      if(!body) continue;
      mq.lastIndex = start + body.length;
      const path = pathAt(start);
      if(!/^(voir|faire)/i.test(path[0] || '')) continue;
      const params = Guide.params(body.slice(2, -2));
      const nom = Guide.clean(params.nom || '').replace(/\s+/g, ' ').trim();
      const lat = parseFloat(params.latitude || params.lat), lon = parseFloat(params.longitude || params.long || params.lon);
      if(!nom || !isFinite(lat) || !isFinite(lon) || listings.some(l => norm(l.nom) === norm(nom))) continue;
      listings.push({ type: /^faire/i.test(path[0]) ? 'faire' : 'voir', nom: Guide.maj ? Guide.maj(nom) : nom[0].toUpperCase() + nom.slice(1), path, alt: '', adresse: Guide.clean(params.adresse || ''), direction: '', tel: '', url: (params.url || '').trim(), horaire: Guide.clean(params.horaire || ''), prix: Guide.clean(params.prix || ''), maj: '', desc: '',
        wp: Guide.clean(params['wikipédia'] || params.wikipedia || ''), qid: (params.wikidata || '').trim(), image: (params.image || '').replace(/^(Fichier|File|Image):/i, '').trim(), lat, lon, marqueur: true, ordre: nM++ });
    }
    /* Villes et lieux qu'une page de région ou d'île présente (« {{Ville|nom=[[Héraklion]]|latitude=…}} »,
       « {{Destination|nom=…}} »), avec leur position quand le guide la donne. */
    const dests = [];
    const td = /\{\{\s*(ville|destination)\s*\|/gi;
    while((m = td.exec(wt))){
      const start = m.index, body = Guide.matchBraces(wt, start);
      if(!body) continue;
      td.lastIndex = start + body.length;
      const params = Guide.params(body.slice(2, -2));
      const brut = params.nom || '';
      const lien = (brut.match(/\[\[([^\]|#]+)/) || [])[1];
      const nom = Guide.clean(brut).replace(/\s+/g, ' ').trim();
      if(!nom || nom.length > 60) continue;
      const lat = parseFloat(params.latitude || params.lat), lon = parseFloat(params.longitude || params.long || params.lon);
      dests.push({ nom, page: lien ? lien.trim() : null, genre: m[1].toLowerCase(), section: pathAt(start)[0] || '', desc: Guide.clean(params.description || ''),
        qid: (params.wikidata || '').trim(), image: (params.image || '').replace(/^(Fichier|File|Image):/i, '').trim(),
        lat: isFinite(lat) ? lat : null, lon: isFinite(lon) ? lon : null });
    }
    /* Textes des sections (sans les adresses) */
    const sections = [];
    for(let i = 0; i < heads.length; i++){
      const h = heads[i], next = heads[i + 1];
      let raw = wt.slice(h.end, next ? next.at : wt.length);
      raw = Guide.stripTemplates(raw, ['voir', 'faire', 'acheter', 'manger', 'sortir', 'boire', 'se loger', 'dormir', 'listing', 'aller', 'circuler']);
      /* Lieux cités en gras en tête de puce, sans lien (« * '''Knossos''', ancien palais… »). */
      const gras = [...raw.matchAll(/^\*+\s*'''([^'\n]{2,50})'''/gm)].map(x => Guide.clean(x[1]).trim()).filter(Boolean);
      const text = Guide.paragraphs(raw);
      const links = (raw.match(/\[\[([^\]|#:]+)(?:\|[^\]]*)?\]\]/g) || []).map(s => s.replace(/^\[\[/, '').replace(/(\|.*)?\]\]$/, '').trim());
      sections.push({ lvl: h.lvl, name: h.name, path: pathAt(h.at), text, links, gras });
    }
    const intro = Guide.paragraphs(Guide.stripTemplates(wt.slice(0, heads.length ? heads[0].at : wt.length), []));
    const banner = (wt.match(/\{\{\s*Bannière page\s*\|([^}]*)\}\}/i) || [])[1] || '';
    /* Photos de la page avec leur légende (souvent le nom du lieu). */
    const images = [];
    const ri = /\[\[\s*(?:Image|Fichier|File)\s*:\s*([^|\]]+)((?:\|[^\]\[]*)*)\]\]/gi;
    while((m = ri.exec(wt))){
      const parts = m[2].split('|').map(s => s.trim()).filter(s => s && !/^(thumb|vignette|left|right|gauche|droite|center|centre|upright|redresse|\d+px|mini)/i.test(s));
      if(parts.length) images.push({ file: m[1].trim(), cap: Guide.clean(parts[parts.length - 1]) });
    }
    return { intro, sections, listings, images, dests, homonymie: /homonymie/i.test(banner) };
  },

  matchBraces(s, i){
    let depth = 0;
    for(let k = i; k < s.length - 1; k++){
      if(s[k] === '{' && s[k + 1] === '{'){ depth++; k++; }
      else if(s[k] === '}' && s[k + 1] === '}'){ depth--; k++; if(depth === 0) return s.slice(i, k + 1); }
    }
    return null;
  },

  params(inner){
    const parts = []; let depth = 0, cur = '';
    for(let k = 0; k < inner.length; k++){
      const c = inner[k], n = inner[k + 1];
      if((c === '{' && n === '{') || (c === '[' && n === '[')){ depth++; cur += c + n; k++; continue; }
      if((c === '}' && n === '}') || (c === ']' && n === ']')){ depth--; cur += c + n; k++; continue; }
      if(c === '|' && depth === 0){ parts.push(cur); cur = ''; continue; }
      cur += c;
    }
    parts.push(cur);
    const o = {};
    parts.slice(1).forEach(p => { const e = p.indexOf('='); if(e > 0) o[p.slice(0, e).trim().toLowerCase()] = p.slice(e + 1).trim(); });
    return o;
  },

  stripTemplates(s, names){
    const re = new RegExp('\\{\\{\\s*(' + (names.length ? names.join('|') : '___') + ')\\s*\\|', 'gi');
    let out = '', last = 0, m;
    while((m = re.exec(s))){
      const b = Guide.matchBraces(s, m.index);
      if(!b) break;
      out += s.slice(last, m.index); last = m.index + b.length; re.lastIndex = last;
    }
    return out + s.slice(last);
  },

  /* Wikicode → texte simple. */
  clean(s){
    if(!s) return '';
    let t = s;
    t = t.replace(/\[\[(?:Fichier|File|Image|Catégorie|Category):[^\]]*(\[\[[^\]]*\]\][^\]]*)*\]\]/gi, '');
    for(let i = 0; i < 4; i++){
      t = t.replace(/\{\{\s*Prix\s*\|\s*([^|}]*)\s*\|\s*([^|}]*)[^}]*\}\}/gi, '$1 $2')
           .replace(/\{\{\s*(?:unité|unite|nombre)\s*\|\s*([^|}]*)\s*(?:\|\s*([^|}]*))?[^}]*\}\}/gi, (a, x, y) => x + (y ? ' ' + y : ''))
           .replace(/\{\{\s*(?:w|wp)\s*\|\s*([^|}]*)\s*\|\s*([^|}]*)\}\}/gi, '$2')
           .replace(/\{\{\s*(?:w|wp)\s*\|\s*([^|}]*)\}\}/gi, '$1')
           .replace(/\{\{\s*(?:lang|langue|nom local)\s*\|\s*[a-z-]+\s*\|\s*([^|}]*)[^}]*\}\}/gi, '$1')
           .replace(/\{\{\s*(?:formatnum|nobr|nowrap)\s*:?\|?\s*([^|}]*)\}\}/gi, '$1')
           .replace(/\{\{\s*(?:s|siècle|sp)\s*\|\s*([^|}]*)[^}]*\}\}/gi, '$1e siècle')
           .replace(/\{\{[^{}]*\}\}/g, '');
    }
    t = t.replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1').replace(/\[\[([^\]]*)\]\]/g, '$1')
         .replace(/\[https?:\/\/[^\s\]]+\s+([^\]]+)\]/g, '$1').replace(/\[https?:\/\/[^\]]+\]/g, '')
         .replace(/'{2,}/g, '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')
         .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/__[A-Z]+__/g, '')
         .replace(/[ \t]+/g, ' ').replace(/\s+([,.])/g, '$1').trim();
    return t;
  },

  paragraphs(raw){
    return raw.split(/\n\s*\n|\n(?=[*#:;])/).map(p => p.replace(/^[*#:;]+\s*/gm, '').trim())
      .map(Guide.clean).map(p => p.replace(/\n+/g, ' ').trim())
      .filter(p => p.length > 25 && !/^\{|^\||^!/.test(p));
  }
};
