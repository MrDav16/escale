const { charger } = require('./charger');
const X = charger(['data.js', 'culture.js', 'api.js', 'plan.js']);
(async () => {
  const g = await X.Api.guide('Lyon');
  console.log(Object.keys(g), 'listings', g.listings.length, 'sections', (g.sections||[]).map(s=>s.titre||s.t||s).slice(0,30).join(' | '));
  console.log('types', [...new Set(g.listings.map(l=>l.type))]);
})().catch(e=>console.log('ERR', e.message));
