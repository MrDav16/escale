/* Escale — écrans Explorer et Bienvenue, chargement d'une destination. */
'use strict';

/* ================= Destinations ================= */
const DEST = {};
const cleDest = D => (D.wv || D.name) + '|' + (D.lat != null ? D.lat.toFixed(2) : '');

function destDepuisLieu(l){ const D = { name: l.name, cc: l.cc, country: l.country || (PAYS[l.cc] || {}).n || '', region: l.region, lat: l.lat, lon: l.lon, tz: l.tz, ile: !!l.ile, type: l.type || '' };
  /* Champs facultatifs venus de la recherche : page du guide trouvée par Wikidata, nature du lieu (région, île, pays, site…). */
  if(l.pageWv) D.pageWv = l.pageWv;
  if(l.nature) D.nature = l.nature;
  return D; }

async function ouvrirIdee(id){
  const idee = IDEES.find(i => i.t === id);
  const info = await Api.images(IDEES.map(i => i.t)).catch(() => ({}));
  const inf = info[idee.t] || {};
  const D = { name: idee.n || idee.t, wv: idee.t, cc: idee.cc, country: PAYS[idee.cc].n, region: '', lat: inf.lat, lon: inf.lon, img: inf.big || inf.img, idee };
  if(D.lat == null){
    /* Une panne de la recherche n'est pas « aucun résultat » : on dit ce qui se passe. */
    let r;
    try { r = await Api.chercher(D.name); } catch(e){ return toast(erreurTxt(e)); }
    const l = r.find(x => x.cc === idee.cc) || r[0];
    if(!l) return toast('Lieu introuvable pour l\'instant');
    Object.assign(D, { lat: l.lat, lon: l.lon, tz: l.tz, region: l.region });
  }
  Nav.go('dest', { D, tab: 'apercu' });
}

/* Nouveaux essais automatiques quand Wikipédia ou Wikivoyage n'ont pas répondu (serveur occupé, trop lent, pas de
   réseau) : après 8 s, 30 s, 1 min 30 puis 5 min. Pendant le 1er, la destination n'est pas encore « prête » : le
   programme attend au lieu d'être fabriqué presque vide. Une réponse lue en partie est redemandée une fois (75 s). */
const RELANCES = { delais: [8000, 30000, 90000, 300000], partiel: 75000 };
/* Pannes passagères (on réessaie) ; une page absente ou une réponse illisible ne se répare pas en réessayant. */
const PANNE_PASSAGERE = /busy|429|503|ratelimit|maxlag|toomany|abort|timeout|fetch|network|r[ée]seau|load failed|HTTP 5\d\d/i;

/* Charge tout ce qu'on sait sur une destination, morceau par morceau. */
function charger(D, onUpdate){
  const k = cleDest(D);
  const vieux = DEST[k];
  /* Une destination restée incomplète (pas de réseau, réponse lue en partie…) est relancée quand on la rouvre, si
     plus aucun essai automatique n'est prévu. */
  if(vieux && (vieux.err.page || vieux.err.guide || vieux.err.near || vieux.incomplet) && !vieux.relances && Date.now() - vieux.t0 > 15000) delete DEST[k];
  if(DEST[k]){ abonner(DEST[k], onUpdate); return DEST[k]; }
  /* attente : sources dont le 1er nouvel essai est en cours ; relances : essais prévus ; incomplet : voir deriver. */
  const st = DEST[k] = { D, data: {}, err: {}, subs: new Set(), derive: {}, t0: Date.now(), attente: {}, relances: 0, incomplet: null };
  abonner(st, onUpdate);
  let t;
  const maj = () => { clearTimeout(t); t = setTimeout(() => { deriver(st); st.subs.forEach(f => f && f()); }, 60); };
  const run = (name, p) => p.then(v => { delete st.err[name]; st.data[name] = v; maj(); return v; }).catch(e => { st.err[name] = String(e); maj(); });
  /* Source essentielle (page du guide, guide, lieux) : une panne passagère est notée (st.err), puis on réessaie plus
     tard. La promesse ne se termine qu'à la réussite, ou après le dernier essai (elle échoue alors). */
  const essayer = (name, fab, n = 0) => fab().then(v => { delete st.err[name]; delete st.attente[name]; st.data[name] = v; maj(); return v; }, e => {
    st.err[name] = String(e);
    const d = RELANCES.delais[n];
    if(d == null || !PANNE_PASSAGERE.test(st.err[name]) || DEST[k] !== st){ delete st.attente[name]; maj(); throw e; }
    st.attente[name] = n === 0 && !(typeof navigator !== 'undefined' && navigator.onLine === false);
    st.relances++; maj();
    return new Promise(ok => setTimeout(ok, d)).then(() => { st.relances--; if(DEST[k] !== st) throw e; return essayer(name, fab, n + 1); });
  });
  /* Réponse lue en partie (_partiel : une partie des demandes a échoué) : redemandée une fois, sans la mémoire.
     La nouvelle réponse remplace l'ancienne si elle est complète, ou au moins aussi fournie ; apres(w) suit alors. */
  const taille = x => Array.isArray(x) ? x.length : x ? (x.listings || []).length + (x.sections || []).length + (x.title ? 1 : 0) : 0;
  const reprendre = (name, fab, apres) => v => {
    if(v && v._partiel){
      st.relances++;
      setTimeout(() => {
        if(DEST[k] !== st){ st.relances--; return; }
        fab({ frais: true }).then(w => { if(w && (!w._partiel || taille(w) >= taille(v))){ st.data[name] = w; if(apres) return apres(w); } })
          .catch(() => {}).then(() => { st.relances--; maj(); });
      }, RELANCES.partiel);
    }
    return v;
  };
  const { lat, lon } = D;
  run('fc', Api.previsions(lat, lon)).then(fc => { if(fc && fc.timezone && !D.tz) D.tz = fc.timezone; });
  run('clim', Api.climat(lat, lon));
  const pNear = essayer('near', () => Api.autour(lat, lon)).then(reprendre('near', o => Api.autour(lat, lon, 8000, o))).catch(() => undefined);
  run('fx', Api.taux());
  /* Les serveurs OpenStreetMap saturent souvent : on réessaie au calme (après 20 s puis 1 min).
     cle = 'osm' autour du point de la destination, 'osmB' autour de la ville d'appui d'une région. */
  const osm = (P, cle, n) => Api.adressesOSM(P.lat, P.lon).then(v => { delete st.err[cle]; return v; }).catch(e => { if(n < 2) setTimeout(() => run(cle, osm(P, cle, n + 1)), n ? 60000 : 20000); throw e; });
  run('osm', osm(D, 'osm', 0));
  run('sum', Api.resume(D.name, lat, lon));
  const pVois = run('vois', Api.voisins(lat, lon));
  /* Sites célèbres des environs, même sans page de guide (pyramides de Gizeh depuis Le Caire) : des excursions. */
  run('sites', Api.sitesCelebres(lat, lon));
  /* Région, île, lac (Crète, Algarve, lac de Garde) : on s'installe dans sa ville principale (Héraklion, Faro…).
     Les lieux, les restaurants et le guide de cette ville servent au programme ; les autres villes et les sites
     que le guide cite deviennent des excursions. */
  const etendre = async (g, essai = 0) => {
    const parGuide = Plan.etendue(g);
    if(!parGuide && !Plan.natureEtendue(D)) return;
    if(!parGuide){
      /* Pas de rubrique « Villes » : on ne cherche une ville d'appui que si le point est en pleine nature. */
      const near = await pNear;
      const proches = Plan.lieux(null, near, { lat, lon, nom: D.name }).filter(l => distKm(lat, lon, l.lat, l.lon) < 3).length;
      if(proches >= 5) return;
    }
    st.attenteBase = true; maj();
    try {
      if(!parGuide) await pVois;
      const r = await Api.baseEtendue(g, D, st.data.vois);
      delete st.err.base;
      st.dests = r.dests;
      const b = r.base;
      if(!b || b.lat == null || distKm(b.lat, b.lon, lat, lon) > 250) return;
      st.base = b;
      essayer('nearB', () => Api.autour(b.lat, b.lon)).then(reprendre('nearB', o => Api.autour(b.lat, b.lon, 8000, o))).catch(() => {});
      run('osmB', osm(b, 'osmB', 0));
      /* Excursions : les lieux célèbres autour de la ville où l'on dort (pas seulement autour du milieu de la région). */
      run('voisB', Api.voisins(b.lat, b.lon));
      run('sitesB', Api.sitesCelebres(b.lat, b.lon));
      /* « Prêt » attend aussi ce guide (deriver) : pas besoin de l'attendre ici. */
      if(b.page){
        if(g && g.title === b.page) run('guideB', Promise.resolve(g));
        else essayer('guideB', () => Api.guide(b.page)).then(reprendre('guideB', o => Api.guide(b.page, o))).catch(() => {});
      }
    } catch(e){
      /* Ville d'appui introuvable faute de réseau : notée (programme provisoire), un seul nouvel essai plus tard. */
      st.err.base = String(e);
      if(!essai && PANNE_PASSAGERE.test(st.err.base)){
        st.relances++;
        setTimeout(() => { st.relances--; if(DEST[k] === st && !st.base) etendre(g, 1); else maj(); }, RELANCES.delais[1]);
      }
    }
    finally { st.attenteBase = false; maj(); }
  };
  const fabPage = o => D.wv ? Promise.resolve({ title: D.wv, img: D.img }) : Api.pageGuide(D.name, lat, lon, [D.region, D.country, (PAYS[D.cc] || {}).n], D.pageWv, o);
  /* La page trouvée : on lit son guide. Sans page, pas de guide (null) ; une page lue en partie et sans titre est
     redemandée (reprendre) : si elle arrive alors, son guide est lu et remplace l'absence de guide. */
  const lireGuide = (p, tard) => {
    if(p.title) D.wv = p.title;
    if(!D.img && p.img) D.img = p.img;
    if(p.title) return essayer('guide', () => Api.guide(p.title)).then(reprendre('guide', o => Api.guide(p.title, o))).catch(() => undefined)
      /* Une région connue seulement plus tard : sa ville d'appui, si aucune n'a encore été trouvée. */
      .then(g => { if(!tard || !st.base) return etendre(g); });
    if(!tard){ st.data.guide = null; maj(); etendre(null); }
  };
  const pg = essayer('page', fabPage);
  pg.then(p => {
    if(!p){ etendre(null); return; }
    lireGuide(p, false);
    reprendre('page', fabPage, w => w.title ? lireGuide(w, true) : undefined)(p);
  }, () => etendre(null));
  /* Pas de bonne photo dans le guide ni dans Wikipédia : on en cherche une autre. */
  Promise.allSettled([pg, new Promise(ok => { const v = () => ('sum' in st.data || st.err.sum) ? ok() : setTimeout(v, 300); v(); })]).then(() => {
    if(!photoOk(D.img) && !(st.data.sum && photoOk(st.data.sum.img))) run('photo', Api.photoLieu(D.name, lat, lon));
  });
  return st;
}

function deriver(st){
  const { data, D } = st, g = data.guide;
  if(D.img && !photoOk(D.img)) D.img = null;
  if(!D.img && data.sum && photoOk(data.sum.img)) D.img = data.sum.img;
  if(!D.img && photoOk(data.photo)) D.img = data.photo;
  const r = Plan.sources({ D, guide: g, near: data.near, osm: data.osm, vois: data.vois, sites: data.sites, voisB: data.voisB, sitesB: data.sitesB, base: st.base, guideB: data.guideB, nearB: data.nearB, osmB: data.osmB, dests: st.dests });
  st.derive.centre = r.centre;
  st.derive.lieux = r.lieux;
  /* Petit village sans monument référencé : le village lui-même est la visite. */
  if(('near' in data) && ('guide' in data || st.err.guide || st.err.page)) Plan.flanerie(st.derive.lieux, r.flaner);
  /* Lieux sans photo (souvent les conseillés du guide) : on cherche l'image principale de Wikidata. */
  const p18 = data.p18 || {};
  st.derive.lieux.forEach(l => { if(!l.img && l.qid && p18[l.qid]) l.img = p18[l.qid]; });
  /* Une fois par état des sources : un guide arrivé après une panne a lui aussi ses photos. */
  const sigP18 = ['near', 'guide', 'nearB', 'guideB'].map(x => x in data ? 1 : 0).join('');
  if(st.p18 !== sigP18 && ('near' in data) && ('guide' in data || st.err.guide || st.err.page)){
    st.p18 = sigP18;
    const manque = st.derive.lieux.filter(l => !l.img && l.qid && !p18[l.qid]).sort((a, b) => (b.src === 'guide') - (a.src === 'guide')).map(l => l.qid);
    if(manque.length) Api.photosWikidata(manque).then(v => {
      if(!v || !Object.keys(v).length) return;
      data.p18 = Object.assign({}, data.p18, v); deriver(st); st.subs.forEach(f => f && f());
    }).catch(() => {});
  }
  st.derive.restos = r.restos;
  st.derive.sorties = r.sorties;
  st.derive.cafes = r.cafes;
  /* Excursions : celles du guide, puis les lieux célèbres à moins de 60 km qui ont un guide. */
  st.derive.environs = r.environs;
  /* Données manquantes ou lues en partie (Wikipédia, Wikivoyage en panne) : le programme fabriqué est provisoire.
     st.incomplet = null, ou { manque, partiel, texte, relance } (relance : un nouvel essai automatique est prévu). */
  st.incomplet = Plan.incomplet(st.err, data);
  if(st.incomplet) st.incomplet.relance = st.relances > 0;
  st.derive.incomplet = st.incomplet;
  /* Prêt : guide et lieux chargés ; pour une région, aussi la ville d'appui (ses lieux et son guide). Une source en
     panne ne compte comme « finie » qu'après le 1er nouvel essai (st.attente). Une fois prêt, on le reste : une source
     qui revient plus tard met à jour le programme sans repasser par l'écran d'attente. */
  st.pret = st.pret || !!(('guide' in data || st.err.page || st.err.guide) && ('near' in data || st.err.near) && !st.attenteBase
    && !Object.keys(st.attente || {}).some(x => st.attente[x])
    && (!st.base || (('nearB' in data || st.err.nearB) && (!st.base.page || 'guideB' in data || st.err.guideB))));
}

function section(g, re){ return g ? g.sections.filter(s => re.test(s.name)) : []; }

/* ================= Écran : Explorer ================= */
const Ecrans = {};

Ecrans.explorer = (el) => {
  if(!S.profil) return Nav.remplacer('bienvenue');
  const m = new Date().getMonth();
  const h = new Date().getHours();
  const salut = h < 5 ? 'Bonne nuit' : h < 18 ? 'Bonjour' : 'Bonsoir';
  const prochain = S.trips.filter(t => !t.start || ecart(auj(), dIso(t.start)) + t.jours > 0).sort((a, b) => (a.start || '9') < (b.start || '9') ? -1 : 1)[0];

  el.innerHTML = `
  <div class="top">
    <div class="marque">${LOGO}<b>escale</b><span class="mute small">${esc(salut)} · ${esc(jourLong(new Date()))}</span></div>
    <h1 class="mt">Où va-t-on&nbsp;?</h1>
    <div class="search">${ICONES.search}<input id="q" placeholder="Une ville, un village, une île…" autocomplete="off" enterkeyhint="search"></div>
    <div id="sugg"></div>
  </div>
  <div class="pad">
    ${prochain ? carteVoyage(prochain, true) : ''}
    <div class="sec"><h2>Tu pars combien de temps&nbsp;?</h2></div>
    <div class="chips wrap">${DUREES.map(d => `<button class="chip ${S.duree === d[0] ? 'on' : ''}" ${act(() => { S.duree = d[0]; sauver(); Nav.render(); })}>${d[1]}</button>`).join('')}</div>
    <div class="mt2"></div>
    <div class="chips"><button class="chip" ${act(autourDeMoi)}>📍 Je suis déjà sur place</button></div>
    <div class="sec"><h2>Parfait en ${MOIS[m]}</h2></div>
    <div class="hs" id="mois"></div>
    <div class="sec"><h2>Selon ton envie</h2></div>
    <div class="chips">${HUMEURS.map(x => `<button class="chip ${S.humeur === x[0] ? 'on' : ''}" ${act(() => { S.humeur = S.humeur === x[0] ? null : x[0]; Nav.render(); })}>${x[2]} ${x[1]}</button>`).join('')}</div>
    <div class="hs mt" id="envie"></div>
    ${S.destFavs.length ? `<div class="sec"><h2>Mes coups de cœur</h2></div><div class="list">${S.destFavs.map(D => `<button class="card place tap" ${act(() => Nav.go('dest', { D: Object.assign({}, D), tab: 'apercu' }))}><div class="th" style="background-image:url('${esc(D.img || '')}')">${D.img ? '' : drapeau(D.cc)}</div><div class="tx"><b>${esc(D.name)}</b><div class="d">${drapeau(D.cc)} ${esc(D.country)}</div></div></button>`).join('')}</div>` : ''}
    <p class="credit">Guides : Wikivoyage et Wikipédia · Météo : Open-Meteo · Cartes : OpenStreetMap</p>
  </div>`;

  /* Recherche avec suggestions */
  const q = $('#q', el), sg = $('#sugg', el);
  let t, n = 0;
  /* Une ligne de résultat : le nom, puis en gris « Type · région, pays » (l'emoji du type n'est retiré qu'à l'affichage). */
  const ligne = (l, i) => {
    const ty = (l.type || '').replace(/^[^\p{L}]+/u, '');
    const sous = [ty, [l.region, l.country].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
    return `<button data-k="${i}"><span class="fl">${drapeau(l.cc)}</span><span class="flex1"><b>${esc(l.name)}</b>${sous ? `<span class="lsub">${esc(sous)}</span>` : ''}</span></button>`;
  };
  q.addEventListener('input', () => {
    clearTimeout(t);
    const v = q.value;
    if(v.trim().length < 2){ n++; sg.innerHTML = ''; return; }
    t = setTimeout(async () => {
      const id = ++n;
      /* Signe qu'on cherche, sauf si une liste est déjà affichée (elle sera remplacée à l'arrivée). */
      if(!sg.querySelector('button[data-k]')) sg.innerHTML = '<div class="sugg"><div class="empty small">Je cherche…</div></div>';
      try {
        const brut = await Api.chercher(v);
        if(id !== n) return;
        /* Doublons : même nom, même pays, à moins de 15 km d'une ligne déjà gardée (la mieux placée reste). */
        const r = [];
        brut.forEach(l => { if(!r.some(k => norm(k.name) === norm(l.name) && k.cc === l.cc && distKm(k.lat, k.lon, l.lat, l.lon) < 15)) r.push(l); });
        /* Homonymes : repliés seulement si le premier est vraiment connu et qu'il y en a au moins 2 à cacher. */
        const f = r[0];
        const connu = f && (f.code === 'PPLC' || f.pop >= 100000 || f.geo || f.sl >= 40);
        const homo = connu ? r.slice(1).filter(l => norm(l.name) === norm(f.name)) : [];
        const replie = homo.length >= 2 ? homo : [];
        const pays = [...new Set(replie.map(l => l.country).filter(Boolean))];
        const plus = replie.length ? `<button class="lplus">+ ${replie.length} autres ${esc(f.name)}${pays.length === 1 && replie.every(l => l.country) ? ` (${esc(pays[0])})` : ''}</button><div class="lplis" hidden>${replie.map(l => ligne(l, r.indexOf(l))).join('')}</div>` : '';
        sg.innerHTML = r.length ? `<div class="sugg">${r.map((l, i) => replie.includes(l) ? '' : ligne(l, i)).join('')}${plus}</div>` : `<div class="sugg"><div class="empty small">Aucun lieu trouvé. Essaie une autre orthographe.</div></div>`;
        sg.querySelectorAll('button[data-k]').forEach(b => b.onclick = () => { tap(); Nav.go('dest', { D: destDepuisLieu(r[+b.dataset.k]), tab: 'apercu' }); });
        const bp = sg.querySelector('.lplus');
        if(bp) bp.onclick = () => { tap(); sg.querySelector('.lplis').hidden = false; bp.remove(); };
      } catch(e){
        if(id !== n) return;
        if(navigator.onLine === false){ sg.innerHTML = '<div class="sugg"><div class="empty small">Pas de connexion. Tes voyages restent disponibles.</div></div>'; return; }
        const txt = erreurTxt(e);
        sg.innerHTML = `<div class="sugg"><div class="empty small">${esc(/^Service indisponible/.test(txt) ? 'La recherche ne répond pas' : txt)}.</div><button class="lplus">Réessayer</button></div>`;
        sg.querySelector('.lplus').onclick = () => { tap(); q.dispatchEvent(new Event('input')); };
      }
    }, 260);
  });
  q.addEventListener('keydown', e => { if(e.key === 'Enter'){ const b = sg.querySelector('button[data-k]'); if(b) b.click(); } });

  /* Idées du mois et selon l'envie */
  const okDuree = i => S.duree === 'j' ? i.d.includes('j') : S.duree === '2' ? /[jw]/.test(i.d) : S.duree === 'w' ? i.d.includes('w') : /[sw]/.test(i.d);
  const home = Vols.info(Vols.depart());
  const loin = i => trajetIdee(i, home) !== null;
  const duMois = IDEES.filter(i => loin(i) && okDuree(i) && i.m.includes(m + 1));
  const envie = IDEES.filter(i => loin(i) && okDuree(i) && (!S.humeur || i.tags.includes(S.humeur)));
  const dessiner = (box, list, imgs) => {
    box.innerHTML = list.length ? list.map((i, n) => {
      const im = imgs[i.t] || {};
      /* Les 2 premières photos tout de suite, les autres à l'approche (carrousel). */
      return `<button class="dcard tap" style="${fondPays(i.cc)}" ${act(() => ouvrirIdee(i.t))}>${im.img ? `<img ${n < 2 ? 'src' : 'data-src'}="${esc(taillePhoto(im.img, 960))}" alt="" decoding="async">` : ''}<div class="tag">${drapeau(i.cc)} ${esc(trajetIdee(i, home))}</div><div class="ov"><h3>${esc(i.n || i.t)}</h3><p>${esc(i.pitch)}</p></div></button>`;
    }).join('') : `<div class="card empty" style="width:100%"><div class="e">🧭</div>Rien d'idéal avec ces choix. Change la durée ou l'envie&nbsp;!</div>`;
  };
  const melanger = a => a.slice().sort(() => Math.random() - .5);
  const A = melanger(duMois).slice(0, 10), B = melanger(envie).slice(0, 10);
  dessiner($('#mois', el), A, {}); dessiner($('#envie', el), B, {});
  Api.images(IDEES.map(i => i.t)).then(imgs => { if(Nav.courant().name !== 'explorer') return; dessiner($('#mois', el), A, imgs); dessiner($('#envie', el), B, imgs); }).catch(() => {});
};

async function autourDeMoi(){
  if(!navigator.geolocation) return toast('Localisation indisponible');
  toast('Je cherche où tu es…');
  /* La ville suffit : position récente seulement (1 min en GPS, 5 min en réseau). GPS d'abord, puis réseau si c'est trop long. */
  const ok = async pos => {
    /* Un voyage en cours ici (moins de 30 km, calcul sur le téléphone) : son programme du jour, rien n'est envoyé. */
    const la = pos.coords.latitude, lo = pos.coords.longitude;
    const t = (S.trips || []).find(v => etatVoyage(v).k === 'pendant' && etapesDe(v).some(e => e.dest && e.dest.lat != null && distKm(la, lo, e.dest.lat, e.dest.lon) < 30));
    if(t){ Nav.onglet('voyages'); Nav.go('trip', { id: t.id, tab: 'programme' }); return; }
    try {
      const l = await Api.ouSuisJe(la, lo);
      Nav.go('dest', { D: destDepuisLieu(l), tab: 'voir' });
    } catch(e){ toast(erreurTxt(e)); }
  };
  const ko = (e, encore) => {
    if(e && e.code === 3 && encore){ toast('Toujours en recherche…'); return demander(false); }
    toast(e && e.code === 1 ? 'Autorise la localisation pour utiliser ce bouton' : e && e.code === 2 ? 'Position introuvable : active la localisation du téléphone' : 'Position introuvable pour l\'instant, réessaie dehors');
  };
  const demander = gps => navigator.geolocation.getCurrentPosition(ok, e => ko(e, gps), { enableHighAccuracy: gps, timeout: gps ? 12000 : 15000, maximumAge: gps ? 60000 : 300000 });
  demander(true);
}

/* ================= Écran : Bienvenue (profil) ================= */
Ecrans.bienvenue = (el, p) => {
  const pr = p.profil || (p.profil = Object.assign({ rythme: 'equilibre', envies: [], avec: 'couple', budget: 2 }, S.profil || {}));
  const etape = p.etape || 0;
  const opt = (on, e, b, s, f) => `<button class="opt tap ${on ? 'on' : ''}" ${act(f)}><div class="e">${e}</div><b>${b}</b><span>${s}</span></button>`;
  const modif = !!S.profil, DERN = 3;
  const suite = () => { if(etape < DERN){ p.etape = etape + 1; Nav.render(); window.scrollTo(0, 0); } else { S.profil = pr; sauver(); if(modif){ Nav.back(); toast('Profil mis à jour'); } else { confettis(); Nav.onglet('explorer'); toast('C\'est noté ! Bon voyage 🧳'); } } };
  let corps = '';
  if(etape === 0){
    corps = `${modif ? '' : `<div class="marque grande">${LOGO}<div><b>escale</b><span class="mute small">${SIGNATURE}</span></div></div>`}<h1>${modif ? 'Ton rythme' : 'Salut&nbsp;! 👋<br>Tu voyages comment&nbsp;?'}</h1>${modif ? '' : '<p class="mute mt">4 étapes rapides et Escale s\'adapte à toi. Tu pourras tout changer.</p>'}
    <div class="opts">
      ${opt(pr.rythme === 'cool', '🐢', 'Tranquille', '3 visites par jour, des pauses', () => { pr.rythme = 'cool'; Nav.render(); })}
      ${opt(pr.rythme === 'equilibre', '🚶', 'Équilibré', '4 visites par jour', () => { pr.rythme = 'equilibre'; Nav.render(); })}
      ${opt(pr.rythme === 'intense', '⚡', 'À fond', '6 visites, je veux tout voir', () => { pr.rythme = 'intense'; Nav.render(); })}
    </div>`;
  } else if(etape === 1){
    const E = [['culture', '🏛️', 'Culture', 'Monuments, musées'], ['gourmand', '🍝', 'Gourmand', 'Marchés, spécialités'], ['nature', '🌿', 'Nature', 'Parcs, panoramas'], ['flanerie', '🧭', 'Flâner', 'Ruelles et quartiers'], ['photo', '📸', 'Photo', 'Les plus beaux points de vue'], ['plage', '🏖️', 'Plage', 'Mer et soleil'], ['fete', '🎉', 'Sortir', 'Bars et vie nocturne'], ['shopping', '🛍️', 'Shopping', 'Boutiques, artisans']];
    corps = `<h1>Ce qui te fait vibrer&nbsp;?</h1><p class="mute mt">Choisis autant que tu veux.</p>
    <div class="opts">${E.map(x => opt(pr.envies.includes(x[0]), x[1], x[2], x[3], () => { const i = pr.envies.indexOf(x[0]); i < 0 ? pr.envies.push(x[0]) : pr.envies.splice(i, 1); Nav.render(); })).join('')}</div>`;
  } else if(etape === 3){
    const AP = [['CDG', 'Paris Charles-de-Gaulle'], ['ORY', 'Paris Orly'], ['BVA', 'Paris Beauvais'], ['LYS', 'Lyon'], ['MRS', 'Marseille'], ['NCE', 'Nice'], ['TLS', 'Toulouse'], ['BOD', 'Bordeaux'], ['NTE', 'Nantes'], ['LIL', 'Lille'], ['BSL', 'Bâle-Mulhouse'], ['MPL', 'Montpellier'], ['SXB', 'Strasbourg'], ['BIQ', 'Biarritz'], ['RNS', 'Rennes'], ['BES', 'Brest'], ['GNB', 'Grenoble'], ['CFE', 'Clermont-Ferrand'], ['LIG', 'Limoges'], ['BRU', 'Bruxelles'], ['GVA', 'Genève']];
    if(!pr.aeroport) pr.aeroport = 'CDG';
    if(!AP.some(x => x[0] === pr.aeroport)){ const a = Vols.info(pr.aeroport); AP.unshift([pr.aeroport, a ? Vols.ville(a) : pr.aeroport]); }
    corps = `<h1>Tu décolles d'où&nbsp;?</h1><p class="mute mt">Pour trouver tes vols directs.</p>
    <div class="chips wrap mt2">${AP.map(x => `<button class="chip ${pr.aeroport === x[0] ? 'on' : ''}" ${act(() => { pr.aeroport = x[0]; Nav.render(); })}>${esc(x[1])}</button>`).join('')}</div>
    <input class="inp mt2" id="qa" placeholder="Un autre ? Ville ou code (ex. Pau, Genève, BRU)" autocomplete="off"><div id="ra" class="chips wrap mt"></div>`;
  } else {
    corps = `<h1>Avec qui&nbsp;?</h1>
    <div class="opts">
      ${opt(pr.avec === 'solo', '🎒', 'En solo', '', () => { pr.avec = 'solo'; Nav.render(); })}
      ${opt(pr.avec === 'couple', '💕', 'En couple', '', () => { pr.avec = 'couple'; Nav.render(); })}
      ${opt(pr.avec === 'amis', '🍻', 'Entre amis', '', () => { pr.avec = 'amis'; Nav.render(); })}
      ${opt(pr.avec === 'famille', '🧸', 'En famille', 'Pas de bars le soir', () => { pr.avec = 'famille'; Nav.render(); })}
    </div>
    <h2 class="mt2">Et pour manger&nbsp;?</h2>
    <div class="opts">
      ${opt(pr.budget === 1, '🥙', 'Petit budget', 'Bon et pas cher', () => { pr.budget = 1; Nav.render(); })}
      ${opt(pr.budget === 2, '🍽️', 'Entre les deux', 'Bonnes tables', () => { pr.budget = 2; Nav.render(); })}
      ${opt(pr.budget === 3, '🥂', 'On se fait plaisir', 'Belles adresses', () => { pr.budget = 3; Nav.render(); })}
    </div>`;
  }
  el.innerHTML = `<div class="ob"><div class="dots">${[0, 1, 2, 3].map(i => `<i class="${i <= etape ? 'on' : ''}"></i>`).join('')}</div>${corps}
    <div style="flex:1;min-height:24px"></div>
    <div class="btnrow">${etape ? `<button class="btn s" ${act(() => { p.etape = etape - 1; Nav.render(); })}>Retour</button>` : ''}<button class="btn a" style="flex:1" ${act(suite)}>${etape < DERN ? 'Continuer' : modif ? 'Enregistrer' : 'C\'est parti&nbsp;! 🚀'}</button></div></div>`;
  const qa = $('#qa', el);
  if(qa) qa.addEventListener('input', () => {
    $('#ra', el).innerHTML = Vols.chercherAeroport(qa.value).slice(0, 6).map(a => `<button class="chip" ${act(() => { pr.aeroport = a.code; Nav.render(); })}>${drapeau(a.cc)} ${esc(Vols.ville(a) + ' · ' + a.code)}</button>`).join('');
  });
};
