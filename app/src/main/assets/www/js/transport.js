/* Itinéraires entre deux lieux : à pied ou en transports, étape par étape (ligne, couleur, direction, arrêts).
   Sources, dans l'ordre :
   - Londres : TfL Unified API (Journey Planner), gratuite, sans clé, « Powered by TfL Open Data ».
   - Ailleurs : Transitous (moteur MOTIS, horaires officiels GTFS des réseaux), si Transport.config.transitous est vrai
     et qu'un contact est rempli. Ses conditions (https://transitous.org/api/) : usage non commercial, code de l'appli
     publié sous licence libre (Escale : GPL-3.0), User-Agent avec le nom, la version et un contact (posé par
     MainActivity.java, qui lit config.contact ci-dessous au moment de la compilation), lien visible vers
     https://transitous.org/sources/ et mention OpenStreetMap, et rester léger : au-delà de 720 calculs (/plan) par
     jour pour toute l'appli, il faut les prévenir. D'où : un calcul seulement quand le voyageur touche « Voir les
     lignes » (jamais en faisant défiler), un plafond par téléphone (config.parJour), 7 jours de cache.
   - Noms en anglais (Japon, Chine, Grèce…) : ceux des données. Si le réseau donne déjà « 田原町 Tawaramachi », on
     sépare ; sinon on demande le trajet (/trip, pas /plan) en anglais (language=en, traductions GTFS), gardé 60 jours.
   - Marche : OSRM piéton de FOSSGIS (routing.openstreetmap.de, OpenStreetMap), 1 requête/s au plus.
   - Sans réseau ni source : estimation à vol d'oiseau (× 1,3), marquée « environ », et le lien Google Maps.
   Couleurs absentes des données (métro de Londres) : table tirée de Wikidata (CC0). Rien n'est inventé : sans
   donnée, pas de couleur ni de direction. */
const Transport = (() => {
  const config = {
    transitous: true,       /* voir les conditions ci-dessus */
    tfl: true,
    /* CONTACT DU USER-AGENT (demandé par Transitous) : l'adresse publique du dépôt, par ex. sa page « Issues ».
       À REMPLIR quand le dépôt existera (une seule ligne, voir README.md) ; app/build.gradle.kts la relit d'ici. */
    contact: 'contact-a-remplir.invalid',
    parJour: 30,            /* calculs Transitous (/plan) au plus par téléphone et par jour */
    piedSeul: 15,           /* marche réelle jusqu'à 15 min : à pied, sans chercher de transports */
    delai: 9000
  };
  const NAV = typeof window !== 'undefined';
  const UA = () => 'EscaleApp/1.2 (fr.escale.voyage' + (config.contact ? '; ' + config.contact : '') + ')';

  /* Couleurs du métro de Londres (absentes des données TfL et du GTFS britannique) : Wikidata, propriété P465. */
  const COULEURS_LONDRES = {
    bakerloo: '894E25', central: 'DC241F', circle: 'FFCE00', district: '007D32', 'hammersmith & city': 'F4A9BE',
    jubilee: 'A1A5A7', metropolitan: '9B0058', northern: '000000', piccadilly: '0019A8', victoria: '0098D8', 'waterloo & city': '93CEBA'
  };
  /* Métro d'Athènes (STASY, « Urban Rail Transport S.A. » ; couleurs absentes du GTFS) : Wikidata, P465. */
  const COULEURS_ATHENES = { m1: '007A33', m2: 'DA291C', m3: '10069F' };

  const EMOJI = { marche: '🚶', metro: '🚇', tram: '🚊', bus: '🚌', train: '🚆', ferry: '⛴️', funiculaire: '🚡' };
  const LIB = { metro: 'Métro', tram: 'Tram', bus: 'Bus', train: 'Train', ferry: 'Bateau', funiculaire: 'Funiculaire' };

  function distKm(a, b){
    const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(x));
  }
  const piedEstime = (a, b) => Math.max(1, Math.round(distKm(a, b) * 1.3 / 4.5 * 60));

  /* ---------- Cache (localStorage, sinon mémoire) ---------- */
  const MEM = new Map();
  const stock = {
    get(k){ try { if(typeof localStorage !== 'undefined'){ const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } } catch(e){} return MEM.get(k) || null; },
    set(k, v){ try { if(typeof localStorage !== 'undefined'){ localStorage.setItem(k, JSON.stringify(v)); return; } } catch(e){ nettoyer(); } MEM.set(k, v); }
  };
  /* Place pleine : on retire les plus vieux trajets enregistrés. */
  function nettoyer(){
    try {
      const k = []; for(let i = 0; i < localStorage.length; i++){ const n = localStorage.key(i); if(n && n.startsWith('tr1:')) k.push(n); }
      k.map(n => [n, (stock.get(n) || {}).t || 0]).sort((a, b) => a[1] - b[1]).slice(0, Math.ceil(k.length / 2)).forEach(x => localStorage.removeItem(x[0]));
    } catch(e){}
  }
  const c4 = p => (+p.lat).toFixed(4) + ',' + (+p.lon).toFixed(4);
  /* Coordonnées d'un arrêt, si la source les donne (pour ouvrir ce tronçon dans Maps). */
  const pt = s => s && isFinite(s.lat) && isFinite(s.lon) && s.lat !== null ? { lat: +s.lat, lon: +s.lon } : null;

  /* ---------- Réseau : une requête à la fois par service, avec un écart minimal ---------- */
  const FILES = {};
  function enFile(nom, ecart, f){
    const q = FILES[nom] || (FILES[nom] = { p: Promise.resolve(), der: 0 });
    const r = q.p.then(async () => {
      const att = q.der + ecart - Date.now();
      if(att > 0) await new Promise(ok => setTimeout(ok, att));
      try { return await f(); } finally { q.der = Date.now(); }
    });
    q.p = r.catch(() => {});
    return r;
  }
  async function getJSON(url){
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = setTimeout(() => ctl && ctl.abort(), config.delai);
    try {
      /* Dans l'appli, la WebView ne laisse pas fetch changer le User-Agent : MainActivity.java y ajoute déjà
         « EscaleApp/<version> (fr.escale.voyage; <contact>) ». Sous node, on le dit nous-mêmes. */
      const r = await Transport.fetch(url, { signal: ctl ? ctl.signal : undefined, headers: NAV ? {} : { 'User-Agent': UA() } });
      if(!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }
  const horsLigne = () => typeof navigator !== 'undefined' && navigator.onLine === false;

  /* ---------- Noms lisibles ---------- */
  /* Écritures non latines : grec, cyrillique, arménien, hébreu, arabe, indiennes, thaï, lao, birman, géorgien,
     khmer, japonais, chinois, coréen. */
  const NONLAT = /[Ͱ-Ͽἀ-῿Ѐ-ԯ԰-֏֐-׿؀-ۿݐ-ݿࢠ-ࣿऀ-෿฀-໿က-႟Ⴀ-ჿᄀ-ᇿក-៿぀-ヿ㄰-㆏㐀-䶿一-鿿가-힯豈-﫿ｦ-ﾟ]/;
  /* Bangkok : les données écrivent « สนามหลวง;Sanam Luang » (thaï;anglais) → [nom local, nom latin], sinon null. */
  function double(s){
    const p = String(s || '').split(';').map(x => x.trim());
    if(p.length !== 2) return null;
    const [x, y] = NONLAT.test(p[0]) ? p : [p[1], p[0]];
    return NONLAT.test(x) && !NONLAT.test(y) && /[A-Za-z]{2}/.test(y) ? [x, y] : null;
  }
  function propre(s){
    /* NFKC : chiffres pleine chasse du Japon (« 高７１ ») → chiffres ordinaires (« 高71 »). */
    s = String(s || '').normalize('NFKC').trim();
    if(!s) return '';
    /* Israël : « ville_destination » (« תל אביב יפו_קריית עתידים ») → « ville - destination ». */
    if(/[א-ת]/.test(s)) s = s.replace(/\s*_\s*/g, ' - ');
    const d = double(s);
    if(d) s = d[1];
    /* Japon, Chine… : « 田原町 Tawaramachi », « (普通 Local) 渋谷 Shibuya » → la partie en lettres latines. */
    if(NONLAT.test(s)){
      const lat = s.replace(/\([^)]*\)/g, ' ').replace(/[^\x20-\x7eÀ-ɏḀ-ỿ]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s/|,.·:–-]+|[\s/|,.·:–-]+$/g, '').trim();
      if(/[A-Za-z]{3}/.test(lat)) s = lat;
    }
    s = s.replace(/\s+(Underground|Rail|DLR|Overground)\s+Station$/i, '').replace(/\s+\((Elizabeth line|Circle Line|[A-Z][a-z]+ line)\)$/, '').replace(/\s+\((Berlin|London|Wien|München|Hamburg)\)$/i, '')
      .replace(/\s+Bhf$/, '').replace(/^(S\+U|S|U)\s+(?=[A-ZÄÖÜ])/, '').replace(/\s+-\s+Final de trajecte$/i, '').replace(/\s{2,}/g, ' ');
    /* TOUT EN CAPITALES (Rome, Florence) → capitale à chaque mot, sauf les sigles entre parenthèses
       et les numéros de ligne (« CTA 1090 » au Caire reste tel quel). */
    if(s.length > 3 && s === s.toUpperCase() && /[A-Z]{3}/.test(s) && !/^[A-Z]{2,5}[ -]?\d+[A-Z]?$/.test(s))
      s = s.replace(/\([^)]*\)|[^\s/()-]+/g, m => m[0] === '(' ? m : m.charAt(0) + m.slice(1).toLowerCase());
    return s;
  }

  const propreG = propre;

  /* Nom local (écriture non latine) d'un nom double « 田原町 Tawaramachi » / « (普通 Local) 渋谷 Shibuya » → « 田原町 », « 渋谷 ». */
  function localDe(s){
    s = String(s || '').normalize('NFKC').trim();
    if(!NONLAT.test(s)) return '';
    const d = double(s);
    if(d) return d[0];
    const sans =s.replace(/\([^)]*\)/g, ' ').split(/\s+/).filter(t => NONLAT.test(t)).join(' ').trim();
    return sans || s;
  }
  /* Deux noms, venant tous deux des données : { nom (latin si possible, affiché en grand), local (plus petit) }.
     loc : le nom donné par défaut ; en : le même nom demandé en anglais (traductions GTFS), s'il y en a un.
     Écriture latine (français, italien…) : jamais changée. Aucun nom latin : le nom local seul. */
  function nm(loc, en){
    const nom = propre(loc);
    if(!NONLAT.test(String(loc || ''))) return { nom, local: '' };
    if(!NONLAT.test(nom)) return { nom, local: localDe(loc) };
    let n = String(en || '').normalize('NFKC').trim();
    /* « (普通 Local) 渋谷 » → « (Local) Shibuya » : le type de train entre parenthèses n'est pas un nom. */
    if(/^\(/.test(String(loc).trim())) n = n.replace(/^\([^)]*\)\s*/, '');
    n = propre(n);
    if(!n || NONLAT.test(n) || !/[A-Za-z]{2}/.test(n)) return { nom, local: '' };
    return { nom: n, local: nom };
  }
  /* Langue du nom local (glyphes japonais, chinois ou coréens justes), d'après le fuseau de l'arrêt. */
  const LANGUE = { 'Asia/Tokyo': 'ja', 'Asia/Seoul': 'ko', 'Asia/Shanghai': 'zh-Hans', 'Asia/Chongqing': 'zh-Hans', 'Asia/Urumqi': 'zh-Hans',
    'Asia/Hong_Kong': 'zh-Hant', 'Asia/Macau': 'zh-Hant', 'Asia/Taipei': 'zh-Hant', 'Asia/Bangkok': 'th' };
  /* Sans fuseau : des kana, c'est du japonais ; du hangeul, du coréen. */
  const langue = (tz, noms) => LANGUE[tz || ''] || (/[぀-ヿ]/.test(noms.join('')) ? 'ja' : /[가-힯]/.test(noms.join('')) ? 'ko' : '');

  /* ---------- Couleur : nom en français simple à partir du code (bleu ciel, vert foncé…) ---------- */
  function nomCouleur(hex){
    if(!/^#?[0-9a-f]{6}$/i.test(hex || '')) return '';
    const n = parseInt(hex.replace('#', ''), 16), r = (n >> 16) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    let h = 0;
    if(d){ h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; }
    if(l < 0.12) return 'noir';
    if(l > 0.9 && s < 0.3) return 'blanc';
    if(s < 0.15) return l > 0.55 ? 'gris clair' : 'gris';
    let base;
    if(h < 12 || h >= 345) base = 'rouge';
    /* Orange pâle et terne (ligne Yūrakuchō de Tokyo, C1A470 « or ») : « doré », pas « orange ». */
    /* Orange sombre et peu vif (ligne JR Nara, B67C2B « brun ») : « marron ». */
    else if(h < 42) base = l < 0.35 || (l < 0.45 && mx < 0.75) ? 'marron' : s < 0.5 && l > 0.5 ? 'doré' : 'orange';
    else if(h < 68) base = l < 0.3 ? 'kaki' : 'jaune';
    else if(h < 165) base = 'vert';
    else if(h < 190) base = 'turquoise';
    else if(h < 205) base = 'bleu ciel';
    else if(h < 250) base = 'bleu';
    else if(h < 290) base = 'violet';
    else if(h < 330) base = l > 0.6 ? 'rose' : 'violet';
    else base = 'rose';
    if(base === 'bleu ciel' && l < 0.4) base = 'bleu';
    if(base === 'bleu' && l > 0.62) base = 'bleu ciel';
    if((base === 'vert' || base === 'bleu' || base === 'rouge' || base === 'violet') && l < 0.27) return base + ' foncé';
    if((base === 'vert' || base === 'violet') && l > 0.6) return base + ' clair';
    return base;
  }
  /* Texte lisible sur la couleur de la ligne (noir ou blanc), si les données ne le disent pas. */
  function texteSur(hex){
    const n = parseInt(hex, 16), y = (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255));
    return y > 150 ? '000000' : 'FFFFFF';
  }
  function avecCouleur(e, hex, txt){
    if(!/^[0-9a-f]{6}$/i.test(hex || '')) return e;
    e.couleur = '#' + hex.toUpperCase();
    e.couleurTexte = '#' + (/^[0-9a-f]{6}$/i.test(txt || '') ? txt : texteSur(hex)).toUpperCase();
    e.nomCouleur = nomCouleur(hex);
    return e;
  }

  /* ---------- Transitous (MOTIS) ---------- */
  function modeMotis(l){
    const t = l.routeType;
    if(t === 1 || t === 12 || (t >= 400 && t <= 405)) return 'metro';
    if(t === 0 || t === 5 || (t >= 900 && t <= 906)) return 'tram';
    if(t === 4 || t === 1000 || t === 1200) return 'ferry';
    if(t === 6 || t === 7 || t === 1300 || t === 1400) return 'funiculaire';
    if(t === 3 || t === 11 || (t >= 700 && t <= 800)) return 'bus';
    if(t === 2 || (t >= 100 && t <= 117)) return 'train';
    const m = String(l.mode || '');
    if(/SUBWAY|METRO/.test(m)) return 'metro';
    if(/TRAM/.test(m)) return 'tram';
    if(/BUS|COACH/.test(m)) return 'bus';
    if(/FERRY/.test(m)) return 'ferry';
    if(/FUNICULAR|AERIAL|CABLE/.test(m)) return 'funiculaire';
    return 'train';
  }
  const NOMS = ['ligne', 'nomLigne', 'direction', 'debut', 'fin', 'depuis', 'vers'];
  /* en : les noms du même trajet en anglais ({ from, to, tripFrom, tripTo, headsign, routeShortName, routeLongName, displayName }). */
  function etapeMotis(l, en){
    en = en || {};
    const mode = modeMotis(l), loc = {};
    const nom = (f, a, b) => { const d = nm(a, b); if(d.local && d.local !== d.nom) loc[f] = d.local; return d.nom; };
    const n_ = o => (o && o.name) || '';
    const lg = nm(l.routeLongName || '', en.routeLongName);
    let ligne = nom('ligne', String(l.routeShortName || l.displayName || '').trim(), en.routeShortName || en.displayName);
    const longue = lg.nom;
    /* Tokyo : « G » + « Tokyo Metro Ginza Line » → on garde aussi le nom de la ligne. */
    const brut = /\b(line|linie|línea|linha|ligne)\b/i.test(longue) ? longue.replace(/^Tokyo Metro\s+|^Toei\s+/i, '') : '';
    /* Annecy : « 13 » + « Ligne 13 - Colmyr / Piscine Patinoire » → le nom répète le numéro et les terminus : inutile. */
    const nomLigne = brut && ligne && new RegExp('(^|[^0-9A-Za-z])' + ligne.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^0-9A-Za-z]|$)').test(brut) ? '' : brut;
    /* « 東京メトロ銀座線 » à côté de « Ginza Line » : sans le nom de la compagnie, comme sur les panneaux. */
    if(nomLigne && lg.local) loc.nomLigne = lg.local.replace(/^(東京メトロ|都営)\s*/, '');
    if(!ligne && nomLigne){ ligne = nomLigne; if(loc.nomLigne) loc.ligne = loc.nomLigne; }
    const e = {
      mode, ligne: propre(ligne), nomLigne,
      direction: nom('direction', l.headsign || n_(l.tripTo), en.headsign || n_(en.tripTo)),
      debut: nom('debut', n_(l.tripFrom), n_(en.tripFrom)), fin: nom('fin', n_(l.tripTo), n_(en.tripTo)),
      depuis: nom('depuis', n_(l.from), n_(en.from)), vers: nom('vers', n_(l.to), n_(en.to)),
      de: pt(l.from), a: pt(l.to),
      arrets: (l.intermediateStops || []).length + 1,
      duree: Math.max(1, Math.round(l.duration / 60)),
      heure: l.startTime || null, reseau: l.agencyName || '', tempsReel: !!l.realTime
    };
    if(Object.keys(loc).length){ e.local = loc; e.lang = langue(l.from && l.from.tz, [l.routeLongName || '', l.agencyName || ''].concat(Object.values(loc))); }
    /* Un nom encore sans lettres latines : le trajet pourra être redemandé en anglais (voir anglais()). */
    if(l.tripId && NOMS.some(f => NONLAT.test(e[f] || ''))) Object.defineProperty(e, '_leg', { value: l, enumerable: false });
    /* Paris : les lignes A à E en train sont le RER. */
    if(mode === 'train' && /^[A-E]$/.test(e.ligne) && /IDFM/.test((l.from && l.from.stopId) || '')) e.libelle = 'RER';
    avecCouleur(e, l.routeColor, l.routeTextColor);
    if(!e.couleur && /London Underground/i.test(e.reseau)) avecCouleur(e, COULEURS_LONDRES[e.ligne.toLowerCase()]);
    if(!e.couleur && mode === 'metro' && /^Urban Rail Transport S\.?A\.?$/i.test(e.reseau)) avecCouleur(e, COULEURS_ATHENES[e.ligne.toLowerCase()]);
    return e;
  }
  function marcheMotis(l, i, n){
    const sortie = (l.steps || []).map(s => s.exit).find(Boolean) || '';
    const de = i ? nm(l.from && l.from.name) : { nom: '', local: '' }, va = i === n - 1 ? { nom: '', local: '' } : nm(l.to && l.to.name);
    const e = {
      mode: 'marche', duree: Math.max(1, Math.round(l.duration / 60)), distance: Math.round(l.distance || 0),
      depuis: de.nom, vers: va.nom,
      correspondance: i > 0 && i < n - 1, sortie
    };
    if(de.local || va.local){
      e.local = {}; if(de.local) e.local.depuis = de.local; if(va.local) e.local.vers = va.local;
      e.lang = langue(((i ? l.from : l.to) || {}).tz, [de.local, va.local]);
    }
    return e;
  }
  function lireMotis(j){
    const its = (j.itineraries || []).map(it => {
      const n = it.legs.length;
      const etapes = it.legs.map((l, i) => l.mode === 'WALK' ? marcheMotis(l, i, n) : etapeMotis(l))
        .filter((e, i, a) => !(e.mode === 'marche' && e.duree <= 1 && e.distance < 60 && (i === 0 || i === a.length - 1)));
      return { duree: Math.round(it.duration / 60), correspondances: it.transfers, depart: it.startTime, arrivee: it.endTime, etapes };
    }).filter(it => it.etapes.some(e => e.mode !== 'marche'));
    const dw = (j.direct || []).find(d => d.legs && d.legs.length === 1 && d.legs[0].mode === 'WALK');
    return { its, pied: dw ? { duree: Math.round(dw.duration / 60), distance: Math.round(dw.legs[0].distance || 0) } : null };
  }
  /* Compteur du jour (calculs /plan de ce téléphone) : au-delà de config.parJour, le lien Google Maps suffit. */
  function compter(){
    const k = 'trc:' + new Date().toISOString().slice(0, 10);
    let n = 0; try { n = +(typeof localStorage !== 'undefined' ? localStorage.getItem(k) : MEM.get(k)) || 0; } catch(e){}
    if(n >= config.parJour) throw new Error('plafond du jour atteint');
    try {
      if(typeof localStorage !== 'undefined'){
        for(let i = localStorage.length - 1; i >= 0; i--){ const x = localStorage.key(i); if(x && x.startsWith('trc:') && x !== k) localStorage.removeItem(x); }
        localStorage.setItem(k, String(n + 1));
      } else MEM.set(k, n + 1);
    } catch(e){}
  }
  async function transitous(a, b, quand){
    compter();
    const u = `https://api.transitous.org/api/v5/plan?fromPlace=${a.lat},${a.lon}&toPlace=${b.lat},${b.lon}&time=${encodeURIComponent(quand.toISOString())}&detailedTransfers=false&numItineraries=4`;
    return lireMotis(await enFile('transitous', 400, () => getJSON(u)));
  }
  /* Noms en anglais du trajet choisi : un appel /trip?language=en par ligne encore écrite sans lettres latines
     (pas /plan : ne compte pas dans les 720 calculs), gardé 60 jours. Échec : les noms locaux restent. */
  async function anglais(it){
    if(!it || !it.etapes) return;
    const vus = new Map();
    for(const e of it.etapes){
      const l = e._leg;
      if(!l) continue;
      const id = o => (o && o.stopId) || '';
      const k = 'tr1:e:' + [l.routeId, id(l.from), id(l.to), id(l.tripFrom), id(l.tripTo), l.headsign].join('|');
      let en = null;
      const c = stock.get(k);
      if(c && Date.now() - c.t < 60 * 864e5) en = c.r;
      else {
        try {
          const j = await enFile('transitous', 400, () => getJSON(`https://api.transitous.org/api/v5/trip?tripId=${encodeURIComponent(l.tripId)}&language=en`));
          const legs = (j && j.legs) || [];
          const t = legs.find(x => x.tripId === l.tripId) || legs[0];
          if(!t) continue;
          const noms = {};
          legs.forEach(x => [x.from, x.to, x.tripFrom, x.tripTo].concat(x.intermediateStops || []).forEach(s => { if(s && s.stopId && s.name) noms[s.stopId] = s.name; }));
          const p = s => ({ name: (s && noms[s.stopId]) || '' });
          en = { from: p(l.from), to: p(l.to), tripFrom: p(l.tripFrom), tripTo: p(l.tripTo),
            headsign: t.headsign || '', routeShortName: t.routeShortName || '', routeLongName: t.routeLongName || '', displayName: t.displayName || '' };
          stock.set(k, { t: Date.now(), r: en });
        } catch(x){ continue; }
      }
      const f = etapeMotis(l, en);
      NOMS.forEach(n => { e[n] = f[n]; });
      if(f.local){ e.local = f.local; e.lang = f.lang; }
      Object.keys(f.local || {}).forEach(n => { if(f.local[n] !== f[n]) vus.set(f.local[n], { nom: f[n], lang: f.lang }); });
    }
    /* La marche jusqu'à l'arrêt porte le même nom (mêmes données) : même traduction. */
    if(vus.size) it.etapes.forEach(e => {
      if(e.mode !== 'marche') return;
      ['depuis', 'vers'].forEach(n => { const v = vus.get(e[n]); if(v){ e.local = e.local || {}; e.local[n] = e[n]; e[n] = v.nom; e.lang = e.lang || v.lang; } });
    });
  }

  /* ---------- TfL (Londres) ---------- */
  const aLondres = p => p.lat > 51.28 && p.lat < 51.7 && p.lon > -0.52 && p.lon < 0.34;
  const MODE_TFL = { tube: 'metro', dlr: 'metro', 'elizabeth-line': 'train', overground: 'train', 'national-rail': 'train', tram: 'tram', bus: 'bus', coach: 'bus', 'river-bus': 'ferry', 'cable-car': 'funiculaire' };
  function lireTfl(j){
    /* TfL : « High Barnet Station », « Chancery Lane Station » → sans « Station » (Londres seulement). */
    const propre = s => propreG(s).replace(/\s+Station$/i, '');
    const its = (j.journeys || []).map(J => {
      const n = J.legs.length;
      const etapes = J.legs.map((l, i) => {
        const id = l.mode && l.mode.id;
        if(id === 'walking') return { mode: 'marche', duree: Math.max(1, l.duration), distance: Math.round(l.distance || 0), depuis: i ? propre(l.departurePoint.commonName) : '', vers: i === n - 1 ? '' : propre(l.arrivalPoint.commonName), correspondance: i > 0 && i < n - 1 };
        const o = (l.routeOptions || [])[0] || {};
        const e = {
          mode: MODE_TFL[id] || 'train', ligne: propre(o.name || ''), nomLigne: '',
          direction: propre((o.directions || [])[0] || ''), debut: '', fin: propre((o.directions || [])[0] || ''),
          depuis: propre(l.departurePoint.commonName), vers: propre(l.arrivalPoint.commonName),
          de: pt(l.departurePoint), a: pt(l.arrivalPoint),
          arrets: ((l.path && l.path.stopPoints) || []).length || null, duree: l.duration, heure: l.departureTime || null, reseau: 'TfL'
        };
        if(id === 'tube') avecCouleur(e, COULEURS_LONDRES[e.ligne.toLowerCase()]);
        return e;
      });
      return { duree: J.duration, correspondances: Math.max(0, etapes.filter(e => e.mode !== 'marche').length - 1), depart: J.startDateTime, arrivee: J.arrivalDateTime, etapes };
    }).filter(it => it.etapes.some(e => e.mode !== 'marche'));
    return { its, pied: null };
  }
  async function tfl(a, b, quand){
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
      .formatToParts(quand).reduce((o, x) => (o[x.type] = x.value, o), {});
    const u = `https://api.tfl.gov.uk/Journey/JourneyResults/${a.lat},${a.lon}/to/${b.lat},${b.lon}?mode=tube,dlr,overground,elizabeth-line,tram,bus,walking&date=${p.year}${p.month}${p.day}&time=${p.hour === '24' ? '00' : p.hour}${p.minute}`;
    return lireTfl(await enFile('tfl', 300, () => getJSON(u)));
  }

  /* ---------- Marche réelle (OSRM piéton, FOSSGIS) ---------- */
  async function pied(a, b){
    const k = 'tr1:q:' + c4(a) + ':' + c4(b), c = stock.get(k);
    const nonPied = () => Object.assign(new Error('pas de trajet à pied (bateau ou point isolé)'), { bateau: true });
    if(c && Date.now() - c.t < 60 * 864e5){ if(c.bateau) throw nonPied(); return c.r; }
    const u = `https://routing.openstreetmap.de/routed-foot/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=false&steps=true`;
    const j = await enFile('osrm', 1100, () => getJSON(u));
    const r0 = j && j.routes && j.routes[0];
    if(!r0) throw new Error('pas de trajet à pied');
    /* Le « piéton » d'OSRM prend aussi les bacs (île de la Liberté → Manhattan = « 51 min à pied ») : ce n'est pas une
       marche. Idem si le point de départ ou d'arrivée est à plus de 250 m du premier chemin (île, lieu sans accès). */
    if((r0.legs || []).some(l => (l.steps || []).some(s => s.mode === 'ferry')) || (j.waypoints || []).some(w => w.distance > 250)){
      stock.set(k, { t: Date.now(), r: null, bateau: true });
      throw nonPied();
    }
    const r = { duree: Math.max(1, Math.round(r0.duration / 60)), distance: Math.round(r0.distance) };
    stock.set(k, { t: Date.now(), r });
    return r;
  }

  /* ---------- Choix : le plus simple et le plus rapide ---------- */
  /* Une correspondance « coûte » 8 min (un trajet direct est plus simple), un bus 2 min (moins lisible qu'un métro),
     chaque minute de marche au-delà de 10 min, 1 min de plus. */
  const score = it => it.duree + 8 * it.correspondances + 2 * it.etapes.filter(e => e.mode === 'bus').length
    + it.etapes.filter(e => e.mode === 'marche').reduce((s, e) => s + Math.max(0, e.duree - 10), 0)
    /* Arrêts écrits seulement en japonais, chinois… (bus de Tokyo « 九段三丁目 ») : illisibles pour le voyageur, 6 min de plus. */
    + 6 * it.etapes.filter(e => e.mode !== 'marche' && !/[A-Za-zÀ-ɏ]/.test((e.depuis || '') + (e.vers || ''))).length;
  function aPied(w, approx){ return { duree: w.duree, etapes: [{ mode: 'marche', duree: w.duree, distance: w.distance || null, depuis: '', vers: '' }], correspondances: 0, approx: !!approx }; }

  const LIENS = {
    transitous: [{ texte: 'Itinéraires : Transitous (horaires officiels des réseaux)', lien: 'https://transitous.org/sources/' }, { texte: '© contributeurs OpenStreetMap', lien: 'https://www.openstreetmap.org/copyright' }],
    tfl: [{ texte: 'Powered by TfL Open Data', lien: 'https://tfl.gov.uk/info-for/open-data-users/' }],
    osrm: [{ texte: 'Marche : OSRM, © contributeurs OpenStreetMap', lien: 'https://www.openstreetmap.org/copyright' }],
    wikidata: [{ texte: 'Couleurs des lignes (Londres, Athènes) : Wikidata', lien: 'https://www.wikidata.org/' }]
  };
  /* Sans point de départ (a nul) : Google Maps part de la position du téléphone. */
  function lienMaps(a, b, mode){ return `https://www.google.com/maps/dir/?api=1${a ? `&origin=${a.lat},${a.lon}` : ''}&destination=${b.lat},${b.lon}&travelmode=${mode || 'transit'}`; }

  function dateDe(h){
    if(h instanceof Date) return h;
    if(typeof h === 'number' || (typeof h === 'string' && h)) { const d = new Date(h); if(!isNaN(d)) return d; }
    return new Date();
  }

  /* depart, arrivee : { lat, lon, nom } ; heure : Date, texte ISO ou rien (maintenant) ;
     o.demande : le voyageur a touché « Voir les lignes » (Transitous n'est appelé qu'à ce moment-là).
     → { duree, etapes[], correspondances, resume, source, approx, maps, attribution[], autre, aDemander } */
  async function itineraire(depart, arrivee, heure, o){
    const a = { lat: +depart.lat, lon: +depart.lon }, b = { lat: +arrivee.lat, lon: +arrivee.lon };
    if(!isFinite(a.lat) || !isFinite(b.lat)) throw new Error('coordonnées manquantes');
    const quand = dateDe(heure);
    const est = piedEstime(a, b);
    const calc0 = config.tfl && aLondres(a) && aLondres(b) ? 'tfl' : config.transitous && config.contact ? 'transitous' : null;
    /* Transitous sans geste du voyageur : pas de calcul (rien en faisant défiler), un bouton « Voir les lignes ». */
    const attendre = calc0 === 'transitous' && !(o && o.demande);
    const calc = attendre ? null : calc0;
    const kT = 'tr1:t:' + (calc0 || '-') + ':' + c4(a) + ':' + c4(b) + ':' + quand.toISOString().slice(0, 13);
    const fin = (r, source) => {
      r.source = source;
      r.maps = lienMaps(a, b, r.etapes.some(e => e.mode !== 'marche') || r.transports ? 'transit' : 'walking');
      r.resume = resume(r);
      r.attribution = [].concat(source === 'tfl' ? LIENS.tfl : source === 'transitous' ? LIENS.transitous : [],
        r.etapes.concat(r.autre ? r.autre.etapes : []).some(e => e.mode === 'marche') && source !== 'transitous' && !r.approx ? LIENS.osrm : [],
        r.etapes.concat(r.autre ? r.autre.etapes : []).some(e => e.reseau && /TfL|London Underground|^Urban Rail Transport/.test(e.reseau) && e.couleur) ? LIENS.wikidata : []);
      if(r.autre) r.autre.resume = resume(r.autre);
      return r;
    };
    const enCache = stock.get(kT);
    /* Horaires Transitous : gardés 7 jours (la clé porte déjà le jour et l'heure du départ) ; les autres, 1 jour. */
    const duree = enCache && enCache.r && enCache.r.source === 'transitous' ? 7 * 864e5 : 864e5;
    if(enCache && (horsLigne() || Date.now() - enCache.t < duree)) return Object.assign(enCache.r, { ancien: horsLigne() || undefined });
    if(horsLigne()) return fin(sansReseau(a, b, est), 'estimation');

    /* Tout près : la marche seule (15 min de marche réelle au plus), sans chercher de transports. */
    let bateau = false;   /* OSRM a répondu : pas de chemin à pied (île, bac) → ne jamais proposer la marche */
    if(est <= config.piedSeul + 8){
      let w = null; try { w = await pied(a, b); } catch(e){ bateau = !!(e && e.bateau); }
      if(!w && !bateau && est <= config.piedSeul) return fin(aPied({ duree: est }, true), 'estimation');
      if(w && (w.duree <= config.piedSeul || !calc0)) return fin(aPied(w), 'osrm');
    }
    let tr = null, w = null;
    const [rt, rw] = await Promise.allSettled([
      calc ? (calc === 'tfl' ? tfl(a, b, quand) : transitous(a, b, quand)) : Promise.resolve(null),
      est <= 60 ? pied(a, b) : Promise.resolve(null)
    ]);
    if(rt.status === 'fulfilled') tr = rt.value;
    if(rw.status === 'rejected' && rw.reason && rw.reason.bateau) bateau = true;
    w = rw.status === 'fulfilled' && rw.value ? rw.value : tr && tr.pied && !bateau ? tr.pied : null;
    /* À égalité : le moins de bus (métro, tram, train : couleur et direction plus faciles à suivre). */
    const nBus = it => it.etapes.filter(e => e.mode === 'bus').length;
    const best = tr && tr.its.length ? tr.its.slice().sort((x, y) => score(x) - score(y) || nBus(x) - nBus(y))[0] : null;
    let r;
    if(best){
      const wp = w || (!bateau && est <= 45 ? { duree: est, approx: true } : null);
      /* La marche gagne si elle est courte et presque aussi rapide, ou si les transports (correspondances comprises)
         ne font pas vraiment gagner de temps. */
      /* Aussi : 25 min de marche au plus quand les transports font déjà marcher la moitié du chemin (Annecy : bus de
         2 arrêts entre 13 min de marche, pour gagner 5 min). */
      const marcheDedans = best.etapes.filter(e => e.mode === 'marche').reduce((s, e) => s + e.duree, 0);
      if(wp && !wp.approx && ((wp.duree <= 20 && wp.duree <= best.duree + 8) || wp.duree <= score(best) - 3
        || (wp.duree <= 25 && wp.duree <= best.duree + 6 && marcheDedans * 2 >= wp.duree))){
        r = aPied(wp); r.autre = best;
      } else {
        r = best; if(wp && wp.duree <= 45) r.autre = aPied(wp, wp.approx);
      }
      if(calc === 'transitous') await anglais(best);
      r = fin(r, calc);
    } else if(w && w.duree <= 30){
      r = fin(aPied(w), 'osrm');
    } else {
      /* Pas de calcul en transports ici : on ne devine pas les lignes, Google Maps les montrera. */
      r = { duree: null, etapes: [], correspondances: null, transports: true };
      if(w || (!bateau && est <= 60)) r.autre = aPied(w || { duree: est }, !w);
      r = fin(r, w ? 'osrm' : 'lien');
    }
    if(attendre && (r.transports || est > config.piedSeul)){ r.aDemander = true; return r; }
    /* Transitous en panne (ou plafond du jour) : rien de gardé, on pourra réessayer. */
    if(calc === 'transitous' && rt.status === 'rejected') return r;
    if(!r.approx && (r.etapes.length || r.transports)) stock.set(kT, { t: Date.now(), r });
    return r;
  }
  function sansReseau(a, b, est){
    if(est <= 30) return aPied({ duree: est }, true);
    return { duree: null, etapes: [], correspondances: null, transports: true, approx: true, autre: est <= 60 ? aPied({ duree: est }, true) : null };
  }

  /* ---------- Textes : ce que l'appli affiche ---------- */
  const libelle = e => (e.libelle || LIB[e.mode] || '') + (e.ligne ? ' ' + e.ligne : '');
  /* Le nom local entre parenthèses, après le nom en anglais : « Shibuya (渋谷) ». */
  const ou = (e, f) => (e[f] || '') + (e.local && e.local[f] ? ' (' + e.local[f] + ')' : '');
  function resume(r){
    if(!r) return '';
    const v = r.etapes.filter(e => e.mode !== 'marche');
    if(!v.length) return r.transports ? 'En transports' : (r.approx ? 'Environ ' : '') + r.duree + ' min à pied';
    return v.map(libelle).join(' → ') + (r.duree ? ' · ' + r.duree + ' min' : '');
  }
  function texte(r){
    if(r.transports) return ['🚇 En transports : voir les lignes dans Google Maps ↗'].concat(r.autre ? ['ou ' + r.autre.resume] : []);
    const L = [], n = r.etapes.length;
    let dejaUn = false, attente = '';
    r.etapes.forEach((e, i) => {
      if(e.mode === 'marche'){
        /* Correspondance dans la même gare : dite avec la ligne suivante. */
        if(e.correspondance && (e.distance || 0) < 80 && !(e.depuis && e.vers && e.depuis !== e.vers)){ attente = ' à ' + ou(e, e.vers ? 'vers' : 'depuis') + ' (' + e.duree + ' min)'; return; }
        L.push(`🚶 ${r.approx ? 'Environ ' : ''}${e.duree} min à pied${e.vers ? ' jusqu\'à ' + ou(e, 'vers') : i === n - 1 && n > 1 ? ' jusqu\'à l\'arrivée' : ''}${e.sortie ? ' (sortie ' + e.sortie + ')' : ''}`);
        return;
      }
      L.push(`${dejaUn ? '🔁 Changement' + attente + ' : ' : EMOJI[e.mode] + ' '}${libelle(e)}${e.local && e.local.ligne ? ' (' + e.local.ligne + ')' : ''}${e.nomLigne && e.nomLigne !== e.ligne ? ' (' + e.nomLigne + (e.local && e.local.nomLigne ? ' ' + e.local.nomLigne : '') + ')' : ''}${e.nomCouleur ? ' ' + e.nomCouleur : ''}`
        + `${e.direction ? ' · direction ' + ou(e, 'direction') : ''}${e.debut && e.debut !== e.direction ? ' (départ de la ligne : ' + ou(e, 'debut') + ')' : ''}`
        + ` · ${e.arrets ? e.arrets + ' arrêt' + (e.arrets > 1 ? 's' : '') + ', ' : ''}${e.duree} min · ${ou(e, 'depuis')} → ${ou(e, 'vers')}`);
      dejaUn = true; attente = '';
    });
    if(r.autre) L.push('ou ' + r.autre.resume);
    return L;
  }

  /* ================= Affichage dans l'écran Programme (classes tr-, css/transport.css) =================
     programme-jour.js pose sur chaque trajet : data-tr="lat,lon|lat,lon" (+ jour, minute prévue, fuseau, nom).
     Le calcul se fait quand le trajet devient visible (ou au toucher), un seul à la fois, avec le cache.
     Tant qu'il n'est pas fait, ou s'il échoue, la ligne d'origine « X min à pied » + ↗ reste telle quelle. */
  const h_ = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nomStation = s => h_(String(s || '').replace(/ - /g, ' – '));
  /* Le nom local, plus petit, à côté du nom en anglais (pour le comparer aux panneaux). */
  const loc = (e, f) => e && e.local && e.local[f] ? ` <span class="tr-loc"${e.lang ? ` lang="${h_(e.lang)}"` : ''}>${h_(e.local[f])}</span>` : '';
  const nomL = (e, f) => nomStation(e[f]) + loc(e, f);
  const dTxt = m => m >= 60 ? Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') : '') : m + ' min';
  const tcEstime = (a, b) => Math.round(distKm(a, b) * 1.3 / 16 * 60 + 8);

  /* Contraste (WCAG) : le texte de la pastille reste lisible sur la couleur officielle. */
  function lum(hex){
    const n = parseInt(String(hex).replace('#', ''), 16), f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
    return .2126 * f(n >> 16) + .7152 * f(n >> 8 & 255) + .0722 * f(n & 255);
  }
  const contraste = (x, y) => { const a = lum(x), b = lum(y); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); };
  function teintes(e){
    if(!e || !e.couleur) return { st: '', cls: ' n' };
    const t = e.couleurTexte && contraste(e.couleur, e.couleurTexte) >= 4.5 ? e.couleurTexte
      : contraste(e.couleur, '#16161B') >= contraste(e.couleur, '#FFFFFF') ? '#16161B' : '#FFFFFF';
    const L = lum(e.couleur);
    return { st: `--lc:${e.couleur};--lt:${t}`, cls: L > .7 ? ' rc' : L < .12 ? ' rs' : '' };
  }
  /* Petite lettre du mode devant le numéro (« M », « Bus », « Tram », « RER ») ; rien si le numéro le dit déjà (S2, RE1, T3). */
  function lettre(e){
    const l = e.ligne || '';
    if(e.mode === 'metro') return /^(M|U)\d/i.test(l) ? '' : 'M';
    if(e.mode === 'bus') return 'Bus';
    if(e.mode === 'tram') return /^T\d/i.test(l) ? '' : 'Tram';
    if(e.mode === 'train') return e.libelle === 'RER' ? 'RER' : /^(S|RE|RB|R|IC|IR)\d/i.test(l) ? '' : 'Train';
    return EMOJI[e.mode] || '';
  }
  function badge(e, xl){
    const t = teintes(e), m = lettre(e), l = e.ligne || '';
    return `<span class="tr-b${t.cls}${xl ? ' xl' : ''}" style="${t.st}">${m ? `<i>${h_(m)}</i>` : ''}${l ? `<b>${h_(l)}</b>` : m ? '' : EMOJI[e.mode] || ''}</span>`;
  }
  const libLong = e => (e.libelle || LIB[e.mode] || '') + (e.ligne ? ' ' + e.ligne : '');
  const veh = r => (r && r.etapes || []).filter(e => e.mode !== 'marche');

  /* La ligne de résumé : 🚶6 › [M 13] › [Bus 30] › 🚶9 */
  function sequence(r){
    const p = [];
    r.etapes.forEach(e => {
      if(e.mode !== 'marche') p.push(badge(e));
      else if(!e.correspondance && e.duree >= 2) p.push(`<span class="tr-w">🚶${e.duree}</span>`);
    });
    return `<span class="tr-seq">${p.join('<span class="tr-sep">›</span>')}</span>`;
  }
  function directions(r){
    const d = veh(r).filter(e => e.direction).map(e => '→ ' + nomL(e, 'direction'));
    return d.length ? `<span class="tr-dir">${d.join(' <small>puis</small> ')}</span>` : '';
  }
  /* Puce « ou … » : l'autre façon d'y aller (ouvre Maps avec ce mode). */
  function puceAutre(r, o){
    const x = r.autre; if(!x || !o.b) return '';
    const v = veh(x);
    const quoi = v.length ? `${v.map(e => badge(e)).join(' ')} · ${dTxt(x.duree)}` : x.transports ? 'en transports' : `${x.approx ? 'environ ' : ''}${x.duree} min à pied`;
    return `<button class="tr-alt" data-trmaps="${h_(lienMaps(o.a, o.b, v.length || x.transports ? 'transit' : 'walking'))}">ou ${quoi}</button>`;
  }

  /* Le contenu de la ligne du trajet (à la place de « X min à pied ») : { tete, details, ouvrable }. */
  function bloc(r, o){
    o = o || {};
    const v = veh(r), maps = h_(r.maps || (o.a && o.b ? lienMaps(o.a, o.b, 'transit') : ''));
    const go = maps ? `<button class="pj-go" aria-label="Itinéraire dans Google Maps" data-trmaps="${maps}">↗</button>` : '';
    /* Transitous n'est appelé qu'au toucher : le bouton qui lance le calcul. */
    const voir = r.aDemander ? '<button class="tr-voir" data-trlignes>🚇 Voir les lignes</button>' : '';
    if(r.transports || !r.etapes.length){
      const de = o.depuis || o.a, est = de && o.b ? tcEstime(de, o.b) : null;
      return { ico: '🚇', ouvrable: false, details: '', tete: `<div class="pj-txt"><span class="pj-mn">${est ? '≈ ' + dTxt(est) + ' ' : ''}<small>en transports</small> <span class="tr-env">Environ</span></span>
        ${voir || '<span class="pj-sx">Les lignes : touche ↗ pour Maps</span>'}${puceAutre(r, o)}</div>${go}` };
    }
    if(!v.length){
      return { ico: '🚶', ouvrable: false, details: '', tete: `<div class="pj-txt"><span class="pj-mn">${r.approx ? '≈ ' : ''}${dTxt(r.duree)} <small>à pied</small>${r.approx ? ' <span class="tr-env">Environ</span>' : ''}</span>
        ${o.suite || ''}${puceAutre(r, o)}${voir}</div>${go}` };
    }
    const ouvre = !!o.ouvert || r.correspondances === 0;
    return { ico: EMOJI[v[0].mode] || '🚇', ouvrable: true, ouvert: ouvre, details: details(r, o),
      tete: `<button class="pj-txt tr-tog" data-trtog aria-expanded="${ouvre}"><span class="pj-mn">${dTxt(r.duree)} <small>en transports</small></span>
        ${sequence(r)}${directions(r)}<span class="tr-chev" aria-hidden="true">▼</span></button>${go}<div class="tr-sous">${puceAutre(r, o)}</div>` };
  }
  /* Les étapes dépliées : marche, ligne (monte à / carte / descends à), changement. */
  function details(r, o){
    const rows = [];
    let avant = null;
    const n = r.etapes.length;
    r.etapes.forEach((e, i) => {
      if(e.mode === 'marche'){
        if(e.correspondance){
          /* Sans distance (detailedTransfers=false), deux arrêts de noms différents : on marche de l'un à l'autre. */
          const loin = e.vers && ((e.distance || 0) >= 80 || (e.depuis && e.depuis !== e.vers));
          rows.push(chg(e.depuis ? nomL(e, 'depuis') : avant ? nomL(avant, 'vers') : '', loin ? `${e.duree} min à pied jusqu'à ${nomL(e, 'vers')}` : `${e.duree} min pour changer`));
        } else {
          const vers = e.vers ? `jusqu'à l'arrêt ${nomL(e, 'vers')}` : i === n - 1 && o.nom ? `jusqu'à ${h_(o.nom)}` : '';
          rows.push(`<div class="pj-row tr-m"><div class="pj-rail"><span class="pj-pied"><span>🚶</span></span></div><div class="tr-mt"><b>${e.duree} min à pied</b>${vers ? `<span>${vers}</span>` : ''}${e.sortie ? `<span>Sortie : ${h_(e.sortie)}</span>` : ''}</div></div>`);
        }
        avant = null;
        return;
      }
      if(avant) rows.push(chg(nomL(avant, 'vers'), ''));
      rows.push(trajetLigne(e, r, o));
      avant = e;
    });
    return rows.join('');
  }
  /* ou : déjà en HTML (nom + nom local). */
  function chg(ou, sous){
    return `<div class="pj-row tr-chg"><div class="pj-rail"><span class="tr-rond">🔁</span></div><div class="tr-chb"><b>Change${ou ? ' à ' + ou : ''}</b>${sous ? `<span>${sous}</span>` : ''}</div></div>`;
  }
  function trajetLigne(e, r, o){
    const t = teintes(e), coul = e.couleur && e.nomCouleur ? `<small>${h_(e.nomCouleur)}</small>` : '';
    const lien = h_(e.de && e.a ? lienMaps(e.de, e.a, 'transit') : r.maps || '');
    const va = e.debut && e.fin && e.debut !== e.fin ? `<span class="tr-dep">La ligne va de ${nomL(e, 'debut')} à ${nomL(e, 'fin')}</span>` : '';
    /* Nom de la ligne (« Ginza Line 銀座線 ») quand les données en donnent un, en plus du numéro. */
    const nl = e.nomLigne && e.nomLigne !== e.ligne ? `<span class="tr-nl">${h_(e.nomLigne)}${loc(e, 'nomLigne')}</span>` : e.local && e.local.ligne ? `<span class="tr-nl">${loc(e, 'ligne')}</span>` : '';
    return `<div class="pj-row tr-ride${t.cls}" style="${t.st}"><div class="pj-rail"><span class="tr-st a"></span><span class="tr-st b"></span></div><div class="tr-rb">
      <p class="tr-from"><small>Monte à</small><b>${nomL(e, 'depuis') || '—'}</b></p>
      <button class="tr-card" data-trmaps="${lien}"><span class="tr-l">${badge(e, true)}<span><b>${h_(libLong(e))}</b>${nl}${coul}</span></span>
        ${e.direction ? `<span class="tr-dir2"><small>Direction</small><b>${nomL(e, 'direction')}</b></span>` : ''}${va}
        <span class="tr-cnt">${e.arrets ? `<span><b>${e.arrets}</b> arrêt${e.arrets > 1 ? 's' : ''}</span>` : ''}<span><b>${e.duree}</b> min</span></span></button>
      <p class="tr-to"><small>Descends à</small><b>${nomL(e, 'vers') || '—'}</b></p></div></div>`;
  }

  /* L'heure à demander : le jour prévu à l'heure prévue, à l'heure de la ville (fuseau tz). Un jour passé ou à plus
     de 6 jours : le même jour de la semaine, dans les 7 jours qui viennent (les horaires publiés n'y vont pas toujours). */
  function heureLa(y, mo, d, min, tz){
    const utc = Date.UTC(y, mo, d, Math.floor(min / 60), Math.round(min % 60));
    if(!tz) return new Date(y, mo, d, Math.floor(min / 60), Math.round(min % 60));
    try {
      const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
        .formatToParts(new Date(utc)).reduce((o, x) => (o[x.type] = x.value, o), {});
      return new Date(utc - (Date.UTC(+p.year, p.month - 1, +p.day, +p.hour % 24, +p.minute) - utc));
    } catch(e){ return new Date(utc); }
  }
  function quand(jour, min, tz, maintenant){
    const now = maintenant || new Date();
    if(!jour || !isFinite(min)) return now;
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(jour));
    if(!m) return now;
    let y = +m[1], mo = +m[2] - 1, d = +m[3];
    let q = heureLa(y, mo, d, min, tz);
    const ecart = (q - now) / 864e5;
    if(ecart < -0.02 || ecart > 6.5){
      const j = new Date(Date.UTC(y, mo, d)).getUTCDay(), auj = new Date(now.getTime());
      for(let k = 0; k < 8; k++){
        const c = new Date(auj.getTime() + k * 864e5);
        if(c.getDay() !== j) continue;
        q = heureLa(c.getFullYear(), c.getMonth(), c.getDate(), min, tz);
        if(q >= now) break;
      }
      if(q < now) q = new Date(q.getTime() + 7 * 864e5);
    }
    return q;
  }
  /* Attributs posés par programme-jour.js sur la ligne d'un trajet. */
  function attrs(a, b, o){
    if(!a || !b || a.lat == null || b.lat == null) return '';
    o = o || {};
    const j = o.jour instanceof Date && !isNaN(o.jour) ? o.jour.getFullYear() + '-' + (o.jour.getMonth() + 1) + '-' + o.jour.getDate() : '';
    return ` data-tr="${a.lat},${a.lon}|${b.lat},${b.lon}"${j && isFinite(o.min) ? ` data-trj="${j}" data-trm="${Math.round(o.min)}"` : ''}${o.tz ? ` data-trtz="${h_(o.tz)}"` : ''}${o.nom ? ` data-trn="${h_(o.nom)}"` : ''}${o.ouvert ? ' data-trouv="1"' : ''}`;
  }

  /* ---------- Branchement dans la page ---------- */
  const DOM = typeof document !== 'undefined' && typeof window !== 'undefined';
  const lirePt = s => { const [la, lo] = String(s || '').split(',').map(Number); return isFinite(la) && isFinite(lo) ? { lat: la, lon: lo } : null; };
  const FILE = [];
  let occupe = false, io = null;
  function demander(el, vite){
    if(!el || el.__tr) return;
    el.__tr = 1;
    if(io) io.unobserve(el);
    /* La position peut mettre du temps : elle n'occupe pas la file des trajets. */
    if(el.dataset.trici){ preparerIci(el); return; }
    vite ? FILE.unshift(el) : FILE.push(el);
    suivant();
  }
  async function suivant(){
    if(occupe) return;
    const el = FILE.shift(); if(!el) return;
    occupe = true;
    try { if(el.isConnected) await calculer(el); } catch(e){}
    occupe = false;
    suivant();
  }
  async function calculer(el){
    const [a, b] = String(el.dataset.tr).split('|').map(lirePt);
    if(!a || !b) return;
    const r = await itineraire(a, b, quand(el.dataset.trj, +el.dataset.trm, el.dataset.trtz), { demande: el.dataset.trdem === '1' });
    if(el.isConnected) poser(el, r, { a, b, nom: el.dataset.trn, ouvert: el.dataset.trouv === '1' });
  }
  function poser(el, r, o){
    /* La phrase d'origine sous la durée (« Vers ton déjeuner »…), gardée telle quelle pour la marche. */
    /* (Seulement si la ligne d'origine était une marche : « Ou 24 min à pied » d'une estimation en transports ne vaut plus.) */
    if(el.__suite === undefined){
      const sx = el.querySelector('.pj-sx'), ic = el.querySelector('.pj-pied span');
      el.__suite = sx && ic && ic.textContent.trim() === '🚶' ? sx.outerHTML : '';
    }
    o.suite = el.__suite;
    const B = bloc(r, o);
    const rail = el.querySelector('.pj-rail'), wk = el.querySelector('.pj-wk');
    if(!wk) return;
    const ico = rail && rail.querySelector('.pj-pied span');
    if(ico) ico.textContent = B.ico;
    wk.innerHTML = B.tete;
    el.classList.add('tr');
    el.dataset.trfait = '1';
    const vieux = el.nextElementSibling;
    if(vieux && vieux.classList.contains('tr-det')) vieux.remove();
    if(B.ouvrable){
      const det = document.createElement('div');
      det.className = 'tr-det'; det.hidden = !B.ouvert; det.innerHTML = B.details;
      det.querySelectorAll('.pj-row').forEach((x, k) => { x.classList.add('in'); x.style.setProperty('--i', k); });
      el.after(det);
    }
    mentions(el.closest('.pj-tl'), r.attribution);
  }
  /* Les mentions des sources, une fois par journée, sous la frise : discrètes mais toujours visibles. */
  function mentions(tl, liste){
    if(!tl || !liste || !liste.length) return;
    let p = tl.nextElementSibling && tl.nextElementSibling.classList.contains('tr-src') ? tl.nextElementSibling : null;
    if(!p){ p = document.createElement('p'); p.className = 'tr-src'; tl.after(p); }
    const vus = p.__vus = p.__vus || new Map();
    liste.forEach(x => { if(!vus.has(x.texte)) vus.set(x.texte, x.lien); });
    p.innerHTML = [...vus].map(([t, l]) => `<button data-trmaps="${h_(l)}">${h_(t)}</button>`).join(' · ');
  }
  /* Jour même : depuis la position réelle vers la prochaine étape, en partant maintenant.
     Localisation déjà permise : tout de suite. Sinon un bouton (pas de demande d'autorisation sans geste). */
  let posOk = false;
  async function preparerIci(el){
    if(typeof navigator === 'undefined' || !navigator.geolocation) return;
    let permis = posOk;
    if(!permis) try { permis = navigator.permissions && (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted'; } catch(e){}
    if(permis) return calculerIci(el);
    if(!el.isConnected) return;
    el.innerHTML = '<button class="tr-moi" data-trmoi>📍 Itinéraire depuis où je suis</button>';
  }
  function calculerIci(el){
    const b = lirePt(el.dataset.trici);
    if(!b) return;
    return new Promise(ok => {
      let fini = false;
      const fin = () => { if(!fini){ fini = true; ok(); } };
      setTimeout(() => { if(!fini && el.querySelector('[data-trmoi]')) el.querySelector('[data-trmoi]').textContent = '📍 Position introuvable, réessaie'; fin(); }, 16000);
      navigator.geolocation.getCurrentPosition(async p => {
        posOk = true;
        try {
          const a = { lat: p.coords.latitude, lon: p.coords.longitude };
          /* Loin de la ville (plus de 30 km) : rien, le bouton « Y aller » suffit. */
          if(distKm(a, b) > 30){ if(el.isConnected) el.innerHTML = ''; }
          else if(el.isConnected){
            const r = await itineraire(a, b, new Date(), { demande: el.dataset.trdem === '1' });
            if(el.isConnected) poserIci(el, r, { a: null, depuis: a, b, nom: el.dataset.trn, ouvert: true });
          }
        } catch(e){}
        fin();
      }, () => { const m = el.querySelector('[data-trmoi]'); if(m) m.textContent = '📍 Position introuvable, réessaie'; fin(); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 120000 });
    });
  }
  function poserIci(el, r, o){
    const B = bloc(r, o);
    el.innerHTML = `<p class="tr-ik">Depuis ta position</p><div class="tr-ih">${B.tete}</div>${B.ouvrable ? `<div class="tr-det">${B.details}</div>` : ''}${r.attribution && r.attribution.length ? `<p class="tr-src">${r.attribution.map(x => `<button data-trmaps="${h_(x.lien)}">${h_(x.texte)}</button>`).join(' · ')}</p>` : ''}`;
    el.querySelectorAll('.pj-row').forEach(x => x.classList.add('in'));
    const t = el.querySelector('[data-trtog]'); if(t){ t.removeAttribute('data-trtog'); t.setAttribute('aria-expanded', 'true'); }
    el.hidden = false;
  }
  function basculer(btn){
    const row = btn.closest('.pj-row'), det = row && row.nextElementSibling;
    if(!det || !det.classList.contains('tr-det')) return;
    const ouvrir = det.hidden;
    /* Un seul trajet déplié à la fois (dans la journée). */
    if(ouvrir){
      const tl = row.closest('.pj-tl');
      if(tl) tl.querySelectorAll('.tr-det:not([hidden])').forEach(d => { d.hidden = true; const t = d.previousElementSibling && d.previousElementSibling.querySelector('[data-trtog]'); if(t) t.setAttribute('aria-expanded', 'false'); });
    }
    det.hidden = !ouvrir;
    btn.setAttribute('aria-expanded', String(ouvrir));
  }
  function observer(racine){
    const els = racine.querySelectorAll ? racine.querySelectorAll('[data-tr]:not([data-trfait]), [data-trici]') : [];
    els.forEach(el => {
      if(el.__tr) return;
      if(io) io.observe(el); else demander(el);
    });
  }
  if(DOM){
    if(typeof IntersectionObserver !== 'undefined')
      io = new IntersectionObserver(es => es.filter(e => e.isIntersecting).sort((x, y) => x.boundingClientRect.top - y.boundingClientRect.top).forEach(e => demander(e.target)), { rootMargin: '200px 0px' });
    document.addEventListener('click', e => {
      const m = e.target.closest && e.target.closest('[data-trmaps]');
      if(m && m.dataset.trmaps){ e.preventDefault(); try { if(typeof tap === 'function') tap(); } catch(x){} if(typeof ouvrir === 'function') ouvrir(m.dataset.trmaps); else window.open(m.dataset.trmaps, '_blank'); return; }
      const moi = e.target.closest && e.target.closest('[data-trmoi]');
      if(moi){ try { if(typeof tap === 'function') tap(); } catch(x){} moi.textContent = '📍 Je cherche où tu es…'; calculerIci(moi.closest('[data-trici]')); return; }
      /* « Voir les lignes » : le seul moment où Transitous calcule (le résultat est gardé 7 jours). */
      const vl = e.target.closest && e.target.closest('[data-trlignes]');
      if(vl){
        try { if(typeof tap === 'function') tap(); } catch(x){}
        const ici = vl.closest('[data-trici]'), row = ici || vl.closest('[data-tr]');
        if(!row) return;
        row.dataset.trdem = '1';
        vl.disabled = true; vl.textContent = '🚇 Je cherche les lignes…';
        if(ici) calculerIci(ici);
        else { delete row.dataset.trfait; row.__tr = 0; demander(row, true); }
        return;
      }
      const t = e.target.closest && e.target.closest('[data-trtog]');
      if(t){ try { if(typeof tap === 'function') tap(); } catch(x){} basculer(t); return; }
      /* Toucher un trajet pas encore calculé : on le calcule tout de suite. */
      const w = e.target.closest && e.target.closest('[data-tr]:not([data-trfait])');
      if(w && !e.target.closest('.pj-go')) demander(w, true);
    });
    const lancer = () => {
      observer(document);
      if(typeof MutationObserver !== 'undefined'){
        let att = 0;
        new MutationObserver(() => { if(!att) att = requestAnimationFrame(() => { att = 0; observer(document); }); }).observe(document.body, { childList: true, subtree: true });
      }
    };
    if(document.body) lancer(); else document.addEventListener('DOMContentLoaded', lancer);
  }

  return { config, itineraire, lienMaps, nomCouleur, propre, texte, resume, lireMotis, lireTfl, piedEstime,
    bloc, attrs, quand, teintes, contraste,
    fetch: (u, o) => fetch(u, o) };
})();
