const { charger } = require('./charger');
const X = charger(['data.js', 'culture.js', 'api.js', 'plan.js']);
(async () => {
  const g = await X.Api.guide('Lyon');
  const v = g.listings.filter(l => /fourvi|saint-jean|bellecour/i.test(l.nom));
  v.forEach(l => console.log(l.nom, l.qid, l.sites));
  console.log(await X.Api.notoriete(['Q1001218','Q193304']));
  try { const r = await fetch('https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&origin=*&props=sitelinks&ids=Q193304', {headers:{'User-Agent':'EscaleApp/1.0 (essais)'}}); console.log('wd', r.status); } catch(e) { console.log('wd err', e.message); }
})().catch(e=>console.log('ERR', e.message));
