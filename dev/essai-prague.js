const { charger } = require('./charger');
const X = charger(['data.js', 'culture.js', 'api.js', 'plan.js']);
(async () => {
  const near = await X.Api.autour(50.08804, 14.42076);
  console.log('near', near.length, near.slice(0,8).map(p=>p.title+':'+p.sites).join(' | '));
  const j = await (await fetch('https://fr.wikivoyage.org/w/api.php?action=parse&prop=links&page=Prague&format=json&formatversion=2&origin=*')).json();
  console.log((j.parse.links||[]).filter(l=>l.ns===0).map(l=>l.title).filter(t=>/Prague|Mal|Star|Hrad|Nov|Vinoh|Josef/i.test(t)).join(' ; '));
})().catch(e=>console.log('ERR', e.message));
