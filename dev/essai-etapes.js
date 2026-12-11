const { charger } = require('./charger');
const X = charger(['data.js', 'culture.js', 'api.js', 'plan.js']);
async function etape(nom, cc, jours, opts, exclure){
  const r = await X.Api.chercher(nom); const l = r.find(x => x.cc === cc) || r[0];
  const pg = await X.Api.pageGuide(l.name, l.lat, l.lon);
  const [g, near, vois] = await Promise.all([pg.title ? X.Api.guide(pg.title) : null, X.Api.autour(l.lat, l.lon), X.Api.voisins(l.lat, l.lon).catch(e => { console.log('voisins KO', e.message); return []; })]);
  const centre = { lat: l.lat, lon: l.lon };
  const env = X.Plan.environs(g);
  vois.filter(v => v.d < 60 && v.wv).forEach(v => { if(!env.some(e => e.nom === v.nom)) env.push({ nom: v.nom, page: v.wv, texte: '' }); });
  const prog = X.Plan.programme({ lieux: X.Plan.lieux(g, near, centre), restos: X.Plan.restos(g, []), sorties: X.Plan.sorties(g, []), cafes: [], jours, profil: { rythme: 'equilibre' }, seed: 1, centre, environs: env.filter(e => !exclure.includes(e.nom)), pluie: [], ...opts });
  console.log('==', nom, JSON.stringify(opts));
  prog.forEach(j => console.log(`  J${j.n} [${j.demi || 'plein'}] ${j.titre} : ${j.matin ? 'matin=' + j.matin.map(o => o.nom).join(', ') + ' | aprem=' + j.aprem.map(o => o.nom).join(', ') + ' | dîner=' + (j.diner ? j.diner.nom : '—') : j.excursion ? '(excursion)' : '(libre)'}`));
}
(async () => {
  await etape('Naples', 'IT', 2, { arrivee: true }, ['Capri']);
  await etape('Capri', 'IT', 2, { transfert: true, depart: true }, ['Naples']);
  await etape('Capri', 'IT', 4, { arrivee: true, depart: true }, []);
})().catch(e => console.log('ERR', e.stack));
