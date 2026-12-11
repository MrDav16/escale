// node dev/essai-programmes.js  → vérifie guides + programmes sur des lieux variés
const { charger } = require('./charger');
const X = charger(['data.js', 'culture.js', 'api.js', 'plan.js']);
const LIEUX = process.argv.slice(2).length ? process.argv.slice(2) : ['Lisbonne', 'Honfleur', 'Kyoto', 'Marrakech', 'Gordes:FR', 'New York', 'Annecy', 'Reykjavik'];
(async () => {
  let pb = 0;
  for(const q of LIEUX){
    try {
      const [nom, pays] = q.split(':'); const r = await X.Api.chercher(nom); const l = r.find(x => !pays || x.cc === pays) || r[0];
      const pg = await X.Api.pageGuide(l.name, l.lat, l.lon);
      const [g, near, osm, clim] = await Promise.all([
        pg.title ? X.Api.guide(pg.title) : null, X.Api.autour(l.lat, l.lon),
        X.Api.adressesOSM(l.lat, l.lon).catch(() => []), X.Api.climat(l.lat, l.lon).catch(() => null)
      ]);
      const centre = { lat: l.lat, lon: l.lon, nom: l.name };
      const lieux = X.Plan.flanerie(X.Plan.lieux(g, near, centre), { lat: l.lat, lon: l.lon, name: l.name });
      const restos = X.Plan.restos(g, osm), sorties = X.Plan.sorties(g, osm), cafes = X.Plan.cafes(osm), env = X.Plan.environs(g);
      const photos = lieux.filter(x => x.img).length;
      console.log(`\n=== ${q} (${l.cc}) — guide « ${pg.title} » : ${lieux.length} lieux (${photos} avec photo), ${restos.length} restos, ${sorties.length} sorties, ${cafes.length} cafés, ${env.length} excursions`);
      console.log('   Meilleurs mois :', clim ? X.Plan.meilleursMois(clim).map(i => i + 1).join(',') : '?');
      for(const jours of [1, 3, 7]){
        const prog = X.Plan.programme({ lieux, restos, sorties, cafes, jours, profil: { rythme: 'equilibre', envies: ['culture'] }, seed: 1, centre, environs: env, pluie: [] });
        if(prog.length !== jours){ pb++; console.log('   ✗ nombre de jours', prog.length, '≠', jours); }
        let loin = 0;
        prog.forEach(j => {
          if(!j.matin) return;
          const seq = j.matin.concat(j.aprem);
          for(let i = 1; i < seq.length; i++){ const w = X.Plan.marche(seq[i - 1], seq[i]); if(w && w.min > 45) loin++; }
        });
        if(loin) console.log(`   ⚠ ${jours} j : ${loin} trajet(s) de plus de 45 min à pied`);
        if(jours === 3) prog.forEach(j => console.log(`   J${j.n} ${j.titre} : ${j.matin ? j.matin.concat(j.aprem).map(o => o.nom).join(' → ') : j.excursion ? '(excursion)' : '(libre)'} | déj: ${j.dej ? j.dej.nom : '—'} | soir: ${j.diner ? j.diner.nom : '—'}`));
      }
      const v = X.Plan.valise({ jours: 3, mois: 6, cc: l.cc, profil: {}, climat: clim, dest: l.name });
      if(v.length < 10){ pb++; console.log('   ✗ valise trop courte'); }
    } catch(e){ pb++; console.log(`\n=== ${q} : ÉCHEC`, e.stack); }
  }
  console.log(pb ? `\n${pb} problème(s)` : '\nTout est bon.');
  process.exit(pb ? 1 : 0);
})();
