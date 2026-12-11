/* Escale — données fixes : pays, phrases utiles, idées de destinations.
   Les infos pratiques sont des repères généraux : l'appli le rappelle à l'écran. */
'use strict';

/* Pays : n = nom, cur = devise, sym = symbole, lg = guide de phrases, pl = prises, v = tension,
   dr = côté de conduite (d/g), sos = numéros d'urgence, tip = pourboire, eau = eau du robinet,
   cni = carte d'identité française suffisante (sinon passeport). */
const PAYS = {
  FR:{n:'France',cur:'EUR',sym:'€',lg:'fr',pl:'C, E',v:230,dr:'d',sos:[['112','Urgences'],['15','SAMU'],['17','Police'],['18','Pompiers']],tip:'Service compris. On laisse quelques pièces si on est content.',eau:1,cni:1},
  BE:{n:'Belgique',cur:'EUR',sym:'€',lg:'fr',pl:'C, E',v:230,dr:'d',sos:[['112','Urgences'],['101','Police']],tip:'Service compris, arrondir est apprécié.',eau:1,cni:1},
  CH:{n:'Suisse',cur:'CHF',sym:'CHF',lg:'de',pl:'C, J',v:230,dr:'d',sos:[['112','Urgences'],['117','Police'],['144','Ambulance']],tip:'Service compris, on arrondit.',eau:1,cni:1,note:'Prises suisses (J) : un adaptateur est conseillé, les prises françaises rondes et fines (C) rentrent.'},
  LU:{n:'Luxembourg',cur:'EUR',sym:'€',lg:'fr',pl:'C, F',v:230,dr:'d',sos:[['112','Urgences'],['113','Police']],tip:'Service compris.',eau:1,cni:1},
  MC:{n:'Monaco',cur:'EUR',sym:'€',lg:'fr',pl:'C, E, F',v:230,dr:'d',sos:[['112','Urgences'],['17','Police']],tip:'Service compris.',eau:1,cni:1},
  DE:{n:'Allemagne',cur:'EUR',sym:'€',lg:'de',pl:'C, F',v:230,dr:'d',sos:[['112','Urgences'],['110','Police']],tip:'On arrondit ou on laisse 5 à 10 %, en le disant au serveur en payant.',eau:1,cni:1},
  AT:{n:'Autriche',cur:'EUR',sym:'€',lg:'de',pl:'C, F',v:230,dr:'d',sos:[['112','Urgences'],['133','Police'],['144','Ambulance']],tip:'Environ 5 à 10 %, en arrondissant au moment de payer.',eau:1,cni:1},
  NL:{n:'Pays-Bas',cur:'EUR',sym:'€',lg:'nl',pl:'C, F',v:230,dr:'d',sos:[['112','Urgences']],tip:'Service compris, arrondir est apprécié.',eau:1,cni:1},
  IT:{n:'Italie',cur:'EUR',sym:'€',lg:'it',pl:'C, F, L',v:230,dr:'d',sos:[['112','Urgences']],tip:'Pas obligatoire. Le « coperto » (couvert) est souvent ajouté à l\'addition.',eau:1,cni:1},
  ES:{n:'Espagne',cur:'EUR',sym:'€',lg:'es',pl:'C, F',v:230,dr:'d',sos:[['112','Urgences']],tip:'Pas obligatoire, on laisse la monnaie ou 5 à 10 %.',eau:1,cni:1},
  PT:{n:'Portugal',cur:'EUR',sym:'€',lg:'pt',pl:'C, F',v:230,dr:'d',sos:[['112','Urgences']],tip:'Pas obligatoire, 5 à 10 % si le service est bon. Le pain et les olives servis d\'office sont payants.',eau:1,cni:1},
  GB:{n:'Royaume-Uni',cur:'GBP',sym:'£',lg:'en',pl:'G',v:230,dr:'g',sos:[['999','Urgences'],['112','Urgences']],tip:'10 à 12,5 %, souvent déjà ajouté (« service charge »). Pas de pourboire au pub.',eau:1,cni:0,note:'Passeport obligatoire, plus une autorisation de voyage électronique (ETA) à demander en ligne avant le départ.'},
  IE:{n:'Irlande',cur:'EUR',sym:'€',lg:'en',pl:'G',v:230,dr:'g',sos:[['112','Urgences'],['999','Urgences']],tip:'10 % au restaurant, rien au pub.',eau:1,cni:1},
  GR:{n:'Grèce',cur:'EUR',sym:'€',lg:'el',pl:'C, F',v:230,dr:'d',sos:[['112','Urgences']],tip:'On laisse 5 à 10 % ou on arrondit.',eau:1,cni:1,eauNote:'Sur certaines îles, on préfère l\'eau en bouteille.'},
  HR:{n:'Croatie',cur:'EUR',sym:'€',lg:'hr',pl:'C, F',v:230,dr:'d',sos:[['112','Urgences']],tip:'Environ 10 % au restaurant.',eau:1,cni:1},
  CZ:{n:'Tchéquie',cur:'CZK',sym:'Kč',lg:'cs',pl:'C, E',v:230,dr:'d',sos:[['112','Urgences']],tip:'Environ 10 %, en le disant au serveur en payant.',eau:1,cni:1},
  PL:{n:'Pologne',cur:'PLN',sym:'zł',lg:'pl',pl:'C, E',v:230,dr:'d',sos:[['112','Urgences']],tip:'Environ 10 %. Attention : dire « merci » en rendant l\'addition veut dire « gardez la monnaie ».',eau:1,cni:1},
  HU:{n:'Hongrie',cur:'HUF',sym:'Ft',lg:'hu',pl:'C, F',v:230,dr:'d',sos:[['112','Urgences']],tip:'10 à 15 %, sauf si le service est déjà ajouté.',eau:1,cni:1},
  SK:{n:'Slovaquie',cur:'EUR',sym:'€',lg:'cs',pl:'C, E',v:230,dr:'d',sos:[['112','Urgences']],tip:'On arrondit ou 5 à 10 %.',eau:1,cni:1},
  SI:{n:'Slovénie',cur:'EUR',sym:'€',lg:'sl',pl:'C, F',v:230,dr:'d',sos:[['112','Urgences']],tip:'On arrondit ou 5 à 10 %.',eau:1,cni:1},
  DK:{n:'Danemark',cur:'DKK',sym:'kr',lg:'da',pl:'C, E, F, K',v:230,dr:'d',sos:[['112','Urgences']],tip:'Service compris.',eau:1,cni:1},
  SE:{n:'Suède',cur:'SEK',sym:'kr',lg:'sv',pl:'C, F',v:230,dr:'d',sos:[['112','Urgences']],tip:'Service compris, on arrondit. La carte bancaire passe partout.',eau:1,cni:1},
  NO:{n:'Norvège',cur:'NOK',sym:'kr',lg:'no',pl:'C, F',v:230,dr:'d',sos:[['112','Police'],['113','Ambulance']],tip:'Service compris.',eau:1,cni:1},
  FI:{n:'Finlande',cur:'EUR',sym:'€',lg:'en',pl:'C, F',v:230,dr:'d',sos:[['112','Urgences']],tip:'Service compris.',eau:1,cni:1,lgNote:'L\'anglais est parlé presque partout.'},
  IS:{n:'Islande',cur:'ISK',sym:'kr',lg:'en',pl:'C, F',v:230,dr:'d',sos:[['112','Urgences']],tip:'Service compris.',eau:1,cni:1,lgNote:'L\'anglais est parlé presque partout.'},
  EE:{n:'Estonie',cur:'EUR',sym:'€',lg:'en',pl:'C, F',v:230,dr:'d',sos:[['112','Urgences']],tip:'Environ 10 %.',eau:1,cni:1},
  LV:{n:'Lettonie',cur:'EUR',sym:'€',lg:'en',pl:'C, F',v:230,dr:'d',sos:[['112','Urgences']],tip:'Environ 10 %.',eau:1,cni:1},
  LT:{n:'Lituanie',cur:'EUR',sym:'€',lg:'en',pl:'C, F',v:230,dr:'d',sos:[['112','Urgences']],tip:'Environ 10 %.',eau:1,cni:1},
  MT:{n:'Malte',cur:'EUR',sym:'€',lg:'en',pl:'G',v:230,dr:'g',sos:[['112','Urgences']],tip:'5 à 10 %.',eau:0,cni:1,lgNote:'L\'anglais est une langue officielle.'},
  CY:{n:'Chypre',cur:'EUR',sym:'€',lg:'el',pl:'G',v:230,dr:'g',sos:[['112','Urgences']],tip:'10 %, souvent déjà ajouté.',eau:1,cni:1},
  RO:{n:'Roumanie',cur:'RON',sym:'lei',lg:'ro',pl:'C, F',v:230,dr:'d',sos:[['112','Urgences']],tip:'Environ 10 %.',eau:0,cni:1},
  BG:{n:'Bulgarie',cur:'EUR',sym:'€',lg:'bg',pl:'C, F',v:230,dr:'d',sos:[['112','Urgences']],tip:'Environ 10 %.',eau:1,cni:1},
  ME:{n:'Monténégro',cur:'EUR',sym:'€',lg:'hr',pl:'C, F',v:230,dr:'d',sos:[['112','Urgences']],tip:'Environ 10 %.',eau:1,cni:1},
  AL:{n:'Albanie',cur:'ALL',sym:'L',lg:'en',pl:'C, F',v:230,dr:'d',sos:[['129','Police'],['127','Ambulance']],tip:'On arrondit ou 10 %.',eau:0,cni:1},
  TR:{n:'Turquie',cur:'TRY',sym:'₺',lg:'tr',pl:'C, F',v:230,dr:'d',sos:[['112','Urgences']],tip:'5 à 10 % au restaurant.',eau:0,cni:1},
  GE:{n:'Géorgie',cur:'GEL',sym:'₾',lg:'en',pl:'C, F',v:220,dr:'d',sos:[['112','Urgences']],tip:'Souvent 10 % déjà ajoutés.',eau:0,cni:0},
  MA:{n:'Maroc',cur:'MAD',sym:'DH',lg:'ma',pl:'C, E',v:220,dr:'d',sos:[['19','Police'],['15','Secours'],['177','Gendarmerie']],tip:'Environ 10 % au restaurant, quelques dirhams pour les petits services.',eau:0,cni:0,lgNote:'Le français est très parlé.'},
  TN:{n:'Tunisie',cur:'TND',sym:'DT',lg:'ar',pl:'C, E',v:230,dr:'d',sos:[['197','Police'],['190','SAMU']],tip:'Environ 10 %.',eau:0,cni:0,lgNote:'Le français est très parlé.'},
  EG:{n:'Égypte',cur:'EGP',sym:'£E',lg:'ar',pl:'C, F',v:220,dr:'d',sos:[['122','Police'],['123','Ambulance'],['126','Police touristique']],tip:'Le « bakchich » est partout : prévoir des petits billets.',eau:0,cni:0},
  SN:{n:'Sénégal',cur:'XOF',sym:'F CFA',lg:'fr',pl:'C, D, E, K',v:230,dr:'d',sos:[['17','Police'],['18','Pompiers']],tip:'Pas obligatoire, apprécié.',eau:0,cni:0},
  US:{n:'États-Unis',cur:'USD',sym:'$',lg:'en',pl:'A, B',v:120,dr:'d',sos:[['911','Urgences']],tip:'Obligatoire dans les faits : 18 à 20 % au restaurant. Les prix affichés sont hors taxes.',eau:1,cni:0,note:'Passeport + autorisation ESTA à demander en ligne avant le départ.'},
  CA:{n:'Canada',cur:'CAD',sym:'$',lg:'en',pl:'A, B',v:120,dr:'d',sos:[['911','Urgences']],tip:'15 à 20 % au restaurant. Les prix affichés sont hors taxes.',eau:1,cni:0,note:'Passeport + AVE (autorisation de voyage électronique) à demander en ligne.',lgNote:'Au Québec, on parle français !'},
  MX:{n:'Mexique',cur:'MXN',sym:'$',lg:'es',pl:'A, B',v:127,dr:'d',sos:[['911','Urgences']],tip:'10 à 15 %.',eau:0,cni:0},
  CU:{n:'Cuba',cur:'CUP',sym:'$',lg:'es',pl:'A, B, C',v:110,dr:'d',sos:[['106','Police'],['104','Ambulance']],tip:'10 %, très apprécié.',eau:0,cni:0},
  BR:{n:'Brésil',cur:'BRL',sym:'R$',lg:'br',pl:'C, N',v:220,dr:'d',sos:[['190','Police'],['192','SAMU'],['193','Pompiers']],tip:'10 %, souvent déjà ajoutés.',eau:0,cni:0,note:'La tension change selon les villes (127 ou 220 V).'},
  AR:{n:'Argentine',cur:'ARS',sym:'$',lg:'es',pl:'C, I',v:220,dr:'d',sos:[['911','Police'],['107','Ambulance']],tip:'10 %.',eau:1,cni:0},
  PE:{n:'Pérou',cur:'PEN',sym:'S/',lg:'es',pl:'A, C',v:220,dr:'d',sos:[['105','Police'],['116','Pompiers']],tip:'10 %.',eau:0,cni:0},
  CL:{n:'Chili',cur:'CLP',sym:'$',lg:'es',pl:'C, L',v:220,dr:'d',sos:[['133','Police'],['131','Ambulance']],tip:'10 %, souvent proposé sur l\'addition.',eau:1,cni:0},
  JP:{n:'Japon',cur:'JPY',sym:'¥',lg:'ja',pl:'A, B',v:100,dr:'g',sos:[['110','Police'],['119','Ambulance, pompiers']],tip:'Pas de pourboire : ça peut même gêner.',eau:1,cni:0},
  CN:{n:'Chine',cur:'CNY',sym:'¥',lg:'zh',pl:'A, C, I',v:220,dr:'d',sos:[['110','Police'],['120','Ambulance']],tip:'Pas d\'usage de pourboire.',eau:0,cni:0,note:'Beaucoup d\'applis et sites occidentaux sont bloqués : prévoir une solution avant de partir.'},
  KR:{n:'Corée du Sud',cur:'KRW',sym:'₩',lg:'ko',pl:'C, F',v:220,dr:'d',sos:[['112','Police'],['119','Secours']],tip:'Pas de pourboire.',eau:1,cni:0},
  TH:{n:'Thaïlande',cur:'THB',sym:'฿',lg:'th',pl:'A, B, C, O',v:220,dr:'g',sos:[['191','Police'],['1155','Police touristique'],['1669','Ambulance']],tip:'On laisse la petite monnaie, 20 à 50 bahts au massage.',eau:0,cni:0},
  VN:{n:'Vietnam',cur:'VND',sym:'₫',lg:'vi',pl:'A, C',v:220,dr:'d',sos:[['113','Police'],['115','Ambulance']],tip:'Pas obligatoire, apprécié.',eau:0,cni:0},
  KH:{n:'Cambodge',cur:'USD',sym:'$',lg:'en',pl:'A, C, G',v:230,dr:'d',sos:[['117','Police'],['119','Ambulance']],tip:'Apprécié, 1 à 2 $.',eau:0,cni:0},
  ID:{n:'Indonésie',cur:'IDR',sym:'Rp',lg:'id',pl:'C, F',v:230,dr:'g',sos:[['110','Police'],['118','Ambulance']],tip:'5 à 10 %, souvent déjà ajoutés.',eau:0,cni:0},
  SG:{n:'Singapour',cur:'SGD',sym:'$',lg:'en',pl:'G',v:230,dr:'g',sos:[['999','Police'],['995','Ambulance']],tip:'Service de 10 % déjà ajouté.',eau:1,cni:0},
  MY:{n:'Malaisie',cur:'MYR',sym:'RM',lg:'id',pl:'G',v:240,dr:'g',sos:[['999','Urgences']],tip:'Service souvent ajouté.',eau:0,cni:0},
  PH:{n:'Philippines',cur:'PHP',sym:'₱',lg:'en',pl:'A, B, C',v:220,dr:'d',sos:[['911','Urgences']],tip:'10 % si non compris.',eau:0,cni:0},
  IN:{n:'Inde',cur:'INR',sym:'₹',lg:'hi',pl:'C, D, M',v:230,dr:'g',sos:[['112','Urgences']],tip:'Environ 10 %.',eau:0,cni:0},
  LK:{n:'Sri Lanka',cur:'LKR',sym:'Rs',lg:'en',pl:'D, G, M',v:230,dr:'g',sos:[['119','Police'],['110','Ambulance']],tip:'10 %, souvent déjà ajoutés.',eau:0,cni:0},
  AE:{n:'Émirats arabes unis',cur:'AED',sym:'AED',lg:'ar',pl:'G',v:230,dr:'d',sos:[['999','Police'],['998','Ambulance']],tip:'10 à 15 % si non compris.',eau:1,cni:0},
  IL:{n:'Israël',cur:'ILS',sym:'₪',lg:'he',pl:'C, H',v:230,dr:'d',sos:[['100','Police'],['101','Ambulance']],tip:'12 à 15 %.',eau:1,cni:0},
  JO:{n:'Jordanie',cur:'JOD',sym:'JD',lg:'ar',pl:'C, D, F, G, J',v:230,dr:'d',sos:[['911','Urgences']],tip:'10 %.',eau:0,cni:0},
  AU:{n:'Australie',cur:'AUD',sym:'$',lg:'en',pl:'I',v:230,dr:'g',sos:[['000','Urgences']],tip:'Pas obligatoire.',eau:1,cni:0},
  NZ:{n:'Nouvelle-Zélande',cur:'NZD',sym:'$',lg:'en',pl:'I',v:230,dr:'g',sos:[['111','Urgences']],tip:'Pas obligatoire.',eau:1,cni:0},
  ZA:{n:'Afrique du Sud',cur:'ZAR',sym:'R',lg:'en',pl:'C, M, N',v:230,dr:'g',sos:[['10111','Police'],['10177','Ambulance']],tip:'10 à 15 %.',eau:1,cni:0},
  MU:{n:'Maurice',cur:'MUR',sym:'Rs',lg:'fr',pl:'C, G',v:230,dr:'g',sos:[['999','Police'],['114','SAMU']],tip:'10 %.',eau:0,cni:0,lgNote:'Français, anglais et créole.'},
  RE:{n:'La Réunion',cur:'EUR',sym:'€',lg:'fr',pl:'C, E',v:230,dr:'d',sos:[['112','Urgences'],['15','SAMU']],tip:'Service compris.',eau:1,cni:1},
  GP:{n:'Guadeloupe',cur:'EUR',sym:'€',lg:'fr',pl:'C, E',v:230,dr:'d',sos:[['112','Urgences'],['15','SAMU']],tip:'Service compris.',eau:1,cni:1},
  MQ:{n:'Martinique',cur:'EUR',sym:'€',lg:'fr',pl:'C, E',v:230,dr:'d',sos:[['112','Urgences'],['15','SAMU']],tip:'Service compris.',eau:1,cni:1},
  PF:{n:'Polynésie française',cur:'XPF',sym:'F',lg:'fr',pl:'A, B, C, E',v:220,dr:'d',sos:[['17','Police'],['15','SAMU']],tip:'Pas d\'usage de pourboire.',eau:0,cni:1},
  NC:{n:'Nouvelle-Calédonie',cur:'XPF',sym:'F',lg:'fr',pl:'C, E',v:220,dr:'d',sos:[['17','Police'],['15','SAMU']],tip:'Pas d\'usage de pourboire.',eau:1,cni:1}
};

/* Taux fixes connus (ne bougent pas) quand aucun service ne les donne. */
const TAUX_FIXES = { XOF: 655.957, XPF: 119.33 };

/* Phrases utiles. [français, langue locale, prononciation] */
const PHRASES_FR = ['Bonjour','Merci','S\'il vous plaît','Pardon','Oui','Non','L\'addition, s\'il vous plaît','Combien ça coûte ?','Où sont les toilettes ?','Au revoir','Santé !'];
const LANGUES = {
  fr:{n:'Français',tts:'fr-FR',p:null},
  en:{n:'Anglais',tts:'en-GB',p:[['Hello','Hèlo'],['Thank you','Sank you'],['Please','Pliiz'],['Excuse me','Ex-kiouz mi'],['Yes','Yès'],['No','Nô'],['The bill, please','Ze bil, pliiz'],['How much is it?','Haou meutch iz it ?'],['Where are the toilets?','Ouère ar ze toï-lets ?'],['Goodbye','Goud-baï'],['Cheers!','Tchiirz !']]},
  es:{n:'Espagnol',tts:'es-ES',p:[['Hola','Ola'],['Gracias','Grassiass'],['Por favor','Por fabor'],['Perdón','Pèrdonn'],['Sí','Si'],['No','No'],['La cuenta, por favor','La couennta, por fabor'],['¿Cuánto cuesta?','Couannto couessta ?'],['¿Dónde está el baño?','Donndé ésta el bagno ?'],['Adiós','Adioss'],['¡Salud!','Saloud !']]},
  it:{n:'Italien',tts:'it-IT',p:[['Buongiorno','Bouonn-djorno'],['Grazie','Grats-yé'],['Per favore','Pèr favoré'],['Mi scusi','Mi scouzi'],['Sì','Si'],['No','No'],['Il conto, per favore','Il konnto, pèr favoré'],['Quanto costa?','Kouannto kosta ?'],['Dov\'è il bagno?','Dové il bagno ?'],['Arrivederci','Arrivédèrtchi'],['Cin cin!','Tchinn tchinn !']]},
  de:{n:'Allemand',tts:'de-DE',p:[['Guten Tag','Gouteun tak'],['Danke','Dannké'],['Bitte','Bité'],['Entschuldigung','Ènt-choul-di-goung'],['Ja','Ya'],['Nein','Naïn'],['Die Rechnung, bitte','Di rèch-noung, bité'],['Wie viel kostet das?','Vi fil kostet dass ?'],['Wo ist die Toilette?','Vo ist di toalèteu ?'],['Auf Wiedersehen','Aouf vidérzéeun'],['Prost!','Prosst !']]},
  pt:{n:'Portugais',tts:'pt-PT',p:[['Olá / Bom dia','Ola / Bon dia'],['Obrigado (obrigada)','Obrigadou'],['Por favor','Pour favor'],['Desculpe','Dechkoulp'],['Sim','Sing'],['Não','Naon'],['A conta, por favor','A konnta, pour favor'],['Quanto custa?','Kouanntou kouchta ?'],['Onde é a casa de banho?','Onnde è a kaza dé bagnou ?'],['Adeus','Adéouch'],['Saúde!','Sa-oudé !']]},
  br:{n:'Portugais (Brésil)',tts:'pt-BR',p:[['Olá / Oi','Ola / Oï'],['Obrigado (obrigada)','Obrigadou'],['Por favor','Pour favor'],['Desculpe','Dés-koulpi'],['Sim','Sing'],['Não','Naon'],['A conta, por favor','A konnta, pour favor'],['Quanto custa?','Kouanntou kousta ?'],['Onde fica o banheiro?','Onndji fika ou bagnéirou ?'],['Tchau','Tchaou'],['Saúde!','Sa-oudji !']]},
  nl:{n:'Néerlandais',tts:'nl-NL',p:[['Hallo','Halo'],['Dank u wel','Dank u vèl'],['Alstublieft','Als-tu-blift'],['Pardon','Pardonn'],['Ja','Ya'],['Nee','Né'],['De rekening, alstublieft','De rékening, als-tu-blift'],['Hoeveel kost het?','Hou-vél kost het ?'],['Waar is het toilet?','Var is het toilèt ?'],['Tot ziens','Tot zinns'],['Proost!','Prôst !']]},
  el:{n:'Grec',tts:'el-GR',p:[['Γεια σας','Yassas'],['Ευχαριστώ','Èfkharistó'],['Παρακαλώ','Parakaló'],['Συγγνώμη','Sig-nómi'],['Ναι','Nè'],['Όχι','Óhi'],['Τον λογαριασμό, παρακαλώ','Tonn logariasmó, parakaló'],['Πόσο κάνει;','Póso kanni ?'],['Πού είναι η τουαλέτα;','Pou iné i toualèta ?'],['Αντίο','Anndío'],['Γεια μας!','Yamas !']]},
  hr:{n:'Croate',tts:'hr-HR',p:[['Dobar dan','Dobar dann'],['Hvala','Hvala'],['Molim','Molim'],['Oprostite','Oprostité'],['Da','Da'],['Ne','Né'],['Račun, molim','Ratchoun, molim'],['Koliko košta?','Koliko kochta ?'],['Gdje je WC?','Gdyé yé vé-tsé ?'],['Doviđenja','Dovidjénia'],['Živjeli!','Jivyéli !']]},
  sl:{n:'Slovène',tts:'sl-SI',p:[['Dober dan','Dobèr dann'],['Hvala','Hvala'],['Prosim','Prossim'],['Oprostite','Oprostité'],['Ja','Ya'],['Ne','Né'],['Račun, prosim','Ratchoun, prossim'],['Koliko stane?','Koliko stané ?'],['Kje je stranišče?','Kyé yé stranichtché ?'],['Nasvidenje','Nasvidénié'],['Na zdravje!','Na zdravyé !']]},
  cs:{n:'Tchèque',tts:'cs-CZ',p:[['Dobrý den','Dobri dènn'],['Děkuji','Diékouyi'],['Prosím','Prossim'],['Promiňte','Promigné'],['Ano','Ano'],['Ne','Né'],['Zaplatím, prosím','Zaplatim, prossim'],['Kolik to stojí?','Kolik to stoyi ?'],['Kde je toaleta?','Gdé yé toalèta ?'],['Na shledanou','Na skhlédanó'],['Na zdraví!','Na zdravi !']]},
  pl:{n:'Polonais',tts:'pl-PL',p:[['Dzień dobry','Djègn dobry'],['Dziękuję','Djin-kou-yè'],['Proszę','Prochè'],['Przepraszam','Pchè-pra-cham'],['Tak','Tak'],['Nie','Nié'],['Poproszę rachunek','Po-pro-chè ra-khou-nèk'],['Ile to kosztuje?','Ilè to kochtouyè ?'],['Gdzie jest toaleta?','Gdjè yèst toalèta ?'],['Do widzenia','Do vidzènia'],['Na zdrowie!','Na zdrovié !']]},
  hu:{n:'Hongrois',tts:'hu-HU',p:[['Jó napot','Yo nopot'],['Köszönöm','Keu-seu-neum'],['Kérem','Kérèm'],['Elnézést','Èl-néz-ècht'],['Igen','Iguèn'],['Nem','Nèm'],['A számlát, kérem','O sam-lat, kérèm'],['Mennyibe kerül?','Mègn-ibè kèrul ?'],['Hol van a mosdó?','Hol von o mojdo ?'],['Viszontlátásra','Vi-sont-la-tach-ro'],['Egészségedre!','Èguès-chéguèdrè !']]},
  tr:{n:'Turc',tts:'tr-TR',p:[['Merhaba','Mèrhaba'],['Teşekkürler','Téché-kur-lèr'],['Lütfen','Lutfènn'],['Affedersiniz','Afè-dèr-si-niz'],['Evet','Évèt'],['Hayır','Ha-yeur'],['Hesap, lütfen','Hèssap, lutfènn'],['Ne kadar?','Né kadar ?'],['Tuvalet nerede?','Touvalèt nérédé ?'],['Hoşça kalın','Hoch-tcha kaleun'],['Şerefe!','Chéréfé !']]},
  ma:{n:'Arabe marocain (darija)',tts:'ar-MA',p:[['السلام','Salam'],['شكرا','Choukrane'],['عافاك','Afak'],['سمح ليا','Smah li'],['إيه','Iyèh'],['لا','La'],['الحساب عافاك','L\'hsab afak'],['بشحال؟','Bch-hal ?'],['فين كاين الطواليت؟','Fin kayn t-twalit ?'],['بسلامة','B\'slama'],['بالصحة!','B\'saha !']]},
  ar:{n:'Arabe',tts:'ar-EG',p:[['مرحبا','Marhaba'],['شكرا','Choukrane'],['من فضلك','Min fadlak'],['آسف','Assif'],['نعم','Naâm'],['لا','La'],['الحساب من فضلك','Al-hissab, min fadlak'],['بكم؟','Bikam ?'],['أين الحمام؟','Ayna al-hammam ?'],['مع السلامة','Maâ salama'],['صحتين!','Sahtèïn ! (bon appétit)']]},
  he:{n:'Hébreu',tts:'he-IL',p:[['שלום','Chalom'],['תודה','Toda'],['בבקשה','Bévakacha'],['סליחה','Sli-kha'],['כן','Kèn'],['לא','Lo'],['חשבון, בבקשה','Khèch-bonn, bévakacha'],['כמה זה עולה?','Kama zè olè ?'],['איפה השירותים?','Èifo ha-chérou-tim ?'],['להתראות','Lé-hit-raote'],['לחיים!','Lé-khaïm !']]},
  ja:{n:'Japonais',tts:'ja-JP',p:[['こんにちは','Konn-nitchi-wa'],['ありがとう','Arigato'],['お願いします','Onégaï-chimass'],['すみません','Soumimassèn'],['はい','Haï'],['いいえ','Ii-é'],['お会計お願いします','Okaïkéï onégaï-chimass'],['いくらですか','Ikoura dèss ka ?'],['トイレはどこですか','Toïré wa doko dèss ka ?'],['さようなら','Sayonara'],['乾杯！','Kanpaï !']]},
  zh:{n:'Chinois (mandarin)',tts:'zh-CN',p:[['你好','Ni hao'],['谢谢','Siè-siè'],['请','Tching'],['对不起','Doueï-bou-tchi'],['对','Doueï'],['不是','Bou-che'],['买单','Maï-dann'],['多少钱？','Douo-chao tchiènn ?'],['厕所在哪里？','Tseu-souo tsaï na-li ?'],['再见','Tsaï-tchiènn'],['干杯！','Gann-beï !']]},
  ko:{n:'Coréen',tts:'ko-KR',p:[['안녕하세요','Ann-yong-ha-sé-yo'],['감사합니다','Kam-sa-ham-ni-da'],['주세요','… djou-sé-yo (donnez-moi …)'],['죄송합니다','Djouè-song-ham-ni-da'],['네','Nè'],['아니요','A-ni-yo'],['계산해 주세요','Kyé-sann-hè djou-sé-yo'],['얼마예요?','Ol-ma-yé-yo ?'],['화장실 어디예요?','Hwa-djang-chil o-di-yé-yo ?'],['안녕히 계세요','Ann-yong-hi kyé-sé-yo'],['건배!','Konn-bè !']]},
  th:{n:'Thaï',tts:'th-TH',p:[['สวัสดีครับ / ค่ะ','Sa-wat-di khrap (homme) / kha (femme)'],['ขอบคุณ','Khop khoun'],['กรุณา','Ka-rou-na'],['ขอโทษ','Khor thôt'],['ใช่','Tchaï'],['ไม่','Maï'],['เช็คบิล','Tchèk binn'],['เท่าไหร่','Thao raï ?'],['ห้องน้ำอยู่ที่ไหน','Hong nam you thi naï ?'],['ลาก่อน','La kone'],['ชนแก้ว!','Tchonn kèo !']]},
  vi:{n:'Vietnamien',tts:'vi-VN',p:[['Xin chào','Sinn tchao'],['Cảm ơn','Kam eunn'],['Làm ơn','Lam eunn'],['Xin lỗi','Sinn loï'],['Vâng','Vang'],['Không','Khom'],['Tính tiền','Tinn tiènn'],['Bao nhiêu tiền?','Bao gniéou tiènn ?'],['Nhà vệ sinh ở đâu?','Gna vé sinn eu daou ?'],['Tạm biệt','Tam biét'],['Một, hai, ba, dô!','Mot, haï, ba, yo !']]},
  id:{n:'Indonésien / malais',tts:'id-ID',p:[['Halo / Selamat pagi','Halo / Sé-la-mat pa-gui'],['Terima kasih','Té-ri-ma ka-si'],['Tolong','To-long'],['Permisi','Pèr-mi-si'],['Ya','Ya'],['Tidak','Ti-dak'],['Minta bon','Minnta bonn'],['Berapa harganya?','Bé-ra-pa har-ga-gna ?'],['Di mana toilet?','Di mana toïlèt ?'],['Sampai jumpa','Sam-paï djoum-pa'],['Bersulang!','Bèr-sou-lang !']]},
  da:{n:'Danois',tts:'da-DK',p:[['Hej','Haï'],['Tak','Tak'],['Vær så venlig','Vèr so vènli'],['Undskyld','Onn-skul'],['Ja','Ya'],['Nej','Naï'],['Regningen, tak','Raï-ning-eun, tak'],['Hvad koster det?','Va kosteu dé ?'],['Hvor er toilettet?','Vor èr toalètteu ?'],['Farvel','Fa-vèl'],['Skål!','Skol !']]},
  sv:{n:'Suédois',tts:'sv-SE',p:[['Hej','Hèï'],['Tack','Tak'],['Snälla','Snèla'],['Ursäkta','Our-chèkta'],['Ja','Ya'],['Nej','Nèï'],['Notan, tack','Nou-tann, tak'],['Vad kostar det?','Va kostar dé ?'],['Var är toaletten?','Var èr toalètteun ?'],['Hej då','Hèï do'],['Skål!','Skol !']]},
  no:{n:'Norvégien',tts:'nb-NO',p:[['Hei','Haï'],['Takk','Tak'],['Vær så snill','Vèr so snil'],['Unnskyld','Unn-chul'],['Ja','Ya'],['Nei','Naï'],['Regningen, takk','Raï-ning-eun, tak'],['Hva koster det?','Va kosteur dé ?'],['Hvor er toalettet?','Vour èr toalètteu ?'],['Ha det bra','Ha dé bra'],['Skål!','Skol !']]},
  ro:{n:'Roumain',tts:'ro-RO',p:[['Bună ziua','Bouneu ziwa'],['Mulțumesc','Moul-tsou-mesk'],['Vă rog','Veu rog'],['Scuzați-mă','Skou-za-tsi meu'],['Da','Da'],['Nu','Nou'],['Nota, vă rog','Nota, veu rog'],['Cât costă?','Keut kosteu ?'],['Unde este toaleta?','Ounndé yèstè toalèta ?'],['La revedere','La révédéré'],['Noroc!','Norok !']]},
  bg:{n:'Bulgare',tts:'bg-BG',p:[['Здравейте','Zdravèïté'],['Благодаря','Blago-daria'],['Моля','Molia'],['Извинете','Izvinèté'],['Да','Da (on secoue la tête pour dire oui !)'],['Не','Nè (on hoche la tête pour dire non !)'],['Сметката, моля','Smèt-kata, molia'],['Колко струва?','Kolko strouva ?'],['Къде е тоалетната?','Keudè è toalètnata ?'],['Довиждане','Dovijdané'],['Наздраве!','Nazdravé !']]},
  hi:{n:'Hindi',tts:'hi-IN',p:[['नमस्ते','Namasté'],['धन्यवाद','Dhanya-vad'],['कृपया','Kripaya'],['माफ़ कीजिए','Maf kijié'],['हाँ','Han'],['नहीं','Nahin'],['बिल दीजिए','Bil dijié'],['कितने का है?','Kitné ka hè ?'],['शौचालय कहाँ है?','Toïlet kahan hè ?'],['फिर मिलेंगे','Phir milèngué'],['चीयर्स!','Tchiirz !']]}
};

/* Langues sans guide : l'anglais aide le plus souvent. */
function langueDuPays(cc){ const p = PAYS[cc]; return p ? p.lg : 'en'; }

/* Idées de destinations : t = titre Wikivoyage, cc = pays, d = durées conseillées (j journée, w week-end, s semaine+),
   m = meilleurs mois, tags, go = comment y aller depuis Paris (repère), pitch = l'envie en une phrase. */
const IDEES = [
  {t:'Honfleur',cc:'FR',d:'jw',m:[4,5,6,9,10],tags:['romantique','gourmand','culture'],go:'2 h 30 de route',pitch:'Le petit port qui a inspiré les impressionnistes.'},
  {t:'Étretat',cc:'FR',d:'j',m:[5,6,7,8,9],tags:['nature','romantique'],go:'2 h 45 de route',pitch:'Des falaises blanches qui tombent dans la mer.'},
  {t:'Le Mont-Saint-Michel',n:'Mont-Saint-Michel',cc:'FR',d:'jw',m:[4,5,6,9,10],tags:['culture','famille'],go:'4 h de route',pitch:'Une abbaye posée sur la mer, magique à marée haute.'},
  {t:'Saint-Malo',cc:'FR',d:'w',m:[5,6,7,8,9],tags:['plage','gourmand','famille'],go:'2 h 15 de train',pitch:'Remparts, crêpes et plages de corsaires.'},
  {t:'Colmar',cc:'FR',d:'jw',m:[5,6,9,12],tags:['romantique','gourmand','culture'],go:'2 h 20 de train',pitch:'Maisons colorées, canaux et vins d\'Alsace.'},
  {t:'Strasbourg',cc:'FR',d:'w',m:[5,6,9,12],tags:['culture','gourmand'],go:'1 h 50 de train',pitch:'La Petite France et la plus belle cathédrale de grès rose.'},
  {t:'Annecy',cc:'FR',d:'w',m:[5,6,7,8,9],tags:['nature','romantique','famille'],go:'3 h 40 de train',pitch:'Un lac turquoise au pied des montagnes.'},
  {t:'Lyon',cc:'FR',d:'w',m:[4,5,6,9,10,12],tags:['gourmand','culture','fete'],go:'2 h de train',pitch:'La capitale de la gastronomie et ses traboules secrètes.'},
  {t:'Bordeaux',cc:'FR',d:'w',m:[4,5,6,9,10],tags:['gourmand','culture'],go:'2 h 05 de train',pitch:'Façades dorées, quais et grands vins.'},
  {t:'Marseille',cc:'FR',d:'w',m:[4,5,6,9,10],tags:['plage','gourmand','nature'],go:'3 h 10 de train',pitch:'Calanques, bouillabaisse et soleil.'},
  {t:'Nice',cc:'FR',d:'ws',m:[4,5,6,9,10],tags:['plage','culture','gourmand'],go:'1 h 25 d\'avion',pitch:'La promenade des Anglais et le vieux Nice coloré.'},
  {t:'Biarritz',cc:'FR',d:'w',m:[5,6,7,8,9],tags:['plage','gourmand'],go:'4 h de train',pitch:'Surf, vagues et pintxos basques.'},
  {t:'Carcassonne',cc:'FR',d:'jw',m:[4,5,6,9,10],tags:['culture','famille'],go:'1 h d\'avion + train',pitch:'Une vraie cité fortifiée de conte de fées.'},
  {t:'Avignon',cc:'FR',d:'w',m:[4,5,6,7,9],tags:['culture','romantique'],go:'2 h 40 de train',pitch:'Le palais des Papes et la Provence autour.'},
  {t:'Arles',cc:'FR',d:'jw',m:[4,5,6,9,10],tags:['culture','romantique'],go:'3 h 50 de train',pitch:'Arènes romaines et lumière de Van Gogh.'},
  {t:'Lille',cc:'FR',d:'jw',m:[4,5,6,9,12],tags:['gourmand','fete','culture'],go:'1 h de train',pitch:'Grand-Place flamande, gaufres et estaminets.'},
  {t:'Bruges',cc:'BE',d:'jw',m:[4,5,6,9,12],tags:['romantique','gourmand'],go:'2 h 30 de train',pitch:'Canaux, chocolat et ruelles médiévales.'},
  {t:'Amsterdam',cc:'NL',d:'w',m:[4,5,6,9],tags:['culture','fete','romantique'],go:'3 h 20 de train',pitch:'Canaux, vélos et musées de légende.'},
  {t:'Londres',cc:'GB',d:'ws',m:[5,6,7,9,12],tags:['culture','fete','famille'],go:'2 h 20 de train',pitch:'Musées gratuits, marchés et pubs.'},
  {t:'Édimbourg',cc:'GB',d:'w',m:[5,6,7,8,12],tags:['culture','nature'],go:'1 h 45 d\'avion',pitch:'Un château sur un volcan et des ruelles mystérieuses.'},
  {t:'Barcelone',cc:'ES',d:'ws',m:[5,6,9,10],tags:['plage','culture','fete','gourmand'],go:'1 h 50 d\'avion',pitch:'Gaudí, tapas et plage en pleine ville.'},
  {t:'Séville',cc:'ES',d:'w',m:[3,4,5,10,11],tags:['culture','romantique','fete'],go:'2 h 15 d\'avion',pitch:'Flamenco, orangers et palais mauresques.'},
  {t:'Madrid',cc:'ES',d:'w',m:[4,5,6,9,10],tags:['culture','fete','gourmand'],go:'2 h d\'avion',pitch:'Le Prado, les tapas et des nuits sans fin.'},
  {t:'Lisbonne',cc:'PT',d:'ws',m:[4,5,6,9,10],tags:['culture','gourmand','romantique'],go:'2 h 30 d\'avion',pitch:'Tramways jaunes, azulejos et pastéis de nata.'},
  {t:'Porto',cc:'PT',d:'w',m:[4,5,6,9,10],tags:['gourmand','romantique'],go:'2 h d\'avion',pitch:'Le Douro, les caves à porto et les maisons en couleurs.'},
  {t:'Rome',cc:'IT',d:'ws',m:[4,5,6,9,10],tags:['culture','gourmand','romantique'],go:'2 h d\'avion',pitch:'Le Colisée, la dolce vita et les meilleures pâtes.'},
  {t:'Florence',cc:'IT',d:'w',m:[4,5,6,9,10],tags:['culture','romantique','gourmand'],go:'1 h 45 d\'avion',pitch:'Le berceau de la Renaissance, à chaque coin de rue.'},
  {t:'Venise',cc:'IT',d:'w',m:[4,5,6,9,10],tags:['romantique','culture'],go:'1 h 35 d\'avion',pitch:'Une ville sur l\'eau, sans une seule voiture.'},
  {t:'Naples',cc:'IT',d:'w',m:[4,5,6,9,10],tags:['gourmand','culture'],go:'2 h 10 d\'avion',pitch:'La vraie pizza, le Vésuve et Pompéi à côté.'},
  {t:'Berlin',cc:'DE',d:'w',m:[5,6,7,8,9],tags:['culture','fete'],go:'1 h 50 d\'avion',pitch:'Histoire, street art et nuits légendaires.'},
  {t:'Vienne (Autriche)',n:'Vienne',cc:'AT',d:'w',m:[4,5,6,9,12],tags:['culture','romantique','gourmand'],go:'2 h d\'avion',pitch:'Palais impériaux, valses et cafés viennois.'},
  {t:'Prague',cc:'CZ',d:'w',m:[4,5,6,9,12],tags:['culture','romantique','fete'],go:'1 h 45 d\'avion',pitch:'Une ville de conte, ponts et clochers dorés.'},
  {t:'Budapest',cc:'HU',d:'w',m:[4,5,6,9,10],tags:['culture','fete','romantique'],go:'2 h 15 d\'avion',pitch:'Bains thermaux, Danube et bars en ruines.'},
  {t:'Cracovie',cc:'PL',d:'w',m:[5,6,7,8,9,12],tags:['culture','gourmand'],go:'2 h 10 d\'avion',pitch:'Une grande place médiévale et des pierogi à tomber.'},
  {t:'Copenhague',cc:'DK',d:'w',m:[5,6,7,8],tags:['culture','gourmand','famille'],go:'1 h 55 d\'avion',pitch:'Nyhavn, vélos et l\'art du hygge.'},
  {t:'Stockholm',cc:'SE',d:'w',m:[5,6,7,8],tags:['culture','nature'],go:'2 h 30 d\'avion',pitch:'Une ville posée sur quatorze îles.'},
  {t:'Dubrovnik',cc:'HR',d:'ws',m:[5,6,9,10],tags:['plage','culture','romantique'],go:'2 h 20 d\'avion',pitch:'Remparts au-dessus d\'une mer cristalline.'},
  {t:'Athènes',cc:'GR',d:'w',m:[4,5,6,9,10],tags:['culture','gourmand'],go:'3 h 15 d\'avion',pitch:'L\'Acropole au coucher du soleil.'},
  {t:'Santorin',cc:'GR',d:'s',m:[5,6,9,10],tags:['plage','romantique'],go:'3 h 30 d\'avion',pitch:'Maisons blanches, dômes bleus et couchers de soleil.'},
  {t:'Istanbul',cc:'TR',d:'ws',m:[4,5,6,9,10],tags:['culture','gourmand'],go:'3 h 30 d\'avion',pitch:'Entre deux continents, bazars et mosquées.'},
  {t:'Marrakech',cc:'MA',d:'ws',m:[3,4,5,10,11],tags:['culture','gourmand','romantique'],go:'3 h 20 d\'avion',pitch:'Souks, riads et la place Jemaa el-Fna le soir.'},
  {t:'Reykjavik',cc:'IS',d:'s',m:[6,7,8,2,3],tags:['nature'],go:'3 h 30 d\'avion',pitch:'Geysers, cascades et aurores boréales.'},
  {t:'Madère',cc:'PT',d:'s',m:[4,5,6,7,8,9,10],tags:['nature','plage'],go:'3 h 45 d\'avion',pitch:'L\'île de l\'éternel printemps, entre falaises et levadas.'},
  {t:'New York',cc:'US',d:'s',m:[5,6,9,10,12],tags:['culture','fete','gourmand'],go:'8 h 30 d\'avion',pitch:'La ville qui ne dort jamais.'},
  {t:'Montréal',cc:'CA',d:'s',m:[6,7,8,9],tags:['culture','fete','gourmand'],go:'7 h 30 d\'avion',pitch:'L\'Amérique en français, festivals et poutine.'},
  {t:'Tokyo',cc:'JP',d:'s',m:[3,4,5,10,11],tags:['culture','gourmand','fete'],go:'14 h d\'avion',pitch:'Néons, temples et la meilleure cuisine du monde.'},
  {t:'Kyoto',cc:'JP',d:'s',m:[3,4,5,10,11],tags:['culture','romantique'],go:'Tokyo + 2 h 15 de train',pitch:'Mille temples, geishas et jardins zen.'},
  {t:'Bangkok',cc:'TH',d:'s',m:[11,12,1,2],tags:['gourmand','fete','culture'],go:'11 h 30 d\'avion',pitch:'Temples dorés et street food à chaque coin.'},
  {t:'Hanoi',n:'Hanoï',cc:'VN',d:'s',m:[10,11,12,3,4],tags:['gourmand','culture'],go:'12 h d\'avion',pitch:'Le vieux quartier, le pho et la baie d\'Halong à côté.'},
  {t:'La Réunion',cc:'RE',d:'s',m:[5,6,7,8,9,10,11],tags:['nature','plage'],go:'11 h d\'avion',pitch:'Volcans, cirques et lagons, en restant en France.'}
];
/* Position des idées : le temps de trajet est calculé depuis l'aéroport de départ choisi, pas depuis Paris. */
const POS_IDEES = {'Honfleur':[49.42,0.23],'Étretat':[49.71,0.2],'Le Mont-Saint-Michel':[48.64,-1.51],'Saint-Malo':[48.65,-2.01],'Colmar':[48.08,7.36],'Strasbourg':[48.58,7.75],'Annecy':[45.9,6.13],'Lyon':[45.76,4.84],'Bordeaux':[44.84,-0.58],'Marseille':[43.3,5.37],'Nice':[43.7,7.27],'Biarritz':[43.48,-1.56],'Carcassonne':[43.21,2.35],'Avignon':[43.95,4.81],'Arles':[43.68,4.63],'Lille':[50.63,3.06],'Bruges':[51.21,3.22],'Amsterdam':[52.37,4.9],'Londres':[51.51,-0.13],'Édimbourg':[55.95,-3.19],'Barcelone':[41.39,2.17],'Séville':[37.39,-5.98],'Madrid':[40.42,-3.7],'Lisbonne':[38.72,-9.14],'Porto':[41.15,-8.61],'Rome':[41.9,12.5],'Florence':[43.77,11.26],'Venise':[45.44,12.32],'Naples':[40.85,14.27],'Berlin':[52.52,13.4],'Vienne (Autriche)':[48.21,16.37],'Prague':[50.08,14.44],'Budapest':[47.5,19.04],'Cracovie':[50.06,19.94],'Copenhague':[55.68,12.57],'Stockholm':[59.33,18.07],'Dubrovnik':[42.65,18.09],'Athènes':[37.98,23.73],'Santorin':[36.39,25.46],'Istanbul':[41.01,28.98],'Marrakech':[31.63,-8.01],'Reykjavik':[64.15,-21.94],'Madère':[32.65,-16.91],'New York':[40.71,-74.01],'Montréal':[45.5,-73.57],'Tokyo':[35.68,139.69],'Kyoto':[35.01,135.77],'Bangkok':[13.76,100.5],'Hanoi':[21.03,105.85],'La Réunion':[-21.11,55.53]};
const ROUTE_PAYS = ['FR','BE','NL','LU','DE','CH','ES','IT','AT','PT'];
/* « ≈ 4 h 15 de route » ou « ≈ 2 h de vol » depuis l'aéroport de départ ; null si l'idée est à côté de chez soi. */
function trajetIdee(i, home){
  const p = POS_IDEES[i.t];
  if(!p || !home) return i.go;
  const d = distKm(home.lat, home.lon, p[0], p[1]);
  if(d < 40) return null;
  /* Depuis Paris, le repère vérifié à la main (souvent le train, plus rapide) vaut mieux qu'une estimation. */
  if(i.go && distKm(home.lat, home.lon, 48.857, 2.352) < 45) return i.go;
  const hm = min => { const q = Math.max(15, Math.round(min / 15) * 15), h = Math.floor(q / 60), m = q % 60; return h ? h + ' h' + (m ? ' ' + String(m).padStart(2, '0') : '') : m + ' min'; };
  if(d <= 650 && ROUTE_PAYS.includes(i.cc) && ROUTE_PAYS.includes(home.cc)) return '≈ ' + hm(d * 1.25 / 80 * 60) + ' de route';
  return '≈ ' + hm(d / 780 * 60 + 35) + ' de vol';
}

const HUMEURS = [
  ['culture','Culture','🏛️'],['gourmand','Gourmand','🍝'],['plage','Plage','🏖️'],['nature','Nature','🌿'],
  ['romantique','Romantique','💕'],['fete','Fête','🎉'],['famille','En famille','🧸']
];

const DUREES = [
  ['j','Une journée',1],['2','2 jours',2],['w','Week-end',3],['s','Une semaine',7],['p','Plus long',10]
];

const MOIS = ['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
const MOIS_C = ['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];

/* Pays où la carte d'identité française suffit (UE + espace Schengen + quelques autres). */
function cniSuffit(cc){ const p = PAYS[cc]; return p ? !!p.cni : false; }

/* Code pays → drapeau émoji. */
function drapeau(cc){
  if(!cc || cc.length !== 2) return '🌍';
  return String.fromCodePoint(...[...cc.toUpperCase()].map(c => 127397 + c.charCodeAt(0)));
}

/* Avant de partir : la liste qui sert pour tous les voyages. */
const AVANT_DEPART = [
  'Vérifier la date de validité de la carte d\'identité ou du passeport',
  'Prendre une photo des papiers importants (et les garder hors ligne)',
  'Carte européenne d\'assurance maladie (pour l\'Europe), assurance voyage sinon',
  'Prévenir sa banque si on part hors d\'Europe',
  'Télécharger la carte de la ville hors ligne (Google Maps ou autre)',
  'Imprimer ou enregistrer les billets et réservations',
  'Vérifier le forfait téléphone à l\'étranger',
  'Laisser une copie du programme à un proche'
];
