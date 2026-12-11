/* Escale — le cerveau : tri des lieux, programme jour par jour, valise, meilleure saison. */
'use strict';

const Plan = {
  /* ---------- Catégories ---------- */
  CATS: {
    monument: { n: 'Monuments', e: '🏛️', re: /cath[ée]drale|basilique|[ée]glise|chapelle|abbaye|monast[èe]re|temple|mosqu[ée]e|synagogue|sanctuaire|ch[aâ]teau|palais|fort(eresse)?\b|citadelle|tour\b|torre|arc\b|porte\b|rempart|ar[èe]ne|amphith|colis[ée]e|ruines?|acropole|aqueduc|pont\b|monument|statue|m[ée]morial|h[ôo]tel de ville|mairie|beffroi|op[ée]ra|th[ée][âa]tre|cloître|pagode|sé\b|igreja|mosteiro|castelo|palácio|duomo|basilica|chiesa|palazzo|castello|kirche|schloss|dom\b|catedral|iglesia|alc[áa]zar|shrine|jinja|-ji\b|dera\b/i },
    musee: { n: 'Musées', e: '🖼️', re: /mus[ée]e|museu|museo|museum|galerie|galleria|exposition|fondation|centre d'art|mus[ée]um|aquarium|planétarium|oceanário/i },
    nature: { n: 'Nature', e: '🌿', re: /parc\b|parque|parco|jardin|bois\b|for[êe]t|plage|\bpraia\b|playa|\bmonte\b(?!-carlo)|massif|glacier|(?:\b|[bdghlmnrstz])see\b|\blake\b|mountains?\b|grotta|\bisland\b|\bisola\b|\bbeach\b|waterfall|spiaggia|lac\b|cascade|gorge|falaise|(?<![a-zà-ÿ])[îi]les?(?![a-zà-ÿ])|montagne|mont\b|volcan|grotte|r[ée]serve|sentier|randonn[ée]e|botani|zoo|baie\b|calanque|crique|dune|vall[ée]e|rivi[èe]re|canal\b|quai\b|promenade|jardim|giardino|park\b|garten/i },
    vue: { n: 'Points de vue', e: '🌅', re: /belv[ée]d[èe]re|miradouro|mirador|panorama|point de vue|vue sur|terrasse|colline|sommet|observatoire|t[ée]l[ée]ph[ée]rique|funiculaire|elevador|rooftop/i },
    quartier: { n: 'Quartiers & ruelles', e: '🧭', re: /^(rue|ruelle|venelle|passage|impasse|place|quartier|vieux|vieille|centre historique|faubourg|calle|carrer|via\b|vicolo|piazza|rua|travessa|beco|largo|praça|pra[çc]a|plaza|bairro|barrio|quartiere|stra(ss|ß)e|gasse|platz|street|lane|square|old town|souk|médina|medina|kasbah|cité)\b|quartier|ruelles?|vieille ville|centre historique|médina|medina|souk/i },
    marche: { n: 'Marchés', e: '🧺', re: /march[ée]|mercado|mercato|markt|market|(?<![a-zà-ÿ])halles?\b|bazar|souk|brocante|puces/i }
  },
  INDOOR: /mus[ée]e|museu|museo|museum|galerie|aquarium|cath[ée]drale|basilique|[ée]glise|palais|op[ée]ra|march[ée] couvert|halles|mercado|th[ée][âa]tre|bain|thermes|biblioth|centre commercial|planétarium|igreja|chiesa|palácio|palazzo/i,

  categorie(nom, desc, path){
    const s = nom + ' ' + (path || []).join(' ');
    if(Plan.CATS.musee.re.test(nom)) return 'musee';
    if(Plan.CATS.marche.re.test(nom)) return 'marche';
    if(Plan.CATS.vue.re.test(nom)) return 'vue';
    if(Plan.CATS.quartier.re.test(nom) || /quartier|rues|ruelles/i.test((path || []).join(' '))) return 'quartier';
    /* « Église du Mont… », « Opéra de Monte-Carlo », « Abbazia di Monte Cassino » restent des monuments. */
    const bati = /ch[aâ]teau|palais|fort|abba|abbey|monast|[ée]glise|church|chiesa|chapel|cath[ée]dral|basili|op[ée]ra|th[ée][âa]tre|theat|casino|sanctuaire|santuario|palazzo|palace|pal[aá]cio|schloss|castel|castle|kirche|duomo|torre|tower/i.test(nom) && !/^(parc|parco|parque|jardin|jardim|giardino|gardens?|park|plage|lac|bois|for[êe]t)\b/i.test(nom);
    if(Plan.CATS.nature.re.test(nom) && !bati) return 'nature';
    if(bati && !/ch[aâ]teau|palais|fort/i.test(nom) && Plan.CATS.nature.re.test(nom)) return 'monument';
    if(Plan.CATS.monument.re.test(nom)) return 'monument';
    /* Le nom ne dit rien (« Alfama », « Chiado ») : on regarde la description. */
    const d = (desc || '').slice(0, 220);
    if(/\b(quartier|bairro|barrio|ruelles?|vieille ville|faubourg)\b/i.test(d) && !/mus[ée]e/i.test(d.slice(0, 60))) return 'quartier';
    if(/\b(place|square|praça|plaza|piazza)\b/i.test(d.slice(0, 80))) return 'quartier';
    if(Plan.CATS.musee.re.test(s + ' ' + desc)) return 'musee';
    if(Plan.CATS.nature.re.test(s)) return 'nature';
    /* Description anglaise de Wikipédia (« Lake in Salzkammergut », « Island of Italy »). */
    if(/^(lake|mountains?|cave|island|islet|glacier|beach|waterfall|volcano|bay)\b/i.test(desc || '')) return 'nature';
    if(Plan.CATS.monument.re.test(desc || '')) return 'monument';
    return 'monument';
  },

  /* Ce qu'on garde de Wikipédia : lieux à visiter, pas les entreprises ni les stations de métro. */
  REJET_WP: /station|gare\b|a[ée]roport|ligne\b|métro|metro|autoroute|route\b|entreprise|soci[ée]t[ée]|banque|club\b|football|stade|universit[ée]|[ée]cole|lyc[ée]e|coll[èe]ge|h[ôo]pital|clinique|ambassade|consulat|minist[èe]re|journal|t[ée]l[ée]vision|radio|si[èe]ge|bureau|immeuble|tribunal|prison|caserne|centre commercial|shopping|h[ôo]tel\b|hotel\b|cin[ée]ma|bataille|[ée]lection|liste\b|famille|paroisse\b|circonscription|arrondissement|freguesia|canton|commune\b|district|municipalit|tournoi|championnat|comp[ée]tition|congr[èe]s|association|commission|r[ée]bellion|r[ée]volte|incident|attentat|[ée]meute|massacre|trait[ée]|accord\b|festival|concours|saison|[ée]pisode|film\b|roman\b|chanson|album|personnage|m[ée]diath[èe]que|centre culturel|syndicat|fondation\b|agence|organisation|parti\b|église (évangélique|protestante unie)|diocèse|archidiocèse|ordre\b|incendie|séisme|tremblement|accident|catastrophe|naufrage|d[ée]raillement|explosion|effondrement|crash\b|tu[ée]rie|fusillade|assassinat|disaster|derailment|shooting|bombing|railway|school|university|hospital|company|airport|motorway|highway|municipality|constituency|election|football|band\b|novel|song\b/i,
  DESC_WP: /\b(fortifications?|remparts?|murailles?|enceinte|walls|old town|monument|[ée]glise|cath[ée]drale|mus[ée]e|ch[âa]teau|palais|place|rue|ruelle|quartier|parc|jardin|pont|tour|basilique|chapelle|mosqu[ée]e|temple|sanctuaire|synagogue|th[ée][âa]tre|op[ée]ra|march[ée]|fontaine|statue|belv[ée]d[èe]re|plage|monast[èe]re|couvent|abbaye|fort|forteresse|citadelle|porte|arc|vestiges?|ruines?|lac|île|colline|mont|jardim|vue|ascenseur|funiculaire|aqueduc|ar[èe]nes?|médina|souk|medersa|tombeau|mausol[ée]e|pagode|jinja|sanctuaire|phare|port|promenade|gratte-ciel|cimeti[èe]re|zoo|aquarium|grotte|cascade|gorges?|church|cathedral|museum|castle|palace|square|street|park|garden|bridge|tower|basilica|chapel|mosque|theat(?:re|er)|market|fountain|statue|viewpoint|beach|monastery|convent|abbey|fortress|citadel|gate|ruins|lake|island|hill|mountain|lighthouse|harbou?r|cemetery|cave|waterfall|canal|windmill|old town|historic)\b/i,
  /* Activités à faire mais pas des visites (gardées dans la liste, pas dans le programme). */
  ACTIVITE: /escape|trampoline|bowling|laser|karting|paintball|location|loueur|louer|cours\b|[ée]cole|club\b|salle\b|fitness|spa\b|piscine|golf|cin[ée]ma|casino|v[ée]l'|v[ée]lo|accrobranche|parc d'attraction|jump/i,

  /* ---------- Ce qu'est un lieu ---------- */
  /* Nature d'un lieu d'après un texte (description Wikipédia, natures Wikidata, nom) : c'est le PREMIER mot qui dit
     ce que c'est qui décide (« cathédrale, siège du diocèse » = un lieu ; « rue à Kyoto » = une rue ; « bataille de
     1868 » = un événement ; « quartier de l'arrondissement de Jongno » = un quartier). À égalité, le plus long gagne
     (« palais présidentiel » avant « palais »). Textes comparés sans accents ni majuscules (norm). */
  NATURES_LIEU: [
    ['evenement', /(^| )(batailles?|sieges?|bombardements?|attaques?|attentats?|incendies?|seismes?|tremblement de terre|massacres?|emeutes?|revoltes?|revolutions?|soulevements?|uprisings?|protests?|rebellion|insurrection|guerres?|combats?|explosions?|accidents?|catastrophes?|naufrages?|fusillade|tuerie|assassinat|coup d etat|manifestations?|greves?|proces|elections?|referendum|traites?|festivals?|salons?(?! de the)|foires?|expositions? (universelle|internationale|specialisee)s?|congres|conferences?|sessions?|competitions?|championnats?|tournois?|courses?|marathons?|editions?|saisons?|evenements?|ceremonies?|celebrations?|parades?|carnavals?|operations?|expeditions?|episodes?|incidents?|epidemies?|pandemies?|conflits?|affaires?|scandales?|battles?|bombings?|attacks?|riots?|earthquakes?|disasters?|shootings?|exhibitions?|trade fairs?|tournaments?|championships?|events?|conflicts?|treaty|treaties)(?= |$)/],
    ['institution', /(^| )(organisations?|organismes?|institutions?|agences?|associations?|entreprises?|societes?|compagnies?|banques?|parti|partis|syndicats?|clubs?|equipes?|federations?|ordre religieux|congregations?|dioceses?|archidioceses?|eveches?|eparchies?|paroisses?|juridictions?|etablissements? (public|publics|de droit public)|radiodiffuseurs?|broadcasters?|cour (de justice|d appel|de cassation|supreme|europeenne|internationale|constitutionnelle|penale|des comptes)|tribunal|tribunaux|parlements?|assemblees?|senat|conseils?|commissions?|ministeres?|gouvernements?|administrations?|autorites?|police|armees?|regiments?|universites?|ecoles?|lycees?|colleges?|academies?|ambassades?|consulats?|hopitaux|hopital|cliniques?|prisons?|penitenciers?|centres? (penitentiaire|de detention)s?|maisons? d arret|casernes?|bureaux? de poste|organizations?|company|companies|corporations?|banks?|political party|courts?|parliaments?|councils?|ministry|government|agency|schools?|university|diocese|archdiocese|teams?|embassy|hospitals?)(?= |$)/],
    ['admin', /(^| )(divisions? administratives?|arrondissements?|circonscriptions?|subdivisions?|districts?(?! historiques?)|cantons?|provinces?|regions?|departements?|comtes?|oblasts?|prefectures?|gouvernorats?|voivodies?|etats? federes?|etats?|royaumes?|empires?|principautes?|republiques?|pays|country|countries|kingdom|empire|sovereign state|county|counties|administrative|electoral|(libres? )?consortiums?|villes? metropolitaines?|metropolitan city|boroughs?|unites? territoriales?|collectivites? territoriales?|intercommunalites?|communautes? (de communes|d agglomeration|urbaines?)|territorial (unit|entity))(?= |$)/],
    /* Formes du relief qu'on ne visite pas (fossé tectonique, bassin, faille) : de la géologie, pas une visite. */
    ['geologie', /(^| )(depressions?( geologiques?| tectoniques?)?|fosses? tectoniques?|fosses? d effondrement|grabens?|bassins? (sedimentaires?|versants?|hydrographiques?)|failles?|synclinal|anticlinal|formations? geologiques?|unites? geologiques?|plaques? tectoniques?|geological formation|tectonic|graben|trench|fault|drainage basin|watershed|mesoregions?|macroregions?|microregions?|regions? (physiques?|naturelles?|geographiques?)|physiographic (region|division|province)s?|etages? (geologiques?|stratigraphiques?)|(ages?|epoques?|periodes?|eres?) geologiques?|geologic (age|stage|period|epoch)s?)(?= |$)/],
    ['localite', /(^| )(villes?|villages?|localites?|communes?|comune|gemeinde|municipio|concelho|gmina|obec|kommune|hameaux?|hameau|bourgs?|frazione|freguesia|towns?|city|municipality|human settlement|census|settlements?|etablissement humain|station balneaire|banlieues?|agglomerations?)(?= |$)/],
    ['transport', /(^| )(gares?|stations?(?! (balneaire|thermale|de ski|de sports))|arrets?|aeroports?|aerodromes?|heliports?|lignes?|autoroutes?|routes?|voie rapide|echangeurs?|boulevard peripherique|terminal|terminaux|capitainerie|port (de commerce|de marchandises|industriel|autonome)|parkings?|depots?|centrales? (electrique|nucleaire|thermique|hydroelectrique)s?|usines?|station d epuration|ponts? (routier|ferroviaire|autoroutier)s?|viaducs? (ferroviaire|autoroutier|routier)s?|tunnels? (ferroviaire|routier)s?|railway|airport|highway|motorway|road|interchange|power station|factory|emetteurs?|antennes? relais|relais hertziens?|transmitters?|radio masts?|transmission towers?|feux? d alignement|range (front |rear )?lights?|(rear|front) range lights?|balises?|beacons?)(?= |$)/],
    ['commerce', /(^| )(magasins?|boutiques?|centres? commercia(l|ux)|galeries? marchandes?|supermarches?|hypermarches?|grands? magasins?|restaurants?|restauration rapide|fast food|bar|discotheques?|boites? de nuit|cinemas?|multiplexes?|salles? de cinema|hotels? (de luxe|a|au|aux|en|in|situe|dans)|hotels? (5|4|cinq|quatre) etoiles|chaine hoteliere|etablissements? hoteliers?|auberges? de jeunesse|hostels?|agences? de voyages?|tour operateurs?|travel agency|tour operators?|safaris?|tours (and |et )?safaris?|(eco|culture|city|walking|boat|bike|food|private|guided) tours?|location de|loueurs?|rental|shops?|stores?|shopping|mall|supermarket|nightclubs?|marques?|enseignes?|parfumeries?|perfumer(y|ies)|parfums?|perfumes?|fabricants?|manufacturers?|brands?|hotels? (de luxe|a|au|aux|en|in|situe|dans|of)|hotels?(?= *$)|luxury hotels?|hotel chain)(?= |$)/],
    /* Bâtiments qui servent (bibliothèque, mairie, maison de la culture, salle de concert) : une visite seulement s'ils
       sont connus (Plan.lieux). */
    ['fonctionnel', /(^| )(bibliotheques?|mediatheques?|archives|hotels? de ville|mairies?|maisons? de la culture|maisons? de la musique|maisons? des arts|centres? culturels?|centres? des arts|palais de la culture|salles? de concerts?|salles? de spectacles?|auditoriums?|bureaux? de poste|libraries|library|city halls?|town halls?|cultural cent(er|re)s?|concert halls?|performing arts cent(er|re)s?|post offices?)(?= |$)/],
    ['loisir', /(^| )(stades?|arenas?|salles? omnisports|salles? de sport|patinoires?|hippodromes?|velodromes?|circuits? (automobile|de course)s?|golf|terrains? de golf|parcours de golf|domaines? skiables?|stations? de ski|remontees? mecaniques?|telesieges?|piscines?|centres? aquatiques?|parcs? aquatiques?|parcs? d attractions|parcs? de loisirs|parcs? a theme|fetes? foraines?|palais (omnisports|des sports)|salles? de concerts? et de sports?|karting|bowling|parcs? des expositions|centres? des congres|centres? de conventions|centres? d exposition|palais des congres|palais des expositions|salles? polyvalentes?|stadium|golf course|ski resort|ski area|amusement park|theme park|water park|convention cent(er|re)|exhibition cent(er|re)|racecourse|sports venue)(?= |$)/],
    ['notion', /(^| )(types? de|projets?|project|creatures?|monstres?|cryptides?|mythologiques?|legendary creature|formes? de|styles?|techniques?|methodes?|processus|activites?|sports?|disciplines?|metiers?|professions?|ensemble des|notions?|concepts?|personnes?|familles?|dynasties?|films?|romans?|livres?|albums?|chansons?|oeuvres?|objets?|artefacts?|sculptures?|tableaux?|peintures?|fresques?|journal|journaux|revues?|magazines?|chaines? de television|radio|langues?|peuples?|ethnies?|especes?|races?|plats?|recettes?|liste|listes|page d homonymie|homonymie|patronymes?|personnages?|ecrivains?|peintres?|architectes?|homme politique|femme politique|rois?|reines?|empereurs?|papes?|eveques?|jeux? video|logiciels?|sites? web|type of|style of|list of|paintings?|novels?|songs?|species|dish|person|family|video game|software|website|mouvement artistique|art movement|civilisations?|religions?|epoques?|periodes?)(?= |$)/],
    /* Une rivière entière (« Paglia », « Chiani ») n'est pas une visite ; un pont, un quai ou une promenade le long
       de l'eau, si (ils sont nommés avant). */
    ['riviere', /(^| )(rivieres?|fleuves?|cours d eau|affluents?|torrents?|rivers?|streams?|tributary|fiume|fluss)(?= |$)/],
    ['rue', /(^| )(rues?|ruelles?|avenues?|boulevards?|allees?|chaussees?|voies?|venelles?|impasses?|streets?|roads?|lanes?|calle|via|rua|strasse|gasse|prospekt|perspective)(?= |$)/],
    ['cimetiere', /(^| )(cimetieres?|cemetery|cemeteries|friedhof|cementerio|cimitero|cemiterio|columbarium|ossuaires?)(?= |$)/],
    ['sommet', /(^| )(sommets?|pics?|montagnes?|monts?|aiguilles?|cols?|refuges? (de montagne|alpins?)|bivouacs?|massifs?|mountain huts?|alpine huts?|chaines? de montagnes|mountains?|peaks?|summits?|mount|monte|berg|horn|pizzo|cerro|volcans?|volcano)(?= |$)/],
    /* (« Siège du Parlement » : un bâtiment officiel, pas un siège militaire.) */
    ['exterieur', /(^| )(sieges? (du |de la |de l |des )?(parlements?|gouvernements?|senat|assemblees?|conseils?|pouvoir|presidence)|residences? officielles?|residences? presidentielles?|palais presidentiels?|siege du gouvernement|sieges? sociaux|siege social|quartiers? generaux|quartier general|batiments? (gouvernementa(l|ux)|administratifs?|officiels?)|immeubles? de bureaux|bureaux|official residence|government building|office building|headquarters|palais de justice|hotel de prefecture)(?= |$)/],
    ['quartier', /(^| )(quartiers?|vieille ville|centre historique|centre ville|medina|souks?|kasbah|ghetto|chinatown|neighbou?rhoods?|historic district|old town|old city|districts? historiques?)(?= |$)/],
    ['lieu', /(^| )(monuments?|memorial|memoriaux|eglises?|chapelles?|cathedrales?|basiliques?|collegiales?|abbatiales?|abbayes?|monasteres?|couvents?|prieures?|chartreuses?|temples?|sanctuaires?|mosquees?|synagogues?|pagodes?|stupas?|shrines?|jinja|edifices?|batiments?|immeubles?|maisons?|demeures?|manoirs?|villas?|hotels? (particulier|de ville|dieu)s?|mairies?|beffrois?|palais|chateaux?|forts?|forteresses?|fortifications?|citadelles?|bastions?|remparts?|enceintes?|murailles?|portes?|arcs?|obelisques?|colonnes?|statues?|fontaines?|places?|squares?|esplanades?|parvis|jardins?|parcs?|bois|forets?|lacs?|etangs?|canal|canaux|quais?|promenades?|plages?|criques?|calanques?|baies?|iles?|ilots?|presqu iles?|caps?|pointes?|falaises?|grottes?|caves?|cascades?|chutes?|gorges?|vallees?|canyons?|belvederes?|points? de vue|panoramas?|collines?|musees?|museums?|galeries?|pinacotheques?|centres? d art|aquariums?|zoos?|jardins? botaniques?|planetariums?|observatoires?|theatres?|amphitheatres?|operas?|marches?|halles?|bazars?|sites?|ruines?|vestiges?|necropoles?|tombeaux?|tombes?|mausolees?|catacombes?|thermes?|aqueducs?|ponts?|phares?|moulins?|gratte ciels?|tours?|donjons?|campaniles?|clochers?|minarets?|patrimoine|lieux? de culte|lieux? historiques?|attractions? touristiques?|sites? touristiques?|curiosites?|forum|agora|acropole|hypogees?|carrieres?|casa|palazzo|castello|chiesa|duomo|basilica|cattedrale|torre|porta|teatro|anfiteatro|piazza|fontana|museo|iglesia|catedral|palacio|castillo|alcazar|alcazaba|plaza|banos|puertas?|puentes?|capillas?|convento|monasterio|mezquita|templo|ermita|palau|kapelle|kloster|brucke|kerk|igreja|mosteiro|praca|castelo|church|cathedral|chapel|abbey|monastery|priory|mosque|castle|palace|fortress|fortifications?|towers?|gates?|walls|squares?|parks?|gardens?|museum|gallery|theat(re|er)s?|amphitheat(re|er)|opera house|concert hall|markets?|bridges?|lighthouses?|beach|beaches|lakes?|islands?|waterfalls?|viewpoints?|hills?|ruins|archaeological site|historic site|mansions?|houses?|buildings?|landmarks?|memorials?|fountains?|tombs?|mausoleums?|skyscrapers?|kirche|schloss|burg|dom|munster|platz|rathaus)(?= |$)/]
  ],
  natureLieu(txt){
    const d = norm(txt);
    if(!d) return null;
    let best = null, i0 = Infinity, l0 = 0;
    for(const [k, re] of Plan.NATURES_LIEU){
      const m = re.exec(d);
      if(!m) continue;
      const i = m.index + m[1].length, l = m[0].length - m[1].length;
      if(i < i0 || (i === i0 && l > l0)){ i0 = i; l0 = l; best = k; }
    }
    return best;
  },
  NON_LIEU: ['evenement', 'institution', 'admin', 'transport', 'commerce', 'loisir', 'notion', 'riviere', 'geologie'],
  /* Natures Wikidata une par une (« hôtel|bâtiment ») : ce que dit chacune. */
  typesDisent(types){
    const out = new Set();
    String(types || '').split('|').forEach(t => { const n = Plan.natureLieu(t); if(n) out.add(n); });
    return out;
  },
  /* Peu connu (moins de 20 Wikipédia) et une de ses natures Wikidata dit hôtel, entreprise, gare, émetteur… :
     pas une visite, même si une autre nature dit « bâtiment ». */
  typeNonLieu(types, sites){
    const t = Plan.typesDisent(types);
    /* Un stade se visite rarement : seulement s'il est mondialement connu. */
    if(t.has('loisir') && (sites || 0) < 60 && !/(^| )(romains?|antiques?|grecs?|archeologiques?|roman|ancient|greek|archaeological)( |$)/.test(norm(types || ''))) return true;
    if((sites || 0) >= 20) return false;
    /* Une autre nature dit déjà un lieu (« théâtre grec », « parc archéologique ») : seules celles qui disent ce qu'on
       vend, un transport ou un organisme l'écartent ; une nature mal nommée (« objet du musée… ») ne compte pas. */
    if(t.has('lieu')) return ['commerce', 'transport', 'institution', 'admin'].some(n => t.has(n));
    return Plan.NON_LIEU.some(n => t.has(n));
  },
  /* Bibliothèque, mairie, maison de la culture, salle de concert : une visite seulement si le lieu est connu. */
  fonctionnel(nats, types){
    if(nats.includes('fonctionnel')) return true;
    return Plan.typesDisent(types).has('fonctionnel') && !/(^| )(musee|museum|galerie|gallery)/.test(norm(types || ''));
  },
  /* Sûrement pas une visite (gare, bataille, entreprise, diocèse, salon…) : la description décide, sinon le titre. */
  pasUnLieu(titre, desc){
    const n = Plan.natureLieu(desc) || Plan.natureLieu(String(titre || '').replace(/\s*\(.*\)$/, ''));
    return Plan.NON_LIEU.includes(n);
  },
  /* Catégorie d'après le premier mot qui dit ce qu'est le lieu (« musée d'art » = musée, même nommé « Kunsthalle »). */
  CATS_MOTS: [
    ['musee', /(^| )(musees?|museums?|museo|museu|galeries? d art|galerie|gallery|pinacotheques?|centres? d art|aquariums?|planetariums?|oceanarium)(?= |$)/],
    ['monument', /(^| )(parcs? archeologiques?|sites? archeologiques?|zones? archeologiques?|archaeological (site|park)|cite antique|ruines?|vestiges?|necropoles?|eglises?|chapelles?|cathedrales?|basiliques?|abbayes?|monasteres?|couvents?|temples?|sanctuaires?|mosquees?|synagogues?|pagodes?|chateaux?|palais|forts?|forteresses?|citadelles?|remparts?|tours?|portes?|arcs?|theatres?|amphitheatres?|operas?|salles? de concerts?|edifices?|batiments?|maisons?|villas?|monuments?|memorial|statues?|fontaines?|aqueducs?|ponts?|phares?|moulins?|tombeaux?|mausolees?|catacombes?|thermes?|church|cathedral|chapel|abbey|monastery|mosque|castle|palace|fortress|tower|gate|theat(re|er)|bridge|lighthouse|mansion|house|building|monument|memorial|statue|fountain|tomb)(?= |$)/],
    ['nature', /(^| )(parcs?|jardins?|bois|forets?|lacs?|etangs?|plages?|criques?|calanques?|baies?|iles?|ilots?|caps?|falaises?|grottes?|cascades?|chutes?|gorges?|vallees?|canyons?|sommets?|montagnes?|monts?|volcans?|reserves? naturelles?|zoos?|park|garden|lake|beach|island|cave|waterfall|mountain|forest)(?= |$)/],
    ['vue', /(^| )(belvederes?|points? de vue|panoramas?|miradouro|mirador|observatoires?|collines?|viewpoint|hill)(?= |$)/],
    ['quartier', /(^| )(quartiers?|vieille ville|centre historique|medina|kasbah|ghetto|places?|squares?|piazza|plaza|praca|rues?|ruelles?|old town|square|street)(?= |$)/],
    ['marche', /(^| )(marches? (couverts?|aux|de|du|des|central|municipal)|marches?|halles?|souks?|bazars?|markets?|mercado|mercato|markthalle)(?= |$)/]
  ],
  catDe(txt){
    const d = norm(txt);
    if(!d) return null;
    let best = null, i0 = Infinity, l0 = 0;
    for(const [k, re] of Plan.CATS_MOTS){
      const m = re.exec(d);
      if(!m) continue;
      const i = m.index + m[1].length, l = m[0].length - m[1].length;
      if(i < i0 || (i === i0 && l > l0)){ i0 = i; l0 = l; best = k; }
    }
    return best;
  },
  /* Grand site qui demande du temps (site archéologique, complexe de temples, ensemble palatial). */
  GRAND_SITE: /(^| )(sites? archeologiques?|parcs? archeologiques?|zones? archeologiques?|archaeological (site|park)|cite antique|ville antique|complexe|ensemble (monumental|palatial|religieux)|temple complex|acropole|necropole)( |$)/,

  /* Mots qui ne distinguent pas deux lieux : articles, « saint », etc. */
  MOTS_VIDES: new Set('de du des la le les l d di del della dello degli delle dei do da dos das the of a au aux en et y e and und san santa santo santi santos sao saint sainte saints saintes st ste sts ss sankt sv sveti sveta sveto svete svetog'.split(' ')),
  /* Deux noms du même lieu ? (« Cathédrale Saint-Alexandre-Nevski de Sofia » = « Cathédrale Alexandre-Nevski »,
     « Palais du Parlement (Bucarest) » = « Palais du Parlement » ; mais « Théâtre grec archaïque » ≠ « Théâtre grec »).
     Les mots du nom de la ville ne comptent pas. Un mot de type (église, temple, musée…) de plus est accepté
     seulement tout près (300 m) : « Temples de Karnak » = « Karnak ». */
  memeNom(a, b, ville, km){
    const vide = new Set(norm(ville || '').split(' ').filter(Boolean));
    const mots = s => norm(String(s || '').replace(/\s*\(.*\)$/, '')).split(' ').filter(w => w && !Plan.MOTS_VIDES.has(w) && !vide.has(w));
    const A = mots(a), B = mots(b);
    if(!A.length || !B.length) return false;
    const [p, g] = A.length <= B.length ? [A, B] : [B, A];
    if(!p.every(w => g.includes(w))) return false;
    const reste = g.filter(w => !p.includes(w));
    if(!reste.length) return true;
    return reste.length === 1 && km != null && km < 0.3 && p.some(w => w.length >= 4) && !!Plan.catDe(reste[0]);
  },

  /* Petite destination (Positano, Kotor, Gordes) : le plus beau, c'est souvent le village lui-même.
     On ajoute une flânerie dans ses ruelles, en tête quand il y a peu d'autres lieux. */
  flanerie(lieux, D){
    if(!D || D.lat == null || lieux.some(l => l.id === 'flaner')) return lieux;
    const proches = lieux.filter(l => l.lat != null && distKm(D.lat, D.lon, l.lat, l.lon) < 3).length;
    if(proches >= 12 && lieux.length >= 3) return lieux;
    /* Une île, une région, un lac : son point est souvent en pleine nature ou dans l'eau, ce n'est pas un lieu où flâner. */
    if(Plan.natureEtendue(D) && proches < 3) return lieux;
    lieux.push({ id: 'flaner', src: 'guide', type: 'voir', nom: 'Flâner dans ' + D.name, desc: 'Ici, le plus beau, c\'est le lieu lui-même : prends le temps de t\'y promener, sans plan.', lat: D.lat, lon: D.lon, cat: 'quartier', img: D.img || null, rang: lieux.length < 3 ? 70 : 175, sites: 0 });
    lieux.sort((a, b) => b.rang - a.rang);
    return lieux;
  },

  /* La destination elle-même (« Santorini » à Santorin) n'est pas un lieu à voir.
     Nom identique, ou presque identique (1 ou 2 lettres de plus) pour une île ou une ville. Jamais « contient le nom ». */
  estLaDestination(p, centre){
    const cibles = [centre.nom, centre.wv].filter(Boolean).map(t => norm(String(t).replace(/\s*\(.*\)$/, ''))).filter(Boolean);
    if(!cibles.length) return false;
    const noms = [p.title || p.nom, p.nomFr].filter(Boolean).map(t => norm(String(t).replace(/\s*\(.*\)$/, '')));
    if(noms.some(n => cibles.includes(n))) return true;
    const lieu = /\b(island|isle|archipelago|town|city|village|municipality|[îi]le|archipel|ville|commune)\b/i.test(p.desc || '');
    const proche = centre.lat == null || p.lat == null || distKm(centre.lat, centre.lon, p.lat, p.lon) < 15;
    return lieu && proche && noms.some(n => cibles.some(c => n !== c && !/ /.test(n + c) && Math.min(n.length, c.length) >= 4 && Math.abs(n.length - c.length) <= 2 && (n.startsWith(c) || c.startsWith(n))));
  },
  /* Clé d'un nom sans mot générique ni espace : « Lac Hallstättersee » = « Hallstätter See », « Massif du Dachstein » = « Dachstein Mountains ». */
  cleNom(n){
    return norm(n).replace(/^(lac|lago|lake|massif|mont|monte|glacier|ghiacciaio)( (de la|de l|des|du|de|d|di|del|della|of))? /, '')
      .replace(/ (lake|mountains?|massif|glacier|range)$/, '').replace(/ /g, '');
  },

  /* Rassemble tout ce qu'on peut visiter, sans doublons. */
  /* Nom affichable : sans « , Orvieto » ni « (Bucarest) » quand c'est la ville visitée, et sans article devant un nom
     commun (« le monastère Antim » → « Monastère Antim »). */
  nomPropre(nom, ville){
    let n = String(nom || '').replace(/\s+/g, ' ').trim();
    const v = norm(ville || '');
    if(v){
      const m = /^(.*?)\s*(?:,\s*|\s\()([^,()]+)\)?$/.exec(n);
      /* La ville sous une autre graphie compte aussi (« , Cusco » à Cuzco) : une lettre de différence au plus. */
      if(m && m[1].length >= 3 && (norm(m[2]) === v || (v.length >= 4 && Plan.ecart1(norm(m[2]), v)))) n = m[1];
    }
    n = n.replace(/\s*\((ville|city|lieu)\)$/i, '');
    const a = /^(?:(?:le|la|les|the)\s+|l['’]\s*)(\S.*)$/i.exec(n);
    if(a && /^[a-zà-ÿ]/.test(a[1])) n = a[1];
    return Plan.maj(n);
  },
  /* Nom anglais sans nom français (article de Wikipédia en anglais, sans libellé français dans Wikidata) : le mot qui
     dit ce qu'est le lieu est traduit, le nom propre reste (« Dzhumaya Mosque » → « Mosquée Dzhumaya », « Library of
     Philippopolis » → « Bibliothèque de Philippopolis », « Jaworzynka Valley » → « Vallée de Jaworzynka »). Un nom
     qui contient d'autres mots anglais (« Museum of Zakopane Style at Villa Koliba ») reste tel quel. */
  MOTS_EN: { museum: 'Musée', gallery: 'Galerie', mosque: 'Mosquée', church: 'Église', cathedral: 'Cathédrale', synagogue: 'Synagogue', monastery: 'Monastère', convent: 'Couvent', abbey: 'Abbaye', basilica: 'Basilique', chapel: 'Chapelle', palace: 'Palais', castle: 'Château', fortress: 'Forteresse', fort: 'Fort', citadel: 'Citadelle', tower: 'Tour', bridge: 'Pont', gate: 'Porte', square: 'Place', park: 'Parc', garden: 'Jardin', gardens: 'Jardins', lake: 'Lac', valley: 'Vallée', theatre: 'Théâtre', theater: 'Théâtre', amphitheatre: 'Amphithéâtre', amphitheater: 'Amphithéâtre', library: 'Bibliothèque', market: 'Marché', temple: 'Temple', shrine: 'Sanctuaire', cemetery: 'Cimetière', waterfall: 'Cascade', falls: 'Chutes', cave: 'Grotte', fountain: 'Fontaine', memorial: 'Mémorial', monument: 'Monument', house: 'Maison', ruins: 'Ruines', hill: 'Colline', island: 'Île', beach: 'Plage', mountain: 'Mont', forest: 'Forêt', gorge: 'Gorges', canyon: 'Canyon', baths: 'Thermes', walls: 'Remparts', lighthouse: 'Phare', mausoleum: 'Mausolée', tomb: 'Tombeau', statue: 'Statue' },
  DE_EN: /^(Vallée|Lac|Grotte|Gorges|Cascade|Chutes|Forêt|Colline|Plage|Île)$/,
  POINTS_EN: { eastern: 'est', western: 'ouest', northern: 'nord', southern: 'sud' },
  franciser(nom){
    const n = String(nom || '').trim(), M = Plan.MOTS_EN;
    const propre = s => s.split(/\s+/).every(w => /^[A-ZÀ-Ý0-9ÄÖÜŁŚŻŹĆŃ'’-]/.test(w) && !M[w.toLowerCase()]);
    const de = s => (/^[AEIOUYÀÂÉÈÊÎÔÛ]/i.test(s) ? 'd\'' : 'de ') + s;
    let m = /^(.+?)\s+([A-Za-z]+)$/.exec(n);
    if(m && M[m[2].toLowerCase()] && propre(m[1])) return M[m[2].toLowerCase()] + (Plan.DE_EN.test(M[m[2].toLowerCase()]) ? ' ' + de(m[1]) : ' ' + m[1]);
    m = /^(?:(Eastern|Western|Northern|Southern)\s+)?([A-Za-z]+)\s+of\s+(?:the\s+)?(.+)$/i.exec(n);
    if(m && M[m[2].toLowerCase()] && propre(m[3])) return M[m[2].toLowerCase()] + (m[1] ? ' ' + Plan.POINTS_EN[m[1].toLowerCase()] : '') + ' ' + de(m[3]);
    /* « Museum Jorge Rando » : le mot anglais devant un nom propre. */
    m = /^([A-Za-z]+)\s+(.+)$/.exec(n);
    if(m && /^(Museum|Gallery|Cathedral|Basilica|Mosque|Monastery|Abbey|Castle|Palace)$/.test(m[1]) && /\s/.test(m[2]) && propre(m[2]) &&!Plan.natureLieu(m[2]) && !Plan.catDe(m[2])) return M[m[1].toLowerCase()] + ' ' + m[2];
    return n;
  },
  /* Deux mots qui ne diffèrent que d'une lettre (changée, en plus ou en moins). */
  ecart1(a, b){
    if(a === b) return true;
    if(Math.abs(a.length - b.length) > 1) return false;
    let i = 0; while(i < a.length && a[i] === b[i]) i++;
    return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
  },
  /* Nom d'une fiche du guide : le nom français de sa fiche Wikidata quand le guide donne un nom générique
     (« Le parlement »), ou un nom étranger qui n'a aucun mot en commun avec le nom français (« Ateneul Român »
     → « Athénée roumain »). Jamais d'après une fiche trouvée par recherche approchée. */
  nomGuide(l, ville){
    const brut = Plan.nomPropre(l.nom, ville);
    const fr = l.nomFr && l.qidCherche !== 'approx' ? Plan.nomPropre(l.nomFr.replace(/\s*\(.*\)$/, ''), ville) : '';
    /* (Sans nom français : le mot anglais qui dit ce qu'est le lieu est traduit, « Museum Jorge Rando ».) */
    if(!fr) return /^(Museum|Gallery|Cathedral|Basilica|Mosque|Monastery|Abbey|Castle|Palace)\s/.test(brut) ? Plan.franciser(brut) : brut;
    if(norm(fr) === norm(brut)) return brut;
    const generique = /^(?:(?:le|la|les|the)\s+|l['’]\s*)[a-zà-ÿ]/.test(l.nom.trim().replace(/^./, c => c.toLowerCase())) || !/\s/.test(norm(l.nom)) && !/^[A-ZÀ-Ý]/.test(l.nom.trim());
    const mots = s => norm(s).split(' ').filter(w => w.length >= 3 && !Plan.MOTS_VIDES.has(w));
    const commun = mots(brut).some(w => mots(fr).includes(w));
    /* Nom ambigu (« Église Santa Maria ») que le nom français précise (« Église Santa Maria del Popolo ») : tous les
       mots du guide y sont, et il ajoute un vrai nom (pas seulement « église » ou le nom de la ville). */
    const type = w => !!Plan.catDe(w) || !!Plan.natureLieu(w);
    const vide = new Set(norm(ville || '').split(' '));
    const precise = mots(brut).length && mots(brut).every(w => mots(fr).includes(w)) && mots(fr).some(w => !mots(brut).includes(w) && !type(w) && !vide.has(w));
    /* Nom local ou anglais du même lieu (« Puerta de Elvira », « St Paul's Cathedral ») : le nom français de Wikidata
       commence par le mot qui dit ce qu'est le lieu (« Porte d'Elvira », « Cathédrale Saint-Paul ») et pas le guide. */
    /* (« … de Londres » en fin de nom français : la ville visitée, retirée.) */
    const premier = s => norm(s).split(' ')[0] || '';
    const frCourt = fr.replace(/\s+(?:de |d['’]|du )\s*([^\s]+)$/i, (m, v) => norm(v) === norm(ville || '') ? '' : m);
    /* (Seulement si le guide aussi dit ce qu'est le lieu, dans une autre langue, au début ou à la fin du nom :
       « Santa Maria della Vittoria » reste tel quel.) */
    const dernier = s => norm(s).split(' ').pop() || '';
    const enFr = type(premier(frCourt)) && premier(frCourt) !== premier(brut) && (type(premier(brut)) || type(dernier(brut))) && !norm(frCourt).split(' ').includes(premier(brut)) && frCourt.length <= brut.length + 12;
    if(enFr && !generique && commun && !precise) return frCourt;
    return generique || !commun || precise ? fr : brut;
  },

  lieux(guide, wpNear, centre){
    const out = [];
    const ville = centre && centre.nom;
    /* Les mots du nom de la ville et du pays ne distinguent pas deux lieux (« Bibliothèque nationale de Bulgarie
       Saints-Cyrille-et-Méthode » = « Bibliothèque nationale Saints-Cyrille-et-Méthode »). */
    const sansDistinction = [ville, centre && centre.pays].filter(Boolean).join(' ');
    /* Le même lieu déjà retenu : même fiche Wikidata, ou même nom (à quelques mots vides près) à moins de 600 m
       (ou sans position connue). */
    const deja = (noms, lat, lon, qid) => out.find(o => (qid && o.qid === qid)
      || noms.filter(Boolean).some(n => [o.nom, o.nomGuide, o.wpTitle].filter(Boolean).some(m => {
        const km = lat == null || o.lat == null ? null : distKm(lat, lon, o.lat, o.lon);
        return (km == null || km < 0.6) && Plan.memeNom(n, m, sansDistinction, km);
      })));
    /* Complète un lieu avec ce que l'autre version sait de plus : la position surtout (une fiche du guide sans
       coordonnées et l'article de Wikipédia qui en a, à Bucarest), la fiche Wikidata, la notoriété, la photo. */
    const completer = (g, x) => {
      if(g.lat == null && x.lat != null){ g.lat = x.lat; g.lon = x.lon; if(g.src === 'guide') g.rang += 38; }
      if(!g.qid && x.qid) g.qid = x.qid;
      if(!g.img && x.img) g.img = x.img;
      if(!g.desc && x.desc) g.desc = x.desc;
      if(!g.types && x.types) g.types = x.types;
      if(!g.parents && x.parents) g.parents = x.parents;
      if(!g.surf && x.surf) g.surf = x.surf;
      if(!g.wpTitle && x.wpTitle) g.wpTitle = x.wpTitle;
      if((x.sites || 0) > (g.sites || 0) && !g.exterieur){ g.rang += Plan.fame(x.sites) - Plan.fame(g.sites); g.sites = x.sites; }
    };
    if(guide){
      guide.listings.filter(l => l.type === 'voir' || l.type === 'faire').forEach((l, i) => {
        if(centre && centre.nom && norm(l.nom) === norm(centre.nom)) return;
        const nom = Plan.nomGuide(l, ville);
        /* Ce que dit le nom, et ce que dit Wikidata de la fiche reliée. */
        /* Une fiche placée à des centaines de kilomètres (« Go Bus - Le Caire / Louxor ») n'est pas un lieu de la ville. */
        if(centre && l.lat != null && distKm(centre.lat, centre.lon, l.lat, l.lon) > 150) return;
        /* Le début du texte du guide dit souvent ce qu'est l'adresse (« Magasin vendant de l'alcool »). */
        const natTxt = Plan.natureLieu((l.desc || '').split(/[.,;:(]/)[0].slice(0, 60));
        let natNom = Plan.natureLieu(l.nom);
        if(!natNom && natTxt === 'commerce') natNom = 'commerce';
        const natWd = Plan.natureLieu(l.wdDesc) || Plan.natureLieu(l.types);
        let qid = l.qid, sites = l.sites || 0;
        /* Fiche reliée à un événement ou à une notion : ni son identifiant ni sa notoriété ne sont ceux du lieu. */
        if(natWd === 'evenement' || natWd === 'notion'){ qid = ''; sites = 0; }
        /* Institution (Cour européenne des droits de l'homme, Parlement) : un bâtiment à voir de l'extérieur ;
           la notoriété de l'institution n'est pas celle du lieu. */
        const exterieur = natWd === 'institution' || natWd === 'exterieur' || natNom === 'exterieur' || natNom === 'institution';
        /* (Un bâtiment officiel, lui, garde sa notoriété : la fiche est celle du bâtiment, Buckingham ou Westminster.) */
        if(natWd === 'institution' || (exterieur && natWd !== 'exterieur')) sites = 0;
        const ancien = /romain|antique|grec|ancien|medieval|historique|thermal|roman|ancient|greek/.test(norm(l.nom));
        /* Restaurant, agence de safari, salon, billetterie : pas une visite (gardé dans la liste, pas au programme). */
        /* (Un stade, un parc des expositions : le nom ou la fiche Wikidata le disent.) */
        const pasVisite = natNom === 'commerce' || natNom === 'evenement' || ((natNom === 'loisir' || natWd === 'loisir') && !ancien) || /^(billet+erie|guichet|office de tourisme|point info|ticket office)/.test(norm(l.nom));
        /* Rubrique « Faire » : une visite seulement si le nom dit un lieu (plage, parc, grotte, musée…) ou si c'est
           un lieu connu ; sinon c'est une activité (balade en pousse-pousse, croisière, compagnie de bateaux). */
        const lieuNom = ['lieu', 'quartier', 'rue', 'sommet', 'cimetiere'].includes(natNom) || !!Plan.catDe(l.nom);
        const activite = pasVisite || (l.type === 'faire' && (Plan.ACTIVITE.test(l.nom) || !(lieuNom || (qid && sites >= 3))))
          /* (Mots entiers : le musée Carnavalet n'est pas un carnaval.) */
          || /(^|[^a-zà-ÿ])(carnaval|carnival|festival|f[êe]te des?|parade|marathon)(?![a-zà-ÿ])/i.test(l.nom)
          /* Fiche reliée à une notion sans position (« Fouille archéologique », « Visite guidée ») et dont le nom
             n'a pas de nom propre : ce n'est pas un lieu précis. */
          || (l.notion && !natNom && /^[A-ZÀ-Ý][^A-ZÀ-Ý\d]*$/.test(l.nom.trim()));
        const img = l.image ? commons(l.image, 500) : Plan.photoGuide(guide, l.nom, l.alt);
        const d = deja([nom, l.nom, l.wp], l.lat, l.lon, qid);
        if(d){ completer(d, { lat: l.lat, lon: l.lon, qid, img, desc: l.desc, types: l.types, parents: l.parents, surf: l.surf, sites }); return; }
        /* Un lieu peu connu de Wikidata dont une nature dit hôtel, magasin, entreprise (« Belmond Palacio Nazarenas »,
           « 4711 ») : pas une visite (gardé dans la liste). */
        /* (Le guide l'a choisi : une gare aux azulejos reste ; seul ce qui se vend ou s'achète est écarté.) */
        const nonLieuWd = !!qid && sites < 20 && Plan.typesDisent(l.types).has('commerce');
        /* Bibliothèque, mairie, maison de la culture peu connues : en fin de liste. */
        const fonc = Plan.fonctionnel([natNom, natWd], l.types) && sites < 40;
        /* Catégorie : ce que dit Wikidata d'abord (« Vallée des Temples » est un site archéologique, pas une vallée ;
           « Trinité-des-Monts » une église), puis le nom. */
        const catNom = Plan.catDe(nom), catWd = qid && l.qidCherche !== 'approx' ? Plan.catDe(l.wdDesc) : null;
        out.push({
          id: 'v' + norm(l.nom).replace(/ /g, '-').slice(0, 40), src: 'guide', type: l.type, nom, nomGuide: nom !== l.nom ? l.nom : undefined, desc: l.desc, lat: l.lat, lon: l.lon, regionale: l.regionale || undefined,
          qid, adresse: l.adresse, horaire: l.horaire, prix: l.prix, url: l.url, tel: l.tel, quartier: Plan.quartierDe(l),
          cat: catWd || catNom || Plan.catDe(l.types) || Plan.categorie(nom, l.desc, l.path), activite: activite || nonLieuWd || undefined, wp: l.wp, img,
          types: l.types || undefined, parents: l.parents || undefined, surf: l.surf || undefined, exterieur: exterieur || undefined, fonctionnel: fonc || undefined,
          wdDesc: qid && l.wdDesc ? l.wdDesc : undefined,
          rang: 100 - (l.ordre != null ? l.ordre : i) * 0.4 + (l.desc || l.marqueur ? 10 : 0) + (l.marqueur ? 8 : 0) + (l.lat != null ? 8 : -30) + Plan.fame(sites) - (fonc ? 45 : 0), sites
        });
      });
      out.forEach(o => { if(o.img) o.rang += 12; });
    }
    (wpNear || []).forEach(p => {
      const titre = p.title.replace(/\s*\(.*\)$/, '');
      /* Ce qu'est l'article : sa description d'abord, puis ses natures Wikidata, puis son titre. */
      const nat = Plan.natureLieu(p.desc) || Plan.natureLieu(p.types) || Plan.natureLieu(p.nomFr || titre);
      if(Plan.NON_LIEU.includes(nat)) return;
      /* Ce que dit la précision entre parenthèses du titre (« 4711 (parfum) », « X (entreprise) »). */
      if(Plan.NON_LIEU.includes(Plan.natureLieu((/\(([^()]*)\)\s*$/.exec(p.title) || [])[1] || ''))) return;
      /* Un titre d'événement ou d'institution (« Incident du Honnō-ji », « 22e session du Comité… ») avec une
         description vague n'est pas une visite non plus. */
      const natT = Plan.natureLieu(p.nomFr || titre);
      if(['evenement', 'notion', 'institution', 'transport', 'commerce', 'loisir'].includes(natT) && !['lieu', 'quartier'].includes(nat)) return;
      const sites = p.sites || 0;
      /* Peu connu et une nature Wikidata dit hôtel, entreprise, émetteur… ; bibliothèque, mairie ou maison de la
         culture peu connue (moins de 40 Wikipédia) : pas une visite. */
      if(Plan.typeNonLieu(p.types, sites)) return;
      if(sites < 40 && Plan.fonctionnel([nat, natT], p.types)) return;
      /* Une rue, un cimetière, un sommet ou un refuge ne sont des visites que s'ils sont connus (Royal Mile,
         Père-Lachaise, Vésuve) ; sans rien qui dise ce que c'est, il faut une petite notoriété. */
      if(nat === 'rue' && sites < 10) return;
      if(nat === 'cimetiere' && sites < 15) return;
      /* Un sommet loin de la ville (Schreckhorn, 4 000 m) est une course en montagne, pas une visite. */
      if(nat === 'sommet' && (sites < 25 || (centre && distKm(centre.lat, centre.lon, p.lat, p.lon) > 3))) return;
      if(!nat && sites < 8) return;
      /* Une chaîne de montagnes entière (Monti Lattari) n'est pas une visite de 30 minutes. */
      if(/mountain range|cha[iî]ne de montagnes?|massif montagneux|^massif\b|^range\b|^p[ée]ninsule|^peninsula|^r[ée]gion\b|^region\b|volcanic arc|arc volcanique|chain of volcanic islands|cha[iî]ne d'[îi]les|^archipelago\b|^archipel\b|^island group|^group of islands|^groupe d'[îi]les/i.test(p.desc || '')) return;
      if(/^(sculpture|tableau|peinture|fresque|mosa[iï]que|[œo]e?uvre d'art|buste|statue (antique|romaine|grecque|en marbre|en bronze))/i.test(p.desc || '')) return;
      /* Un nom commun sans nom propre (« Fouille archéologique », « Arbre séculaire ») : un article sur la notion. */
      if(/^[A-ZÀ-Ý][^A-ZÀ-Ý\d]*$/.test(titre) && titre.split(/\s+/).length <= 3 && /\s/.test(titre) && !p.nomFr) return;
      /* La destination elle-même et les localités voisines (« Glavati, ville du Monténégro ») ne sont pas des visites,
         sauf un village célèbre (Perast) qu'on découvre en flânant. */
      if(centre && Plan.estLaDestination(p, centre)) return;
      const localite = nat === 'localite' || /^(ville|village|localit[ée]|commune|hameau|bourg|frazione|town|city|municipality|human settlement|census)\b/i.test(p.desc || '');
      /* Une autre commune à plusieurs kilomètres (Cavallino à 5 km de Lecce) relève des excursions, pas de la ville :
         ses nombreux liens Wikipédia viennent des articles créés pour chaque commune, pas de son intérêt. */
      if(localite && (sites < 25 || (centre && distKm(centre.lat, centre.lon, p.lat, p.lon) > 3))) return;
      const g = deja([p.title, p.nomFr], p.lat, p.lon, p.qid);
      if(g){ completer(g, { lat: p.lat, lon: p.lon, qid: p.qid, img: p.img, types: p.types, parents: p.parents, surf: p.surf, sites, wpTitle: p.title }); return; }
      const d = centre ? distKm(centre.lat, centre.lon, p.lat, p.lon) : 0;
      let nom = Plan.nomPropre(p.nomFr ? p.nomFr.replace(/\s*\(.*\)$/, '') : titre, ville);
      if(!p.nomFr && p.lang === 'en') nom = Plan.franciser(nom);
      const exterieur = nat === 'exterieur';
      out.push({
        id: 'w' + norm(p.title).replace(/ /g, '-').slice(0, 40), src: 'wp', type: 'voir', nom, wpTitle: p.title, wpLang: p.lang || '', qid: p.qid,
        /* Description anglaise : gardée pour le tri (plus haut), jamais affichée. */
        desc: p.desc && p.lang !== 'en' ? Plan.maj(p.desc) : '',
        lat: p.lat, lon: p.lon, img: p.img,
        cat: localite ? 'quartier' : nat === 'sommet' ? 'nature' : nat === 'rue' || nat === 'quartier' ? 'quartier' : (Plan.catDe(p.desc) || Plan.catDe(p.types) || Plan.catDe(nom) || Plan.categorie(p.nomFr || p.title, p.desc, [])),
        types: p.types || undefined, parents: p.parents || undefined, surf: p.surf || undefined, exterieur: exterieur || undefined, sommet: nat === 'sommet' || undefined,
        rang: 55 - d * 2 - Math.max(0, d - 6) * 4 + (p.img ? 10 : 0) + (p.taille ? Math.max(-10, Math.min(15, (Math.log10(p.taille) - 3.8) * 10)) : 0) + Plan.fame(sites)
          /* Un lieu mondialement connu (Big Ben, Buckingham) que le guide ne cite pas vaut un lieu du guide. */
          + Math.min(60, Math.max(0, sites - 30) * 0.8), sites
      });
    });
    /* Photos des lieux du guide : les articles Wikipédia proches portent souvent le même nom. */
    out.forEach(o => {
      if(o.img || o.lat == null) return;
      const m = (wpNear || []).find(p => distKm(o.lat, o.lon, p.lat, p.lon) < 0.25 && p.img && (norm(p.title).includes(norm(o.nom).split(' ').slice(-1)[0]) || norm(o.nom).includes(norm(p.title).split(' ').slice(-1)[0])));
      if(m) o.img = m.img;
    });
    /* Lieux secondaires (cimetières, stades, gares…) : seulement si rien de mieux. */
    /* (Un bâtiment officiel mondialement connu, Buckingham, se voit quand même de l'extérieur : petit recul seulement.) */
    out.forEach(o => { if(Plan.SECONDAIRE.test(o.nom)) o.rang -= 20; if(o.wp) o.rang += 5; if(o.exterieur) o.rang -= (o.sites || 0) >= 60 ? 10 : 25; });
    /* Un même lieu sous deux noms (« Mosteiro dos Jerónimos » et « Monastère des Hiéronymites ») : on n'en garde qu'un. */
    const genre = Plan.genre;
    const tri = out.sort((a, b) => b.rang - a.rang), garde = [];
    for(const o of tri){
      const gn = o.lat != null && genre(o.nom);
      /* Même lac ou même montagne en français et en anglais : noms identiques sans mot générique ;
         jusqu'à 5 km si les deux sont en Nature (le point du guide et le centre d'un lac de 6 km s'écartent de 3,5 km
         à Hallstatt), 0,6 km sinon (jamais plus pour deux églises). */
      const cles = [o.nom, o.wpTitle].filter(Boolean).map(Plan.cleNom).filter(k => k.length >= 4);
      const memeNom = x => o.lat != null && x.lat != null && [x.nom, x.wpTitle].filter(Boolean).some(n => cles.includes(Plan.cleNom(n)))
        && distKm(x.lat, x.lon, o.lat, o.lon) < (x.cat === 'nature' && o.cat === 'nature' ? 5 : 0.6);
      /* Deux fiches Wikidata différentes sont deux lieux différents, même tout près et du même genre (le théâtre
         grec et le théâtre grec archaïque de Syracuse). */
      const autreFiche = x => o.qid && x.qid && o.qid !== x.qid;
      const km = x => o.lat == null || x.lat == null ? null : distKm(x.lat, x.lon, o.lat, o.lon);
      const dbl = (o.qid && garde.find(x => x.qid === o.qid)) || garde.find(x => norm(x.nom) === norm(o.nom))
        || (gn && garde.find(x => x.lat != null && !autreFiche(x) && distKm(x.lat, x.lon, o.lat, o.lon) < (gn === 'musee' ? 0.3 : 0.16) && genre(x.nom) === gn))
        || (cles.length && garde.find(x => !autreFiche(x) && memeNom(x)))
        || garde.find(x => !autreFiche(x) && (km(x) == null || km(x) < 0.6) && Plan.memeNom(o.nom, x.nom, sansDistinction, km(x)));
      if(dbl){
        if(dbl.lat == null && o.lat != null){ dbl.lat = o.lat; dbl.lon = o.lon; }
        /* On garde la version française (nom et texte) et la photo de l'autre. */
        if(dbl.wpLang === 'en' && o.src === 'guide'){
          if(!o.img) o.img = dbl.img;
          if(o.lat == null && dbl.lat != null){ o.lat = dbl.lat; o.lon = dbl.lon; }
          if((dbl.sites || 0) > (o.sites || 0)) o.sites = dbl.sites;
          o.rang = Math.max(o.rang, dbl.rang);
          garde[garde.indexOf(dbl)] = o; continue;
        }
        if(dbl.wpLang === 'en' && o.wpLang !== 'en'){ dbl.nom = o.nom; if(o.desc) dbl.desc = o.desc; if(o.cat) dbl.cat = o.cat; }
        if(!dbl.img && o.img) dbl.img = o.img; if(!dbl.desc && o.desc) dbl.desc = o.desc;
        if(!dbl.surf && o.surf) dbl.surf = o.surf; if(!dbl.parents && o.parents) dbl.parents = o.parents; continue;
      }
      garde.push(o);
    }
    return Plan.ensembles(garde);
  },
  /* Un lieu qui fait partie d'un autre lieu retenu (Wikidata « partie de » : l'enceinte d'Amon-Rê dans Karnak) n'est
     pas une 2e visite : il est vu pendant la visite de l'ensemble (« Sur place : … »), qui dure un peu plus.
     Seulement si l'ensemble est un vrai lieu de visite tout proche (1,2 km), au moins aussi connu, et pas un quartier
     ou un centre historique entier (qui regroupe des dizaines de monuments : 6 parties au plus). Une île en pleine ville
     avec des monuments dessus (Ortygie) est un quartier, pas un coin de nature. */
  ensembles(lieux){
    const parQid = new Map(lieux.filter(l => l.qid).map(l => [l.qid, l]));
    const enfants = new Map();
    lieux.forEach(l => (l.parents || []).forEach(q => {
      const p = parQid.get(q);
      if(!p || p === l || p.cat === 'quartier' || p.activite || l.lat == null || p.lat == null) return;
      if(distKm(l.lat, l.lon, p.lat, p.lon) > 1.2 || (p.sites || 0) < (l.sites || 0)) return;
      if(!enfants.has(p)) enfants.set(p, []);
      if(!enfants.get(p).includes(l)) enfants.get(p).push(l);
    }));
    /* Un parc archéologique (Néapolis à Syracuse) contient les vestiges tout proches (500 m), même quand Wikidata ne
       le dit pas : théâtre, amphithéâtre, grotte se voient pendant la même visite. Les 6 plus connus au plus. */
    /* (Un monument bien plus connu que le parc, comme le Colisée à côté d'un petit site, reste une visite à part.) */
    const PARC = /(^| )(parcs? archeologiques?|archaeological parks?|parco archeologico)( |$)/;
    const VESTIGE = /(^| )(sites? archeologiques?|archaeological sites?|ruines?|ruins|vestiges?|grottes?|caves?|theatres? (grec|romain|antique)s?|amphitheatres? (grec|romain|antique)s?|(greek|roman|ancient) (theat(re|er)|amphitheat(re|er))s?)( |$)/;
    lieux.forEach(p => {
      if(p.lat == null || p.activite || !PARC.test(norm(p.nom + ' ' + (p.types || '') + ' ' + (p.wdDesc || '')))) return;
      const deja = enfants.get(p) || [];
      const l = deja.concat(lieux.filter(x => x !== p && !deja.includes(x) && x.lat != null && !x.activite && x.cat !== 'quartier' && !PARC.test(norm(x.nom + ' ' + (x.types || '')))
        && distKm(x.lat, x.lon, p.lat, p.lon) <= 0.5 && (x.sites || 0) <= Math.max(20, 3 * (p.sites || 0)) && VESTIGE.test(norm((x.types || '') + ' ' + (x.wdDesc || '')))))
        .sort((a, b) => (b.sites || 0) - (a.sites || 0)).slice(0, 6);
      if(l.length < 2) return;
      enfants.set(p, l);
      p.sites = Math.max(p.sites || 0, ...l.map(x => x.sites || 0));
    });
    const retires = new Set();
    enfants.forEach((l0, p) => {
      if(retires.has(p)) return;
      /* Un grand ensemble aux nombreuses parties (l'Alhambra : palais nasrides, Alcazaba, cour des Lions…) : seulement
         celles bien moins connues que lui (deux fois moins de Wikipédia) et tout près (800 m), s'il est un monument ou
         un musée (pas un territoire ni une zone classée qui couvre la moitié de la ville). */
      const l = l0.length <= 6 ? l0 : ['monument', 'musee'].includes(p.cat) && (p.sites || 0) >= 20
        ? l0.filter(x => (x.sites || 0) * 2 <= (p.sites || 0) && distKm(x.lat, x.lon, p.lat, p.lon) <= 0.8) : [];
      l.forEach(x => { if(enfants.has(x)) return; retires.add(x); });
      const vus = l.filter(x => retires.has(x));
      if(!vus.length) return;
      p.inclus = (p.inclus || []).concat(vus.map(x => x.nom));
      /* (Les 6 plus connues sont nommées.) */
      const noms = vus.slice().sort((a, b) => (b.sites || 0) - (a.sites || 0)).map(x => x.nom);
      const sur = 'Sur place : ' + noms.slice(0, 6).join(', ') + (noms.length > 6 ? '…' : '') + '.';
      p.desc = p.desc ? p.desc.replace(/\s*$/, '') + ' ' + sur : sur;
      p.rang = Math.max(p.rang, ...vus.map(x => x.rang));
      if(!p.img) p.img = (vus.find(x => x.img) || {}).img || null;
    });
    const out = lieux.filter(l => !retires.has(l));
    out.forEach(l => {
      if(l.cat !== 'nature' || l.lat == null || !/(^| )(ile|isola|island|isla|ilha)( |$)/.test(norm(l.nom))) return;
      if(out.filter(x => x !== l && x.lat != null && distKm(l.lat, l.lon, x.lat, x.lon) < 1).length >= 4) l.cat = 'quartier';
    });
    return out;
  },
  genre(n){ n = norm(n); for(const [k, re] of Plan.GENRES) if(re.test(n)) return k; return null; },
  /* Pas plus de N lieux du même genre dans une journée (4 phares d'affilée, c'est lassant). */
  MAXGENRE: { phare: 1, pont: 2, temple: 3, eglise: 3, musee: 3 },
  GENRES: [['phare', /phare|farol|\bfaro\b|lighthouse/], ['pont', /^pont\b|^ponte\b|^puente\b|bridge/], ['temple', /^temple|^tempio/], ['musee', /musee|museu|museo|museum/], ['monastere', /monast|mosteiro|monaster|hieronymit|jeronimos|chartreuse|certosa|couvent|convento|abbaye|abbazia/], ['eglise', /basiliq|basilica|eglise|igreja|chiesa|iglesia|kirche|cathedrale|duomo|catedral|\bse\b/], ['palais', /palais|palazzo|palacio|palace|palast/], ['chateau', /chateau|castelo|castello|castillo|castle|forteresse|fortezza/], ['tour', /\btour\b|torre|tower/], ['jardin', /jardin|jardim|giardino|garden|parc\b|parque|parco/]],
  /* ---------- Temps de visite et conseils malins ---------- */
  /* Minutes à prévoir sur place. */
  duree(l){
    const n = norm(l.nom), s = l.sites || 0;
    /* Les parties vues pendant la visite (Plan.ensembles) allongent un peu la visite de l'ensemble. */
    const plus = Math.min(60, (l.inclus || []).length * 20);
    /* Bâtiment officiel (institution, palais présidentiel) : on le voit de l'extérieur. */
    if(l.exterieur) return 20;
    /* Sommet ou volcan célèbre gardé dans la liste : une randonnée, pas un monument de 30 minutes. */
    if(l.sommet) return 180;
    if(l.cat === 'musee') return (s > 40 ? 150 : s > 15 ? 100 : 60) + plus;
    /* Grand site (site archéologique, complexe de temples, ensemble palatial) : d'après ce qu'en dit Wikidata ou
       la description, pas seulement d'après le nom (Karnak, Glanum). */
    /* Ce que Wikidata dit d'abord du lieu : un seul édifice (« édifice religieux antique » : le Panthéon) ne demande
       pas le temps d'un grand site, même s'il est aussi classé site archéologique. */
    const quoi = norm(l.wdDesc || (l.src === 'wp' ? l.desc : '') || '');
    const unEdifice = /^(edifices?|eglises?|basiliques?|chapelles?|cathedrales?|temples?|mosquees?|synagogues?|batiments?|tours?|statues?|fontaines?|arcs?|portes?|colonnes?|obelisques?|ponts?|maisons?|villas?|tombeaux?|mausolees?|portiques?|colonnades?|portails?)( |$)/.test(quoi);
    const grand = !unEdifice && (Plan.GRAND_SITE.test(norm((l.types || '') + ' ' + (l.desc || '').slice(0, 80))) || /ruines|site arch|parc arch|acropole|forum|vestiges/.test(n));
    /* Sa taille se lit dans sa notoriété : Pompéi (plus de 60 Wikipédia) une demi-journée, un petit site inca 45 min. */
    /* Sa surface (Wikidata, en m²) aussi : un site de plus de 50 ha se parcourt en une demi-journée, même peu connu. */
    const ha = (l.surf || 0) / 1e4;
    if(grand && l.cat !== 'quartier' && (l.cat !== 'nature' || Plan.GRAND_SITE.test(norm(l.types || '')))) return Math.max(s >= 60 ? 150 : s > 25 ? 90 : s >= 10 ? 60 : 45, ha >= 50 ? 150 : ha >= 10 ? 90 : 0) + plus;
    if(l.cat === 'monument'){
      const x = s > 30 ? 1.5 : 1;
      /* Palais ou forteresse célèbre (Alhambra, Topkapi) : une demi-journée. */
      if(/chateau|palais|palazzo|castello|castelo|palacio|forteresse|citadelle|alcazar|alhambra|villa\b/.test(n)) return (s > 70 ? 150 : s > 45 ? 120 : Plan.payant(l) || s > 20 ? 90 : 45) + plus;
      if(/cathedrale|basilique|duomo|catedral|abbaye|monastere|mosteiro|mosteiro|jeronimos/.test(n)) return Math.round(40 * x) + plus;
      if(/eglise|chapelle|chiesa|igreja|iglesia|temple|mosquee|cappella/.test(n)) return Math.round(20 * (s > 20 || Plan.payant(l) ? 2 : 1)) + plus;
      return Math.round(30 * x) + plus;
    }
    if(l.cat === 'nature'){
      if(/plage|praia|spiaggia|playa/.test(n)) return 120;
      if(/volcan|vesuve|mont\b|monte\b|sommet|randonn|sentier|gorge/.test(n)) return 150;
      if(/grotte/.test(n)) return 60;
      /* Grand parc ou jardin (Hyde Park : 140 ha) : une vraie promenade. */
      if(ha >= 50 && ha < 5000) return 90;
      return 45;
    }
    return { vue: 25, quartier: 60, marche: 45 }[l.cat] || 30;
  },
  payant(l){
    const p = (l.prix || '').toLowerCase();
    if(!p || /^\s*(gratuit|libre|entr[ée]e libre|free|0\s*€)/.test(p)) return false;
    return /\d|€|payant|eur/.test(p);
  },
  /* Première phrase utile : pas de roman dans le programme. */
  court(t, max = 120){
    if(!t) return '';
    const s = t.replace(/\s+/g, ' ').trim();
    const m = s.match(/^.{25,}?[.!?](\s|$)/);
    let c = m ? m[0].trim() : s;
    if(c.length > max) c = c.slice(0, max).replace(/\s+\S*$/, '') + '…';
    return c;
  },
  /* Ce que le guide (des voyageurs) laisse entendre : file d'attente, déception, l'extérieur suffit… */
  NEG: /d[ée]cevant|sans grand int[ée]r[êe]t|peu d'int[ée]r[êe]t|surfait|pi[èe]ge [àa] touristes|attrape-touristes|tr[èe]s touristique|bond[ée]|cher pour ce qu|ne vaut pas|pas indispensable|sans int[ée]r[êe]t/i,
  conseils(l, rangMax){
    const t = [l.desc, l.horaire, l.prix].filter(Boolean).join(' ');
    const out = [];
    const pay = Plan.payant(l), g = l.g && l.g.note && l.g.nb >= 50 ? l.g : null;
    const n = g ? String(g.note.toFixed(1)).replace('.', ',') : '';
    if(g && g.note >= 4.7 && g.nb >= 1000) out.push({ e: '🏆', t: `Adoré des visiteurs : ${n}/5 sur Google.` });
    if(g && g.note < 4.1) out.push({ e: '⚠️', t: `Seulement ${n}/5 sur Google : beaucoup sont déçus. Facultatif.`, neg: true });
    else if(g && pay && g.note < 4.4 && l.cat === 'monument') out.push({ e: '👀', t: `Payant et ${n}/5 sur Google : l'extérieur suffit souvent.` });
    if(/file d'attente|faire la queue|longue (file|queue|attente)|coupe-file|r[ée]serv(er|ation|ez)|billets? en ligne|r[ée]servation obligatoire/i.test(t))
      out.push({ e: '⏳', t: 'Réserve ton billet en ligne : ça évite la file d\'attente.' });
    if(Plan.NEG.test(t)) out.push({ e: '⚠️', t: 'Avis mitigé des voyageurs : n\'y va que si ça te tente vraiment.', neg: true });
    if(!out.some(x => x.e === '👀') && pay && (/de l'ext[ée]rieur|depuis l'ext[ée]rieur|fa[çc]ade/i.test(t) || (l.cat === 'monument' && rangMax && l.rang < rangMax * 0.75 && Plan.duree(l) >= 40)))
      out.push({ e: '👀', t: 'Payant : si tu manques de temps, l\'extérieur vaut déjà le coup d\'œil.' });
    if(/ferm[ée] le (lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)/i.test(t))
      out.push({ e: '📅', t: Plan.maj(t.match(/ferm[ée] le (lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)/i)[0]) + '.' });
    return out;
  },
  /* Combien de temps mérite une destination ? (en jours, par demi-journée) */
  tempsConseille(lieux, guide){
    const rmax = Math.max(0, ...(lieux || []).slice(0, 5).map(l => l.rang));
    const bons = (lieux || []).filter(l => l.lat != null && !l.activite && !Plan.SECONDAIRE.test(l.nom) && (l.sites >= 12 || (l.src === 'guide' && l.desc && l.rang >= rmax * 0.8)));
    const top = bons.slice(0, 26);
    const min = top.reduce((s, l) => s + Plan.duree(l) + 15, 0);
    const jours = Math.max(0.5, Math.min(6, Math.round(min / 60 / 7 * 2) / 2));
    const fameMax = Math.max(0, ...top.map(l => l.sites || 0));
    const intro = guide ? guide.sections.filter(x => /^(comprendre|introduction|$)/i.test(x.name)).flatMap(x => x.text).join(' ') : '';
    let verdict;
    if(top.length < 3 && fameMax < 15) verdict = { e: '🤷', t: 'Peu de choses à voir : à garder seulement si tu as du temps.', faible: true };
    else if(Plan.NEG.test(intro)) verdict = { e: '⚠️', t: 'Le guide la dit très touristique : vas-y tôt le matin.' };
    else if(fameMax > 60 || top.length >= 15) verdict = { e: '⭐', t: 'Incontournable.' };
    else verdict = { e: '👍', t: 'Vaut le détour.' };
    return { jours, heures: Math.round(min / 60), nb: top.length, verdict };
  },

  /* Bonus de notoriété : 3 langues → +18, 10 → +31, 40 et plus → +45. */
  /* Jours de fermeture lus dans les horaires du guide (« fermé le lundi », « tous les jours sauf mardi », « lun. : fermé »).
     Renvoie les numéros de jour (0 = dimanche). */
  fermeLe(h){
    if(!h) return [];
    const s = h.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const J = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
    const out = [];
    J.forEach((j, i) => {
      const m = '(' + j + 's?|' + j.slice(0, 3) + '\\.?)';
      if(new RegExp('(ferme|fermeture|sauf)[^.;,]{0,22}\\b' + m + '(?![a-z])').test(s) || new RegExp('\\b' + m + '\\s*:?\\s*ferme').test(s)) out.push(i);
    });
    return out;
  },

  /* Notoriété : le Colisée (143 Wikipédia) doit passer devant une jolie église de quartier (15), même bien décrite. */
  fame(n){ return n ? Math.min(70, Math.log2(n + 1) * 9) : 0; },
  /* Attrait d'une ville ou d'un site pour un voyageur : sa notoriété (Wikipédia) et surtout le nombre de guides
     Wikivoyage qui en parlent (une ville administrative a beaucoup d'articles mais peu de guides). null si inconnu. */
  attrait(d){
    if(!d || d.sl == null) return null;
    return Plan.fame(d.sl) + (d.nwv != null ? Math.log2(d.nwv + 1) * 12 : 0);
  },
  PAS_LE_SOIR: /pastel|p[âa]tisser|boulanger|padaria|bakery|confeitar|konditor|gelat|glacier|ice cream|cr[èe]merie|salon de th[ée]|tea ?room|coffee|cafetaria|caffetteria|pasticceria|panader|pasteler|helader/i,
  SECONDAIRE: /cimeti[èe]re|stade|h[ôo]pital|gare\b|lyc[ée]e|universit|caserne|pr[ée]fecture|tribunal|mairie annexe/i,

  maj(s){ return s ? s[0].toUpperCase() + s.slice(1) : s; },

  /* Le quartier d'une adresse du guide : le titre de sa sous-section, si c'est bien un lieu (« Belém ») et pas un thème (« Musées »). */
  THEMES: /mus[ée]e|[ée]glise|chapelle|monument|jardin|parc|plage|visite|balade|randonn|sport|activit|march[ée]|shopping|bon march|moyen|luxe|prix|budget|restaurant|bar|caf[ée]|h[ôo]tel|camping|auberge|nature|culture|patrimoine|incontournable|enfant|famille|loisir|spectacle|festival|cours|plong|ski|v[ée]lo|pied|bateau|excursion|autres?|divers|a voir|à voir|vue|panorama|religieux|civil|militaire|histoire|architecture/i,
  quartierDe(l){
    if(l.quartier) return l.quartier;
    const s = (l.path || [])[1] || '';
    if(!s || s.length > 32 || Plan.THEMES.test(s)) return '';
    /* Un nom de quartier est un nom propre : « Belém », « Bairro Alto », « Centre-ville ». Pas « Industrie du cinéma ». */
    const geo = /centre|ville|vieux|vieille|nord|sud|est|ouest|rive|haut|bas|port|quartier|île|ile/i;
    return s.split(/\s+/).every(w => w.length <= 3 || /^[A-ZÀ-ÖØ-Ý]/.test(w) || geo.test(w)) ? s : '';
  },

  /* Photo de la page du guide dont la légende correspond au lieu (« Castelo São Jorge » ↔ « Castelo de São Jorge »). */
  photoGuide(guide, nom, alt){
    if(!guide || !guide.images) return null;
    const mots = s => norm(s).split(' ').filter(w => w.length > 2 && !['de', 'des', 'del', 'do', 'da', 'dos', 'the', 'les', 'la', 'le'].includes(w));
    const a = mots(nom), b = alt ? mots(alt) : [];
    let best = null, bs = 0;
    guide.images.forEach(im => {
      const c = mots(im.cap);
      if(!c.length) return;
      const com = c.filter(w => a.includes(w) || b.includes(w)).length;
      const s = com / Math.max(c.length, Math.min(a.length, 3));
      if(com && s > bs){ bs = s; best = im; }
    });
    return best && bs >= 0.6 ? commons(best.file, 500) : null;
  },

  /* Restaurants : le guide (avec l'avis des voyageurs) puis OpenStreetMap. */
  /* Commerces que le guide range parfois dans « Manger » (supermarché, épicerie…) : pas un restaurant. */
  COMMERCE_ALIM: /(^| )(supermarch\w*|supermarket|superette|supermercado|supermercato|supermarkt|hypermarch\w*|minimarket|mini ?market|mini ?mart|epicerie|grocery|groceries|boucherie|butcher|alimentation generale|convenience)( |$)/,
  restos(guide, osm){
    const out = [];
    if(guide){
      guide.listings.filter(l => l.type === 'manger' && !Plan.COMMERCE_ALIM.test(norm(l.nom))).forEach(l => out.push(Object.assign({ src: 'guide', budget: Plan.budget(l) }, l, { quartier: Plan.quartierDe(l) })));
    }
    /* Pas de chaîne (marque dans OpenStreetMap) ni de restaurant réservé (clients, personnel). */
    (osm || []).filter(o => o.amenity === 'restaurant' && !o.chaine && !o.prive).forEach(o => {
      if(out.some(x => norm(x.nom) === norm(o.nom))) return;
      out.push(Object.assign({ src: 'osm', type: 'manger', budget: 0 }, o));
    });
    return out;
  },
  sorties(guide, osm){
    const out = [];
    if(guide) guide.listings.filter(l => l.type === 'sortir').forEach(l => out.push(Object.assign({ src: 'guide' }, l)));
    (osm || []).filter(o => o.amenity === 'bar' || o.amenity === 'pub').forEach(o => { if(!out.some(x => norm(x.nom) === norm(o.nom))) out.push(Object.assign({ src: 'osm', type: 'sortir' }, o)); });
    return out;
  },
  /* La pause gourmande se fait dans un vrai café du coin, pas dans une chaîne. Une chaîne se reconnaît sans liste de
     marques : marque donnée par OpenStreetMap (ici ou dans une ville déjà vue), ou même enseigne à plusieurs endroits
     du coin (à plus de 300 m l'une de l'autre). */
  cafes(osm){
    const l = (osm || []).filter(o => (o.amenity === 'cafe' || o.amenity === 'ice_cream') && o.nom);
    const sites = new Map();
    l.forEach(o => { const k = norm(o.nom), v = sites.get(k) || []; if(!v.some(p => distKm(p.lat, p.lon, o.lat, o.lon) < 0.3)) v.push(o); sites.set(k, v); });
    return l.filter(o => !o.chaine && !(typeof Marques !== 'undefined' && Marques.connue(o.nom)) && (sites.get(norm(o.nom)) || []).length < 2);
  },

  budget(l){
    const p = (l.path || []).join(' ') + ' ' + (l.prix || '');
    /* Le haut et le milieu de gamme d'abord : « Budget moyen » ou « Gros budget » ne sont pas des petits prix. */
    if(/luxe|haut de gamme|gastronom|chic|[ée]toil|gros budget|budget [ée]lev/i.test(p)) return 3;
    if(/moyen|interm[ée]diaire|mod[ée]r/i.test(p)) return 2;
    if(/bon march|petit[s]? budget|pas cher|[ée]conomique|budget\b/i.test(p)) return 1;
    const n = (l.prix || '').match(/\d+([.,]\d+)?/g);
    if(n){ const v = Math.max(...n.map(x => parseFloat(x.replace(',', '.')))); if(v > 0 && v < 1000) return v < 16 ? 1 : v < 40 ? 2 : 3; }
    return 0;
  },

  /* ---------- Programme ---------- */
  RYTHMES: { cool: 3, equilibre: 4, intense: 6 },
  /* Les journées se remplissent à l'heure : début, pause déjeuner, fin des visites (heures décimales). */
  HORAIRES: { cool: { deb: 10, midi: 12.5, apres: 14.5, fin: 17.75 }, equilibre: { deb: 9.5, midi: 12.75, apres: 14.25, fin: 18.5 }, intense: { deb: 9, midi: 13, apres: 14, fin: 19 } },
  MAXJOUR: { cool: 5, equilibre: 7, intense: 9 },
  /* Minutes à prévoir pour un lieu, marche jusqu'au suivant comprise. */
  temps(p){ return Plan.duree(p) + 12; },
  /* Coupe une journée en matin / après-midi selon l'heure (on ne commence pas une longue visite juste avant midi). */
  couper(ordre, debH, midiH){
    let t = debH * 60;
    const matin = [], aprem = [];
    for(const p of ordre){
      if(!aprem.length && t + Plan.temps(p) / 2 <= midiH * 60 + 10){ matin.push(p); t += Plan.temps(p); }
      else aprem.push(p);
    }
    return { matin, aprem };
  },

  /* Tire un nombre « au hasard » mais toujours le même pour une graine donnée (pour « Autre version »). */
  hasard(seed){ let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 10000) / 10000; }; },

  programme(opts){
    const { lieux, restos, sorties, cafes, jours, profil = {}, seed = 1, environs = [], pluie = [] } = opts;
    /* Le point donné (celui de la commune, ou le milieu d'une île) est recalé sur le cœur des lieux à voir.
       La flânerie, quand il y en a une, est posée au cœur de la destination (Plan.sources) : c'est lui le centre. */
    /* Le centre donné ne bouge que si la flânerie (ou le cœur des lieux) en est nettement loin (plus de 1,2 km, comme
       dans centreReel) : une ville bien centrée (Rome, Paris) garde exactement son programme. */
    const fl = (lieux || []).find(l => l.id === 'flaner' && l.lat != null);
    const centre = !opts.centre || opts.centre.lat == null ? opts.centre
      : fl ? (distKm(fl.lat, fl.lon, opts.centre.lat, opts.centre.lon) > 1.2 ? Object.assign({}, opts.centre, { lat: fl.lat, lon: fl.lon }) : opts.centre)
      : Plan.centreReel(lieux, opts.centre, environs.some(x => x.region));
    const rnd = Plan.hasard(seed * 7919 + jours);
    const parJour = Plan.RYTHMES[profil.rythme] || 4;
    const H = Plan.HORAIRES[profil.rythme] || Plan.HORAIRES.equilibre;
    const tropDe = (jour, p) => { const g = Plan.genre(p.nom), m = g && Plan.MAXGENRE[g]; return m != null && jour.filter(q => Plan.genre(q.nom) === g).length >= m; };
    const budgetPlein = Math.round(((H.midi - H.deb) + (H.fin - H.apres)) * 60);
    const envies = profil.envies || [];
    const poids = { monument: 1, musee: 1, nature: 1, vue: 1, quartier: 1, marche: 1 };
    if(envies.includes('culture')){ poids.monument += .3; poids.musee += .4; }
    if(envies.includes('nature')){ poids.nature += 1; poids.vue += .6; }
    if(envies.includes('photo')){ poids.vue += 1; poids.quartier += .5; }
    if(envies.includes('gourmand')){ poids.marche += 1.2; }
    if(envies.includes('flanerie')){ poids.quartier += 1; }
    if(profil.avec === 'famille'){ poids.nature += .5; poids.musee += .3; }

    /* Petite destination (moins de 12 lieux à 3 km) : les journées « en ville » restent à 6 km au plus ;
       plus loin (les églises d'une autre ville pour Positano), ce sont des excursions. */
    const proches = centre ? lieux.filter(l => l.lat != null && distKm(centre.lat, centre.lon, l.lat, l.lon) < 3).length : 99;
    const rayonVille = proches >= 12 ? 25 : 6;
    let pool = lieux.filter(l => l.lat != null && !l.activite && (!centre || distKm(centre.lat, centre.lon, l.lat, l.lon) < rayonVille))
      /* Au-delà de 4 km du centre, un lieu doit être nettement meilleur pour passer devant ceux du centre
         (sinon une journée entière part en banlieue alors qu'il reste l'Alexanderplatz à voir). */
      .map(l => { const d = centre ? distKm(centre.lat, centre.lon, l.lat, l.lon) : 0; return Object.assign({}, l, { s: l.rang * (poids[l.cat] || 1) * (0.9 + rnd() * 0.2) * (1 - Math.min(0.25, Math.max(0, d - 4) * 0.04)) }); })
      .sort((a, b) => b.s - a.s);

    /* Assez de lieux pour tous les jours en ville ? Sinon, des excursions aux environs. */
    /* … et au temps : 13 lieux à Dubrovnik font 2 bonnes journées, pas 4 journées d'une heure et demie
       (les autres jours deviennent des excursions). */
    const tempsTotal = pool.reduce((s, p) => s + Plan.temps(p), 0);
    let joursVille = Math.max(1, Math.min(jours, Math.floor(pool.length / Math.max(2, parJour - 1)) || 1, Math.ceil(tempsTotal / (budgetPlein * 0.9))));
    /* Région ou île (excursions venues de ses villes et sites) : la ville d'appui n'est qu'une partie du séjour,
       le reste part découvrir les autres villes et sites (40 % des jours en ville au plus, s'il y a assez d'excursions). */
    const nRegion = environs.filter(x => x.region).length;
    if(nRegion){
      const hA0 = opts.debutH != null ? opts.debutH : opts.arrivee ? 13 : opts.transfert ? 12 : null, hD0 = opts.finH != null ? opts.finH : opts.depart ? 15 : null;
      const pleins = jours - (hA0 != null && hA0 > 10.5 ? 1 : 0) - (hD0 != null && hD0 < 21 ? 1 : 0);
      joursVille = Math.min(joursVille, Math.max(1, Math.round(pleins * 0.4), pleins - nRegion));
    }
    /* Des excursions sont possibles : une journée en ville remplie à moins de 55 % (2 h de visites à Amalfi)
       laisse la place à une excursion ; ses lieux complètent les demi-journées d'arrivée et de départ. */
    if(environs.length) joursVille = Math.min(joursVille, Math.max(1, Math.floor(tempsTotal / budgetPlein + 0.45)));
    /* Peu de lieux : on les répartit sur tous les jours plutôt que de tout mettre au début. */
    const maxN = Math.min(Plan.MAXJOUR[profil.rythme] || 7, Math.max(3, Math.ceil(pool.length / joursVille)));
    /* Le plafond du rythme (5 visites en cool) compte en visites moyennes : avec des visites courtes (temples,
       églises de 20 à 30 min), la journée continue jusqu'à remplir son temps (3 visites courtes de plus au plus).
       Quand maxN vient du petit nombre de lieux (répartir sur tous les jours), il reste strict. */
    const souple = maxN === (Plan.MAXJOUR[profil.rythme] || 7);
    const assez = (n, total, budget) => total >= budget - 25 || n >= maxN + 3 || (n >= maxN && (!souple || total >= budget * 0.8));
    /* Au-delà du plafond : seulement une visite courte, tout près (1 km) d'un lieu déjà prévu ce jour-là. */
    const tropLong = (n, p, jour) => n >= maxN && (Plan.duree(p) > 45 || !(jour || []).some(q => distKm(p.lat, p.lon, q.lat, q.lon) < 1));
    /* On regroupe un large choix de lieux par zone, puis chaque jour garde les meilleurs de sa zone. */
    /* Les lieux isolés (rien d'autre à voir à moins de 2 km) ne font pas une journée à eux seuls. */
    const isole = (p, l) => l.filter(q => q !== p && distKm(p.lat, p.lon, q.lat, q.lon) < 2).length < 2;
    const pool2 = pool.filter(p => !isole(p, pool));
    const candidats = (pool2.length >= parJour ? pool2 : pool).slice(0, Math.ceil(joursVille * maxN * 1.8));
    /* Les incontournables (meilleur rang, quelles que soient les envies) sont toujours dans le choix. */
    /* (Les mieux classés, et aussi les plus connus : nombre de Wikipédia, Big Ben.) */
    const nInc = Math.min(8, joursVille * 3);
    const incontournables = new Set(pool.slice().sort((a, b) => b.rang - a.rang).slice(0, nInc)
      .concat(pool.filter(p => (p.sites || 0) >= 20 && !p.exterieur && !p.fonctionnel).sort((a, b) => b.sites - a.sites).slice(0, nInc)));
    incontournables.forEach(p => {
      if(!candidats.includes(p)){ candidats.push(p); } p.s *= 1.25;
    });
    /* Les zones trop pauvres (moins de 2 bons lieux) sont abandonnées : on reconstruit ces jours plus bas
       autour des meilleurs lieux restants, plutôt que de remplir avec des lieux secondaires. */
    /* Les zones se forment autour des lieux les plus connus (nombre de Wikipédia), à 1,8 km l'un de l'autre au moins :
       Westminster, la Tour et le British Museum font trois journées, au lieu d'une journée de Big Ben à la Tour qui
       laisse l'abbaye dehors. */
    /* (Une graine a au moins 3 autres lieux à 1,5 km : un incontournable isolé au bord de la ville, Fushimi Inari, ne
       fait pas à lui seul une journée maigre.) */
    const graines = [];
    candidats.filter(p => (p.sites || 0) >= 20 && !p.exterieur && !p.fonctionnel && candidats.filter(q => q !== p && distKm(p.lat, p.lon, q.lat, q.lon) < 1.5).length >= 3).sort((a, b) => (b.sites || 0) - (a.sites || 0) || b.rang - a.rang).forEach(p => {
      if(graines.length < joursVille && graines.every(q => distKm(p.lat, p.lon, q.lat, q.lon) >= 1.8)) graines.push(p);
    });
    const zones = Plan.kmeans(candidats, joursVille, rnd, true, graines).filter(z => z.length >= Math.min(2, candidats.length));
    const reserve = pool.slice(0, Math.ceil(joursVille * maxN * 3.5));
    const maxMusees = profil.rythme === 'cool' ? 1 : 2;
    const utilises = new Set();
    const groupesTmp = zones.map(z => {
      const cz = { lat: z.reduce((s, p) => s + p.lat, 0) / z.length, lon: z.reduce((s, p) => s + p.lon, 0) / z.length };
      const jour = [];
      let musees = 0, total = 0;
      /* On remplit la journée à l'heure, pas au nombre : 7 petites églises ou 3 grandes visites. */
      const prendre = list => {
        for(const p of list){
          if(assez(jour.length, total, budgetPlein)) break;
          if(utilises.has(p.id)) continue;
          if(total + Plan.temps(p) > budgetPlein + 25 || tropLong(jour.length, p, jour)) continue;
          if(p.cat === 'musee' && musees >= maxMusees) continue;
          if(tropDe(jour, p)) continue;
          if(p.cat === 'musee') musees++;
          jour.push(p); utilises.add(p.id); total += Plan.temps(p);
        }
      };
      /* Une journée reste dans un rayon de marche (3 km autour du cœur de la zone). */
      const coeur = z.slice().sort((a, b) => b.s - a.s)[0];
      prendre(z.filter(p => distKm(p.lat, p.lon, coeur.lat, coeur.lon) < 3).sort((a, b) => b.s - a.s));
      /* Zone trop maigre : on complète avec les lieux libres les plus proches (3 km au plus). */
      if(total < budgetPlein - 40) prendre(reserve.filter(p => distKm(p.lat, p.lon, coeur.lat, coeur.lon) < 2.5).sort((a, b) => (b.s - distKm(b.lat, b.lon, coeur.lat, coeur.lon) * 15) - (a.s - distKm(a.lat, a.lon, coeur.lat, coeur.lon) * 15)));
      /* Journée loin du centre et à moitié vide (banlieue de Berlin) : on la refait plus bas autour des meilleurs lieux libres. */
      const loin = centre && distKm(coeur.lat, coeur.lon, centre.lat, centre.lon) > 5;
      if(jour.length < 2 || (loin && total < budgetPlein * 0.6)){ jour.forEach(p => utilises.delete(p.id)); return []; }
      return jour;
    }).filter(g => g.length >= 2);
    /* Jours manquants : autour du meilleur lieu encore libre. */
    /* (Une graine qui ne donne pas de journée est seulement écartée de cette recherche : elle reste libre pour
       compléter une demi-journée.) */
    const essayes = new Set();
    while(groupesTmp.length < joursVille){
      const libres = reserve.filter(p => !utilises.has(p.id) && !essayes.has(p.id));
      if(libres.length < 2) break;
      const graine = libres[0];
      const autour = libres.filter(p => distKm(p.lat, p.lon, graine.lat, graine.lon) < 2.5)
        .sort((a, b) => (b.s - distKm(b.lat, b.lon, graine.lat, graine.lon) * 15) - (a.s - distKm(a.lat, a.lon, graine.lat, graine.lon) * 15));
      const jour = []; let musees = 0, total = 0;
      for(const p of autour){
        if(assez(jour.length, total, budgetPlein)) break;
        if(total + Plan.temps(p) > budgetPlein + 25 || tropLong(jour.length, p, jour)) continue;
        if(p.cat === 'musee' && musees >= maxMusees) continue;
        if(tropDe(jour, p)) continue;
        if(p.cat === 'musee') musees++;
        jour.push(p); utilises.add(p.id); total += Plan.temps(p);
      }
      if(jour.length < 2){ jour.forEach(p => utilises.delete(p.id)); essayes.add(graine.id); continue; }
      groupesTmp.push(jour);
    }
    /* Les lieux les plus connus (nombre de Wikipédia) ne restent pas dehors parce que leur zone a été mal découpée
       (Château de Nijō, Ginkaku-ji à Kyoto) : chacun prend la place des lieux nettement moins connus de la journée
       la plus proche (cœur à 3 km au plus), si le temps de la journée le permet. */
    const milieu = g => ({ lat: g.reduce((s, p) => s + p.lat, 0) / g.length, lon: g.reduce((s, p) => s + p.lon, 0) / g.length });
    pool.filter(p => (p.sites || 0) >= 15 && !p.exterieur && !p.fonctionnel).sort((a, b) => b.sites - a.sites).slice(0, joursVille * 3).forEach(p => {
      if(utilises.has(p.id) || !groupesTmp.length) return;
      let best = null, bd = 1e9;
      groupesTmp.forEach(g => { const m = milieu(g), d = distKm(m.lat, m.lon, p.lat, p.lon); if(d < bd){ bd = d; best = g; } });
      if(!best || bd > 3) return;
      const faibles = best.filter(q => (q.sites || 0) < p.sites * 0.6).sort((a, b) => a.s - b.s);
      let total = best.reduce((s, q) => s + Plan.temps(q), 0);
      const sortir = [];
      for(const q of faibles){ if(total + Plan.temps(p) <= budgetPlein + 25 && best.length - sortir.length < maxN) break; sortir.push(q); total -= Plan.temps(q); }
      if(total + Plan.temps(p) > budgetPlein + 25 || best.length - sortir.length >= maxN) return;
      const reste = best.filter(q => !sortir.includes(q));
      if(p.cat === 'musee' && reste.filter(q => q.cat === 'musee').length >= maxMusees) return;
      if(tropDe(reste, p)) return;
      sortir.forEach(q => { best.splice(best.indexOf(q), 1); utilises.delete(q.id); });
      best.push(p); utilises.add(p.id);
    });
    /* Les journées les plus riches d'abord : jugées sur leurs 3 meilleurs lieux, pas sur leur nombre de lieux
       (7 lieux secondaires ne passent pas devant le Louvre, Orsay et Notre-Dame). */
    const valeur = g => g.map(p => p.s).sort((a, b) => b - a).slice(0, 3).reduce((s, x) => s + x, 0);
    const groupes = groupesTmp.sort((a, b) => valeur(b) - valeur(a));

    const jourList = [];
    const pris = new Set();
    groupes.forEach((g, i) => {
      const ordre = Plan.ordonner(g, centre);
      const { matin, aprem } = Plan.couper(ordre, H.deb, H.midi);
      const ptMidi = matin[matin.length - 1] || aprem[0];
      const dernier = ordre[ordre.length - 1];
      const dej = Plan.plusProche(restos.filter(r => !pris.has(r.nom)), ptMidi, profil.budget, rnd);
      if(dej) pris.add(dej.nom);
      /* Le soir, pas de pâtisserie ni de glacier : un vrai repas. */
      const diner = Plan.plusProche(restos.filter(r => !pris.has(r.nom) && !Plan.PAS_LE_SOIR.test(r.nom)), dernier, profil.budget, rnd);
      if(diner) pris.add(diner.nom);
      /* Un bar le soir seulement si on a envie de sortir (ou entre amis), jamais en famille. */
      const sortir = profil.avec !== 'famille' && ((profil.envies || []).includes('fete') || profil.avec === 'amis' || !(profil.envies || []).length);
      const soir = !sortir ? null : Plan.plusProche(sorties.filter(r => !pris.has(r.nom)), diner || dernier, 0, rnd);
      if(soir) pris.add(soir.nom);
      const pause = Plan.plusProche((cafes || []).filter(r => !pris.has(r.nom)), aprem[0] || ptMidi, 0, rnd);
      if(pause) pris.add(pause.nom);
      const planB = pool.filter(p => !ordre.includes(p) && (Plan.INDOOR.test(p.nom) || p.cat === 'musee') && !/monument|statue|place\b|pont|parc|jardin/i.test(p.nom))
        .sort((a, b) => distKm(a.lat, a.lon, ptMidi.lat, ptMidi.lon) - distKm(b.lat, b.lon, ptMidi.lat, ptMidi.lon)).slice(0, 2);
      jourList.push({ n: i + 1, titre: Plan.titreJour(ordre), matin, dej, pause, aprem, diner, soir, planB, ptMidi, ptSoir: dernier, km: Plan.longueur(ordre), pluie: pluie[i], hDebut: H.deb, hApres: H.apres, avecDej: true });
    });

    /* Journées raccourcies selon les heures : arrivée (avion ou changement de ville) et départ. */
    const hA = opts.debutH != null ? opts.debutH : opts.arrivee ? 13 : opts.transfert ? 12 : null;
    const hD = opts.finH != null ? opts.finH : opts.depart ? 15 : null;
    const typeA = hA == null || hA <= 10.5 ? null : hA <= 13.5 ? 'arrivee' : hA <= 17.5 ? 'soir' : 'nuit';
    const typeD = hD == null || hD >= 21 ? null : hD >= 18.5 ? 'depart-tard' : hD >= 14 ? 'depart' : hD >= 11 ? 'depart-court' : 'depart-tot';
    const demi = new Array(jours).fill(null);
    if(typeA) demi[0] = typeA;
    if(typeD) demi[jours - 1] = demi[jours - 1] ? 'court' : typeD;
    /* Temps libre pour visiter un jour d'arrivée ou de départ (en minutes), matin et après-midi. */
    const dispoDe = i => {
      const deb = i === 0 && hA != null ? Math.max(hA, H.deb) : H.deb, fin = i === jours - 1 && hD != null ? Math.min(hD, H.fin) : H.fin;
      const avecDej = deb < H.apres + 0.25 && fin >= 13.5;
      const m = Math.max(0, Math.min(H.midi, fin) - deb) * 60;
      const debA = deb <= H.midi ? H.apres : Math.max(H.apres, deb + (avecDej ? 1.1 : 0));
      const a = Math.max(0, fin - debA) * 60;
      const mat = m >= 45 ? m : 0, apr = a >= 45 ? a : 0;
      return { deb, fin, debA, avecDej, matin: mat, aprem: apr, total: mat + apr };
    };
    const nbDemi = demi.filter(Boolean).length;
    /* Les journées en ville les plus riches vont sur les jours pleins ; les plus légères sur les demi-journées. */
    const ville = jourList.slice();
    /* Le site naturel visité depuis sa ville d'appui (coeur) passe avant tout : il peut prendre la seule journée pleine,
       la ville d'appui se visite alors aux demi-journées. */
    const coeur = environs.filter(x => x.coeur);
    /* Un site célèbre des environs (pyramides de Gizeh depuis Le Caire, village du père Noël à Rovaniemi) plus connu
       que tout ce qu'offre la plus faible des journées en ville prend sa place (une journée en ville reste toujours). */
    const pleinsDispo = jours - nbDemi;
    /* Ce que vaut une journée en ville : la notoriété de ses 2 lieux les plus connus (le Kinkaku-ji et le Ryōan-ji
       valent plus qu'un temple lointain) ; le plus connu seul face à un lieu de la ville parti à l'écart. */
    const topJour = (g, n) => g.matin.concat(g.aprem).map(p => p.sites || 0).sort((a, b) => b - a).slice(0, n).reduce((s, x) => s + x, 0);
    const phares = [];
    const dejaForcees = coeur.length + (opts.forcees || []).length;
    const ref3 = lieux.map(l => l.sites || 0).sort((a, b) => b - a)[2] || 0;
    /* Seulement un site (château, pyramides, sanctuaire) : une ville voisine (Osaka depuis Kyoto) a beaucoup d'articles
       pour d'autres raisons que ses visites. */
    /* Les lieux de la ville partis à l'écart d'abord (le Doi Suthep de Chiang Mai), puis les plus connus. Une excursion
       vaut la notoriété de son site et du plus connu de ce qu'on voit aussi sur place (le Sphinx et les pyramides). */
    /* (Lieu à l'écart : seulement s'il compte autant que les 5 lieux les plus connus de la ville, « fort ».) */
    /* Ce que vaut une excursion pour un voyageur, sans priorité : l'attrait (Wikipédia et surtout guides Wikivoyage),
       le fait que le guide de la ville la cite ; une banlieue à moins de 10 km recule, une destination à plus de 60 km
       aussi. (Pour une ville voisine, le nombre de Wikipédia dit surtout sa taille : il compte moitié moins, les guides
       Wikivoyage comptent plein ; Albertville ne passe pas devant ce qui se visite vraiment.) */
    const villeVoisine = x => {
      const nat = Plan.natureLieu(String(x.texte || '').split(/[.,;:(]/)[0]);
      return nat === 'localite' || (!nat && !x.site && !x.cite && (x.nwv || 0) >= 3) || /^stations? /.test(norm(x.texte || ''));
    };
    const valeurBase = x => {
      let a = Plan.attrait(x);
      const d = centre && x.lat != null ? distKm(centre.lat, centre.lon, x.lat, x.lon) : null;
      if(a != null && villeVoisine(x)) a -= Plan.fame(x.sl) * 0.5;
      /* (Sans notoriété ni position, une page citée par le guide peut être un département : « Seine-et-Marne ».) */
      return (a != null ? a : x.cite ? (x.lat != null ? 60 : 45) : 40) + (x.cite ? 25 : 0) + (x.site ? 10 : 0)
        /* (Une banlieue recule ; pas une vraie destination voisine que 4 guides Wikivoyage présentent : Tignes.) */
        - (d != null && d < 10 && !x.site && !((x.nwv || 0) >= 4) ? 15 : 0) - (d != null && d > 60 ? (d - 60) * 0.4 : 0);
    };
    /* Un lieu de la ville parti à l'écart ne passe en tête que s'il soutient la comparaison avec la meilleure des autres
       excursions (l'île de Cézembre, peu connue, ne passe pas devant le Mont-Saint-Michel ; le village du père Noël, si). */
    const meilleureAutre = Math.max(0, ...environs.filter(x => !x.ecart && !x.coeur && Plan.attrait(x) != null).map(valeurBase));
    const ecartFort = x => x.ecart && x.fort !== false && valeurBase(x) >= meilleureAutre * 0.6;
    /* Région ou île : ses villes et ses sites sont déjà classés ensemble par intérêt (Plan.sources) ; un site ne passe
       devant que s'il est classé avant toutes les villes (Castel del Monte ne prend pas la place d'Alberobello). */
    const enRegion = environs.some(x => x.region);
    const premiereVille = environs.findIndex(x => !x.site && !x.coeur);
    /* Ville : un site ne prend pas d'office une journée s'il vaut nettement moins qu'une excursion connue que le guide
       cite (les îles Chausey ne passent pas devant le Mont-Saint-Michel). */
    /* … elle lui laisse alors sa place (Gizeh, citée par le guide du Caire, plutôt que la seule pyramide de Khéphren ;
       le loch Ness plutôt qu'un parc national deux fois plus loin et moins connu). */
    const citees = environs.filter(x => !x.site && !x.coeur && x.sl != null).sort((a, b) => valeurBase(b) - valeurBase(a));
    const phareOk = x => enRegion ? premiereVille < 0 || environs.indexOf(x) < premiereVille
      : ecartFort(x) || !citees.length || valeurBase(x) >= valeurBase(citees[0]) * 0.9;
    /* (Le remplaçant garde le poids du site qu'il remplace pour prendre une journée en ville : une ville voisine très
       connue, Civitavecchia depuis Rome, ne vole pas une journée que le site lui-même n'aurait pas prise.) */
    const candidatsPhares = [], poidsPhare = new Map();
    environs.filter(x => x.site && !x.coeur && (x.sl || 0) >= (ecartFort(x) ? 12 : 25)).sort((a, b) => (ecartFort(b) ? 1 : 0) - (ecartFort(a) ? 1 : 0) || b.sl - a.sl).forEach(x => {
      /* (Une seule fois : deux grandes villes citées ne prennent pas deux journées à Kyoto.) */
      const y = phareOk(x) ? x : enRegion || candidatsPhares.some(c => !c.site) ? null : citees[0];
      if(y && !candidatsPhares.includes(y)){ candidatsPhares.push(y); poidsPhare.set(y, y === x ? x.sl + (x.slAussi || 0) : Math.min(y.sl, x.sl + (x.slAussi || 0))); }
    });
    candidatsPhares.forEach(x => {
      if(phares.length + dejaForcees >= pleinsDispo - 1) return;
      /* Journées en ville gardées (les demi-journées en prennent une de plus). */
      const garde = pleinsDispo + (nbDemi ? 1 : 0) - dejaForcees - phares.length;
      if(ville.length < garde){ phares.push(x); return; }
      /* Sinon, elle remplace la journée la moins riche en lieux connus (jamais la 1re) : si elle vaut plus que ses deux
         lieux les plus connus, ou si c'est un des 3 lieux les plus connus de la ville parti à l'écart. */
      let k = -1, kv = Infinity;
      for(let i = 1; i < garde; i++){ const v = topJour(ville[i], 2); if(v < kv){ kv = v; k = i; } }
      if(k > 0 && ((x.ecart && x.sl >= ref3) || kv < poidsPhare.get(x))){ ville.push(ville.splice(k, 1)[0]); phares.push(x); }
    });
    const forcees = coeur.concat((opts.forcees || []).concat(phares).filter((x, i, t) => !coeur.some(c => norm(c.nom) === norm(x.nom)) && t.findIndex(y => norm(y.nom) === norm(x.nom)) === i))
      .slice(0, Math.min(Math.max(0, jours - nbDemi), Math.max(0, jours - nbDemi - 1) + (coeur.length ? 1 : 0)));
    /* Chaque demi-journée qui laisse au moins 2 h de visite (arrivée le matin, départ le soir) garde sa propre journée
       en ville : sinon la 2e (souvent le départ) n'a plus que des restes. */
    const nbUtiles = demi.filter((d, i) => d && dispoDe(i).total >= 120).length;
    /* (Les lieux d'une journée retirée redeviennent libres pour compléter les demi-journées.) */
    while(ville.length > 1 && ville.length + forcees.length > jours - nbDemi + Math.max(nbDemi ? 1 : 0, nbUtiles)) ville.pop();
    jourList.filter(g => !ville.includes(g)).forEach(g => g.matin.concat(g.aprem).forEach(p => utilises.delete(p.id)));
    const tempsDe = g => g.matin.concat(g.aprem).reduce((s, p) => s + Plan.temps(p), 0);
    /* Une journée pleine en ville très légère (moins de 55 % du temps : 1 h 40 à Héraklion) cède sa place à une
       excursion s'il en reste ; ses lieux redeviennent libres pour les demi-journées. La 1re journée reste. */
    let enTrop = environs.filter(x => !forcees.some(f => norm(f.nom) === norm(x.nom))).length - Math.max(0, jours - nbDemi - ville.length - forcees.length);
    for(let k = Math.min(ville.length, jours - nbDemi - forcees.length) - 1; k >= 1 && enTrop > 0; k--){
      if(tempsDe(ville[k]) >= budgetPlein * 0.55) continue;
      ville[k].matin.concat(ville[k].aprem).forEach(p => utilises.delete(p.id));
      ville.splice(k, 1); enTrop--;
    }
    /* Petite ville d'appui (Amalfi) dont les visites tiennent dans les demi-journées d'arrivée et de départ :
       on les y met, et les journées pleines partent en excursion (s'il y en a assez). */
    const dispoDemi = demi.reduce((s, d, i) => s + (d ? dispoDe(i).total : 0), 0);
    const versDemi = jours - nbDemi >= 1 && ville.length && ville.length <= nbDemi
      && environs.filter(x => !forcees.some(f => norm(f.nom) === norm(x.nom))).length >= jours - nbDemi - forcees.length
      && ville.reduce((s, g) => s + tempsDe(g), 0) <= dispoDemi * 1.05
      /* Une seule demi-journée (le départ) : la ville n'y va que si tout ce qu'elle offre tient dans une journée ;
         sinon elle ne se verrait que le dernier jour. */
      && (nbDemi >= 2 || pool.reduce((s, p) => s + Plan.temps(p), 0) <= budgetPlein);
    const pourDemi = versDemi ? ville.splice(0) : ville.length + forcees.length > jours - nbDemi ? ville.splice(Math.max(forcees.length && forcees.length >= jours - nbDemi ? 0 : 1, jours - nbDemi - forcees.length), nbDemi) : [];
    /* Jours pleins restants : excursions choisies, puis aux alentours (guide + lieux célèbres à côté), sinon journée libre. */
    const deja = new Set(forcees.map(x => norm(x.nom)));
    /* Jamais deux fois la même excursion (même nom, même page du guide ou même fiche Wikidata, venue de deux sources). */
    /* (Deux excursions à moins de 2 km l'une de l'autre, la ville d'Amber et son fort, sont la même journée.) */
    const forceesPos = forcees.filter(f => f.lat != null);
    let autres = environs.filter((x, i, t) => !deja.has(norm(x.nom))
      && !(x.lat != null && forceesPos.some(f => distKm(f.lat, f.lon, x.lat, x.lon) < 2))
      && t.findIndex(y => norm(y.nom) === norm(x.nom) || (x.page && y.page === x.page) || (x.qid && y.qid === x.qid)) === i);
    /* Ville (pas une région, dont les villes sont déjà classées) : les excursions les plus intéressantes d'abord, pas
       les plus proches. Ce qui compte : l'attrait (Wikipédia et surtout guides Wikivoyage), le fait que le guide de la
       ville la cite ; une banlieue à moins de 10 km recule, une destination à plus de 60 km aussi. */
    if(centre && !autres.some(x => x.region)){
      const valeurExc = x => (x.coeur ? 1000 : 0) + (ecartFort(x) ? 100 : 0) + valeurBase(x);
      const v = new Map(autres.map(x => [x, valeurExc(x)]));
      autres.sort((a, b) => v.get(b) - v.get(a));
    }
    /* Au même endroit (moins de 2 km), ou le même nom avec un mot de type en plus (« Amber » et « fort d'Amber ») :
       une seule journée, la mieux classée. */
    const memeSortie = (x, y) => {
      const km = x.lat != null && y.lat != null ? distKm(x.lat, x.lon, y.lat, y.lon) : null;
      return (km != null && km < 2) || ((km == null || km < 15) && Plan.memeNom(x.nom, y.nom, null, km == null ? 0 : Math.min(km, 0.29)));
    };
    autres = autres.filter((x, i, t) => !forcees.some(f => memeSortie(x, f)) && !t.slice(0, i).some(y => memeSortie(x, y)));
    /* Séjour d'au moins 3 journées pleines sans aucune excursion, alors qu'un site ou une ville très connue est tout près
       (Mtskheta depuis Tbilissi, le Cercle d'or depuis Reykjavik) : la plus légère des journées en ville (jamais la 1re)
       lui laisse sa place ; ses lieux redeviennent libres pour les demi-journées. */
    /* Très connue pour un voyageur : site célèbre, lieu de la ville parti à l'écart, excursion citée par le guide et
       connue, ou lieu présenté par beaucoup de guides Wikivoyage (une grande ville-dortoir a beaucoup de Wikipédia,
       mais peu de guides : elle n'en est pas une). */
    const notable = x => x.coeur || ecartFort(x) || (x.site && (x.sl || 0) >= 30) || (x.cite && ((x.sl || 0) >= 30 || (x.nwv || 0) >= 8)) || (x.nwv || 0) >= 15;
    const nbExc = forcees.length + Math.max(0, Math.min(autres.length, jours - nbDemi - ville.length - forcees.length));
    const kNot = autres.findIndex(notable);
    if(!nbExc && kNot >= 0 && jours - nbDemi >= 3 && ville.length >= 2 && ville.length === jours - nbDemi && !versDemi){
      /* La journée qui cède sa place : celle dont les lieux sont les moins connus (pas la plus courte). */
      let k = -1, kt = Infinity;
      for(let q = 1; q < Math.min(ville.length, jours - nbDemi); q++){ const t = topJour(ville[q], 2) * 1000 + tempsDe(ville[q]) / 1000; if(t < kt){ kt = t; k = q; } }
      if(k > 0){
        ville[k].matin.concat(ville[k].aprem).forEach(p => utilises.delete(p.id));
        ville.splice(k, 1);
        autres.unshift(autres.splice(kNot, 1)[0]);
      }
    }
    /* Les journées réservées vont d'abord aux demi-journées qui ont le plus de temps (un départ du centre à 19 h passe
       avant une arrivée à 14 h), les plus riches d'abord. */
    const valG = g => g.matin.concat(g.aprem).map(p => p.s || 0).sort((a, b) => b - a).slice(0, 3).reduce((s, x) => s + x, 0);
    pourDemi.sort((a, b) => valG(b) - valG(a));
    const pourJour = {};
    demi.map((d, i) => i).filter(i => demi[i] && dispoDe(i).total >= 45).sort((a, b) => dispoDe(b).total - dispoDe(a).total).forEach(i => {
      const g = pourDemi.shift() || (ville.length > jours - nbDemi ? ville.pop() : null);
      if(g) pourJour[i] = g;
    });
    /* Deux demi-journées (arrivée et départ) : la plus longue a reçu la journée réservée la plus riche, l'autre
       n'aurait que des restes éloignés. Tant qu'elle est moins remplie que l'autre (en part de son temps libre), elle
       lui prend le lieu le plus central (le plus connu reste au donneur, qui garde au moins 2 lieux). */
    const demiUtiles = demi.map((d, i) => i).filter(i => demi[i] && dispoDe(i).total >= 120);
    const remp = i => pourJour[i] ? tempsDe(pourJour[i]) / dispoDe(i).total : 0;
    for(const i of demiUtiles) for(const k of demiUtiles){
      if(i === k) continue;
      for(let n = 0; n < 12 && pourJour[k] && remp(i) < 0.6; n++){
        const gk = pourJour[k], lk = gk.matin.concat(gk.aprem);
        if(lk.length <= 2) break;
        const gi = pourJour[i], li = gi ? gi.matin.concat(gi.aprem).filter(p => p.lat != null) : [];
        const ref = centre || (li.length ? milieu(li) : null);
        if(!ref) break;
        const top = lk.reduce((a, b) => (b.s || 0) > (a.s || 0) ? b : a);
        const p = lk.filter(q => q !== top && q.lat != null).sort((a, b) => distKm(a.lat, a.lon, ref.lat, ref.lon) - distKm(b.lat, b.lon, ref.lat, ref.lon))[0];
        if(!p) break;
        const t = Plan.temps(p);
        /* Le donneur reste au moins aussi rempli que celui qui reçoit. */
        if((tempsDe(gk) - t) / dispoDe(k).total < remp(i) + t / dispoDe(i).total) break;
        [gk.matin, gk.aprem].forEach(l => { const x = l.indexOf(p); if(x >= 0) l.splice(x, 1); });
        if(gi) gi.aprem.push(p);
        else pourJour[i] = { matin: [], aprem: [p], dej: null, diner: null, soir: null, pause: null, planB: [] };
      }
    }
    pourDemi.forEach(g => g.matin.concat(g.aprem).forEach(p => utilises.delete(p.id)));
    const extras = forcees.map(ex => ({ excursion: ex, titre: 'Excursion : ' + ex.nom }));
    let e = 0;
    while(ville.length + extras.length < jours - nbDemi){
      const ex = autres[e++];
      if(ex) extras.push({ excursion: ex, titre: 'Excursion : ' + ex.nom });
      else extras.push({ libre: true, titre: 'Journée libre' });
    }
    /* Les excursions au milieu du séjour, pas collées à l'arrivée. */
    const pleins = ville.length ? [ville[0]].concat(extras.filter(x => x.excursion), ville.slice(1), extras.filter(x => !x.excursion)) : extras;
    const out = new Array(jours);
    /* Les journées pleines d'abord (dans l'ordre), puis les demi-journées, la plus longue d'abord : les lieux qu'une
       demi-journée rend (départ à tenir) servent encore à une autre. */
    const ordreJours = demi.map((d, i) => i).filter(i => !demi[i]).concat(demi.map((d, i) => i).filter(i => demi[i]).sort((a, b) => dispoDe(b).total - dispoDe(a).total));
    for(const i of ordreJours){
      let j;
      const d = demi[i];
      if(d){
        const ds = dispoDe(i);
        const estDepart = d.startsWith('depart');
        const dc = g => { const p = g.matin.concat(g.aprem); return p.length && centre ? p.reduce((s, q) => s + distKm(q.lat, q.lon, centre.lat, centre.lon), 0) / p.length : 0; };
        let finVis = null;
        if(ds.total >= 45){
          let g = pourJour[i] || null;
          /* Une journée réservée loin du centre (un village voisin à 6 km) ne va qu'à une longue demi-journée (4 h) ;
             sinon ses lieux redeviennent libres. */
          if(g && centre && dc(g) > (ds.total >= 240 ? Math.min(rayonVille, 8) : 4)){ g.matin.concat(g.aprem).forEach(q => utilises.delete(q.id)); g = null; }
          /* On garde ce qui tient dans le temps libre, les lieux les plus connus d'abord (le Louvre avant le musée
             d'à côté, même si la marche commence par celui-ci)… */
          const garde = []; let tot = 0;
          const liste = g ? g.matin.concat(g.aprem).sort((a, b) => (b.s || 0) - (a.s || 0)) : [];
          /* Le meilleur choix qui tient dans le temps libre : chaque lieu vaut e^(score/20), multiplié par sa notoriété
             (1 + Wikipédia/20) et par la racine de sa durée (un grand site, les Invalides, vaut plus qu'un square) : un
             lieu nettement mieux classé et plus connu vaut plusieurs lieux moyens (le British Museum seul plutôt que 4 lieux secondaires ; mais l'abbaye, Big Ben,
             le London Eye et Trafalgar plutôt que la National Gallery et l'abbaye). Au plus 12 lieux essayés. */
          let choix = null;
          if(liste.length >= 2 && liste.length <= 12){
            let best = -1;
            for(let m = 1; m < (1 << liste.length); m++){
              const sel = liste.filter((p, k) => m & (1 << k));
              if(sel.length > maxN + 3) continue;
              const t = sel.reduce((s, p) => s + Plan.temps(p), 0);
              if(t > ds.total + 20) continue;
              if(sel.some((p, k) => tropLong(k, p, sel.slice(0, k)))) continue;
              const v = sel.reduce((s, p) => s + Math.exp((p.s || 0) / 20) * (1 + (p.sites || 0) / 20) * Math.sqrt(Plan.duree(p) / 45), 0);
              if(v > best){ best = v; choix = sel; }
            }
          }
          liste.forEach(p => { const ok = choix ? choix.includes(p) : garde.length < maxN + 3 && !tropLong(garde.length, p, garde) && tot + Plan.temps(p) <= ds.total + 20; if(ok){ garde.push(p); tot += Plan.temps(p); } else utilises.delete(p.id); });
          /* … puis on complète avec les meilleurs lieux libres autour, pour ne pas laisser d'après-midi vide. */
          const completer = (ref, rayon) => {
            const libres = pool.filter(p => !utilises.has(p.id) && distKm(p.lat, p.lon, ref.lat, ref.lon) < rayon)
              .sort((a, b) => (b.s - distKm(b.lat, b.lon, ref.lat, ref.lon) * 15) - (a.s - distKm(a.lat, a.lon, ref.lat, ref.lon) * 15));
            for(const p of libres){
              if(assez(garde.length, tot, ds.total + 5)) break;
              if(tot + Plan.temps(p) > ds.total + 20 || tropLong(garde.length, p, garde)) continue;
              if(tropDe(garde, p)) continue;
              garde.push(p); utilises.add(p.id); tot += Plan.temps(p);
            }
          };
          const ref = garde.length ? { lat: garde.reduce((s, p) => s + p.lat, 0) / garde.length, lon: garde.reduce((s, p) => s + p.lon, 0) / garde.length } : centre;
          if(ref) completer(ref, garde.length ? 2.2 : 3);
          /* Encore à moitié vide : 2e passage un peu plus large autour de ce qui est prévu (3 km) ; sans rien de prévu,
             autour du meilleur lieu libre à 6 km du centre au plus (un seul coin, pas des lieux éparpillés sur l'île). */
          if(centre && tot < ds.total * 0.5){
            const ref2 = garde.length ? milieu(garde) : pool.filter(p => !utilises.has(p.id) && distKm(p.lat, p.lon, centre.lat, centre.lon) < Math.min(rayonVille, 6)).sort((a, b) => b.s - a.s)[0];
            if(ref2) completer(ref2, garde.length ? 3 : 2.2);
            /* Toujours bien vide (petite ville, quelques lieux seulement au centre) : un seul coin de plus, autour du
               meilleur lieu libre à 6 km du centre au plus, plutôt qu'un après-midi vide. */
            if(tot < ds.total * 0.5 && garde.length){
              const ref3 = pool.filter(p => !utilises.has(p.id) && distKm(p.lat, p.lon, centre.lat, centre.lon) < Math.min(rayonVille, 6)).sort((a, b) => b.s - a.s)[0];
              if(ref3) completer(ref3, 2.2);
            }
          }
          /* Plus rien de libre (petite ville, tout est déjà prévu) : on emprunte les lieux les moins connus de la journée
             pleine la plus chargée, si elle reste bien remplie (60 % de son temps et 3 lieux au moins). */
          /* (Aussi quand la demi-journée n'a presque rien : 1 visite pour 4 h libres.) */
          if(tot < ds.total * 0.35 && ds.total >= 120){
            const donneur = ville.filter(x => x.matin && x.matin.concat(x.aprem).length > 3).sort((a, b) => tempsDe(b) - tempsDe(a))[0];
            if(donneur){
              let t = tempsDe(donneur), n = 0;
              const tous = donneur.matin.concat(donneur.aprem).sort((a, b) => (a.s || 0) - (b.s || 0));
              for(const p of tous){
                if(tous.length - n <= 3 || tot >= ds.total * 0.6) break;
                if(t - Plan.temps(p) < budgetPlein * 0.6 || tot + Plan.temps(p) > ds.total + 20 || tropDe(garde, p)) continue;
                [donneur.matin, donneur.aprem].forEach(l => { const k = l.indexOf(p); if(k >= 0) l.splice(k, 1); });
                garde.push(p); tot += Plan.temps(p); t -= Plan.temps(p); n++;
              }
              if(n){
                const o = donneur.matin.concat(donneur.aprem);
                donneur.ptMidi = donneur.matin[donneur.matin.length - 1] || donneur.aprem[0]; donneur.ptSoir = o[o.length - 1]; donneur.km = Plan.longueur(o);
              }
            }
          }
          /* Toujours rien : une balade dans le centre (premier ou dernier tour, sans plan), plutôt qu'une journée vide
             alors qu'il reste des heures. */
          if(!garde.length && ds.total >= 60 && centre){
            garde.push({ id: 'balade-' + i, src: 'guide', type: 'voir', balade: true, nom: estDepart ? 'Dernière balade dans le centre' : 'Première balade dans le centre',
              desc: estDepart ? 'Un dernier tour sans plan : rues animées, places, souvenirs.' : 'Un premier tour sans plan pour prendre tes repères : rues animées, places, un café.',
              lat: centre.lat, lon: centre.lon, cat: 'quartier', rang: 0, sites: 0, s: 0, img: fl ? fl.img || null : null });
            tot += Plan.temps(garde[0]);
          }
          if(garde.length){
            let ordre = Plan.ordonner(garde, centre);
            const parts = ds.matin ? Plan.couper(ordre, ds.deb, H.midi) : { matin: [], aprem: ordre };
            if(!ds.aprem && parts.aprem.length){ parts.matin = parts.matin.concat(parts.aprem); parts.aprem = []; }
            /* Jour du départ : on refait l'horloge avec les vrais trajets (métro compris) et on retire
               la ou les dernières visites si elles font rater l'heure de départ du centre. */
            if(i === jours - 1 && hD != null){
              const traj = (a, b) => typeof Trajet !== 'undefined' ? Trajet.ville(a, b, opts.voiture).min : Math.round(distKm(a.lat, a.lon, b.lat, b.lon) * 1.3 / 4.5 * 60);
              const finDe = () => {
                let c = ds.deb * 60, prec = null;
                const pas = l => l.forEach(o => { if(prec) c += traj(prec, o); c += Plan.duree(o); prec = o; });
                pas(parts.matin);
                if(ds.avecDej && (parts.matin.length || parts.aprem.length)) c = parts.matin.length ? Math.max(c, 720) + 75 : Math.max(c, ds.debA * 60 - 75) + 75;
                if(parts.aprem.length){ c = Math.max(c, parts.matin.length ? Math.ceil(c / 15) * 15 : ds.debA * 60); pas(parts.aprem); }
                return c;
              };
              /* On retire le moins connu (pas forcément le dernier de la marche : Notre-Dame reste, le musée voisin part). */
              while(parts.matin.length + parts.aprem.length > 1 && finDe() > ds.fin * 60 + 10){
                const tous = parts.matin.concat(parts.aprem), moins = tous.reduce((a, b) => (b.s || 0) < (a.s || 0) ? b : a);
                const l = parts.aprem.includes(moins) ? parts.aprem : parts.matin;
                l.splice(l.indexOf(moins), 1);
                utilises.delete(moins.id);
              }
              ordre = parts.matin.concat(parts.aprem);
              finVis = finDe() / 60;
            }
            const der = ordre[ordre.length - 1];
            const ptMidi = parts.matin[parts.matin.length - 1] || parts.aprem[0];
            let dej = g && g.dej, diner = g && g.diner;
            if(!dej){ dej = Plan.plusProche(restos.filter(r => !pris.has(r.nom)), ptMidi, profil.budget, rnd); if(dej) pris.add(dej.nom); }
            if(!diner){ diner = Plan.plusProche(restos.filter(r => !pris.has(r.nom) && !Plan.PAS_LE_SOIR.test(r.nom)), der, profil.budget, rnd); if(diner) pris.add(diner.nom); }
            j = { matin: parts.matin, aprem: parts.aprem, dej, diner, soir: g ? g.soir : null, pause: ds.aprem >= 180 && g ? g.pause : null, planB: g ? g.planB : [], ptMidi, ptSoir: der, km: Plan.longueur(ordre), titre: Plan.titreJour(ordre) };
          }
        }
        j = Object.assign({}, j || { libre: true }, { demi: d });
        if(j.matin){
          j.avecDej = ds.avecDej; if(!ds.avecDej) j.dej = null;
          j.hDebut = ds.matin ? ds.deb : null; j.hApres = ds.matin ? H.apres : ds.debA;
          if(estDepart || d === 'court'){
            /* Dîner avant de partir : on quitte le centre à 20 h 30 ou plus tard, ou bien à 19 h 15 ou plus tard avec au
               moins 1 h 30 libre après les visites (dîner tôt). j.hDiner : heure conseillée (décimale), pour l'écran. */
            if(finVis != null) j.finVis = finVis;
            const fv = finVis != null ? finVis : ds.fin;
            if(hD >= 20.5 || (hD >= 19.25 && hD - fv >= 1.5)){ if(j.diner) j.hDiner = Math.max(fv + 0.25, Math.min(19.5, hD - 1.5)); }
            else j.diner = null;
            j.soir = null;
          }
          if(d === 'soir') j.soir = null;
        } else j.titre = estDepart ? 'Départ' : d === 'nuit' ? 'Arrivée le soir' : 'Arrivée et installation';
        j.hA = i === 0 ? hA : null; j.hD = i === jours - 1 ? hD : null;
      } else {
        j = pleins.shift() || { libre: true, titre: 'Journée libre' };
        /* Arrivée en ville le matin (10 h 20) un jour plein : la journée commence à l'arrivée, pas à 9 h ; ce qui ne tient
           plus (les moins connus) redevient libre. */
        if(i === 0 && hA != null && j.matin && hA > (j.hDebut != null ? j.hDebut : H.deb) + 0.05){
          const tous = j.matin.concat(j.aprem);
          const dispo = budgetPlein - (hA - H.deb) * 60;
          let t = tous.reduce((s, p) => s + Plan.temps(p), 0);
          while(tous.length > 1 && t > dispo + 20){
            const moins = tous.reduce((a, b) => (b.s || 0) < (a.s || 0) ? b : a);
            tous.splice(tous.indexOf(moins), 1); utilises.delete(moins.id); t -= Plan.temps(moins);
          }
          const ordre = Plan.ordonner(tous, centre), parts = Plan.couper(ordre, hA, H.midi);
          Object.assign(j, { matin: parts.matin, aprem: parts.aprem, hDebut: hA, hA, ptMidi: parts.matin[parts.matin.length - 1] || parts.aprem[0], ptSoir: ordre[ordre.length - 1], km: Plan.longueur(ordre), titre: Plan.titreJour(ordre) });
        }
      }
      j.n = i + 1; j.pluie = pluie[i];
      out[i] = j;
    }
    /* Données incomplètes (opts.incomplet, venu de Plan.incomplet) : le programme est provisoire, l'écran peut le dire. */
    if(opts.incomplet) out.incomplet = opts.incomplet;
    return out;
  },

  titreJour(ordre){
    const q = ordre.map(o => o.quartier).filter(Boolean);
    if(q.length){
      const c = {}; q.forEach(x => c[x] = (c[x] || 0) + 1);
      const best = Object.entries(c).sort((a, b) => b[1] - a[1])[0][0];
      if(best.length < 40) return best;
    }
    const top = ordre.find(o => o.cat === 'quartier') || ordre.slice().sort((a, b) => b.rang - a.rang)[0];
    return top ? (top.cat === 'quartier' ? top.nom : 'Autour de : ' + top.nom) : 'Balade';
  },

  /* Milieu d'une zone, ramené à `km` au plus de sa graine. */
  versGraine(gr, g, km){
    if(!gr.length) return { lat: g.lat, lon: g.lon };
    const m = { lat: gr.reduce((s, p) => s + p.lat, 0) / gr.length, lon: gr.reduce((s, p) => s + p.lon, 0) / gr.length };
    const d = distKm(g.lat, g.lon, m.lat, m.lon);
    if(d <= km) return m;
    const t = km / d;
    return { lat: g.lat + (m.lat - g.lat) * t, lon: g.lon + (m.lon - g.lon) * t };
  },
  kmeans(pts, k, rnd, sansEquilibre, graines){
    if(pts.length <= k) return pts.map(p => [p]).concat(Array.from({ length: Math.max(0, k - pts.length) }, () => [])).filter(g => g.length);
    /* Graines données (les lieux les plus connus, assez loin l'un de l'autre) : chaque zone se forme autour d'un
       incontournable, au lieu de partir des bords de la ville. */
    let c = graines && graines.length >= 2 ? graines.slice(0, k) : [pts[0]];
    /* (Les zones des graines restent près de leur incontournable, à 1,2 km au plus : elles se recentrent un peu sur
       leurs lieux, mais ne glissent pas vers les bords de la ville.) */
    const fixes = graines && graines.length >= 2 ? c.length : 0;
    while(c.length < k){
      /* Centre suivant : le lieu le plus loin des centres déjà choisis, pour couvrir toute la ville. */
      let best = null, bd = -1;
      pts.forEach(p => { const d = Math.min(...c.map(x => distKm(p.lat, p.lon, x.lat, x.lon))) * (0.85 + rnd() * 0.3); if(d > bd){ bd = d; best = p; } });
      c.push(best);
    }
    c = c.map(p => ({ lat: p.lat, lon: p.lon }));
    let g = [];
    for(let it = 0; it < 12; it++){
      g = c.map(() => []);
      pts.forEach(p => { let bi = 0, bd = 1e9; c.forEach((x, i) => { const d = distKm(p.lat, p.lon, x.lat, x.lon); if(d < bd){ bd = d; bi = i; } }); g[bi].push(p); });
      c = g.map((gr, i) => i < fixes ? Plan.versGraine(gr, graines[i], 1.2) : gr.length ? { lat: gr.reduce((s, p) => s + p.lat, 0) / gr.length, lon: gr.reduce((s, p) => s + p.lon, 0) / gr.length } : c[i]);
    }
    if(sansEquilibre) return g.filter(x => x.length);
    /* Équilibrer : pas un jour à 9 lieux et un autre à 1. */
    const cible = Math.ceil(pts.length / k);
    for(let pass = 0; pass < 3; pass++){
      g.forEach((gr, i) => {
        while(gr.length > cible + 1){
          let mv = null, to = -1, cost = 1e9;
          gr.forEach(p => g.forEach((o, j) => { if(j === i || o.length >= cible) return; const d = distKm(p.lat, p.lon, c[j].lat, c[j].lon); if(d < cost && d < 1.8){ cost = d; mv = p; to = j; } }));
          if(!mv) break;
          gr.splice(gr.indexOf(mv), 1); g[to].push(mv);
        }
      });
    }
    return g.filter(x => x.length).sort((a, b) => b.length - a.length);
  },

  /* Ordre de visite : le plus proche à chaque fois, en partant du point le plus excentré. */
  ordonner(g, centre){
    if(g.length < 2) return g.slice();
    const route = start => {
      const rest = g.slice(), out = [start]; rest.splice(rest.indexOf(start), 1);
      while(rest.length){
        const last = out[out.length - 1];
        let bi = 0, bd = 1e9;
        rest.forEach((p, i) => { const d = distKm(last.lat, last.lon, p.lat, p.lon); if(d < bd){ bd = d; bi = i; } });
        out.push(rest.splice(bi, 1)[0]);
      }
      return out;
    };
    let start = g[0];
    if(centre){ start = g.reduce((a, b) => distKm(a.lat, a.lon, centre.lat, centre.lon) > distKm(b.lat, b.lon, centre.lat, centre.lon) ? a : b); }
    const base = route(start);
    /* Le lieu phare de la journée (nettement plus connu que les autres : la cathédrale de Cologne) ouvre la journée,
       si cela n'allonge pas trop la marche (25 % au plus). */
    /* Phare : nettement mieux classé, sinon le plus connu (nombre de Wikipédia) de la journée. */
    const tri = g.slice().sort((a, b) => (b.rang || 0) - (a.rang || 0));
    const parFame = g.slice().sort((a, b) => (b.sites || 0) - (a.sites || 0) || (b.rang || 0) - (a.rang || 0));
    const star = (tri[0].rang || 0) >= (tri[1].rang || 0) + 20 ? tri[0] : (parFame[0].sites || 0) > (parFame[1].sites || 0) ? parFame[0] : null;
    if(star && star !== start){
      const r = route(star);
      if(Plan.longueur(r) <= Plan.longueur(base) * 1.25 + 0.3) return r;
    }
    return base;
  },

  plusProche(list, pt, budget, rnd){
    if(!pt || !list.length) return null;
    const avec = list.filter(r => r.lat != null);
    if(!avec.length) return null;
    const sc = r => distKm(pt.lat, pt.lon, r.lat, r.lon) * (r.src === 'guide' ? 0.55 : 1) + (budget && r.budget && r.budget !== budget ? 0.6 : 0) + (rnd ? rnd() * 0.25 : 0);
    const best = avec.slice().sort((a, b) => sc(a) - sc(b))[0];
    return distKm(pt.lat, pt.lon, best.lat, best.lon) < 2.5 ? best : null;
  },

  longueur(o){ let k = 0; for(let i = 1; i < o.length; i++) k += distKm(o[i - 1].lat, o[i - 1].lon, o[i].lat, o[i].lon); return k * 1.3; },

  /* Minutes de marche (les rues ne sont pas droites : ×1,3, à 4,5 km/h). */
  marche(a, b){
    if(!a || !b || a.lat == null || b.lat == null) return null;
    const km = distKm(a.lat, a.lon, b.lat, b.lon) * 1.3;
    return { km, min: Math.max(1, Math.round(km / 4.5 * 60)) };
  },

  /* Excursions : les lieux cités dans « Aux environs » du guide.
     Pour une région ou une île (opts.etendu), aussi ses villes et ses autres destinations : chacune devient une journée.
     opts.centre : point d'où l'on part (les destinations à plus de 150 km ne sont pas une excursion d'un jour) ;
     opts.exclure : noms à écarter (la destination, la ville d'appui) ; opts.dests : villes déjà situées (Api.baseEtendue). */
  environs(guide, opts = {}){
    if(!guide) return [];
    const out = [], vus = new Set((opts.exclure || []).filter(Boolean).map(x => norm(String(x).replace(/\s*\(.*\)$/, ''))));
    const ajouter = o => {
      const k = norm(o.nom);
      if(!k || vus.has(k) || (o.page && out.some(x => x.page === o.page)) || Plan.PAGE_THEME.test(o.nom) || Plan.PAGE_THEME.test(o.page || '')) return;
      if(o.lat != null && opts.centre && opts.centre.lat != null){
        const d = distKm(opts.centre.lat, opts.centre.lon, o.lat, o.lon);
        /* Trop loin pour un aller-retour dans la journée, ou déjà en ville (moins de 4 km). */
        if(d > 150 || d < 4) return;
      }
      vus.add(k); out.push(o);
    };
    const texteDe = (x, nom) => x.text.find(t => t.includes(nom)) || '';
    if(opts.etendu){
      const dests = opts.dests || Plan.destsDuGuide(guide);
      /* Les plus connues d'abord (Ubud avant Singaraja, Lecce avant Foggia) ; sans notoriété connue, l'ordre du guide,
         les villes avant les autres destinations. Une destination lointaine (plus de 50 km) recule. */
      const c = opts.centre;
      const note = (d, i) => (d.sl != null ? Plan.attrait(d) : 30) - i * 0.5 - (d.ville ? 0 : 3)
        - (c && c.lat != null && d.lat != null ? Math.max(0, distKm(c.lat, c.lon, d.lat, d.lon) - 50) * 0.5 : 0);
      dests.filter(d => !d.vaste).map((d, i) => [d, note(d, i)]).sort((a, b) => b[1] - a[1]).map(x => x[0]).forEach(d => ajouter({ nom: d.nom, page: d.page || null, lat: d.lat, lon: d.lon, qid: d.qid || undefined, sl: d.sl, nwv: d.nwv, texte: d.desc || '', img: d.image ? commons(d.image, 600) : null, region: true, ville: d.ville || undefined }));
    }
    guide.sections.filter(x => /environs|excursion|alentours|dans la région/i.test(x.name)).forEach(x => {
      const pos = {};
      (guide.dests || []).filter(d => d.section === x.path[0] || d.section === x.name).forEach(d => { if(d.page) pos[d.page] = d; pos[d.nom] = d; });
      x.links.forEach(l => { if(/:/.test(l) || l.length >= 50) return; const d = pos[l] || {}; const nom = l.replace(/\s*\(.*\)$/, ''); ajouter({ nom, page: l, lat: d.lat != null ? d.lat : undefined, lon: d.lon != null ? d.lon : undefined, texte: d.desc || texteDe(x, nom) }); });
    });
    out.forEach(o => { if(o.lat === undefined){ delete o.lat; delete o.lon; } });
    return out.slice(0, opts.etendu ? 20 : 12);
  },

  /* Un lieu qu'on peut aller voir à la journée ? Pas un événement (« Jeux olympiques d'hiver de 1924 »), un accord,
     une bataille, une division administrative ; pas une simple commune de banlieue (« Villa de Otura », qui ne dit
     rien de ce qu'on y voit) ; pas un sommet ou un massif (le mont Blanc, le Mulhacén), sauf un volcan (l'Etna). Ce
     que dit le lieu décide : sa description, puis ses natures Wikidata (types), puis son nom. Un lieu qui ne dit rien
     reste (on ne sait pas). o = { nom, desc, wdDesc, texte, types } ; villeOk : une ville ou un village compte (les
     villes voisines des guides, oui ; un lieu de la ville parti à l'écart, non). */
  visiteExcursion(o, villeOk = true){
    if(!o) return false;
    const desc = String(o.wdDesc || o.desc || o.texte || '').split(/[.,;:(]/)[0].slice(0, 80);
    const tout = norm([o.wdDesc, o.desc, o.texte, o.types].filter(Boolean).join(' '));
    const volcan = /(^| )(volcans?|volcano|volcanique|stratovolcan|caldeira|crateres?)( |$)/.test(tout);
    const nat = Plan.natureLieu(desc);
    const juge = n => {
      if(!n) return null;
      /* (Un parc d'attractions, une station de ski : une vraie sortie à la journée.) */
      if((Plan.NON_LIEU.includes(n) && n !== 'loisir') || n === 'admin') return false;
      if(n === 'sommet') return volcan;
      if(n === 'localite') return villeOk;
      return true;
    };
    const t = Plan.typesDisent(o.types);
    /* (« village du Père Noël » : la description dit village, la fiche dit parc d'attractions : une vraie sortie.) */
    if(nat === 'localite' && !villeOk && (t.has('lieu') || t.has('loisir'))) return true;
    const parDesc = juge(nat);
    if(parDesc != null) return parDesc;
    /* Sans description : les natures Wikidata. Une commune qui n'est rien d'autre (pas aussi une île, un site) n'est
       pas une excursion à elle seule. */
    if(t.size){
      if(t.has('lieu') || t.has('quartier')) return !(t.has('sommet') && !volcan);
      if(t.has('admin') || Plan.NON_LIEU.some(n => n !== 'loisir' && t.has(n))) return false;
      if(t.has('localite')) return villeOk;
      if(t.has('sommet')) return volcan;
    }
    /* (Le nom seul ne dit pas qu'un lieu n'est qu'une commune : « Village du père Noël ».) */
    const nn = Plan.natureLieu(String(o.nom || '').replace(/\s*\(.*\)$/, ''));
    const parNom = nn === 'localite' ? null : juge(nn);
    return parNom == null ? true : parNom;
  },

  /* Pages qui ne sont pas des lieux (« Gastronomie du Nord-Pas-de-Calais », « Itinéraire… »). */
  PAGE_THEME: /^(gastronomie|cuisine|vins?|vignobles?|itin[ée]raires?|histoire|guide (linguistique|de conversation)|langue|randonn[ée]es?|plong[ée]e|ski|f[êe]tes?|festivals?|patrimoine|top \d|liste|sur les traces|route des?|chemin de|circuit|voyager|transports?|parcs? nationaux)\b/i,
  /* Rubriques d'une page de région ou d'île qui présentent ses villes et ses lieux. */
  SECT_VILLES: /^(villes?( et villages)?|principales villes|villes principales|communes|localit[ée]s|villages)$/i,
  SECT_AUTRES: /^(autres destinations|autres lieux|[îi]les|sites)$/i,

  /* Les villes et destinations qu'un guide de région présente : modèles {{Ville}} / {{Destination}}, liens et noms en gras
     de ses rubriques « Villes » et « Autres destinations ». ville = true pour les villes. */
  destsDuGuide(g){
    if(!g) return [];
    const out = [];
    const sect = n => Plan.SECT_VILLES.test(n || '') ? 'ville' : Plan.SECT_AUTRES.test(n || '') ? 'autre' : null;
    const ajouter = o => { const k = norm(o.nom); if(!k || o.nom.length > 60 || Plan.PAGE_THEME.test(o.nom) || out.some(x => norm(x.nom) === k)) return; out.push(o); };
    (g.dests || []).forEach(d => { const s = sect(d.section); if(s) ajouter(Object.assign({}, d, { ville: s === 'ville' })); });
    g.sections.filter(x => x.lvl === 2 && sect(x.name)).forEach(x => {
      const ville = sect(x.name) === 'ville';
      /* Sous-rubriques (« === Centre === » de la Martinique) comprises. */
      const sous = g.sections.filter(y => y === x || (y.path[0] === x.name && y.lvl > 2));
      sous.forEach(y => {
        y.links.filter(l => !/:/.test(l) && l.length < 50).forEach(l => ajouter({ nom: l.replace(/\s*\(.*\)$/, ''), page: l, lat: null, lon: null, desc: '', ville }));
        (y.gras || []).forEach(n => ajouter({ nom: n, page: null, lat: null, lon: null, desc: y.text.find(t => t.includes(n)) || '', ville }));
      });
    });
    return out;
  },
  /* Le guide présente-t-il une région ou une île (rubrique « Villes » ou « Autres destinations » avec au moins 2 lieux) ? */
  etendue(g){
    return Plan.destsDuGuide(g).length >= 2 && !!g && g.sections.some(x => x.lvl === 2 && (Plan.SECT_VILLES.test(x.name) || Plan.SECT_AUTRES.test(x.name)));
  },
  /* La recherche dit déjà que c'est une région, une île, un lac, un pays… (pas une ville). */
  /* Site naturel ou parc (gorges, lac, massif, volcan, parc national) : ni ville, ni île, ni région. */
  natureSite(D){
    if(!D) return false;
    if(D.nature) return /^(nature|parc)$/.test(D.nature);
    return /Site naturel|Parc/.test(D.type || '') && !D.ile;
  },
  natureEtendue(D){
    if(!D) return false;
    if(D.nature) return /^(ile|region|nature|parc|pays)$/.test(D.nature);
    return !!D.ile || /[ÎI]le|Archipel|R[ée]gion|Site naturel|Parc|Pays/.test(D.type || '');
  },
  /* Les adresses du guide de la ville d'appui d'abord, puis celles du guide de la région. */
  fusion(g, gb){
    if(!gb) return g;
    if(!g) return gb;
    return Object.assign({}, gb, { listings: gb.listings.concat(g.listings.map((l, i) => Object.assign({}, l, { ordre: (l.ordre != null ? l.ordre : i) + 60, regionale: true }))), images: (gb.images || []).concat(g.images || []) });
  },

  /* Sources essentielles du programme : la page du guide, le guide, les lieux autour ; pour une région, aussi ceux
     de la ville d'appui. err = { source: message } (échecs), data = { source: réponse }. Renvoie null si tout est là,
     sinon { manque: [sources en échec], partiel: [sources lues en partie], texte } : le programme est alors provisoire.
     Une source qui n'existe pas (pas de guide pour ce lieu, réponse vide) n'est pas un manque. */
  SOURCES_ESSENTIELLES: ['page', 'guide', 'near', 'base', 'guideB', 'nearB'],
  incomplet(err, data){
    err = err || {}; data = data || {};
    const manque = Plan.SOURCES_ESSENTIELLES.filter(k => err[k] && !(k in data && data[k] != null));
    const partiel = Plan.SOURCES_ESSENTIELLES.filter(k => !manque.includes(k) && data[k] && data[k]._partiel);
    if(!manque.length && !partiel.length) return null;
    const guide = ['page', 'guide', 'guideB'], lieux = ['near', 'nearB', 'base'];
    const quoi = [manque.concat(partiel).some(k => guide.includes(k)) ? 'le guide' : '', manque.concat(partiel).some(k => lieux.includes(k)) ? 'les lieux à voir' : ''].filter(Boolean).join(' et ');
    return { manque, partiel, texte: (manque.length ? 'Wikipédia ou Wikivoyage n\'a pas répondu' : 'Une partie des données n\'a pas pu être lue') + ' (' + quoi + ') : programme provisoire.' };
  },

  /* Tout ce que le programme utilise, à partir des données chargées (écran Destination et banc d'essai) :
     o = { D, guide, near, osm, vois, base, guideB, nearB, osmB, dests }. Avec une ville d'appui (base), les lieux,
     les restaurants et la flânerie sont ceux de cette ville ; les villes et sites du guide de la région deviennent
     des excursions. Le centre est recalé sur le cœur des lieux à voir (centreReel). */
  sources(o){
    const { D, base } = o;
    const P = base ? { lat: base.lat, lon: base.lon, nom: D.name, wv: base.page || base.nom, pays: D.country } : { lat: D.lat, lon: D.lon, nom: D.name, wv: D.wv, pays: D.country };
    /* (Le guide de la destination peut être celui de sa ville d'appui : Amalfi pour la côte amalfitaine.) */
    const guide = base && !(o.guide && o.guideB && o.guide.title === o.guideB.title) ? Plan.fusion(o.guide, o.guideB) : (o.guide || o.guideB);
    const near = base ? o.nearB : o.near, osm = base ? o.osmB : o.osm;
    let lieux = Plan.lieux(guide, near, P);
    /* La destination elle-même (« Crète ») n'est pas une visite quand on loge dans une de ses villes. */
    if(base) lieux = lieux.filter(l => norm(l.nom) !== norm(D.name));
    const c = P.lat != null ? Plan.centreReel(lieux, P, !!base) : P;
    if(c !== P){ lieux = Plan.lieux(guide, near, c); if(base) lieux = lieux.filter(l => norm(l.nom) !== norm(D.name)); }
    /* Flânerie : dans la ville d'appui, ou au vrai centre ; jamais au milieu d'une île ou d'une région. */
    const flaner = base ? { name: base.nom, lat: c.lat, lon: c.lon, img: base.img || null }
      : c !== P ? Object.assign({}, D, { lat: c.lat, lon: c.lon }) : D;
    const etendu = !!base || Plan.etendue(o.guide);
    const exclure = [D.name, base && base.nom, base && base.page];
    /* Jamais la destination elle-même (même fiche Wikidata), ni une partie du pays sans description (« Italie
       nord-occidentale » : une région statistique, pas une sortie). */
    const pays = norm(D.country || '');
    const pasExc = v => (D.qid && v.qid === D.qid) || (!v.desc && pays.length >= 4 && (' ' + norm(v.nom) + ' ').includes(' ' + pays + ' '));
    const env = Plan.environs(o.guide, { etendu, centre: c, exclure, dests: o.dests }).filter(e => !(D.qid && e.qid === D.qid));
    /* Lieux du guide de la région loin de la ville d'appui (Tartane à 25 km de Fort-de-France) : une excursion, pas une visite en ville. */
    if(base){
      const loin = lieux.filter(l => l.regionale && l.lat != null && distKm(c.lat, c.lon, l.lat, l.lon) > 12);
      lieux = lieux.filter(l => !loin.includes(l));
      loin.forEach(l => { const d = distKm(c.lat, c.lon, l.lat, l.lon); if(d <= 150 && !env.some(e => norm(e.nom) === norm(l.nom))) env.push({ nom: l.nom, page: null, lat: l.lat, lon: l.lon, texte: l.desc || '', img: l.img || null, region: true }); });
    }
    /* Un lieu connu à l'écart, à plus de 5 km du centre, sans rien d'autre à voir autour (moins de 2 lieux à 2 km) ne
       tient pas dans une journée en ville (le village du père Noël à Rovaniemi, le Doi Suthep à Chiang Mai) : il devient
       une excursion, en tête, au lieu d'être perdu. Connu : cité par le guide, ou présent dans 12 Wikipédia au moins. */
    /* Il doit aussi compter pour la ville : au moins moitié aussi connu que le 5e lieu le plus connu de la ville (à Rome,
       une villa de banlieue ne devient pas une excursion ; à Rovaniemi, le village du père Noël oui). */
    if(c.lat != null){
      const vis = lieux.filter(l => l.lat != null && !l.activite && l.id !== 'flaner');
      const ref5 = vis.map(l => l.sites || 0).sort((a, b) => b - a)[4] || 0;
      /* fort : au moins aussi connu que ce 5e lieu. Seul un lieu à l'écart « fort » passe en tête des excursions ; un lac
         de banlieue à moitié aussi connu reste une excursion parmi les autres. */
      const ecart = vis.filter(l => {
        const d = distKm(c.lat, c.lon, l.lat, l.lon);
        if(d <= 5 || d > 150 || l.exterieur || l.fonctionnel) return false;
        if((l.sites || 0) < ref5 * 0.5) return false;
        /* (Le texte libre d'un guide ne dit pas la nature du lieu : seulement la description Wikidata.) */
        if(!Plan.visiteExcursion({ nom: l.nom, desc: l.wdDesc || (l.src === 'guide' ? '' : l.desc), types: l.types }, false)) return false;
        if(!((l.sites || 0) >= 12 || (l.src === 'guide' && !l.regionale && (l.desc || (l.sites || 0) >= 5)))) return false;
        /* Isolé : moins de 2 lieux à 2 km qui comptent (au moins le quart de sa notoriété ; une petite pagode voisine
           ne fait pas une journée, le Ryōan-ji à côté du Kinkaku-ji si). */
        return vis.filter(q => q !== l && distKm(l.lat, l.lon, q.lat, q.lon) < 2 && (q.sites || 0) >= (l.sites ? Math.max(5, l.sites * 0.25) : 0)).length < 2;
      }).sort((a, b) => b.rang - a.rang).slice(0, 6);
      ecart.reverse().forEach(l => {
        if(env.some(e => (e.qid && e.qid === l.qid) || Plan.cleNom(e.nom) === Plan.cleNom(l.nom))) return;
        const d = Math.round(distKm(c.lat, c.lon, l.lat, l.lon));
        env.unshift({ nom: l.nom, page: null, lat: l.lat, lon: l.lon, qid: l.qid || undefined, sl: l.sites || undefined, texte: `${l.desc ? Plan.court(l.desc) + ' ' : ''}À ${d} km du centre.`, img: l.img || null, ecart: true, site: true, fort: (l.sites || 0) >= ref5 });
      });
      lieux = lieux.filter(l => !ecart.includes(l));
    }
    /* Un site déjà au programme de la ville (Knossos = « Cnossos », même fiche Wikidata) n'est pas une excursion en plus. */
    for(let i = env.length - 1; i >= 0; i--){
      const e = env[i];
      if(lieux.some(l => (e.qid && l.qid === e.qid) || Plan.cleNom(l.nom) === Plan.cleNom(e.nom))) env.splice(i, 1);
    }
    /* Site naturel (gorges, lac, massif, parc…) visité depuis une ville d'appui : le site lui-même est LA journée
       à ne pas manquer (coeur : toujours au programme). Une île ou une région, elle, se visite par ses villes. */
    /* Un lac, une baie, une côte dont le guide présente les villes (Bellagio, Varenna pour le lac de Côme) se visite,
       comme une île, par ses villes : « excursion lac de Côme » depuis le lac de Côme ne voudrait rien dire. */
    const eau = /(^| )(lacs?|lake|loch|lough|lago|laguna|see|mer|baie|golfe|cote|riviera|fjord)( |$)/.test(norm(D.name + ' ' + (D.desc || '')))
      && env.filter(e => e.region && e.ville).length >= 2;
    if(base && D.lat != null && c.lat != null && Plan.natureSite(D) && !eau && distKm(c.lat, c.lon, D.lat, D.lon) >= 4
      && !env.some(e => norm(e.nom) === norm(D.name))){
      env.unshift({ nom: D.name, page: D.wv || null, lat: D.lat, lon: D.lon, qid: D.qid || undefined, texte: D.desc ? Plan.maj(D.desc) : '', img: D.img || null, region: true, coeur: true });
    }
    /* Puis les lieux célèbres à moins de 60 km (du point d'où l'on part) qui ont un guide (en français, ou dans
       au moins 3 langues : Positano n'a pas de page française mais c'est une vraie destination). */
    /* Avec une ville d'appui, d'abord les lieux célèbres autour d'elle (voisB), puis ceux autour du point de la destination. */
    /* Les excursions citées par le guide de la ville (« Aux environs ») : leur notoriété vient des lieux célèbres
       d'à côté qui portent le même nom (Gizeh pour Le Caire). */
    env.forEach(e => { if(!e.region && !e.ecart) e.cite = true; });
    const pareil = (e, v) => norm(e.nom) === norm(v.nom) || (e.page && e.page === v.wv) || (e.qid && e.qid === v.qid);
    (o.vois || []).concat(o.voisB || [], (base ? o.sitesB : o.sites) || []).forEach(v => {
      const e = env.find(x => x.cite && x.sl == null && pareil(x, v));
      if(e){ e.sl = v.sl; if(v.nwv != null) e.nwv = v.nwv; if(!e.qid && v.qid) e.qid = v.qid; if(Plan.natureLieu(v.desc) === 'admin') e.admin = true; }
    });
    /* Un département, un borough, une province ne sont pas une excursion (« Seine-et-Marne » depuis Paris). */
    for(let i = env.length - 1; i >= 0; i--) if(env[i].admin) env.splice(i, 1);
    (base && o.voisB ? o.voisB.concat(o.vois || []) : (o.vois || [])).forEach(v => {
      if(!v.wv && !(v.nwv >= 3)) return;
      if(Plan.natureLieu(v.desc) === 'admin') return;
      if(!Plan.visiteExcursion({ nom: v.nom, desc: v.desc }) || pasExc(v)) return;
      const d = c.lat != null ? distKm(c.lat, c.lon, v.lat, v.lon) : v.d;
      if(!(d < 60) || d < 4 || exclure.filter(Boolean).some(n => norm(n) === norm(v.nom) || (v.wv && n === v.wv)) || Plan.PAGE_THEME.test(v.nom)) return;
      /* L'île sur laquelle on est déjà (Tahiti depuis Papeete) : son milieu est à quelques km, mais elle nous entoure
         (distance plus petite que son rayon, d'après sa surface). */
      if(v.ile && v.surface > 0 && d < Math.sqrt(v.surface / Math.PI) * 1.3) return;
      if(!env.some(e => norm(e.nom) === norm(v.nom) || (e.page && e.page === v.wv) || (e.qid && e.qid === v.qid)))
        env.push({ nom: v.nom, page: v.wv || null, qid: v.qid, sl: v.sl, nwv: v.nwv, lat: v.lat, lon: v.lon, texte: `${v.desc ? Plan.maj(v.desc) + ', à' : 'À'} ${Math.round(d)} km : une belle journée d'excursion.`, ile: v.ile, img: v.img });
    });
    /* Puis, autour de la ville d'appui, les sites célèbres sans guide (château, falaise, site antique : Api.sitesCelebres),
       pour une île ou une région que les guides présentent mal. */
    /* (Pour une ville aussi : les pyramides de Gizeh depuis Le Caire, Ostie depuis Rome.) */
    ((base ? o.sitesB : o.sites) || []).forEach(v => {
      const d = c.lat != null ? distKm(c.lat, c.lon, v.lat, v.lon) : v.d;
      if(!(d < 60) || d < 4 || Plan.PAGE_THEME.test(v.nom) || exclure.filter(Boolean).some(n => norm(n) === norm(v.nom))) return;
      if(!Plan.visiteExcursion({ nom: v.nom, desc: v.desc }) || pasExc(v)) return;
      if(env.some(e => norm(e.nom) === norm(v.nom) || (e.qid && e.qid === v.qid))) return;
      if(lieux.some(l => (l.qid && l.qid === v.qid) || Plan.cleNom(l.nom) === Plan.cleNom(v.nom))) return;
      /* Le même site vu le même jour (le Sphinx et les pyramides de Gizeh, à quelques centaines de mètres) : une seule
         excursion, celle du plus connu (la liste vient de la plus connue à la moins connue). */
      const voisin = env.find(e => e.site && e.lat != null && distKm(e.lat, e.lon, v.lat, v.lon) < 2);
      if(voisin){
        voisin.slAussi = Math.max(voisin.slAussi || 0, v.sl || 0);
        voisin.texte = /Aussi sur place : /.test(voisin.texte) ? voisin.texte.replace(/\.\s*$/, ', ' + v.nom + '.') : voisin.texte.replace(/\s*$/, '') + ' Aussi sur place : ' + v.nom + '.';
        return;
      }
      /* Un musée seul n'est pas une journée d'excursion : il se visite dans sa ville (le Rijksmuseum depuis La Haye,
         c'est Amsterdam). */
      if(Plan.catDe(v.desc) === 'musee' || Plan.catDe(v.nom) === 'musee') return;
      env.push({ nom: v.nom, page: null, qid: v.qid, sl: v.sl, nwv: v.nwv || undefined, lat: v.lat, lon: v.lon, texte: `${v.desc ? Plan.maj(v.desc) + ', à' : 'À'} ${Math.round(d)} km.`, img: v.img, site: true });
    });
    /* Région ou île : les villes du guide et les lieux célèbres d'à côté sont classés ensemble par attrait
       (Alberobello avant Andria), une destination lointaine (plus de 50 km : une heure de route) reculant. Les excursions dont l'attrait
       est inconnu gardent leur place ; le site naturel (coeur) reste en tête. */
    /* Pour une ville ou un village, le nombre de Wikipédia dit surtout sa taille (une ville-dortoir en a beaucoup) :
       il compte moitié moins, les guides Wikivoyage comptent plein. */
    if(etendu){
      /* (Une ville voisine des guides aussi : Chersónissos, station balnéaire, ne passe pas devant Cnossos. Un lac ou un
         massif a lui aussi des articles partout pour sa géographie : même règle.) */
      const attraitExc = e => {
        const a = Plan.attrait(e);
        const nat = Plan.natureLieu(String(e.texte || '').split(/[.,;:(]/)[0]);
        /* (Sans nature connue, une destination qui a au moins 3 guides Wikivoyage est une ville ; un site antique en a
           rarement plus d'un.) */
        const loc = (e.region && e.ville) || nat === 'localite' || (!nat && !e.site && (e.nwv || 0) >= 3)
          || (!e.region && !e.site && /^(lacs?|etangs?|massifs?|chaines?) /.test(norm(e.texte || '')));
        return a != null && loc ? a - Plan.fame(e.sl) * 0.5 : a;
      };
      /* Site naturel visité depuis une ville d'appui (un lac) : ce qui est sur place (à moins de la moitié de la
         distance entre la ville d'appui et le milieu du site) est la raison du voyage (Bellagio et Varenna avant Lugano). */
      const surPlace = Plan.natureSite(D) && D.lat != null && c.lat != null ? Math.max(5, distKm(c.lat, c.lon, D.lat, D.lon) * 0.5) : 0;
      const dedans = e => surPlace && e.lat != null && distKm(D.lat, D.lon, e.lat, e.lon) < surPlace ? 20 : 0;
      const note = e => attraitExc(e) + dedans(e) - (c.lat != null && e.lat != null ? Math.max(0, distKm(c.lat, c.lon, e.lat, e.lon) - 50) * 0.5 : 0);
      const places = [], connus = [];
      env.forEach((e, i) => { if(!e.coeur && Plan.attrait(e) != null){ places.push(i); connus.push(e); } });
      connus.sort((a, b) => note(b) - note(a)).forEach((e, k) => { env[places[k]] = e; });
      /* Lac visité par ses villes : la plus intéressante de celles qui sont au bord (Bellagio) est la journée à ne pas
         manquer, à la place du lac lui-même. */
      if(eau && !env.some(e => e.coeur)){
        const k = env.findIndex(e => dedans(e) && Plan.attrait(e) != null);
        if(k >= 0){ const e = env.splice(k, 1)[0]; e.coeur = true; env.unshift(e); }
      }
    }
    env.splice(30);
    return { centre: c, lieux, flaner, guide, restos: Plan.restos(guide, osm), sorties: Plan.sorties(guide, osm), cafes: Plan.cafes(osm), environs: env };
  },

  /* Vrai centre de la visite : le point de la commune est parfois loin du centre historique (Sarajevo : 6 km),
     ou au milieu d'une île. On prend le groupe le plus dense des meilleurs lieux, seulement s'il est nettement
     mieux placé que le point donné (Paris, Rome, Londres ne bougent pas). Renvoie le centre donné s'il est bon. */
  centreReel(lieux, centre, etendu){
    if(!centre || centre.lat == null) return centre;
    const pts = (lieux || []).filter(l => l.lat != null && !l.activite && l.id !== 'flaner');
    if(pts.length < 3) return centre;
    const top = pts.slice().sort((a, b) => b.rang - a.rang).slice(0, 30);
    const autour = (p, r) => top.filter(q => distKm(p.lat, p.lon, q.lat, q.lon) < r);
    let best = null, bn = -1;
    top.forEach(p => { const n = autour(p, 1.5).length; if(n > bn || (n === bn && p.rang > best.rang)){ bn = n; best = p; } });
    const g = autour(best, 1.5);
    const c = { lat: g.reduce((s, p) => s + p.lat, 0) / g.length, lon: g.reduce((s, p) => s + p.lon, 0) / g.length };
    /* Densité comparée dans un rayon de marche (1,5 km) : à Cuzco, la place d'Armes est à 2 km du point de la ville. */
    const compte = x => pts.filter(q => distKm(x.lat, x.lon, q.lat, q.lon) < 1.5).length;
    const nNew = compte(c), nOld = compte(centre);
    const d = distKm(c.lat, c.lon, centre.lat, centre.lon);
    const avecGuide = pts.some(p => p.src === 'guide');
    /* Point vide : on va au cœur. Pour une région ou une île (etendu : les lieux ont été cherchés autour de sa ville
       d'appui), à n'importe quelle distance ; pour une ville, à 7 km au plus (3 km sans guide) : au-delà, c'est une
       autre ville (Castellammare n'est pas Positano). */
    if(nOld <= 1 && nNew >= 3 && d > 1.2 && (etendu || d <= (avecGuide ? 7 : 3))) return Object.assign({}, centre, c, { recentre: true });
    /* Sinon, le cœur doit contenir un lieu situé par le guide (sans guide, le point de la ville est gardé). */
    if(d > 7 || !avecGuide || !g.some(p => p.src === 'guide')) return centre;
    if(d > 1.2 && nNew >= nOld * 1.5 && nNew >= 6)
      return Object.assign({}, centre, c, { recentre: true });
    return centre;
  },

  /* ---------- Saison ---------- */
  /* Note du mois sur 10 : douceur, peu de pluie. */
  noteMois(m){
    if(!m) return 0;
    const t = m.tx;
    let n = 10;
    if(t < 22) n -= (22 - t) * 0.42; else if(t > 28) n -= (t - 28) * 0.55;
    n -= Math.max(0, m.jp - 3) * 0.32;
    return Math.max(0, Math.min(10, Math.round(n * 10) / 10));
  },
  meilleursMois(cl){
    if(!cl) return [];
    const n = cl.map((m, i) => [i, Plan.noteMois(m)]);
    const max = Math.max(...n.map(x => x[1]));
    return n.filter(x => x[1] >= max - 1).map(x => x[0]);
  },

  /* ---------- Météo ---------- */
  METEO: {
    0: ['Grand soleil', '☀️'], 1: ['Plutôt ensoleillé', '🌤️'], 2: ['Éclaircies', '⛅'], 3: ['Couvert', '☁️'],
    45: ['Brouillard', '🌫️'], 48: ['Brouillard givrant', '🌫️'],
    51: ['Bruine légère', '🌦️'], 53: ['Bruine', '🌦️'], 55: ['Forte bruine', '🌧️'], 56: ['Bruine verglaçante', '🌧️'], 57: ['Bruine verglaçante', '🌧️'],
    61: ['Petite pluie', '🌦️'], 63: ['Pluie', '🌧️'], 65: ['Forte pluie', '🌧️'], 66: ['Pluie verglaçante', '🌧️'], 67: ['Pluie verglaçante', '🌧️'],
    71: ['Un peu de neige', '🌨️'], 73: ['Neige', '🌨️'], 75: ['Forte neige', '❄️'], 77: ['Grésil', '🌨️'],
    80: ['Averses', '🌦️'], 81: ['Averses', '🌧️'], 82: ['Grosses averses', '⛈️'], 85: ['Averses de neige', '🌨️'], 86: ['Averses de neige', '❄️'],
    95: ['Orages', '⛈️'], 96: ['Orages et grêle', '⛈️'], 99: ['Orages et grêle', '⛈️']
  },
  meteo(code){ return Plan.METEO[code] || ['—', '🌡️']; },

  conseilsMeteo(m){
    const c = [];
    if(!m) return c;
    if(m.tx >= 30) c.push(['🥵', 'Très chaud l\'après-midi : visites tôt le matin, sieste ou musée à midi.']);
    else if(m.tx >= 25) c.push(['😎', 'Chaud et ensoleillé : chapeau, crème solaire et une gourde.']);
    else if(m.tx >= 18) c.push(['🙂', 'Températures idéales pour marcher toute la journée.']);
    else if(m.tx >= 10) c.push(['🧥', 'Frais : une veste chaude, surtout le soir.']);
    else c.push(['🥶', 'Froid : manteau, bonnet et gants. Prévoir des pauses au chaud.']);
    if(m.jp >= 12) c.push(['☔', 'Pluie fréquente (' + m.jp + ' jours sur le mois) : parapluie et plan B au sec chaque jour.']);
    else if(m.jp >= 7) c.push(['🌂', 'Quelques averses possibles : un petit parapluie dans le sac.']);
    else c.push(['🌞', 'Il pleut rarement à cette période.']);
    if(m.tx - m.tn >= 11) c.push(['🌡️', 'Grosse différence entre le jour et la nuit : pensez aux couches.']);
    return c;
  },

  /* ---------- Valise ---------- */
  valise(o){
    const { jours, mois, cc, profil = {} } = o;
    const p = PAYS[cc] || {};
    const L = [];
    const add = (cat, t) => L.push({ cat, t });
    const nuits = Math.max(0, jours - 1);
    if(cc !== 'FR' && !['RE','GP','MQ'].includes(cc)) add('Papiers', p.cni ? 'Carte d\'identité ou passeport' : 'Passeport (valide au moins 6 mois)');
    else add('Papiers', 'Carte d\'identité');
    if(p.note && /ETA|ESTA|AVE/.test(p.note)) add('Papiers', 'Autorisation de voyage (' + (p.note.match(/ETA|ESTA|AVE/) || [''])[0] + ') faite en ligne');
    add('Papiers', 'Carte bancaire (et une deuxième en secours)');
    if(p.cur && p.cur !== 'EUR') add('Papiers', 'Un peu d\'argent local (' + p.cur + ')');
    if(!['FR','RE','GP','MQ','PF','NC'].includes(cc)) add('Papiers', PAYS[cc] && ['BE','CH','LU','DE','AT','NL','IT','ES','PT','GB','IE','GR','HR','CZ','PL','HU','DK','SE','NO','FI','IS','EE','LV','LT','MT','CY','RO','BG','SI','SK'].includes(cc) ? 'Carte européenne d\'assurance maladie' : 'Assurance voyage');
    add('Papiers', 'Billets et réservations');
    add('Tech', 'Téléphone et chargeur');
    add('Tech', 'Batterie externe');
    if(p.pl && !/\b[CEF]\b/.test(p.pl)) add('Tech', 'Adaptateur de prise (type ' + p.pl + ')');
    else if(p.pl && /\bJ\b|\bG\b|\bI\b/.test(p.pl) && !/\bE\b|\bF\b/.test(p.pl)) add('Tech', 'Adaptateur de prise (type ' + p.pl + ')');
    add('Tech', 'Écouteurs');
    const n = Math.min(7, Math.max(1, nuits + (jours > 1 ? 1 : 0)));
    if(jours > 1){
      add('Vêtements', n + ' tenue' + (n > 1 ? 's' : '') + ' (hauts et sous-vêtements)');
      add('Vêtements', 'Pyjama');
      if(jours > 7) add('Vêtements', 'De quoi faire une lessive (ou une laverie sur place)');
    }
    add('Vêtements', 'Chaussures confortables pour marcher');
    const cl = o.climat && mois != null ? o.climat[mois] : null;
    if(cl){
      if(cl.tn < 4) { add('Vêtements', 'Manteau chaud'); add('Vêtements', 'Bonnet, écharpe et gants'); }
      else if(cl.tn < 12) add('Vêtements', 'Veste ou pull chaud pour le soir');
      if(cl.tx > 24){ add('Vêtements', 'Lunettes de soleil et chapeau'); add('Toilette', 'Crème solaire'); }
      if(cl.tx > 22 && /plage|mer|île|cote|côte/i.test(o.dest || '') || (profil.envies || []).includes('plage')) add('Vêtements', 'Maillot de bain et serviette');
      if(cl.jp >= 7) add('Vêtements', 'Parapluie pliant ou coupe-vent');
    }
    if(['IT','GR','TR','MA','TH','VN','ID','IN','EG','AE','KH','LK'].includes(cc)) add('Vêtements', 'Un foulard ou une tenue couvrante (visites des lieux religieux)');
    if(jours > 1){ add('Toilette', 'Brosse à dents et dentifrice'); add('Toilette', 'Gel douche et shampoing (format voyage)'); add('Toilette', 'Déodorant'); }
    add('Toilette', 'Médicaments personnels');
    add('Toilette', 'Petite trousse de secours (pansements, antidouleur)');
    if(!p.eau && p.n) add('Toilette', 'Gourde filtrante ou eau en bouteille');
    add('Sac du jour', 'Petit sac à dos');
    add('Sac du jour', 'Gourde');
    if(profil.avec === 'famille'){ add('Sac du jour', 'Goûters et lingettes'); add('Sac du jour', 'Jeu ou livre pour les trajets'); }
    if(jours >= 3) add('Sac du jour', 'Sac pliable pour les achats');
    return L;
  },

  /* ---------- Fuseau ---------- */
  heureLocale(tz){
    try { return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(new Date()); } catch(e){ return ''; }
  },
  decalage(tz){
    try {
      const now = new Date();
      const f = z => { const p = new Intl.DateTimeFormat('en-GB', { timeZone: z, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(now); const g = t => +p.find(x => x.type === t).value; return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute')); };
      return Math.round((f(tz) - f('Europe/Paris')) / 36e5 * 2) / 2;
    } catch(e){ return 0; }
  }
};
