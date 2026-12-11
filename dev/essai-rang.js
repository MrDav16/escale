const { charger } = require('./charger');
const X = charger(['data.js', 'culture.js', 'api.js', 'plan.js']);
(async () => {
  for (const n of (process.argv[2]||'Lyon,Kyoto').split(',')) {
    const r = await X.Api.chercher(n); const l = r[0];
    const pg = await X.Api.pageGuide(l.name, l.lat, l.lon);
    const g = await X.Api.guide(pg.title); const near = await X.Api.autour(l.lat, l.lon);
    const L = X.Plan.lieux(g, near, {lat:l.lat, lon:l.lon});
    console.log('==', n, l.lat, l.lon);
    L.slice(0,12).forEach(x=>console.log(x.rang.toFixed(0), x.cat, x.lat==null?'SANS-COORD':(X.distKm(l.lat,l.lon,x.lat,x.lon).toFixed(1)+'km'), x.activite?'ACT':'', x.nom));
    console.log(L.filter(x=>/charles|karl|ch[âa]teau|vieille|horloge|staro|hrad/i.test(x.nom)).map(x=>`${x.nom}:${x.rang.toFixed(0)}:${x.cat}:${x.lat==null?'nocoord':'ok'}`).join(' | '));
  }
})().catch(e=>console.log('ERR', e.message));

