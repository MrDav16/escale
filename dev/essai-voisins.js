const { charger } = require('./charger');
const X = charger(['data.js', 'culture.js', 'api.js', 'plan.js']);
(async () => {
  for (const [n, la, lo] of [['Naples', 40.8518, 14.2681], ['Lisbonne', 38.7167, -9.1333], ['Capri', 40.5507, 14.2426], ['Bordeaux', 44.84, -0.58]]) {
    const v = await X.Api.voisins(la, lo);
    console.log('==', n, v.slice(0, 12).map(x => `${x.nom} (${Math.round(x.d)} km, ${x.nwv}g/${x.sl}${x.ile ? ', île' : ''}${x.wv ? '' : ', sans guide fr'})`).join(' | '));
  }
})().catch(e => console.log('ERR', e.message));

