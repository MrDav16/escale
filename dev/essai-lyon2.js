const { charger } = require('./charger');
const X = charger(['data.js', 'culture.js', 'api.js', 'plan.js']);
(async () => {
  const g = await X.Api.guide('Lyon');
  const near = await X.Api.autour(45.7485, 4.8467);
  const L = X.Plan.lieux(g, near, {lat:45.7485, lon:4.8467});
  console.log('listings', g.listings.length, 'lieux', L.length);
  L.slice(0,30).forEach(x=>console.log(x.rang.toFixed(0), x.quartier||'-', x.nom));
  console.log('fourv', L.filter(x=>/fourvi|t[êe]te d.or|bellecour|traboule/i.test(x.nom)).map(x=>x.nom+':'+x.rang.toFixed(0)).join(' | '));
})().catch(e=>console.log('ERR', e.message));
