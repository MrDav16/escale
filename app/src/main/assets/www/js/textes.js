/* Escale — les textes du Programme, fabriqués par des RÈGLES (aucune IA, aucun texte inventé).
   Repris de la maquette validée (textes-visite.js et microtextes-web.js) :
   accroche et conseils d'une visite, libellé précis du lieu, titre et type de journée, clou du jour,
   rythme, phrases de marche, arrivée, départ, temps libre, journée sans visite, idées de repas.
   Toutes les fonctions sont pures et acceptent des données incomplètes (voyages déjà enregistrés).
   Elles lisent les deux formes de données : celle de Plan.programme (desc, cat, aprem, km, img)
   et celle des exports d'essai (description, categorie, apres_midi, km_a_pied, photo, duree_min). */
'use strict';

const Textes = (() => {
  const MAX_ACCROCHE = 80;   // 2 lignes au plus sur un téléphone
  const MIN_ACCROCHE = 18;   // en dessous, la coupe a perdu le sens
  const MAX_CONSEIL = 55;
  const MAX_CONSEILS = 2;

  /* ================================================================ outils */
  const sansAccent = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const majuscule = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
  const espaces = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const echap = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const nombre = x => typeof x === 'number' && isFinite(x);

  /* Champs : les deux formes de données. */
  const descDe = o => (o && (o.desc != null ? o.desc : o.description)) || '';
  const catDe = o => (o && (o.cat || o.categorie)) || '';
  const photoDe = o => (o && (o.img || o.photo)) || null;
  function dureeDe(o){
    if(!o) return 0;
    if(nombre(o.duree_min)) return o.duree_min;
    if(typeof Plan !== 'undefined' && Plan && typeof Plan.duree === 'function'){ try { return Plan.duree(o) || 0; } catch(e){ return 0; } }
    return 0;
  }
  const matinDe = j => (j && Array.isArray(j.matin) ? j.matin : []);
  const apremDe = j => (j && (Array.isArray(j.aprem) ? j.aprem : Array.isArray(j.apres_midi) ? j.apres_midi : [])) || [];
  const visitesDe = j => matinDe(j).concat(apremDe(j)).filter(Boolean);
  const kmDe = j => { const k = j && (nombre(j.km_a_pied) ? j.km_a_pied : j.km); return nombre(k) ? k : 0; };
  function destDe(d){
    if(!d) return { nom: '', pays: '' };
    if(typeof d === 'string') return { nom: d, pays: '' };
    return { nom: d.nom || d.name || '', pays: d.pays || d.country || '' };
  }
  /* Types de demi-journée de Plan.programme : arrivee, soir, nuit, depart, depart-tot, depart-court, depart-tard, court. */
  const estArrivee = j => !!j && /^(arrivee|soir|nuit)$/.test(j.demi || '');
  const estDepart = j => !!j && /^depart/.test(j.demi || '');
  const estAllerRetour = j => !!j && j.demi === 'court';

  /* ================================================================ heures et durées (un seul format : « 12 h 15 ») */
  const r5 = m => Math.round(m / 5) * 5;
  function hm(min){
    if(!nombre(min)) return '';
    const m = r5(min), h = Math.floor(m / 60) % 24, mm = m % 60;
    return h + ' h' + (mm ? ' ' + String(mm).padStart(2, '0') : '');
  }
  const heureH = h => nombre(h) ? hm(h * 60) : '';
  function duree(min){
    if(!nombre(min) || min <= 0) return '';
    if(min < 60) return min + ' min';
    const h = Math.floor(min / 60), r = min % 60;
    return r ? h + ' h ' + String(r).padStart(2, '0') : h + ' h';
  }
  const km = k => String(Math.round((k || 0) * 10) / 10).replace('.', ',') + ' km';

  /* ================================================================ articles français (le / la / l' / rien) */
  const FEM = /^(eglise|cathedrale|chapelle|basilique|tour|gare|librairie|casa|rua|rue|place|praca|piazza|fontaine|maison|villa|plage|porte|galerie|halle|abbaye|citadelle|forteresse|cite|colline|cascade|grotte|baie|promenade|via|piscine|synagogue|mosquee)\b/;
  const MASC = /^(pont|ponte|palais|palacio|palazzo|musee|museu|museo|marche|mercado|mercato|chateau|castello|castelo|jardin|parc|theatre|teatro|monastere|mosteiro|couvent|convento|quai|port|belvedere|miradouro|quartier|cimetiere|phare|fort|lac|mont|duomo|chiostro|cloitre)\b/;
  function genreNom(nom){ const n = sansAccent(nom).replace(/^(l'|le |la |les )/, ''); return FEM.test(n) ? 'f' : MASC.test(n) ? 'm' : null; }
  const voyelle = s => /^[aeiouyh]/i.test(sansAccent(s));
  const sansArticle = nom => String(nom || '').replace(/^(L'|Le |La |Les )/i, '');
  /* Genre inconnu mais article dans le nom (« La Bastille ») : on garde cet article, en minuscule. */
  const articleDe = nom => { const m = /^(l'|le |la |les )/i.exec(String(nom || '')); return m ? m[1].toLowerCase() : ''; };
  function le(nom){ const g = genreNom(nom), n = sansArticle(nom); if(!g) return articleDe(nom) + n; if(voyelle(n)) return "l'" + n; return (g === 'f' ? 'la ' : 'le ') + n; }
  function de(nom){
    const g = genreNom(nom), n = sansArticle(nom), ar = articleDe(nom);
    if(!g) return ar === 'le ' ? 'du ' + n : ar === 'les ' ? 'des ' + n : ar ? 'de ' + ar + n : (voyelle(n) ? "d'" : 'de ') + n;
    if(voyelle(n)) return "de l'" + n; return g === 'f' ? 'de la ' + n : 'du ' + n;
  }
  function a(nom){
    const g = genreNom(nom), n = sansArticle(nom), ar = articleDe(nom);
    if(!g) return ar === 'le ' ? 'au ' + n : ar === 'les ' ? 'aux ' + n : 'à ' + ar + n;
    if(voyelle(n)) return "à l'" + n; return g === 'f' ? 'à la ' + n : 'au ' + n;
  }

  /* ================================================================ anglais (Wikidata) */
  const MOTS_EN = /\b(the|in|of|and|is|with|island|palace|theatre|theater|ancient|church|built|city|italy|sicily|located|old|town|street|building|square|castle|tower|bridge|museum|park|beach)\b/gi;
  function estAnglais(t){
    if(!t) return false;
    const mots = String(t).split(/\s+/).length;
    const n = (String(t).match(MOTS_EN) || []).length;
    return n >= 2 || (mots <= 4 && n >= 1 && /\b(in|of)\b/i.test(t));
  }
  const NOMS_EN = {
    island: ['île', 'f'], palace: ['palais', 'm'], theatre: ['théâtre', 'm'], theater: ['théâtre', 'm'],
    church: ['église', 'f'], bridge: ['pont', 'm'], castle: ['château', 'm'], cathedral: ['cathédrale', 'f'],
    museum: ['musée', 'm'], square: ['place', 'f'], park: ['parc', 'm'], tower: ['tour', 'f'],
    monastery: ['monastère', 'm'], beach: ['plage', 'f'], garden: ['jardin', 'm'], fortress: ['forteresse', 'f'],
    building: ['bâtiment', 'm'], street: ['rue', 'f'], market: ['marché', 'm'], villa: ['villa', 'f'],
    amphitheatre: ['amphithéâtre', 'm'], temple: ['temple', 'm'], fountain: ['fontaine', 'f']
  };
  const ADJ_EN = {
    ancient: ['antique', 'antique'], medieval: ['médiéval', 'médiévale'], greek: ['grec', 'grecque'],
    roman: ['romain', 'romaine'], baroque: ['baroque', 'baroque'], gothic: ['gothique', 'gothique'],
    historic: ['historique', 'historique'], norman: ['normand', 'normande'], byzantine: ['byzantin', 'byzantine'],
    arab: ['arabe', 'arabe'], natural: ['naturel', 'naturelle'], royal: ['royal', 'royale']
  };
  /* Ordre français : nationalité ou style avant l'époque (« théâtre grec antique »). */
  const ORDRE_ADJ = ['greek', 'roman', 'norman', 'byzantine', 'arab', 'royal', 'baroque', 'gothic', 'natural', 'historic', 'ancient', 'medieval'];
  function traduireType(t){
    const s = String(t || '').toLowerCase();
    const m = s.match(/^([a-z\s-]+?)\s+(?:in|of|at|on|near)\b/) || s.match(/^([a-z\s-]+)$/);
    if(!m) return null;
    const mots = m[1].trim().split(/\s+/);
    const nom = mots.pop();
    if(!Object.prototype.hasOwnProperty.call(NOMS_EN, nom)) return null;
    const [type, g] = NOMS_EN[nom];
    const adj = mots.filter(x => ADJ_EN[x]).sort((x, y) => ORDRE_ADJ.indexOf(x) - ORDRE_ADJ.indexOf(y)).map(x => ADJ_EN[x][g === 'f' ? 1 : 0]);
    return { type, adj, g };
  }
  /* Nom affiché : un nom anglais de Wikidata passe en français, et le nom local de la ville prend
     l'orthographe de la destination (« Ancient theatre of Taormina » → « Théâtre antique de Taormine »). */
  function nomAffiche(nom, ville){
    const n = espaces(nom);
    if(!n) return '';
    const vf = lieu => ville && sansAccent(lieu).slice(0, 6) === sansAccent(ville).slice(0, 6) ? ville : lieu;
    const m = n.match(/^([A-Za-z\s]+?)\s+of\s+(.+)$/);
    if(m && estAnglais(n)){
      const tr = traduireType(m[1]);
      if(tr) return majuscule([tr.type].concat(tr.adj).join(' ')) + ' de ' + vf(m[2]);
    }
    const R = [[/^(.+) Cathedral$/, x => 'Cathédrale de ' + vf(x)], [/^(.+) Museum$/, x => 'Musée ' + x]];
    for(const [re, f] of R){ const r = n.match(re); if(r && estAnglais(n)) return f(r[1]); }
    /* Un titre commence par une majuscule (« la Bastille » → « La Bastille »). */
    return majuscule(n);
  }

  /* ================================================================ libellé précis du lieu (au lieu de « Monument » partout) */
  // [motif sur le nom sans accents, emoji, libellé, fond clair, couleur foncée]
  const GENRES = [
    [/\b(isola|ile|ilha|island|ilot)\b/, '🏝️', 'Île', '#A9E6F2', '#1C7FA6'],
    [/\b(plage|praia|spiaggia|playa|beach)\b/, '🏖️', 'Plage', '#A9E6F2', '#1C7FA6'],
    [/\b(pont|ponte|puente|bridge)\b/, '🌉', 'Pont', '#BFD4FF', '#2E6BFF'],
    [/\b(cathedrale|catedral|cattedrale|duomo|cathedral)\b/, '⛪', 'Cathédrale', '#FFD0B8', '#B3301A'],
    [/\b(eglise|igreja|chiesa|iglesia|church|chapelle|capela|cappella|basilique|basilica)\b/, '⛪', 'Église', '#FFD0B8', '#B3301A'],
    [/\b(monastere|mosteiro|monastero|abbaye|abbazia|couvent|convento)\b/, '⛪', 'Monastère', '#FFD0B8', '#B3301A'],
    [/\b(tour|torre|tower)\b/, '🗼', 'Tour', '#FFD0B8', '#B3301A'],
    [/\b(chateau|castelo|castello|castillo|castle|forteresse|fortezza|citadelle)\b/, '🏰', 'Château', '#FFE08A', '#C98A00'],
    [/\bvilla\b/, '🏛️', 'Villa', '#C2E8B0', '#3E8E2E'],
    [/\b(palais|palacio|palazzo|palace)\b/, '🏰', 'Palais', '#FFE08A', '#C98A00'],
    [/\b(colisee|colosseo|colosseum|amphitheatre|anfiteatro|arenes)\b/, '🏟️', 'Amphithéâtre', '#FFD0B8', '#B3301A'],
    [/\b(theatre|teatro|theater)\b/, '🎭', 'Théâtre', '#FFD0B8', '#B3301A'],
    [/\bgare\b/, '🚉', 'Gare', '#D6CCF5', '#6B3FA0'],
    [/\blibrairie\b/, '📚', 'Librairie', '#D6CCF5', '#6B3FA0'],
    [/\b(marche|mercado|mercato|market|halles?)\b/, '🧺', 'Marché', '#FFE08A', '#C26A00'],
    [/\b(musee|museu|museo|museum)\b/, '🖼️', 'Musée', '#D6CCF5', '#6B3FA0'],
    [/^(arc|arco)\b/, '🏛️', 'Arc', '#FFD0B8', '#B3301A'],
    [/\b(forum|foro|domus|thermes|terme|termas|ruines?)\b/, '🏛️', 'Site antique', '#FFD0B8', '#B3301A'],
    [/\b(belvedere|miradouro|mirador|panorama)\b/, '🌅', 'Point de vue', '#BFD4FF', '#2E6BFF'],
    [/\b(jardin|jardim|giardino|parc|parque|parco|garden|park)\b/, '🌳', 'Parc', '#C2E8B0', '#3E8E2E'],
    [/^(rua|rue|via|calle|flaner)\b/, '🧭', 'Balade', '#A8E3CF', '#0B7A60']
  ];
  const LIB_CAT = {
    monument: ['🏛️', 'Monument', '#FFD0B8', '#B3301A'], musee: ['🖼️', 'Musée', '#D6CCF5', '#6B3FA0'],
    marche: ['🧺', 'Marché', '#FFE08A', '#C26A00'], quartier: ['🧭', 'Balade', '#A8E3CF', '#0B7A60'],
    parc: ['🌳', 'Parc', '#C2E8B0', '#3E8E2E'], nature: ['🌿', 'Nature', '#C2E8B0', '#3E8E2E'],
    vue: ['🌅', 'Point de vue', '#BFD4FF', '#2E6BFF']
  };
  /* Renvoie { e, t, c1, c2 } : emoji, libellé, fond clair et couleur foncée (fond dégradé quand la photo manque). */
  /* Églises sans le mot « église » : Saint-Pierre, Santa Maria…, São Francisco, Notre-Dame (sauf quartier, parc…). */
  const SAINT = /^(saint|sainte|saints|santa|santo|santi|san|sao|notre[- ]dame|st|ste)\b/;
  const estSaint = (n, cat) => SAINT.test(n) && !/^(quartier|parc|nature|vue|marche|plage)$/.test(cat || '');
  const EGLISE = GENRES.find(x => x[2] === 'Église');
  function libelle(o, nom){
    const n = sansAccent([nom, o && o.nom].filter(Boolean).join(' '));
    const g = GENRES.find(x => x[0].test(n)) || (estSaint(n, catDe(o)) ? EGLISE : null);
    const r = g ? g.slice(1) : (LIB_CAT[catDe(o)] || LIB_CAT.monument);
    return { e: r[0], t: r[1], c1: r[2], c2: r[3] };
  }

  /* ================================================================ accroche d'une visite */
  /* R1 nettoyage */
  function nettoyer(t){
    return espaces(String(t || '')
      .replace(/[’‘ʼ]/g, "'")
      .replace(/,\s*\.\.\.\)/g, ')')
      .replace(/\.\.\./g, '…')
      .replace(/["«»“”]\s?([^"«»“”]{1,40}?)\s?["«»“”]/g, '$1')
      .replace(/\s+([,.])/g, '$1'));
  }
  /* R2 découpe en phrases (abréviations protégées : « D. Luís », « St. », « J.-C. ») */
  function phrases(t){
    const p = t.replace(/\b([A-Z])\.\s/g, '$1§ ').replace(/\b(St|Ste|env|av|J\.-C)\.\s/g, '$1§ ');
    const morceaux = p.split(/(?<=[.!?…])\s+(?=[A-ZÀ-ÝÉ«"0-9])/).map(s => s.replace(/§/g, '.').trim()).filter(Boolean);
    /* Dernier morceau sans ponctuation finale = texte coupé par le guide : on le jette s'il est court. */
    if(morceaux.length){
      const der = morceaux[morceaux.length - 1];
      if(!/[.!?…)]$/.test(der) && der.split(/\s+/).length < 6) morceaux.pop();
    }
    return morceaux;
  }
  /* R4 libellés génériques de Wikidata (« Monument national à Porto, Portugal », « Pont situé au Portugal ») */
  /* « …navigateurs portugais à Lisbonne, Portugal » : le suffixe « à <ville>, <pays> » final n'apprend rien. */
  function sansSuffixeLieu(s, ville, pays){
    if(!ville || !pays) return s;
    const re = new RegExp('[,\\s]+(?:située?s?\\s+)?(?:à|au|en)\\s+' + echap(ville) + ',\\s*' + echap(pays) + '\\s*([.!]?)$', 'i');
    return s.replace(re, '$1');
  }
  function libelleGenerique(t, ville, pays){
    if(!t || t.split(/\s+/).length > 8) return null;
    const lieux = [ville, pays, 'Portugal', 'Italie', 'Sicile', 'France', 'Espagne'].filter(Boolean).map(sansAccent);
    const m = t.replace(/\.$/, '').match(/^(.+?)\s+(?:située?s?\s+)?(?:à|au|en|de|du|dans)\s+(.+)$/i);
    if(!m) return null;
    const reste = sansAccent(m[2]);
    if(!lieux.some(l => reste.includes(l))) return null;
    return m[1].trim();
  }
  const LIBELLES_UTILES = [
    [/^monument national$/i, 'Classé monument national'],
    [/^monument historique$/i, 'Classé monument historique'],
    [/patrimoine mondial/i, 'Inscrit au patrimoine mondial']
  ];
  /* R6 note d'intérêt d'une phrase */
  const NOTES = [
    [5, /\b(du|au) monde\b/i],
    [4, /\b(le|la|les|l')\s?(plus|meilleur)|\bmeilleure?s?\b|\bplus (haut|beau|bel|grand|ancien|vieux|important)/i],
    [3, /magnifique|superbe|joyau|splendide|spectaculaire|incontournable|\bunique\b|\bvue\b|panoram/i],
    [2, /original|étonnant|surprenant|insolite|sculpté|doré|ouvragé/i],
    [1, /siècle|antique|médiéval|baroque|gothique/i]
  ];
  function note(s){
    let n = 0;
    for(const [pts, re] of NOTES) if(re.test(s)) n = Math.max(n, pts);
    if(s.split(/\s+/).length < 4) n -= 3;
    if(/^(majorité|la plupart des ouvrages)/i.test(s)) n -= 3;
    /* « second site le plus visité » : ce n'est pas un vrai superlatif. */
    if(RANG_SUP.test(s)) n = Math.min(n, 1);
    return n;
  }
  const RANG_SUP = /\b(second|seconde|deuxième|troisième|quatrième|cinquième|\d+e)\b[^,.;]*\b(plus|meilleure?)\b/i;
  /* Phrases jamais prises comme accroche : « vous », renvoi vers une autre page du guide, mot de liaison
     ou pronom sans antécédent en tête, statistique datée (« le plus visité en 2011 »). */
  const REFUS = [
    /\b(vous|votre|vos)\b/i,
    /pour plus de (détails|précisions|renseignements|d'informations)|rendez-vous sur|\bvoir (aussi|la page|l'article|plus bas|plus haut|ci-dessous)\b|\bcf\.|(cette|la) page (du|de la|consacrée)|article (consacré|dédié)/i,
    /^(pourtant|cependant|toutefois|néanmoins|mais|ainsi|en effet|par ailleurs|de plus|en outre|aussi|donc|enfin|ensuite|puis|alors|d'ailleurs|autour|au-dessus|en face|à côté|juste à côté|non loin|plus loin|là|celui-ci|celle-ci|ceux-ci|celles-ci)\b/i,
    /^(il|elle|ils|elles|sa|son|ses|leur|leurs|on|ce dernier|cette dernière|celui|celle|ceux|cela|ça)\b/i,
    /\b(199\d|20\d\d)\b/
  ];
  const refusee = s => REFUS.some(re => re.test(s));
  /* Sur la phrase brute : seulement ce que la réécriture ne peut pas sauver (« Il s'agit de… » devient « La… »). */
  const refuseeBrute = s => REFUS[0].test(s) && !/\([^)]*\b(vous|votre|vos)\b[^)]*\)/i.test(s) || REFUS[1].test(s) || REFUS[4].test(s);
  /* R7 réécritures toujours appliquées */
  const TOUJOURS = [
    [/\s*\([^)]*\b(vous|votre|vos)\b[^)]*\)/gi, ''],
    [/^Il s'agit de la /i, 'La '], [/^Il s'agit du /i, 'Le '], [/^Il s'agit de l'/i, "L'"],
    [/^Il s'agit des /i, 'Les '], [/^Il s'agit d'une? /i, m => /une/.test(m) ? 'Une ' : 'Un '],
    [/^(Il|Elle) (possède|a|offre|abrite) (également |aussi |même )?/i, ''],
    [/^Le joyau (de l'édifice|du lieu|du bâtiment|de la visite) (reste|est) /i, 'À ne pas rater : '],
    [/^(.+?), on (jouit|profite|bénéficie) d'une (vue .+)$/i, '$1 : $3'],
    /* « Ce marché est installé dans un bâtiment… » → « Marché dans un bâtiment… » (légende, sans verbe) ;
       sinon « ce / cette / cet » devient l'article (« Cette église a été construite… » → « L'église a été construite… »). */
    [/^(?:ce|cette|cet) ([^,]{2,50}?) (?:est|sont) (?:abrité|installé|situé|logé)e?s? (dans|sous) /i, (m, sujet, p) => majuscule(sujet) + ' ' + p + ' '],
    [/^(ce|cette|cet) (\S)/i, (m, d, c) => { d = d.toLowerCase(); return (d === 'cet' || (d === 'cette' && /^[aeiouyàâéèêëîïôûœ]/i.test(c)) ? "L'" : d === 'ce' ? 'Le ' : 'La ') + c; }],
    [/^(le|la|l') ?(musée|galerie|fondation) (propose|présente|expose|abrite|réunit) (des |de |une |un )?/i, ''],
    [/^(La|Le|L') ?(rue|quartier|place|avenue|ruelle) (des|de la|du) /i, ''],
    /* « X, est » (virgule en trop) — mais on garde la virgule qui ferme une apposition (« Le quartier, l'un des…, est »). */
    [/, (est|sont) /g, (m, v, off, str) => str.slice(0, off).includes(',') ? m : ' ' + v + ' '],
    [/ très /g, ' '],
    [/\bde la Ville\b/g, 'de la ville'],
    [/^Ici, /i, ''],
    [/\b(Salon|Salle) Arabe\b/g, '$1 arabe']
  ];
  /* « des A, des B et des C » → « A, B et C » (après suppression de « La rue des ») */
  function allegerListe(s, avant){
    if(avant === s) return s;
    return s.replace(/, des /g, ', ').replace(/ et des /g, ' et ').replace(/, de la /g, ', ');
  }
  /* R8 réécritures si trop long */
  const SI_LONG = [
    [/^(Dans|Sur|Au|Aux|À|En|Sous) [^,]{3,40}, /, ''],
    [/^(?:(?:Classée?s?|Abritée?s?|Construite?s?|Située?s?|Installée?s?|Bâtie?s?|Fondée?s?|Ouverte?s?)(?=[\s,])[^,]*, )+/i, ''],
    [/\s*\([^)]*\)/g, ''],
    [/ (réalisée?s?|construite?s?|conçue?s?|dessinée?s?|signée?s?) par [A-ZÀ-Ý].*$/, '']
  ];
  const COUPES = [/ : /, / ; /, / — /, / (retraçant|regroupant|symbolisant|abritant|offrant) /, /, /, / ou /, / et /];
  const MOTS_PENDANTS = /\b(et|ou|de|du|des|la|le|les|un|une|l'|d'|à|au|en|par|pour|dont|qui|que)$/i;
  const VERBE_PENDANT = /\b(est|sont|était|étaient|fut|furent|a|ont|avait|avaient|reste|restent|devient|semble)$/i;
  /* Parenthèses équilibrées (sinon « Morceau de la croix) » n'a plus de sens). */
  const parentheses = s => (s.match(/\(/g) || []).length === (s.match(/\)/g) || []).length;
  /* Une coupe qui garde un sens : rien qui pende (article, verbe sans complément, incise ouverte « est, après… »),
     pas au milieu d'une énumération (« de l'île de la Cité, du Louvre »). */
  function coupeOk(pref, apres){
    if(pref.length < MIN_ACCROCHE || pref.length > MAX_ACCROCHE) return false;
    if(MOTS_PENDANTS.test(pref) || VERBE_PENDANT.test(pref) || !parentheses(pref)) return false;
    if(/\b(est|sont|était|fut|a|ont),/i.test(pref)) return false;
    if(/^, /.test(apres) && /^,\s+(du|de la|de l'|des|d'|de|au|aux|à|et|ou|sans|avec)\b/i.test(apres)) return false;
    return true;
  }
  /* Le plus long début de phrase qui tient, coupé à une frontière naturelle. Jamais de « … ». */
  function couper(s){
    let meilleur = null;
    for(const re of COUPES){
      const g = new RegExp(re.source, 'g');
      let m;
      while((m = g.exec(s))){
        const pref = s.slice(0, m.index).trim();
        if(coupeOk(pref, s.slice(m.index)) && (!meilleur || pref.length > meilleur.length)) meilleur = pref;
      }
    }
    return meilleur;
  }
  function reecrire(s){
    /* Jamais de « … » : ni en fin (« du van Gogh… »), ni devant « ) » ou « , ». */
    let t = s.replace(/\s*(…|\.\.\.)\s*(?=[),;:]|$)/g, '').replace(/\s*…\s*/g, ' ').replace(/[.!]$/, '');
    for(const [re, par] of TOUJOURS){ const avant = t; t = t.replace(re, par); t = allegerListe(t, avant); }
    t = espaces(t);
    let n = 0;
    while(t.length > MAX_ACCROCHE && n < SI_LONG.length){
      const [re, par] = SI_LONG[n++];
      t = espaces(t.replace(re, par));
      for(const [re2, par2] of TOUJOURS) t = t.replace(re2, par2);
      t = espaces(t);
    }
    if(t.length > MAX_ACCROCHE) t = couper(t);
    if(!t || t.length < MIN_ACCROCHE || !parentheses(t) || /…/.test(t)) return null;
    return majuscule(t.replace(/[,;:]$/, ''));
  }
  /* R9 textes fixes prudents par type de lieu (jamais un fait inventé) ; motifs écrits sans accents. */
  const FIXES = [
    [/\b(casa[- ]muse[uo]|maison[- ]musee|house museum)\b/, "La maison d'un personnage célèbre, devenue musée"],
    [/\bmuse[eu]?[mo]? (de la ville|da cidade|della citta|de la cite)|city museum/, "L'histoire de la ville en une visite"],
    [/\b(cathedrale|catedral|duomo|cattedrale|se de)\b/, "L'église principale de la ville, à voir dedans aussi"],
    [/\b(eglise|igreja|chiesa|church|chapelle|capela|cappella|basilique|basilica)\b/, "Pousse la porte : l'intérieur surprend souvent"],
    [/\b(pont|ponte|bridge)\b/, 'Prends du recul sur la rive pour bien le voir'],
    [/\b(tour|torre|tower)\b/, "Si c'est ouvert, monte : la vue vaut l'effort"],
    [/\b(palais|palacio|palazzo|palace)\b/, "Un palais à voir au moins de l'extérieur"],
    [/\b(ile|isola|ilha|island)\b/, 'Une île à contempler depuis le rivage'],
    [/\b(marche|mercado|mercato|market)\b/, 'Pour goûter aux produits du coin'],
    [/\b(plage|praia|spiaggia|beach)\b/, 'Pause mer : prévois une serviette'],
    [/\b(jardin|jardim|giardino|parc|parque|parco|garden|park)\b/, 'Une pause verte, au calme'],
    [/\b(theatre|teatro|theater)\b/, "Un lieu de spectacle chargé d'histoire"]
  ];
  const FIXES_CAT = {
    musee: "Une pause à l'abri, à ton rythme",
    quartier: 'À parcourir à pied, sans te presser',
    marche: 'Pour goûter aux produits du coin',
    parc: 'Une pause verte, au calme',
    nature: 'Une pause au grand air',
    plage: 'Pause mer : prévois une serviette',
    vue: 'Prends le temps de regarder'
    /* monument : rien (« À voir en passant » rabaissait le Colisée ou le Panthéon). */
  };
  const FIXE_EGLISE = FIXES.find(x => x[0].test('eglise'))[1];
  function texteFixe(nom, cat){
    const n = sansAccent(nom);
    for(const [re, t] of FIXES) if(re.test(n)) return t;
    if(estSaint(n.trim(), cat)) return FIXE_EGLISE;
    return FIXES_CAT[cat] || '';
  }
  function accrocheDeType(tr){
    if(!tr || !tr.adj.length) return null;
    return (tr.g === 'f' ? 'Une ' : 'Un ') + [tr.type].concat(tr.adj).join(' ');
  }
  /* L'accroche ne répète pas le nom du lieu. */
  const GENERIQUES = new Set(['eglise', 'monument', 'tour', 'pont', 'musee', 'palais', 'marche', 'gare', 'cathedrale', 'rue',
    'de', 'la', 'le', 'les', 'du', 'des', 'et', 'da', 'do', 'dos', 'das', 'di', 'della', 'del', 'casa', 'museu', 'ville',
    'flaner', 'dans', 'librairie', 'palacio', 'palazzo', 'ancient', 'theatre', 'of', 'isola', 'sao']);
  const motsDistinctifs = nom => sansAccent(nom).split(/[^a-z0-9]+/).filter(m => m.length >= 3 && !GENERIQUES.has(m));
  /* Redite du nom, même avec une orthographe proche (« Quirinale » / « Quirinal ») : on compare les 6 premières lettres. */
  function redit(acc, interdits){
    const t = sansAccent(acc), mots = t.split(/[^a-z0-9]+/).filter(w => w.length >= 3);
    return interdits.some(m => t.includes(m) || (m.length >= 5 && mots.some(w => w.length >= 5 && w.slice(0, 6) === m.slice(0, 6))));
  }

  /* ================================================================ conseils pratiques (2 au plus, 55 signes au plus) */
  const PRATIQUE = /€|\beuros?\b|gratuit|entrée libre|tarif|billet|ticket|réserv|horaire|ouvert (du|de|tous|le)|fermé|visites? guidées?|bondé|foule|file d'attente|affluence|plus visités|\b\d{1,2} ?h ?\d{0,2}\b|en ligne|audioguide/i;
  const LANGUES = ['français', 'anglais', 'portugais', 'italien', 'espagnol', 'allemand'];
  /* Conseils déjà fabriqués par Plan.conseils : version courte pour une pastille. */
  const COURTS = [
    [/^Réserve ton billet en ligne/i, () => 'Billet en ligne : évite la file'],
    [/^Payant : si tu manques de temps/i, () => "Payant : l'extérieur suffit souvent"],
    [/^Avis mitigé des voyageurs/i, () => 'Avis mitigé des voyageurs'],
    [/^Seulement ([\d,]+)\/5 sur Google/i, m => 'Seulement ' + m[1] + '/5 sur Google : facultatif'],
    [/^Payant et ([\d,]+)\/5 sur Google/i, m => 'Payant et ' + m[1] + "/5 : l'extérieur suffit"],
    [/^Adoré des visiteurs : ([\d,]+)\/5/i, m => 'Adoré des visiteurs : ' + m[1] + '/5']
  ];
  function raccourcir(t){
    let s = espaces(t).replace(/\.$/, '');
    for(const [re, f] of COURTS){ const m = s.match(re); if(m) return f(m); }
    if(s.length > MAX_CONSEIL && s.includes(' : ')) s = s.split(' : ')[0];
    if(s.length > MAX_CONSEIL){ s = s.slice(0, MAX_CONSEIL); s = s.slice(0, s.lastIndexOf(' ')).replace(/[\s,;:]+$/, ''); while(MOTS_PENDANTS.test(s)) s = s.replace(/\s*\S+$/, ''); }
    return s;
  }
  /* Le prix d'entrée lu dans un texte : « 13 € », « 10,20 – 25,50 € » (fourchette « de X à Y »),
     « 5 € en ligne · 6 € sur place » (deux tarifs nommés). Audioguide, parking, consigne : ignorés. null si aucun. */
  const ACCESSOIRE = /(audio-?guides?|parking|consignes?|vestiaire|casiers?|location)\W*(?:\w+\W+){0,2}$/i;
  const GRATUIT_AUTRE = /\b(consignes?|vestiaire|casiers?|toilettes|wi-?fi|audioguide|parking|jeunes|enfants|moins de|adhérents?|étudiants?)\b/i;
  const decimale = x => String(x).replace('.', ',');
  function prixLu(s){
    s = String(s || '');
    const f = s.match(/\bde\s+(\d+(?:[.,]\d+)?)\s?€?\s*à\s+(\d+(?:[.,]\d+)?)\s?€/i);
    if(f) return decimale(f[1]) + ' – ' + decimale(f[2]) + ' €';
    const ms = [...s.matchAll(/(\d+(?:[.,]\d+)?)\s?€\s?(?:\(([^)]+)\))?/g)].filter(m => !ACCESSOIRE.test(s.slice(Math.max(0, m.index - 30), m.index)));
    if(!ms.length) return null;
    const t = m => decimale(m[1]) + ' €' + (m[2] ? ' ' + m[2] : '');
    return ms.length >= 2 && ms[0][2] && ms[1][2] ? t(ms[0]) + ' · ' + t(ms[1]) : t(ms[0]);
  }
  function conseilsDe(v, phrasesPratiques, base){
    const sortie = [];
    const tout = phrasesPratiques.concat(v && v.horaire ? [String(v.horaire)] : []).join(' ');
    /* C0 conseils déjà fabriqués par l'appli (un avis négatif ou une fermeture passent d'abord). */
    for(const c of (base || [])){
      if(!c || !c.t) continue;
      const t = raccourcir(c.t);
      sortie.push({ e: c.e || '💡', t, prio: c.neg ? 0 : /ferm/i.test(t) ? 0.5 : 5 });
    }
    /* C1 prix (champ prix, sinon « 12 € » dans le texte) */
    const prix = String((v && v.prix) || '');
    const cp = prixLu(prix), ct = prixLu(tout);
    const gCond = (prix + ' ' + tout).match(/gratuite?s?[^.;]*?\b(?:le|les) (premier |1er )?(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)s?( du mois)?/i);
    const cond = gCond ? { e: '🆓', t: 'Gratuit le ' + (gCond[1] ? '1er ' : '') + gCond[2].toLowerCase() + (gCond[3] || ''), prio: 1 } : null;
    /* « Entrée gratuite » seulement si aucun montant n'est donné pour l'entrée, et pas pour « Consignes gratuites »,
       « Jeunes : gratuit », « gratuit pour l'église, 10 € pour le monastère »… */
    const gratuitPrix = !cp && /gratuit|entrée libre|^\s*libre/i.test(prix) && !/^[^.]*\b(jeunes|enfants|moins de|adhérents?|étudiants?|consignes?|vestiaire|audioguide)\b[^.]*gratuit/i.test(prix);
    const gratuitTexte = !cp && !prix.trim() && phrasesPratiques.concat(v && v.horaire ? [String(v.horaire)] : []).some(s => /\bgratuit|entrée libre/i.test(s) && !prixLu(s) && !GRATUIT_AUTRE.test(s));
    if(cp) sortie.push({ e: '🎟️', t: cp, prio: 1 });
    if(cond) sortie.push(cond);
    else if(!cp && (gratuitPrix || gratuitTexte)) sortie.push({ e: '🆓', t: 'Entrée gratuite', prio: 1 });
    if(!cp && !cond && !gratuitPrix && !gratuitTexte && ct) sortie.push({ e: '🎟️', t: ct, prio: 1 });
    /* C2 foule */
    if(/bondé|foule|file d'attente|affluence/i.test(tout)){
      if(!sortie.some(c => /file/i.test(c.t))) sortie.push({ e: '👥', t: /en ligne/i.test(tout) ? 'Souvent bondé : billet en ligne' : 'Souvent bondé : vas-y tôt', prio: 2 });
    } else if(/plus visités|très fréquenté/i.test(tout)) sortie.push({ e: '👥', t: 'Très visité : vas-y tôt', prio: 2 });
    /* C3 visites guidées */
    const vg = phrasesPratiques.find(s => /visites? guidées?/i.test(s));
    if(vg){
      let t = /toutes les heures|chaque heure/i.test(vg) ? 'Visite guidée chaque heure' : 'Visites guidées possibles';
      const langues = LANGUES.filter(l => new RegExp('\\b' + l + '\\b', 'i').test(vg));
      if(langues.length) t += langues.includes('français') ? ', en français aussi' : ', pas en français';
      sortie.push({ e: '🗣️', t, prio: 3 });
    }
    /* C4 horaires « 9h-18h », « 9 h 30 à 17 h » */
    const h = tout.match(/(\d{1,2}) ?h ?(\d{2})?\s?(?:-|–|à)\s?(\d{1,2}) ?h ?(\d{2})?/);
    if(h) sortie.push({ e: '🕘', t: h[1] + ' h' + (h[2] ? ' ' + h[2] : '') + ' – ' + h[3] + ' h' + (h[4] ? ' ' + h[4] : ''), prio: 4 });
    /* C5 fermeture (sans doublon avec un conseil de l'appli) */
    const f = tout.match(/fermé (le |les )?(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)s?/i);
    if(f && !sortie.some(c => /^fermé/i.test(c.t))) sortie.push({ e: '🚪', t: 'Fermé le ' + f[2].toLowerCase(), prio: 0.5 });
    /* C6 réservation */
    if(/réserv/i.test(tout) && !sortie.some(c => /en ligne|réserv/i.test(c.t))) sortie.push({ e: '📅', t: 'Réservation conseillée', prio: 5 });
    const vus = new Set();
    return sortie.filter(c => { const k = sansAccent(c.t); if(vus.has(k)) return false; vus.add(k); return true; })
      .sort((x, y) => x.prio - y.prio).slice(0, MAX_CONSEILS).map(c => ({ e: c.e, t: c.t }));
  }

  /* ================================================================ une visite : nom, accroche, conseils, durée
     dejaVus : textes fixes déjà employés ce jour-là (un texte fixe ne sert qu'une fois par jour ; la 2e fois, rien).
     opts.conseils : conseils déjà calculés (Plan.conseils) ; sinon o.conseils, sinon Plan.conseils(o) s'il existe. */
  function visite(o, dest, dejaVus, opts){
    const D = destDe(dest), v = o || {}, deja = dejaVus && typeof dejaVus.has === 'function' && typeof dejaVus.add === 'function' ? dejaVus : new Set();
    const nom = nomAffiche(v.nom || '', D.nom);
    const res = { nom, accroche: '', source: '', conseils: [], duree: duree(dureeDe(v)) };
    const propre = nettoyer(descDe(v));
    let ph = [];
    if(estAnglais(propre)){
      /* A. texte anglais : libellé traduit s'il dit quelque chose, sinon rien du guide */
      const acc = accrocheDeType(traduireType(propre));
      if(acc){ res.accroche = acc; res.source = 'libellé traduit'; }
    } else {
      /* B. libellé générique de Wikidata */
      const lib = libelleGenerique(propre, D.nom, D.pays);
      if(lib){
        const utile = LIBELLES_UTILES.find(([re]) => re.test(lib));
        if(utile){ res.accroche = utile[1]; res.source = 'libellé'; }
      } else ph = phrases(propre);
    }
    /* C. phrases du guide : les pratiques deviennent des conseils, la meilleure des autres devient l'accroche */
    const pratiques = ph.filter(s => PRATIQUE.test(s));
    const autres = ph.filter(s => !PRATIQUE.test(s));
    if(!res.accroche){
      const classees = autres.map((s, i) => ({ s, n: note(s), i })).sort((x, y) => y.n - x.n || x.i - y.i);
      const interdits = motsDistinctifs(v.nom || '');
      for(const c of classees){
        if(c.n < 0 || refuseeBrute(c.s)) continue;
        const acc = reecrire(sansSuffixeLieu(c.s, D.nom, D.pays));
        if(acc && !refusee(acc) && !redit(acc, interdits)){ res.accroche = acc; res.source = 'guide'; break; }
      }
    }
    /* D. sinon un texte fixe selon le type de lieu */
    if(!res.accroche){
      const fixe = texteFixe((v.nom || '') + ' ' + nom, catDe(v));
      if(fixe && !deja.has(fixe)){ res.accroche = fixe; res.source = 'texte fixe'; deja.add(fixe); }
      else res.source = fixe ? 'rien (texte fixe déjà dit ce jour-là)' : 'rien';
    }
    let base = opts && Array.isArray(opts.conseils) ? opts.conseils : Array.isArray(v.conseils) ? v.conseils : null;
    if(!base && typeof Plan !== 'undefined' && Plan && typeof Plan.conseils === 'function'){ try { base = Plan.conseils(v, opts && opts.rangMax); } catch(e){ base = []; } }
    res.conseils = conseilsDe(v, pratiques, base || []);
    return res;
  }
  /* Un extrait d'un texte long (excursion) : des phrases ENTIÈRES qui tiennent dans max signes, jamais de « … ».
     Si la 1re phrase est trop longue : sa version courte (mêmes règles que l'accroche), sinon ''. */
  function extrait(texte, max, dest){
    const D = destDe(dest), lim = nombre(max) ? max : 200;
    const ph = phrases(nettoyer(texte)).map(s => sansSuffixeLieu(s, D.nom, D.pays))
      .filter(s => !/…|\.\.\./.test(s) && !REFUS[0].test(s) && !REFUS[1].test(s));
    let out = '';
    for(const s of ph){
      if(!/[.!?]$/.test(s)) break;
      const t = out ? out + ' ' + s : s;
      if(t.length > lim) break;
      out = t;
    }
    if(out) return out;
    const c = ph.length ? reecrire(ph[0]) : null;
    return c ? c + '.' : '';
  }
  /* Le superlatif de l'accroche, à surligner : { avant, fort, apres } ou null. Texte brut (l'écran échappe). */
  const SUP = /(l'une? des plus [^\s,]+(?: du monde)?|\b(?:la|le|les) plus [^\s,]+|meilleure? [^\s,]+(?: au monde)?|à ne pas rater)/i;
  function marque(accroche){
    const s = String(accroche || ''), m = s.match(SUP);
    if(!m || /\b(second|seconde|deuxième|troisième|quatrième|cinquième|\d+e)\b[^,.;]*$/i.test(s.slice(0, m.index))) return null;
    return { avant: s.slice(0, m.index), fort: m[0], apres: s.slice(m.index + m[0].length) };
  }

  /* ================================================================ thèmes d'un lieu (nom, catégorie, mots sûrs de la description) */
  const THEMES = [
    // clé, poids, test, titre seul, nom dans une paire
    ['fleuve', 3, p => /\b(pont|ponte|ponts|quai|cais|ribeira|fleuve|riviere|douro|tage|tibre|seine)\b/.test(p.n), 'côté fleuve', 'fleuve'],
    ['mer', 3, p => /\b(isola|ile|plage|praia|spiaggia|playa|baie|beach|island|lido|crique|port)\b/.test(p.n), 'côté mer', 'mer'],
    ['antique', 3.2, p => /\b(antique|ancient|ruines?|romain|grec|forum|amphitheatre|thermes|acropole|colisee)\b/.test(p.n + ' ' + p.d), 'antique', 'vieilles pierres'],
    ['hauteurs', 2.5, p => p.c === 'vue' || /\b(tour|torre|belvedere|miradouro|panorama|sommet|colline|mont|terrasse panoramique)\b/.test(p.n) || /vue (unique|panoramique|imprenable)|au sommet/.test(p.d), "d'en haut", 'belles vues'],
    ['marches', 2, p => p.c === 'marche' || /\b(marche|mercado|mercato|halles?)\b/.test(p.n), 'gourmand', 'marchés'],
    ['art', 2, p => /galeries? d'art|street art|azulejos?/.test(p.d) || /\b(galerie|gallery)\b/.test(p.n), 'arty', 'galeries'],
    ['flanerie', 2, p => p.c === 'quartier' || /^(rua|rue|via|calle)\b|^flaner/.test(p.n), 'en flânant', 'ruelles'],
    ['palais', 1.5, p => /\b(palais|palacio|palazzo|chateau|castello|castelo)\b/.test(p.n), 'des palais', 'palais'],
    ['eglises', 1, p => /\b(eglise|igreja|chiesa|cathedrale|se|duomo|chapelle|basilique|couvent|monastere|mosteiro)\b/.test(p.n), 'des églises', 'églises'],
    ['musees', 1, p => p.c === 'musee' || /\b(musee|museu|museo|museum)\b/.test(p.n), 'des musées', 'musées']
  ];
  const TH = {};
  THEMES.forEach(t => { TH[t[0]] = t; });
  /* Après « Premiers pas » / « Dernier tour » : un complément qui se lit (« Premiers pas côté fleuve »,
     « Dernier tour : églises »), jamais « Premiers pas antique ». */
  const APRES_PREFIXE = { fleuve: ' côté fleuve', mer: ' côté mer', flanerie: ' en flânant' };
  const apresPrefixe = t => APRES_PREFIXE[t] || ' : ' + TH[t][4];
  function themes(p, nomSeul){
    if(!p) return [];
    const x = { n: sansAccent(p.nom), d: nomSeul ? '' : sansAccent(descDe(p)), c: catDe(p) };
    return THEMES.filter(t => t[2](x)).map(t => t[0]);
  }
  /* Une « visite » qui est en fait une activité (« Flâner dans Taormine »). */
  const estActivite = p => !!p && /^(flaner|se promener|balade)\b/.test(sansAccent(p.nom));
  /* « près du Palais de la Bourse », « près du centre » */
  function pres(p, ville){ return !p ? '' : estActivite(p) ? 'près du centre' : 'près ' + de(nomAffiche(p.nom, ville)); }

  /* ================================================================ titre de chaque journée
     Score d'un thème = nombre de lieux du jour qui l'ont × poids. Les jours les plus marqués choisissent d'abord ;
     un thème déjà pris par un autre jour ne sert plus (pas deux « Porto côté fleuve »).
     Renvoie un tableau aligné sur jours : « Porto côté fleuve », « Taormine, mer et vieilles pierres »,
     « Premiers pas : … », « Dernier tour : … », « Bienvenue à … », « Au revoir, … », « Excursion : … ». */
  function titres(jours, ville){
    const L = Array.isArray(jours) ? jours : [], V = ville || '', pris = new Set(), out = L.map(() => '');
    const scores = L.map((j, i) => {
      const s = {}, qui = {};
      if(!j || j.excursion) return { i, j, s, qui, max: 0, vis: [] };
      const vis = visitesDe(j);
      vis.forEach(p => themes(p).forEach(t => { s[t] = (s[t] || 0) + TH[t][1]; (qui[t] = qui[t] || []).push(p); }));
      /* « antique » et « d'en haut » ne comptent que sur 2 lieux, ou sur un lieu dont le nom (ou la catégorie) les porte :
         un seul mot dans une description (« thermes ») ne suffit pas. (« galeries » se lit dans la description, par nature.) */
      Object.keys(s).forEach(t => { if((t === 'antique' || t === 'hauteurs') && qui[t].length < 2 && !qui[t].some(p => themes(p, true).includes(t))){ delete s[t]; delete qui[t]; } });
      const max = Math.max(0, ...Object.values(s));
      const top = Object.keys(s).find(t => s[t] === max);
      return { i, j, s, qui, max, nb: top ? qui[top].length : 0, vis };
    });
    /* Égalité : le jour qui a le plus de lieux du thème passe d'abord (pas l'ordre des jours). */
    scores.filter(x => x.vis.length).sort((x, y) => y.max - x.max || y.nb - x.nb || x.i - y.i).forEach(({ i, j, s, qui }) => {
      /* Une paire parle de deux lieux différents. */
      const autre = (t1, t2) => qui[t2].some(p => !qui[t1].includes(p));
      const rang = Object.entries(s).filter(([t]) => !pris.has(t)).sort((x, y) => y[1] - x[1] || THEMES.findIndex(t => t[0] === x[0]) - THEMES.findIndex(t => t[0] === y[0]));
      const prefixe = estArrivee(j) ? 'Premiers pas' : estDepart(j) ? 'Dernier tour' : '';
      if(!rang.length){ out[i] = prefixe || (V ? 'Balade dans ' + V : 'Balade'); return; }
      const [t1, s1] = rang[0], second = rang.slice(1).find(([t]) => autre(t1, t));
      pris.add(t1);
      if(second && second[1] * 1.5 > s1){
        pris.add(second[0]);
        const paire = (TH[t1][4] + ' et ' + TH[second[0]][4]).toLowerCase();
        out[i] = prefixe ? prefixe + ' : ' + paire : V ? V + ', ' + paire : majuscule(paire);
      } else out[i] = prefixe ? prefixe + apresPrefixe(t1) : V ? V + ' ' + TH[t1][3] : majuscule(TH[t1][3]);
    });
    L.forEach((j, i) => { if(!out[i]) out[i] = titreSansVisite(j, V); });
    return out;
  }
  function titreSansVisite(j, ville){
    if(j && j.excursion) return j.titre || ('Excursion : ' + (j.excursion.nom || ''));
    if(estArrivee(j)) return ville ? 'Bienvenue à ' + ville : 'Bienvenue';
    if(estDepart(j) || estAllerRetour(j)) return ville ? 'Au revoir, ' + ville : 'Départ';
    return 'Journée libre';
  }
  const titreJour = (jours, i, ville) => titres(jours, ville)[i] || '';

  /* ================================================================ type de journée : [long, court]
     « Journée complète » seulement s'il y a des visites le matin ET l'après-midi. */
  function typeJour(j){
    const m = matinDe(j).length, ap = apremDe(j).length;
    if(estAllerRetour(j)) return ['Aller-retour', 'Aller-retour'];
    if(estArrivee(j)) return ['Arrivée', 'Arrivée'];
    if(estDepart(j)) return ['Départ', 'Départ'];
    if(j && j.excursion) return ['Excursion', 'Excursion'];
    if(m && ap) return ['Journée complète', 'Complet'];
    if(m) return ['Matinée de visites', 'Matinée'];
    if(ap) return ['Après-midi de visites', 'Après-midi'];
    return ['Journée libre', 'Libre'];
  }

  /* ================================================================ le clou du jour
     La pépite la plus forte (superlatif du guide), puis la vraie description la plus riche,
     puis le thème le plus évocateur, puis la visite la plus longue. Jamais une activité (« Flâner dans… »).
     Rien quand le jour n'a qu'une visite : ce serait une redite. */
  const SUPER = [[/du monde|au monde/, 5], [/le joyau/, 5], [/\bla plus\b|\ble plus\b|\bles plus\b|l'une? des plus/, 4], [/meilleure?s?\b/, 3], [/^(magnifique|superbe|splendide)|\b(superbe|magnifique)\b/, 2]];
  const VIDE = /^(monument|batiment|edifice|pont|eglise|lieu|site|rue|place|construction)$/;
  function force(p, ville, pays){
    let d = descDe(p).replace(/["«»]/g, '').replace(/\s+/g, ' ').trim();
    if(!d) return { pepite: false, force: 0, longueur: 0 };
    if(d.split(' ').length <= 8){
      const geo = new RegExp('(,?\\s*(situé|située)?\\s*(à|au|en|de|in|du)\\s+)?(' + [ville, pays, 'Sicily', 'Italy', 'Sicile', 'Italie', 'Portugal', 'Spain', 'Espagne', 'France'].filter(Boolean).map(echap).join('|') + ')(,\\s*[A-ZÀ-Ü][\\wÀ-ÿ-]+)*\\.?$', 'i');
      const r = d.replace(geo, '').replace(geo, '').trim().replace(/\.$/, '');
      return { pepite: false, force: 0, longueur: !r || VIDE.test(sansAccent(r)) ? 0 : r.length + 1 };
    }
    const ph = d.split(/(?<=[.!?])\s+(?=[A-ZÀ-Ü])/).map(s => s.trim()).filter(s => s && !/\bvous\b|\bvotre\b/i.test(s));
    let best = null, bs = -1;
    ph.forEach(s => { const sc = Math.max(0, ...SUPER.filter(([re]) => re.test(sansAccent(s))).map(x => x[1])); if(sc > bs){ bs = sc; best = s; } });
    let s = best || ph[0] || d;
    s = s.replace(/^Il s'agit d[e']\s*/i, '').replace(/^C'est\s+/i, '')
      .replace(/^(Elle|Il) (possède|a|offre)( également| aussi)?\s+/i, '').replace(/^Le joyau de [^,]+? (reste|est)\s+/i, 'Le joyau : ')
      .replace(/^(Classée?|Abritée?|Construite?|Située?|Réalisée?|Bâtie?|Inscrite?)(?=\s)[^,]*,\s*(construite?[^,]*,\s*)?/i, '');
    return { pepite: bs >= 3 && !estActivite(p), force: bs >= 3 ? bs : 0, longueur: Math.min(s.trim().length + 1, 101) };
  }
  function clou(j, dest){
    const D = destDe(dest);
    const V = visitesDe(j).filter(p => !estActivite(p));
    if(V.length < 2) return null;
    const c = V.map(p => { const f = force(p, D.nom, D.pays);
      return { p, k: [f.pepite ? f.force : 0, f.longueur > 40 ? descDe(p).length : 0, Math.max(0, ...themes(p).map(t => TH[t][1])), dureeDe(p)] }; });
    c.sort((x, y) => { for(let i = 0; i < 4; i++) if(y.k[i] !== x.k[i]) return y.k[i] - x.k[i]; return 0; });
    return c[0].p;
  }

  /* ================================================================ rythme du jour
     trajets : minutes de marche entre les visites (facultatif). */
  function rythme(j, trajets){
    const V = visitesDe(j), T = Array.isArray(trajets) ? trajets : (j && Array.isArray(j.trajets_min) ? j.trajets_min : []);
    const tot = V.reduce((s, p) => s + dureeDe(p), 0) + T.reduce((s, x) => s + (x || 0), 0), k = kmDe(j);
    return k >= 6 || tot >= 360 ? { e: '🔥', t: 'Grosse journée' } : k < 3 && V.length <= 4 ? { e: '🌿', t: 'Tranquille' } : { e: '👟', t: 'Bon rythme' };
  }

  /* ================================================================ marche entre deux visites
     On ne dit que ce qu'on sait : la durée, et « le long du fleuve / direction la mer » quand les lieux portent ce thème. */
  function marche(min, depuis, vers, plusLongue){
    const m = nombre(min) ? Math.max(0, Math.round(min)) : 0;
    const ta = themes(depuis), tb = themes(vers), bouts = [];
    if(ta.includes('fleuve') && tb.includes('fleuve')) bouts.push('le long du fleuve');
    else if(tb.includes('fleuve') && m >= 5) bouts.push('direction le fleuve');
    else if(tb.includes('mer') && m >= 5) bouts.push('direction la mer');
    const longue = !!plusLongue && m >= 20;
    if(longue) bouts.push('la plus longue marche du jour');
    const suite = majuscule(bouts.join(', '));
    const mot = m <= 3 ? 'juste à côté' : 'à pied';
    return { min: m, mot, suite, longue, texte: m + ' min ' + mot + (suite ? ' · ' + suite : '') };
  }

  /* ================================================================ vol : heures lues dans les textes enregistrés
     (voyages déjà enregistrés : seul o.textes existe). Renvoie { h (minutes), aeroport, trajet (minutes) }. */
  function vol(texte){
    const t = String(texte || '');
    const h = t.match(/(\d{1,2}):(\d{2})/);
    const ap = t.match(/·\s*([^<]+)<\/b>/);
    const tf = t.match(/~\s*(\d+)\s*h\s*(\d+)?|~\s*(\d+)\s*min/);
    const trajet = !tf ? null : tf[3] ? +tf[3] : (+tf[1]) * 60 + (+tf[2] || 0);
    return { h: h ? (+h[1]) * 60 + (+h[2]) : null, aeroport: ap ? espaces(ap[1]) : '', trajet };
  }

  /* ================================================================ arrivée, départ
     debutH / finH : heures décimales (options de l'étape). */
  function arrivee(debutH, sansVisite){
    const h = nombre(debutH) ? debutH : 12;
    if(h > 18) return 'Dîner tout près, et au lit : demain, on attaque.';
    if(sansVisite) return 'Pas de visite prévue : pose ta valise et prends tes marques.';
    if(h <= 11) return 'La journée est à toi.';
    if(h <= 14.5) return "On pose la valise, on mange, et c'est parti.";
    return "Juste le temps d'un premier tour.";
  }
  /* finVisitesMin : heure de fin de la dernière visite, en minutes (null s'il n'y a pas de visite). */
  function depart(finH, finVisitesMin){
    if(!nombre(finH)) return '';
    if(nombre(finVisitesMin)){
      const marge = Math.round(finH * 60 - finVisitesMin);
      if(marge >= 45) return 'Dernière visite finie vers ' + hm(finVisitesMin) + ' : ' + duree(Math.round(marge / 15) * 15) + ' de marge pour la valise.';
      if(marge >= 0) return "C'est serré : garde un œil sur l'heure.";
      return '⚠️ Ça déborde : saute la dernière visite.';
    }
    return finH >= 13.5 ? "Matinée libre jusqu'à " + heureH(finH) + '.' : 'Départ tôt : un café, et en route.';
  }
  /* Le soir du départ, avant un vol de moins de 21 h. volMin : heure du vol en minutes. */
  const dinerVoyage = volMin => nombre(volMin) && volMin < 21 * 60 ? "Ce soir : dîner à l'aéroport ou dans l'avion." : '';

  /* ================================================================ temps libre et journées sans visite */
  /* Une idée tirée du séjour lui-même : la mer ou une vue d'abord, puis un quartier à flâner. */
  function ideeLibre(jours, sauf){
    const tous = (Array.isArray(jours) ? jours : []).filter(j => j && !j.excursion).flatMap(visitesDe).filter(p => !sauf || !sauf.includes(p));
    const pick = t => tous.find(p => themes(p).includes(t)) || null;
    return { mer: pick('mer'), vue: pick('hauteurs'), flanerie: tous.find(p => estActivite(p) || catDe(p) === 'quartier') || null };
  }
  /* Bloc « Temps libre » : de / jusqu'à en minutes. Une idée seulement si la journée finit avant 15 h. */
  function tempsLibre(deMin, aMin, jours, ville){
    const court = nombre(deMin) && deMin < 15 * 60;
    let idee = '';
    if(court){
      const id = ideeLibre(jours), l = id.mer || id.vue;
      idee = l ? 'Une idée : retourner ' + a(nomAffiche(l.nom, ville)) + (l === id.mer ? ', côté mer.' : ', pour la vue.') : 'Pose-toi en terrasse, ou repars sans plan.';
    }
    const d = nombre(deMin) && nombre(aMin) ? r5(aMin) - r5(deMin) : 0;
    return { titre: court ? 'Après-midi libre' : 'Temps libre', duree: duree(d), jusque: nombre(aMin) ? "jusqu'à " + hm(aMin) : '', idee };
  }
  /* Jour d'arrivée ou de départ sans visite : jamais une page blanche, rien d'inventé. */
  function jourVide(j, jours, ville, opts){
    const o = opts || {}, id = ideeLibre(jours);
    if(estDepart(j) || estAllerRetour(j)){
      const l = id.mer || id.vue || id.flanerie;
      return {
        titre: 'Matinée libre', jusque: nombre(o.finH) ? "jusqu'à " + heureH(o.finH) : '',
        dernierRegard: l ? 'Dernier regard : ' + nomAffiche(l.nom, ville) + (l === id.mer ? ', côté mer' : l === id.vue ? ', pour la vue' : '') : '',
        midi: nombre(o.finH) && o.finH >= 13.5 ? 'Mange tôt, vers 12 h, près de ton hôtel' : ''
      };
    }
    const debut = nombre(o.debutH) ? o.debutH * 60 : null, fin = 19.5 * 60;
    const l = id.flanerie;
    return {
      titre: debut != null && fin > debut ? duree(r5(fin) - r5(debut)) + ' pour toi' : 'Temps libre',
      jusque: debut != null ? 'de ' + hm(debut) + ' au dîner' : '',
      midi: nombre(o.debutH) && o.debutH >= 11 && o.debutH <= 14.5 ? 'Midi, en arrivant, près de ton hôtel' : '',
      balade: !l ? '' : estActivite(l) ? 'Une première balade dans ' + ville + ', sans plan' : nomAffiche(l.nom, ville) + ', pour un premier goût',
      soir: 'Près de ton hôtel, ou dans le centre si tu y flânes'
    };
  }

  /* ================================================================ repas : une idée = nom + une ligne courte
     (2 idées près du lieu, choisies le jour même ; aucune question d'envies à l'avance) */
  const CUIS = { regional: 'cuisine du coin', portuguese: 'cuisine portugaise', italian: 'cuisine italienne', spanish: 'cuisine espagnole', french: 'cuisine française', greek: 'cuisine grecque', seafood: 'poisson', pizza: 'pizza' };
  function resto(r){
    if(!r) return { nom: '', sous: '', min: null };
    const cu = String(r.cuisine || '').split(/,\s*/).map(c => CUIS[c.trim().toLowerCase()]).filter(Boolean)[0] || '';
    const rs = (Array.isArray(r.raisons) ? r.raisons : []).filter(x => !(cu && /Cuisine du pays/.test(x)));
    const r0 = rs[0] ? rs[0].replace(/Conseillé par le guide/, 'Dans le guide').replace(/^(\S+)\s+(.)/, (m, e, c) => e + ' ' + c.toLowerCase()) : '';
    const min = nombre(r.minutes) ? r.minutes : nombre(r.min) ? r.min : null;
    return { nom: r.nom || '', sous: [cu, r0].filter(Boolean).join(' · '), min };
  }
  /* Phrase de fin, une seule fois par jour. */
  const CHOIX_SUR_PLACE = 'Tu choisis sur place, selon ta faim.';

  return {
    /* visites */
    visite, extrait, nomAffiche, libelle, marque, estAnglais, estActivite, themes, pres,
    /* journées */
    titres, titreJour, typeJour, clou, rythme, marche,
    /* arrivée, départ, temps libre */
    vol, arrivee, depart, dinerVoyage, ideeLibre, tempsLibre, jourVide,
    /* repas */
    resto, CHOIX_SUR_PLACE,
    /* formats */
    hm, duree, km, le, de, a
  };
})();
