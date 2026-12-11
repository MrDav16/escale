// Simulation de voyageurs (avec internet, réponses gardées dans dev/cache) : node tests/voyageurs.js [numéros 1,5,7]
// Chaque voyageur cherche sa destination, crée son voyage (vols, rythme, étapes), et on vérifie ce qu'il verrait :
// journées remplies d'heure en heure, pas de doublon, marches raisonnables, photos, idées de repas tout près et typiques.
'use strict';
const fs = require('fs'), path = require('path');
const { charger } = require('../dev/charger');
const X = charger(['data.js', 'culture.js', 'api.js', 'plan.js', 'aeroports.js', 'voyage.js', 'repas.js'],
  ['Repas', 'REPAS', 'Avis', 'Trajet', 'Vols', 'optionsEtape', 'etapesDe', 'photoOk', 'norm']);
const { Api, Plan, Repas, Trajet, PAYS, photoOk, norm, distKm } = X;
X.Avis.cle = () => null; X.Avis.restosPour = () => null;

/* Les voyageurs : destination(s) attendue(s) avec le pays, jours, rythme, heure d'atterrissage et de décollage. */
let V = [
  ['Rome:IT', 4, 'equilibre', '11:20', '18:30'], ['Paris:FR', 3, 'intense', '08:10', '21:00'], ['Barcelone:ES', 5, 'cool', '14:45', '12:00'],
  ['Londres:GB', 4, 'equilibre', '09:30', '19:40'], ['Amsterdam:NL', 3, 'equilibre', '16:20', '17:00'], ['Berlin:DE', 4, 'intense', '10:05', '20:10'],
  ['Prague:CZ', 3, 'equilibre', '12:40', '15:30'], ['Vienne:AT', 3, 'cool', '11:00', '19:00'], ['Budapest:HU', 4, 'equilibre', '21:30', '09:40'],
  ['Athènes:GR', 4, 'intense', '07:50', '22:00'], ['Lisbonne:PT', 3, 'equilibre', '11:20', '18:30'], ['Madrid:ES', 3, 'equilibre', '13:15', '20:45'],
  ['Florence:IT', 3, 'cool', '10:40', '17:20'], ['Venise:IT', 2, 'equilibre', '09:15', '20:30'], ['Dublin:IE', 3, 'equilibre', '12:00', '18:00'],
  ['Copenhague:DK', 3, 'intense', '10:30', '19:00'], ['Stockholm:SE', 4, 'equilibre', '15:10', '16:40'], ['Cracovie:PL', 3, 'equilibre', '11:50', '13:30'],
  ['Bruxelles:BE', 2, 'equilibre', '09:00', '21:15'], ['Séville:ES', 4, 'cool', '18:40', '19:30'], ['Naples:IT', 3, 'equilibre', '11:20', '18:30'],
  ['Hallstatt:AT', 2, 'cool', '10:00', '18:00'], ['Giethoorn:NL', 2, 'equilibre', '11:00', '19:00'], ['Colmar:FR', 3, 'equilibre', '10:30', '17:00'],
  ['Bled:SI', 3, 'cool', '12:15', '16:00'], ['Èze:FR', 2, 'equilibre', '10:00', '20:00'], ['Český Krumlov:CZ', 2, 'equilibre', '09:40', '19:00'],
  ['Rothenburg ob der Tauber:DE', 2, 'cool', '11:30', '18:00'], ['Positano:IT', 3, 'cool', '13:00', '17:30'], ['Gordes:FR', 2, 'equilibre', '11:00', '19:30'],
  ['Óbidos:PT', 2, 'equilibre', '10:20', '20:00'], ['Capri:IT', 2, 'equilibre', '09:50', '19:15'], ['Santorin:GR', 4, 'cool', '14:30', '15:00'],
  ['Majorque:ES', 6, 'equilibre', '10:10', '21:30'], ['Funchal:PT', 5, 'equilibre', '12:30', '13:45'], ['Ajaccio:FR', 4, 'cool', '11:20', '18:30'],
  ['La Valette:MT', 3, 'equilibre', '08:45', '20:20'], ['Zermatt:CH', 3, 'intense', '10:00', '18:00'], ['Chamonix-Mont-Blanc:FR', 3, 'equilibre', '09:30', '19:00'],
  ['Interlaken:CH', 3, 'equilibre', '11:00', '17:00'], ['Tromsø:NO', 3, 'equilibre', '13:20', '14:30'], ['Dubrovnik:HR', 4, 'cool', '15:40', '11:10'],
  ['Naples:IT+Capri:IT+Pompéi:IT', 5, 'equilibre', '11:20', '18:30'], ['Lisbonne:PT+Sintra:PT', 4, 'equilibre', '10:00', '20:00'],
  ['Venise:IT+Vérone:IT', 4, 'intense', '09:30', '21:00'], ['Édimbourg:GB', 3, 'equilibre', '10:50', '19:20'], ['Porto:PT', 4, 'equilibre', '11:20', '18:30'],
  ['Annecy:FR', 2, 'cool', '10:00', '19:00'], ['Kotor:ME', 3, 'equilibre', '12:00', '16:00'], ['Tallinn:EE', 3, 'equilibre', '11:40', '18:10']
];
const H = Plan.HORAIRES;
const pause = ms => new Promise(r => setTimeout(r, ms));
/* Minutes arrondies d'abord (jamais « 13h60 »), heure ramenée entre 0 h et 24 h (« 1h17 (+1 j) »). */
const hm = m => { m = Math.round(m); const j = Math.floor(m / 1440); m -= j * 1440; return Math.floor(m / 60) + 'h' + String(m % 60).padStart(2, '0') + (j > 0 ? ' (+1 j)' : j < 0 ? ' (veille)' : ''); };
const HASARD = process.argv[2] === 'hasard';
/* Mode « libre » : VOYAGES='[["Taormine:*",3,"cool","10:00","18:00"]]' SORTIE=fichier.json node tests/voyageurs.js libre
   (« :* » = la personne touche le 1er résultat de la recherche ; le détail heure par heure est écrit dans le fichier). */
const LIBRE = process.argv[2] === 'libre';
const CHOIX = HASARD || LIBRE ? [] : (process.argv[2] || '').split(',').filter(Boolean).map(Number);
/* Mode « hasard » : node tests/voyageurs.js hasard [nombre] [graine]
   Des destinations tirées au hasard AU MOMENT de l'essai parmi toutes les pages de Wikivoyage (monde entier),
   connues ni de l'appli ni de moi. La personne tape le nom, touche le 1er résultat, et choisit au hasard
   ses jours, son rythme, ses heures d'avion, parfois une 2e étape dans le même pays. */
const ATTENDU = {};
async function tirage(n, graine){
  let s = graine >>> 0 || 1; const alea = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
  const pris = [];
  for(let essai = 0; pris.length < n && essai < 40; essai++){
    const r = await fetch('https://fr.wikivoyage.org/w/api.php?format=json&formatversion=2&action=query&generator=random&grnnamespace=0&grnlimit=50&prop=coordinates|info|pageprops&ppprop=disambiguation&_=' + Date.now() + essai, { headers: { 'User-Agent': 'EscaleApp/1.2 (essais sur ordinateur)' } }).then(x => x.json());
    for(const pg of (r.query && r.query.pages) || []){
      const c = pg.coordinates && pg.coordinates[0];
      if(!c || pg.length < 4000 || (pg.pageprops && 'disambiguation' in pg.pageprops) || /\/|^(Guide|Itinéraire|Liste)/.test(pg.title)) continue;
      const nom = pg.title.replace(/\s*\(.*\)$/, '');
      if(pris.some(x => x.nom === nom)) continue;
      pris.push({ nom, lat: c.lat, lon: c.lon });
      if(pris.length >= n) break;
    }
  }
  const RY = ['cool', 'equilibre', 'intense'], h = () => String(7 + Math.floor(alea() * 15)).padStart(2, '0') + ':' + ['00', '15', '30', '45'][Math.floor(alea() * 4)];
  return pris.map((d, i) => {
    ATTENDU[d.nom] = d;
    const jours = 1 + Math.floor(alea() * 8);
    let dest = d.nom + ':*';
    /* Une fois sur cinq, une 2e étape : une autre destination tirée à moins de 150 km. */
    const autre = pris.find(x => x !== d && distKm(x.lat, x.lon, d.lat, d.lon) < 150);
    if(autre && jours >= 4 && alea() < 0.2) dest += '+' + autre.nom + ':*';
    return [dest, jours, RY[Math.floor(alea() * 3)], h(), h()];
  });
}

const TROUVE = {};
async function chargerDest(q, cc, avant){
  /* Comme dans l'appli : les étapes déjà choisies du voyage aident à trouver la bonne. */
  let res;
  try { res = await Api.chercher(q, { pres: (avant || []).map(e => e.D) }); }
  catch(e){ return { pb: `RÉSEAU : la recherche « ${q} » n'a pas répondu (${String(e && e.message || e).slice(0, 160)})` }; }
  /* Mode hasard : la personne touche le 1er résultat ; on vérifie que c'est bien le lieu qu'elle voulait. */
  if(LIBRE) TROUVE[q] = res.slice(0, 4).map(x => `${x.name} (${x.type || ''} ${x.region || ''}, ${x.country}) ${(+x.lat).toFixed(3)},${(+x.lon).toFixed(3)}`);
  const D = cc === '*' ? res[0] || null : res.find(r => r.cc === cc) || null;
  if(D && cc === '*' && ATTENDU[q] && distKm(D.lat, D.lon, ATTENDU[q].lat, ATTENDU[q].lon) > 60)
    return { pb: `recherche « ${q} » : le 1er résultat est ${D.name} (${D.country}), à ${Math.round(distKm(D.lat, D.lon, ATTENDU[q].lat, ATTENDU[q].lon))} km du lieu voulu${res.slice(1).some(r => distKm(r.lat, r.lon, ATTENDU[q].lat, ATTENDU[q].lon) < 60) ? ' (le bon est plus bas dans la liste)' : ' (le bon n\'est pas proposé)'}` };
  if(!D) return { pb: `« ${q} » : pas trouvé en ${cc} (1er résultat : ${res[0] ? res[0].name + ' ' + res[0].cc : 'rien'})` };
  /* Les pannes (serveur occupé, délai dépassé) ne sont plus avalées : elles sont notées, comme dans l'appli (st.err),
     et le programme est marqué provisoire (Plan.incomplet) au lieu de passer pour une destination « sans guide ». */
  const err = {}, data = {};
  const garde = (cle, p, def) => p.then(v => { data[cle] = v; return v; }, e => { err[cle] = String(e && e.message || e).slice(0, 160); return def; });
  const pg = D.wv ? { title: D.wv, img: D.img } : await garde('page', Api.pageGuide(D.name, D.lat, D.lon, [D.region, D.country, (PAYS[D.cc] || {}).n], D.pageWv), null);
  const [g, near, osm, vois, sites] = await Promise.all([
    pg && pg.title ? garde('guide', Api.guide(pg.title), null) : null,
    garde('near', Api.autour(D.lat, D.lon), []), garde('osm', Api.adressesOSM(D.lat, D.lon), []), garde('vois', Api.voisins(D.lat, D.lon), []),
    garde('sites', Api.sitesCelebres(D.lat, D.lon), null)]);
  /* Comme charger() dans l'appli : une région ou une île s'installe dans sa ville principale. */
  let base = null, dests, guideB = null, nearB = null, osmB = null, voisB = null, sitesB = null;
  const parGuide = Plan.etendue(g);
  if(parGuide || Plan.natureEtendue(D)){
    const proches = Plan.lieux(null, near, { lat: D.lat, lon: D.lon, nom: D.name }).filter(l => distKm(D.lat, D.lon, l.lat, l.lon) < 3).length;
    if(parGuide || proches < 5){
      const r = await garde('base', Api.baseEtendue(g, D, vois), null);
      if(r){ dests = r.dests; if(r.base && r.base.lat != null && distKm(r.base.lat, r.base.lon, D.lat, D.lon) <= 250) base = r.base; }
      if(base) [nearB, osmB, guideB, voisB] = await Promise.all([garde('nearB', Api.autour(base.lat, base.lon), []), garde('osmB', Api.adressesOSM(base.lat, base.lon), []), base.page ? garde('guideB', Api.guide(base.page), null) : null, garde('voisB', Api.voisins(base.lat, base.lon), null)]);
      if(base) sitesB = await garde('sitesB', Api.sitesCelebres(base.lat, base.lon), null);
    }
  }
  const s = Plan.sources({ D, guide: g, near, osm, vois, sites, voisB, sitesB, base, guideB, nearB, osmB, dests });
  Plan.flanerie(s.lieux, s.flaner);
  return { D, g, lieux: s.lieux, osm: base ? osmB : osm, restos: s.restos, sorties: s.sorties, cafes: s.cafes, environs: s.environs, guide: pg && pg.title, base, centre: s.centre, err, incomplet: Plan.incomplet(err, data) };
}

/* L'emploi du temps d'une journée, calculé comme l'écran Programme. */
function horloge(j, H0){
  let clk = (j.hDebut != null ? j.hDebut : H0.deb) * 60; const pas = [];
  const suite = (list, avant) => list.forEach((o, i) => { const a = i ? list[i - 1] : avant; let w = 0; if(a && a.lat != null && o.lat != null) w = Trajet.ville(a, o, false).min; clk += w; pas.push({ o, h: clk, w }); clk += Plan.duree(o); });
  suite(j.matin);
  if(j.avecDej !== false && (j.matin.length || j.aprem.length)){ const hDej = j.matin.length ? Math.max(clk, 720) : Math.max(((j.hApres || 14.25) - 1.25) * 60, (j.hA || 12) * 60); clk = hDej + 75; }
  if(j.aprem.length){ clk = j.matin.length && j.avecDej !== false ? Math.ceil(clk / 15) * 15 : Math.max(clk, (j.hApres || 14.25) * 60); suite(j.aprem, j.matin[j.matin.length - 1]); }
  return { pas, fin: clk };
}

async function voyageur(n, [dests, jours, rythme, arr, dep]){
  const r = { n, voyage: dests, jours, rythme, vols: arr + ' → ' + dep, pb: [], note: [] };
  const etapes = [];
  for(const x of dests.split('+')){ const [q, cc] = x.split(':'); const d = await chargerDest(q, cc, etapes); if(d.pb){ r.pb.push(d.pb); if(LIBRE) r.recherche = TROUVE; return r; } etapes.push(d); }
  const k = etapes.length, base = Math.floor(jours / k);
  const t = { jours, avion: true, voiture: false, vol: { aller: { arr }, retour: { dep } }, etapes: etapes.map((e, i) => ({ dest: e.D, jours: base + (i < jours % k ? 1 : 0) })) };
  const H0 = H[rythme];
  const vusTous = new Map(), pris = new Set();
  for(let i = 0; i < k; i++){
    const e = etapes[i], et = t.etapes[i], o = X.optionsEtape(t, i);
    /* Pannes de réseau : notées à part (r.reseau) et comptées comme problème, pour ne pas prendre un serveur saturé
       pour une destination pauvre. */
    const errs = Object.entries(e.err || {});
    if(errs.length) (r.reseau = r.reseau || {})[e.D.name] = e.err;
    if(e.incomplet && e.incomplet.manque.length) r.pb.push(`RÉSEAU ${e.D.name} : ${e.incomplet.manque.join(', ')} en panne (${errs.filter(([x]) => e.incomplet.manque.includes(x)).map(([, m]) => m).join(' ; ')}) : programme provisoire`);
    if(e.incomplet && e.incomplet.partiel.length) r.note.push(`${e.D.name} : ${e.incomplet.partiel.join(', ')} lu(s) en partie (une partie des demandes a échoué)`);
    errs.filter(([x]) => !(e.incomplet && e.incomplet.manque.includes(x))).forEach(([x, m]) => r.note.push(`${e.D.name} : source « ${x} » en panne (${m})`));
    if(e.incomplet) r.incomplet = Object.assign(r.incomplet || {}, { [e.D.name]: e.incomplet });
    r.note.push(`${e.D.name} (${e.guide || (e.err && (e.err.page || e.err.guide) ? 'guide non chargé : panne' : 'sans guide')}${e.base ? ', base ' + e.base.nom : ''}${e.centre && e.centre.recentre ? ', centre recalé ' + e.centre.lat.toFixed(3) + ',' + e.centre.lon.toFixed(3) : ''}) : ${e.lieux.length} lieux, ${e.restos.filter(x => x.lat != null).length} restos localisés, ${et.jours} j${o.debutH ? ', sur place ' + hm(o.debutH * 60) : ''}${o.finH ? ', quitte le centre ' + hm(o.finH * 60) : ''}`);
    const prog = Plan.programme({ lieux: e.lieux, restos: e.restos, sorties: e.sorties, cafes: e.cafes, jours: et.jours, profil: { rythme, envies: [] }, seed: 1, centre: { lat: e.D.lat, lon: e.D.lon }, environs: e.environs, pluie: [], ...o, ...(e.incomplet ? { incomplet: e.incomplet } : {}) });
    /* Restaurants autour de chaque repas, comme dans l'appli. */
    const st = { D: e.D, derive: { restos: e.restos, lieux: e.lieux }, data: { osm: e.osm }, subs: new Set(), zoneFini: true };
    const pts = prog.flatMap(j => j.matin ? [j.ptMidi || j.matin[j.matin.length - 1] || j.aprem[0], j.ptSoir || j.aprem[j.aprem.length - 1] || j.matin[j.matin.length - 1]] : []).concat(prog.map(j => j.matin && j.matin.concat(j.aprem).slice(-2)[0]));
    let zoneRatee = false;
    st.zone = await Api.restosAutour(pts).catch(() => { zoneRatee = true; r.note.push(e.D.name + ' : restaurants autour des repas indisponibles (OpenStreetMap)'); return []; });
    if(!zoneRatee && !st.zone.length) r.note.push(e.D.name + ' : aucun restaurant à moins de 500 m des repas (lieux isolés)');    const pool = e.lieux.filter(l => l.lat != null && distKm(l.lat, l.lon, e.centre.lat, e.centre.lon) < 6);
    /* Lieux prévus n'importe quel jour du séjour : ils ne sont pas « restants ». */
    const prevus = new Set(prog.flatMap(j => j.matin ? j.matin.concat(j.aprem).map(v => norm(v.nom)) : []));
    const pasPrevu = l => !vusTous.has(norm(l.nom)) && !prevus.has(norm(l.nom));
    prog.forEach(j => {
      const J = `${e.D.name} J${j.n}${j.demi ? ' (' + j.demi + ')' : ''}`;
      if(j.excursion){ if(!j.excursion.nom) r.pb.push(J + ' : excursion sans nom'); return; }
      if(!j.matin){
        if(!['nuit', 'depart-tot'].includes(j.demi) && !(j.demi && o.debutH > 19)) r.note.push(J + ' : jour libre (' + (j.titre || '') + ')');
        /* Demi-journée vide alors qu'il reste plus de 2 h entre l'arrivée (ou le début de journée) et le départ du centre. */
        if(j.demi){
          const deb = j.n === 1 && o.debutH ? Math.max(o.debutH, H0.deb) : H0.deb, fin = j.hD != null && o.finH ? Math.min(o.finH, H0.fin) : H0.fin;
          if((fin - deb) * 60 > 120) r.pb.push(`${J} : jour vide alors que ${Math.round((fin - deb) * 10) / 10} h sont libres`);
        }
        return;
      }
      const visites = j.matin.concat(j.aprem);
      /* Doublons dans tout le voyage */
      visites.forEach(v => { const kk = norm(v.nom); if(vusTous.has(kk)) r.pb.push(`${J} : « ${v.nom} » déjà prévu ${vusTous.get(kk)}`); else vusTous.set(kk, J); });
      for(let a = 0; a < visites.length; a++) for(let b = a + 1; b < visites.length; b++){
        const p = visites[a], q = visites[b];
        if(p.lat != null && q.lat != null && distKm(p.lat, p.lon, q.lat, q.lon) < 0.08 && Plan.genre(p.nom) && Plan.genre(p.nom) === Plan.genre(q.nom)) r.pb.push(`${J} : sans doute le même lieu deux fois : « ${p.nom} » et « ${q.nom} »`);
      }
      Object.entries(Plan.MAXGENRE).forEach(([gn, m]) => { const c = visites.filter(v => Plan.genre(v.nom) === gn).length; if(c > m) r.pb.push(`${J} : ${c} × ${gn}`); });
      const { pas, fin } = horloge(j, H0);
      pas.forEach(p => { if(p.w > 40) r.pb.push(`${J} : ${p.w} min de trajet pour aller à « ${p.o.nom} »`); });
      if(!j.demi){
        const occ = visites.reduce((s, p) => s + Plan.temps(p), 0), budget = ((H0.midi - H0.deb) + (H0.fin - H0.apres)) * 60;
        const libres = pool.filter(pasPrevu).length;
        if(occ < budget * 0.6 && libres > 3) r.pb.push(`${J} : journée peu remplie (${Math.round(occ / 60 * 10) / 10} h de visites sur ${Math.round(budget / 60)} h) alors qu'il reste ${libres} lieux`);
        else if(occ < budget * 0.6) r.note.push(`${J} : journée légère (${Math.round(occ / 60 * 10) / 10} h) : la destination n'a plus d'autres lieux connus`);
        if(fin > 20 * 60) r.pb.push(`${J} : visites jusqu'à ${hm(fin)} (dîner prévu 19 h 30)`);
        if(o.debutH && j.n === 1 && pas[0] && pas[0].h < o.debutH * 60 - 15) r.pb.push(`${J} : 1re visite à ${hm(pas[0].h)} avant d'être arrivé (${hm(o.debutH * 60)})`);
      } else {
        if(j.hD != null && o.finH && fin > o.finH * 60 + 20) r.pb.push(`${J} : dernière visite finit à ${hm(fin)} mais il faut quitter le centre à ${hm(o.finH * 60)}`);
        if(o.debutH && j.n === 1 && pas[0] && pas[0].h < o.debutH * 60 - 15 && j.hDebut != null) r.pb.push(`${J} : 1re visite à ${hm(pas[0].h)} avant d'être arrivé (${hm(o.debutH * 60)})`);
        const dispo = j.n === 1 && o.debutH ? (Math.min(H0.fin, o.finH && jours === 1 ? o.finH : 99) - Math.max(o.debutH, H0.deb)) * 60 - (j.avecDej ? 75 : 0) : null;
        const occ = visites.reduce((s, p) => s + Plan.temps(p), 0);
        if(dispo != null && dispo > 150 && occ < dispo * 0.5 && pool.filter(pasPrevu).length > 3) r.pb.push(`${J} : arrivée ${hm(o.debutH * 60)}, ${Math.round(dispo / 60 * 10) / 10} h libres mais seulement ${Math.round(occ)} min de visites`);
        /* Jour du départ : le temps libre avant de partir doit être utilisé, sans rien faire rater. */
        const dispoD = j.hD != null && o.finH && !(j.n === 1 && o.debutH) ? (Math.min(H0.fin, o.finH) - H0.deb) * 60 - (j.avecDej ? 75 : 0) : null;
        const restent = pool.filter(pasPrevu).length;
        if(dispoD != null && dispoD > 150 && occ < dispoD * 0.45 && restent > 3) r.pb.push(`${J} : départ du centre ${hm(o.finH * 60)}, ${Math.round(dispoD / 60 * 10) / 10} h libres mais seulement ${Math.round(occ)} min de visites`);
      }
      if(j.km > 14) r.pb.push(`${J} : ${Math.round(j.km)} km à pied dans la journée`);
      const sansPhoto = visites.filter(v => !(v.img && photoOk(v.img)));
      if(sansPhoto.length > visites.length / 2 && visites.length > 2) r.note.push(`${J} : ${sansPhoto.length}/${visites.length} visites sans photo`);
      visites.forEach(v => { if(!['monument', 'musee', 'nature', 'vue', 'quartier', 'marche', 'plage'].includes(v.cat)) r.note.push(`${J} : « ${v.nom} » sans type (${v.cat})`); });
      /* Repas */
      const repas = [];
      if(j.avecDej !== false) repas.push(['dej', j.ptMidi || j.matin[j.matin.length - 1] || j.aprem[0]]);
      /* Le jour du départ, un dîner seulement si le programme en garde un (départ du centre assez tard : j.hDiner). */
      const dinerDepart = j.demi && (j.demi.startsWith('depart') || j.demi === 'court');
      if(dinerDepart ? j.diner && j.hDiner != null : true) repas.push(['diner', j.ptSoir || j.aprem[j.aprem.length - 1] || j.matin[j.matin.length - 1]]);
      if(dinerDepart && o.finH >= 19.25 && j.hDiner == null){ const { fin: fv } = horloge(j, H0); if(o.finH * 60 - fv >= 100) r.pb.push(`${J} : pas de dîner alors qu'on quitte le centre à ${hm(o.finH * 60)} et que les visites finissent à ${hm(fv)}`); }
      repas.forEach(([m, pt]) => {
        let id = Repas.idees(st, pt, m, pris, null);
        if(!id.length && m === 'diner' && visites.length > 1) id = Repas.idees(st, visites[visites.length - 2], m, pris, null);
        if(!id.length && m === 'diner') id = Repas.idees(st, { lat: e.centre.lat, lon: e.centre.lon, nom: e.D.name }, m, pris, null);
        const nom = m === 'dej' ? 'midi' : 'soir';
        if(!id.length){ if(m === 'diner' && !zoneRatee) r.pb.push(`${J} ${nom} : aucune idée de restaurant près de « ${pt.nom} »`); else r.note.push(zoneRatee ? `${J} ${nom} : lien « restaurants dans le coin » (serveurs OpenStreetMap indisponibles)` : `${J} ${nom} : pique-nique proposé (rien près de « ${pt.nom} »)`); return; }
        if(id[0].min > 15) r.note.push(`${J} ${nom} : 1re idée à ${id[0].min} min à pied (${id[0].nom})`);
        id.forEach(x => { if(x.chaine) r.pb.push(`${J} ${nom} : chaîne proposée (${x.nom})`); if(x.illisible) r.note.push(`${J} ${nom} : nom illisible (${x.nom})`); if(m === 'diner' && (x.amenity === 'fast_food' || x.genre === 'pouce')) r.pb.push(`${J} soir : snack proposé (${x.nom})`); });
        if(Repas.origine(id[0], e.D).ailleurs) r.note.push(`${J} ${nom} : 1re idée de cuisine étrangère (${id[0].nom} · ${id[0].cuisine})`);
        if(LIBRE) (r.detailRepas = r.detailRepas || []).push(`${J} ${nom} près de « ${pt.nom} » : ` + id.map(x => `${x.nom}${x.nomLocal ? ' [' + x.nomLocal + ']' : ''} (${x.cuisine || x.amenity || '?'}, ${x.min} min, ${(x.raisons || []).join('/')})`).join(' | '));
        /* « Typique » = la cuisine du pays (« Conseillé par le guide » ne suffit pas). */
        r.repas = (r.repas || 0) + 1; r.typiques = (r.typiques || 0) + (id.some(x => (x.raisons || []).some(y => /Typique|Cuisine du pays/.test(y))) ? 1 : 0);
      });
    });
    if(LIBRE) r['detail ' + e.D.name] = prog.map(j => j.excursion ? `J${j.n} excursion ${j.excursion.nom}` : !j.matin ? `J${j.n} ${j.titre || ''} (${j.demi || ''})` : `J${j.n}${j.demi ? ' (' + j.demi + ')' : ''} : ` + horloge(j, H0).pas.map(s => `${hm(s.h)} ${s.o.nom} [${s.o.cat}, ${s.o.lat != null ? distKm(s.o.lat, s.o.lon, e.centre.lat, e.centre.lon).toFixed(1) + ' km du centre' : 'sans position'}, ${Math.round(Plan.duree(s.o))} min]`).join(' → '));
    if(LIBRE) r['excursions possibles ' + e.D.name] = (e.environs || []).map(x => `${x.nom}${x.region ? ' (région)' : ''}${x.lat != null ? ' ' + Math.round(distKm(e.centre.lat, e.centre.lon, x.lat, x.lon)) + ' km' : ''}`
      + (process.env.DETAIL_EXC ? ` [sl ${x.sl == null ? '?' : x.sl}, wv ${x.nwv == null ? '?' : x.nwv}${['cite', 'site', 'ecart', 'coeur', 'ville', 'ile'].filter(k => x[k]).map(k => ', ' + k).join('')}] ${String(x.texte || '').slice(0, 70)}` : ''));
    r['programme ' + e.D.name] = prog.map(j => j.excursion ? `J${j.n} excursion ${j.excursion.nom}` : !j.matin ? `J${j.n} ${j.titre}` : `J${j.n} ${j.matin.length + j.aprem.length} visites, fin ${hm(horloge(j, H0).fin)}`);
  }
  if(LIBRE) r.recherche = TROUVE;
  return r;
}

(async () => {
  if(LIBRE) V = JSON.parse(process.env.VOYAGES || '[]');
  if(HASARD) V = await tirage(+process.argv[3] || 30, +process.argv[4] || Date.now() % 100000);
  const sortie = LIBRE && process.env.SORTIE ? path.resolve(process.env.SORTIE) : path.join(__dirname, HASARD ? 'voyageurs-hasard.json' : 'voyageurs-resultat.json');
  const tous = fs.existsSync(sortie) && CHOIX.length ? JSON.parse(fs.readFileSync(sortie, 'utf8')) : [];
  for(let i = 0; i < V.length; i++){
    if(CHOIX.length && !CHOIX.includes(i + 1)) continue;
    let r;
    try { r = await voyageur(i + 1, V[i]); } catch(e){ r = { n: i + 1, voyage: V[i][0], pb: ['PLANTAGE : ' + String(e && e.stack || e).slice(0, 300)], note: [] }; }
    const k = tous.findIndex(x => x.n === r.n); if(k >= 0) tous[k] = r; else tous.push(r);
    console.log(`#${r.n} ${r.voyage} : ${r.pb.length} problème(s), ${r.note.length} remarque(s)${r.repas ? `, repas typiques ${r.typiques}/${r.repas}` : ''}`);
    r.pb.forEach(p => console.log('   ✖ ' + p));
    fs.writeFileSync(sortie, JSON.stringify(tous.sort((a, b) => a.n - b.n), null, 1));
    await pause(+process.env.PAUSE || 3000);
  }
  process.exit(0);
})();
