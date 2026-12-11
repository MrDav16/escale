// Tests automatiques de la recherche de destination et du programme (sans internet). Lancer : node --test tests/plan.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { charger } = require('../dev/charger');

/* Charge l'appli avec de fausses réponses des serveurs (jamais de vraie demande pendant ces tests).
   rep = { om: {texte: [lieux Open-Meteo]}, wd: {texte: [fiches Wikidata]}, pays: [[lat, lon, cc, pays, région]], wdEnPanne } */
function appli(rep){
  const X = charger(['data.js', 'culture.js', 'api.js'], ['window']);
  const json = v => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(v) });
  X.window.fetch = u => {
    u = String(u);
    const p = new URL(u).searchParams;
    if(u.includes('open-meteo.com')) return json({ results: (rep.om || {})[p.get('name')] || [] });
    if(u.includes('geoapify.com')) return json({ features: [] });
    if(u.includes('bigdatacloud')){
      const la = +p.get('latitude'), lo = +p.get('longitude');
      const t = (rep.pays || []).find(x => Math.abs(x[0] - la) < 1 && Math.abs(x[1] - lo) < 1);
      return json(t ? { countryCode: t[2], countryName: t[3], principalSubdivision: t[4] || '' } : {});
    }
    if(u.includes('fr.wikivoyage.org') && p.get('titles')){
      const t = p.get('titles'), ok = (rep.pagesWv || []).includes(t);
      return json({ query: { pages: [ok ? { title: t, length: 30000 } : { title: t, missing: true }] } });
    }
    if(u.includes('wikidata.org')){
      if(rep.wdEnPanne) return Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({}) });
      if(p.get('generator') === 'wbsearch'){
        const l = (rep.wd || {})[p.get('gwbssearch')] || [];
        return json({ query: { pages: l.map(f => ({ title: f.qid, coordinates: f.lat != null ? [{ lat: f.lat, lon: f.lon }] : undefined, pageprops: { 'wb-sitelinks': String(f.sl) } })) } });
      }
      if(p.get('action') === 'wbgetentities'){
        const ids = p.get('ids').split('|'), toutes = Object.values(rep.wd || {}).flat(), entities = {};
        ids.forEach(id => {
          const f = toutes.find(x => x.qid === id); if(!f) return;
          const labels = {}; Object.entries(f.labels).forEach(([lg, v]) => { labels[lg] = { language: lg, value: v }; });
          const sitelinks = {}; (f.wv || []).forEach(s => { sitelinks[s] = { site: s, title: f.labels.fr || f.labels.en }; });
          entities[id] = { id, labels, aliases: { fr: (f.alias || []).map(v => ({ language: 'fr', value: v })) }, descriptions: { fr: { language: 'fr', value: f.desc } }, sitelinks };
        });
        return json({ entities });
      }
    }
    return Promise.reject(new Error('pas de réseau pendant les tests : ' + u.split('?')[0]));
  };
  return X;
}
const WV = n => ['enwikivoyage', 'dewikivoyage', 'frwikivoyage', 'itwikivoyage', 'eswikivoyage', 'nlwikivoyage', 'plwikivoyage', 'ruwikivoyage', 'zhwikivoyage', 'hewikivoyage', 'svwikivoyage', 'ptwikivoyage'].slice(0, n);

test('recherche : un hameau au nom exact ne passe plus devant la ville connue sous une autre graphie (Cusco = Cuzco)', async () => {
  const om = { Cusco: [
    { name: 'Cusco', country_code: 'PE', country: 'Pérou', admin1: 'San Martín', latitude: -7.256, longitude: -76.476, population: 0, feature_code: 'PPLA3' },
    { name: 'Cusco', country_code: 'PE', country: 'Pérou', admin1: 'Loreto', latitude: -3.28, longitude: -72.42, population: 0, feature_code: 'PPL' },
    { name: 'Cuzco', country_code: 'PE', country: 'Pérou', admin1: 'Cuzco', latitude: -13.532, longitude: -71.967, population: 428450, feature_code: 'PPLA' }] };
  const wd = { Cusco: [{ qid: 'Q1', labels: { fr: 'Cuzco', en: 'Cusco', es: 'Cusco' }, desc: "ville du Pérou, ancienne capitale de l'empire Inca", sl: 117, wv: WV(12), lat: -13.517, lon: -71.979 }] };
  const r = await appli({ om, wd }).Api.chercher('Cusco');
  assert.equal(r[0].name, 'Cuzco');
  assert.ok(r[0].lat < -13, 'la vraie ville, pas le hameau de San Martín');
  /* Wikidata en panne : Open-Meteo met Cuzco parmi ses premiers résultats, avec 428 000 habitants : il gagne quand même. */
  const r2 = await appli({ om, wdEnPanne: true }).Api.chercher('Cusco');
  assert.equal(r2[0].name, 'Cuzco');
});

test('recherche : régions, îles-pays et sites trouvés même quand un village porte ce nom', async () => {
  const X = appli({
    om: { Toscane: [{ name: 'Toscanella', country_code: 'IT', country: 'Italie', admin1: 'Émilie-Romagne', latitude: 44.38, longitude: 11.64, population: 1200, feature_code: 'PPL' }],
          petra: [{ name: 'Petra', country_code: 'ES', country: 'Espagne', admin1: 'Îles Baléares', latitude: 39.614, longitude: 3.113, population: 2800, feature_code: 'PPL' }],
          'ile maurice': [{ name: 'Île Maurice', country_code: 'CA', country: 'Canada', admin1: 'Québec', latitude: 51.2, longitude: -58.4, population: 0, feature_code: 'ISL' }] },
    wd: { Toscane: [{ qid: 'Q2', labels: { fr: 'Toscane', it: 'Toscana' }, desc: "région d'Italie", sl: 167, wv: WV(12), lat: 43.45, lon: 11.2 }],
          petra: [{ qid: 'Q3', labels: { fr: 'Pétra', en: 'Petra' }, desc: "ancienne cité nabatéenne située au sud de l'actuelle Jordanie", sl: 117, wv: WV(11), lat: 30.33, lon: 35.44 },
                  { qid: 'Q4', labels: { fr: 'Petra', es: 'Petra' }, desc: 'commune espagnole', sl: 44, wv: [], lat: 39.614, lon: 3.112 }],
          'ile maurice': [{ qid: 'Q5', labels: { fr: 'Maurice', en: 'Mauritius' }, alias: ['île Maurice'], desc: "État insulaire de l'océan Indien", sl: 285, wv: WV(12), lat: -20.2, lon: 57.5 }] },
    pays: [[43.45, 11.2, 'IT', 'Italie', 'Toscane'], [30.33, 35.44, 'JO', 'Jordanie', "Ma'an"], [-20.2, 57.5, 'MU', 'Maurice', 'Moka']]
  });
  const t = await X.Api.chercher('Toscane');
  assert.equal(t[0].name, 'Toscane'); assert.equal(t[0].cc, 'IT'); assert.match(t[0].type, /Région/);
  assert.equal(t[0].region, '', 'pas « Toscane, Toscane »');
  const p = await X.Api.chercher('petra');
  assert.equal(p[0].name, 'Pétra'); assert.equal(p[0].cc, 'JO'); assert.match(p[0].type, /Site/);
  const m = await X.Api.chercher('ile maurice');
  assert.equal(m[0].cc, 'MU'); assert.match(m[0].type, /Pays/); assert.equal(m[0].ile, true);
});

test('recherche : un autre nom secondaire ne fait pas apparaître un autre lieu (« Petit Paris » = Bucarest)', async () => {
  const X = appli({
    om: { Paris: [{ name: 'Paris', country_code: 'FR', country: 'France', admin1: 'Île-de-France', latitude: 48.85, longitude: 2.35, population: 2138551, feature_code: 'PPLC' }] },
    wd: { Paris: [{ qid: 'Q6', labels: { fr: 'Paris' }, desc: 'capitale de la France', sl: 367, wv: WV(12), lat: 48.857, lon: 2.352 },
                  { qid: 'Q7', labels: { fr: 'Bucarest' }, alias: ['Petit Paris'], desc: 'capitale de la Roumanie', sl: 238, wv: WV(12), lat: 44.43, lon: 26.1 }] }
  });
  const r = await X.Api.chercher('Paris');
  assert.equal(r[0].name, 'Paris'); assert.equal(r[0].cc, 'FR');
  assert.ok(!r.some(x => x.name === 'Bucarest'));
});

test('recherche : dans un voyage au Portugal, Lagos (Portugal) passe devant Lagos (Nigeria)', async () => {
  const rep = {
    om: { Lagos: [{ name: 'Lagos', country_code: 'NG', country: 'Nigeria', admin1: 'Lagos', latitude: 6.454, longitude: 3.395, population: 15388000, feature_code: 'PPLA2' },
                  { name: 'Lagos', country_code: 'PT', country: 'Portugal', admin1: 'Faro', latitude: 37.102, longitude: -8.673, population: 22000, feature_code: 'PPLA2' }] },
    wd: { Lagos: [{ qid: 'Q8', labels: { fr: 'Lagos' }, desc: 'ville du Nigeria', sl: 192, wv: WV(12), lat: 6.456, lon: 3.394 },
                  { qid: 'Q9', labels: { fr: 'Lagos' }, desc: 'ville et municipalité du Portugal', sl: 58, wv: WV(5), lat: 37.103, lon: -8.673 }] }
  };
  assert.equal((await appli(rep).Api.chercher('Lagos'))[0].cc, 'NG');
  const evora = { name: 'Évora', cc: 'PT', lat: 38.57, lon: -7.91 };
  assert.equal((await appli(rep).Api.chercher('Lagos', { pres: [evora] }))[0].cc, 'PT');
});

test('recherche : la page du guide trouvée par Wikidata est gardée jusqu\'au guide', async () => {
  const X = appli({
    om: { Corfu: [{ name: 'Corfou', country_code: 'GR', country: 'Grèce', latitude: 39.6, longitude: 19.85, population: 99134, feature_code: 'ISL' },
                  { name: 'Corfu', country_code: 'US', country: 'États-Unis', admin1: 'New York', latitude: 42.96, longitude: -78.41, population: 695, feature_code: 'PPL' }] },
    wd: { Corfu: [{ qid: 'Q10', labels: { fr: 'Corfou', en: 'Corfu' }, desc: 'île grecque située en mer Ionienne', sl: 100, wv: WV(12), lat: 39.6, lon: 19.87 }] },
    pagesWv: ['Corfou']
  });
  const r = await X.Api.chercher('Corfu');
  assert.equal(r[0].cc, 'GR'); assert.equal(r[0].ile, true); assert.equal(r[0].pageWv, 'Corfou');
  assert.equal((await X.Api.pageGuide(r[0].name, r[0].lat, r[0].lon, [], r[0].pageWv)).title, 'Corfou');
});

test('recherche : étiquettes justes (pas de parc aquatique, pays rempli, territoire ≠ pays)', async () => {
  const X = appli({ om: {
    Paphos: [{ name: 'Paphos', country_code: 'CY', country: 'Chypre', admin1: 'Paphos', latitude: 34.78, longitude: 32.42, population: 35961, feature_code: 'PPLA' },
             { name: 'Paphos Waterpark', country_code: 'CY', country: 'Chypre', admin1: 'Paphos', latitude: 34.743, longitude: 32.442, population: 0, feature_code: 'AMUS' },
             { name: 'Paphos Karting Centre', country_code: 'CY', country: 'Chypre', latitude: 34.749, longitude: 32.438, population: 0, feature_code: 'AMUS' }],
    'iles feroe': [{ name: 'Îles Féroé', country_code: 'FO', latitude: 62, longitude: -7, population: 48497, feature_code: 'PCLD' }] } });
  const p = await X.Api.chercher('Paphos');
  assert.deepEqual(p.map(x => x.name), ['Paphos']);
  const f = await X.Api.chercher('iles feroe');
  assert.ok(f[0].country, 'pays rempli à partir du code FO');
  assert.match(f[0].type, /Territoire/, 'territoire rattaché (PCLD) : pas un « pays »');
  assert.equal(X.window.typeLieu({ code: 'PCLD' }), '🗺️ Territoire');
  assert.equal(X.window.typeLieu({ code: 'PCLI' }), '🗺️ Pays');
  assert.equal(X.window.typeLieu({ code: 'PPL', pop: 0, sl: 184 }), '🏘️ Ville', 'ville connue sans population : pas « village »');
});

test('recherche : pays sans région, doublon « … Municipality » écarté, ville avant la zone du même nom', async () => {
  const X = appli({
    om: { Maurice: [{ name: 'Maurice', country_code: 'MU', country: 'Maurice', admin1: 'Moka', latitude: -20.3, longitude: 57.58, population: 1243741, feature_code: 'PCLI' }],
          Paphos: [{ name: 'Paphos', country_code: 'CY', country: 'Chypre', admin1: 'Paphos', latitude: 34.777, longitude: 32.425, population: 35961, feature_code: 'PPLA' },
                   { name: 'Paphos Municipality', country_code: 'CY', country: 'Chypre', admin1: 'Paphos', latitude: 34.774, longitude: 32.423, population: 0, feature_code: 'PPL' }],
          Zanzibar: [{ name: 'Zanzibar Archipelago', country_code: 'TZ', country: 'Tanzanie', latitude: -5.643, longitude: 39.545, population: 0, feature_code: 'ISLS' },
                     { name: 'Zanzibar', country_code: 'TZ', country: 'Tanzanie', admin1: 'Zanzibar Urbain/Ouest', latitude: -6.164, longitude: 39.198, population: 709809, feature_code: 'PPLA' }] },
    wd: { Zanzibar: [{ qid: 'Q20', labels: { fr: 'archipel de Zanzibar', en: 'Zanzibar Archipelago' }, alias: ['Zanzibar'], desc: "archipel de l'océan Indien", sl: 62, wv: WV(8), lat: -5.643, lon: 39.545 },
                     { qid: 'Q21', labels: { fr: 'Zanzibar', en: 'Zanzibar City' }, desc: 'ville de Tanzanie', sl: 66, wv: WV(3), lat: -6.165, lon: 39.199 }] }
  });
  const m = await X.Api.chercher('Maurice');
  assert.equal(m[0].region, '', 'pas « Moka » pour un pays entier');
  const p = await X.Api.chercher('Paphos');
  assert.deepEqual(p.map(x => x.name), ['Paphos']);
  const z = await X.Api.chercher('Zanzibar');
  assert.equal(z[0].code, 'PPLA', 'la ville, pas l\'archipel');
  assert.ok(z.some(x => /^ISL/.test(x.code)), 'l\'archipel reste proposé');
  assert.equal(z.find(x => /^ISL/.test(x.code)).name, 'archipel de Zanzibar', 'nom français');
});

test('recherche : un lieu qui ne porte le nom tapé qu\'en partie ne passe pas devant le lieu du nom exact (Monaco ≠ Munich)', async () => {
  const X = appli({
    om: { Monaco: [{ name: 'Monaco', country_code: 'MC', country: 'Monaco', latitude: 43.737, longitude: 7.421, population: 32965, feature_code: 'PPLC' }] },
    wd: { Monaco: [{ qid: 'Q30', labels: { fr: 'Munich', it: 'Monaco di Baviera' }, desc: "ville d'Allemagne, capitale de la Bavière", sl: 240, wv: WV(12), lat: 48.138, lon: 11.575 },
                   { qid: 'Q31', labels: { fr: 'Monaco' }, desc: "cité-État d'Europe", sl: 61, wv: WV(1), lat: 43.737, lon: 7.421 }] }
  });
  const r = await X.Api.chercher('Monaco');
  assert.equal(r[0].name, 'Monaco');
});

/* ---------- Centre et nature de la destination (région, île, ville décalée) ---------- */
/* Appli avec plan.js, sans réseau : rep(u, params) donne la réponse JSON d'une adresse, ou rien (= erreur réseau). */
function appliPlan(rep = () => null){
  const X = charger(['data.js', 'culture.js', 'api.js', 'plan.js'], ['window', 'norm']);
  X.window.fetch = u => {
    const v = rep(String(u), new URL(String(u)).searchParams);
    return v ? Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(v) }) : Promise.reject(new Error('pas de réseau pendant les tests'));
  };
  return X;
}
/* Page d'une île inventée, écrite comme sur Wikivoyage : villes en modèles {{Ville}}, autres destinations en gras. */
const PAGE_ILE = `Une grande île.
== Comprendre ==
Une île montagneuse.
== Villes ==
* {{Ville
| nom=[[Portville]] | wikidata=Q901 | latitude=40.30 | longitude=20.10
| description=La capitale de l'île.
}}
* {{Ville
| nom=[[Petiteville]] | wikidata=Q902 | latitude=40.10 | longitude=20.60
| description=Un village de pêcheurs.
}}
* {{Ville
| nom=[[Loinville]] | wikidata=Q903 | latitude=42.40 | longitude=20.10
| description=Tout au nord.
}}
== Autres destinations ==
* '''Grand Palais antique''', ruines célèbres à 2 km de Portville.
* [[Gastronomie de l'île]]
== Aux environs ==
* {{Destination
| nom=[[Île voisine]] | latitude=40.00 | longitude=19.70
| description=En bateau.
}}
`;

test('région ou île : les villes et sites du guide sont lus (modèles Ville/Destination, noms en gras)', () => {
  const X = appliPlan();
  const g = X.Guide.parse(PAGE_ILE);
  const d = X.Plan.destsDuGuide(g);
  assert.deepEqual(JSON.parse(JSON.stringify(d.map(x => x.nom))), ['Portville', 'Petiteville', 'Loinville', 'Grand Palais antique'], 'pas la page de gastronomie');
  assert.equal(d[0].lat, 40.30); assert.equal(d[0].ville, true); assert.equal(d[3].ville, false);
  assert.equal(X.Plan.etendue(g), true);
  /* Une page de ville (rubriques Voir, Aux environs) n'est pas une région. */
  const ville = X.Guide.parse('Intro.\n== Voir ==\n* {{voir | nom=Cathédrale | latitude=1 | longitude=1}}\n== Aux environs ==\n* {{Destination | nom=[[Ailleurs]] | latitude=1.2 | longitude=1.2}}\n');
  assert.equal(X.Plan.etendue(ville), false);
});

test('région ou île : la ville principale sert de base, les autres villes et sites deviennent des excursions', async () => {
  const X = appliPlan((u, p) => {
    /* Notoriété des villes (nombre de Wikipédia) : Petiteville est la plus connue, mais Portville est la capitale. */
    if(p.get('action') === 'wbgetentities'){ const n = { Q901: 40, Q902: 60, Q903: 30 }; const e = {}; p.get('ids').split('|').forEach(q => { e[q] = { sitelinks: Object.fromEntries(Array.from({ length: n[q] || 0 }, (_, i) => ['w' + i + 'wiki', {}])) }; }); return { entities: e }; }
    /* Position du site cité en gras : l'article de Wikipédia du même nom. */
    if(u.includes('fr.wikipedia.org') && p.get('titles')) return { query: { pages: [{ title: 'Grand Palais antique', coordinates: [{ lat: 40.31, lon: 20.12 }], pageprops: { wikibase_item: 'Q904' } }] } };
    return null;
  });
  const g = X.Guide.parse(PAGE_ILE);
  const D = { name: 'Grande Île', lat: 40.6, lon: 20.4, nature: 'ile', ile: true };
  const r = await X.Api.baseEtendue(g, D, []);
  assert.equal(r.base.nom, 'Portville', 'la capitale passe devant une ville un peu plus connue');
  const env = X.Plan.environs(g, { etendu: true, centre: r.base, exclure: [D.name, r.base.nom], dests: r.dests });
  const noms = env.map(e => e.nom);
  assert.ok(noms.includes('Petiteville'), 'les autres villes de l\'île');
  assert.ok(!noms.includes('Portville'), 'pas la ville où l\'on dort');
  assert.ok(!noms.includes('Loinville'), 'à plus de 150 km : pas une excursion d\'un jour');
  assert.ok(!noms.includes('Grand Palais antique'), 'à 2 km : une visite de la ville, pas une excursion');
  assert.ok(!noms.some(n => /Gastronomie/.test(n)));
  assert.ok(env.filter(e => e.nom !== 'Île voisine').every(e => e.region), 'excursions marquées « région »');
  /* Le programme : on dort à Portville, ses lieux y sont visités, les autres jours partent en excursion (pas de « Journée libre »). */
  const lieux = Array.from({ length: 8 }, (_, i) => ({ id: 'l' + i, nom: 'Lieu ' + i, cat: 'monument', rang: 100 - i, lat: 40.30 + (i % 3) * 0.004, lon: 20.10 + Math.floor(i / 3) * 0.004, src: 'guide' }));
  const prog = X.Plan.programme({ lieux, restos: [], sorties: [], cafes: [], jours: 3, profil: { rythme: 'equilibre' }, centre: { lat: D.lat, lon: D.lon }, environs: env });
  assert.ok(prog.some(j => j.matin && j.matin.concat(j.aprem).length), 'des visites à Portville, malgré le point de l\'île à 40 km');
  assert.ok(prog.filter(j => j.excursion).length >= 1);
  assert.ok(!prog.some(j => j.libre && !j.demi), 'pas de journée libre');
});

test('flânerie : jamais « Flâner dans <île> » au milieu de l\'île, toujours pour un village', () => {
  const X = appliPlan();
  const ile = X.Plan.flanerie([], { name: 'Grande Île', lat: 40.6, lon: 20.4, nature: 'ile' });
  assert.equal(ile.length, 0);
  const lac = X.Plan.flanerie([], { name: 'Lac Bleu', lat: 45, lon: 10, type: '🌊 Site naturel' });
  assert.equal(lac.length, 0);
  const village = X.Plan.flanerie([], { name: 'Petit Village', lat: 45, lon: 10, type: '🏡 Village' });
  assert.equal(village[0].nom, 'Flâner dans Petit Village');
});

test('centre : recalé sur le cœur des lieux quand le point de la ville en est loin, jamais sinon', () => {
  const X = appliPlan();
  /* 10 lieux du guide groupés à 6 km à l'est du point de la ville (Sarajevo). */
  const coeur = Array.from({ length: 10 }, (_, i) => ({ id: 'c' + i, nom: 'Monument ' + i, rang: 120 - i, src: 'guide', lat: 43.859 + (i % 3) * 0.002, lon: 18.43 + Math.floor(i / 3) * 0.002 }));
  const c = X.Plan.centreReel(coeur, { lat: 43.849, lon: 18.356 });
  assert.ok(c.recentre && X.distKm(c.lat, c.lon, 43.86, 18.432) < 0.6, 'centre au cœur des monuments');
  /* Point déjà au milieu des lieux (Paris) : on ne bouge pas. */
  const ici = coeur.map(l => Object.assign({}, l, { lat: l.lat - 0.01, lon: l.lon - 0.074 }));
  const p = { lat: 43.85, lon: 18.358 };
  assert.equal(X.Plan.centreReel(ici, p), p);
  /* Sans guide, un groupe de lieux d'une autre ville à 8 km n'attire pas le centre (Castellammare n'est pas Positano). */
  const autreVille = coeur.map(l => Object.assign({}, l, { src: 'wp', lat: l.lat + 0.07 }));
  const pos = { lat: 43.859, lon: 18.43 };
  assert.equal(X.Plan.centreReel(autreVille.concat([{ id: 'x', nom: 'Église', rang: 50, src: 'wp', lat: 43.859, lon: 18.431 }, { id: 'y', nom: 'Place', rang: 50, src: 'wp', lat: 43.8595, lon: 18.4305 }]), pos), pos);
  /* Le programme utilise ce vrai centre : les deux demi-journées ne restent plus vides. */
  const prog = X.Plan.programme({ lieux: coeur, restos: [], sorties: [], cafes: [], jours: 2, profil: { rythme: 'intense' }, centre: { lat: 43.849, lon: 18.356 }, debutH: 10.75, finH: 16.4 });
  assert.ok(prog.every(j => j.matin && j.matin.concat(j.aprem).length > 0), 'arrivée et départ avec des visites');
});

/* Lieux inventés groupés autour d'un point (n lieux, durée de visite courte). */
const lieuxAutour = (lat, lon, n, pre = 'Lieu') => Array.from({ length: n }, (_, i) => ({ id: pre + i, nom: pre + ' ' + i, cat: 'monument', rang: 100 - i, lat: lat + (i % 3) * 0.002, lon: lon + Math.floor(i / 3) * 0.002, src: 'guide' }));

test('site naturel : visité depuis sa ville d\'appui, le site lui-même reste au programme (journée entière)', () => {
  const X = appliPlan();
  const D = { name: 'Gorges du Bleu', lat: 43.74, lon: 6.36, nature: 'nature', type: '🌊 Site naturel', desc: 'canyon de France' };
  const base = { nom: 'Bourgbleu', page: null, lat: 43.85, lon: 6.22 };
  const s = X.Plan.sources({ D, guide: null, near: [], osm: [], vois: [], base, nearB: [], osmB: [] });
  assert.equal(s.environs[0].nom, 'Gorges du Bleu', 'la destination devient la 1re excursion');
  assert.ok(s.environs[0].coeur);
  /* Arrivée en début d'après-midi, départ en fin de matinée : la seule journée pleine va au site, la ville d'appui aux demi-journées. */
  const lieux = lieuxAutour(43.85, 6.22, 6);
  const prog = X.Plan.programme({ lieux, restos: [], sorties: [], cafes: [], jours: 3, profil: { rythme: 'equilibre' }, centre: { lat: base.lat, lon: base.lon }, environs: s.environs, debutH: 13.5, finH: 13.5 });
  assert.equal(prog[1].excursion && prog[1].excursion.nom, 'Gorges du Bleu');
  assert.ok(prog[0].matin && prog[0].matin.concat(prog[0].aprem).length, 'la ville d\'appui se visite à l\'arrivée');
  /* Une île, elle, ne devient pas sa propre excursion. */
  const ile = X.Plan.sources({ D: { name: 'Grande Île', lat: 40.6, lon: 20.4, nature: 'ile', ile: true }, guide: null, near: [], osm: [], vois: [], base: { nom: 'Portville', lat: 40.3, lon: 20.1 }, nearB: [], osmB: [] });
  assert.ok(!ile.environs.some(e => e.nom === 'Grande Île'));
});

test('excursions : une petite ville d\'appui se visite aux demi-journées, les journées pleines partent en excursion', () => {
  const X = appliPlan();
  /* 5 lieux (moins d'une journée), 4 jours dont arrivée à midi et départ l'après-midi. */
  const lieux = lieuxAutour(40.63, 14.6, 5);
  const environs = [{ nom: 'Grande Ville', lat: 40.85, lon: 14.27 }, { nom: 'Île voisine', lat: 40.55, lon: 14.24 }, { nom: 'Site antique', lat: 40.75, lon: 14.49 }];
  const prog = X.Plan.programme({ lieux, restos: [], sorties: [], cafes: [], jours: 4, profil: { rythme: 'equilibre' }, centre: { lat: 40.63, lon: 14.6 }, environs, debutH: 12.4, finH: 14.5 });
  assert.equal(prog.filter(j => j.excursion).length, 2, 'les 2 journées pleines en excursion');
  assert.ok(prog[0].matin && prog[0].matin.concat(prog[0].aprem).length, 'visites le jour de l\'arrivée');
  assert.ok(!prog.some(j => j.libre && !j.demi), 'pas de journée libre');
  /* Sans excursion possible, les lieux restent répartis en ville (rien ne change). */
  const seul = X.Plan.programme({ lieux, restos: [], sorties: [], cafes: [], jours: 4, profil: { rythme: 'equilibre' }, centre: { lat: 40.63, lon: 14.6 }, environs: [], debutH: 12.4, finH: 14.5 });
  assert.equal(seul.filter(j => j.excursion).length, 0);
});

test('excursions : une journée en ville presque vide cède sa place à une excursion', () => {
  const X = appliPlan();
  /* Un gros groupe de lieux au centre, et 2 lieux isolés plus loin qui feraient une journée d'une heure. */
  const lieux = lieuxAutour(35.34, 25.13, 9).concat(lieuxAutour(35.30, 25.16, 2, 'Loin').map(l => Object.assign(l, { rang: 60 })));
  const environs = [{ nom: 'Ville A', lat: 35.37, lon: 24.47 }, { nom: 'Ville B', lat: 35.19, lon: 25.71 }, { nom: 'Ville C', lat: 35.0, lon: 24.8 }];
  const prog = X.Plan.programme({ lieux, restos: [], sorties: [], cafes: [], jours: 5, profil: { rythme: 'cool' }, centre: { lat: 35.34, lon: 25.13 }, environs });
  const H = X.Plan.HORAIRES.cool, budget = ((H.midi - H.deb) + (H.fin - H.apres)) * 60;
  prog.filter(j => j.matin && !j.demi).slice(1).forEach(j => {
    const t = j.matin.concat(j.aprem).reduce((s, p) => s + X.Plan.temps(p), 0);
    assert.ok(t >= budget * 0.55, `journée ${j.n} trop légère (${t} min) alors qu'il reste des excursions`);
  });
});

test('excursions d\'une région : classées par attrait pour les voyageurs (guides Wikivoyage), sans océan ni page de liste', async () => {
  const X = appliPlan((u, p) => {
    if(p.get('action') === 'wbgetentities'){
      /* Q911 : grosse ville administrative (beaucoup de Wikipédia, peu de guides) ; Q912 : village touristique ; Q913 : un océan. */
      const f = { Q910: [100, 14, 'chef-lieu'], Q911: [90, 3, 'commune italienne'], Q912: [60, 15, 'commune italienne'], Q913: [200, 12, 'océan de la Terre'], Q914: [12, 12, 'page de liste de Wikimédia'] };
      const e = {};
      p.get('ids').split('|').forEach(q => { const [sl, wv, desc] = f[q] || [0, 0, '']; const s = {}; for(let i = 0; i < sl; i++) s['w' + i + 'wiki'] = {}; for(let i = 0; i < wv; i++) s['v' + i + 'wikivoyage'] = {}; e[q] = { sitelinks: s, descriptions: { fr: { value: desc } } }; });
      return { entities: e };
    }
    return null;
  });
  const g = X.Guide.parse(`Région.
== Villes ==
* {{Ville | nom=[[Capitale]] | wikidata=Q910 | latitude=41.10 | longitude=16.87 | description=La capitale.}}
* {{Ville | nom=[[Grosseville]] | wikidata=Q911 | latitude=41.23 | longitude=16.30}}
* {{Ville | nom=[[Joliville]] | wikidata=Q912 | latitude=40.78 | longitude=17.24}}
== Autres destinations ==
* {{Destination | nom=[[Océan Bleu]] | wikidata=Q913 | latitude=40.5 | longitude=17.5}}
* {{Destination | nom=[[Liste des sites]] | wikidata=Q914 | latitude=40.9 | longitude=17.0}}
`);
  const D = { name: 'Région Test', lat: 41.0, lon: 16.8, nature: 'region' };
  const r = await X.Api.baseEtendue(g, D, []);
  assert.equal(r.base.nom, 'Capitale');
  const env = X.Plan.environs(g, { etendu: true, centre: r.base, exclure: [D.name, r.base.nom], dests: r.dests });
  const noms = env.map(e => e.nom);
  assert.ok(noms.indexOf('Joliville') >= 0 && noms.indexOf('Joliville') < noms.indexOf('Grosseville'), 'le lieu touristique avant la ville administrative : ' + noms.join(', '));
  assert.ok(!noms.includes('Océan Bleu') && !noms.includes('Liste des sites'), 'ni océan, ni page de liste');
});

test('guide : ni page thématique, ni page de province, et un autre nom de la même page est accepté', async () => {
  const pages = {
    /* Recherche par nom : rien ne s'appelle « Gorges du Bleu » ; la recherche par position trouve une page de cuisine. */
    'Gorges du Bleu': { search: [], geo: [{ title: 'Gastronomie de la région Bleue', length: 9000, coordinates: [{ lat: 43.76, lon: 6.30 }] }] },
    /* La ville d'Agrigente a une page courte ; la province porte le même nom une fois la parenthèse retirée. */
    Agrigente: { search: [{ title: 'Agrigente (province)', length: 3452, index: 1, coordinates: [{ lat: 37.4, lon: 13.6 }] }, { title: 'Agrigente', length: 2295, index: 2, coordinates: [{ lat: 37.31, lon: 13.58 }] }] },
    /* « Zakynthos » mène à la page « Zante » (redirection) placée à 20 km du point de l'île. */
    Zakynthos: { search: [{ title: 'Zante', length: 2189, index: 1, coordinates: [{ lat: 37.78, lon: 20.9 }] }], redir: 'Zante' }
  };
  let nom = '';
  const X = appliPlan((u, p) => {
    if(!u.includes('wikivoyage.org')) return null;
    const P = pages[nom];
    if(p.get('generator') === 'search') return { query: { pages: P.search || [] } };
    if(p.get('generator') === 'geosearch') return { query: { pages: P.geo || [] } };
    if(p.get('titles')) return P.redir ? { query: { redirects: [{ from: nom, to: P.redir }], pages: [{ title: P.redir }] } } : { query: { pages: [{ title: nom, missing: true }] } };
    return null;
  });
  nom = 'Gorges du Bleu';
  assert.equal((await X.Api.pageGuide(nom, 43.759, 6.31)).title, null, 'pas de page de cuisine comme guide');
  nom = 'Agrigente';
  assert.equal((await X.Api.pageGuide(nom, 37.31, 13.58)).title, 'Agrigente', 'la ville, pas la province');
  nom = 'Zakynthos';
  assert.equal((await X.Api.pageGuide(nom, 37.75, 20.75)).title, 'Zante');
});

/* ---------- Lieux proposés ---------- */
const wpLieu = (title, desc, sites, lat, lon, extra) => Object.assign({ title, desc, sites, lat, lon, qid: 'Q' + Math.abs([...title].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)), lang: '', taille: 20000 }, extra || {});
const VILLE = { lat: 40.355, lon: 18.172, nom: 'Lecce' };

test('lieux : le premier mot de la description décide de ce qu\'est un lieu (rue, bataille, diocèse, salon, quartier)', () => {
  const X = appliPlan();
  const n = t => X.Plan.natureLieu(t);
  assert.equal(n('Rue à Kyoto, au Japon'), 'rue');
  assert.equal(n('bataille en janvier 1868'), 'evenement');
  assert.equal(n('diocèse de l\'Église catholique'), 'institution');
  assert.equal(n('salon horloger international'), 'evenement');
  assert.equal(n('Cathédrale orthodoxe, siège du diocèse'), 'lieu', 'la cathédrale d\'abord, pas le diocèse');
  assert.equal(n('quartier de l\'arrondissement de Jongno-gu'), 'quartier', 'pas rejeté pour « arrondissement »');
  assert.equal(n('salle de concert dans le centre historique'), 'fonctionnel', 'une salle de concert se visite seulement si elle est connue');
  assert.equal(n('palais présidentiel'), 'exterieur');
  assert.equal(n('parc des expositions'), 'loisir');
  assert.equal(n('sommet des Alpes bernoises'), 'sommet');
  assert.equal(n('Palais Omnisports AccorHotels Arena'), 'loisir', 'une salle de sport n\'est pas un palais');
  assert.equal(n('Regional Tours & Safari'), 'commerce');
  assert.equal(n('pont sur la rivière'), 'lieu');
  assert.equal(X.Plan.catDe('musée d\'art à Hambourg'), 'musee', 'une Kunsthalle est un musée, pas un marché');
  assert.equal(X.Plan.categorie('Cathédrale Saint-Basile-le-Grand', '', []), 'monument', '« Basile » ne contient pas « île »');
});

test('lieux : monuments italiens sans description gardés ; rues, gares, batailles, diocèses, sommets et notions écartés', () => {
  const X = appliPlan();
  const near = [
    wpLieu('Amphithéâtre de Lecce', '', 5, 40.353, 18.172), wpLieu('Porta Napoli (Lecce)', '', 4, 40.356, 18.168), wpLieu('Teatro Apollo (Lecce)', '', 2, 40.354, 18.17),
    wpLieu('Oike-dōri', 'rue à Kyoto, au Japon', 5, 40.355, 18.173), wpLieu('Gare de Lecce', 'gare ferroviaire italienne', 9, 40.346, 18.166),
    wpLieu('Bataille de Lecce', 'bataille navale', 18, 40.357, 18.175), wpLieu('Fouille archéologique', '', 46, 40.354, 18.174),
    wpLieu('Diocèse de Lecce', 'diocèse de l\'Église catholique', 20, 40.355, 18.171), wpLieu('Kleines Schreckhorn', 'sommet des Alpes bernoises', 12, 40.36, 18.18),
    wpLieu('Cimetière de Lecce', 'cimetière en Italie', 3, 40.36, 18.17), wpLieu('Insa-dong', 'quartier de l\'arrondissement de Jongno-gu', 14, 40.358, 18.17),
    wpLieu('Cavallino', 'commune italienne', 51, 40.31, 18.2), wpLieu('Paglia', '', 10, 40.36, 18.18, { types: 'rivière|river' }),
    wpLieu('Schreckhorn', '', 31, 40.41, 18.2, { types: 'montagne|mountain' }), wpLieu('Royaume de Bulgarie', 'Ancien État, 1908 à 1946', 57, 40.356, 18.172),
    wpLieu('Révolution égyptienne de 2011', 'soulèvement populaire en Égypte', 64, 40.354, 18.172)
  ];
  const noms = X.Plan.lieux(null, near, VILLE).map(l => l.nom);
  ['Amphithéâtre de Lecce', 'Porta Napoli', 'Teatro Apollo', 'Insa-dong'].forEach(x => assert.ok(noms.includes(x), x + ' gardé : ' + noms));
  ['Oike-dōri', 'Gare de Lecce', 'Bataille de Lecce', 'Fouille archéologique', 'Diocèse de Lecce', 'Kleines Schreckhorn', 'Cimetière de Lecce',
    'Cavallino', 'Paglia', 'Schreckhorn', 'Royaume de Bulgarie', 'Révolution égyptienne de 2011'].forEach(x => assert.ok(!noms.includes(x), x + ' écarté'));
  assert.ok(X.Plan.pasUnLieu('Gare de Lecce', 'gare ferroviaire italienne') && !X.Plan.pasUnLieu('Porta Napoli (Lecce)', ''));
});

test('lieux : la fiche du guide sans position prend celle de l\'article de Wikipédia du même lieu', () => {
  const X = appliPlan();
  const g = { listings: [
    { type: 'voir', nom: 'Palais du Parlement', desc: 'Le 2e plus grand bâtiment du monde.', lat: null, lon: null, path: ['Voir'] },
    { type: 'voir', nom: 'Château de Nijō', desc: '', lat: null, lon: null, qid: 'Q1013399', sites: 29, path: ['Voir'] }
  ], images: [], sections: [] };
  const near = [wpLieu('Palais du Parlement (Lecce)', 'édifice législatif', 44, 40.36, 18.17), wpLieu('Château de Nijō', 'château au Japon', 29, 40.352, 18.175, { qid: 'Q1013399' })];
  const l = X.Plan.lieux(g, near, VILLE);
  const p = l.find(x => x.nom === 'Palais du Parlement'), n = l.find(x => x.nom === 'Château de Nijō');
  assert.equal(l.length, 2, 'pas de doublon : ' + l.map(x => x.nom));
  assert.ok(p.lat != null && n.lat != null, 'positions reprises de Wikipédia');
  assert.equal(p.src, 'guide');
  assert.equal(p.sites, 44, 'notoriété reprise');
});

test('lieux : doublons sous deux noms fusionnés, lieux différents tout proches gardés', () => {
  const X = appliPlan();
  const P = X.Plan;
  assert.ok(P.memeNom('Cathédrale Saint-Alexandre-Nevski de Sofia', 'Cathédrale Alexandre-Nevski', 'Sofia'));
  assert.ok(!P.memeNom('Théâtre grec archaïque', 'Théâtre grec', 'Syracuse', 0.14));
  assert.ok(P.memeNom('Temples de Karnak', 'Karnak', 'Louxor', 0.1));
  assert.ok(!P.memeNom('Temples de Karnak', 'Karnak', 'Louxor', 2));
  const g = { listings: [
    { type: 'voir', nom: 'Théâtre grec archaïque', desc: 'Petit théâtre plus ancien.', lat: 37.0753, lon: 15.2735, path: ['Voir'] },
    { type: 'voir', nom: 'Théâtre grec', desc: 'Le grand théâtre.', lat: 37.0760, lon: 15.2751, qid: 'Q1058967', sites: 14, path: ['Voir'] }
  ], images: [], sections: [] };
  const l = P.lieux(g, [wpLieu('Théâtre grec de Syracuse', '', 14, 37.0761, 15.2750, { qid: 'Q1058967' })], { lat: 37.075, lon: 15.287, nom: 'Syracuse' });
  assert.equal(l.map(x => x.nom).sort().join(' | '), 'Théâtre grec | Théâtre grec archaïque');
});

test('lieux : une partie d\'un ensemble est vue pendant la visite de l\'ensemble (Karnak), pas une 2e fois', () => {
  const X = appliPlan();
  const near = [
    wpLieu('Temples de Karnak', 'complexe de temples', 60, 25.718, 32.657, { qid: 'Q1', types: 'complexe de temples|site archéologique' }),
    wpLieu('Enceinte d\'Amon-Rê', 'temple égyptien', 20, 25.719, 32.658, { qid: 'Q2', parents: ['Q1'] }),
    wpLieu('Temple de Louxor', 'temple égyptien', 55, 25.700, 32.639, { qid: 'Q3' })
  ];
  const l = X.Plan.lieux(null, near, { lat: 25.69, lon: 32.64, nom: 'Louxor' });
  const k = l.find(x => x.nom === 'Temples de Karnak');
  assert.ok(!l.some(x => /Amon/.test(x.nom)), 'l\'enceinte n\'est plus une visite à part');
  assert.ok(/Sur place : Enceinte d'Amon-Rê/.test(k.desc));
  assert.ok(X.Plan.duree(k) >= 150, 'un grand site demande du temps, obtenu ' + X.Plan.duree(k));
  assert.ok(l.some(x => x.nom === 'Temple de Louxor'));
});

test('lieux : institutions vues de l\'extérieur, commerces et activités hors programme, noms français', () => {
  const X = appliPlan();
  const g = { listings: [
    { type: 'voir', nom: 'La Cour Européenne des Droits de l\'Homme', desc: 'Bâtiment de Richard Rogers.', lat: 48.596, lon: 7.774, qid: 'Q11', sites: 80, wdDesc: 'juridiction internationale', path: ['Voir'] },
    { type: 'voir', nom: 'Cathédrale Notre-Dame', desc: 'Chef-d\'œuvre gothique.', lat: 48.5818, lon: 7.7509, qid: 'Q12', sites: 60, path: ['Voir'] },
    { type: 'voir', nom: 'Camlurs Restaurant', desc: '', lat: 48.58, lon: 7.75, path: ['Voir'] },
    { type: 'faire', nom: 'Balade en pousse-pousse', desc: '', lat: 48.58, lon: 7.75, path: ['Faire'] },
    { type: 'faire', nom: 'Plage de la Citadelle', desc: '', lat: 48.58, lon: 7.76, path: ['Faire'] },
    { type: 'voir', nom: 'Le parlement', desc: '', lat: 48.59, lon: 7.77, qid: 'Q13', nomFr: 'Binnenhof', sites: 30, path: ['Voir'] },
    { type: 'voir', nom: 'Ateneul Român', desc: '', lat: 48.585, lon: 7.755, qid: 'Q14', nomFr: 'Athénée roumain', qidCherche: 'nom', sites: 30, path: ['Voir'] },
    { type: 'voir', nom: 'San Francesco, Strasbourg', desc: '', lat: 48.583, lon: 7.752, path: ['Voir'] },
    { type: 'voir', nom: 'Drinkies', desc: 'Magasin vendant de l\'alcool.', lat: 48.58, lon: 7.75, path: ['Voir'] },
    { type: 'faire', nom: 'Fouille archéologique', desc: '', lat: 48.58, lon: 7.75, notion: true, path: ['Faire'] },
    { type: 'voir', nom: 'Plaza de armas', desc: '', lat: 48.581, lon: 7.751, notion: true, path: ['Voir'] },
    { type: 'voir', nom: 'Go Bus - Le Caire / Louxor', desc: '', lat: 30.06, lon: 31.25, path: ['Voir'] }
  ], images: [], sections: [] };
  const l = X.Plan.lieux(g, [], { lat: 48.5839, lon: 7.7455, nom: 'Strasbourg' });
  const cedh = l.find(x => /Cour/.test(x.nom)), cath = l.find(x => /Cathédrale/.test(x.nom));
  assert.ok(cedh.exterieur && X.Plan.duree(cedh) <= 20 && cedh.rang < cath.rang, 'institution : de l\'extérieur, après la cathédrale');
  assert.ok(l.find(x => x.nom === 'Camlurs Restaurant').activite);
  assert.ok(l.find(x => x.nom === 'Balade en pousse-pousse').activite);
  assert.ok(!l.find(x => x.nom === 'Plage de la Citadelle').activite);
  assert.ok(l.find(x => x.nom === 'Drinkies').activite, 'le texte du guide dit que c\'est un magasin');
  assert.ok(l.find(x => x.nom === 'Fouille archéologique').activite, 'une notion, pas un lieu');
  assert.ok(!l.find(x => x.nom === 'Plaza de armas').activite, 'une place reste un lieu');
  assert.ok(!l.some(x => /Go Bus/.test(x.nom)), 'une fiche à des centaines de km est écartée');
  ['Binnenhof', 'Athénée roumain', 'San Francesco'].forEach(n => assert.ok(l.some(x => x.nom === n), n + ' : ' + l.map(x => x.nom)));
});

test('lieux : un site connu à l\'écart devient une excursion, et la journée commence par le lieu phare', () => {
  const X = appliPlan();
  const g = { listings: lieuxAutour(66.5, 25.72, 6).map(l => Object.assign({ type: 'voir', desc: 'x', path: ['Voir'] }, l))
    .concat([{ type: 'voir', nom: 'Village du père Noël', desc: 'Le village du père Noël.', lat: 66.56, lon: 25.87, qid: 'Q135379', sites: 28, path: ['Voir'] }]), images: [], sections: [] };
  const s = X.Plan.sources({ D: { name: 'Rovaniemi', lat: 66.5, lon: 25.72 }, guide: g, near: [], osm: [], vois: [] });
  assert.equal(s.environs[0].nom, 'Village du père Noël');
  assert.ok(!s.lieux.some(l => l.nom === 'Village du père Noël'));
  /* Ordre de visite : la cathédrale (bien plus connue) ouvre la journée quand cela n'allonge pas la marche. */
  const j = [{ nom: 'Mosquée', rang: 80, lat: 50.95, lon: 6.95 }, { nom: 'Petite église', rang: 85, lat: 50.944, lon: 6.955 }, { nom: 'Cathédrale', rang: 160, lat: 50.941, lon: 6.958 }];
  assert.equal(X.Plan.ordonner(j, { lat: 50.94, lon: 6.96 })[0].nom, 'Cathédrale');
});

test('lieux (reprise) : non-lieux et lieux sans intérêt reconnus d\'après ce qu\'ils sont, sans liste de lieux', () => {
  const X = appliPlan();
  const P = X.Plan, n = t => P.natureLieu(t);
  assert.equal(n('libre consortium communal d\'Italie'), 'admin');
  assert.equal(n('dépression géologique des Carpates'), 'geologie');
  assert.equal(n('deuxième et dernier étage géologique du Pliocène'), 'geologie');
  assert.equal(n('Zakopane-Gubałówka transmitter'), 'transport');
  assert.ok(P.typeNonLieu('lighthouse|range light', 1), 'un feu d\'alignement n\'est pas un phare à visiter');
  assert.equal(n('Comune in Sicily, Italy'), 'localite');
  assert.equal(n('bibliothèque municipale'), 'fonctionnel');
  assert.equal(n('Hôtel de ville de Rovaniemi'), 'fonctionnel');
  assert.ok(!['commerce', 'fonctionnel'].includes(n('Hôtel de Sully')), 'un hôtel particulier n\'est ni un hôtel ni une mairie');
  assert.equal(n('hôtel particulier du XVIIe siècle'), 'lieu');
  assert.ok(P.typeNonLieu('hotel|hôtel', 2), 'un hôtel peu connu');
  assert.ok(!P.typeNonLieu('hotel|hôtel', 60), 'un hôtel célèbre peut rester');
  assert.ok(P.typeNonLieu('patrimoine culturel|stadium|stade', 43), 'un stade de football');
  assert.ok(!P.typeNonLieu('amphithéâtre romain|arena', 40), 'des arènes romaines');
  assert.equal(n('mésorégion'), 'geologie');
  assert.ok(!P.lieux(null, [wpLieu('4711 (parfum)', '', 14, 40.355, 18.172, { types: 'eau de cologne' })], VILLE).length, 'la parenthèse dit un parfum');
  const near = [
    wpLieu('Belmond Palacio Nazarenas', '', 2, 40.355, 18.171, { types: 'hotel|hôtel' }),
    wpLieu('Bibliothèque principale de Lecce', '', 6, 40.356, 18.172, { types: 'bibliothèque|library' }),
    wpLieu('Bibliothèque nationale Zanardelli', '', 60, 40.357, 18.172, { types: 'bibliothèque|library' }),
    wpLieu('Sub-Tatra Trench', 'dépression géologique', 12, 40.354, 18.173),
    wpLieu('Basilique Santa Croce (Lecce)', 'basilique', 20, 40.353, 18.171)
  ];
  const l = P.lieux(null, near, VILLE);
  const noms = l.map(x => x.nom);
  ['Belmond Palacio Nazarenas', 'Bibliothèque principale de Lecce', 'Sub-Tatra Trench'].forEach(x => assert.ok(!noms.includes(x), x));
  assert.ok(noms.includes('Bibliothèque nationale Zanardelli') && noms.includes('Basilique Santa Croce'), noms.join(', '));
  /* Le musée Carnavalet n'est pas un carnaval. */
  const g = { listings: [{ type: 'voir', nom: 'Musée Carnavalet', desc: 'Musée d\'histoire.', lat: 40.355, lon: 18.172, path: ['Voir'] },
    { type: 'voir', nom: 'Bibliothèque de la ville', desc: 'Belle salle.', lat: 40.356, lon: 18.172, qid: 'Q77', sites: 4, path: ['Voir'] },
    { type: 'voir', nom: 'Cathédrale', desc: 'La cathédrale.', lat: 40.35, lon: 18.17, qid: 'Q78', sites: 4, path: ['Voir'] }], images: [], sections: [] };
  const lg = P.lieux(g, [], VILLE);
  assert.ok(!lg.find(x => x.nom === 'Musée Carnavalet').activite);
  assert.ok(lg.find(x => /Biblioth/.test(x.nom)).rang < lg.find(x => x.nom === 'Cathédrale').rang - 30, 'une bibliothèque peu connue passe après');
});

test('lieux (reprise) : même lieu sous deux noms (nom du pays, « Saints »), parc archéologique regroupé, noms', () => {
  const X = appliPlan();
  const P = X.Plan;
  assert.ok(P.memeNom('Bibliothèque Nationale de Bulgarie "St. Cyrille et St. Methode"', 'Bibliothèque nationale Saints-Cyrille-et-Méthode', 'Sofia Bulgarie'));
  assert.ok(!P.memeNom('Théâtre grec archaïque', 'Théâtre grec', 'Syracuse Italie', 0.14), 'deux lieux différents restent deux');
  const g = { listings: [{ type: 'voir', nom: 'Bibliothèque Nationale de Bulgarie "St. Cyrille et St. Methode"', desc: 'x', path: ['Voir'] }], images: [], sections: [] };
  const l = P.lieux(g, [wpLieu('Bibliothèque nationale Saints-Cyrille-et-Méthode', '', 26, 42.694, 23.335, { types: 'bibliothèque nationale' })], { lat: 42.697, lon: 23.322, nom: 'Sofia', pays: 'Bulgarie' });
  assert.equal(l.length, 1, l.map(x => x.nom).join(' | '));
  /* Un parc archéologique contient les vestiges tout proches, même sans lien Wikidata. */
  const near = [
    wpLieu('Parc archéologique de Néapolis', 'parc archéologique', 7, 37.075, 15.2778, { types: 'parc archéologique' }),
    wpLieu('Théâtre grec de Syracuse', '', 14, 37.0761, 15.2750, { types: 'site archéologique|théâtre grec' }),
    wpLieu('Oreille de Denys', 'grotte artificielle', 19, 37.0767, 15.2765, { types: 'grotte' }),
    wpLieu('Cathédrale de Syracuse', 'cathédrale', 20, 37.0597, 15.2933)
  ];
  const s = P.lieux(null, near, { lat: 37.07, lon: 15.28, nom: 'Syracuse' });
  const parc = s.find(x => /Néapolis/.test(x.nom));
  assert.ok(parc && parc.inclus && parc.inclus.length === 2, s.map(x => x.nom).join(' | '));
  assert.ok(s.some(x => /Cathédrale/.test(x.nom)));
  /* Noms : graphie voisine de la ville, mot anglais qui dit ce qu'est le lieu, nom ambigu précisé. */
  assert.equal(P.nomPropre('Church of San Francisco, Cusco', 'Cuzco'), 'Church of San Francisco');
  assert.equal(P.franciser('Church of San Francisco'), 'Église de San Francisco');
  assert.equal(P.franciser('Dzhumaya Mosque'), 'Mosquée Dzhumaya');
  assert.equal(P.franciser('Library of Philippopolis'), 'Bibliothèque de Philippopolis');
  assert.equal(P.franciser('Eastern gate of Philippopolis'), 'Porte est de Philippopolis');
  assert.equal(P.franciser('Jaworzynka Valley'), 'Vallée de Jaworzynka');
  assert.equal(P.franciser('Museum of Zakopane Style at Villa Koliba'), 'Museum of Zakopane Style at Villa Koliba', 'pas de franglais');
  assert.equal(P.nomGuide({ nom: 'Église Santa Maria', nomFr: 'église Santa Maria del Popolo', qidCherche: 'nom' }, 'Rome'), 'Église Santa Maria del Popolo');
  assert.equal(P.nomGuide({ nom: 'Santa Maria della Vittoria', nomFr: 'église Santa Maria Della Vittoria de Rome' }, 'Rome'), 'Santa Maria della Vittoria');
});

test('lieux (reprise) : durée d\'après ce qu\'est le lieu et sa notoriété', () => {
  const X = appliPlan();
  const P = X.Plan;
  const pantheon = { nom: 'Panthéon', cat: 'monument', sites: 79, src: 'guide', wdDesc: 'édifice religieux antique à Rome', types: 'site archéologique romain|temple romain' };
  assert.ok(P.duree(pantheon) <= 60, 'un seul édifice : ' + P.duree(pantheon));
  const petit = { nom: 'Colcampata', cat: 'monument', sites: 3, src: 'wp', desc: '', types: 'site archéologique' };
  const grand = { nom: 'Vallée des Temples', cat: 'monument', sites: 60, src: 'guide', types: 'site archéologique|parc archéologique' };
  assert.ok(P.duree(petit) <= 45 && P.duree(grand) >= 150, P.duree(petit) + ' / ' + P.duree(grand));
});

test('programme (reprise) : un lieu très connu mal placé par les zones est quand même vu ; la journée commence par le plus connu', () => {
  const X = appliPlan();
  const P = X.Plan;
  /* Deux journées de petits lieux, et un lieu célèbre au bord d'une zone. */
  const a = lieuxAutour(35.0, 135.76, 8, 'A').map(l => Object.assign(l, { rang: 160, sites: 5 }));
  const b = lieuxAutour(35.03, 135.76, 8, 'B').map(l => Object.assign(l, { rang: 160, sites: 5 }));
  const star = { id: 'star', nom: 'Château célèbre', cat: 'monument', rang: 150, sites: 60, lat: 35.0135, lon: 135.764, src: 'guide' };
  const prog = P.programme({ lieux: a.concat(b, [star]), restos: [], sorties: [], cafes: [], jours: 2, profil: { rythme: 'equilibre' }, centre: { lat: 35.015, lon: 135.76 } });
  const vus = prog.flatMap(j => (j.matin || []).concat(j.aprem || [])).map(p => p.nom);
  assert.ok(vus.includes('Château célèbre'), vus.join(', '));
  const j = [{ nom: 'Mosquée', rang: 90, sites: 8, lat: 18.79, lon: 98.98 }, { nom: 'Petit temple', rang: 95, sites: 9, lat: 18.788, lon: 98.985 }, { nom: 'Grand temple', rang: 100, sites: 18, lat: 18.787, lon: 98.987 }];
  assert.equal(P.ordonner(j, { lat: 18.787, lon: 98.99 })[0].nom, 'Grand temple');
});

test('programme (reprise) : un site célèbre des environs prend la place de la plus faible journée en ville', () => {
  const X = appliPlan();
  const P = X.Plan;
  const zone = (lat, pre, sites) => lieuxAutour(lat, 31.25, 7, pre).map(l => Object.assign(l, { sites, rang: 150 }));
  const lieux = zone(30.04, 'A', 60).concat(zone(30.06, 'B', 30), zone(30.08, 'C', 15), zone(30.10, 'D', 12));
  const env = [{ nom: 'Pyramides', lat: 29.98, lon: 31.13, sl: 90, site: true, texte: '' }, { nom: 'Petite ville', lat: 30.3, lon: 31.3, texte: '' }];
  const prog = P.programme({ lieux, restos: [], sorties: [], cafes: [], jours: 4, profil: { rythme: 'equilibre' }, centre: { lat: 30.06, lon: 31.25 }, environs: env, debutH: 11.6, finH: 15.3 });
  assert.ok(prog.some(j => j.excursion && j.excursion.nom === 'Pyramides'), prog.map(j => j.titre).join(' | '));
  /* La ville reste au programme, à commencer par sa zone la plus connue. */
  assert.ok(prog.some(j => (j.matin || []).concat(j.aprem || []).some(p => /^A /.test(p.nom))), prog.map(j => j.titre).join(' | '));
});

test('programme : une zone de 3 lieux phares passe devant une zone de 7 lieux secondaires', () => {
  const X = appliPlan();
  const phares = [['Louvre', 48.8606, 2.3376], ['Orsay', 48.86, 2.3266], ['Notre-Dame', 48.853, 2.3499]].map(([nom, lat, lon], i) => ({ id: 'p' + i, nom, cat: 'monument', rang: 200, lat, lon, src: 'guide' }));
  const seconds = lieuxAutour(48.842, 2.36, 7, 'Petit').map(l => Object.assign(l, { rang: 150 + l.rang * 0.1 }));
  const prog = X.Plan.programme({ lieux: phares.concat(seconds), restos: [], sorties: [], cafes: [], jours: 1, profil: { rythme: 'equilibre' }, centre: { lat: 48.853, lon: 2.349 } });
  const vus = prog[0].matin.concat(prog[0].aprem).map(p => p.nom);
  assert.ok(vus.includes('Louvre') && vus.includes('Notre-Dame'), vus.join(', '));
});

/* ---------- Lot « planning » : demi-journées, arrivée, départ, excursions, trajets ---------- */
const H_ = (X, r) => X.Plan.HORAIRES[r];
const visitesDe = j => (j.matin || []).concat(j.aprem || []);

test('planning : jours d\'arrivée et de départ jamais vides quand il reste des heures (petite ville)', () => {
  const X = appliPlan();
  /* 13 lieux (comme Lecce) : 2 journées en ville pour 3 jours, arrivée 11 h 30, départ du centre 18 h. */
  const lieux = lieuxAutour(40.35, 18.17, 13);
  const prog = X.Plan.programme({ lieux, restos: [], sorties: [], cafes: [], jours: 3, profil: { rythme: 'equilibre' }, centre: { lat: 40.35, lon: 18.17 }, debutH: 11.5, finH: 18.1 });
  prog.forEach(j => assert.ok(visitesDe(j).length || j.excursion, `J${j.n} vide (${j.titre})`));
  /* Aucun lieu deux fois. */
  const noms = prog.flatMap(j => visitesDe(j).map(p => p.nom));
  assert.equal(new Set(noms).size, noms.length, noms.join(', '));
});

test('planning : tout est déjà vu → une balade dans le centre plutôt qu\'un jour vide', () => {
  const X = appliPlan();
  /* 4 lieux seulement : le jour du départ (vol le soir) n'a plus rien de libre. */
  const lieux = lieuxAutour(37.0, 15.0, 4);
  const prog = X.Plan.programme({ lieux, restos: [], sorties: [], cafes: [], jours: 3, profil: { rythme: 'equilibre' }, centre: { lat: 37.0, lon: 15.0 }, debutH: 12, finH: 18.5 });
  const dernier = prog[prog.length - 1];
  assert.ok(visitesDe(dernier).length, 'jour du départ vide : ' + dernier.titre);
});

test('planning : arrivée en ville le matin, la journée commence à l\'arrivée (pas à 9 h)', () => {
  const X = appliPlan();
  const lieux = lieuxAutour(60.39, 5.32, 30);
  const prog = X.Plan.programme({ lieux, restos: [], sorties: [], cafes: [], jours: 3, profil: { rythme: 'intense' }, centre: { lat: 60.39, lon: 5.32 }, debutH: 10.4, finH: 22 });
  assert.equal(prog[0].hDebut, 10.4);
  const H = H_(X, 'intense'), dispo = ((H.midi - 10.4) + (H.fin - H.apres)) * 60;
  const t = visitesDe(prog[0]).reduce((s, p) => s + X.Plan.temps(p), 0);
  assert.ok(t <= dispo + 25, `J1 trop chargé : ${t} min pour ${dispo} min`);
});

test('planning : des visites courtes remplissent la journée à l\'heure, pas au nombre (5 en cool)', () => {
  const X = appliPlan();
  /* 40 lieux de 30 min : 5 visites ne font que 60 % de la journée. */
  const lieux = lieuxAutour(18.79, 98.98, 40);
  const prog = X.Plan.programme({ lieux, restos: [], sorties: [], cafes: [], jours: 2, profil: { rythme: 'cool' }, centre: { lat: 18.79, lon: 98.98 } });
  const H = H_(X, 'cool'), budget = ((H.midi - H.deb) + (H.fin - H.apres)) * 60;
  prog.forEach(j => {
    const t = visitesDe(j).reduce((s, p) => s + X.Plan.temps(p), 0);
    assert.ok(t >= budget * 0.75, `J${j.n} : ${visitesDe(j).length} visites, ${t} min sur ${budget}`);
  });
});

test('planning : dîner gardé le jour du départ quand on quitte le centre tard, jamais sinon', () => {
  const X = appliPlan();
  const lieux = lieuxAutour(48.58, 7.75, 20);
  const restos = Array.from({ length: 12 }, (_, i) => ({ nom: 'Resto ' + i, lat: 48.58 + (i % 4) * 0.002, lon: 7.75 + Math.floor(i / 4) * 0.002 }));
  const tard = X.Plan.programme({ lieux, restos, sorties: [], cafes: [], jours: 1, profil: { rythme: 'intense' }, centre: { lat: 48.58, lon: 7.75 }, finH: 20.4 });
  assert.ok(tard[0].diner && tard[0].hDiner != null, 'pas de dîner avec un départ du centre à 20 h 25');
  assert.ok(tard[0].hDiner + 1.25 <= 20.4 + 0.01, 'le dîner finit après le départ : ' + tard[0].hDiner);
  const tot = X.Plan.programme({ lieux, restos, sorties: [], cafes: [], jours: 1, profil: { rythme: 'equilibre' }, centre: { lat: 48.58, lon: 7.75 }, finH: 18.9 });
  assert.equal(tot[0].diner, null, 'dîner proposé alors qu\'on part à 18 h 55');
});

test('planning : jamais deux fois la même excursion (même page du guide, deux sources)', () => {
  const X = appliPlan();
  const lieux = lieuxAutour(51.4, -59.1, 4);
  const env = [{ nom: 'Petit-Port', page: 'Petit-Port' }, { nom: 'Bonne-Espérance', page: 'Bonne-Espérance (Québec)' }, { nom: 'Bonne-Espérance', page: 'Bonne-Espérance (Québec)' }, { nom: 'Bonne Espérance', qid: 'Q1', page: null }, { nom: 'Autre', qid: 'Q1' }];
  const prog = X.Plan.programme({ lieux, restos: [], sorties: [], cafes: [], jours: 7, profil: { rythme: 'intense' }, centre: { lat: 51.4, lon: -59.1 }, environs: env });
  const ex = prog.filter(j => j.excursion).map(j => X.norm(j.excursion.nom));
  assert.equal(new Set(ex).size, ex.length, ex.join(', '));
});

test('planning : long séjour aux journées bien remplies, une excursion très connue tout près est proposée', () => {
  const X = appliPlan();
  const zone = (lat, pre) => lieuxAutour(lat, 44.8, 9, pre).map(l => Object.assign(l, { sites: 20 }));
  const lieux = zone(41.69, 'A').concat(zone(41.71, 'B'), zone(41.73, 'C'), zone(41.75, 'D'), zone(41.77, 'E'));
  /* Une grande ville-dortoir (beaucoup de Wikipédia, peu de guides) n'est pas l'excursion « évidente » ; la vieille
     capitale citée par le guide, si. */
  const env = [{ nom: 'Ville-dortoir', lat: 41.6, lon: 44.9, sl: 90, nwv: 4 }, { nom: 'Vieille capitale', lat: 41.85, lon: 44.72, sl: 80, nwv: 12, cite: true }];
  const prog = X.Plan.programme({ lieux, restos: [], sorties: [], cafes: [], jours: 5, profil: { rythme: 'equilibre' }, centre: { lat: 41.72, lon: 44.8 }, environs: env, debutH: 11.5, finH: 15 });
  const ex = prog.filter(j => j.excursion).map(j => j.excursion.nom);
  assert.equal(ex.join(', '), 'Vieille capitale', prog.map(j => j.titre).join(' | '));
  /* Séjour court (1 seule journée pleine) : pas d'excursion imposée. */
  const court = X.Plan.programme({ lieux, restos: [], sorties: [], cafes: [], jours: 3, profil: { rythme: 'equilibre' }, centre: { lat: 41.72, lon: 44.8 }, environs: env, debutH: 11.5, finH: 15 });
  assert.ok(!court.some(j => j.excursion), court.map(j => j.titre).join(' | '));
});

test('planning : trajet aéroport réaliste, heures lisibles, départ en pleine nuit signalé', () => {
  const X = charger(['data.js', 'culture.js', 'api.js', 'plan.js', 'aeroports.js', 'voyage.js'], ['Trajet', 'optionsEtape', 'hTxt']);
  /* 100 km en train ou car : environ 2 h, pas 3 h 40. */
  const t100 = X.Trajet.aeroport({ lat: 47.15, lon: -1.61 }, { lat: 47.66, lon: -2.76 }, false).min;
  assert.ok(t100 >= 90 && t100 <= 135, 'Vannes → Nantes : ' + t100 + ' min');
  const t25 = X.Trajet.aeroport({ lat: 49.0, lon: 2.55 }, { lat: 48.857, lon: 2.352 }, false).min;
  assert.ok(t25 >= 40 && t25 <= 65, 'Paris → Roissy : ' + t25 + ' min');
  /* Un aéroport sur l'île même : pas de bateau. */
  assert.notEqual(X.Trajet.aeroport({ lat: 37.435, lon: 25.348 }, { lat: 37.446, lon: 25.328, ile: true }, false).e, '⛴️');
  assert.equal(X.hTxt(13.999), '14 h 00');
  assert.equal(X.hTxt(25.28), '1 h 15');
  const t = { jours: 2, avion: true, voiture: false, vol: { aller: { arr: '22:30' }, retour: { dep: '06:30' } }, etapes: [{ dest: { name: 'Lucerne', lat: 47.05, lon: 8.306, cc: 'CH' }, jours: 2 }] };
  const o = X.optionsEtape(t, 0);
  assert.ok(o.nuitDepart && /taxi/.test(o.textes.depart), o.textes.depart);
  assert.ok(o.nuitArrivee && !/2\d h/.test(o.textes.arrivee), o.textes.arrivee);
  const jour = X.optionsEtape({ jours: 2, avion: true, voiture: false, vol: { aller: { arr: '10:00' }, retour: { dep: '19:00' } }, etapes: t.etapes }, 0);
  assert.ok(!jour.nuitDepart && !jour.nuitArrivee);
});

test('planning : excursions classées par intérêt, pas par distance ; deux excursions au même endroit = une seule', () => {
  const X = appliPlan();
  const lieux = lieuxAutour(26.92, 75.82, 6);
  /* Banlieue toute proche connue (beaucoup de Wikipédia, peu de guides), ville citée par le guide, fort et ville au même endroit. */
  const env = [
    { nom: 'Banlieue', lat: 26.98, lon: 75.85, sl: 60, nwv: 2 },
    { nom: 'Fort célèbre', lat: 26.985, lon: 75.851, sl: 20, nwv: 12 },
    { nom: 'Ville du fort', lat: 26.99, lon: 75.85, sl: 40, nwv: 6 },
    { nom: 'Belle ville citée', lat: 27.3, lon: 76.0, cite: true, sl: 50, nwv: 20 }
  ];
  const prog = X.Plan.programme({ lieux, restos: [], sorties: [], cafes: [], jours: 5, profil: { rythme: 'intense' }, centre: { lat: 26.92, lon: 75.82 }, environs: env });
  const ex = prog.filter(j => j.excursion).map(j => j.excursion.nom);
  assert.equal(ex[0], 'Belle ville citée', ex.join(', '));
  /* Le fort, la banlieue et la ville du fort sont au même endroit : une seule de ces excursions. */
  assert.equal(ex.filter(n => n !== 'Belle ville citée').length, 1, ex.join(', '));
});

test('planning (reprise) : arrivée et départ se partagent les lieux du centre, l\'arrivée n\'a pas que des restes lointains', () => {
  const X = appliPlan();
  /* Petite ville : 6 lieux au centre, 2 lieux à 4-5 km ; arrivée 10 h 54, départ du centre 18 h 55, une excursion. */
  const centre = lieuxAutour(37.445, 25.328, 6, 'Centre').map(l => Object.assign(l, { sites: 30 }));
  const loin = [{ id: 'L1', nom: 'Village 1', cat: 'monument', rang: 40, lat: 37.48, lon: 25.36, src: 'guide' }, { id: 'L2', nom: 'Village 2', cat: 'monument', rang: 35, lat: 37.482, lon: 25.375, src: 'guide' }];
  const env = [{ nom: 'Plage voisine', lat: 37.40, lon: 25.25, region: true }];
  const prog = X.Plan.programme({ lieux: centre.concat(loin), restos: [], sorties: [], cafes: [], jours: 3, profil: { rythme: 'intense' }, centre: { lat: 37.445, lon: 25.328 }, environs: env, debutH: 10.9, finH: 18.9 });
  const auCentre = j => visitesDe(j).filter(p => /^Centre/.test(p.nom)).length;
  assert.ok(auCentre(prog[0]) >= 2, 'J1 : ' + visitesDe(prog[0]).map(p => p.nom).join(', '));
  assert.ok(auCentre(prog[2]) >= 2, 'J3 : ' + visitesDe(prog[2]).map(p => p.nom).join(', '));
  /* Aucun lieu deux fois. */
  const noms = prog.flatMap(j => visitesDe(j).map(p => p.nom));
  assert.equal(new Set(noms).size, noms.length, noms.join(', '));
});

test('planning (reprise) : avec une seule demi-journée (le départ), une vraie ville n\'est pas vue que le dernier jour', () => {
  const X = appliPlan();
  /* Arrivée tôt (8 h 15, journée pleine), départ du centre 19 h 30 ; 9 lieux d'une heure, 3 sites autour. */
  const lieux = lieuxAutour(26.92, 75.82, 9).map(l => Object.assign(l, { cat: 'musee', sites: 30 }));
  const env = [{ nom: 'Fort', lat: 26.985, lon: 75.85, sl: 60, site: true }, { nom: 'Fort lointain', lat: 27.1, lon: 76.2, sl: 20, site: true }, { nom: 'Village', lat: 26.6, lon: 75.3, sl: 12, site: true }];
  const prog = X.Plan.programme({ lieux, restos: [], sorties: [], cafes: [], jours: 4, profil: { rythme: 'intense' }, centre: { lat: 26.92, lon: 75.82 }, environs: env, debutH: 8.25, finH: 19.5 });
  const enVille = prog.filter(j => !j.excursion && visitesDe(j).length);
  assert.ok(enVille.length >= 2, prog.map(j => j.titre).join(' | '));
  assert.ok(!prog[0].excursion, 'J1 en excursion : ' + prog.map(j => j.titre).join(' | '));
});

test('excursions (reprise) : un musée seul n\'est pas une excursion ; un lieu à l\'écart peu connu ne passe pas en tête', () => {
  const X = appliPlan();
  const D = { name: 'Villemer', lat: 52.08, lon: 4.31 };
  const sites = [{ nom: 'Grand musée national', desc: 'musée national consacré aux beaux-arts', lat: 52.36, lon: 4.885, sl: 70 },
    { nom: 'Château fort', desc: 'château médiéval', lat: 52.2, lon: 4.5, sl: 30 }];
  const s = X.Plan.sources({ D, guide: null, near: [], osm: [], vois: [], sites });
  assert.ok(!s.environs.some(e => /musée/.test(e.nom)), s.environs.map(e => e.nom).join(', '));
  assert.ok(s.environs.some(e => e.nom === 'Château fort'), s.environs.map(e => e.nom).join(', '));
  /* Lac de banlieue à l'écart (10 km), moitié moins connu que les lieux de la ville : pas en tête des excursions. */
  const env = [{ nom: 'Lac de banlieue', lat: 64.08, lon: -21.80, sl: 21, ecart: true, fort: false, site: true },
    { nom: 'Grand lac', lat: 64.25, lon: -21.13, sl: 41, site: true }, { nom: 'Lagon', lat: 63.88, lon: -22.45, sl: 41, nwv: 5 }];
  const prog = X.Plan.programme({ lieux: lieuxAutour(64.146, -21.94, 30), restos: [], sorties: [], cafes: [], jours: 5, profil: { rythme: 'intense' }, centre: { lat: 64.146, lon: -21.94 }, environs: env, debutH: 10.9, finH: 15.5 });
  const ex = prog.filter(j => j.excursion).map(j => j.excursion.nom);
  assert.ok(ex.length && ex[0] !== 'Lac de banlieue', ex.join(', '));
});

test('excursions (reprise) : île ou région, une ville-dortoir (Wikipédia, peu de guides) passe après un site connu', () => {
  const X = appliPlan();
  const D = { name: 'Grande Île', lat: -20.2, lon: 57.5, nature: 'ile', ile: true };
  const base = { nom: 'Portville', page: 'Portville', lat: -20.16, lon: 57.5 };
  const dests = [{ nom: 'Ville-dortoir', page: 'Ville-dortoir', lat: -20.3, lon: 57.48, sl: 26, nwv: 0, ville: true },
    { nom: 'Station balnéaire', page: 'Station balnéaire', lat: -20.0, lon: 57.58, sl: 13, nwv: 3, ville: true }];
  const sites = [{ nom: 'Lac sacré', desc: 'lac dans un ancien cratère', lat: -20.42, lon: 57.49, sl: 14 }];
  const g = X.Guide.parse(`Une île.
== Villes ==
* {{Ville | nom=[[Portville]] | latitude=-20.16 | longitude=57.5}}
* {{Ville | nom=[[Ville-dortoir]] | latitude=-20.3 | longitude=57.48}}
* {{Ville | nom=[[Station balnéaire]] | latitude=-20.0 | longitude=57.58}}
`);
  const s = X.Plan.sources({ D, guide: g, near: [], osm: [], vois: [], base, nearB: [], osmB: [], sitesB: sites, dests });
  const noms = s.environs.map(e => e.nom);
  assert.ok(noms.indexOf('Lac sacré') >= 0 && noms.indexOf('Lac sacré') < noms.indexOf('Ville-dortoir'), noms.join(', '));
});

test('excursions (tour 2) : jamais un événement, un accord, un sommet, une commune sans intérêt ni la destination elle-même', () => {
  const X = appliPlan();
  const P = X.Plan, v = (o, villeOk) => P.visiteExcursion(o, villeOk);
  assert.equal(v({ nom: 'Jeux de 1924', desc: "Ire édition des Jeux olympiques d'hiver, à une ville du mont Blanc" }), false, 'un événement');
  assert.equal(v({ nom: 'Accord de la ville', desc: 'traité signé en 1830' }), false, 'un accord');
  assert.equal(v({ nom: 'Grand sommet', desc: 'plus haut sommet des Alpes' }), false, 'un sommet sans visite');
  assert.equal(v({ nom: 'Massif', desc: 'massif montagneux du sud' }), false, 'un massif');
  assert.equal(v({ nom: 'Volcan', desc: 'stratovolcan en Sicile' }), true, 'un volcan se visite');
  assert.equal(v({ nom: 'Volcan 2', desc: 'volcan actif' }), true, 'un volcan se visite (2)');
  assert.equal(v({ nom: 'Pont rêvé', desc: 'projet de pont suspendu' }), false, 'un projet');
  assert.equal(v({ nom: 'Monstre du lac', desc: 'créature légendaire vivant dans le lac' }), false, 'une créature légendaire');
  assert.equal(v({ nom: 'Parc national', desc: 'parc national de France' }), true);
  assert.equal(v({ nom: 'Station', desc: 'station de ski en France' }), true, 'une station de ski reste une sortie');
  assert.equal(v({ nom: 'Commune voisine', types: "municipalité d'Espagne|municipality of Spain" }, false), false, 'une commune à l\'écart qui ne dit rien');
  assert.equal(v({ nom: 'Commune voisine', desc: 'commune espagnole' }), true, 'une ville voisine des guides reste possible');
  assert.equal(v({ nom: 'Village du père Noël', types: '' }, false), true, 'le nom seul ne fait pas une commune');
  assert.equal(v({ nom: 'Village du père Noël', desc: 'village du Père Noël', types: "amusement park|parc d'attractions" }, false), true, 'la fiche dit parc d\'attractions');
  assert.equal(v({ nom: 'Île', desc: "île de l'océan Atlantique", types: 'island|commune d\'arrondissement' }, false), true);
  /* Sources : la destination (même fiche) et une partie du pays sans description ne sont pas des excursions. */
  const D = { name: 'Villemer', qid: 'Q1', lat: 45, lon: 7, country: 'Italie' };
  const vois = [{ nom: 'Villemer bis', qid: 'Q1', desc: 'ville', lat: 45.2, lon: 7, sl: 80, nwv: 9, wv: 'Villemer bis' },
    { nom: 'Italie nord-occidentale', qid: 'Q2', desc: '', lat: 45.3, lon: 7.2, sl: 34, nwv: 13 },
    { nom: 'Mont géant', qid: 'Q3', desc: 'plus haut sommet des Alpes', lat: 45.3, lon: 7.3, sl: 128, nwv: 8 },
    { nom: 'Belle ville', qid: 'Q4', desc: 'commune italienne', lat: 45.25, lon: 7.25, sl: 60, nwv: 6 }];
  const sites = [{ nom: 'Jeux de 1924', qid: 'Q5', desc: "Ire édition des Jeux olympiques d'hiver", lat: 45.3, lon: 6.8, sl: 80 },
    { nom: 'Etna', qid: 'Q6', desc: 'stratovolcan en Sicile', lat: 44.8, lon: 7.1, sl: 125 }];
  const s = P.sources({ D, guide: null, near: [], osm: [], vois, sites });
  const noms = s.environs.map(e => e.nom);
  assert.equal(noms.filter(n => ['Villemer bis', 'Italie nord-occidentale', 'Mont géant', 'Jeux de 1924'].includes(n)).length, 0, noms.join(', '));
  assert.ok(noms.includes('Belle ville') && noms.includes('Etna'), noms.join(', '));
  assert.equal(X.Api.nomsVoisins('Charlie kirk is my idol', 'Lac Rose'), false, 'un libellé saboté n\'a rien de commun avec le titre');
  assert.equal(X.Api.nomsVoisins('Notre-Dame de Paris', 'Cathédrale Notre-Dame de Paris'), true);
});

test('excursions (tour 2) : un lac se visite par ses villes ; en région, un site ne passe pas devant la ville la plus intéressante', () => {
  const X = appliPlan();
  /* Lac : la ville d'appui est au bout du lac (25 km du milieu), deux villes au bord, une grande ville hors du lac. */
  const D = { name: 'Lac Long', qid: 'Q10', lat: 46.0, lon: 9.27, nature: 'nature', type: '🌊 Site naturel' };
  const base = { nom: 'Portlac', page: 'Portlac', lat: 45.81, lon: 9.08 };
  const g = X.Guide.parse(`Un lac.
== Villes ==
* {{Ville | nom=[[Portlac]] | latitude=45.81 | longitude=9.08}}
* {{Ville | nom=[[Bourg du lac]] | latitude=45.99 | longitude=9.26}}
* {{Ville | nom=[[Village du lac]] | latitude=46.01 | longitude=9.28}}
`);
  const dests = [{ nom: 'Bourg du lac', page: 'Bourg du lac', lat: 45.99, lon: 9.26, sl: 58, nwv: 6, ville: true },
    { nom: 'Village du lac', page: 'Village du lac', lat: 46.01, lon: 9.28, sl: 58, nwv: 4, ville: true }];
  const voisB = [{ nom: 'Grande ville', qid: 'Q11', desc: 'ville suisse', lat: 46.0, lon: 8.95, sl: 120, nwv: 13, wv: 'Grande ville' }];
  const s = X.Plan.sources({ D, guide: g, near: [], osm: [], vois: [], voisB, base, nearB: [], osmB: [], sitesB: [], dests });
  const noms = s.environs.map(e => e.nom);
  assert.ok(!noms.includes('Lac Long'), 'le lac lui-même : ' + noms.join(', '));
  assert.equal(s.environs[0].nom, 'Bourg du lac', noms.join(', '));
  assert.ok(s.environs[0].coeur, 'la ville au bord du lac est la journée à ne pas manquer');
  /* Région : un château connu (site) classé après la ville la plus intéressante ne prend pas sa place. */
  const env = [{ nom: 'Village célèbre', lat: 40.82, lon: 17.23, sl: 82, nwv: 6, texte: 'Commune italienne' },
    { nom: 'Ville moyenne', lat: 41.23, lon: 16.29, sl: 89, nwv: 5, region: true, ville: true },
    { nom: 'Château célèbre', lat: 41.08, lon: 16.27, sl: 58, site: true }];
  const prog = X.Plan.programme({ lieux: lieuxAutour(41.12, 16.87, 12), restos: [], sorties: [], cafes: [], jours: 4, profil: { rythme: 'cool' }, centre: { lat: 41.12, lon: 16.87 }, environs: env, debutH: 23.5, finH: 16 });
  const ex = prog.filter(j => j.excursion).map(j => j.excursion.nom);
  assert.equal(ex[0], 'Village célèbre', ex.join(', '));
});

test('vols (tour 2) : nom français d\'un aéroport sans liste de régions', () => {
  const X = charger(['data.js', 'culture.js', 'api.js', 'plan.js', 'aeroports.js', 'voyage.js', 'repas.js'], ['Vols']);
  const v = c => X.Vols.ville(X.Vols.info(c));
  assert.equal(v('FDF'), 'Fort-de-France', 'la ville passe devant l\'île');
  assert.equal(v('PTP'), 'Pointe-à-Pitre');
  assert.equal(v('HER'), 'Héraklion');
  assert.equal(v('LHR'), 'Londres', 'plusieurs aéroports proches : une ville');
  assert.equal(v('LIS'), 'Lisbonne');
  assert.notEqual(v('CTA'), 'Sicile', 'Catane et Palerme sont loin l\'un de l\'autre : la Sicile est une région');
  assert.notEqual(v('OLB'), 'Sardaigne');
});

/* ---------- Idées de repas ---------- */
function appliRepas(){
  const X = charger(['data.js', 'culture.js', 'api.js', 'plan.js', 'aeroports.js', 'voyage.js', 'repas.js'], ['window', 'Repas', 'Avis', 'nomLisible', 'Marques']);
  X.Avis.cle = () => null; X.Avis.restosPour = () => null;
  return X;
}
/* Les objets de l'appli viennent d'un autre « monde » JavaScript (vm) : on compare leur contenu. */
const memes = (a, b, m) => assert.equal(JSON.stringify(a), JSON.stringify(b), m);
const etatRepas = (D, osm, restos) => ({ D, derive: { restos: restos || [], lieux: [] }, data: { osm }, zone: [], subs: new Set(), zoneFini: true });
const resto = (pt, nom, dlat, extra) => Object.assign({ nom, lat: pt.lat + dlat, lon: pt.lon, amenity: 'restaurant', cuisine: '' }, extra || {});

test('repas : noms écrits dans un autre alphabet rendus lisibles (nom latin d\'OpenStreetMap, sinon transcription)', () => {
  const X = appliRepas();
  memes(X.nomLisible('Ταβέρνα Βράχος', {}), { nom: 'Taverna Vrachos', nomLocal: 'Ταβέρνα Βράχος' });
  assert.equal(X.nomLisible('საამო', { 'name:en': 'Saamo' }).nom, 'Saamo', 'le nom anglais d\'OpenStreetMap passe avant la transcription');
  assert.equal(X.nomLisible('Кафана Знак питања', {}).nom, 'Kafana Znak Pitanja');
  assert.equal(X.nomLisible('ΠΕΤΡΟΥΛΙΟΣ', {}).nom, 'PETROULIOS', 'majuscules grecques');
  assert.match(X.nomLisible('비빔밥집', {}).nom, /^[A-Za-z ]+$/, 'coréen transcrit en lettres latines');
  assert.equal(X.nomLisible('مطعم', {}).illisible, true, 'arabe sans nom latin : signalé illisible, le nom d\'origine est gardé');
  memes(X.nomLisible('Café de Flore', {}), { nom: 'Café de Flore' },'un nom en lettres latines ne change pas');
});

test('repas : « cuisine du pays » rattachée au pays et à la région visités, pas à n\'importe quelle cuisine régionale', () => {
  const X = appliRepas(), o = (nom, cuisine, D) => X.Repas.origine({ nom, cuisine }, D);
  const provence = { cc: 'FR', region: 'Provence-Alpes-Côte d\'Azur', name: 'Saint-Rémy-de-Provence' };
  assert.equal(o('La Celtie', 'breton', provence).dupays, false, 'une crêperie bretonne n\'est pas la cuisine de Provence');
  assert.equal(o('La Celtie', 'breton', provence).ailleurs, false, '… mais ce n\'est pas non plus une cuisine étrangère');
  assert.equal(o('La Celtie', 'breton', { cc: 'FR', region: 'Bretagne', name: 'Rennes' }).dupays, true);
  assert.equal(o('Trattoria Campania', '', { cc: 'RS', region: 'Belgrade' }).ailleurs, true, 'une trattoria à Belgrade est italienne');
  assert.equal(o('Kafana Znak pitanja', '', { cc: 'RS', region: 'Belgrade' }).typ, true, 'une kafana est typique en Serbie');
  assert.equal(o('Spaccaforno', 'pizza', { cc: 'DE', region: 'Hambourg' }).ailleurs, true, 'pizza à Hambourg : étranger (et « forno » n\'est pas un mot entier)');
  assert.equal(o('Hofbräu Wirtshaus', 'bavarian', { cc: 'DE', region: 'Hambourg', name: 'Hambourg' }).typ, false, 'cuisine bavaroise : pas typique de Hambourg');
  assert.equal(o('Bulgogi house', 'korean', { cc: 'KR', name: 'Séoul' }).dupays, true, 'un pays absent de l\'ancienne table (Corée) est reconnu');
  assert.equal(o('Habibi', 'syrian', { cc: 'FR', region: 'Grand Est' }).ailleurs, true);
  assert.equal(o('Taverna Trilussa', '', { cc: 'IT' }).typ, true, 'une taverna reste typique en Italie');
});

test('repas : une région se reconnaît par un mot entier de son nom, pas par un bout de texte ni par un nom de ville', () => {
  const X = appliRepas(), o = (nom, cuisine, D) => X.Repas.origine({ nom, cuisine }, D);
  const paca = { cc: 'FR', region: 'Provence-Alpes-Côte d\'Azur', name: 'Nice' };
  assert.equal(o('Chalet savoyard', 'savoyard', paca).dupays, false, '« alpes » de Provence-Alpes-Côte d\'Azur ne fait pas la Savoie');
  assert.equal(o('Fondue House', 'fondue', paca).dupays, false);
  assert.equal(o('Chalet savoyard', 'savoyard', { cc: 'FR', region: 'Auvergne-Rhône-Alpes', admin2: 'Haute-Savoie', name: 'Annecy' }).dupays, true);
  const emilie = { cc: 'IT', region: 'Émilie-Romagne', name: 'Bologne' };
  assert.equal(o('Trattoria Romana', 'roman', emilie).typ, false, '« Romagne » n\'est pas Rome');
  assert.equal(o('Da Mario', 'roman', { cc: 'IT', region: 'Émilie-Romagne', name: 'Rimini' }).dupays, false);
  assert.equal(o('Da Mario', 'roman', { cc: 'IT', region: 'Latium', name: 'Rome' }).dupays, true);
  assert.equal(o('Da Mario', 'roman', { cc: 'IT', name: 'Rome' }).dupays, true, 'région inconnue : la cuisine du pays compte');
  assert.equal(o('Pasta e basta', 'bolognese', emilie).dupays, true);
  assert.equal(o('Catalan', 'catalan', { cc: 'FR', region: 'Nouvelle-Aquitaine', admin2: 'Pyrénées-Atlantiques' }).dupays, false, 'les Pyrénées-Atlantiques ne sont pas le Roussillon');
  assert.equal(o('Catalan', 'catalan', { cc: 'FR', region: 'Occitanie', admin2: 'Pyrénées-Orientales' }).dupays, true);
  assert.equal(o('Winstub', '', { cc: 'FR', region: 'Grand Est', name: 'Colmar' }).typ, true, 'nom de région en deux mots');
  assert.equal(o('Tasca', '', { cc: 'ES', region: 'Communauté de Madrid', name: 'Madrid' }).typ, true, 'mot espagnol et portugais : chez lui en Espagne');
  assert.equal(o('Pizza Pub', '', { cc: 'GB', region: 'Angleterre' }).ailleurs, true, 'un autre mot étranger reste étranger');
  /* Aucun nom de ville dans le vocabulaire des cuisines : seulement des pays et des régions. */
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'app/src/main/assets/www/js/repas.js'), 'utf8');
  assert.ok(!/\|(rome|roma|lyon|nice|milan|munich|florence|firenze|bolog|genoa)\b/.test(src), 'pas de ville dans les motifs de région');
  assert.ok(!/VITRINE/.test(src), 'pas de liste de monuments');
});

test('repas : transcription d\'un nom tout en majuscules, et enseignes au nom d\'un grand lieu repérées sans liste', () => {
  const X = appliRepas();
  assert.equal(X.nomLisible('ΨΗΤΟΠΩΛΕΙΟ', {}).nom, 'PSITOPOLEIO');
  assert.equal(X.nomLisible('Ψάρι', {}).nom, 'Psari');
  assert.equal(X.nomLisible('ЩУКА', {}).nom, 'SHCHUKA');
  const lieux = [{ nom: 'Tour Eiffel' }, { nom: 'Cathédrale Notre-Dame de Strasbourg' }];
  assert.equal(X.Repas.vitrine('Café Eiffel', lieux, { name: 'Paris' }), true);
  assert.equal(X.Repas.vitrine('Brasserie de Strasbourg', lieux, { name: 'Strasbourg' }), false, 'le nom de la ville ne compte pas');
  assert.equal(X.Repas.vitrine('Chez Paul', lieux, { name: 'Paris' }), false);
});

test('repas : la pause café écarte les chaînes sans liste de marques', () => {
  const X = appliRepas(), pt = { lat: 41.15, lon: -8.61 };
  const c = (nom, d, extra) => Object.assign({ nom, lat: pt.lat + d, lon: pt.lon, amenity: 'cafe' }, extra || {});
  const noms = X.Plan.cafes([c('Café Majestic', 0), c('Grande Enseigne', 0.001), c('Grande Enseigne', 0.01), c('Marque X', 0.002, { chaine: true })]).map(o => o.nom);
  memes(noms, ['Café Majestic']);
});

test('repas : pas de 2e idée nettement plus loin que la 1re au-delà d\'un quart d\'heure ; le soir, un quart d\'heure au plus', () => {
  const X = appliRepas(), pt = { lat: 45.0, lon: 7.0, nom: 'Site excentré' };
  /* 0,0093° ≈ 1,03 km ≈ 18 min ; 0,0125° ≈ 1,39 km ≈ 24 min. */
  const st = etatRepas({ cc: 'IT' }, [resto(pt, 'Osteria A', 0.0093), resto(pt, 'Osteria B', 0.0125)]);
  const midi = X.Repas.idees(st, pt, 'dej', new Set(), null);
  memes(midi.map(x => x.nom), ['Osteria A'], midi.map(x => x.nom + ' ' + x.min).join(', '));
  const soir = X.Repas.idees(st, pt, 'diner', new Set(), null);
  const st2 = etatRepas({ cc: 'FR' }, [resto(pt, 'Roma', 0.0005, { cuisine: 'ice_cream' }), resto(pt, 'Chez Paul', 0.002, { cuisine: 'french' }), resto(pt, 'Cousin', 0.001, { cuisine: 'cake, local' })]);
  const id2 = X.Repas.idees(st2, pt, 'dej', new Set(), null).map(x => x.nom);
  assert.ok(!id2.includes('Roma') && id2.includes('Cousin'), 'un glacier n\'est pas un déjeuner : ' + id2.join(', '));
  assert.equal(soir.length, 0, 'rien à moins d\'un quart d\'heure : l\'écran cherchera autour du centre ; obtenu ' + soir.map(x => x.nom + ' ' + x.min).join(', '));
});

test('repas : chaînes sans marque, cantines et faux « petit budget » écartés', () => {
  const X = appliRepas(), pt = { lat: 40.71, lon: -74.01, nom: 'Federal Hall' };
  const osm = [resto(pt, 'The Capital Grille', 0.001), resto(pt, 'Bon Bistro', 0.002),
    resto(pt, 'Pizza Chain', 0.0015), resto(pt, 'Pizza Chain', 0.01), resto(pt, 'Pizza Chain', 0.02),
    resto(pt, 'Mensa universitaria', 0.0005), resto(pt, 'Club privé', 0.0005, { prive: true })];
  const st = etatRepas({ cc: 'US', name: 'New York' }, osm);
  const noms = X.Repas.adresses(st).map(r => r.nom);
  assert.ok(!noms.includes('Pizza Chain'), 'même enseigne à 3 endroits : une chaîne');
  assert.ok(!noms.includes('Mensa universitaria') && !noms.includes('Club privé'), noms.join(', '));
  const sc = X.Repas.score(osm[0], pt, { cc: 'US' }, false, []);
  assert.ok(!sc.raisons.includes('💶 Petit budget'), '« Capital » ne contient pas le mot « pita »');
  /* Une enseigne vue ailleurs avec sa marque reste une chaîne là où OpenStreetMap ne la donne pas. */
  X.Marques.noter(['Papa John\'s']);
  const st2 = etatRepas({ cc: 'CY' }, [resto(pt, 'Papa John\'s', 0.001, { cuisine: 'pizza' }), resto(pt, 'Taverna Kostas', 0.002)]);
  memes(X.Repas.adresses(st2).map(r => r.nom), ['Taverna Kostas']);
});

test('repas : un supermarché rangé dans « Manger » par le guide n\'est pas proposé pour dîner', () => {
  const X = appliRepas(), pt = { lat: -6.16, lon: 39.19, nom: 'Stone Town' };
  const guide = { listings: [{ type: 'manger', nom: 'Migoz Supermarket', lat: pt.lat + 0.001, lon: pt.lon }, { type: 'manger', nom: 'Lukmaan', lat: pt.lat + 0.002, lon: pt.lon }] };
  const restos = X.Plan.restos(guide, []);
  memes(restos.map(r => r.nom), ['Lukmaan']);
  const id = X.Repas.idees(etatRepas({ cc: 'TZ' }, [], guide.listings.map(l => Object.assign({ src: 'guide' }, l))), pt, 'diner', new Set(), null);
  assert.ok(!id.some(x => x.nom === 'Migoz Supermarket'), id.map(x => x.nom).join(', '));
});

test('repas : les idées restent à 15 min à pied quand il y en a assez ; une adresse déjà proposée tout près passe avant une inconnue lointaine', () => {
  const X = appliRepas(), pt = { lat: 45.0, lon: 7.0, nom: 'Parc' };
  /* 0,012° de latitude ≈ 1,3 km, soit ≈ 23 min à pied ; 0,004° ≈ 0,45 km, soit ≈ 8 min. */
  const loin = resto(pt, 'Conseillé loin', 0.012, { src: 'guide', type: 'manger' });
  const st = etatRepas({ cc: 'IT' }, [resto(pt, 'Osteria vicina', 0.004), resto(pt, 'Bar Centrale', 0.005)], [loin]);
  const id = X.Repas.idees(st, pt, 'dej', new Set(), null);
  memes(id.map(x => x.nom).sort(), ['Bar Centrale', 'Osteria vicina'],id.map(x => x.nom + ' ' + x.min).join(', '));
  /* Deux fiches pour la même adresse (« Restaurant L'Archipel » / « L'Archipel ») : une seule idée. */
  const st3 = etatRepas({ cc: 'FR' }, [resto(pt, 'Restaurant L\'Archipel', 0.002, { cuisine: 'french' }), resto(pt, 'L\'Archipel', 0.0022), resto(pt, 'Chez Paul', 0.003)]);
  const id3 = X.Repas.idees(st3, pt, 'diner', new Set(), null).map(x => x.nom);
  assert.ok(id3.includes('Chez Paul'), id3.join(', '));
  const pris = new Set(['Osteria vicina', 'Bar Centrale']);
  const id2 = X.Repas.idees(st, pt, 'diner', pris, null);
  assert.ok(id2.length && id2[0].min <= 10, 'pénurie : on reprend une adresse proche déjà conseillée, obtenu ' + id2.map(x => x.nom + ' ' + x.min).join(', '));
});

test('repas : « aucun restaurant ici » est une réponse (gardée), pas une panne des serveurs', async () => {
  const X = appliRepas();
  X.window.process.env.GEOAPIFY = 'essai';
  let appels = 0;
  X.window.fetch = u => { appels++; return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(String(u).includes('geoapify') ? { features: [] } : { elements: [] }) }); };
  memes(await X.Api.restosAutour([{ lat: 35.2, lon: 24.9 }]), []);
  memes(await X.Api.adressesOSM(35.2, 24.9), []);
  const n = appels;
  await X.Api.restosAutour([{ lat: 35.2, lon: 24.9 }]);
  assert.equal(appels, n, 'la réponse vide est gardée en mémoire : pas de nouvel essai à chaque affichage');
  /* Sans clé Geoapify, un Overpass vide suffit aussi ; une vraie panne reste une erreur. */
  X.window.process.env.GEOAPIFY = '';
  memes(await X.Api.restosAutour([{ lat: 36.2, lon: 25.9 }]), []);
  X.window.fetch = () => Promise.reject(new Error('réseau'));
  await assert.rejects(X.Api.restosAutour([{ lat: 37.2, lon: 26.9 }]));
});

/* ---------- Pannes de réseau (Wikipédia / Wikivoyage occupés ou trop lents) ---------- */
const attendre = ms => new Promise(r => setTimeout(r, ms));
const BUSY = () => Promise.reject(new Error('Error: API busy-429 https://fr.wikivoyage.org/w/api.php'));
const GUIDE_VILLE = 'Une ville.\n== Voir ==\n* {{voir | nom=Grande Cathédrale | latitude=41.900 | longitude=12.500}}\n* {{voir | nom=Musée de la ville | latitude=41.902 | longitude=12.503}}\n';
/* L'appli avec le chargement d'une destination (ecran-explorer.js) ; les sources sont remplacées par fx. */
function appliChargement(fx){
  const X = charger(['data.js', 'culture.js', 'api.js', 'plan.js', 'ecran-explorer.js'], ['window', 'charger', 'deriver', 'DEST', 'RELANCES']);
  X.window.abonner = (st, f) => { if(f) st.subs.add(f); };
  X.window.fetch = () => Promise.reject(new Error('pas de réseau pendant les tests'));
  X.RELANCES.delais = [150, 150, 150]; X.RELANCES.partiel = 100;
  const vide = v => () => Promise.resolve(v);
  Object.assign(X.Api, { previsions: vide({}), climat: vide({}), taux: vide({}), adressesOSM: vide([]), resume: vide(null), voisins: vide([]),
    sitesCelebres: vide([]), photoLieu: vide(null), photosWikidata: vide({}), pageGuide: vide({ title: 'Ville' }), autour: vide([]) }, fx(X));
  return X;
}
const DEST_ESSAI = () => ({ name: 'Ville', cc: 'IT', country: 'Italie', region: '', lat: 41.9, lon: 12.5 });

test('réseau : Plan.incomplet distingue panne, lecture partielle et absence de guide', () => {
  const X = appliPlan();
  assert.equal(X.Plan.incomplet({}, { page: { title: null }, guide: null, near: [] }), null, 'pas de guide pour ce lieu : ce n\'est pas une panne');
  assert.equal(X.Plan.incomplet({ osm: 'busy', sum: 'busy' }, {}), null, 'restaurants et résumé ne sont pas essentiels');
  const a = X.Plan.incomplet({ guide: 'Error: API busy-429' }, { page: { title: 'Ville' }, near: [] });
  memes(a.manque, ['guide']); memes(a.partiel, []);
  assert.match(a.texte, /provisoire/);
  const near = [{ title: 'x' }]; near._partiel = true;
  const b = X.Plan.incomplet({}, { guide: { title: 'Ville' }, near });
  memes(b.manque, []); memes(b.partiel, ['near']);
  /* Une source revenue après une panne (donnée présente) ne compte plus comme manquante. */
  assert.equal(X.Plan.incomplet({ near: 'busy' }, { near: [] }), null);
  /* Le programme porte la marque, et seulement quand on la lui donne. */
  const lieux = [{ id: 'a', nom: 'Grande Cathédrale', lat: 41.9, lon: 12.5, cat: 'monument', s: 10, rang: 10 }];
  const p1 = X.Plan.programme({ lieux, restos: [], sorties: [], cafes: [], jours: 1, profil: {}, centre: { lat: 41.9, lon: 12.5 } });
  assert.equal(p1.incomplet, undefined);
  const p2 = X.Plan.programme({ lieux, restos: [], sorties: [], cafes: [], jours: 1, profil: {}, centre: { lat: 41.9, lon: 12.5 }, incomplet: a });
  assert.equal(p2.incomplet, a);
  assert.equal(JSON.stringify(p2), JSON.stringify(p1), 'le contenu du programme ne change pas');
});

test('réseau : une réponse incomplète gardée en mémoire garde sa marque et peut être redemandée', async () => {
  const X = charger(['data.js', 'culture.js', 'api.js', 'plan.js'], ['cached']);
  let n = 0;
  const fn = async () => { n++; const l = [1, 2]; if(n === 1) l._partiel = true; return l; };
  const v1 = await X.cached('essai.partiel', 24, fn);
  assert.equal(v1._partiel, true);
  const v2 = await X.cached('essai.partiel', 24, fn);
  assert.equal(n, 1, 'gardée 1 h'); assert.equal(v2._partiel, true, 'la marque survit à l\'enregistrement');
  const v3 = await X.cached('essai.partiel', 24, fn, { frais: true });
  assert.equal(n, 2, 'frais : redemandée'); assert.ok(!v3._partiel);
  await X.cached('essai.partiel', 24, fn, { frais: true });
  assert.equal(n, 2, 'une réponse complète n\'est pas redemandée, même avec frais');
});

test('réseau : guide occupé → la destination attend un nouvel essai, puis le programme est complet', async () => {
  let appels = 0;
  const X = appliChargement(X => ({ guide: async () => { if(++appels === 1) return BUSY(); const g = X.Guide.parse(GUIDE_VILLE); g.title = 'Ville'; return g; } }));
  const st = X.charger(DEST_ESSAI(), null);
  await attendre(100);
  assert.equal(st.pret, false, 'pendant le 1er nouvel essai, pas de programme fabriqué sans guide');
  assert.match(st.err.guide, /busy/);
  await attendre(300);
  assert.equal(appels, 2);
  assert.equal(st.pret, true);
  assert.equal(st.err.guide, undefined, 'l\'erreur disparaît quand l\'essai réussit');
  assert.equal(st.incomplet, null);
  assert.ok(st.derive.lieux.some(l => /Cathédrale/.test(l.nom)), 'les lieux du guide arrivent : ' + st.derive.lieux.map(l => l.nom).join(', '));
});

test('réseau : panne qui dure → programme marqué provisoire, nouveaux essais en arrière-plan, puis arrêt', async () => {
  let appels = 0;
  const X = appliChargement(() => ({ guide: () => { appels++; return BUSY(); } }));
  const st = X.charger(DEST_ESSAI(), null);
  await attendre(260);
  assert.equal(st.pret, true, 'après le 1er nouvel essai, on montre ce qu\'on a');
  memes(st.incomplet.manque, ['guide']);
  assert.equal(st.incomplet.relance, true, 'un autre essai est prévu');
  assert.equal(st.derive.incomplet, st.incomplet);
  await attendre(500);
  assert.equal(appels, 4, '1 + 3 nouveaux essais');
  assert.equal(st.relances, 0);
  assert.equal(st.incomplet.relance, false);
  memes(st.incomplet.manque, ['guide']);
  /* Rouvrir la destination plus tard relance tout (aucun essai n'est plus prévu). */
  st.t0 -= 20000;
  const st2 = X.charger(DEST_ESSAI(), null);
  assert.notEqual(st2, st);
});

test('réseau : une erreur qui ne se répare pas (page absente) n\'est pas réessayée', async () => {
  let appels = 0;
  const X = appliChargement(() => ({ guide: () => { appels++; return Promise.reject(new TypeError('Cannot read properties of undefined (reading \'wikitext\')')); } }));
  const st = X.charger(DEST_ESSAI(), null);
  await attendre(120);
  assert.equal(appels, 1); assert.equal(st.relances, 0);
  assert.equal(st.pret, true);
  memes(st.incomplet.manque, ['guide']);
});

test('réseau : un guide lu en partie est redemandé une fois sans la mémoire', async () => {
  const opts = [];
  const X = appliChargement(X => ({ guide: async (t, o) => { opts.push(!!(o && o.frais)); const g = X.Guide.parse(GUIDE_VILLE); g.title = 'Ville'; if(!o) g._partiel = true; return g; } }));
  const st = X.charger(DEST_ESSAI(), null);
  await attendre(90);
  memes(st.incomplet && st.incomplet.partiel, ['guide']);
  assert.equal(st.pret, true, 'un guide partiel suffit pour montrer le programme');
  await attendre(200);
  memes(opts, [false, true]);
  assert.equal(st.incomplet, null);
});

test('réseau : une page de guide lue en partie (sans titre) est redemandée, puis son guide est lu', async () => {
  const opts = [];
  const X = appliChargement(X => ({
    pageGuide: async (n, la, lo, ex, c, o) => { opts.push(!!(o && o.frais)); return o && o.frais ? { title: 'Ville' } : { title: null, _partiel: true }; },
    guide: async () => { const g = X.Guide.parse(GUIDE_VILLE); g.title = 'Ville'; return g; } }));
  const st = X.charger(DEST_ESSAI(), null);
  await attendre(90);
  memes(st.incomplet && st.incomplet.partiel, ['page']);
  assert.equal(st.incomplet.relance, true, 'un nouvel essai est prévu');
  assert.equal(st.pret, true);
  await attendre(250);
  memes(opts, [false, true]);
  assert.equal(st.incomplet, null);
  assert.equal(st.pret, true, 'reste prêt pendant la lecture du guide');
  assert.ok(st.derive.lieux.some(l => /Cathédrale/.test(l.nom)), 'les lieux du guide arrivent : ' + st.derive.lieux.map(l => l.nom).join(', '));
});

test('réseau : une réponse encore partielle ne remplace pas une plus fournie ; rouvrir relance une destination partielle', async () => {
  let n = 0;
  const X = appliChargement(X => ({ guide: async () => { const g = X.Guide.parse(n++ ? '== Voir ==\n' : GUIDE_VILLE); g.title = 'Ville'; g._partiel = true; return g; } }));
  const st = X.charger(DEST_ESSAI(), null);
  await attendre(300);
  assert.equal(n, 2);
  assert.ok(st.data.guide.listings.length >= 2, 'le guide plus fourni est gardé');
  memes(st.incomplet.partiel, ['guide']);
  assert.equal(st.incomplet.relance, false);
  st.t0 -= 20000;
  assert.notEqual(X.charger(DEST_ESSAI(), null), st, 'rouverte : rechargée');
});

test('réseau : voyage.js ne bloque la répartition des jours que si une source manque ou qu\'un essai est prévu', () => {
  const fs = require('fs'), path = require('path');
  const v = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'www', 'js', 'voyage.js'), 'utf8');
  assert.match(v, /st\.incomplet && \(st\.incomplet\.relance \|\| st\.incomplet\.manque\.length\)/);
});

test('réseau : banc d\'essai et voyage.js ne prennent plus une panne pour une liste vide', () => {
  const fs = require('fs'), path = require('path');
  const v = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'www', 'js', 'voyage.js'), 'utf8');
  assert.ok(!/Api\.chercher\([^)]*\)[^;\n]*\.catch\(\(\) => \[\]\)/.test(v), 'voyage.js : Api.chercher(...).catch(() => [])');
  const b = fs.readFileSync(path.join(__dirname, 'voyageurs.js'), 'utf8');
  assert.ok(!/Api\.(guide|autour|pageGuide)\([^)]*\)\.catch\(\(\) =>/.test(b), 'voyageurs.js avale encore les pannes');
});

test('incontournables : bâtiment officiel, nature Wikidata mal nommée, ensemble aux nombreuses parties, « situé dans »', () => {
  const X = appliPlan();
  const P = X.Plan;
  /* « Siège du Parlement » : un bâtiment officiel (vu de l'extérieur), pas un siège militaire ; il garde sa notoriété. */
  assert.equal(P.natureLieu('Siège du Parlement du Royaume-Uni'), 'exterieur');
  assert.equal(P.natureLieu('siège de Paris en 1870'), 'evenement');
  const C = { lat: 51.5085, lon: -0.1257, nom: 'Londres', pays: 'Royaume-Uni' };
  const g = { listings: [{ type: 'voir', nom: 'Palais de Buckingham', desc: 'Résidence de la reine.', lat: 51.501, lon: -0.1419, qid: 'Q42182', sites: 93, wdDesc: 'résidence officielle des souverains britanniques', path: ['Voir'] },
    { type: 'voir', nom: 'Petit musée', desc: 'Un musée.', lat: 51.509, lon: -0.126, qid: 'Q1', sites: 5, path: ['Voir'] }], images: [], sections: [] };
  const lb = P.lieux(g, [], C);
  const bu = lb.find(x => /Buckingham/.test(x.nom));
  assert.ok(bu.exterieur && bu.sites === 93, 'notoriété gardée');
  assert.ok(bu.rang > lb.find(x => x.nom === 'Petit musée').rang, 'Buckingham passe devant un petit musée');
  /* Une nature « objet du musée… » ne fait pas écarter un théâtre antique (16 Wikipédia). */
  const t = P.lieux(null, [wpLieu('Ancient theatre of Taormina', 'Ancient Greek theatre in Sicily, Italy', 16, 37.8523, 15.2921, { lang: 'en', nomFr: 'théâtre de Taormine', types: 'théâtre|théâtre grec|parc archéologique|objet du musée d\'archéologie industrielle' })], { lat: 37.8518, lon: 15.2856, nom: 'Taormine' });
  assert.ok(t.some(x => x.nom === 'Théâtre de Taormine'), t.map(x => x.nom).join(' | '));
  assert.ok(P.typeNonLieu('hôtel|bâtiment', 5), 'un hôtel reste écarté');
  /* L'Alhambra et ses 8 parties : les parties peu connues sont vues pendant la visite. */
  const A = { lat: 37.1773, lon: -3.5986 };
  const parts = ['Alcazaba', 'Palais de Comares', 'Cour des Lions', 'Cour des Myrtes', 'Palais Partal', 'Fontaine aux Lions', 'Bain de Comares', 'Tour de la Captive']
    .map((n, i) => wpLieu(n, 'palais', 3 + i, A.lat + 0.003 * Math.cos(i * Math.PI / 4), A.lon + 0.004 * Math.sin(i * Math.PI / 4), { parents: ['QALH'] }));
  const alh = wpLieu('Alhambra', 'palais', 91, A.lat, A.lon, { qid: 'QALH' });
  const la = P.lieux(null, [alh].concat(parts), { lat: 37.178, lon: -3.594, nom: 'Grenade' });
  const a = la.find(x => x.nom === 'Alhambra');
  assert.equal(a.inclus.length, 8, la.map(x => x.nom).join(' | '));
  assert.ok(!la.some(x => x.nom === 'Cour des Lions'));
  assert.ok(/…\.$/.test(a.desc), 'au plus 6 noms cités');
  /* Couvent bâti « dans » le Coricancha (P276, rangé avec « partie de ») : une seule visite. */
  const cori = wpLieu('Coricancha', 'temple inca', 29, -13.5201, -71.9757, { qid: 'QCOR', types: 'site archéologique' });
  const conv = wpLieu('Couvent Santo Domingo', 'couvent', 4, -13.5204, -71.9753, { parents: ['QCOR'] });
  const lc = P.lieux(null, [cori, conv], { lat: -13.516, lon: -71.978, nom: 'Cuzco' });
  assert.equal(lc.length, 1, lc.map(x => x.nom).join(' | '));
});

test('incontournables : nom français de Wikidata à la place d\'un nom étranger qui dit ce qu\'est le lieu', () => {
  const P = appliPlan().Plan;
  assert.equal(P.nomGuide({ nom: 'Iglesia de San Jerónimo', nomFr: 'église Saint-Jérôme de Grenade' }, 'Grenade'), 'Église Saint-Jérôme de Grenade');
  assert.equal(P.nomGuide({ nom: 'St Paul\'s Cathedral', nomFr: 'cathédrale Saint-Paul de Londres' }, 'Londres'), 'Cathédrale Saint-Paul');
  assert.equal(P.nomGuide({ nom: 'Puerta de Elvira', nomFr: 'porte d\'Elvira' }, 'Grenade'), 'Porte d\'Elvira');
  assert.equal(P.nomGuide({ nom: 'Santa Maria della Vittoria', nomFr: 'église Santa Maria Della Vittoria de Rome' }, 'Rome'), 'Santa Maria della Vittoria');
  assert.equal(P.nomGuide({ nom: 'Tower Bridge', nomFr: 'Tower Bridge' }, 'Londres'), 'Tower Bridge');
  assert.equal(P.nomGuide({ nom: 'Museum Jorge Rando' }, 'Malaga'), 'Musée Jorge Rando');
  assert.equal(P.nomGuide({ nom: 'Natural History Museum' }, 'Londres'), 'Natural History Museum', 'pas de franglais');
  assert.equal(P.franciser('Palace Pier'), 'Palace Pier');
});

test('incontournables : surface d\'un grand site, journées formées autour des lieux les plus connus', () => {
  const X = appliPlan();
  const P = X.Plan;
  assert.equal(P.duree({ nom: 'Site X', cat: 'monument', sites: 8, types: 'site archéologique', surf: 800000 }), 150, 'un site de 80 ha');
  assert.equal(P.duree({ nom: 'Parc Y', cat: 'nature', sites: 30, surf: 1400000 }), 90, 'un grand parc');
  assert.equal(P.duree({ nom: 'Parc Z', cat: 'nature', sites: 30 }), 45);
  /* Trois quartiers à 2-4 km l'un de l'autre, plus un quartier excentré : 3 jours, l'abbaye n'est pas oubliée. */
  const L = (nom, sites, lat, lon, cat = 'monument') => ({ id: 'x' + nom, nom, sites, lat, lon, cat, rang: 150 + Math.min(45, sites / 2), src: 'guide' });
  const lieux = [
    L('Big Ben', 87, 51.5007, -0.1246), L('Abbaye', 86, 51.4994, -0.1273), L('Grande roue', 77, 51.5033, -0.1196), L('Place T', 72, 51.508, -0.128, 'quartier'), L('Galerie N', 70, 51.5089, -0.1283, 'musee'),
    L('Tour', 86, 51.5081, -0.0759), L('Pont T', 85, 51.5055, -0.0754), L('Cathédrale P', 72, 51.5138, -0.0984), L('Gratte-ciel', 60, 51.5045, -0.0865), L('Monument M', 30, 51.5101, -0.0860),
    L('Grand musée', 107, 51.5194, -0.127, 'musee'), L('Bibliothèque B', 76, 51.5299, -0.1277), L('Quartier C', 34, 51.539, -0.1426, 'quartier'), L('Gare K', 46, 51.5308, -0.1238),
    L('Musée V', 60, 51.4966, -0.1722, 'musee'), L('Salle R', 50, 51.5009, -0.1774), L('Musée S', 47, 51.4978, -0.1745, 'musee'), L('Jardins K', 35, 51.5068, -0.1795, 'nature')
  ];
  const prog = P.programme({ lieux, restos: [], sorties: [], cafes: [], jours: 3, profil: { rythme: 'equilibre' }, seed: 1, centre: { lat: 51.5085, lon: -0.1257 } });
  const vus = prog.flatMap(j => j.matin ? j.matin.concat(j.aprem).map(p => p.nom) : []);
  ['Big Ben', 'Abbaye', 'Tour', 'Grand musée'].forEach(n => assert.ok(vus.includes(n), n + ' manque : ' + vus.join(', ')));
});
