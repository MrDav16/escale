// node dev/essai-guide.js "Lisbonne"
const { charger } = require('./charger');
const X = charger(['data.js', 'api.js']);
(async () => {
  const q = process.argv[2] || 'Lisbonne';
  const lieux = await X.Api.chercher(q);
  const l = lieux[0];
  console.log('Lieu :', l.name, l.cc, l.lat, l.lon, l.tz);
  const pg = await X.Api.pageGuide(l.name, l.lat, l.lon);
  console.log('Page :', pg);
  const g = await X.Api.guide(pg.title);
  const par = {};
  g.listings.forEach(x => par[x.type] = (par[x.type] || 0) + 1);
  console.log('Adresses :', par, 'avec coordonnées :', g.listings.filter(x => x.lat).length);
  console.log('Sections :', g.sections.map(s => s.lvl + ':' + s.name).join(' | '));
  console.log('Intro :', (g.intro[0] || '').slice(0, 200));
  console.log('Ex. manger :', JSON.stringify(g.listings.find(x => x.type === 'manger'), null, 1));
  const near = await X.Api.autour(l.lat, l.lon);
  console.log('Wikipédia autour :', near.length, near.slice(0, 12).map(n => n.title).join(', '));
  const cl = await X.Api.climat(l.lat, l.lon);
  console.log('Climat avril :', cl[3]);
  const fx = await X.Api.taux();
  console.log('Taux USD :', fx.rates.USD);
})().catch(e => { console.error('ÉCHEC', e); process.exit(1); });
