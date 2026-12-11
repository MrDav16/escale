// Essai réel (avec internet) sur des destinations de toute l'Europe : node tests/europe.js [nom1,nom2…]
// Vérifie pour chacune : lieu trouvé, photo correcte, guide, lieux à voir, programme de 3 jours, excursions.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const WWW = path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'www', 'js');
const mem = {};
const ctx = {
  console, setTimeout, clearTimeout, Intl, Date, Math, JSON, Promise, URL, AbortController,
  fetch: (u, o = {}) => fetch(u, Object.assign({}, o, { headers: Object.assign({ 'User-Agent': 'EscaleApp/1.1 (essai de l\'application)' }, o.headers || {}) })),
  localStorage: { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; }, key: i => Object.keys(mem)[i], get length(){ return Object.keys(mem).length; } }
};
vm.createContext(ctx);
const src = 'var Avis = { cle(){ return ""; } };\n' + ['data.js', 'culture.js', 'api.js', 'plan.js', 'repas.js']
  .map(f => fs.readFileSync(path.join(WWW, f), 'utf8')).join('\n;\n') + '\n;globalThis.__x = { Api, Plan, photoOk, PAYS };';
vm.runInContext(src, ctx);
const { Api, Plan, photoOk, PAYS } = ctx.__x;

const LISTE = (process.argv[2] ? process.argv[2].split(',') : [
  'Hallstatt', 'Giethoorn', 'Mykonos', 'Tromsø', 'Kotor', 'Sintra', 'Bled', 'Colmar', 'Rothenburg ob der Tauber', 'Cesky Krumlov',
  'Valletta', 'Ljubljana', 'Tallinn', 'Riga', 'Vilnius', 'Bergen', 'Gdansk', 'Sarajevo', 'Mostar', 'Plovdiv',
  'Bratislava', 'Salzbourg', 'Lucerne', 'Zermatt', 'Annecy', 'Gand', 'Bruges', 'Galway', 'Bath', 'Édimbourg',
  'Séville', 'Grenade', 'Majorque', 'Ibiza', 'Malaga', 'Porto', 'Funchal', 'Corfou', 'Rhodes', 'Split',
  'Positano', 'Taormine', 'Vérone', 'Bologne', 'Lisbonne', 'Naples', 'Capri', 'Ajaccio', 'Saint-Malo', 'Étretat'
]);

const pause = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const lignes = [];
  for(const nom of LISTE){
    const r = { nom };
    try {
      const res = await Api.chercher(nom);
      const l = res[0];
      if(!l){ r.pb = 'introuvable'; lignes.push(r); continue; }
      r.trouve = `${l.name} (${l.cc}) ${l.type}`;
      if(!PAYS[l.cc]) r.pays = 'pays inconnu ' + l.cc;
      const [pg, near, sum] = await Promise.all([
        Api.pageGuide(l.name, l.lat, l.lon).catch(e => ({ err: String(e) })),
        Api.autour(l.lat, l.lon).catch(e => { r.errNear = String(e).slice(0, 60); return []; }),
        Api.resume(l.name, l.lat, l.lon).catch(() => null)
      ]);
      r.guide = pg && pg.title || '—';
      const g = pg && pg.title ? await Api.guide(pg.title).catch(e => { r.errGuide = String(e).slice(0, 60); return null; }) : null;
      let img = pg && pg.img; if(!photoOk(img)) img = null; if(!img && sum && photoOk(sum.img)) img = sum.img;
      r.photo = img ? decodeURIComponent(img.split('/').pop()).slice(0, 40) : 'AUCUNE';
      const centre = { lat: l.lat, lon: l.lon };
      const lieux = Plan.lieux(g, near, centre);
      r.lieux = lieux.length;
      const vois = await Api.voisins(l.lat, l.lon).catch(() => []);
      const env = Plan.environs(g); vois.filter(v => v.d < 60 && v.wv).forEach(v => env.push({ nom: v.nom, page: v.wv, lat: v.lat, lon: v.lon, texte: '' }));
      r.excursions = env.length;
      const prog = Plan.programme({ lieux, restos: Plan.restos(g, []), sorties: [], cafes: [], jours: 3, profil: { rythme: 'equilibre' }, seed: 1, centre, environs: env, pluie: [] });
      r.prog = prog.map(j => (j.matin || []).length + (j.aprem || []).length + (j.excursion ? 'E' : '')).join('/');
      r.top3 = lieux.slice(0, 3).map(x => x.nom.slice(0, 22)).join(' · ');
    } catch(e){ r.pb = String(e).slice(0, 80); }
    lignes.push(r);
    console.log(JSON.stringify(r));
    await pause(+process.env.PAUSE || 8000);
  }
  fs.writeFileSync(path.join(__dirname, 'europe-resultat.json'), JSON.stringify(lignes, null, 1));
})();
