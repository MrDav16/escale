const { charger } = require('./charger');
const X = charger(['data.js', 'culture.js', 'api.js', 'plan.js']);
async function etape(nom, cc, jours, opts){
  const r = await X.Api.chercher(nom); const l = r.find(x => x.cc === cc) || r[0];
  const pg = await X.Api.pageGuide(l.name, l.lat, l.lon);
  const [g, near] = await Promise.all([pg.title ? X.Api.guide(pg.title) : null, X.Api.autour(l.lat, l.lon)]);
  const centre = { lat: l.lat, lon: l.lon };
  const lieux = X.Plan.lieux(g, near, centre);
  const tc = X.Plan.tempsConseille(lieux, g);
  console.log('==', nom, 'conseillé', tc.jours, 'j', tc.heures, 'h', tc.nb, 'lieux', tc.verdict.e, tc.verdict.t);
  const rm = Math.max(...lieux.slice(0,5).map(x=>x.rang));
  lieux.slice(0, 12).forEach(x => { const c = X.Plan.conseils(x, rm); console.log('   ', x.nom, '|', X.Plan.duree(x), 'min', X.Plan.payant(x) ? 'payant' : '', c.map(y => y.e).join(''), '|', X.Plan.court(x.desc).slice(0, 80)); });
  if(!jours) return;
  const prog = X.Plan.programme({ lieux, restos: X.Plan.restos(g, []), sorties: X.Plan.sorties(g, []), cafes: [], jours, profil: { rythme: 'equilibre' }, seed: 1, centre, environs: X.Plan.environs(g), pluie: [], ...opts });
  console.log('  prog', JSON.stringify(opts));
  prog.forEach(j => console.log(`  J${j.n} [${j.demi || 'plein'}] ${j.titre} : ${j.matin ? 'matin=' + j.matin.map(o => o.nom).join(', ') + ' | dej=' + (j.dej ? j.dej.nom : '—') + ' | aprem=' + j.aprem.map(o => o.nom).join(', ') + ' | dîner=' + (j.diner ? j.diner.nom : '—') : j.excursion ? '(excursion ' + j.excursion.nom + ')' : '(libre)'}`));
}
(async () => {
  await etape('Naples', 'IT', 3, { arrivee: true, debutH: 12.4, forcees: [{ nom: 'Pompéi', lat: 40.75, lon: 14.48 }] });
  await etape('Capri', 'IT', 1, { transfert: true, debutH: 11.6, depart: true, finH: 14.9 });
  await etape('Sintra', 'PT', 0, {});
  await etape('Lisbonne', 'PT', 3, { arrivee: true, debutH: 17.2, depart: true, finH: 11.5 });
})().catch(e => console.log('ERR', e.stack));
