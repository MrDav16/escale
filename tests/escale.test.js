// Tests automatiques d'Escale (sans internet). Lancer : node --test tests/escale.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), vm = require('vm');

const WWW = path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'www', 'js');
function charger(faux){
  const mem = {};
  const ctx = {
    console, setTimeout, clearTimeout, Intl, Date, Math, JSON, Promise, URL, AbortController,
    fetch: faux || (() => Promise.reject(new Error('pas de réseau pendant les tests'))),
    localStorage: {
      getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); },
      removeItem: k => { delete mem[k]; }, key: i => Object.keys(mem)[i], get length(){ return Object.keys(mem).length; }
    }
  };
  vm.createContext(ctx);
  /* repas.js complète l'objet Avis (défini dans voyage.js) : une version minimale suffit ici. */
  const src0 = 1;
  const src = 'var Avis = { cle(){ return ""; }, restosPour(){ return null; } };\n' + ['data.js', 'culture.js', 'api.js', 'plan.js', 'repas.js', 'textes.js', 'programme-jour.js']
    .map(f => fs.readFileSync(path.join(WWW, f), 'utf8')).join('\n;\n') +
    '\n;globalThis.__x = { Api, Guide, Store, Plan, Repas, REPAS, Textes, ProgrammeJour, cached, norm, distKm, typeLieu, photoOk, fichierPhoto, cuisineFr, distTxt, trajetIdee, IDEES, mem: localStorage };';
  vm.runInContext(src, ctx, { filename: 'escale.js' });
  return ctx.__x;
}
const X = charger();

/* Un petit guide Wikivoyage inventé : 14 lieux autour d'un centre. */
const CENTRE = { lat: 40.85, lon: 14.25 };
function guideFactice(){
  const noms = ['Cathédrale', 'Musée national', 'Château neuf', 'Palais royal', 'Galerie Umberto', 'Place du Plébiscite', 'Chapelle Sansevero',
    'Église Santa Chiara', 'Belvédère Saint-Martin', 'Jardin botanique', 'Marché de la Pignasecca', 'Théâtre San Carlo', 'Catacombes', 'Villa communale'];
  const lignes = noms.map((n, i) => `* {{voir | nom=${n} | lat=${(CENTRE.lat + (i % 5) * 0.003).toFixed(4)} | long=${(CENTRE.lon + Math.floor(i / 5) * 0.004).toFixed(4)} | description=Un très beau lieu numéro ${i + 1}. | prix=${i % 3 ? '10 €' : 'gratuit'} }}`);
  const wt = `Naples est une grande ville.\n\n== Voir ==\n${lignes.join('\n')}\n\n== Manger ==\n* {{manger | nom=Pizzeria Da Test | lat=40.851 | long=14.251 | description=Pizza napolitaine au feu de bois. | prix=10 € }}\n`;
  return X.Guide.parse(wt);
}

test('norm et distKm', () => {
  assert.equal(X.norm('Île-de-Ré  Saint-Martin'), 'ile de re saint martin');
  const d = X.distKm(48.8566, 2.3522, 45.764, 4.8357); // Paris → Lyon
  assert.ok(d > 380 && d < 400, 'Paris-Lyon ≈ 392 km, obtenu ' + d);
});

test('type de lieu : île, ville sur une île, capitale, village', () => {
  assert.equal(X.typeLieu({ code: 'ISL', pop: 15000 }), '🏝️ Île');
  assert.equal(X.typeLieu({ code: 'PPLA3', pop: 6770, surIle: 'Capri' }), "🏘️ Ville · sur l'île de Capri");
  assert.equal(X.typeLieu({ code: 'PPLC', pop: 2800000 }), '🏛️ Capitale');
  assert.equal(X.typeLieu({ code: 'PPL', pop: 900 }), '🏡 Village');
  assert.equal(X.typeLieu({ code: 'PPL', pop: 950000 }), '🏙️ Grande ville');
});

test('photos : plans de métro, cartes et logos écartés', () => {
  assert.equal(X.photoOk('https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Montagem_de_Lisboa.png/300px-Montagem_de_Lisboa.png'), false);
  assert.equal(X.photoOk('https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Naples_metro_map.svg/800px-Naples_metro_map.svg.png'), false);
  assert.equal(X.photoOk('https://upload.wikimedia.org/wikipedia/commons/thumb/1/12/Carte_Capri.png/600px-Carte_Capri.png'), false);
  assert.equal(X.photoOk('https://upload.wikimedia.org/wikipedia/commons/thumb/8/88/Napoli_-_Maschio_Angioino.jpg/1920px-Napoli_-_Maschio_Angioino.jpg'), true);
  assert.equal(X.photoOk(null), false);
});

test('crédit photo : nom du fichier retrouvé depuis le lien', () => {
  assert.equal(X.fichierPhoto('https://thumb.wikimedia.org/wikipedia/commons/thumb/8/88/Napoli_-_Maschio_Angioino_-_2022.jpg/1920px-Napoli_-_Maschio_Angioino_-_2022.jpg?utm_source=x'), 'Napoli_-_Maschio_Angioino_-_2022.jpg');
  assert.equal(X.fichierPhoto('https://upload.wikimedia.org/wikipedia/commons/a/ab/Capri%C3%A8re.jpg'), 'Caprière.jpg');
  assert.equal(X.fichierPhoto('https://commons.wikimedia.org/wiki/Special:FilePath/Pena_Palace.jpg?width=600'), 'Pena Palace.jpg');
  assert.equal(X.fichierPhoto('https://exemple.fr/photo.jpg'), null);
});

test('guide : les adresses sont lues avec leur position', () => {
  const g = guideFactice();
  assert.equal(g.listings.filter(l => l.type === 'voir').length, 14);
  const m = g.listings.find(l => l.type === 'manger');
  assert.equal(m.nom, 'Pizzeria Da Test');
  assert.equal(m.lat, 40.851);
  assert.deepEqual([...m.path], ['Manger']);
});

test('programme : 3 jours remplis, sans lieu en double', () => {
  const g = guideFactice();
  const lieux = X.Plan.lieux(g, [], CENTRE);
  const prog = X.Plan.programme({ lieux, restos: X.Plan.restos(g, []), sorties: [], cafes: [], jours: 3, profil: { rythme: 'equilibre' }, seed: 1, centre: CENTRE, environs: [], pluie: [] });
  assert.equal(prog.length, 3);
  const vus = prog.flatMap(j => (j.matin || []).concat(j.aprem || [])).map(o => o.nom);
  assert.ok(vus.length >= 8, 'au moins 8 visites en 3 jours, obtenu ' + vus.length);
  assert.equal(new Set(vus).size, vus.length, 'un lieu apparaît deux fois');
  prog.forEach(j => assert.ok((j.matin || []).length + (j.aprem || []).length > 0, 'jour ' + j.n + ' vide'));
});

test("programme : arrivée le soir et départ le matin = journées courtes", () => {
  const g = guideFactice();
  const lieux = X.Plan.lieux(g, [], CENTRE);
  const prog = X.Plan.programme({ lieux, restos: [], sorties: [], cafes: [], jours: 3, profil: { rythme: 'equilibre' }, seed: 1, centre: CENTRE, environs: [], pluie: [], arrivee: true, debutH: 18.5, depart: true, finH: 11 });
  const n = j => (j.matin || []).length + (j.aprem || []).length;
  assert.ok(n(prog[0]) <= 2, 'le soir de l\'arrivée : 2 lieux au plus, obtenu ' + n(prog[0]));
  assert.ok(n(prog[1]) >= n(prog[0]), 'le jour plein doit être le plus rempli');
  const t2 = (prog[2].matin || []).concat(prog[2].aprem || []).reduce((s, p) => s + X.Plan.temps(p), 0);
  assert.ok(t2 <= 90 + 20, 'avant un départ à 11 h : 1 h 30 de visites au plus, obtenu ' + t2 + ' min');
});

test('programme : une arrivée à midi remplit l\'après-midi', () => {
  const g = guideFactice();
  const lieux = X.Plan.lieux(g, [], CENTRE);
  const prog = X.Plan.programme({ lieux, restos: [], sorties: [], cafes: [], jours: 2, profil: { rythme: 'equilibre' }, seed: 1, centre: CENTRE, environs: [], pluie: [], arrivee: true, debutH: 12.7 });
  const t0 = prog[0].matin.concat(prog[0].aprem).reduce((s, p) => s + X.Plan.temps(p), 0);
  assert.ok(t0 >= 120, 'arrivée à 12 h 40 : au moins 2 h de visites l\'après-midi, obtenu ' + t0 + ' min');
  assert.equal(prog[0].avecDej, true, 'déjeuner prévu en arrivant à midi');
});

test('restaurants : petites adresses typiques près d\'où l\'on est, pas de chaîne ni de pub irlandais à Rome', () => {
  const pt = { lat: 41.8986, lon: 12.4769, nom: 'Panthéon' };
  const r = (nom, dlat, extra) => Object.assign({ nom, lat: pt.lat + dlat, lon: pt.lon, genre: 'resto', amenity: 'restaurant', src: 'osm', cuisine: '' }, extra || {});
  const st = { D: { cc: 'IT' }, derive: { restos: [], lieux: [] }, data: { osm: [
    r('Trattoria da Enzo', 0.002, { cuisine: 'regional' }),
    r('Burger Planet', 0.001, { cuisine: 'burger', chaine: true }),
    r('Flann O\'Brien Irish Pub', 0.001, { cuisine: 'italian, irish' }),
    r('Ristorante Lontano', 0.03, { cuisine: 'italian' }),
    r('Pizza al taglio Roma', 0.0015, { amenity: 'fast_food', genre: 'pouce', cuisine: 'pizza' })
  ] }, zoneFini: true, subs: new Set() };
  const midi = X.Repas.idees(st, pt, 'dej', new Set(), null).map(x => x.nom);
  assert.equal(midi[0], 'Trattoria da Enzo');
  assert.ok(midi.includes('Pizza al taglio Roma'), 'la 2e idée du midi : une adresse pas chère, obtenu ' + midi);
  const soir = X.Repas.idees(st, pt, 'diner', new Set(), null).map(x => x.nom);
  assert.ok(!soir.includes('Burger Planet') && !soir.includes('Pizza al taglio Roma'), 'pas de chaîne ni de snack le soir');
  const sc = X.Repas.score(st.data.osm[2], pt, 'IT', false, []);
  assert.ok(!sc.raisons.includes('🏠 Typique'), 'un pub irlandais n\'est pas typique à Rome');
  assert.equal(X.Repas.score(st.data.osm[3], pt, 'IT', false, []).min > 25, true, 'à plus de 25 min : trop loin');
});

test('temps conseillé : un verdict et un nombre de jours', () => {
  const g = guideFactice();
  const tc = X.Plan.tempsConseille(X.Plan.lieux(g, [], CENTRE), g);
  assert.ok(tc.jours >= 1 && tc.jours <= 6);
  assert.ok(tc.verdict && tc.verdict.t);
});

test('repas : la pizzeria correspond à « Pizza », pas à « Sushi »', () => {
  const r = { nom: 'Pizzeria Da Test', genre: 'resto', cuisine: 'pizza', lat: 40.851, lon: 14.251 };
  const pizza = X.Repas.sous('pizza').s, sushi = X.Repas.sous('sushi').s;
  assert.equal(X.Repas.correspond(r, pizza, 'IT'), true);
  assert.equal(X.Repas.correspond(r, sushi, 'IT'), false);
  assert.equal(X.Repas.correspond({ nom: 'Forno Esposito', genre: 'resto', cuisine: '' }, X.Repas.sous('boulangerie').s, 'IT'), true);
});

test('repas : propositions triées par distance, déjà pris exclus', () => {
  const st = { D: { cc: 'IT' }, derive: { restos: [] }, data: { osm: [
    { nom: 'Loin', amenity: 'restaurant', cuisine: 'pizza', lat: 40.86, lon: 14.25 },
    { nom: 'Près', amenity: 'restaurant', cuisine: 'pizza', lat: 40.8505, lon: 14.2502 },
    { nom: 'Pris', amenity: 'restaurant', cuisine: 'pizza', lat: 40.8501, lon: 14.2501 }
  ] } };
  const p = X.Repas.proposer(st, CENTRE, 'pizza', new Set(['Pris']));
  assert.deepEqual([...p.map(x => x.nom)], ['Près', 'Loin']);
  assert.equal(X.distTxt(0.234), '230 m');
  assert.equal(X.distTxt(1.24), '1,2 km');
  assert.equal(X.cuisineFr('seafood, italian'), 'fruits de mer, italien');
});

test('mémoire : une réponse incomplète n\'est gardée qu\'une heure', async () => {
  const v = [1, 2]; v._partiel = true;
  await X.cached('essai.partiel', 24, async () => v);
  const c = JSON.parse(X.mem.getItem('esc.cache.essai.partiel'));
  assert.equal(c.court, true);
  await X.cached('essai.complet', 24, async () => [3]);
  assert.equal(JSON.parse(X.mem.getItem('esc.cache.essai.complet')).court, false);
});

test("mémoire pleine : les guides des voyages enregistrés sont gardés", () => {
  X.Store.set('trips', [{ dest: { wv: 'Naples' }, etapes: [{ dest: { wv: 'Naples' } }, { dest: { wv: 'Capri' } }] }]);
  X.mem.setItem('esc.cache.guide3.Naples', JSON.stringify({ at: 1, v: {} }));
  X.mem.setItem('esc.cache.guide3.Capri', JSON.stringify({ at: 2, v: {} }));
  for(let i = 0; i < 6; i++) X.mem.setItem('esc.cache.vieux' + i, JSON.stringify({ at: 10 + i, v: {} }));
  X.Store.purge();
  assert.ok(X.mem.getItem('esc.cache.guide3.Naples'));
  assert.ok(X.mem.getItem('esc.cache.guide3.Capri'));
  assert.equal(X.mem.getItem('esc.cache.vieux0'), null, 'le plus vieux cache doit partir');
});

test('idées : trajet calculé depuis l\'aéroport choisi, pas depuis Paris', () => {
  const idee = n => X.IDEES.find(i => i.t === n);
  const bod = { lat: 44.83, lon: -0.72, cc: 'FR' }, cdg = { lat: 49.01, lon: 2.55, cc: 'FR' };
  assert.equal(X.trajetIdee(idee('Bordeaux'), bod), null);           // à côté de chez soi : pas proposé
  assert.match(X.trajetIdee(idee('Lille'), bod), /de vol$/);          // 700 km : en avion
  assert.equal(X.trajetIdee(idee('Lille'), cdg), idee('Lille').go);   // depuis Paris : le repère vérifié (train)
  assert.match(X.trajetIdee(idee('Lille'), { lat: 47.22, lon: -1.55, cc: 'FR' }), /de route$/); // depuis Nantes : estimation
  assert.match(X.trajetIdee(idee('Biarritz'), bod), /^≈ 2 h/);
  assert.match(X.trajetIdee(idee('Londres'), bod), /de vol$/);        // la Manche : en avion
  assert.match(X.trajetIdee(idee('Tokyo'), bod), /^≈ 1[34] h/);
  const sansPos = X.IDEES.filter(i => !X.trajetIdee(i, { lat: 0, lon: -150, cc: 'XX' }));
  assert.deepEqual([...sansPos.map(i => i.t)], []);
});

test('horaires : jours de fermeture lus dans le guide', () => {
  const F = h => [...X.Plan.fermeLe(h)];
  assert.deepEqual(F('9h-18h, fermé le lundi'), [1]);
  assert.deepEqual(F('Tous les jours sauf mardi, 10h-17h'), [2]);
  assert.deepEqual(F('Fermé les lundis et mardis'), [1, 2]);
  assert.deepEqual(F('Lun. : fermé ; mar.-dim. 9h-19h'), [1]);
  assert.deepEqual(F('Ouvert tous les jours de 8h à 20h'), []);
  assert.deepEqual(F('Fermé en mars'), []);
  assert.deepEqual(F(''), []);
});

test('recherche : Porto (Portugal) avant Porto-Novo, La Valette trouvée par « Valletta »', async () => {
  const reponses = {
    Porto: [{ name: 'Porto-Novo', country_code: 'BJ', latitude: 6.49, longitude: 2.6, population: 264320, feature_code: 'PPLC' },
            { name: 'Porto', country_code: 'PT', latitude: 41.15, longitude: -8.61, population: 237591, feature_code: 'PPLA' }],
    Valletta: [{ name: 'La Valette', country_code: 'MT', latitude: 35.9, longitude: 14.51, population: 6794, feature_code: 'PPLC' },
               { name: 'Valletta', country_code: 'IT', latitude: 45.1, longitude: 9.9, population: 137, feature_code: 'PPL' }]
  };
  const Y = charger(u => { const q = decodeURIComponent(u.split('name=')[1] || ''); return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ results: reponses[q] || [] }) }); });
  assert.equal((await Y.Api.chercher('Porto'))[0].cc, 'PT');
  assert.equal((await Y.Api.chercher('Valletta'))[0].cc, 'MT');
});

/* ---------- Textes du Programme (textes.js) : exemples réels de Porto et Taormine ---------- */
const EX = JSON.parse(fs.readFileSync(path.join(__dirname, 'programme-exemple.json'), 'utf8'));
const T = X.Textes;
const visites = j => (j.matin || []).concat(j.apres_midi || j.aprem || []);
const lieu = (ville, nom) => EX[ville].jours.flatMap(visites).find(v => v.nom === nom);
const accroches = (ville, n) => { const P = EX[ville], deja = new Set(); return visites(P.jours[n - 1]).map(v => T.visite(v, P.destination, deja)); };

test('textes : accroches tirées du guide, courtes, jamais coupées par « … »', () => {
  const j2 = accroches('Porto', 2), a = n => j2.find(r => r.nom === n).accroche;
  assert.equal(a('Casa da Musica'), 'La meilleure acoustique au monde');
  assert.equal(a('Église et Tour des Clercs'), 'La plus haute tour du Portugal');
  assert.equal(a('Palais de la Bourse'), 'À ne pas rater : le Salon arabe, richement décoré du sol au plafond');
  assert.equal(a('Pont D. Luís'), 'Magnifique pont métallique');
  assert.equal(a('Musée Soares dos Reis'), 'Collections de céramique, sculptures, peintures et meubles');
  const j1 = accroches('Porto', 1);
  assert.equal(j1.find(r => r.nom === 'Gare de São Bento').accroche, "Des panneaux d'azulejos retraçant des scènes de la vie populaire");
  assert.equal(j1.find(r => r.nom === 'Palácio do Freixo').accroche, 'Classé monument national');
  const j3 = accroches('Porto', 3);
  assert.equal(j3.find(r => r.nom.startsWith('Rua')).accroche, "Galeries d'art, librairies, magasins de mode alternative et meubles rétro");
  for(const r of [...j1, ...j2, ...j3, ...accroches('Taormine', 2)]){
    assert.ok(r.accroche.length <= 80, 'accroche trop longue : ' + r.accroche);
    assert.ok(!/…|\.\.\.|\b(vous|votre|vos)\b/i.test(r.accroche), 'accroche coupée ou au « vous » : ' + r.accroche);
    assert.ok(!/\b(et|ou|de|du|des|la|le|les|un|une|à|par|pour)$/i.test(r.accroche), 'phrase coupée : ' + r.accroche);
    for(const c of r.conseils) assert.ok(c.t.length <= 55, 'conseil trop long : ' + c.t);
    assert.ok(r.conseils.length <= 2);
  }
});

test('textes : fiches vides = texte fixe prudent, une seule fois par jour', () => {
  const j1 = accroches('Porto', 1), r = n => j1.find(x => x.nom === n);
  assert.equal(r('Pont du Freixo').accroche, 'Prends du recul sur la rive pour bien le voir');
  assert.equal(r('Pont Maria Pia').accroche, '', 'le même texte fixe ne revient pas le même jour');
  assert.equal(r('Église de Bonfim').accroche, "Pousse la porte : l'intérieur surprend souvent");
  const j3 = accroches('Porto', 3);
  assert.equal(j3[1].accroche, "L'histoire de la ville en une visite");
  assert.equal(j3[2].accroche, "La maison d'un personnage célèbre, devenue musée");
  assert.equal(accroches('Porto', 2).find(x => x.nom === 'Cathédrale de Porto').accroche, "L'église principale de la ville, à voir dedans aussi");
});

test('textes : noms et libellés anglais passés en français', () => {
  const j2 = accroches('Taormine', 2);
  assert.equal(j2[1].nom, 'Théâtre antique de Taormine');
  assert.equal(j2[1].accroche, 'Un théâtre grec antique');
  assert.equal(j2[2].accroche, 'Un palais médiéval');
  assert.equal(j2[0].accroche, 'Une île à contempler depuis le rivage');
  assert.equal(T.estAnglais('Palais de la Bourse'), false);
  assert.equal(T.nomAffiche('Palais de la Bourse', 'Porto'), 'Palais de la Bourse');
});

test('textes : conseils pratiques (prix, foule, visites guidées, avis)', () => {
  const D = EX.Porto.destination;
  const c = n => [...T.visite(lieu('Porto', n), D).conseils.map(x => x.e + ' ' + x.t)];
  assert.deepEqual(c('Librairie Lello et Irmao'), ['⚠️ Avis mitigé des voyageurs', '🎟️ 5 € en ligne · 6 € sur place']);
  assert.deepEqual(c('Casa da Musica'), ['🗣️ Visite guidée chaque heure, pas en français']);
  assert.deepEqual(c('Palais de la Bourse'), ['👥 Très visité : vas-y tôt']);
  /* Conseils de Plan.conseils raccourcis, fermeture en premier et sans doublon. */
  const r = T.visite({ nom: 'Musée X', cat: 'musee', desc: 'Belle collection.', prix: '12 €', horaire: '9h-18h, fermé le lundi' }, 'Porto', null,
    { conseils: [{ e: '⏳', t: 'Réserve ton billet en ligne : ça évite la file d\'attente.' }, { e: '📅', t: 'Fermé le lundi.' }] });
  assert.deepEqual([...r.conseils.map(x => x.t)], ['Fermé le lundi', '12 €']);
});

test('textes : libellé précis du lieu, au lieu de « Monument » partout', () => {
  const L = n => T.libelle(lieu(...n.split('|'))).t;
  assert.equal(L('Porto|Pont D. Luís'), 'Pont');
  assert.equal(L('Porto|Librairie Lello et Irmao'), 'Librairie');
  assert.equal(L('Porto|Gare de São Bento'), 'Gare');
  assert.equal(L('Porto|Cathédrale de Porto'), 'Cathédrale');
  assert.equal(L('Taormine|Isola Bella'), 'Île');
  assert.equal(L('Taormine|Ancient theatre of Taormina'), 'Théâtre');
  assert.equal(L('Porto|Rua de Miguel Bombarda'), 'Balade');
  assert.equal(T.libelle({ nom: 'Casa da Musica', cat: 'monument' }).t, 'Monument');
  assert.equal(T.libelle({ nom: 'Miradouro da Graça', cat: 'vue' }).t, 'Point de vue');
  assert.equal(T.libelle(null).t, 'Monument');
});

test('textes : titre, type de journée et clou du jour', () => {
  const P = EX.Porto, Tao = EX.Taormine;
  assert.deepEqual([...T.titres(P.jours, 'Porto')], ['Premiers pas côté fleuve', 'Porto, belles vues et églises', 'Dernier tour : galeries et musées']);
  assert.deepEqual([...T.titres(Tao.jours, 'Taormine')], ['Bienvenue à Taormine', 'Taormine, vieilles pierres et mer', 'Au revoir, Taormine']);
  assert.deepEqual(P.jours.map(j => T.typeJour(j)[0]), ['Arrivée', 'Journée complète', 'Départ']);
  assert.equal(T.typeJour(Tao.jours[1])[0], 'Matinée de visites', 'pas « complète » sans visite l\'après-midi');
  assert.equal(T.typeJour({ libre: true })[0], 'Journée libre');
  assert.equal(T.typeJour({ excursion: { nom: 'Sintra' }, matin: [], aprem: [] })[0], 'Excursion');
  assert.equal(T.clou(P.jours[0], P.destination).nom, 'Gare de São Bento');
  assert.equal(T.clou(P.jours[1], P.destination).nom, 'Palais de la Bourse');
  assert.equal(T.clou(P.jours[2], P.destination).nom, 'Église Monument de São Francisco');
  assert.equal(T.clou(Tao.jours[1], Tao.destination).nom, 'Ancient theatre of Taormina');
  assert.equal(T.clou(Tao.jours[0], Tao.destination), null);
  assert.equal(T.rythme(P.jours[0]).t, 'Grosse journée');
  assert.equal(T.rythme(Tao.jours[1]).t, 'Tranquille');
});

test('textes : marches entre deux visites', () => {
  const v = n => lieu('Porto', n);
  assert.equal(T.marche(9, v('Palácio do Freixo'), v('Pont du Freixo')).texte, '9 min à pied · Direction le fleuve');
  assert.equal(T.marche(15, v('Pont du Freixo'), v('Pont Maria Pia')).suite, 'Le long du fleuve');
  assert.equal(T.marche(22, v('Pont Maria Pia'), v('Gare de São Bento'), true).suite, 'La plus longue marche du jour');
  const pres = T.marche(2, v('Librairie Lello et Irmao'), v('Église et Tour des Clercs'));
  assert.equal(pres.mot, 'juste à côté');
  assert.equal(T.marche(14, lieu('Taormine', 'Palazzo Corvaja'), lieu('Taormine', 'Isola Bella')).suite, 'Direction la mer');
});

test('textes : arrivée, départ, temps libre et journées sans visite', () => {
  const P = EX.Porto, Tao = EX.Taormine, o = P.destination.options, ot = Tao.destination.options;
  assert.equal(T.arrivee(o.debutH), "On pose la valise, on mange, et c'est parti.");
  assert.equal(T.arrivee(ot.debutH, true), 'Pas de visite prévue : pose ta valise et prends tes marques.');
  assert.equal(T.arrivee(19), 'Dîner tout près, et au lit : demain, on attaque.');
  assert.equal(T.depart(o.finH, 14 * 60 + 45), 'Dernière visite finie vers 14 h 45 : 1 h de marge pour la valise.');
  assert.equal(T.depart(ot.finH, null), "Matinée libre jusqu'à 14 h 10.");
  assert.deepEqual({ ...T.vol(o.textes.arrivee) }, { h: 11 * 60 + 20, aeroport: 'Porto', trajet: 40 });
  assert.equal(T.vol(ot.textes.arrivee).trajet, 109);
  assert.equal(T.dinerVoyage(T.vol(o.textes.depart).h), "Ce soir : dîner à l'aéroport ou dans l'avion.");
  assert.equal(T.tempsLibre(12 * 60 + 40, 19.5 * 60, Tao.jours, 'Taormine').idee, 'Une idée : retourner à Isola Bella, côté mer.');
  assert.equal(T.tempsLibre(16 * 60, 19.5 * 60, Tao.jours, 'Taormine').idee, '', 'pas d\'idée quand la journée finit tard');
  const arr = T.jourVide(Tao.jours[0], Tao.jours, 'Taormine', ot);
  assert.equal(arr.titre, '6 h 45 pour toi');
  assert.equal(arr.balade, 'Une première balade dans Taormine, sans plan');
  assert.equal(arr.midi, 'Midi, en arrivant, près de ton hôtel');
  const dep = T.jourVide(Tao.jours[2], Tao.jours, 'Taormine', ot);
  assert.equal(dep.dernierRegard, 'Dernier regard : Isola Bella, côté mer');
});

test('textes : idées de repas sur une ligne, sans question d\'envies', () => {
  const j = EX.Porto.jours[1];
  assert.deepEqual({ ...T.resto(j.idees_midi[1]) }, { nom: 'Tasquinha do Canto', sous: 'cuisine du coin · 🏠 typique', min: 3 });
  assert.equal(T.resto(j.idees_midi[0]).sous, '📖 dans le guide');
  assert.equal(T.resto(EX.Porto.jours[0].idees_soir[0]).sous, 'cuisine du coin', '« Cuisine du pays » ne se répète pas');
  assert.equal(T.pres(lieu('Porto', 'Palais de la Bourse'), 'Porto'), 'près du Palais de la Bourse');
  assert.equal(T.pres(lieu('Taormine', 'Flâner dans Taormine'), 'Taormine'), 'près du centre');
});

test('textes : données de l\'appli (desc, cat, aprem, km) et données manquantes', () => {
  /* Forme de Plan.programme : durée calculée par Plan.duree, pas de duree_min. */
  const o = { nom: 'Torre dos Clérigos', cat: 'monument', desc: 'Il s\'agit de la plus haute tour du Portugal. Au sommet, on jouit d\'une vue unique sur la ville.', img: null };
  const r = T.visite(o, { name: 'Porto', country: 'Portugal' });
  assert.equal(r.accroche, 'La plus haute tour du Portugal');
  assert.ok(r.duree, 'durée calculée');
  const j = { n: 2, matin: [o], aprem: [{ nom: 'Jardins du Palais de Cristal', cat: 'nature', desc: '' }], km: 3.2 };
  assert.equal(T.typeJour(j)[0], 'Journée complète');
  assert.equal(typeof T.titres([j], 'Porto')[0], 'string');
  assert.deepEqual({ ...T.marque('La plus haute tour du Portugal') }, { avant: '', fort: 'La plus haute', apres: ' tour du Portugal' });
  assert.equal(T.marque('Un palais médiéval'), null);
  /* Rien ne casse avec des données vides (voyages anciens, hors ligne). */
  assert.equal(T.visite(undefined).accroche, '');
  assert.equal(T.visite({ nom: 'Lieu inconnu' }, null).nom, 'Lieu inconnu');
  assert.deepEqual([...T.titres(undefined, 'Porto')], []);
  assert.deepEqual([...T.titres([{ n: 1 }], '')], ['Journée libre']);
  assert.equal(T.clou(undefined), null);
  assert.equal(T.typeJour(undefined)[0], 'Journée libre');
  assert.equal(T.marche(undefined).texte, '0 min juste à côté');
  assert.equal(T.depart(undefined, null), '');
  assert.equal(T.vol(undefined).h, null);
  assert.equal(T.resto(null).nom, '');
  assert.equal(T.jourVide({ demi: 'arrivee' }, [], 'Rome', {}).titre, 'Temps libre');
  assert.equal(T.tempsLibre(null, null, null, '').titre, 'Temps libre');
});

/* Exemples réels relevés par les relecteurs (Paris, Rome, Lisbonne, Porto) : les règles ne doivent plus les rater. */
test('textes : accroches sans coupe absurde, sans « vous », sans renvoi, sans « … », sans pronom orphelin', () => {
  const pays = { Paris: 'France', Rome: 'Italie', Porto: 'Portugal', Lisbonne: 'Portugal' };
  const acc = (ville, nom, desc, extra) => T.visite(Object.assign({ nom, desc, cat: 'monument' }, extra || {}), { nom: ville, pays: pays[ville] }, new Set(), { conseils: [] }).accroche;
  const tous = [
    acc('Paris', 'Sainte-Chapelle', "Construite pour abriter les reliques royales du Christ (Couronne d'épines, morceau de la croix...), la Sainte-Chapelle est un joyau gothique aux vitraux exceptionnels."),
    acc('Rome', "Sant'Andrea della Valle", 'Sa coupole est, après celle de Saint-Pierre, la plus haute de Rome.'),
    acc('Paris', 'Hôtel de Ville', "Pourtant, beaucoup de touristes arrivant de l'île de la Cité, du Louvre ou du Marais passent devant sans le regarder."),
    acc('Porto', 'Musée Romantique', "Autour, s'étagent plusieurs grands parcs publics ou s'ébattent paons et canards."),
    acc('Paris', 'Bibliothèque Nationale de France, Richelieu', "Si la lecture n'est pas votre fort, la salle Labrouste vaut quand même le coup d'œil."),
    acc('Paris', 'la Bastille', 'Pour plus de détails, rendez-vous sur la page du 12e arrondissement.'),
    acc('Paris', "Musée d'Orsay", 'Du Manet, du Degas, du Courbet, du Cézanne, du Monet, du Renoir, du van Gogh...', { cat: 'musee' }),
    acc('Paris', 'Tour Eiffel', 'Il s’agit du second site culturel français payant le plus visité en 2011.'),
    acc('Lisbonne', 'Fábrica dos pastéis de Belém', 'Ils sont fabuleux et la pâtisserie en elle-même vaut le détour.'),
    acc('Lisbonne', 'Torre de Belém', "Elle fut inscrite à la liste du patrimoine mondial de l'UNESCO en 1983."),
    acc('Rome', 'Palazzo del Quirinale', 'Maison du Président de la République italienne, et les jardins du Quirinal.'),
    acc('Lisbonne', 'Padrão dos Descobrimentos', 'Monument dédié aux grands navigateurs portugais à Lisbonne, Portugal.')
  ];
  for(const a of tous){
    assert.ok(!/…|\.\.\./.test(a), '« … » : ' + a);
    assert.ok(!/\b(vous|votre|vos)\b/i.test(a), '« vous » : ' + a);
    assert.ok(!/rendez-vous|pour plus de détails/i.test(a), 'renvoi vers le guide : ' + a);
    assert.ok(!/^(il|elle|ils|elles|sa|son|ses|pourtant|autour)\b/i.test(a), 'début sans antécédent : ' + a);
    assert.ok(!/\b(est|sont)$|\b(est|sont),/i.test(a), 'verbe sans complément : ' + a);
    assert.equal((a.match(/\(/g) || []).length, (a.match(/\)/g) || []).length, 'parenthèse orpheline : ' + a);
    assert.ok(!/\b20\d\d\b/.test(a), 'statistique datée : ' + a);
    assert.ok(!/quirinal/i.test(a), 'redite du nom : ' + a);
    assert.ok(a.length <= 80);
  }
  assert.equal(tous[6], 'Du Manet, du Degas, du Courbet, du Cézanne, du Monet, du Renoir, du van Gogh');
  assert.equal(tous[11], 'Monument dédié aux grands navigateurs portugais');
  /* « Ce / cette » : l'article revient, le verbe reste ; « est situé » n'est retiré que pour une légende sans article. */
  assert.equal(acc('Rome', 'Santa Maria degli Angeli', "Cette église a été construite à l'intérieur des anciens thermes de Dioclétien."), "L'église a été construite à l'intérieur des anciens thermes de Dioclétien");
  assert.equal(acc('Paris', 'Panthéon', 'Ce monument abrite les sépultures des grands hommes de la république.'), 'Le monument abrite les sépultures des grands hommes de la république');
  assert.equal(acc('Rome', 'Basilique Santi Giovanni e Paolo', "L'église est située dans un endroit du quartier Celio au charme incontournable."), "L'église est située dans un endroit du quartier Celio au charme incontournable");
  assert.equal(acc('Porto', 'Mercado X', 'Ce marché est installé dans un bâtiment aux belles façades.', { cat: 'marche' }), 'Marché dans un bâtiment aux belles façades');
  assert.equal(acc('Rome', 'Basilique San Martino ai Monti', 'L’église est connue pour ses fresques du XVIIe siècle.'), "L'église est connue pour ses fresques du XVIIe siècle");
  /* « second … le plus » n'est pas un superlatif à surligner. */
  assert.equal(T.marque('Le second site le plus visité'), null);
  /* Noms : majuscule en tête, article gardé dans les phrases. */
  assert.equal(T.nomAffiche('la Bastille', 'Paris'), 'La Bastille');
  assert.equal(T.pres({ nom: 'la Bastille' }, 'Paris'), 'près de la Bastille');
  assert.equal(T.a('La Bastille'), 'à la Bastille');
});

test('textes : prix lus sans contresens (gratuit, audioguide, fourchette, décimales)', () => {
  const c = (prix, desc, cat) => [...T.visite({ nom: 'Lieu', cat: cat || 'monument', desc: desc || '', prix }, 'Paris', null, { conseils: [] }).conseils.map(x => x.e + ' ' + x.t)];
  assert.deepEqual(c('5 € (en ligne) 6 € (sur place)', 'Une des plus belles librairies du monde. Consignes gratuites.'), ['🎟️ 5 € en ligne · 6 € sur place']);
  assert.deepEqual(c('14 € - Réduit 11 € - Jeunes et adhérents : gratuit'), ['🎟️ 14 €']);
  assert.deepEqual(c("Entrée gratuite pour l'église, 10 € pour le monastère"), ['🎟️ 10 €']);
  assert.deepEqual(c('5 € gratuit le samedi.'), ['🎟️ 5 €', '🆓 Gratuit le samedi']);
  assert.deepEqual(c('13 €, tarifs réduits et combinés disponibles; audioguide 3 €'), ['🎟️ 13 €']);
  assert.deepEqual(c('Adulte : de 10.20 € à 25.50 €'), ['🎟️ 10,20 – 25,50 €']);
  assert.deepEqual(c('gratuit'), ['🆓 Entrée gratuite']);
  assert.deepEqual(c('', "Belle église. L'entrée est gratuite."), ['🆓 Entrée gratuite']);
  assert.deepEqual(c('', 'Joli lieu. Consignes gratuites à l\'entrée.'), []);
});

test('textes : églises et monuments de Rome bien nommés, jamais « À voir en passant »', () => {
  const L = (nom, cat) => T.libelle({ nom, cat: cat || 'monument' }).t;
  assert.equal(L('Sainte-Marie-Majeure'), 'Église');
  assert.equal(L('Saint-Jean-de-Latran'), 'Église');
  assert.equal(L('Notre-Dame de Paris', 'musee'), 'Église');
  assert.equal(L('São Francisco'), 'Église');
  assert.equal(L('Saint-Germain-des-Prés', 'quartier'), 'Balade', 'un quartier « Saint- » reste un quartier');
  assert.equal(L('Colisée'), 'Amphithéâtre');
  assert.equal(L('Arc de Constantin'), 'Arc');
  assert.equal(L('Villa Borghèse'), 'Villa');
  assert.equal(L('Musée national des Thermes', 'musee'), 'Musée');
  const deja = new Set(), r = ['Arc de Constantin', 'Colisée', 'Pantheon', 'Sainte-Croix-de-Jérusalem'].map(n => T.visite({ nom: n, cat: 'monument', desc: '' }, 'Rome', deja, { conseils: [] }).accroche);
  assert.ok(!r.includes('À voir en passant'));
  assert.equal(r[3], "Pousse la porte : l'intérieur surprend souvent");
});

test('textes : titres de jour justes (préfixe lisible, thème mérité)', () => {
  const v = (nom, desc) => ({ nom, desc: desc || '', cat: 'monument' });
  const t = T.titres([
    { demi: 'arrivee', matin: [v('Santa Maria degli Angeli', 'Construite dans les anciens thermes de Dioclétien.'), v('Fontaine de Trevi')], aprem: [] },
    { matin: [v('Colisée'), v('Forum romain'), v('Arc de Constantin')], aprem: [] },
    { matin: [v('Église X'), v('Basilique Y')], aprem: [] },
    { demi: 'depart', matin: [v('Église Z'), v('Musée W')], aprem: [] }
  ], 'Rome');
  assert.equal(t[1], 'Rome antique', 'le Colisée garde « antique » (un seul mot « thermes » ne suffit pas au J1)');
  t.forEach(x => assert.ok(!/^(Premiers pas|Dernier tour) [^:c]/.test(x) || /^(Premiers pas|Dernier tour) (côté|en flânant)/.test(x), 'titre bancal : ' + x));
  assert.ok(!/Premiers pas antique|Dernier tour des/.test(t.join('|')));
});

test('textes : extrait d\'excursion en phrases entières, jamais « … »', () => {
  const D = { nom: 'Lisbonne', pays: 'Portugal' };
  const e = T.extrait('Sintra est une ville du Portugal. Elle est célèbre pour ses palais romantiques perchés dans la forêt. Le palais de la Pena domine la ville et offre des vues incroyables sur la côte atlantique, Cascais et Lisbonne...', 200, D);
  assert.equal(e, 'Sintra est une ville du Portugal. Elle est célèbre pour ses palais romantiques perchés dans la forêt.');
  const long = T.extrait("Une phrase sans fin qui parle de tout et de rien et qui ne s'arrête jamais car elle continue encore avec des virgules, des détails, des noms, des dates et des lieux que personne ne retient", 120, D);
  assert.ok(!/…/.test(long) && long.length <= 81);
  assert.equal(T.extrait('', 200, D), '');
  assert.equal(T.extrait(undefined), '');
});

/* ================= Affichage du Programme (programme-jour.js) ================= */
const PJ = X.ProgrammeJour;
const trajFactice = (a, b) => { const m = Math.max(1, Math.round(X.distKm(a.lat, a.lon, b.lat, b.lon) * 1.3 / 4.5 * 60)); return { e: '🚶', txt: m + ' min à pied', gm: 'walking', min: m }; };
/* L'horloge de l'ancien écran (ecran-destination.js avant la maquette), recopiée telle quelle : les heures ne doivent pas bouger. */
function ancienneHorloge(j){
  const out = [];
  let clk = (j.hDebut != null ? j.hDebut : 9.5) * 60;
  const suite = (list, avant) => list.forEach((o, i) => { const a = i ? list[i - 1] : avant; if(a && a.lat != null && o.lat != null) clk += trajFactice(a, o).min; out.push(['v', o.nom, clk]); clk += X.Plan.duree(o); });
  if(j.pdj !== undefined && j.matin.length) out.push(['pdj', clk - 45]);
  if(j.matin.length) suite(j.matin);
  if(j.avecDej !== false && (j.matin.length || j.aprem.length)){
    const hDej = j.matin.length ? Math.max(clk, 12 * 60) : Math.max(((j.hApres || 14.25) - 1.25) * 60, (j.hA || 12) * 60);
    out.push(['dej', hDej]); clk = hDej + 75;
  }
  if(j.aprem.length){
    clk = j.matin.length && j.avecDej !== false ? Math.ceil(clk / 15) * 15 : Math.max(clk, (j.hApres || 14.25) * 60);
    let cut = j.aprem.length, t = clk;
    if(j.pause) for(let k = 0; k < j.aprem.length; k++){ t += X.Plan.duree(j.aprem[k]) + 10; if(t >= 15.75 * 60){ cut = k + 1; break; } }
    const a1 = j.aprem.slice(0, cut), a2 = j.aprem.slice(cut), avantA = j.dejChoisi ? j.dej : j.matin[j.matin.length - 1] || null;
    suite(a1, avantA);
    if(j.pause){ out.push(['pause', clk]); clk += 30; }
    if(a2.length) suite(a2, a1[a1.length - 1]);
  } else if(j.pause) out.push(['pause', Math.max(clk, 16 * 60)]);
  const sansSoir = (j.demi && j.demi.startsWith('depart')) || (j.demi === 'court' && !j.diner);
  if(!sansSoir){ const hDin = Math.max(clk + 45, 19.5 * 60); out.push(['diner', hDin]); if(j.soir) out.push(['soir', hDin + 105]); }
  return out;
}
const nouvelleHorloge = j => Array.from(PJ.horaire(j, { traj: trajFactice }).items).map(x => x.t === 'visit' ? ['v', x.v.nom, x.h] : x.t === 'meal' ? [x.meal, x.h] : ['pause', 'soir', 'pdj'].includes(x.t) ? [x.t, x.h] : null).filter(Boolean);
/* (Les tableaux viennent du bac à sable vm : on compare leur texte.) */
const memesHeures = (j, msg) => assert.equal(JSON.stringify(nouvelleHorloge(j)), JSON.stringify(ancienneHorloge(j)), msg);

test('programme jour : exactement les mêmes heures que l\'ancien écran', () => {
  const g = guideFactice();
  const lieux = X.Plan.lieux(g, [], CENTRE), restos = X.Plan.restos(g, []);
  const progs = [
    X.Plan.programme({ lieux, restos, sorties: [], cafes: [], jours: 3, profil: { rythme: 'equilibre' }, seed: 1, centre: CENTRE, environs: [], pluie: [] }),
    X.Plan.programme({ lieux, restos, sorties: [], cafes: [], jours: 4, profil: { rythme: 'intense' }, seed: 2, centre: CENTRE, environs: [], pluie: [], arrivee: true, debutH: 12.7, depart: true, finH: 15 }),
    X.Plan.programme({ lieux, restos, sorties: [], cafes: [], jours: 3, profil: { rythme: 'cool' }, seed: 3, centre: CENTRE, environs: [], pluie: [], arrivee: true, debutH: 16, depart: true, finH: 11 })
  ];
  let n = 0;
  progs.forEach(prog => prog.forEach(j => {
    if(!j.matin) return;
    memesHeures(j, 'jour ' + j.n + ' (' + (j.demi || 'plein') + ')'); n++;
    /* Variantes : déjeuner choisi, pause de 16 h, petit-déjeuner, soirée. */
    const ptc = j.matin[0] || j.aprem[0];
    const v = Object.assign({}, j, { dejChoisi: true, dej: { nom: 'Chez Test', lat: ptc.lat + 0.002, lon: ptc.lon }, pause: { nom: 'Café Test', lat: ptc.lat, lon: ptc.lon }, pdj: null, soir: { nom: 'Bar Test' } });
    memesHeures(v, 'variante du jour ' + j.n); n++;
  }));
  assert.ok(n >= 12, 'assez de journées comparées : ' + n);
});

test('programme jour : temps libre, plus longue marche, départ, données vides', () => {
  const g = guideFactice();
  const lieux = X.Plan.lieux(g, [], CENTRE);
  const prog = X.Plan.programme({ lieux, restos: [], sorties: [], cafes: [], jours: 2, profil: { rythme: 'cool' }, seed: 1, centre: CENTRE, environs: [], pluie: [], depart: true, finH: 17 });
  const J = PJ.horaire(prog[0], { traj: trajFactice });
  const diner = J.items.find(x => x.meal === 'diner');
  const libre = J.items.find(x => x.t === 'free');
  if(diner.h - J.finJour >= 90) assert.ok(libre && libre.de === J.finJour && libre.a === diner.h, 'temps libre entre la dernière visite et le dîner');
  else assert.equal(libre, undefined, 'pas de temps libre de moins d\'1 h 30');
  const marches = J.items.filter(x => x.t === 'walk' && x.entreVisites);
  if(marches.length) assert.equal(marches.filter(x => x.max).length >= 1, true, 'la plus longue marche est repérée');
  /* Jour du départ : pas de dîner ; une marge d'1 h ou plus devient du temps libre « jusqu'à » l'heure de départ du centre. */
  const d = prog[1];
  const Jd = PJ.horaire(d, { traj: trajFactice, finH: 17 });
  assert.ok(!Jd.items.some(x => x.meal === 'diner'), 'pas de dîner le jour du départ');
  const fl = Jd.items.find(x => x.t === 'free');
  if(fl) assert.equal(fl.a, 17 * 60);
  /* Voyages anciens, jour libre, données absentes : rien ne casse. */
  assert.deepEqual([...PJ.horaire(undefined).items], []);
  assert.deepEqual([...PJ.horaire({ libre: true, titre: 'Journée libre' }).items], []);
  assert.deepEqual([...PJ.horaire({ matin: [], aprem: [] }, { traj: trajFactice }).items.map(x => x.t)], ['mom', 'meal']);
});

test('programme jour : idées de repas A/B (15 min à pied au plus) et jour J', () => {
  const t = PJ.tickets([{ nom: 'A', min: 4 }, { nom: 'Loin', min: 22 }, { nom: 'C', min: 9 }, { nom: 'D', min: 3 }]);
  assert.deepEqual(t.ids.map(x => x.nom), ['A', 'C']);
  assert.equal(t.autour, false);
  const t2 = PJ.tickets([{ nom: 'Loin', min: 18 }]);
  assert.equal(t2.ids.length, 0);
  assert.equal(t2.autour, true, '« Autour de moi » remplace une idée trop loin');
  assert.equal(PJ.tickets(undefined).autour, true);
  /* Jour J : la visite en cours est la dernière commencée, tant que les visites ne sont pas finies. */
  const v = (nom, h) => ({ t: 'visit', v: { nom, cat: 'musee', sites: 0 }, h });
  const its = [{ t: 'mom', m: 'matin' }, v('Un', 570), { t: 'walk', w: { min: 5 } }, v('Deux', 640), { t: 'meal', meal: 'dej', h: 720 }, v('Trois', 840)];
  assert.equal(PJ.enCours(its, 500), null, 'avant la première visite : pas de « Maintenant »');
  assert.equal(PJ.enCours(its, 650).ci, 3);
  assert.equal(PJ.enCours(its, 650).ni, 5);
  assert.equal(PJ.enCours(its, 845).ni, undefined);
  assert.equal(PJ.enCours(its, 840 + 60 + 1), null, 'visites finies : retour à la vue normale');
});

test('programme jour : jour J (visite finie, repas en cours, « Puis », trait MAINTENANT, jour du voyage)', () => {
  const v = (nom, h) => ({ t: 'visit', v: { nom, cat: 'musee', sites: 0 }, h });
  const dur = X.Plan.duree({ nom: 'Deux', cat: 'musee', sites: 0 });
  const its = [{ t: 'pdj', h: 525 }, { t: 'mom', m: 'matin' }, v('Un', 570), { t: 'walk', w: { min: 5 } }, v('Deux', 640), { t: 'meal', meal: 'dej', h: 720 },
    { t: 'mom', m: 'aprem' }, { t: 'walk', w: { min: 8 } }, v('Trois', 840), { t: 'mom', m: 'soir' }, { t: 'meal', meal: 'diner', h: 1170 }];
  /* Pendant « Deux » : le déjeuner arrive AVANT la prochaine visite. */
  let e = PJ.enCours(its, 650);
  assert.equal(e.ci, 4); assert.equal(e.ni, 8); assert.equal(e.fini, false); assert.equal(e.repas, null);
  assert.equal(e.puis, 5); assert.equal(e.puisAvant, true);
  /* « Deux » finie, pas encore à table. */
  e = PJ.enCours(its, 640 + dur + 1);
  if(640 + dur + 1 < 720){ assert.equal(e.fini, true); assert.equal(e.repas, null); }
  /* À table : le déjeuner devient « maintenant », le prochain repas annoncé est le dîner, après la visite. */
  e = PJ.enCours(its, 730);
  assert.equal(e.repas, 5); assert.equal(e.puis, 10); assert.equal(e.puisAvant, false);
  /* Pendant « Trois » : « Puis » le dîner. */
  e = PJ.enCours(its, 850);
  assert.equal(e.ni, undefined); assert.equal(e.puis, 10); assert.equal(e.puisAvant, false);
  /* Trait MAINTENANT hors visite : avant la journée (devant petit-déjeuner), entre fin des visites et dîner, rien la nuit. */
  assert.equal(PJ.placeMaintenant(its, 300), -1, 'trop tôt : pas de trait');
  assert.equal(PJ.placeMaintenant(its, 500), 0);
  assert.equal(PJ.placeMaintenant(its, 1000), 9, 'devant « Soir »');
  assert.equal(PJ.placeMaintenant(its, 1300), -1, 'après le dîner : pas de trait');
  assert.equal(PJ.placeMaintenant([], 600), -1);
  assert.equal(PJ.placeMaintenant(undefined, 600), -1);
  /* Pendant le dîner : le trait sous le dîner (plus de frise muette le soir). */
  assert.equal(PJ.placeMaintenant(its, 1200), 11, 'pendant le dîner : trait dessous');
  /* Après le déjeuner, avant « Trois » : en route, plus « Deux · fini vers ». */
  e = PJ.enCours(its, 800);
  assert.equal(e.ci, 4); assert.equal(e.repas, null); assert.equal(e.enRoute, true);
  assert.equal(PJ.enCours(its, 730).enRoute, false, 'à table : pas en route');
  /* Journée finie : un état à part (bande « Demain »). */
  assert.notEqual(PJ.cleEtat(its, 1300), PJ.cleEtat(its, 300));
  /* On ne redessine que si l'état change, pas à chaque minute. */
  assert.equal(PJ.cleEtat(its, 650), PJ.cleEtat(its, 655));
  assert.notEqual(PJ.cleEtat(its, 650), PJ.cleEtat(its, 730));
  assert.notEqual(PJ.cleEtat(its, 500), PJ.cleEtat(its, 1000));
  /* Le jour du voyage : seulement pendant le voyage, à la date du lieu. */
  const a = PJ.aujLa('Europe/Lisbon');
  assert.equal(a.getHours(), 0);
  const prog = [{ n: 1 }, { n: 2 }, { n: 3 }];
  const veille = new Date(a); veille.setDate(veille.getDate() - 1);
  const demain = new Date(a); demain.setDate(demain.getDate() + 1);
  const ilya5 = new Date(a); ilya5.setDate(ilya5.getDate() - 5);
  assert.equal(PJ.indexAuj({ debut: veille, prog, D: { tz: 'Europe/Lisbon' } }), 1);
  assert.equal(PJ.indexAuj({ debut: demain, prog, D: { tz: 'Europe/Lisbon' } }), -1, 'avant le voyage : rien');
  assert.equal(PJ.indexAuj({ debut: ilya5, prog, D: { tz: 'Europe/Lisbon' } }), -1, 'après le voyage : rien');
  assert.equal(PJ.indexAuj({ debut: null, prog, D: {} }), -1, 'sans dates : rien');
  const veilleTel = PJ.aujLa(null); veilleTel.setDate(veilleTel.getDate() - 1);
  assert.equal(PJ.indexAuj({ debut: veilleTel, prog, D: { tz: 'Fuseau/Inconnu' } }), 1, 'fuseau illisible : date du téléphone');
});

test('programme jour : bandes d\'arrivée et de départ, les étapes s\'additionnent', () => {
  /* Textes tels que voyage.js (optionsEtape) les enregistre : les voyages déjà créés gardent cette forme. */
  const X1 = { D: { name: 'Porto' }, et: { opts: { arrivee: true, debutH: 11 + 20 / 60 + 0.5 + 40 / 60 + 0.4 }, textes: { arrivee: '✈️ <b>Atterrissage à 11:20 · Porto</b><br>🚇 métro, ~40 min → dans le centre vers <b>12 h 55</b>.' } } };
  const a = PJ._bandes.arrivee(X1, false);
  assert.equal(a.h, 11 * 60 + 20);
  ['11 h 20', 'Atterrissage', '~55 min', 'Sortie, bagages', '~40 min', 'Métro', '12 h 55', 'Dans le centre'].forEach(s => assert.ok(a.html.includes(s), 'arrivée : « ' + s + ' » manque dans ' + a.html));
  assert.ok(!a.html.includes('aéroport de Porto'), 'pas « aéroport de Porto » à Porto');
  const X2 = { D: { name: 'Porto' }, et: { opts: { depart: true, finH: 18.5 - 2 - 40 / 60 }, textes: { depart: '✈️ <b>Vol retour à 18:30</b><br>Quitte le centre vers <b>15 h 50</b> : 🚇 métro ~40 min, puis 2 h à l\'aéroport.' } } };
  const d = PJ._bandes.depart(X2, 14 * 60);
  ['15 h 50', 'Quitte le centre', '~40 min', '~2 h', 'Décollage', '18 h 30', 'Ce soir : dîner'].forEach(s => assert.ok(d.html.includes(s), 'départ : « ' + s + ' » manque dans ' + d.html));
  /* Vol pas encore choisi : heure estimée, sans heure d'atterrissage inventée. */
  const X3 = { D: { name: 'Porto' }, et: { opts: { arrivee: true, debutH: 13.5 }, textes: { arrivee: '✈️ <b>Arrivée · Porto</b><br>🚌 navette, ~40 min → dans le centre vers <b>13 h 30</b>.<br><span class="mute">Heure estimée : choisis ton vol pour un programme précis.</span>' } } };
  const e = PJ._bandes.arrivee(X3, true);
  assert.ok(!e.html.includes('Atterrissage') && e.html.includes('Heure estimée') && e.html.includes('Dans le centre (estimé)'));
  /* Changement de ville (voyage en plusieurs étapes). */
  const X4 = { D: { name: 'Lisbonne' }, et: { opts: { transfert: true, debutH: 9.5 + 3 + 0.4 }, textes: { transfert: '🚄 <b>Porto → Lisbonne</b><br>Train, ~3 h : départ vers 9 h 30, sur place vers <b>12 h 55</b>.' } } };
  const tr = PJ._bandes.arrivee(X4, false);
  ['Départ de Porto', '~3 h', 'Train', 'Arrivée à Lisbonne', '12 h 55'].forEach(s => assert.ok(tr.html.includes(s), 'transfert : « ' + s + ' » manque dans ' + tr.html));
  assert.equal(PJ._bandes.depart({ D: { name: 'X' }, et: { opts: {}, textes: {} } }, null), null);
});

test('programme jour : repas sans question d\'envies, photos en vraies images, minuterie bornée', () => {
  const js = fs.readFileSync(path.join(WWW, 'programme-jour.js'), 'utf8');
  assert.ok(!/envie d'autre chose|envie de quoi|Autre envie|pj-envie|choisirRepas/.test(js), 'plus de bouton « envie » dans le Programme');
  assert.ok(!/background-image/.test(js), 'polaroïds et ronds « Demain » : des <img> (retirées si la photo ne charge pas)');
  assert.ok(!/Plan\.court\(/.test(js), 'excursion : jamais un texte coupé par « … »');
  /* Avant le voyage : un seul réveil, au minuit suivant. */
  assert.equal(PJ.delaiMinuit(1439, 30000), 30000);
  assert.equal(PJ.delaiMinuit(0, 60000), 1440 * 60000);
  assert.equal(PJ.delaiMinuit(undefined), 1439 * 60000 + 60250);
});

test('programme jour : mouvement court, contenu visible sans JS, coupé si « moins d\'animations »', () => {
  const PJ = X.ProgrammeJour;
  /* Cascade : 70 ms d'écart, jamais plus de 420 ms d'attente, même sur 30 lignes. */
  assert.deepEqual([0, 1, 2, 6, 30].map(PJ.delaiCascade), [0, 70, 140, 420, 420]);
  assert.equal(PJ.delaiCascade(-3), 0);
  const css = fs.readFileSync(path.join(WWW, '..', 'css', 'app.css'), 'utf8');
  const debut = css.indexOf('.pj{--pj-matin'), fin = css.indexOf('/* Moins d\'animations demandé');
  assert.ok(debut > 0 && fin > debut, 'section pj- introuvable');
  const pj = css.slice(debut, fin);
  /* Rien n'est caché (opacity:0, fil replié, trait à 0 %) hors des règles posées par le JS (pj-anim),
     sauf dans les @keyframes, qui finissent toujours visibles. */
  const regles = pj.replace(/@keyframes[^{]+\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, '').split('}');
  regles.forEach(r => {
    if(/opacity:0(?![.\d])|scaleY\(0\)|background-size:0%/.test(r))
      assert.ok(/\.pj-anim\b/.test(r) || /\.pj-stick \.in\{/.test(r) || /\.pj-now \.k \.dot::after/.test(r), 'contenu caché par défaut : ' + r.trim().slice(0, 120));
  });
  /* Seuls transform et opacity sont animés (pas de top/height/width/margin/box-shadow image par image). */
  const kf = [...pj.matchAll(/@keyframes\s+(\w+)\s*\{((?:[^{}]*\{[^}]*\})*)[^}]*\}/g)];
  assert.ok(kf.length >= 6);
  kf.forEach(([, nom, corps]) => {
    assert.ok(!/\b(top|left|height|width|margin|box-shadow)\s*:/.test(corps), nom + ' anime une propriété coûteuse');
  });
  /* Tout est coupé sous prefers-reduced-motion. */
  const rm = css.slice(fin);
  assert.ok(/prefers-reduced-motion:\s*reduce/.test(rm) && /animation:none!important/.test(rm) && /transition:none!important/.test(rm));
});
