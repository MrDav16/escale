/* Escale — vols, étapes (multi-destinations) et trajets d'un voyage.
   Chargé avant app.js : n'utilise les fonctions de l'appli qu'au moment des clics et des affichages. */

/* ---------- Requêtes web passées par le téléphone (pas de blocage CORS) ---------- */
const HTTP = { n: 0, att: {} };
window.__http = (id, code, txt) => { const f = HTTP.att[id]; if(f){ delete HTTP.att[id]; f(code, txt); } };
function httpTexte(url){
  if(typeof window.Android !== 'undefined' && Android.http){
    return new Promise((ok, ko) => {
      const id = 'h' + (++HTTP.n);
      const t = setTimeout(() => { delete HTTP.att[id]; ko(new Error('Pas de réponse')); }, 45000);
      HTTP.att[id] = (code, txt) => { clearTimeout(t); code >= 200 && code < 300 ? ok(txt) : ko(new Error((code ? 'Erreur ' + code + ' ' : '') + String(txt).slice(0, 300))); };
      Android.http(id, url);
    });
  }
  return fetch(url).then(r => r.text().then(t => { if(!r.ok) throw new Error('Erreur ' + r.status + ' ' + t.slice(0, 300)); return t; }));
}

function dureeTxt(min){
  min = Math.round(min);
  if(min < 60) return min + ' min';
  const h = Math.floor(min / 60), m = min % 60;
  return h + ' h' + (m ? ' ' + String(m).padStart(2, '0') : '');
}

/* ---------- Vols ---------- */
/* Les villes dont le nom français diffère du nom de la liste des aéroports. */
const NOMS_FR_AERO = { 'Lisbonne': 'LIS', 'Genève': 'GVA', 'Londres': 'LHR LGW STN LTN', 'Bruxelles': 'BRU CRL', 'Venise': 'VCE TSF', 'Milan': 'MXP LIN BGY', 'Naples': 'NAP', 'Florence': 'FLR', 'Barcelone': 'BCN', 'Séville': 'SVQ', 'Saragosse': 'ZAZ', 'Athènes': 'ATH', 'Varsovie': 'WAW', 'Cracovie': 'KRK', 'Vienne': 'VIE', 'Munich': 'MUC', 'Cologne': 'CGN', 'Francfort': 'FRA', 'Hambourg': 'HAM', 'Copenhague': 'CPH', 'Édimbourg': 'EDI', 'Bâle': 'BSL', 'Le Caire': 'CAI', 'Alger': 'ALG', 'Tunis': 'TUN', 'New York': 'JFK EWR', 'Montréal': 'YUL', 'Pointe-à-Pitre': 'PTP', 'Guadeloupe': 'PTP', 'Martinique': 'FDF', 'Fort-de-France': 'FDF', 'La Réunion': 'RUN', 'Saint-Denis de la Réunion': 'RUN', 'Tahiti': 'PPT', 'Malte': 'MLA', 'La Valette': 'MLA', 'Majorque': 'PMI', 'Tenerife': 'TFS TFN', 'Madère': 'FNC', 'Héraklion': 'HER', 'Crète': 'HER CHQ', 'Corfou': 'CFU', 'Santorin': 'JTR', 'Bucarest': 'OTP', 'Stockholm': 'ARN', 'Pékin': 'PEK PKX', 'Dubaï': 'DXB', 'Le Cap': 'CPT', 'Mexico': 'MEX', 'Moscou': 'SVO', 'Sicile': 'CTA PMO', 'Sardaigne': 'CAG OLB AHO', 'Corse': 'AJA BIA CLY FSC', 'Açores': 'PDL', 'Canaries': 'LPA TFS ACE FUE' };
const Vols = {
  /* Nom français d'un aéroport, sans liste de régions : un nom qui couvre des aéroports à plus de 100 km les uns des
     autres (Sicile : Catane et Palerme) est une région, pas une ville ; entre deux noms pour le même aéroport
     (Martinique, Fort-de-France), celui qui ressemble à sa ville passe devant. */
  nomFr(a){
    const codes = k => NOMS_FR_AERO[k].split(' ');
    const etendue = k => { const l = codes(k).map(c => Vols.info(c)).filter(Boolean); return l.some(x => l.some(y => distKm(x.lat, x.lon, y.lat, y.lon) > 100)); };
    const cles = Object.keys(NOMS_FR_AERO).filter(k => codes(k).includes(a.code) && !etendue(k));
    const mots = s => norm(s || '').split(' ').filter(w => w.length >= 4);
    const ressemble = k => mots(k).some(w => mots(a.ville).some(v => v.slice(0, 4) === w.slice(0, 4)));
    return cles.find(ressemble) || cles[0] || null;
  },
  depart(){ return (S.profil && S.profil.aeroport) || 'BOD'; },
  direct(){ return !S.profil || S.profil.direct !== false; },
  cle(){ return (S.profil && S.profil.serpapi) || ''; },
  info(code){
    const a = AEROPORTS.find(x => x[0] === code);
    return a ? { code: a[0], nom: a[1], ville: a[2], cc: a[3], lat: a[4], lon: a[5], grand: a[6] } : null;
  },
  /* Aéroports les plus proches d'un lieu (les grands aéroports passent devant les petits tout proches). */
  proches(lat, lon, n = 3){
    const L = AEROPORTS.map(a => ({ code: a[0], nom: a[1], ville: a[2], cc: a[3], lat: a[4], lon: a[5], grand: a[6], d: distKm(lat, lon, a[4], a[5]) })).filter(a => a.d < 200);
    /* Un grand aéroport à moins de 60 km : on ne propose pas les petits aérodromes autour. */
    const grandProche = L.some(b => b.grand && b.d < 60);
    return L.filter(a => a.grand || !grandProche)
      .sort((a, b) => (a.d - (a.grand ? 30 : 0)) - (b.d - (b.grand ? 30 : 0)))
      .slice(0, n);
  },
  /* Nom court d'une ville d'aéroport : « Paris » et non « Paris (Roissy-en-France, Val-d'Oise) ». */
  ville(a){
    if(!a) return '';
    const fr = a.code ? Vols.nomFr(a) : null;
    return fr || String(a.ville || a.nom || a.code).split(/\s*[,(]/)[0].trim();
  },
  chercherAeroport(txt){
    const q = norm(txt);
    if(q.length < 2) return [];
    /* D'abord le code exact, puis la ville qui porte ce nom, puis un mot du nom de l'aéroport ; le trafic départage. */
    const fr = Object.keys(NOMS_FR_AERO).filter(k => norm(k).startsWith(q));
    const parFr = new Set(fr.flatMap(k => NOMS_FR_AERO[k].split(' ')));
    const score = a => {
      const v = norm(a[2] || ''), n = norm(a[1]);
      if(a[0].toLowerCase() === q) return 1000;
      if(parFr.has(a[0])) return 700;
      if(v === q) return 600;
      if(v.startsWith(q)) return 400;
      if(n.split(/[^a-z0-9]+/).some(m => m === q)) return 300;
      if(n.split(/[^a-z0-9]+/).some(m => m.startsWith(q))) return 120;
      return n.includes(q) ? 20 : 0;
    };
    return AEROPORTS.map(a => [a, score(a)]).filter(x => x[1] > 0)
      .sort((a, b) => b[1] - a[1] || b[0][6] - a[0][6]).slice(0, 8).map(x => Vols.info(x[0][0]));
  },
  /* Google Flights, déjà réglé sur le bon jour (et sans escale si demandé). */
  google(orig, dest, date){
    const q = `Vols de ${orig} à ${dest} le ${date} aller simple${Vols.direct() ? ' sans escale' : ''}`;
    return 'https://www.google.com/travel/flights?hl=fr&curr=EUR&q=' + encodeURIComponent(q);
  },
  /* Prix réels des vols (Google Flights, via SerpApi) : il faut la clé gratuite de l'utilisateur. */
  async chercher(orig, dest, date){
    const cle = Vols.cle();
    if(!cle) return null;
    return cached('vols.' + orig + dest + date + (Vols.direct() ? 'd' : ''), 12, async () => {
      const u = 'https://serpapi.com/search.json?engine=google_flights&type=2&currency=EUR&hl=fr&gl=fr'
        + '&departure_id=' + orig + '&arrival_id=' + dest + '&outbound_date=' + date
        + (Vols.direct() ? '&stops=1' : '') + '&api_key=' + encodeURIComponent(cle);
      const j = JSON.parse(await httpTexte(u));
      if(j.error){
        if(/any results|no results/i.test(j.error)) return [];
        throw new Error(j.error);
      }
      return (j.best_flights || []).concat(j.other_flights || [])
        .filter(o => o.price && o.flights && o.flights.length && (!Vols.direct() || o.flights.length === 1))
        .map(o => {
          const f = o.flights[0], g = o.flights[o.flights.length - 1];
          return { prix: o.price, cie: f.airline || '', logo: f.airline_logo || '', num: f.flight_number || '',
            dep: String(f.departure_airport && f.departure_airport.time || '').slice(11, 16),
            arr: String(g.arrival_airport && g.arrival_airport.time || '').slice(11, 16),
            duree: o.total_duration || 0, escales: o.flights.length - 1 };
        })
        .sort((a, b) => a.prix - b.prix);
    });
  },
  /* Compte SerpApi : recherches restantes ce mois-ci (cette vérification ne coûte rien). */
  async compte(cle){
    const j = JSON.parse(await httpTexte('https://serpapi.com/account.json?api_key=' + encodeURIComponent(cle)));
    if(j.error) throw new Error(j.error);
    return j;
  }
};

/* ---------- Étapes et trajets ---------- */
function etapesDe(t){
  if(!t.etapes || !t.etapes.length) t.etapes = [{ dest: t.dest, jours: t.jours }];
  return t.etapes;
}
function recalculerJours(t){ t.jours = etapesDe(t).reduce((s, e) => s + e.jours, 0); t.dest = t.etapes[0].dest; }

const Trajet = {
  /* Moyen de transport entre deux étapes (avec ou sans voiture de location). */
  entre(a, b, voiture){
    const d = distKm(a.lat, a.lon, b.lat, b.lon);
    if(b.ile || a.ile) return { e: '⛴️', mode: 'Bateau (ferry ou bateau rapide)', min: d / 40 * 60 + 20, d, gm: 'transit', note: voiture ? 'Laisse la voiture sur le continent : sur les petites îles elle est souvent interdite ou inutile.' : '' };
    if(d < 3) return { e: '🚶', mode: 'À pied', min: d * 1.3 / 4.5 * 60, d, gm: 'walking' };
    if(voiture && d < 900) return { e: '🚗', mode: 'Voiture', min: d * 1.25 / 70 * 60 + 10, d, gm: 'driving' };
    if(d < 90) return { e: '🚆', mode: 'Train ou bus régional', min: d / 45 * 60 + 20, d, gm: 'transit' };
    if(d < 600) return { e: '🚄', mode: 'Train', min: d / 110 * 60 + 30, d, gm: 'transit' };
    return { e: '✈️', mode: 'Avion', min: d / 700 * 60 + 150, d, gm: 'transit' };
  },
  /* Petit trajet en ville entre deux visites : à pied si c'est raisonnable, sinon transports (ou voiture). */
  ville(a, b, voiture){
    const km = distKm(a.lat, a.lon, b.lat, b.lon) * 1.3;
    const pied = Math.max(1, Math.round(km / 4.5 * 60));
    if(pied <= 22) return { e: '🚶', txt: pied + ' min à pied', gm: 'walking', min: pied, km };
    if(voiture && km > 4){ const m = Math.round(km / 25 * 60 + 8); return { e: '🚗', txt: dureeTxt(m) + ' en voiture', gm: 'driving', min: m, km, alt: pied <= 45 ? 'ou ' + pied + ' min à pied' : '' }; }
    const tc = Math.round(km / 16 * 60 + 8);
    return { e: '🚇', txt: dureeTxt(tc) + ' en transports en commun', gm: 'transit', min: tc, km, alt: pied <= 40 ? 'ou ' + pied + ' min à pied' : '' };
  },
  /* Aéroport ↔ centre. */
  aeroport(ap, D, voiture){
    const d = distKm(ap.lat, ap.lon, D.lat, D.lon);
    /* Île : le bateau seulement si l'aéroport est loin (sur le continent ou une autre île) ; un aéroport à moins de
       20 km est sur l'île elle-même (Mykonos, Corfou). */
    if(D.ile && d >= 20) return { e: '⛴️', mode: 'navette puis bateau', min: d / 35 * 60 + 60 };
    if(voiture) return { e: '🚗', mode: 'voiture de location', min: d / 50 * 60 + 15 };
    if(d < 4) return { e: '🚕', mode: 'taxi ou navette', min: 20 };
    /* Navette, bus ou train : plus le trajet est long, plus il est rapide en moyenne (train ou car direct, moins
       d'arrêts) : 40 km/h en ville, 60 km/h au-delà de 50 km. Plus 15 min d'attente. */
    const v = Math.min(60, 35 + d * 0.5);
    return { e: '🚌', mode: 'navette, bus ou train', min: Math.round(d / v * 60 + 15) };
  },
  maps(a, b, mode = 'transit'){ return `https://www.google.com/maps/dir/?api=1&origin=${a.lat},${a.lon}&destination=${b.lat},${b.lon}&travelmode=${mode}`; },
  /* Ce que le guide Wikivoyage dit pour y aller. */
  conseils(g){
    const s = g ? g.sections.filter(x => /^(aller|acc[eè]s|arriver|y aller|venir|en bateau|en ferry)/i.test(x.name)) : [];
    return s.flatMap(x => x.text).filter(t => t.length > 40).slice(0, 2).map(t => Plan.court(t, 260));
  }
};

/* Heures d'arrivée et de départ → journées raccourcies du programme. */
function heureNum(h){ const m = /^(\d{1,2}):(\d{2})/.exec(h || ''); return m ? +m[1] + m[2] / 60 : null; }
/* Heure lisible : arrondie aux 5 minutes d'abord (jamais « 13 h 60 »), ramenée entre 0 h et 24 h (25,3 → 1 h 20). */
function hTxt(h){ let m = Math.round(h * 12) * 5; m = ((m % 1440) + 1440) % 1440; return Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0'); }
/* Heure tombant en pleine nuit (après minuit et avant 5 h 30) : plus de train ni de bus en général. */
function enPleineNuit(h){ const x = ((h % 24) + 24) % 24; return x < 5.5; }
function aeroportsVoyage(t){
  const E = etapesDe(t), v = t.vol || {};
  const p = E[0].dest, d = E[E.length - 1].dest;
  return { arr: Vols.info(v.aD || (v.aller && v.aller.code) || (Vols.proches(p.lat, p.lon, 1)[0] || {}).code), ret: Vols.info(v.rD || (v.retour && v.retour.code) || (Vols.proches(d.lat, d.lon, 1)[0] || {}).code) };
}
function optionsEtape(t, i){
  const E = etapesDe(t), v = t.vol || {}, D = E[i].dest, voiture = !!t.voiture;
  const o = { textes: {} };
  const ap = aeroportsVoyage(t);
  if(i === 0 && t.avion !== false){
    const hv = v.aller ? heureNum(v.aller.arr) : null;
    const acc = ap.arr ? Trajet.aeroport(ap.arr, D, voiture) : { e: '🚌', mode: 'navette', min: 40 };
    const h = (hv != null ? hv : 12) + 0.5 + acc.min / 60 + 0.4;
    o.arrivee = true; o.debutH = h;
    /* Arrivée au centre après minuit ou avant 5 h 30 : plus de transports en commun, on le dit. */
    const nuitA = hv != null && (h >= 24 || enPleineNuit(h)) && !voiture;
    if(nuitA) o.nuitArrivee = true;
    o.textes.arrivee = `✈️ <b>${hv != null ? 'Atterrissage à ' + esc(v.aller.arr) : 'Arrivée'}${ap.arr ? ' · ' + esc(Vols.ville(ap.arr)) : ''}</b><br>${acc.e} ${esc(acc.mode)}, ~${dureeTxt(acc.min)}${voiture ? ' (récupère ta voiture à l\'aéroport)' : ''} → dans le centre vers <b>${hTxt(h)}</b>${h >= 24 ? ' (dans la nuit)' : ''}.${nuitA ? '<br>⚠️ En pleine nuit, il n\'y a souvent plus de train ni de bus : prévois un taxi ou une nuit près de l\'aéroport.' : ''}${hv == null ? '<br><span class="mute">Heure estimée : choisis ton vol pour un programme précis.</span>' : ''}`;
  } else if(i > 0){
    const prev = E[i - 1].dest, tr = Trajet.entre(prev, D, voiture);
    const h = 9.5 + tr.min / 60 + 0.4;
    o.transfert = true; o.debutH = h;
    o.textes.transfert = `${tr.e} <b>${esc(prev.name)} → ${esc(D.name)}</b><br>${esc(tr.mode)}, ~${dureeTxt(tr.min)} : départ vers 9 h 30, sur place vers <b>${hTxt(h)}</b>.${tr.note ? '<br>' + esc(tr.note) : ''}`;
  }
  if(i === E.length - 1 && t.avion !== false){
    const hv = v.retour ? heureNum(v.retour.dep) : null;
    const acc = ap.ret ? Trajet.aeroport(ap.ret, D, voiture) : { e: '🚌', mode: 'navette', min: 40 };
    const h = (hv != null ? hv : 17) - 2 - acc.min / 60;
    o.depart = true; o.finH = h;
    /* Départ du centre en pleine nuit (vol à 6 h 30 : on part vers 3 h) : prévenir, et dire de partir la veille au soir. */
    const nuitD = hv != null && enPleineNuit(h) && !voiture;
    if(nuitD) o.nuitDepart = true;
    o.textes.depart = `✈️ <b>${hv != null ? 'Vol retour à ' + esc(v.retour.dep) : 'Vol retour'}</b><br>Quitte le centre vers <b>${hTxt(h)}</b>${h < 0 ? ' (la veille)' : ''} : ${acc.e} ${esc(acc.mode)} ~${dureeTxt(acc.min)}, puis 2 h à l'aéroport.${nuitD ? '<br>⚠️ À cette heure-là, il n\'y a souvent plus de train ni de bus : réserve un taxi, ou dors près de l\'aéroport la veille.' : ''}${hv == null ? '<br><span class="mute">Heure estimée : choisis ton vol pour un programme précis.</span>' : ''}`;
  }
  o.forcees = E[i].excursions || [];
  return o;
}

/* Répartit les jours entre les étapes selon ce qu'il y a à voir (et le temps perdu en trajets). */
function repartir(t, besoins){
  const E = etapesDe(t), N = t.jours, k = E.length;
  const need = E.map((e, i) => besoins[i].jours + (i === 0 && t.avion !== false ? 0.5 : 0) + (i === k - 1 && t.avion !== false ? 0.5 : 0) + (i > 0 ? 0.4 : 0));
  const al = E.map(() => 1);
  let reste = N - k;
  while(reste > 0){
    let bi = 0, bv = -1e9;
    need.forEach((n, i) => { const v = n - al[i]; if(v > bv){ bv = v; bi = i; } });
    al[bi]++; reste--;
  }
  let change = false;
  E.forEach((e, i) => { if(e.jours !== al[i]){ e.jours = al[i]; change = true; } });
  return change;
}
function joursTxt(j){ return j <= 0.5 ? 'une demi-journée' : j === 1 ? '1 jour' : (Number.isInteger(j) ? j + ' jours' : Math.floor(j) + ' jour' + (j >= 2 ? 's' : '') + ' ½'); }

/* ---------- Création d'un voyage (avec étapes) ---------- */
function snapDest(D){ const s = { name: D.name, wv: D.wv, cc: D.cc, country: D.country, region: D.region, lat: D.lat, lon: D.lon, tz: D.tz, img: photoOk(D.img) ? D.img : null, ile: D.ile, type: D.type || '' };
  /* Champs facultatifs (absents des voyages déjà enregistrés). */
  if(D.pageWv) s.pageWv = D.pageWv;
  if(D.nature) s.nature = D.nature;
  return s; }

function creerVoyage(D, joursInit){
  const d0 = { j: 1, '2': 2, w: 3, s: 7, p: 10 };
  const a = auj();
  const j0 = joursInit || d0[S.duree] || 3;
  const prop = j0 <= 4 ? plusJ(a, ((5 - a.getDay() + 7) % 7) || 7) : plusJ(a, 14);
  const dep = Vols.info(Vols.depart());
  const o = { start: iso(prop), mois: null, jours: j0, etapes: [{ dest: snapDest(D), jours: j0 }], avion: dep ? distKm(dep.lat, dep.lon, D.lat, D.lon) > 350 : true, voiture: false, sugg: null, q: '' };
  const dejaLa = n => o.etapes.some(e => norm(e.dest.name) === norm(n));
  Api.voisins(D.lat, D.lon).then(v => { o.sugg = v; if(!$('#sheet').hidden) ouvrirSheet(rendu); }).catch(() => { o.sugg = []; });

  const ajouter = (dest) => {
    if(dejaLa(dest.name)) return toast('Déjà dans ton voyage');
    o.etapes.push({ dest, jours: 1 });
    tap(); ouvrirSheet(rendu); toast(dest.name + ' ajouté ✨');
  };
  const carteSugg = v => `<div class="vsugg">
      <div class="th" style="${v.img ? `background-image:url('${esc(v.img)}')` : ''}">${v.img ? '' : (v.ile ? '🏝️' : '📍')}</div>
      <div class="flex1"><b>${esc(v.nom)}</b><div class="small mute">${v.ile ? '🏝️ ' : ''}à ${Math.round(v.d)} km${v.desc ? ' · ' + esc(v.desc.slice(0, 60)) : ''}</div></div>
      <button class="btn sm ${dejaLa(v.nom) ? 's' : 'a'}" ${act(() => ajouter({ name: v.nom, wv: v.wv, cc: D.cc, country: D.country, lat: v.lat, lon: v.lon, img: v.img, ile: v.ile }), 'sheet')}>${dejaLa(v.nom) ? '✓' : '+ Ajouter'}</button></div>`;
  const interrupteur = (cle, e, titre, sous, sousOui) => (sous = o[cle] && sousOui ? sousOui : sous, `<button class="etape tap" style="width:100%" ${act(() => { o[cle] = !o[cle]; ouvrirSheet(rendu); }, 'sheet')}><span style="font-size:22px">${e}</span>
        <div class="flex1" style="text-align:left"><b>${titre}</b><div class="small mute">${sous}</div></div><span class="tgl ${o[cle] ? 'on' : ''}"></span></button>`);

  const rendu = () => `<h2>Ton voyage</h2>
    <div class="field mt2"><label>QUAND PARS-TU ?</label>${o.start != null ? `<input type="date" class="inp" value="${o.start}" min="${iso(a)}" ${onIn(el => { o.start = el.value || null; }, 'sheet')}>` : `<div class="chips wrap">${MOIS_C.map((m, i) => `<button class="chip ${o.mois === i ? 'on' : ''}" ${act(() => { o.mois = i; ouvrirSheet(rendu); }, 'sheet')}>${m}</button>`).join('')}</div>`}
    <button class="small mt" style="color:var(--accent);font-weight:650" ${act(() => { if(o.start != null){ o.start = null; o.mois = new Date().getMonth(); } else { o.start = iso(prop); o.mois = null; } ouvrirSheet(rendu); }, 'sheet')}>${o.start != null ? 'Je ne connais pas encore la date' : 'Choisir une date précise'}</button></div>

    <div class="field mt2"><label>COMBIEN DE JOURS ?</label>
      <div class="etape"><span style="font-size:22px">🗓️</span><div class="flex1"><b>${pluriel(o.jours, 'jour')}</b><div class="small mute">${o.etapes.length > 1 ? 'Escale répartit les jours selon ce qu\'il y a à voir' : (!joursInit && d0[S.duree] && o.jours === d0[S.duree] && DUREES.some(d => d[0] === S.duree)) ? 'Selon ton choix : ' + DUREES.find(d => d[0] === S.duree)[1] : 'Du jour du départ au jour du retour'}</div></div>
        <button class="mbtn" ${act(() => { if(o.jours > 1){ o.jours--; ouvrirSheet(rendu); } }, 'sheet')}>−</button>
        <button class="mbtn" ${act(() => { if(o.jours < 30){ o.jours++; ouvrirSheet(rendu); } }, 'sheet')}>+</button></div></div>

    <div class="field mt2"><label>TES ÉTAPES</label>
      <div class="col" style="gap:8px">${o.etapes.map((e, i) => `<div class="etape"><span class="num" style="--c:${COULEURS[i % 7]}">${i + 1}</span>
        <div class="flex1"><b>${esc(e.dest.name)}</b>${i ? `<div class="small mute">${Trajet.entre(o.etapes[i - 1].dest, e.dest, o.voiture).e} depuis ${esc(o.etapes[i - 1].dest.name)}</div>` : ''}</div>
        ${i ? `<button class="mbtn" ${act(() => { o.etapes.splice(i, 1); ouvrirSheet(rendu); }, 'sheet')}>✕</button>` : ''}</div>`).join('')}</div></div>

    <div class="field mt2"><label>À CÔTÉ, ÇA VAUT LE DÉTOUR</label>
      ${o.sugg == null ? '<div class="sk" style="height:64px"></div>' : o.sugg.length ? `<div class="col" style="gap:8px">${o.sugg.slice(0, o.plus ? 14 : 5).map(carteSugg).join('')}</div>
        ${o.sugg.length > 5 && !o.plus ? `<button class="small mt" style="color:var(--accent);font-weight:650" ${act(() => { o.plus = 1; ouvrirSheet(rendu); }, 'sheet')}>Voir d'autres idées</button>` : ''}` : '<p class="small mute">Pas d\'idée trouvée autour pour l\'instant.</p>'}
      <input class="inp mt" placeholder="Ou ajoute une autre ville, île, village…" value="${esc(o.q)}" ${onIn(el => {
        o.q = el.value; clearTimeout(o.tq);
        o.tq = setTimeout(async function chercherEtape(){
          /* Les étapes déjà choisies aident à trouver la bonne (Lagos au Portugal après Évora, pas au Nigeria). */
          const q = o.q;
          let r = [], panne = null;
          if(q.length >= 2){ try { r = await Api.chercher(q, { pres: o.etapes.map(e => e.dest) }); } catch(e){ panne = e; } }
          const box = $('#ajr'); if(!box || q !== o.q) return;
          /* Une panne n'est pas « rien trouvé » : on le dit, avec un bouton pour réessayer. */
          if(panne){ box.innerHTML = `<p class="small mute">${esc(/^Service indisponible/.test(erreurTxt(panne)) ? 'La recherche ne répond pas' : erreurTxt(panne))}.</p><button class="small mt" style="color:var(--accent);font-weight:650" ${act(() => chercherEtape(), 'sheet')}>🔄 Réessayer</button>`; return; }
          box.innerHTML = q.length >= 2 && !r.length ? '<p class="small mute">Aucun lieu trouvé. Essaie une autre orthographe.</p>'
            : r.slice(0, 5).map(l => `<button class="card place tap" style="padding:10px 14px" ${act(() => { o.q = ''; ajouter(snapDest(destDepuisLieu(l))); }, 'sheet')}><div class="tx"><b>${drapeau(l.cc)} ${esc(l.name)}</b><div class="d">${esc([l.region, l.country].filter(Boolean).join(', '))}</div></div></button>`).join('');
        }, 350);
      }, 'sheet')}><div id="ajr" class="list mt"></div></div>

    <div class="field mt2"><label>TRANSPORTS</label><div class="col" style="gap:8px">
      ${interrupteur('avion', '✈️', `Vol ${Vols.direct() ? 'direct ' : ''}depuis ${esc(dep ? Vols.ville(dep) + ' (' + dep.code + ')' : Vols.depart())}`, 'Le programme se cale sur tes heures de vol')}
      ${interrupteur('voiture', '🚗', 'Voiture de location', 'Non : à pied et transports', 'Oui : trajets en voiture')}</div></div>

    <button class="btn a w mt2" ${act(() => {
      const k = o.etapes.length, base = Math.floor(o.jours / k);
      o.etapes.forEach((e, i) => e.jours = Math.max(1, base + (i < o.jours % k ? 1 : 0)));
      const t = { id: 't' + Date.now(), dest: o.etapes[0].dest, etapes: o.etapes, start: o.start, mois: o.start ? dIso(o.start).getMonth() : o.mois, jours: o.etapes.reduce((s, e) => s + e.jours, 0), avion: o.avion, voiture: o.voiture, vol: {}, seed: 1, check: {}, perso: [], depenses: [], notes: '', created: Date.now() };
      S.trips.push(t); sauver(); fermerSheet(); confettis();
      Nav.tab = 'voyages'; document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === 'voyages'));
      Nav.stack = [{ name: 'voyages', p: {} }, { name: 'trip', p: { id: t.id, tab: o.avion && o.start ? 'trajets' : 'programme' } }]; Nav.render(); window.scrollTo(0, 0);
      toast(o.avion && o.start ? 'Choisis tes vols, le programme suivra ✈️' : 'Voyage créé ! Bonne préparation 🧳');
    }, 'sheet')}>✈️ Créer mon voyage</button>`;
  ouvrirSheet(rendu);
}

/* ---------- Programme d'un voyage à plusieurs étapes ---------- */
function ongletProgrammeVoyage(c, t, p, redessiner){
  const E = etapesDe(t);
  const debut = t.start ? dIso(t.start) : null;
  const sts = E.map(e => charger(Object.assign({}, e.dest), redessiner));
  if(!sts.every(st => st.pret || (st.derive.lieux && st.derive.lieux.length > 6))){
    c.innerHTML = chargement(E.length > 1 ? 'Je regarde ce qu\'il y a à voir à chaque étape…' : 'Je trace ton programme…');
    return;
  }
  const besoins = sts.map(st => Plan.tempsConseille(st.derive.lieux, st.data.guide));
  /* Données incomplètes : on ne répartit pas les jours ni n'enregistre tant qu'une source manque ou qu'un nouvel
     essai est prévu ; ce sera fait au retour des données. Une réponse seulement lue en partie, sans nouvel essai
     prévu, ne bloque pas : on répartit avec ce qu'on a. */
  const incomplet = sts.some(st => st.incomplet && (st.incomplet.relance || st.incomplet.manque.length));
  if(E.length > 1 && !t.joursManuel && !incomplet && repartir(t, besoins)) sauver();
  const v = t.vol || {};
  const volsChoisis = t.avion === false || (v.aller && v.retour);
  p.sp = p.sp || [];
  let off = 0;
  const blocs = E.map((e, i) => {
    const D = sts[i].D;
    const opts = optionsEtape(t, i);
    /* Transmis à Plan.programme (prog.incomplet) : l'écran peut signaler un programme provisoire. */
    if(sts[i].incomplet) opts.incomplet = sts[i].incomplet;
    const sp = p.sp[i] = p.sp[i] || {};
    sp.etape = { jours: e.jours, opts, offset: off, debut: debut ? plusJ(debut, off) : null, textes: opts.textes, exclure: E.map(x => x.dest.name), seed: t.seed || 1, voiture: !!t.voiture, trip: t, profil: Object.assign({}, S.profil || {}, t.style || {}) };
    off += e.jours;
    return { e, i, st: sts[i], sp, D, b: besoins[i] };
  });
  const totalBesoin = besoins.reduce((s, b) => s + b.jours, 0);
  /* Une étape légère et proche d'une autre : une excursion à la journée suffit (pas de changement d'hôtel). */
  const enExcursion = (i) => {
    const e = E[i];
    const base = E.map((x, k) => ({ x, k, d: distKm(x.dest.lat, x.dest.lon, e.dest.lat, e.dest.lon) })).filter(y => y.k !== i).sort((a, b) => a.d - b.d)[0];
    if(!base) return;
    base.x.excursions = (base.x.excursions || []).concat([{ nom: e.dest.name, page: e.dest.wv, lat: e.dest.lat, lon: e.dest.lon, img: e.dest.img, ile: e.dest.ile, texte: '' }]);
    base.x.jours += e.jours; E.splice(i, 1); t.joursManuel = false; recalculerJours(t); sauver(); redessiner();
    toast(e.dest.name + ' : en excursion depuis ' + base.x.dest.name);
  };
  const sejour = E.length > 1 || besoins[0].verdict.faible ? `<div class="card p mt">
      <p class="small mute" style="font-weight:700">🧭 TON SÉJOUR, RÉPARTI PAR ESCALE</p>
      <div class="col mt" style="gap:10px">${blocs.map(x => {
        const proche = E.length > 1 && x.b.jours <= 1 && E.some((y, k) => k !== x.i && distKm(y.dest.lat, y.dest.lon, x.D.lat, x.D.lon) < 80);
        return `<div><div class="row" style="gap:10px"><span class="num" style="--c:${COULEURS[x.i % 7]};width:26px;height:26px;border-radius:50%;background:var(--c);color:#fff;display:grid;place-items:center;font-weight:700;flex:none">${x.i + 1}</span>
          <div class="flex1"><b>${esc(x.e.dest.name)}</b> · ${pluriel(x.e.jours, 'jour')}<div class="small mute">⏱️ Conseillé : ${joursTxt(x.b.jours)} · ${x.b.verdict.e} ${esc(x.b.verdict.t)}</div></div></div>
          ${proche || x.b.verdict.faible ? `<div class="btnrow" style="margin-top:6px">${proche ? `<button class="btn sm s" ${act(() => enExcursion(x.i))}>↩️ En excursion d'une journée</button>` : ''}${x.b.verdict.faible && E.length > 1 ? `<button class="btn sm s" ${act(() => { E[x.i ? 0 : 1].jours += x.e.jours; E.splice(x.i, 1); recalculerJours(t); t.joursManuel = false; sauver(); redessiner(); })}>✕ Retirer</button>` : ''}</div>` : ''}</div>`;
      }).join('')}</div>
      ${totalBesoin > t.jours + 0.6 ? `<p class="small mt">⏱️ <b>Programme serré</b> : il faudrait ${joursTxt(totalBesoin)} pour tout voir, on garde l'essentiel.</p>` : ''}
      ${E.length > 1 ? `<button class="small mt" style="color:var(--accent);font-weight:650" ${act(() => modifierEtapes(t))}>${t.joursManuel ? '✏️ Modifier mes jours' : 'Régler les jours moi-même'}</button>` : ''}</div>` : '';
  const titre = E.map(e => e.dest.name).join(' + ');
  if(!parcoursFini(t)){
    c.innerHTML = `<div class="mt2"></div>${parcoursCarte(t, p)}<div class="teaser mt2">${blocs.map(b => `<div class="tz"><span class="num" style="--c:${COULEURS[b.i % 7]}">${b.i + 1}</span><b>${esc(b.e.dest.name)}</b><span class="small mute">${pluriel(b.e.jours, 'jour')} · ⏱️ conseillé ${joursTxt(b.b.jours)}</span></div>`).join('')}<p class="small mute mt">🔒 Ton programme jour par jour apparaît dès que les 2 réglages ci-dessus sont faits.</p></div>`;
    return;
  }
  c.innerHTML = `<div class="mt2"></div>
    ${parcoursCarte(t, p)}
    <div class="mt"><h2>${esc(dureeNom(t.jours))} : ${esc(titre)}</h2><p class="small mute">Rythme ${esc({ cool: 'tranquille', equilibre: 'équilibré', intense: 'à fond' }[(S.profil || {}).rythme] || 'équilibré')} · ${t.voiture ? '🚗 avec voiture' : '🚶 à pied et transports'}${volsChoisis && t.avion !== false ? ' · calé sur tes vols' : ''}</p></div>
    <div class="btnrow"><button class="btn sm a" ${act(() => { t.seed = (t.seed || 1) + 1; sauver(); redessiner(); toast('Nouvelle version 🔀'); })}>🔀 Autre version</button>
    <button class="btn sm s" ${act(() => partager(texteVoyage(t) || blocs.map(b => texteProgramme(b.sp.prog || [], b.D, b.sp.etape.debut)).join('\n\n')))}>📤 Partager</button>
    <button class="btn sm s" ${act(() => { t.voiture = !t.voiture; sauver(); redessiner(); toast(t.voiture ? 'Avec voiture 🚗' : 'Sans voiture 🚶'); })}>${t.voiture ? '🚗 En voiture · changer' : '🚶 Sans voiture · changer'}</button></div>
    ${sejour}
    ${blocs.map(b => `${E.length > 1 ? `<div class="etape-h"><span class="num" style="--c:${COULEURS[b.i % 7]}">${b.i + 1}</span><h3>${esc(b.e.dest.name)}</h3><span class="small mute">${pluriel(b.e.jours, 'jour')}</span></div>` : ''}<div id="et${b.i}"></div>`).join('')}`;
  blocs.forEach(b => Onglets.programme($('#et' + b.i, c), b.st, b.sp));
}
function parcoursFini(t){ const e = etatParcours(t); return e.vols && e.style; }

/* Modifier les étapes d'un voyage existant (jours choisis à la main). */
function modifierEtapes(t){
  const E = etapesDe(t).map(e => ({ dest: e.dest, jours: e.jours, excursions: e.excursions }));
  const D = E[0].dest;
  const o = { sugg: null };
  Api.voisins(D.lat, D.lon).then(v => { o.sugg = v; if(!$('#sheet').hidden) ouvrirSheet(r); }).catch(() => { o.sugg = []; });
  const deja = n => E.some(e => norm(e.dest.name) === norm(n));
  const r = () => `<h2>Les étapes</h2>
    <div class="col mt2" style="gap:8px">${E.map((e, i) => `<div class="etape"><span class="num" style="--c:${COULEURS[i % 7]}">${i + 1}</span><div class="flex1"><b>${esc(e.dest.name)}</b></div>
      <button class="mbtn" ${act(() => { if(e.jours > 1) e.jours--; else if(i) E.splice(i, 1); ouvrirSheet(r); }, 'sheet')}>${e.jours > 1 || !i ? '−' : '✕'}</button><span class="nj">${e.jours} j</span>
      <button class="mbtn" ${act(() => { e.jours++; ouvrirSheet(r); }, 'sheet')}>+</button></div>`).join('')}</div>
    <div class="field mt2"><label>À CÔTÉ, ÇA VAUT LE DÉTOUR</label>${o.sugg == null ? '<div class="sk" style="height:64px"></div>' : `<div class="col" style="gap:8px">${o.sugg.slice(0, 8).map(v => `<div class="vsugg"><div class="th" style="${v.img ? `background-image:url('${esc(v.img)}')` : ''}">${v.img ? '' : '📍'}</div><div class="flex1"><b>${esc(v.nom)}</b><div class="small mute">${v.ile ? '🏝️ ' : ''}à ${Math.round(v.d)} km</div></div>
      <button class="btn sm ${deja(v.nom) ? 's' : 'a'}" ${act(() => { if(!deja(v.nom)){ E.push({ dest: { name: v.nom, wv: v.wv, cc: D.cc, country: D.country, lat: v.lat, lon: v.lon, img: v.img, ile: v.ile }, jours: 1 }); ouvrirSheet(r); } }, 'sheet')}>${deja(v.nom) ? '✓' : '+ Ajouter'}</button></div>`).join('')}</div>`}</div>
    <button class="btn a w mt2" ${act(() => { t.etapes = E; t.joursManuel = true; recalculerJours(t); sauver(); fermerSheet(); Nav.render(); toast('Étapes enregistrées'); }, 'sheet')}>Enregistrer (${pluriel(E.reduce((s, e) => s + e.jours, 0), 'jour')})</button>
    ${t.joursManuel ? `<button class="btn s w mt" ${act(() => { t.etapes = E; t.joursManuel = false; recalculerJours(t); sauver(); fermerSheet(); Nav.render(); toast('Escale répartit les jours 🧭'); }, 'sheet')}>🧭 Laisser Escale répartir les jours</button>` : ''}`;
  ouvrirSheet(r);
}

/* ---------- Onglet Trajets : vols aller-retour et transferts ---------- */
function ongletTrajets(c, t, p, redessiner){
  const E = etapesDe(t), v = t.vol = t.vol || {};
  const debut = t.start ? dIso(t.start) : null;
  const home = Vols.info(Vols.depart());
  const premier = E[0].dest, dernier = E[E.length - 1].dest;
  const arrOpts = Vols.proches(premier.lat, premier.lon, 3), retOpts = Vols.proches(dernier.lat, dernier.lon, 3);
  v.aD = v.aD && arrOpts.some(a => a.code === v.aD) ? v.aD : (arrOpts[0] || {}).code;
  v.rD = v.rD && retOpts.some(a => a.code === v.rD) ? v.rD : (retOpts[0] || {}).code;
  p.res = p.res || {};
  const cle = Vols.cle();

  if(!debut){
    c.innerHTML = `<div class="mt2"></div>${vide('🗓️', 'Choisis tes dates pour voir les vols et les trajets.')}<button class="btn a w" ${act(() => creerDates(t))}>Choisir les dates</button>`;
    return;
  }

  /* Une ligne de vol (aller ou retour) : 3 jours, le jour choisi au milieu. */
  const jambe = (sens) => {
    const aller = sens === 'aller';
    const de = aller ? home.code : v.rD, vers = aller ? v.aD : home.code;
    if(!de || !vers) return `<div class="card p mt"><b>${aller ? '🛫 Aller' : '🛬 Retour'}</b><p class="small mt">Pas d'aéroport à moins de 200 km de ${esc(aller ? premier.name : dernier.name)} : le plus simple est le train ou la voiture (voir « Sur place » plus bas).</p></div>`;
    const jour = aller ? debut : plusJ(debut, t.jours - 1);
    const sel = p['sel' + sens] || iso(jour);
    const dates = [-1, 0, 1].map(k => iso(plusJ(jour, k)));
    const cles = dates.map(d => de + vers + d);
    const lancer = k => {
      const kk = cles[k], d = dates[k];
      if(p.res[kk] === undefined){
        p.res[kk] = null;
        Vols.chercher(de, vers, d).then(r => { p.res[kk] = r || []; redessiner(); }).catch(e => { p.res[kk] = { err: String(e.message || e) }; redessiner(); });
      }
    };
    if(cle){ lancer(1); dates.forEach((d, k) => { if(d === sel) lancer(k); }); if(p['voisins' + sens]){ lancer(0); lancer(2); } }
    const prixMin = k => { const r = p.res[cles[k]]; return Array.isArray(r) && r.length ? r[0].prix : null; };
    const cases = dates.map((d, k) => {
      const r = p.res[cles[k]], px = prixMin(k);
      const bas = !cle ? '' : r === undefined ? 'Voir le prix' : r === null ? '…' : r.err ? '—' : px != null ? px + ' €' : 'Pas de direct';
      return `<button class="vcase ${d === sel ? 'on' : ''} ${k === 1 ? 'prevu' : ''}" ${act(() => { if(!cle) return ouvrir(Vols.google(de, vers, d)); p['sel' + sens] = d; p['voisins' + sens] = true; redessiner(); })}>
        <span class="small">${esc(dIso(d).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }))}</span>${cle ? `<b class="${px != null && px === Math.min(...[0, 1, 2].map(prixMin).filter(x => x != null)) ? 'moins' : ''}">${bas}</b>` : ''}${k === 1 ? '<span class="tag">ta date</span>' : ''}</button>`;
    }).join('');
    /* Un jour de décalage moins cher ? */
    let astuce = '';
    const p0 = prixMin(1);
    [0, 2].forEach(k => {
      const pk = prixMin(k);
      if(pk != null && (p0 == null || pk < p0 - 5) && !astuce){
        const gain = p0 != null ? ` : <b>${p0 - pk} € de moins</b>` : ' (pas de vol direct le jour prévu)';
        astuce = `<div class="astuce">💡 ${aller ? 'Partir' : 'Rentrer'} le <b>${esc(jourFr(dIso(dates[k])))}</b>${gain}.
          <button class="btn sm a mt" ${act(() => {
            if(aller){ t.start = dates[k]; t.mois = dIso(t.start).getMonth(); }
            else { const l = E[E.length - 1]; l.jours = Math.max(1, l.jours + (k === 2 ? 1 : -1)); recalculerJours(t); }
            p.res = {}; p.selaller = null; p.selretour = null; sauver(); toast('Voyage décalé ✨'); Nav.render();
          })}>${aller ? (k === 0 ? 'Partir un jour plus tôt' : 'Partir un jour plus tard') : (k === 2 ? 'Rester un jour de plus' : 'Rentrer un jour plus tôt')}</button></div>`;
      }
    });
    const iSel = dates.indexOf(sel), rSel = p.res[cles[iSel]];
    const choisi = v[sens];
    const liste = !cle ? '' : rSel === null || rSel === undefined ? '<div class="sk mt" style="height:60px"></div>'
      : rSel.err ? `<p class="small mt" style="color:#E5332A">${esc(rSel.err)}</p>`
      : !rSel.length ? `<p class="small mute mt">Aucun vol ${Vols.direct() ? 'direct ' : ''}ce jour-là.</p>`
      : `<div class="col mt" style="gap:6px">${rSel.slice(0, 6).map(f => {
          const on = choisi && choisi.date === sel && choisi.dep === f.dep && choisi.num === f.num;
          return `<button class="vol ${on ? 'on' : ''}" ${act(() => {
            v[sens] = { date: sel, code: aller ? vers : de, dep: f.dep, arr: f.arr, prix: f.prix, cie: f.cie, num: f.num };
            if(sel !== iso(jour)){
              if(aller){ t.start = sel; t.mois = dIso(sel).getMonth(); }
              else { const l = E[E.length - 1]; l.jours = Math.max(1, l.jours + ecart(jour, dIso(sel))); recalculerJours(t); }
              p.res = {}; p.selaller = null; p.selretour = null;
            }
            sauver(); toast('Vol enregistré ✈️'); Nav.render(); apresVol(t, p);
          })}>${f.logo ? `<img src="${esc(f.logo)}" alt="">` : '<span>✈️</span>'}<div class="flex1"><b>${esc(f.dep)} → ${esc(f.arr)}</b><div class="small mute">${esc(f.cie)} ${esc(f.num)} · ${dureeTxt(f.duree)}${f.escales ? ' · ' + pluriel(f.escales, 'escale') : ' · direct'}</div></div><b class="px">${f.prix} €</b>${on ? '<span class="ok">✓</span>' : ''}</button>`;
        }).join('')}</div>`;
    const opts = aller ? arrOpts : retOpts;
    return `<div class="card p mt">
      <div class="row" style="justify-content:space-between"><b>${aller ? '🛫 Aller' : '🛬 Retour'}</b><span class="small mute">${esc(de)} → ${esc(vers)}${Vols.direct() ? ' · vol direct' : ''}</span></div>
      ${opts.length > 1 ? `<div class="chips mt">${opts.map(a => `<button class="chip ${a.code === (aller ? v.aD : v.rD) ? 'on' : ''}" ${act(() => { v[aller ? 'aD' : 'rD'] = a.code; sauver(); redessiner(); })}>${esc(a.code)} · ${esc(Vols.ville(a))} <span class="mute">${Math.round(a.d)} km</span></button>`).join('')}</div>` : ''}
      <div class="vgrid mt">${cases}</div>${astuce}${liste}
      ${choisi ? `<p class="small mt">✅ Choisi : <b>${esc(jourFr(dIso(choisi.date)))}, ${esc(choisi.dep)} → ${esc(choisi.arr)}</b>${choisi.cie ? ', ' + esc(choisi.cie) : ''}${choisi.prix ? ', ' + choisi.prix + ' €' : ''}</p>` : ''}
      ${p['man' + sens] ? `<div class="manvol mt"><p class="small" style="font-weight:650">Mon vol du ${esc(jourFr(dIso(sel)))}</p>
        <div class="row mt" style="gap:8px"><label class="flex1 small mute">Décollage<input type="time" class="inp" id="md${sens}" value="${choisi && choisi.manuel ? esc(choisi.dep) : ''}"></label><label class="flex1 small mute">Atterrissage<input type="time" class="inp" id="ma${sens}" value="${choisi && choisi.manuel ? esc(choisi.arr) : ''}"></label></div>
        <div class="row mt" style="gap:8px"><input class="inp flex1" id="mc${sens}" placeholder="Compagnie" value="${choisi && choisi.manuel ? esc(choisi.cie) : ''}"><input class="inp" style="width:96px" id="mp${sens}" type="number" inputmode="numeric" placeholder="Prix €" value="${choisi && choisi.manuel && choisi.prix ? choisi.prix : ''}"></div>
        <button class="btn sm a mt" ${act(() => {
          const dd = $('#md' + sens).value, aa = $('#ma' + sens).value;
          if(!dd || !aa) return toast('Indique les deux heures');
          v[sens] = { date: sel, code: aller ? vers : de, dep: dd, arr: aa, cie: $('#mc' + sens).value.trim(), prix: +$('#mp' + sens).value || 0, manuel: true, num: '' };
          if(sel !== iso(jour)){ if(aller){ t.start = sel; t.mois = dIso(sel).getMonth(); } else { const l = E[E.length - 1]; l.jours = Math.max(1, l.jours + ecart(jour, dIso(sel))); recalculerJours(t); } }
          p['man' + sens] = false; sauver(); toast('Vol enregistré ✈️'); Nav.render(); apresVol(t, p);
        })}>Enregistrer</button></div>` : ''}
      <div class="btnrow"><button class="btn sm s" ${act(() => { p['man' + sens] = !p['man' + sens]; redessiner(); })}>✍️ J'ai déjà mon vol</button>${cle ? `<button class="btn sm s" ${act(() => ouvrir(Vols.google(de, vers, sel)))}>Google Flights ↗</button>` : ''}</div></div>`;
  };

  /* Trajets entre les étapes, et de l'aéroport au centre. */
  const transferts = E.slice(1).map((e, i) => {
    const a = E[i].dest, b = e.dest, tr = Trajet.entre(a, b, t.voiture);
    const st = charger(Object.assign({}, b), redessiner);
    const cs = Trajet.conseils(st.data.guide);
    return `<div class="card p mt"><div class="row" style="gap:12px"><span style="font-size:26px">${tr.e}</span><div class="flex1"><b>${esc(a.name)} → ${esc(b.name)}</b><div class="small mute">${esc(tr.mode)} · environ ${dureeTxt(tr.min)} · ${Math.round(tr.d)} km</div></div></div>${tr.note ? `<p class="small mt">🚗 ${esc(tr.note)}</p>` : ''}
      ${cs.length ? `<div class="txt small mt">${cs.map(x => `<p>${esc(x)}</p>`).join('')}</div><p class="credit" style="margin:4px 0 0">D'après le guide Wikivoyage de ${esc(b.name)}.</p>` : ''}
      <button class="btn sm s mt" ${act(() => ouvrir(Trajet.maps(a, b, tr.gm)))}>🗺️ ${tr.gm === 'driving' ? 'Itinéraire en voiture' : 'Horaires et itinéraire'}</button></div>`;
  }).join('');
  const aA = Vols.info(v.aD), aR = Vols.info(v.rD);
  const navettes = [aA ? [aA, premier, 'De l\'aéroport au centre'] : null, aR ? [dernier, aR, 'Vers l\'aéroport, au retour'] : null].filter(Boolean)
    .map(([x, y, txt]) => { const ac = Trajet.aeroport(x.code ? x : y, x.code ? y : x, t.voiture); return `<button class="etape tap mt" style="width:100%" ${act(() => ouvrir(Trajet.maps({ lat: x.lat, lon: x.lon }, { lat: y.lat, lon: y.lon }, t.voiture ? 'driving' : 'transit')))}><span style="font-size:22px">${ac.e}</span><div class="flex1" style="text-align:left"><b>${txt}</b><div class="small mute">${esc(Plan.maj(ac.mode))} · ~${dureeTxt(ac.min)} · ${Math.round(distKm(x.lat, x.lon, y.lat, y.lon))} km</div></div><span class="mute">↗</span></button>`; }).join('');

  c.innerHTML = `<div class="mt2"></div>
    ${t.avion === false ? `<div class="card p"><p>Ce voyage est prévu sans avion.</p><button class="btn sm a mt" ${act(() => { t.avion = true; sauver(); redessiner(); })}>✈️ Ajouter les vols</button></div>` : `
    ${!home ? '' : `<p class="small mute">Départ de <b>${esc(Vols.ville(home))}</b> (${esc(home.code)}) · <button class="lien-tap" ${act(() => Nav.go('outil', { o: 'vols' }))}>changer</button></p>`}
    ${home && (v.aD || v.rD) && !cle ? `<p class="mt" style="font-size:13px;color:var(--mute)">Touche une date pour voir les vols.</p>` : ''}
    ${jambe('aller')}${jambe('retour')}
    <div class="mt"><button class="lien-tap small" ${act(() => { t.avion = false; sauver(); redessiner(); })}>Je n'y vais pas en avion</button></div>`}
    ${v.aller && v.retour ? `<button class="btn a w mt2" ${act(() => { p.tab = 'programme'; Nav.render(); window.scrollTo(0, 0); })}>🗓️ Voir mon programme calé sur mes vols</button>` : ''}
    <div class="sec"><h2>Sur place</h2></div>
    <button class="etape tap" style="width:100%" ${act(() => { t.voiture = !t.voiture; sauver(); redessiner(); })}><span style="font-size:22px">🚗</span><div class="flex1" style="text-align:left"><b>Voiture de location</b><div class="small mute">${t.voiture ? 'Oui : trajets en voiture' : 'Non : à pied et transports'}</div></div><span class="tgl ${t.voiture ? 'on' : ''}"></span></button>
    ${E.length > 1 ? `<div class="sec"><h2>Entre les étapes</h2></div>${transferts}` : ''}
    ${t.avion !== false ? `<div class="sec"><h2>Aéroport ↔ centre</h2></div>${navettes}` : ''}
    <p class="credit">${cle ? 'Prix des vols : Google Flights (via SerpApi), à vérifier sur le site de la compagnie avant de réserver. ' : ''}Durées des trajets estimées.</p>`;
}

/* ---------- Outil : Mes vols (aéroport de départ, vols directs, clé des prix) ---------- */
/* Réglages pour le propriétaire (clés SerpApi et Google) : cachés, débloqués en touchant 7 fois la version dans « À propos ». */
function modeAvance(){ return !!(S.profil && (S.profil.avance || S.profil.serpapi || S.profil.google)); }
function outilVols(c, p){
  const pr = S.profil = S.profil || {};
  const dep = Vols.info(Vols.depart());
  c.innerHTML = `<div class="card p"><p class="small mute" style="font-weight:650">MON AÉROPORT DE DÉPART</p>
      <p class="mt"><b>${dep ? esc(dep.code + ' · ' + Vols.ville(dep) + ' — ' + dep.nom) : esc(Vols.depart())}</b></p>
      <input class="inp mt" id="qa" placeholder="Changer : ville ou code (ex. Toulouse, MRS)">
      <div id="ra" class="list mt"></div></div>
    <button class="etape tap mt" style="width:100%" ${act(() => { pr.direct = !Vols.direct(); sauver(); OUTILS.vols(c, p); })}><span style="font-size:22px">🎯</span><div class="flex1" style="text-align:left"><b>Vols directs uniquement</b><div class="small mute">Sans escale</div></div><span class="tgl ${Vols.direct() ? 'on' : ''}"></span></button>
    ${!modeAvance() ? '' : `<details class="avance mt2" ${Vols.cle() || Avis.cle() ? 'open' : ''}><summary>⚙️ Options avancées : prix des vols et avis Google</summary>
    <div class="card p mt"><p class="small mute" style="font-weight:650">PRIX DES VOLS (FACULTATIF)</p>
      <p class="small mt">Pour voir les prix de Google Flights directement dans Escale :</p>
      <ol class="small mt" style="padding-left:20px;line-height:1.6"><li>Crée un compte gratuit sur <b>serpapi.com</b> (environ 250 recherches par mois).</li><li>Copie ta clé « API key ».</li><li>Colle-la ici.</li></ol>
      <button class="btn sm s mt" ${act(() => ouvrir('https://serpapi.com/users/sign_up'))}>Ouvrir serpapi.com ↗</button>
      <input class="inp mt" id="cle" placeholder="Ta clé SerpApi" value="${esc(Vols.cle())}" autocomplete="off" spellcheck="false">
      <div class="btnrow mt"><button class="btn sm a" id="ok">Enregistrer et tester</button>${Vols.cle() ? `<button class="btn sm s" ${act(() => { pr.serpapi = ''; sauver(); OUTILS.vols(c, p); toast('Clé retirée'); })}>Retirer la clé</button>` : ''}</div>
      <p class="small mt" id="etat"></p>
      <p class="credit" style="margin:8px 0 0">Une recherche de vols = un jour sur un trajet. Escale garde les résultats 12 h pour économiser tes recherches.</p></div>
    <div class="card p mt"><p class="small mute" style="font-weight:650">NOTES ET AVIS GOOGLE (FACULTATIF)</p>
      <p class="small mt">Avec ta clé Google, Escale affiche la note et les avis Google de chaque lieu, choisit les restaurants les mieux notés près de ton programme, et fait reculer les lieux décevants.</p>
      <ol class="small mt" style="padding-left:20px;line-height:1.6"><li>Ouvre la console Google Cloud et crée un projet.</li><li>Active « Places API (New) ».</li><li>Crée une « clé API » (Identifiants) et colle-la ici.</li></ol>
      <p class="small mt">Google demande une carte bancaire pour ouvrir le compte, mais environ 1 000 recherches par mois sont gratuites pour chaque type d'appel. Escale n'enregistre pas les notes Google. Conseils : fixe un plafond d'utilisation par jour, et restreins la clé à l'appli Escale (ci-dessous).</p>
      <button class="btn sm s mt" ${act(() => ouvrir('https://console.cloud.google.com/apis/library/places.googleapis.com'))}>Ouvrir la console Google ↗</button>
      <input class="inp mt" id="gcle" placeholder="Ta clé Google (AIza…)" value="${esc(Avis.cle())}" autocomplete="off" spellcheck="false">
      <div class="btnrow mt"><button class="btn sm a" id="gok">Enregistrer et tester</button>${Avis.cle() ? `<button class="btn sm s" ${act(() => { pr.google = ''; sauver(); OUTILS.vols(c, p); toast('Clé retirée'); })}>Retirer la clé</button>` : ''}</div>
      <p class="small mt" id="getat"></p>
      ${NATIF && Android.empreinte ? `<p class="small mt">🔒 Pour que ta clé ne marche que dans Escale : dans la console, « Restrictions relatives aux applications » › Applications Android › nom du paquet <b>fr.escale.voyage</b> et empreinte SHA-1 :</p><p class="small mt" style="word-break:break-all;font-family:monospace">${esc((Android.empreinte() || '').replace(/(..)(?=.)/g, '$1:'))}</p>` : ''}</div></details>`}`;
  const qa = $('#qa', c), ra = $('#ra', c);
  qa.addEventListener('input', () => {
    ra.innerHTML = Vols.chercherAeroport(qa.value).map(a => `<button class="card place tap" style="padding:10px 14px" ${act(() => { pr.aeroport = a.code; sauver(); OUTILS.vols(c, p); toast('Départ : ' + Vols.ville(a)); })}><div class="tx"><b>${esc(a.code)} · ${esc(Vols.ville(a))}</b><div class="d">${drapeau(a.cc)} ${esc(a.nom)}</div></div></button>`).join('');
  });
  if($('#gok', c)) $('#gok', c).addEventListener('click', async () => {
    const k = $('#gcle', c).value.trim(), etat = $('#getat', c);
    pr.google = k; sauver();
    if(!k){ etat.textContent = 'Clé retirée.'; return; }
    etat.textContent = 'Je vérifie ta clé…';
    try {
      const j = await Avis.places('places:searchText', { textQuery: 'Colisée Rome', languageCode: 'fr', maxResultCount: 1 }, 'places.displayName,places.rating,places.userRatingCount', k);
      const pl = (j.places || [])[0];
      etat.innerHTML = pl ? `✅ Clé valide : le Colisée a ${String(pl.rating).replace('.', ',')}/5 (${(pl.userRatingCount || 0).toLocaleString('fr-FR')} avis).` : '✅ Clé acceptée.';
    } catch(e){ etat.innerHTML = `<span style="color:#E5332A">❌ Clé refusée (${esc(String(e.message || e).slice(0, 160))}). Vérifie que « Places API (New) » est bien activée.</span>`; }
  });
  if($('#ok', c)) $('#ok', c).addEventListener('click', async () => {
    const k = $('#cle', c).value.trim(), etat = $('#etat', c);
    pr.serpapi = k; sauver();
    if(!k){ etat.textContent = 'Clé retirée.'; return; }
    etat.textContent = 'Je vérifie ta clé…';
    try {
      const a = await Vols.compte(k);
      const reste = a.total_searches_left != null ? a.total_searches_left : a.plan_searches_left;
      etat.innerHTML = `✅ Clé valide${reste != null ? ` : <b>${reste}</b> recherches restantes ce mois-ci` : ''}.`;
    } catch(e){ etat.innerHTML = `<span style="color:#E5332A">❌ Clé refusée ou pas de connexion (${esc(String(e.message || e).slice(0, 120))}).</span>`; }
  });
}

/* ---------- Le parcours du jour, sur une petite carte (tracé réel à pied) ---------- */
const ROUTES = {};
async function routePied(a, b){
  const k = [a.lat, a.lon, b.lat, b.lon].map(x => (+x).toFixed(5)).join(',');
  if(ROUTES[k]) return ROUTES[k];
  const u = `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${a.lon},${a.lat};${b.lon},${b.lat}?overview=full&geometries=geojson`;
  const j = JSON.parse(await httpTexte(u));
  if(!j.routes || !j.routes.length) throw new Error('pas de trajet');
  return ROUTES[k] = j.routes[0].geometry.coordinates.map(c => [c[1], c[0]]);
}
function parcoursJour(el, pts, voiture){
  if(!el || typeof L === 'undefined') return;
  if(!el.hidden){ el.hidden = true; return; }
  el.hidden = false;
  if(el._map){ el._map.invalidateSize(); return; }
  el.innerHTML = '<div class="pmap"></div><p class="credit" style="margin:6px 0 0">Tracés à pied réels (OpenStreetMap). En bleu : métro, bus ou voiture.</p>';
  const map = el._map = L.map(el.firstChild, { zoomControl: false });
  map.attributionControl.setPrefix(false);
  tuilesOSM(map); Moi.attacher(map);
  map.fitBounds(L.latLngBounds(pts.map(p => [p.lat, p.lon])), { padding: [28, 28], maxZoom: 17 });
  pts.forEach((p, i) => L.marker([p.lat, p.lon], { icon: L.divIcon({ className: 'pnum', html: '<span>' + (i + 1) + '</span>', iconSize: [26, 26], iconAnchor: [13, 13] }) }).addTo(map));
  for(let i = 1; i < pts.length; i++){
    const a = pts[i - 1], b = pts[i], w = Trajet.ville(a, b, voiture);
    const droit = () => L.polyline([[a.lat, a.lon], [b.lat, b.lon]], { color: '#2E6BFF', weight: 4, opacity: .85, dashArray: '6 8' }).addTo(map);
    if(w.gm === 'walking') routePied(a, b).then(ll => L.polyline(ll, { color: '#FF5A36', weight: 5, opacity: .9 }).addTo(map)).catch(() => L.polyline([[a.lat, a.lon], [b.lat, b.lon]], { color: '#FF5A36', weight: 4, opacity: .7, dashArray: '2 8' }).addTo(map));
    else droit();
  }
}

/* ---------- Avis Google (API officielle Google Places, avec la clé de l'utilisateur) ---------- */
function httpReq(url, o = {}){
  if(typeof window.Android !== 'undefined' && Android.http2){
    return new Promise((ok, ko) => {
      const id = 'h' + (++HTTP.n);
      const tm = setTimeout(() => { delete HTTP.att[id]; ko(new Error('Pas de réponse')); }, 30000);
      HTTP.att[id] = (code, txt) => { clearTimeout(tm); code >= 200 && code < 300 ? ok(txt) : ko(new Error((code ? 'Erreur ' + code + ' ' : '') + String(txt).slice(0, 300))); };
      Android.http2(id, o.method || 'GET', url, o.body || '', JSON.stringify(o.headers || {}));
    });
  }
  return fetch(url, { method: o.method || 'GET', headers: o.headers, body: o.body }).then(r => r.text().then(x => { if(!r.ok) throw new Error('Erreur ' + r.status + ' ' + x.slice(0, 300)); return x; }));
}

/* Mémoire de la session seulement (les conditions de Google interdisent de stocker notes et avis). */
const MEMO = new Map();
function memo(k, fn){ if(MEMO.has(k)) return MEMO.get(k); const pr = Promise.resolve().then(fn).catch(e => { MEMO.delete(k); throw e; }); MEMO.set(k, pr); return pr; }

const Avis = {
  cle(){ return (S.profil && S.profil.google) || ''; },
  PRIX: { PRICE_LEVEL_INEXPENSIVE: 1, PRICE_LEVEL_MODERATE: 2, PRICE_LEVEL_EXPENSIVE: 3, PRICE_LEVEL_VERY_EXPENSIVE: 4 },
  async places(chemin, corps, champs, cle){
    const k = cle || Avis.cle();
    const txt = await httpReq('https://places.googleapis.com/v1/' + chemin, {
      method: corps ? 'POST' : 'GET', body: corps ? JSON.stringify(corps) : '',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': k, 'X-Goog-FieldMask': champs }
    });
    return JSON.parse(txt || '{}');
  },
  forme(p){
    if(!p) return false;
    return { gid: p.id, nom: p.displayName && p.displayName.text, note: p.rating || 0, nb: p.userRatingCount || 0, prix: Avis.PRIX[p.priceLevel] || 0,
      uri: p.googleMapsUri, lat: p.location && p.location.latitude, lon: p.location && p.location.longitude,
      type: p.primaryTypeDisplayName && p.primaryTypeDisplayName.text,
      avis: (p.reviews || []).map(r => ({ qui: r.authorAttribution && r.authorAttribution.displayName, note: r.rating, quand: r.relativePublishTimeDescription, texte: (r.text && r.text.text) || (r.originalText && r.originalText.text) || '' })) };
  },
  /* La note d'un lieu (sans le texte des avis : moins cher). */
  lieu(l, D){
    return memo('gnote.' + norm(l.nom).slice(0, 40) + (+l.lat).toFixed(3) + (+l.lon).toFixed(3), async () => {
      const j = await Avis.places('places:searchText', { textQuery: l.nom + (D ? ' ' + D.name : ''), languageCode: 'fr', maxResultCount: 1,
        locationBias: { circle: { center: { latitude: +l.lat, longitude: +l.lon }, radius: 600 } } },
        'places.id,places.displayName,places.rating,places.userRatingCount,places.googleMapsUri,places.location');
      const p = (j.places || [])[0];
      /* Le résultat doit être au bon endroit (moins de 1,5 km), sinon ce n'est pas le même lieu. */
      if(!p || !p.location || distKm(l.lat, l.lon, p.location.latitude, p.location.longitude) > 1.5) return false;
      return Avis.forme(p);
    });
  },
  /* Fiche complète : note + derniers avis. */
  detail(l, D){
    return memo('gfiche.' + norm(l.nom).slice(0, 40) + (l.lat != null ? (+l.lat).toFixed(3) : ''), async () => {
      const corps = { textQuery: l.nom + ' ' + (l.adresse || '') + ' ' + (D ? D.name : ''), languageCode: 'fr', maxResultCount: 1 };
      if(l.lat != null) corps.locationBias = { circle: { center: { latitude: +l.lat, longitude: +l.lon }, radius: 800 } };
      const j = await Avis.places('places:searchText', corps, 'places.id,places.displayName,places.rating,places.userRatingCount,places.priceLevel,places.googleMapsUri,places.location,places.reviews,places.primaryTypeDisplayName');
      return Avis.forme((j.places || [])[0]);
    });
  },
  /* Les restaurants les mieux notés autour d'un point. */
  restos(pt){
    return memo('grestos.' + (+pt.lat).toFixed(3) + (+pt.lon).toFixed(3), async () => {
      const j = await Avis.places('places:searchNearby', { includedTypes: ['restaurant'], maxResultCount: 15, rankPreference: 'POPULARITY', languageCode: 'fr',
        locationRestriction: { circle: { center: { latitude: +pt.lat, longitude: +pt.lon }, radius: 600 } } },
        'places.id,places.displayName,places.rating,places.userRatingCount,places.priceLevel,places.googleMapsUri,places.location,places.primaryTypeDisplayName');
      return (j.places || []).map(Avis.forme).filter(r => r && r.note);
    });
  },
  /* Note lisible : ⭐ 4,6 · 12 k avis */
  txt(g){ return g && g.note ? `⭐ ${String(g.note.toFixed(1)).replace('.', ',')} · ${g.nb >= 1000 ? String(Math.round(g.nb / 100) / 10).replace('.', ',') + ' k' : g.nb} avis` : ''; },
  bonus(g){ return g && g.note && g.nb >= 50 ? (g.note - 4.4) * 50 : 0; },
  /* Charge les notes des meilleurs lieux d'une destination (une seule fois), puis redessine. */
  preparer(st){
    if(!Avis.cle()) return true;
    const ga = st.gavis = st.gavis || {};
    const lieux = (st.derive.lieux || []).filter(l => l.lat != null && !l.activite).slice(0, 35);
    const manque = lieux.filter(l => !(l.id in ga));
    if(manque.length){
      manque.forEach(l => ga[l.id] = null);
      let n = manque.length;
      const fin = () => { if(--n === 0) st.subs.forEach(f => { try { f(); } catch(e){} }); };
      const file = manque.slice();
      const suivant = () => { const l = file.shift(); if(!l) return; Avis.lieu(l, st.D).then(g => { ga[l.id] = g; }).catch(() => { ga[l.id] = false; }).then(() => { fin(); suivant(); }); };
      for(let k = 0; k < 4; k++) suivant();
      clearTimeout(st.gtm); st.gtm = setTimeout(() => { st.gpret = true; st.subs.forEach(f => { try { f(); } catch(e){} }); }, 9000);
    }
    return true;
  },
  /* Restaurants Google pour un point du programme (chargés à la demande). */
  restosPour(st, pt){
    if(!Avis.cle() || !pt) return null;
    const gr = st.grestos = st.grestos || {};
    const k = (+pt.lat).toFixed(3) + ',' + (+pt.lon).toFixed(3);
    if(!(k in gr)){
      gr[k] = null;
      Avis.restos(pt).then(r => { gr[k] = r; }).catch(() => { gr[k] = []; }).then(() => { clearTimeout(st.grtm); st.grtm = setTimeout(() => st.subs.forEach(f => { try { f(); } catch(e){} }), 300); });
    }
    return gr[k];
  },
  choisir(list, pris, budget){
    const ok = (list || []).filter(r => !pris.has(r.nom) && r.note >= 4.2 && r.nb >= 80 && (!budget || !r.prix || Math.abs(r.prix - budget) <= 1));
    const best = ok.sort((a, b) => (b.note + Math.log10(b.nb) * 0.25) - (a.note + Math.log10(a.nb) * 0.25))[0];
    if(!best) return null;
    pris.add(best.nom);
    return { nom: best.nom, lat: best.lat, lon: best.lon, type: 'manger', src: 'google', g: best, cuisine: [best.type, best.prix ? '€'.repeat(best.prix) : ''].filter(Boolean).join(' · ') };
  }
};

/* Fiche d'un lieu ou d'un restaurant : note et derniers avis Google. */
function etoiles(n){ const r = Math.round(n || 0); return '★'.repeat(r) + '☆'.repeat(Math.max(0, 5 - r)); }
function rendreAvis(g, el){
  if(!g || !g.note){ el.innerHTML = '<p class="small mute mt">Pas de note Google trouvée pour ce lieu.</p>'; return; }
  el.innerHTML = `<div class="gbox mt"><div class="row" style="gap:12px"><b class="gbig">${String(g.note.toFixed(1)).replace('.', ',')}</b><div class="flex1"><div class="gst">${etoiles(g.note)}</div><div class="small mute">${g.nb.toLocaleString('fr-FR')} avis sur Google${g.prix ? ' · ' + '€'.repeat(g.prix) : ''}</div></div></div>
    ${(g.avis || []).filter(a => a.texte).slice(0, 3).map(a => `<div class="gav"><div class="small"><b class="gst">${etoiles(a.note)}</b> <span class="mute">${esc(a.qui || '')}${a.quand ? ' · ' + esc(a.quand) : ''}</span></div><p class="small">${esc(Plan.court(a.texte, 240))}</p></div>`).join('')}
    ${g.uri ? `<button class="btn sm s mt" ${act(() => ouvrir(g.uri), 'sheet')}>Tous les avis sur Google Maps ↗</button>` : ''}
    <p class="credit" style="margin:6px 0 0">Note et avis : Google Maps.</p></div>`;
}
function ficheAvis(l, D, el){
  if(!el) return;
  if(Avis.cle()){
    el.innerHTML = '<div class="sk mt" style="height:70px"></div>';
    Avis.detail(l, D).then(g => rendreAvis(g, el)).catch(e => { el.innerHTML = `<p class="small mute mt">Avis Google indisponibles (${esc(String(e.message || e).slice(0, 100))}).</p>`; });
    return;
  }
  if(Vols.cle()){
    el.innerHTML = `<button class="btn sm s mt" ${act(async () => {
      el.innerHTML = '<div class="sk mt" style="height:70px"></div>';
      try {
        const g = await cached('sgm.' + norm(l.nom).slice(0, 40) + (l.lat != null ? (+l.lat).toFixed(3) : ''), 24, async () => {
          const u = 'https://serpapi.com/search.json?engine=google_maps&type=search&hl=fr&q=' + encodeURIComponent(l.nom + ' ' + (D ? D.name : '')) + (l.lat != null ? '&ll=' + encodeURIComponent('@' + l.lat + ',' + l.lon + ',16z') : '') + '&api_key=' + encodeURIComponent(Vols.cle());
          const j = JSON.parse(await httpTexte(u));
          const p = j.place_results || (j.local_results || [])[0];
          if(!p) return false;
          return { note: p.rating || 0, nb: p.reviews || 0, uri: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(l.nom + ' ' + (D ? D.name : '')),
            avis: ((p.user_reviews && p.user_reviews.most_relevant) || []).map(r => ({ qui: r.username, note: r.rating, quand: r.date, texte: r.description || '' })) };
        });
        rendreAvis(g, el);
      } catch(e){ el.innerHTML = '<p class="small mute mt">Avis indisponibles pour l\'instant.</p>'; }
    }, 'sheet')}>⭐ Voir la note Google (1 recherche SerpApi)</button>`;
    return;
  }
  el.innerHTML = '';
}

/* Les deux vols sont choisis : on passe au programme, étape suivante du parcours. */
function apresVol(t, p){
  const v = t.vol || {};
  if(!(v.aller && v.retour) || p.volsFaits) return;
  p.volsFaits = true;
  setTimeout(() => { p.tab = 'programme'; Nav.render(); window.scrollTo(0, 0); toast('Vols choisis ✅ Étape suivante !'); suiteParcours(t); }, 700);
}
