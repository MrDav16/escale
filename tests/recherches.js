// node tests/recherches.js [début] [fin]  → simule ce que les gens TAPENT dans la recherche (fautes, sans accents,
// noms étrangers, régions, îles, pays, débuts de mot), regarde ce que l'appli propose EN PREMIER (ce qu'on touche),
// puis construit le guide et le programme à partir de ce choix.
// Résultat : tests/recherches-resultat.json
const fs = require('fs'), path = require('path');
const { charger } = require('../dev/charger');
const X = charger(['data.js', 'culture.js', 'api.js', 'plan.js']);
const { Api, Plan, distKm, PAYS } = X;
const PAUSE = +(process.env.PAUSE || 1500);

/* [ce que la personne tape, ce qu'elle veut : pays, latitude, longitude, rayon accepté en km, genre] */
const R = [
  // Noms français bien écrits
  ['Paris', 'FR', 48.857, 2.352, 15], ['Rome', 'IT', 41.893, 12.483, 15], ['Londres', 'GB', 51.507, -0.128, 20], ['Barcelone', 'ES', 41.388, 2.170, 15],
  ['Lisbonne', 'PT', 38.722, -9.139, 15], ['Venise', 'IT', 45.438, 12.327, 15], ['Florence', 'IT', 43.770, 11.256, 15], ['Naples', 'IT', 40.852, 14.268, 15],
  ['Séville', 'ES', 37.389, -5.984, 15], ['Édimbourg', 'GB', 55.953, -3.188, 15], ['Cracovie', 'PL', 50.065, 19.945, 15], ['Copenhague', 'DK', 55.676, 12.568, 15],
  ['Prague', 'CZ', 50.075, 14.437, 15], ['Vienne', 'AT', 48.208, 16.373, 15], ['Athènes', 'GR', 37.984, 23.728, 15], ['Bruges', 'BE', 51.209, 3.224, 10],
  ['Porto', 'PT', 41.150, -8.611, 15], ['Amsterdam', 'NL', 52.370, 4.895, 15], ['Berlin', 'DE', 52.520, 13.405, 20], ['Budapest', 'HU', 47.498, 19.040, 15],
  // Sans accents, minuscules, espaces
  ['seville', 'ES', 37.389, -5.984, 15], ['edimbourg', 'GB', 55.953, -3.188, 15], ['athenes', 'GR', 37.984, 23.728, 15], ['cesky krumlov', 'CZ', 48.811, 14.315, 8],
  ['obidos', 'PT', 39.361, -9.157, 8], ['tromso', 'NO', 69.649, 18.956, 15], ['malaga', 'ES', 36.721, -4.421, 15], ['cordoue', 'ES', 37.888, -4.779, 15],
  ['geneve', 'CH', 46.204, 6.143, 10], ['reykjavik', 'IS', 64.146, -21.942, 15], ['  PARIS  ', 'FR', 48.857, 2.352, 15], ['new york', 'US', 40.713, -74.006, 25],
  ['saint malo', 'FR', 48.649, -2.026, 8], ['mont saint michel', 'FR', 48.636, -1.511, 8], ['etretat', 'FR', 49.707, 0.205, 6], ['dubai', 'AE', 25.204, 55.270, 30],
  // Noms étrangers (anglais ou langue du pays)
  ['Venice', 'IT', 45.438, 12.327, 15], ['Roma', 'IT', 41.893, 12.483, 15], ['Firenze', 'IT', 43.770, 11.256, 15], ['Lisboa', 'PT', 38.722, -9.139, 15],
  ['Praha', 'CZ', 50.075, 14.437, 15], ['Wien', 'AT', 48.208, 16.373, 15], ['München', 'DE', 48.137, 11.576, 15], ['Munich', 'DE', 48.137, 11.576, 15],
  ['Napoli', 'IT', 40.852, 14.268, 15], ['Athens', 'GR', 37.984, 23.728, 15], ['Brussels', 'BE', 50.850, 4.352, 15], ['Copenhagen', 'DK', 55.676, 12.568, 15],
  ['Krakow', 'PL', 50.065, 19.945, 15], ['Seville', 'ES', 37.389, -5.984, 15], ['Edinburgh', 'GB', 55.953, -3.188, 15], ['Warsaw', 'PL', 52.230, 21.012, 15],
  ['Sevilla', 'ES', 37.389, -5.984, 15], ['Milano', 'IT', 45.464, 9.190, 15], ['Dubrovnik', 'HR', 42.650, 18.094, 10], ['Santorini', 'GR', 36.393, 25.461, 15],
  // Fautes de frappe
  ['Barcelonne', 'ES', 41.388, 2.170, 15], ['Lisbone', 'PT', 38.722, -9.139, 15], ['Amsterdan', 'NL', 52.370, 4.895, 15], ['Edinbourg', 'GB', 55.953, -3.188, 15],
  ['Budapeste', 'HU', 47.498, 19.040, 15], ['Venisse', 'IT', 45.438, 12.327, 15], ['Florance', 'IT', 43.770, 11.256, 15], ['Marakech', 'MA', 31.629, -7.981, 15],
  ['Santorinn', 'GR', 36.393, 25.461, 15], ['Dubrovnick', 'HR', 42.650, 18.094, 10], ['Copenhage', 'DK', 55.676, 12.568, 15], ['Pragues', 'CZ', 50.075, 14.437, 15],
  // Débuts de mot (on tape, la liste se met à jour)
  ['barce', 'ES', 41.388, 2.170, 15], ['lisb', 'PT', 38.722, -9.139, 15], ['amste', 'NL', 52.370, 4.895, 15], ['flore', 'IT', 43.770, 11.256, 15],
  ['santor', 'GR', 36.393, 25.461, 15], ['dubro', 'HR', 42.650, 18.094, 10], ['edimb', 'GB', 55.953, -3.188, 15],
  // Îles
  ['Santorin', 'GR', 36.393, 25.461, 15], ['Capri', 'IT', 40.550, 14.243, 6], ['Majorque', 'ES', 39.62, 2.95, 60], ['Ibiza', 'ES', 38.98, 1.43, 25],
  ['Mykonos', 'GR', 37.446, 25.329, 10], ['Malte', 'MT', 35.90, 14.45, 20], ['Crète', 'GR', 35.24, 24.81, 130], ['Sicile', 'IT', 37.6, 14.0, 150],
  ['Corse', 'FR', 42.15, 9.10, 100], ['Sardaigne', 'IT', 40.1, 9.0, 120], ['Madère', 'PT', 32.75, -16.95, 40], ['Islande', 'IS', 64.9, -18.6, 300],
  ['Bali', 'ID', -8.4, 115.2, 60], ['Île de Ré', 'FR', 46.20, -1.42, 15], ['Belle-Île-en-Mer', 'FR', 47.33, -3.18, 15], ['Ténérife', 'ES', 28.29, -16.63, 40],
  // Régions et sites naturels
  ['Côte amalfitaine', 'IT', 40.63, 14.60, 25], ['Cinque Terre', 'IT', 44.12, 9.71, 15], ['Toscane', 'IT', 43.35, 11.0, 120], ['Provence', 'FR', 43.9, 5.6, 120],
  ['Algarve', 'PT', 37.1, -8.2, 90], ['Dolomites', 'IT', 46.45, 11.85, 80], ['Lac de Côme', 'IT', 46.0, 9.27, 30], ['Pouilles', 'IT', 40.9, 16.6, 160],
  ['Bretagne', 'FR', 48.2, -2.9, 160], ['Normandie', 'FR', 49.1, 0.2, 150], ['Écosse', 'GB', 56.8, -4.2, 250], ['Lacs de Plitvice', 'HR', 44.88, 15.62, 15],
  ['Pompéi', 'IT', 40.749, 14.485, 8], ['Machu Picchu', 'PE', -13.163, -72.545, 30],
  // Pays
  ['Italie', 'IT', 42.8, 12.5, 600], ['Portugal', 'PT', 39.6, -8.0, 400], ['Grèce', 'GR', 39.0, 22.0, 500], ['Japon', 'JP', 36.2, 138.2, 1200],
  // Noms ambigus (ce qu'un Français veut le plus souvent)
  ['Valence', null, 0, 0, 0], ['Grenade', 'ES', 37.177, -3.599, 15], ['Naples', 'IT', 40.852, 14.268, 15], ['Cordoba', 'ES', 37.888, -4.779, 15],
  ['Santiago', null, 0, 0, 0], ['Florence', 'IT', 43.770, 11.256, 15], ['Bergen', 'NO', 60.392, 5.324, 15], ['Nice', 'FR', 43.710, 7.262, 15],
  ['Lyon', 'FR', 45.764, 4.836, 15], ['Bordeaux', 'FR', 44.838, -0.579, 15], ['Annecy', 'FR', 45.899, 6.129, 10], ['Colmar', 'FR', 48.079, 7.358, 10],
  // Monde
  ['Tokyo', 'JP', 35.68, 139.69, 40], ['Kyoto', 'JP', 35.01, 135.77, 20], ['Marrakech', 'MA', 31.629, -7.981, 15], ['Bangkok', 'TH', 13.75, 100.50, 30],
  ['Istanbul', 'TR', 41.01, 28.98, 30], ['Montréal', 'CA', 45.50, -73.57, 20], ['Rio de Janeiro', 'BR', -22.91, -43.17, 30], ['Le Cap', 'ZA', -33.92, 18.42, 30]
];

const sleep = ms => new Promise(r => setTimeout(r, ms));
const OUT = path.join(__dirname, 'recherches-resultat.json');

async function essai([q, cc, lat, lon, rayon]){
  const r = { q, attendu: cc ? `${cc} (±${rayon} km)` : 'ambigu', pb: [], note: [] };
  let res;
  try { res = await Api.chercher(q); } catch(e){ r.pb.push('la recherche plante : ' + e.message); return r; }
  r.propose = res.slice(0, 4).map(x => `${x.name} (${x.cc}${x.type ? ', ' + x.type : ''})`);
  if(!res.length){ r.pb.push('aucun résultat'); return r; }
  const p = res[0];
  if(cc){
    const ok = x => x.cc === cc && distKm(x.lat, x.lon, lat, lon) <= rayon;
    const rg = res.findIndex(ok);
    if(rg === -1) r.pb.push(`le bon lieu n'est pas proposé (1er : ${p.name}, ${p.country})`);
    else if(rg > 0) r.pb.push(`le bon lieu n'est que n°${rg + 1} (1er : ${p.name}, ${p.country})`);
  } else r.note.push('ambigu, 1er : ' + p.name + ' ' + p.cc);
  /* Ce que donne le choix du 1er résultat : guide, lieux, programme de 3 jours. */
  try {
    const pg = await Api.pageGuide(p.name, p.lat, p.lon, [p.region, p.country, (PAYS[p.cc] || {}).n], p.pageWv).catch(() => null);
    const [g, near] = await Promise.all([pg && pg.title ? Api.guide(pg.title).catch(() => null) : null, Api.autour(p.lat, p.lon).catch(() => [])]);
    const D = { lat: p.lat, lon: p.lon, name: p.name };
    const lieux = Plan.flanerie(Plan.lieux(g, near, { lat: p.lat, lon: p.lon, nom: p.name }), D);
    const prog = Plan.programme({ lieux, restos: [], sorties: [], cafes: [], jours: 3, profil: { rythme: 'equilibre', envies: [] }, seed: 1, centre: D, environs: [], pluie: [] });
    const v = prog.map(j => j.matin ? j.matin.length + j.aprem.length : 0);
    r.guide = pg && pg.title || null; r.lieux = lieux.length; r.visites = v;
    if(!r.guide) r.note.push('pas de guide Wikivoyage');
    if(lieux.length < 3) r.pb.push(`presque rien à visiter (${lieux.length} lieux) au point choisi`);
    else if(!v[0]) r.pb.push('1er jour vide');
    r.premierJour = prog[0] && prog[0].matin ? prog[0].matin.concat(prog[0].aprem).slice(0, 4).map(x => x.nom) : [];
  } catch(e){ r.pb.push('PLANTAGE guide/programme : ' + String(e && e.message || e).slice(0, 200)); }
  return r;
}

(async () => {
  const [a, b] = process.argv.slice(2).map(Number);
  const liste = R.slice(a || 0, b || R.length);
  const tous = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : [];
  for(const x of liste){
    const r = await essai(x);
    const k = tous.findIndex(y => y.q === r.q); if(k >= 0) tous[k] = r; else tous.push(r);
    console.log(`${r.pb.length ? '✖' : '✔'} « ${r.q} » → ${(r.propose || [])[0] || 'rien'}${r.lieux != null ? ` · ${r.lieux} lieux · jours ${r.visites.join('/')}` : ''}${r.pb.length ? '\n     ' + r.pb.join('\n     ') : ''}`);
    fs.writeFileSync(OUT, JSON.stringify(tous, null, 1));
    await sleep(PAUSE);
  }
  const pb = tous.filter(r => r.pb.length);
  console.log(`\n${tous.length - pb.length}/${tous.length} recherches sans problème.`);
  process.exit(0);
})();
