const { charger } = require('./charger');
const X = charger(['data.js', 'culture.js', 'api.js', 'plan.js']);
(async () => {
  const r = await X.Api.chercher(process.argv[2]||'Lyon'); const l = r[0];
  const pg = await X.Api.pageGuide(l.name, l.lat, l.lon); console.log('guide', pg.title);
  const g = pg.title ? await X.Api.guide(pg.title) : null; const near = await X.Api.autour(l.lat, l.lon);
  console.log('listings voir', g ? g.listings.filter(x=>x.type==='voir').length : 0);
  const lieux = X.Plan.lieux(g, near, { lat: l.lat, lon: l.lon });
  lieux.slice(0, 25).forEach(x => console.log(x.rang.toFixed(1), x.src, x.cat, x.nom));
  console.log('WP top vues', near.sort((a,b)=>b.taille-a.taille).slice(0,15).map(p=>p.title+':'+p.taille).join(' | '));
})();

