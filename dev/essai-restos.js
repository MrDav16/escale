const { charger } = require('./charger');
const X = charger(['data.js', 'culture.js', 'api.js', 'plan.js', 'voyage.js', 'repas.js'], ['Repas', 'Avis']);
X.Avis.cle = () => null;
(async () => {
  for(const [nom, cc] of (process.argv.slice(2).length ? process.argv.slice(2).map(a => a.split(':')) : [['Rome','IT']])){
    const l = (await X.Api.chercher(nom))[0];
    const pg = await X.Api.pageGuide(l.name, l.lat, l.lon);
    const [g, near] = await Promise.all([pg.title ? X.Api.guide(pg.title) : null, X.Api.autour(l.lat, l.lon)]);
    let osm = []; try { osm = await X.Api.adressesOSM(l.lat, l.lon); } catch(e){}
    const centre = { lat: l.lat, lon: l.lon };
    const lieux = X.Plan.lieux(g, near, centre);
    const restos = X.Plan.restos(g, osm);
    const prog = X.Plan.programme({ lieux, restos, sorties: [], cafes: [], jours: 3, profil: { rythme: 'equilibre' }, seed: 1, centre, environs: X.Plan.environs(g), pluie: [] });
    const st = { D: { cc, name: nom }, derive: { restos, lieux }, data: { osm }, subs: new Set() };
    const pts = prog.flatMap(j => j.matin ? [j.ptMidi || j.matin[j.matin.length-1] || j.aprem[0], j.ptSoir || j.aprem[j.aprem.length-1]] : []);
    let zone = []; try { zone = await X.Api.restosAutour(pts); } catch(e){ console.log('zone err', e.message); }
    st.zone = zone; st.zoneFini = true;
    console.log(`\n=== ${nom} : ${osm.filter(o=>o.amenity==='restaurant').length} restos au centre, ${zone.length} autour des repas`);
    const pris = new Set();
    prog.forEach(j => {
      if(!j.matin) return;
      for(const [m, pt] of [['dej', j.ptMidi || j.matin[j.matin.length-1]], ['diner', j.ptSoir || j.aprem[j.aprem.length-1]]]){
        const id = X.Repas.idees(st, pt, m, pris, null);
        console.log(`J${j.n} ${m} près de « ${pt.nom} » : ` + (id.length ? id.map(r => `${r.nom} [${r.min} min · ${(r.raisons||[]).join(' ')}${r.cuisine ? ' · ' + r.cuisine : ''}]`).join('  |  ') : 'RIEN'));
      }
    });
  }
  process.exit(0);
})();
