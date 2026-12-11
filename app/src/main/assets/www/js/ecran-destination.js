/* Escale — l'écran d'une destination et ses onglets. */
'use strict';

/* ================= Écran : Destination ================= */
const ONGLETS = [['apercu', 'Aperçu'], ['programme', 'Programme'], ['voir', 'À voir'], ['saveurs', 'Manger'], ['meteo', 'Météo'], ['carte', 'Carte'], ['pratique', 'Pratique']];

Ecrans.dest = (el, p) => {
  const D = p.D;
  if(p.tab === 'quartiers'){ p.tab = 'voir'; p.filtre = 'quartiers'; } else if(p.tab === 'sortir'){ p.tab = 'saveurs'; p.sous = 'sortir'; }
  /* Données qui arrivent par vagues : on regroupe les rendus, d'autant plus que le dernier a été long (Programme). */
  let majT = 0, finRendu = 0, dureeRendu = 0;
  const st = charger(D, () => {
    if(Nav.courant().p !== p) return;
    clearTimeout(majT);
    const att = dureeRendu > 60 ? Math.max(0, finRendu + Math.max(dureeRendu > 200 ? 1000 : 300, dureeRendu * 2) - Date.now()) : 0;
    if(!att) return dessinerOnglet();
    majT = setTimeout(() => { if(Nav.courant().p === p) dessinerOnglet(); }, att);
  });
  const estFav = () => S.destFavs.some(x => cleDest(x) === cleDest(D));
  const pays = PAYS[D.cc] || {};
  el.innerHTML = `
  <div class="hero" style="${fondPays(D.cc)}">${D.img ? `<img src="${esc(photoHero(D.img))}" alt="" fetchpriority="high">` : ''}
    <button class="hbtn l" ${act(() => Nav.back())}>${ICONES.back}</button>
    <button class="hbtn r ${estFav() ? 'fav' : ''}" id="favd" ${act(b => {
      const i = S.destFavs.findIndex(x => cleDest(x) === cleDest(D));
      if(i >= 0) S.destFavs.splice(i, 1); else S.destFavs.unshift({ name: D.name, wv: D.wv, cc: D.cc, country: D.country, region: D.region, lat: D.lat, lon: D.lon, tz: D.tz, img: D.img });
      sauver(); b.classList.toggle('fav', estFav()); toast(estFav() ? 'Ajouté à tes coups de cœur ❤️' : 'Retiré des coups de cœur');
    })}>${ICONES.heart}</button>
    <div class="ov">
      <p style="font-weight:650;opacity:.9">${drapeau(D.cc)} ${esc([D.region, D.country || pays.n].filter(Boolean).join(' · '))}</p>
      <h1>${esc(D.name)}</h1>
      <div class="meta" id="hmeta"></div>
      ${D.img ? `<span class="phcred" data-ph="${esc(D.img)}"></span>` : ''}
    </div>
  </div>
  <div class="tabs"><button class="tback" aria-label="Retour" ${act(() => Nav.back())}>${ICONES.back}</button><div class="chips" id="tabs">${ONGLETS.map(o => `<button class="chip ${p.tab === o[0] ? 'on' : ''}" data-t="${o[0]}">${o[1]}</button>`).join('')}</div></div>
  <div class="pad" id="corps"></div>`;
  ongletsFondu($('#tabs', el));
  const heroImg = () => { const h = $('.hero', el); if(D.img && !h.querySelector('img')){ const i = new Image(); i.alt = ''; i.src = photoHero(D.img); h.prepend(i); const s = document.createElement('span'); s.className = 'phcred'; s.dataset.ph = D.img; $('.ov', h).appendChild(s); } heroNette(h, st); creditsPhotos(h); };
  $('#tabs', el).addEventListener('click', e => {
    const b = e.target.closest('[data-t]'); if(!b) return;
    tap(); p.tab = b.dataset.t;
    $('#tabs', el).querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b));
    b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    dessinerOnglet();
    const tabs = $('.tabs', el), h = $('.hero', el).offsetHeight - parseFloat(getComputedStyle(tabs).top);
    if(window.scrollY > h) window.scrollTo(0, h);
  });
  function meta(){
    const fc = st.data.fc, bits = [];
    if(fc && fc.current){ const w = Plan.meteo(fc.current.weather_code); bits.push(`${w[1]} ${Math.round(fc.current.temperature_2m)}°`); }
    const tz = D.tz || (fc && fc.timezone);
    if(tz){ const dec = Plan.decalage(tz); bits.push(`🕐 ${Plan.heureLocale(tz)}${dec ? ` (${dec > 0 ? '+' : ''}${String(dec).replace('.', ',')} h)` : ''}`); }
    $('#hmeta', el).innerHTML = bits.map(b => `<span class="pill">${b}</span>`).join('');
  }
  function dessinerOnglet(){
    heroImg(); meta();
    ACT.main.forEach((v, k) => { if(v.__onglet) ACT.main.delete(k); });
    const c = $('#corps', el);
    if(!c) return;
    const t0 = Date.now(), f = Onglets[p.tab] || Onglets.apercu;
    /* Aperçu et À voir : rendu à part, puis échange seulement si quelque chose a changé (les photos déjà affichées restent). */
    if(f === Onglets.apercu || (f === Onglets.voir && p.filtre !== 'quartiers')){
      const tmp = document.createElement('div'); f(tmp, st, p);
      const cle = tmp.innerHTML.replace(/data-[ai]="[ai]\d+"/g, '');
      if(c.__cle !== cle || c.__f !== f){
        /* Les photos déjà affichées sont reprises telles quelles (pas de nouveau décodage ni de clignement). */
        const vieux = new Map();
        c.querySelectorAll('img[src]').forEach(i => { if(i.complete && i.naturalWidth) vieux.set(i.getAttribute('src'), i); });
        if(vieux.size) tmp.querySelectorAll('img[src],img[data-src]').forEach(n => { const s = n.getAttribute('src') || n.dataset.src, o = vieux.get(s); if(o){ vieux.delete(s); n.replaceWith(o); } });
        c.__cle = cle; c.__f = f; c.replaceChildren(...tmp.childNodes);
      }
    } else { c.__cle = null; f(c, st, p); }
    finRendu = Date.now(); dureeRendu = finRendu - t0;
  }
  if(st.data.fc || st.pret) deriver(st);
  dessinerOnglet();
};

/* Grande photo du haut : 1280 px. Une photo d'origine reste telle quelle, pour connaître sa vraie largeur. */
function photoHero(u){ return photoOrigine(u) ? u : taillePhoto(u, 1280); }
/* Photo d'origine trop petite (agrandie, floue) : on prend la photo d'un incontournable à la place. */
function heroNette(h, st){
  const i = h.querySelector('img');
  if(!i || !photoOrigine(i.getAttribute('src')) || i.__vu) return;
  const verif = () => {
    if(!i.naturalWidth || i.naturalWidth >= 960) return;
    const l = ((st.derive && st.derive.lieux) || []).slice(0, 6).find(x => x.img && photoOk(x.img));
    if(!l) return;
    i.__vu = 1; i.classList.remove('ok'); i.src = taillePhoto(l.img, 1280);
    const s = h.querySelector('.phcred'); if(s){ s.dataset.ph = l.img; delete s.dataset.ok; s.textContent = ''; creditsPhotos(h); }
  };
  if(i.complete) verif(); else if(!i.__ec){ i.__ec = 1; i.addEventListener('load', verif, { once: true }); }
}

function chargement(txt){ return `<div class="loading"><div class="globe">🌍</div><div>${esc(txt || 'Je prépare ton guide…')}</div></div>`; }
function vide(e, txt){ return `<div class="card empty"><div class="e">${e}</div>${txt}</div>`; }

const Onglets = {};

/* ---------- Aperçu ---------- */
Onglets.apercu = (c, st, p) => {
  const { D, data, derive } = st, pays = PAYS[D.cc] || {};
  const g = data.guide;
  const intro = (data.sum && data.sum.text) || (g && g.intro.join(' ')) || '';
  const best = data.clim ? Plan.meilleursMois(data.clim) : (D.idee ? D.idee.m.map(x => x - 1) : []);
  const fx = data.fx && pays.cur && pays.cur !== 'EUR' ? data.fx.rates[pays.cur] : null;
  const top = (derive.lieux || []).filter(l => l.cat !== 'quartier' || l.src === 'guide').slice(0, 10);
  const aller = section(g, /^aller$|^y aller|^arriver/i)[0];
  /* Y aller : le meilleur aéroport (les grands passent devant les petits tout proches), puis le trajet jusqu'à la destination. */
  const home = Vols.info(Vols.depart()), aps = D.lat != null ? Vols.proches(D.lat, D.lon, 3) : [], apB = aps[0];
  const acc = apB ? Trajet.aeroport(apB, D, false) : null, dVol = iso(plusJ(auj(), 14));
  const blocAller = !st.pret && !apB ? '' : `<div class="sec"><h2>Y aller</h2></div><div class="card p">
    ${apB ? (home && home.code === apB.code ? `<p>✈️ <b>${esc(Vols.ville(apB))} (${apB.code})</b> est ton aéroport de départ : pas besoin d'avion pour venir.</p>`
      : `<div class="row" style="gap:12px;align-items:flex-start"><div style="font-size:28px">✈️</div><div class="flex1"><p class="small mute" style="font-weight:700">LE MEILLEUR AÉROPORT</p><b style="font-size:18px">${esc(Vols.ville(apB))} (${apB.code})</b>
        <div class="small mute">À ${Math.round(apB.d)} km · ${acc.e} ${esc(acc.mode)}, ~${dureeTxt(Math.round(acc.min / 5) * 5)} jusqu'à ${esc(D.name)}</div></div></div>
        ${home ? `<div class="btnrow mt"><button class="btn sm a" ${act(() => ouvrir(Vols.google(home.code, apB.code, dVol)))}>Voir les vols ${esc(Vols.ville(home))} → ${esc(Vols.ville(apB))} ↗</button></div>` : ''}
        ${aps.length > 1 ? `<p class="small mute mt">Autre possibilité : ${aps.slice(1).map(a => esc(Vols.ville(a)) + ' (' + a.code + '), à ' + Math.round(a.d) + ' km').join(' · ')}.</p>` : ''}`)
      : '<p>Pas d\'aéroport à moins de 200 km : le plus simple est le train ou la voiture.</p>'}
    ${aller && aller.text.length ? `<p class="small mt">💬 ${esc(Plan.court(aller.text[0], 260))}</p>` : ''}
    <p class="small mute mt">Avec « Créer mon voyage », Escale te montre les vols du jour et cale le programme sur tes heures.</p></div>`;
  c.innerHTML = `
  <div class="mt2"></div>
  <button class="btn a w" ${act(() => creerVoyage(D))}>${AVION}Créer mon voyage</button>
  <div class="facts mt2">
    <div class="fact"><div class="e">💶</div><b>${esc(pays.cur || '?')}</b><span>${fx ? '1 € = ' + nb(fx, fx < 10 ? 2 : 0) + ' ' + esc(pays.sym || '') : pays.cur === 'EUR' ? 'Comme en France' : 'Devise'}</span></div>
    <div class="fact"><div class="e">🔌</div><b>${pays.pl ? (/\b[CEF]\b/.test(pays.pl) && !/^G$|^I$|^A, B$/.test(pays.pl) ? 'Pas d\'adaptateur' : 'Adaptateur') : '?'}</b><span>${pays.pl ? 'Type ' + esc(pays.pl) + ' · ' + pays.v + ' V' : 'Prises'}</span></div>
    <div class="fact"><div class="e">🆘</div><b>${pays.sos ? esc(pays.sos[0][0]) : '112'}</b><span>${pays.sos ? esc(pays.sos[0][1]) : 'Urgences (Europe)'}</span></div>
    <div class="fact"><div class="e">🗣️</div><b>${esc((LANGUES[pays.lg] || LANGUES.en).n.split(' ')[0])}</b><span>${pays.lg && pays.lg !== 'fr' ? 'Phrases dans Pratique' : 'Langue'}</span></div>
    <div class="fact"><div class="e">🚗</div><b>${pays.dr === 'g' ? 'À gauche' : 'À droite'}</b><span>Conduite</span></div>
    <div class="fact"><div class="e">🛂</div><b>${pays.n ? (pays.cni ? 'Carte d\'identité' : 'Passeport') : '?'}</b><span>Papiers</span></div>
  </div>
  ${intro ? `<p class="txt intro mt2${p.introOuvert ? ' ouvert' : ''}" id="intro">${esc(intro.length > 520 ? intro.slice(0, 520).replace(/\s\S*$/, '') + '…' : intro)}</p><button class="lnk lire" id="lire" hidden>Lire la suite</button>` : (st.pret ? '' : '<div class="sk mt2" style="height:64px"></div>')}
  ${blocAller}
  ${best.length ? `<div class="sec"><h2>Le bon moment</h2><button class="lnk" ${act(() => $('[data-t=meteo]').click())}>Météo →</button></div>
  <div class="card p"><div class="row" style="flex-wrap:wrap;gap:6px">${MOIS_C.map((m, i) => `<span class="mini ${best.includes(i) ? 'g' : ''}" style="${best.includes(i) ? 'font-weight:800' : 'color:var(--mute)'}">${best.includes(i) ? '✓ ' : ''}${m}</span>`).join('')}</div>
  <p class="small mute mt">${data.clim ? 'Calculé sur la météo réelle des 10 dernières années : douceur et peu de pluie.' : ''}</p></div>` : ''}
  ${top.length ? `<div class="sec"><h2>Les incontournables</h2><button class="lnk" ${act(() => $('[data-t=voir]').click())}>Tout voir →</button></div>
  <div class="hs">${top.map((l, i) => `<button class="dcard tap" style="width:170px;height:210px;background:linear-gradient(160deg,${COULEURS[i % 7]},${COULEURS[(i + 3) % 7]})" ${act(() => fichePlace(l, st))}>${l.img ? `<img ${i < 2 ? 'src' : 'data-src'}="${esc(taillePhoto(l.img, 500))}" alt="" decoding="async">` :`<div style="font-size:54px;padding:30px 0 0 18px">${(Plan.CATS[l.cat] || {}).e || '📍'}</div>`}<div class="ov"><h3 style="font-size:17px">${esc(l.nom)}</h3></div></button>`).join('')}</div>` : (!st.pret ? '<div class="sk mt2" style="height:200px"></div>' : '')}
  ${st.err.page || st.err.guide || st.err.near ? `<div class="card p mt2 center"><p>📡 ${esc(erreurTxt(st.err.page || st.err.guide || st.err.near))}.</p><button class="btn s mt" ${act(() => { delete DEST[cleDest(D)]; Nav.render(); })}>🔄 Réessayer</button></div>` : st.pret && !g ? `<p class="small mute mt2">Pas de guide détaillé pour ce lieu : Escale utilise les lieux connus autour.</p>` : ''}
  <p class="credit">Résumé : ${data.sum && data.sum.title ? `<button class="lien-in" ${act(() => ouvrir('https://fr.wikipedia.org/wiki/' + encodeURIComponent(data.sum.title)))}>Wikipédia</button>` : 'Wikipédia'}. Guide : ${lienGuide(st)}. Textes sous licence <button class="lien-in" ${act(() => ouvrir('https://creativecommons.org/licenses/by-sa/4.0/deed.fr'))}>CC BY-SA 4.0</button>, raccourcis.</p>`;
  /* « Lire la suite » seulement si le texte dépasse vraiment les 3 lignes. */
  const ip = $('#intro', c), lb = $('#lire', c);
  if(ip && lb && p.introOuvert) lb.remove();
  else if(ip && lb){
    lb.onclick = () => { tap(); p.introOuvert = true; ip.classList.add('ouvert'); lb.remove(); };
    requestAnimationFrame(() => { if(ip.isConnected && ip.scrollHeight > ip.clientHeight + 1) lb.hidden = false; });
  }
};

/* ---------- Météo ---------- */
Onglets.meteo = (c, st, p) => {
  const { data } = st, fc = data.fc, cl = data.clim;
  const trip = p.trip;
  if(p.mois == null) p.mois = trip && trip.start ? dIso(trip.start).getMonth() : (trip && trip.mois != null ? trip.mois : new Date().getMonth());
  const m = cl ? cl[p.mois] : null;
  const note = m ? Plan.noteMois(m) : null;
  const colNote = n => n >= 8 ? '#0B7A60' : n >= 6 ? 'var(--sun)' : n >= 4 ? '#F28C28' : '#B4232A';
  const encre = n => (n >= 8 || n < 4) ? '#fff' : '#16161B';
  const debut = trip && trip.start ? trip.start : null, fin = debut ? iso(plusJ(dIso(debut), trip.jours - 1)) : null;
  let prev = '';
  if(fc && fc.daily){
    const d = fc.daily;
    prev = `<div class="sec"><h2>Les 16 prochains jours</h2></div><div class="wx">${d.time.map((t, i) => {
      const w = Plan.meteo(d.weather_code[i]), dans = debut && t >= debut && t <= fin;
      return `<div class="wxd ${dans ? 'pendant' : ''}"><div class="small mute" style="font-weight:650">${esc(i === 0 ? 'Auj.' : jourFr(dIso(t)).split(' ').slice(0, 2).join(' '))}</div><div class="e">${w[1]}</div><b>${Math.round(d.temperature_2m_max[i])}°</b><div class="small mute">${Math.round(d.temperature_2m_min[i])}°</div><div class="r">${d.precipitation_probability_max[i] != null ? '💧' + d.precipitation_probability_max[i] + ' %' : ''}</div></div>`;
    }).join('')}</div>
    <div class="row small mute mt" style="gap:16px">☀️ Lever ${esc(d.sunrise[0].slice(11))} · Coucher ${esc(d.sunset[0].slice(11))}${d.uv_index_max[0] != null ? ' · UV ' + Math.round(d.uv_index_max[0]) : ''}</div>`;
    if(debut && ecart(auj(), dIso(debut)) > 15) prev += `<p class="small mute mt">Ton voyage est dans plus de 16 jours : les vraies prévisions arriveront ici. En attendant, voici le climat habituel.</p>`;
  } else if(!st.err.fc) prev = '<div class="sk mt2" style="height:150px"></div>';

  let clim = '';
  if(cl){
    const max = Math.max(...cl.map(x => x.tx)), min = Math.min(...cl.map(x => x.tn));
    const best = Plan.meilleursMois(cl);
    clim = `<div class="sec"><h2>Le climat mois par mois</h2></div>
    <div class="card p">
      <div class="clim">${cl.map((x, i) => {
        const h = 18 + (x.tx - Math.min(0, min)) / (max - Math.min(0, min) || 1) * 88;
        const c1 = x.tx >= 25 ? '#FF7A45' : x.tx >= 18 ? '#FFC23D' : x.tx >= 10 ? '#7FC8A9' : '#7EA6FF';
        return `<div class="m ${i === p.mois ? 'on' : ''}" ${act(() => { p.mois = i; Onglets.meteo(c, st, p); })}><span class="t">${Math.round(x.tx)}°</span><div class="bar" style="height:${h}px;--c1:${c1};--c2:${c1}cc"></div><small class="${best.includes(i) ? 'top' : ''}">${['jan', 'fév', 'mar', 'avr', 'mai', 'juin', 'juil', 'aoû', 'sep', 'oct', 'nov', 'déc'][i]}</small></div>`;
      }).join('')}</div>
      <div class="drops">${cl.map(x => `<div>${x.jp}</div>`).join('')}</div>
      <p class="small mute center mt">Températures max. · 💧 jours de pluie par mois · ✓ : les meilleurs mois</p>
    </div>
    <div class="card p mt">
      <div class="row"><div class="flex1"><p class="mute small" style="font-weight:650">En ${MOIS[p.mois]}, d'habitude</p>
        <div class="row" style="align-items:flex-end;gap:10px"><span class="big-t">${Math.round(m.tx)}°</span><span class="mute" style="margin-bottom:8px">la nuit ${Math.round(m.tn)}°</span></div></div>
        <div class="center"><span class="note" style="background:${colNote(note)};color:${encre(note)}">${nb(note, 1)}</span><div class="small mute" style="margin-top:4px">sur 10</div></div></div>
      <div class="row mt" style="gap:18px"><span>💧 <b>${m.jp}</b> jours de pluie</span><span>🌧️ <b>${Math.round(m.pluie)}</b> mm</span></div>
      <div class="sep"></div>
      <div class="col">${Plan.conseilsMeteo(m).map(x => `<div class="row" style="align-items:flex-start"><span style="font-size:20px">${x[0]}</span><span class="small">${esc(x[1])}</span></div>`).join('')}</div>
    </div>
    <p class="credit">Climat calculé sur les relevés réels de 2016 à 2025 (Open-Meteo). Prévisions mises à jour toutes les heures.</p>`;
  } else if(!st.err.clim) clim = '<div class="sk mt2" style="height:220px"></div>';
  else clim = vide('🌥️', 'Climat indisponible pour l\'instant.');
  c.innerHTML = prev + clim;
};

/* ---------- Programme ---------- */
Onglets.programme = (c, st, p) => {
  const { D, derive, data } = st;
  if(!st.pret && !(derive.lieux && derive.lieux.length > 6)){ c.innerHTML = chargement('Je trace ton programme…'); return; }
  const trip = p.trip, et = p.etape;
  const jours = et ? et.jours : trip ? trip.jours : (p.jours || dureeJours(S.duree));
  const seed = et ? et.seed : trip ? (trip.seed || 1) : (p.seed || 1);
  const debut = et ? et.debut : trip && trip.start ? dIso(trip.start) : null;
  const off = et ? et.offset : 0;
  const environs = (derive.environs || []).filter(x => !et || !et.exclure.some(n => norm(n) === norm(x.nom)));
  /* Météo prévue pour chaque jour du voyage, si elle est connue */
  const pluie = [];
  if(debut && data.fc && data.fc.daily){
    const d = data.fc.daily;
    for(let i = 0; i < jours; i++){ const k = d.time.indexOf(iso(plusJ(debut, i))); if(k >= 0) pluie[i] = { code: d.weather_code[k], tx: d.temperature_2m_max[k], pp: d.precipitation_probability_max[k] }; }
  }
  /* Avec la clé Google : les notes des lieux comptent dans le choix (un lieu mal noté recule, un lieu adoré avance). */
  if(Avis.cle() && !Avis.preparer(st)){ c.innerHTML = chargement('Je lis les avis Google…'); return; }
  const ga = st.gavis || {};
  const lieuxG = (derive.lieux || []).map(l => ga[l.id] ? Object.assign({}, l, { g: ga[l.id], rang: l.rang + Avis.bonus(ga[l.id]) }) : l);
  const prog = Plan.programme({ lieux: lieuxG, restos: derive.restos || [], sorties: derive.sorties || [], cafes: derive.cafes || [], jours, profil: (et && et.profil) || S.profil || {}, seed, centre: { lat: D.lat, lon: D.lon }, environs, pluie, ...(et ? et.opts : {}) });
  /* Restaurants : les mieux notés sur Google près de chaque étape de la journée. */
  if(Avis.cle()){
    const prisG = new Set(), bud = (S.profil || {}).budget;
    prog.forEach(j => {
      if(!j.matin) return;
      const dejAffiche = j.matin.length && (j.dej || !j.demi || j.demi === 'depart' || j.demi === 'depart-tard');
      if(dejAffiche){ const r = Avis.choisir(Avis.restosPour(st, j.ptMidi || j.matin[j.matin.length - 1]), prisG, bud); if(r) j.dej = r; }
      const dinerAffiche = !(j.demi && j.demi.startsWith('depart')) && j.demi !== 'court';
      const ps = j.ptSoir || j.aprem[j.aprem.length - 1] || j.matin[j.matin.length - 1];
      if(dinerAffiche && ps){ const r = Avis.choisir(Avis.restosPour(st, ps), prisG, bud); if(r) j.diner = r; }
    });
  }
  /* Repas : le choix de la personne s'il existe ; sinon, pour le midi et le soir, des idées bien notées près d'où l'on est. */
  const store = et && et.trip ? (et.trip.repas = et.trip.repas || {}) : (p.repas = p.repas || {});
  const prisR = new Set(prog.flatMap(j => [j.dej, j.diner].filter(Boolean).map(x => x.nom)));
  /* Les restaurants autour de l'endroit où l'on sera à midi et le soir, pas seulement au centre-ville. */
  /* (Puis les avant-dernières visites, en second : la dernière est parfois un pont ou un belvédère, loin de toute table.) */
  Repas.zone(st, prog.flatMap(j => j.matin ? [j.ptMidi || j.matin[j.matin.length - 1] || j.aprem[0], j.ptSoir || j.aprem[j.aprem.length - 1] || j.matin[j.matin.length - 1]] : []).concat(prog.map(j => j.matin && j.matin.concat(j.aprem).slice(-2)[0])));
  prog.forEach(j => {
    if(!j.matin) return;
    const abs = off + j.n;
    const pick = (meal, pt, defaut) => {
      const k = abs + '-' + meal;
      if(store[k]) return store[k];
      if(meal !== 'petitdej') return null;
      return Repas.auto(st, pt, 'cafe', prisR) || defaut || null;
    };
    if(j.matin.length) j.pdj = pick('petitdej', j.matin[0]);
    const ptM = j.ptMidi || j.matin[j.matin.length - 1] || j.aprem[0];
    j.idees = {};
    const repasJour = (meal, pt, base) => { const choix = pick(meal, pt); j.idees[meal] = choix ? [] : Repas.idees(st, pt, meal, prisR, base);
      /* Rien près de la dernière visite le soir : on regarde près de la visite d'avant. */
      if(!choix && !j.idees[meal].length && meal === 'diner'){ const v = j.matin.concat(j.aprem); if(v.length > 1) j.idees[meal] = Repas.idees(st, v[v.length - 2], meal, prisR, base);
        /* Toujours rien (monastère au sommet, plage isolée) : on dîne en rentrant, au centre. */
        if(!j.idees[meal].length && st.D) j.idees[meal] = Repas.idees(st, { lat: st.D.lat, lon: st.D.lon, nom: st.D.name }, meal, prisR, base); } j[meal + 'Choisi'] = !!choix; return choix || j.idees[meal][0] || null; };
    if(j.avecDej !== false && (j.matin.length || j.aprem.length)) j.dej = repasJour('dej', ptM, j.dej);
    const ptS = j.ptSoir || j.aprem[j.aprem.length - 1] || j.matin[j.matin.length - 1];
    if(ptS && !(j.demi && j.demi.startsWith('depart')) && !(j.demi === 'court' && !j.diner)) j.diner = repasJour('diner', ptS, j.diner);
  });
  p.prog = prog;
  const choixDuree = trip ? '' : `<div class="chips">${DUREES.map(d => `<button class="chip ${(d[0] === 'p' ? jours >= 8 : jours === d[2]) ? 'on' : ''}" ${act(() => { p.jours = d[0] === 'p' ? 10 : d[2]; Onglets.programme(c, st, p); })}>${d[1]}</button>`).join('')}</div>`;
  const voiture = !!(et && et.voiture);
  const rangMax = Math.max(0, ...(derive.lieux || []).slice(0, 5).map(l => l.rang));
  let jourCourant = null;
  const JOURS_N = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const LIB_CAT = { monument: '🏛️ Monument', musee: '🖼️ Musée', nature: '🌿 Parc & nature', vue: '🌅 Point de vue', quartier: '🧭 Quartier à flâner', marche: '🧺 Marché' };
  const hm = m => { m = Math.round(m / 5) * 5; const H = Math.floor(m / 60) % 24, M = m % 60; return H + ' h' + (M ? ' ' + String(M).padStart(2, '0') : ''); };
  const ligne = (o, e, h) => {
    if(!o) return '';
    const visite = !e && o.cat;
    const cs = visite ? Plan.conseils(o, rangMax).slice(0, 2) : [];
    if(visite && jourCourant && Plan.fermeLe(o.horaire).includes(jourCourant.getDay())) cs.unshift({ e: '🔒', t: 'Fermé le ' + JOURS_N[jourCourant.getDay()] + ' d\'après le guide : à échanger avec un autre jour.', neg: true });
    const pay = visite ? Plan.payant(o) : false;
    const puces = visite || o.g || o.raisons ? `<div class="puces">${visite && LIB_CAT[o.cat] ? `<span>${LIB_CAT[o.cat]}</span>` : ''}${o.g && o.g.note ? `<span class="gnote">${Avis.txt(o.g)}</span>` : ''}${!visite && o.min ? `<span>🚶 ${o.min} min</span>` : ''}${!visite && o.raisons ? o.raisons.map(x => `<span>${x}</span>`).join('') : ''}${visite ? `<span>⏱️ ${dureeTxt(Plan.duree(o))}</span>` : ''}${visite && o.prix ? `<span>${pay ? '💶 Payant' : '🆓 Gratuit'}</span>` : ''}</div>` : '';
    const img = visite && o.img && photoOk(o.img) ? o.img : null;
    return `<button class="stop ${img ? 'avec-img' : ''}" ${act(() => fichePlace(o, st))}><div class="dot">${e || (Plan.CATS[o.cat] ? Plan.CATS[o.cat].e : '📍')}</div><div class="flex1">${h != null ? `<span class="hr">${hm(h)}</span>` : ''}<b>${esc(o.nom)}</b>${o.desc ? `<div class="d">${esc(Plan.court(o.desc))}</div>` : o.cuisine ? `<div class="d">${esc(o.cuisine)}</div>` : ''}${puces}${cs.map(x => `<div class="tip ${x.neg ? 'neg' : ''}">${x.e} ${esc(x.t)}</div>`).join('')}</div>${img ? `<div class="vig" style="background-image:url('${esc(taillePhoto(img, 330))}')"></div>` : ''}</button>`;
  };
  const autour = (pt, txt, quoi) => pt ? `<button class="stop" ${act(() => ouvrir(`https://www.google.com/maps/search/${encodeURIComponent(quoi || 'restaurants')}/@${pt.lat},${pt.lon},17z`))}><div class="dot">🔎</div><div class="flex1"><b>${txt}</b><div class="d">Les adresses les mieux notées autour, sur Google Maps ↗</div></div></button>` : '';
  const pas = (a, b) => {
    if(!a || !b || a.lat == null || b.lat == null) return '';
    const w = Trajet.ville(a, b, voiture);
    return `<button class="walk tap" ${act(() => ouvrir(Trajet.maps(a, b, w.gm)))}><span class="m m-${w.gm}">${w.e}</span>${esc(w.txt)}${w.alt ? `<span class="mute">· ${esc(w.alt)}</span>` : ''}<span class="go">itinéraire ↗</span></button>`;
  };
  const TITRES_R = { petitdej: '☕ Petit-déjeuner', dej: '🍽️ Déjeuner', diner: '🌙 Dîner' };
  const repasL = (o, meal, j, pt, ico) => {
    const k = (off + j.n) + '-' + meal;
    const estAuj = !!(jourCourant && ecart(auj(), jourCourant) === 0), choisi = meal === 'petitdej' || j[meal + 'Choisi'];
    const btn = pt ? `<button class="envie tap ${!choisi && estAuj ? 'fort' : ''}" ${act(() => choisirRepas({ st, pt, repas: meal, titre: meal === 'petitdej' ? TITRES_R[meal] + ' · jour ' + (off + j.n) : (meal === 'dej' ? '🍽️ Ce midi' : '🌙 Ce soir') + ', tu as envie de quoi ?', store, cle: k, lieux: derive.lieux, apres: () => Onglets.programme(c, st, p) }))}>${meal === 'petitdej' ? '🔄 Autre envie' : choisi ? '🔄 Changer' : '🤔 J\'ai envie d\'autre chose'}</button>` : '';
    const ideesL = !choisi && (j.idees || {})[meal];
    let corps;
    const env = j.envies && j.envies[meal] && Repas.sous(j.envies[meal]);
    if(ideesL){
      const tete = `<div class="idees-t">${estAuj ? (meal === 'dej' ? '👋 Aujourd\'hui : tu as envie de quoi ce midi ?' : '👋 Aujourd\'hui : tu as envie de quoi ce soir ?') : '💡 Des idées près d\'ici · tu choisiras le jour même'}</div>`;
      const en = x => x.desc || x.src === 'google' ? x : Object.assign({}, x, { desc: (x.amenity === 'fast_food' || x.genre === 'pouce' ? 'À emporter ou au comptoir' : 'Restaurant') + (cuisineFr(x.cuisine) ? ' · ' + cuisineFr(x.cuisine) : '') });
      if(!ideesL.length && meal === 'dej' && st.zoneFini === false)
        /* Les petites adresses autour sont encore en recherche : on ne conclut pas trop vite au pique-nique. */
        return tete + `<div class="stop"><div class="dot">⏳</div><div class="flex1"><b>Recherche des petites adresses autour…</b><div class="d">Ça peut prendre une minute.</div></div></div>` + autour(pt, 'Trouver un restaurant dans le coin', 'restaurants') + btn;
      if(!ideesL.length && meal === 'dej' && !st.zoneRate){
        /* Rien à moins de 25 min à pied (parc, colline, site isolé) : le pique-nique est la bonne idée. */
        const pq = Repas.piquenique(st, pt, derive.lieux);
        return tete + `<div class="stop"><div class="dot">🧺</div><div class="flex1"><b>Pique-nique conseillé</b><div class="d">Pas de restaurant à moins de 25 min à pied d'ici. ${pq.achat ? '🛒 Fais tes courses avant chez ' + esc(pq.achat.nom) + '.' : 'Achète de quoi manger avant de monter.'}${pq.spot ? ' 🌳 Joli coin : ' + esc(pq.spot.nom) + '.' : ''}</div></div></div>` + autour(pt, 'Voir quand même les restaurants autour', 'restaurants') + btn;
      }
      return tete + (ideesL.length ? ideesL.map(x => ligne(en(x), ico)).join('') : autour(pt, meal === 'diner' ? 'Trouver où dîner dans le coin' : 'Trouver un restaurant dans le coin', 'restaurants')) + btn;
    }
    if(o && o.libre) corps = `<div class="stop"><div class="dot">🤷</div><div class="flex1"><b>Tu verras sur place</b></div></div>` + autour(pt, 'Les adresses bien notées autour', 'restaurants');
    else if(o && o.conseil) corps = `<button class="stop" ${act(() => ouvrir('https://www.google.com/maps/search/' + encodeURIComponent(o.nom) + '/@' + o.lat + ',' + o.lon + ',15z'))}><div class="dot">📌</div><div class="flex1"><b>${esc(o.nom)}</b><div class="d">L'adresse qu'on t'a conseillée · la trouver sur Google Maps ↗</div></div></button>`;
    else if(!o) corps = env ? autour(pt, env.s[1] + ' ' + env.s[2] + ' près d\'ici', Repas.recherche(env.s)) : autour(pt, meal === 'diner' ? 'Trouver où dîner dans le coin' : meal === 'dej' ? 'Trouver un restaurant dans le coin' : 'Trouver un café dans le coin', meal === 'petitdej' ? 'café' : 'restaurants');
    else if(o.hotel) corps = '<div class="stop"><div class="dot">🏨</div><div class="flex1"><b>Petit-déjeuner à ton hôtel</b></div></div>';
    else if(o.piquenique) corps = `<div class="stop"><div class="dot">🧺</div><div class="flex1"><b>${esc(o.nom)}</b><div class="d">${o.achat ? '🛒 Achète chez ' + esc(o.achat.nom) : 'Achète dans une boulangerie du coin'}</div></div></div>`;
    else { const e2 = o.envie && Repas.sous(o.envie); corps = ligne(e2 && !o.desc ? Object.assign({}, o, { desc: [e2.s[1] + ' ' + e2.s[2], o.cuisine && o.src !== 'google' ? cuisineFr(o.cuisine) : ''].filter(Boolean).join(' · ') }) : o, ico); }
    return corps + btn;
  };
  let clk = 0;
  const suite = (list, avant) => list.map((o, i) => {
    const a = i ? list[i - 1] : avant;
    if(a && a.lat != null && o.lat != null) clk += Trajet.ville(a, o, voiture).min;
    const h = clk; clk += Plan.duree(o);
    return pas(a, o) + ligne(o, null, h);
  }).join('');
  const mom = (txt, h) => `<div class="moment">${txt}${h != null ? ` <span class="qd">· ${h}</span>` : ''}</div>`;

  /* Ancien rendu, gardé tel quel jusqu'à validation du nouveau (programme-jour.js) : il n'est plus appelé. */
  // eslint-disable-next-line no-unused-vars
  const ancienRendu = () => prog.map((j, i) => {
    const col = COULEURS[i % COULEURS.length];
    jourCourant = debut ? plusJ(debut, i) : null;
    const date = debut ? jourFr(jourCourant) : '';
    const w = j.pluie ? Plan.meteo(j.pluie.code) : null;
    const tete = `<div class="day-h" style="--c:${col}"><div class="n">${j.n + off}</div><div class="flex1"><h3>${esc(j.titre)}</h3><p>${esc(date || 'Jour ' + (j.n + off))}${j.demi ? ' · ' + ({ arrivee: et && et.opts.transfert ? 'changement de ville' : 'arrivée', soir: 'arrivée en fin de journée', nuit: 'arrivée le soir', 'depart-tard': 'départ le soir', depart: 'départ l\'après-midi', 'depart-court': 'départ en fin de matinée', 'depart-tot': 'départ le matin', court: 'aller-retour' })[j.demi] : ''}${j.matin && j.matin.length + j.aprem.length ? ' · ' + pluriel(j.matin.length + j.aprem.length, 'visite') : ''}${j.km >= 0.1 ? ' · ' + nb(j.km, 1) + ' km à pied' : ''}</p></div>${w ? `<div class="w">${w[1]} ${Math.round(j.pluie.tx)}°<br><span style="opacity:.85">💧${j.pluie.pp} %</span></div>` : ''}</div>`;
    const kA = et && et.opts.transfert ? 'transfert' : 'arrivee';
    const cles = !et ? [] : (i === 0 && et.textes[kA] ? [kA] : []).concat(i === prog.length - 1 && et.textes.depart ? ['depart'] : []);
    const blocA = cles.filter(k => k !== 'depart').map(k => `<div class="arrive">${et.textes[k]}</div>`).join('');
    const blocD = cles.includes('depart') ? `<div class="arrive">${et.textes.depart}</div>` : '';
    const bloc = blocA;
    if(j.excursion){
      return `<div class="card day">${tete}<div class="tl">${bloc}${j.excursion.img ? `<div class="exc-img" style="background-image:url('${esc(j.excursion.img)}')"></div>` : ''}<p class="txt">${esc(Plan.court(j.excursion.texte, 200) || 'Une journée pour découvrir ' + j.excursion.nom + '.')}</p>${j.excursion.lat != null ? (() => { const tr = Trajet.entre(D, j.excursion, voiture); return `<button class="walk tap" ${act(() => ouvrir(Trajet.maps(D, j.excursion, tr.gm)))}><span class="m">${tr.e}</span>${esc(tr.mode)} · ~${dureeTxt(tr.min)} aller, autant au retour<span class="go">itinéraire ↗</span></button>${tr.note ? `<div class="tip">🚗 ${esc(tr.note)}</div>` : ''}`; })() : ''}
        <div class="btnrow"><button class="btn sm" ${act(() => voirExcursion(j.excursion, D))}>Découvrir ${esc(j.excursion.nom)} →</button></div>${blocD}</div></div>`;
    }
    if(j.libre){
      if(j.demi) return `<div class="card day">${tete}<div class="tl">${bloc}<p class="txt">${j.demi.startsWith('depart') ? 'Petit-déjeuner, valises, et en route.' : 'Pose tes valises, premier tour du quartier.'}</p>${j.demi.startsWith('depart') ? '' : `<div class="moment">🌙 Le soir</div>${j.diner ? ligne(j.diner, '🍷') : autour(D, 'Trouver où dîner')}`}${blocD}</div></div>`;
      return `<div class="card day">${tete}<div class="tl"><p class="txt">Pas de programme imposé : refais ton coin préféré, flâne au hasard des ruelles, ou repose-toi. Les idées de l'onglet « À voir » sont là si l'envie te prend.</p></div></div>`;
    }
    const tous = j.matin.concat(j.aprem);
    const maps = tous.length > 1 ? `https://www.google.com/maps/dir/?api=1&travelmode=walking&origin=${tous[0].lat},${tous[0].lon}&destination=${tous[tous.length - 1].lat},${tous[tous.length - 1].lon}&waypoints=${tous.slice(1, -1).slice(0, 8).map(o => o.lat + ',' + o.lon).join('|')}` : null;
    const pluvieux = j.pluie && j.pluie.pp >= 50;
    /* La journée se lit comme un emploi du temps : chaque moment a son heure. */
    let corpsJ = '';
    const ptMidiJ = j.ptMidi || j.matin[j.matin.length - 1] || j.aprem[0];
    clk = (j.hDebut != null ? j.hDebut : 9.5) * 60;
    if(j.pdj !== undefined && j.matin.length) corpsJ += mom('☕ Petit-déjeuner', hm(clk - 45)) + repasL(j.pdj, 'petitdej', j, j.matin[0], '☕');
    if(j.matin.length) corpsJ += mom('☀️ Matin', hm(clk)) + suite(j.matin);
    if(j.avecDej !== false && (j.matin.length || j.aprem.length)){
      const hDej = j.matin.length ? Math.max(clk, 12 * 60) : Math.max(((j.hApres || 14.25) - 1.25) * 60, (j.hA || 12) * 60);
      corpsJ += mom('🍽️ Déjeuner', 'vers ' + hm(hDej)) + (j.dejChoisi && j.dej && j.dej.lat != null && !j.dej.conseil && j.matin.length ? pas(j.matin[j.matin.length - 1], j.dej) : '') + repasL(j.dej, 'dej', j, ptMidiJ, '🍽️');
      clk = hDej + 75;
    }
    if(j.aprem.length){
      /* Après le déjeuner, on repart sans temps mort (pas avant l'heure prévue si on arrive l'après-midi). */
      clk = j.matin.length && j.avecDej !== false ? Math.ceil(clk / 15) * 15 : Math.max(clk, (j.hApres || 14.25) * 60);
      /* La pause gourmande se glisse vers 16 h, entre deux visites. */
      let cut = j.aprem.length, t = clk;
      if(j.pause) for(let k = 0; k < j.aprem.length; k++){ t += Plan.duree(j.aprem[k]) + 10; if(t >= 15.75 * 60){ cut = k + 1; break; } }
      const a1 = j.aprem.slice(0, cut), a2 = j.aprem.slice(cut), avantA = j.dejChoisi ? j.dej : j.matin[j.matin.length - 1] || null;
      corpsJ += mom('🌤️ Après-midi', hm(clk)) + suite(a1, avantA);
      if(j.pause){ corpsJ += mom('☕ Pause gourmande', 'vers ' + hm(clk)) + ligne(j.pause, '☕'); clk += 30; }
      if(a2.length) corpsJ += suite(a2, a1[a1.length - 1]);
    } else if(j.pause){ corpsJ += mom('☕ Pause gourmande', 'vers ' + hm(Math.max(clk, 16 * 60))) + ligne(j.pause, '☕'); }
    const sansSoir = (j.demi && j.demi.startsWith('depart')) || (j.demi === 'court' && !j.diner);
    if(!sansSoir){
      const hDin = Math.max(clk + 45, 19.5 * 60);
      corpsJ += mom('🌙 Dîner', 'vers ' + hm(hDin)) + repasL(j.diner, 'diner', j, j.ptSoir || j.aprem[j.aprem.length - 1] || j.matin[j.matin.length - 1], '🍷');
      if(j.soir) corpsJ += mom('🎶 Pour finir la soirée', 'vers ' + hm(hDin + 105)) + ligne(j.soir, '🎶');
    }
    return `<div class="card day">${tete}<div class="tl">${bloc}
      ${pluvieux && j.planB.length ? `<div class="planb">☔ <b>Pluie probable ce jour-là.</b> Plan B au sec : ${j.planB.map(o => esc(o.nom)).join(', ')}.</div>` : ''}
      ${corpsJ}
      ${!pluvieux && j.planB.length ? `<div class="planb">☔ <b>S'il pleut :</b> ${j.planB.map(o => esc(o.nom)).join(', ')}.</div>` : ''}
      ${blocD}
      <div class="parcours" id="pc${off}_${i}" hidden></div>
      <div class="btnrow">${tous.length > 1 ? `<button class="btn sm a" ${act(b => parcoursJour($('#pc' + off + '_' + i), tous, voiture, b))}>🗺️ Le parcours</button>` : ''}${maps ? `<button class="btn sm s" ${act(() => ouvrir(maps))}>Google Maps ↗</button>` : ''}</div>
    </div></div>`;
  }).join('');

  /* Nouveau rendu : onglets des jours, carte du jour, frise « tableau des départs », repas A/B, bandes arrivée/départ. */
  const X = { st, D, p, c, off, et, voiture, rangMax, store, debut, derive, redessiner: () => Onglets.programme(c, st, p) };
  const html = prog.length ? ProgrammeJour.rendre(prog, X) : '';
  const brancher = () => ProgrammeJour.brancher(c, X);

  if(et){ c.innerHTML = html || vide('🧭', 'Pas assez de lieux connus ici pour faire un programme.'); brancher(); return; }
  c.innerHTML = `<div class="mt2"></div>${choixDuree}
    <div class="row mt" style="justify-content:space-between"><div><h2>${esc(dureeNom(jours))} à ${esc(D.name)}</h2><p class="small mute">Rythme ${esc({ cool: 'tranquille', equilibre: 'équilibré', intense: 'à fond' }[(S.profil || {}).rythme] || 'équilibré')} · lieux regroupés par quartier</p></div></div>
    <div class="btnrow"><button class="btn sm a" ${act(() => { if(trip){ trip.seed = (trip.seed || 1) + 1; sauver(); } else p.seed = seed + 1; Onglets.programme(c, st, p); toast('Nouvelle version 🔀'); })}>🔀 Autre version</button>
    <button class="btn sm s" ${act(() => partager(texteProgramme(prog, D, debut)))}>Partager</button>
    ${trip ? '' : `<button class="btn sm s" ${act(() => creerVoyage(D, jours))}>${AVION}Créer mon voyage</button>`}</div>
    <div class="mt2">${html || vide('🧭', 'Pas assez de lieux connus ici pour faire un programme.')}</div>
    <p class="credit">${Avis.cle() ? 'Notes et restaurants : Google Maps. ' : ''}Vérifie les horaires d'ouverture avant d'y aller.</p>`;
  brancher();
};

function texteProgramme(prog, D, debut){
  return `🧳 ${D.name} — mon programme (Escale)\n\n` + prog.map((j, i) => {
    const t = `Jour ${j.n}${debut ? ' (' + jourFr(plusJ(debut, i)) + ')' : ''} — ${j.titre}`;
    if(j.excursion || j.libre) return t;
    const l = [];
    j.matin.forEach(o => l.push('☀️ ' + o.nom));
    if(j.dej) l.push('🍽️ ' + (j.dejChoisi === false ? 'Idée : ' : '') + j.dej.nom);
    j.aprem.forEach(o => l.push('🌤️ ' + o.nom));
    if(j.diner) l.push('🌙 ' + (j.dinerChoisi === false ? 'Idée : ' : '') + j.diner.nom);
    if(j.soir) l.push('🎶 ' + j.soir.nom);
    return t + '\n' + l.join('\n');
  }).join('\n\n');
}

async function voirExcursion(ex, D){
  toast('Je cherche ' + ex.nom + '…');
  try {
    const r = await Api.chercher(ex.nom);
    const l = r.sort((a, b) => distKm(D.lat, D.lon, a.lat, a.lon) - distKm(D.lat, D.lon, b.lat, b.lon))[0];
    if(!l || distKm(D.lat, D.lon, l.lat, l.lon) > 250) return toast('Lieu introuvable');
    const N = destDepuisLieu(l); N.wv = ex.page;
    Nav.go('dest', { D: N, tab: 'apercu' });
  } catch(e){ toast(erreurTxt(e)); }
}

/* ---------- À voir ---------- */
Onglets.voir = (c, st, p) => {
  const L = st.derive.lieux;
  if(!L || (!L.length && !st.pret)){ c.innerHTML = chargement('Je repère les plus beaux endroits…'); return; }
  const f = p.filtre || 'tout';
  const favs = S.favs[cleDest(st.D)] || [];
  const list = f === 'quartiers' ? [] : L.filter(l => f === 'tout' ? l.cat !== 'quartier' : f === 'fav' ? favs.includes(l.id) : l.cat === f);
  const cats = ['monument', 'musee', 'vue', 'nature', 'marche'].filter(k => L.some(l => l.cat === k));
  /* Étiquette de catégorie : seulement quand la liste mélange plusieurs catégories.
     ★ des lieux conseillés par le guide : seulement s'ils sont moins de la moitié (sinon elle n'apprend rien). */
  const opt = { cat: (f === 'tout' || f === 'fav') && new Set(list.map(l => l.cat)).size > 1, etoile: list.filter(l => l.src === 'guide').length < list.length / 2 };
  c.innerHTML = `<div class="mt2"></div><div class="chips sous">
    <button class="chip ${f === 'tout' ? 'on' : ''}" ${act(() => { p.filtre = 'tout'; Onglets.voir(c, st, p); })}>Tout (${L.filter(l => l.cat !== 'quartier').length})</button>
    ${favs.length ? `<button class="chip ${f === 'fav' ? 'on' : ''}" ${act(() => { p.filtre = 'fav'; Onglets.voir(c, st, p); })}>❤️ Mes coups de cœur</button>` : ''}
    <button class="chip ${f === 'quartiers' ? 'on' : ''}" ${act(() => { p.filtre = 'quartiers'; Onglets.voir(c, st, p); })}>🏘️ Quartiers et ruelles</button>
    ${cats.map(k => `<button class="chip ${f === k ? 'on' : ''}" ${act(() => { p.filtre = k; Onglets.voir(c, st, p); })}>${Plan.CATS[k].e} ${Plan.CATS[k].n}</button>`).join('')}
  </div>
  <div id="qz"></div>
  <div class="list mt" ${f === 'quartiers' ? 'hidden' : ''}>${list.length ? list.slice(0, p.plus ? 200 : 40).map(l => carteLieu(l, st, opt)).join('') : vide('🔍', 'Rien dans cette catégorie ici.') + `<button class="btn s w" ${act(() => { p.filtre = 'tout'; Onglets.voir(c, st, p); })}>Voir tous les lieux</button>`}</div>
  ${list.length > 40 && !p.plus ? `<button class="btn s w mt" ${act(() => { p.plus = 1; Onglets.voir(c, st, p); })}>Voir les ${list.length - 40} autres</button>` : ''}`;
  if(f === 'quartiers') Onglets.quartiers($('#qz', c), st);
};

/* Première lettre en majuscule (« la Bibliothèque… » → « La Bibliothèque… »). */
const majNom = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : '';

/* Sur la carte, seulement « Gratuit » quand c'est sûr ; sinon rien (le texte complet reste dans la fiche). */
function prixCourt(prix){
  const p = (prix || '').toLowerCase();
  if(!p) return '';
  if(/^\s*0\s*(€|eur)\s*$/.test(p)) return 'Gratuit';
  return /gratuit|(entr[ée]e|acc[eè]s) libre|\bfree\b/.test(p) && !/\d|€|payant/.test(p) ? 'Gratuit' : '';
}

function carteLieu(l, st, opt = {}){
  const cat = Plan.CATS[l.cat] || { e: '📍', n: '' };
  const fav = (S.favs[cleDest(st.D)] || []).includes(l.id);
  const prix = prixCourt(l.prix);
  const tags = (opt.cat ? `<span class="mini">${cat.e} ${esc(cat.n)}</span>` : '') + (prix ? `<span class="mini">${esc(prix)}</span>` : '');
  return `<button class="card place lieu tap" ${act(() => fichePlace(l, st))}>
    <div class="th" style="${l.img ? `background-image:url('${esc(taillePhoto(l.img, 330))}')` : ''}">${l.img ? '' : cat.e}</div>
    <div class="tx"><b>${fav ? '❤️ ' : ''}${opt.etoile && l.src === 'guide' ? '<span class="star">★</span> ' : ''}${esc(majNom(l.nom))}</b>${l.desc ? `<div class="d">${esc(l.desc)}</div>` : ''}
    ${tags ? `<div class="m">${tags}</div>` : ''}</div></button>`;
}

/* « Y aller » : un monument ou un parc est noté en son centre (jusqu'à 200-300 m de l'entrée) ;
   avec son nom et la ville, Google Maps mène à l'entrée connue. Un restaurant garde son point exact. */
function versLieu(l, D, coords){
  const resto = l.type === 'manger' || l.type === 'sortir' || l.amenity;
  return !resto && l.nom && D && D.name ? encodeURIComponent(l.nom + ', ' + D.name) : coords;
}

/* Fiche d'un lieu */
function fichePlace(l, st){
  const D = st.D, k = cleDest(D);
  const estResto = l.type === 'manger' || l.type === 'sortir' || l.amenity;
  const nomRecherche = encodeURIComponent(l.nom + ' ' + (l.adresse || '') + ' ' + D.name);
  const coords = l.lat != null ? `${l.lat},${l.lon}` : null;
  const fav = () => (S.favs[k] || []).includes(l.id || l.nom);
  const html = () => `
    ${l.img ? `<div class="simg" style="background-image:url('${esc(taillePhoto(l.img, 960))}')"><span class="phcred" data-ph="${esc(l.img)}"></span></div>` : ''}
    <div class="row" style="justify-content:space-between;align-items:flex-start"><div class="flex1"><h2>${esc(majNom(l.nom))}</h2>
    <p class="small mute mt" style="margin-top:4px">${estResto ? (l.cuisine ? '🍴 ' + esc(l.cuisine) : '🍽️ Restaurant') : esc((Plan.CATS[l.cat] || {}).n || '')}${l.budget ? ' · ' + '€'.repeat(l.budget) : ''}${l.quartier ? ' · ' + esc(l.quartier) : ''}</p></div>
    <button class="hbtn ${fav() ? 'fav' : ''}" style="position:static;flex:none" ${act(b => {
      const arr = S.favs[k] = S.favs[k] || []; const id = l.id || l.nom; const i = arr.indexOf(id);
      i >= 0 ? arr.splice(i, 1) : arr.push(id); sauver(); b.classList.toggle('fav', fav()); toast(fav() ? 'Ajouté à tes coups de cœur ❤️' : 'Retiré');
    }, 'sheet')}>${ICONES.heart}</button></div>
    ${l.desc ? `<div class="mt">${estResto && l.src === 'guide' ? `<p class="small mute" style="font-weight:700;margin-bottom:6px">💬 L'avis des voyageurs${l.maj ? ' (' + esc(l.maj) + ')' : ''}</p><p class="quote">${esc(l.desc)}</p>` : `<p class="txt">${esc(l.desc)}</p>`}</div>` : ''}
    <div id="gav"></div>
    <div id="wpx" class="txt mt"></div>
    <div class="col mt" style="gap:8px">
      ${l.adresse ? `<p class="small">📍 ${esc(l.adresse)}${l.direction ? ' — ' + esc(l.direction) : ''}</p>` : ''}
      ${l.horaire ? `<p class="small">🕐 ${esc(l.horaire)}</p>` : ''}
      ${l.prix ? `<p class="small">💶 ${esc(l.prix)}</p>` : ''}
      ${l.terrasse ? '<p class="small">☀️ Terrasse</p>' : ''}${l.vege ? '<p class="small">🥗 Options végétariennes</p>' : ''}
    </div>
    <div class="btnrow">
      ${coords ? `<button class="btn a" style="flex:1" ${act(() => ouvrir(`https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${versLieu(l, D, coords)}`), 'sheet')}>🧭 Y aller</button>` : ''}
      <button class="btn s" style="flex:1" ${act(() => ouvrir(`https://www.google.com/maps/search/?api=1&query=${nomRecherche}`), 'sheet')}>⭐ ${estResto ? 'Notes et avis' : 'Avis et photos'}</button>
    </div>
    <div class="btnrow">
      ${l.tel ? `<button class="btn sm s" ${act(() => ouvrir('tel:' + l.tel.replace(/\s/g, '')), 'sheet')}>📞 Appeler</button>` : ''}
      ${l.url ? `<button class="btn sm s" ${act(() => ouvrir(l.url), 'sheet')}>🌐 Site</button>` : ''}
      ${l.wpTitle || l.wp ? `<button class="btn sm s" ${act(() => ouvrir('https://' + (l.wpLang || 'fr') + '.wikipedia.org/wiki/' + encodeURIComponent(l.wpTitle || l.wp)), 'sheet')}>📖 Wikipédia</button>` : ''}
    </div>
    <p class="credit">${l.src === 'guide' ? 'Source : ' + lienGuide(st, 'sheet') + ' (avis de voyageurs, CC BY-SA 4.0 ; ils peuvent dater).' : l.src === 'osm' ? 'Source : © les contributeurs d\'OpenStreetMap.' : l.src === 'google' ? 'Source : Google Maps.' : 'Source : Wikipédia (CC BY-SA 4.0).'}</p>`;
  ouvrirSheet(html, body => {
    const t = l.wpTitle || l.wp;
    ficheAvis(l, D, body.querySelector('#gav'));
    creditsPhotos(body);
    if(t && !estResto && !l.wpLang) Api.intros([t]).then(x => { const b = body.querySelector('#wpx'); if(b && x[t] && x[t] !== l.desc) b.innerHTML = `<p>${esc(x[t])}</p>`; });
  });
}

/* ---------- Quartiers et ruelles ---------- */
Onglets.quartiers = (c, st) => {
  const g = st.data.guide, L = st.derive.lieux || [];
  if(!st.pret){ c.innerHTML = chargement('Je me balade dans les ruelles…'); return; }
  const qSec = g ? g.sections.filter(s => s.lvl >= 3 && /^voir|quartier/i.test(s.path[0] || '') && !/mus[ée]e|[ée]glise|monument|parc|jardin|plage/i.test(s.name)) : [];
  const qDist = g ? g.sections.filter(s => /^quartiers?$|^districts?$/i.test(s.name)) : [];
  const rues = L.filter(l => l.cat === 'quartier');
  const sub = g ? [...new Set(g.listings.map(l => l.quartier).filter(Boolean))] : [];
  c.innerHTML = `<div class="mt"></div>
    ${qDist.map(s => s.text.length ? `<div class="card p mt txt">${s.text.slice(0, 4).map(t => `<p>${esc(t)}</p>`).join('')}</div>` : '').join('')}
    ${qSec.length ? `<div class="sec"><h2>Les quartiers</h2></div><div class="list">${qSec.map((s, i) => `<div class="card p"><div class="row"><div class="th" style="width:44px;height:44px;border-radius:14px;background:${COULEURS[i % 7]};display:flex;align-items:center;justify-content:center;font-size:20px;color:#fff">🧭</div><h3 class="flex1">${esc(s.name)}</h3></div>${s.text.length ? `<p class="txt mt">${esc(s.text[0].slice(0, 400))}${s.text[0].length > 400 ? '…' : ''}</p>` : ''}
      <p class="small mute mt">${pluriel(g.listings.filter(l => l.path.includes(s.name) && l.type === 'voir').length, 'lieu à voir', 'lieux à voir')} dans ce quartier</p></div>`).join('')}</div>` : ''}
    ${sub.length ? `<p class="small mute mt2">🧭 Autres quartiers cités par le guide : ${sub.map(q => esc(q)).join(' · ')}.</p>` : ''}
    <div class="sec"><h2>Rues, places et ruelles</h2></div>
    <div class="list">${rues.length ? rues.map(l => carteLieu(l, st)).join('') : vide('🧭', 'Pas de ruelle célèbre repérée ici : laisse-toi guider par le hasard !')}</div>`;
};

/* ---------- Saveurs ---------- */
Onglets.saveurs = (c, st, p) => {
  const choix = `<div class="chips sous mt2"><button class="chip ${p.sous !== 'sortir' ? 'on' : ''}" ${act(() => { p.sous = 'manger'; Onglets.saveurs(c, st, p); })}>🍽️ Restaurants</button><button class="chip ${p.sous === 'sortir' ? 'on' : ''}" ${act(() => { p.sous = 'sortir'; Onglets.saveurs(c, st, p); })}>🍸 Sortir et shopping</button></div><div id="ss"></div>`;
  if(p.sous === 'sortir'){ c.innerHTML = choix; Onglets.sortir($('#ss', c), st); return; }
  const { D, data, derive } = st, g = data.guide;
  const sav = SAVEURS[D.cc] || [];
  const intro = g ? (g.sections.find(s => /^manger/i.test(s.name)) || { text: [] }).text : [];
  const spe = g ? g.sections.filter(s => /sp[ée]cialit|cuisine|gastronomie/i.test(s.name)) : [];
  const R = derive.restos || [];
  const f = p.budget || 0;
  const list = R.filter(r => !f || r.budget === f);
  const cafes = derive.cafes || [];
  c.innerHTML = `${choix}
    ${sav.length ? `<div class="sec"><h2>À goûter absolument</h2></div><div class="col" style="gap:8px">${sav.map((s, i) => `<div class="card row" style="padding:12px 14px"><span class="note gout-n" style="background:${COULEURS[i % 7]}22;color:${COULEURS[i % 7]};min-width:34px">${i + 1}</span><b style="font-weight:650">${esc(s)}</b></div>`).join('')}</div>` : ''}
    ${intro.length || spe.length ? `<div class="sec"><h2>Ce qu'on mange ici</h2></div><div class="card p txt">${spe.flatMap(s => s.text).concat(intro).slice(0, 4).map(t => `<p>${esc(t.length > 600 ? t.slice(0, 600) + '…' : t)}</p>`).join('')}</div>` : ''}
    <div class="sec"><h2>Où manger</h2></div>
    <div class="chips sous">${[[0, 'Tout'], [1, '€ Petit prix'], [2, '€€ Moyen'], [3, '€€€ Chic']].map(b => `<button class="chip ${f === b[0] ? 'on' : ''}" ${act(() => { p.budget = b[0]; Onglets.saveurs(c, st, p); })}>${b[1]}</button>`).join('')}</div>
    <div class="list mt">${list.length ? list.slice(0, 60).map(r => carteResto(r, st)).join('') : (!('osm' in data) && !st.err.osm ? chargement('Je cherche les bonnes tables…') : vide('🍽️', 'Pas d\'adresse dans cette catégorie.'))}</div>
    <button class="btn s w mt" ${act(() => ouvrir(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('restaurants ' + D.name)}`))}>⭐ Voir les restaurants les mieux notés (Google Maps)</button>
    ${cafes.length ? `<div class="sec"><h2>Cafés et glaciers</h2></div><div class="list">${cafes.slice(0, 15).map(r => carteResto(r, st)).join('')}</div>` : ''}
    <p class="credit">Avis : voyageurs de ${lienGuide(st)}. Autres adresses : © les contributeurs d'OpenStreetMap, via Geoapify${st.err.osm ? ' (serveurs saturés, nouvel essai automatique)' : ''}.</p>`;
};

function carteResto(r, st){
  const e = r.amenity === 'cafe' ? '☕' : r.amenity === 'ice_cream' ? '🍦' : r.amenity === 'bar' || r.amenity === 'pub' || r.type === 'sortir' ? '🍸' : '🍽️';
  const d = st ? Plan.marche({ lat: st.D.lat, lon: st.D.lon }, r) : null;
  return `<button class="card place tap" ${act(() => fichePlace(r, st))}><div class="th" style="width:56px;height:56px;font-size:24px">${e}</div>
    <div class="tx"><b>${esc(r.nom)}</b>${r.desc ? `<div class="d">💬 ${esc(r.desc)}</div>` : r.cuisine ? `<div class="d">${esc(r.cuisine)}</div>` : ''}
    <div class="m">${r.budget ? `<span class="mini a">${'€'.repeat(r.budget)}</span>` : ''}${r.src === 'guide' ? '<span class="mini g">Avis voyageurs</span>' : ''}${r.terrasse ? '<span class="mini">☀️ Terrasse</span>' : ''}${r.quartier ? `<span class="mini">${esc(r.quartier)}</span>` : ''}${d && d.km < 15 ? `<span class="mini">${nb(d.km, 1)} km du centre</span>` : ''}</div></div></button>`;
}

/* ---------- Sortir ---------- */
Onglets.sortir = (c, st) => {
  const { data, derive } = st, g = data.guide;
  const S2 = derive.sorties || [];
  const txt = g ? g.sections.filter(s => /sortir|boire|vie nocturne/i.test(s.name)).flatMap(s => s.text) : [];
  const fetes = g ? g.sections.filter(s => /f[êe]te|festival|[ée]v[ée]nement|[ée]v[èe]nement|manifestation|agenda|calendrier/i.test(s.name)) : [];
  const acheter = g ? g.sections.filter(s => /^acheter|march[ée]s|souvenirs/i.test(s.name)).flatMap(s => s.text) : [];
  const achatsL = g ? g.listings.filter(l => l.type === 'acheter') : [];
  if(!st.pret){ c.innerHTML = chargement('Je repère les bons plans du soir…'); return; }
  c.innerHTML = `<div class="mt"></div>
    ${txt.length ? `<div class="card p txt">${txt.slice(0, 3).map(t => `<p>${esc(t)}</p>`).join('')}</div>` : ''}
    ${fetes.length ? `<div class="sec"><h2>Fêtes et traditions</h2></div>${fetes.map(s => `<div class="card p txt mt"><h3>${esc(s.name)}</h3>${s.text.slice(0, 3).map(t => `<p class="mt">${esc(t)}</p>`).join('')}</div>`).join('')}` : ''}
    <div class="sec"><h2>Bars et sorties</h2></div>
    <div class="list">${S2.length ? S2.slice(0, 30).map(r => carteResto(r, st)).join('') : vide('🌙', 'Pas d\'adresse repérée pour sortir ici.')}</div>
    ${acheter.length || achatsL.length ? `<div class="sec"><h2>Shopping et souvenirs</h2></div>${acheter.length ? `<div class="card p txt">${acheter.slice(0, 2).map(t => `<p>${esc(t)}</p>`).join('')}</div>` : ''}
      <div class="list mt">${achatsL.slice(0, 15).map(l => `<button class="card place tap" ${act(() => fichePlace(Object.assign({ src: 'guide' }, l), st))}><div class="th" style="width:56px;height:56px;font-size:24px">🛍️</div><div class="tx"><b>${esc(l.nom)}</b>${l.desc ? `<div class="d">${esc(l.desc)}</div>` : ''}</div></button>`).join('')}</div>` : ''}`;
};

/* ---------- Pratique ---------- */
Onglets.pratique = (c, st, p) => {
  const { D, data, derive } = st, g = data.guide, pays = PAYS[D.cc] || {};
  const lg = LANGUES[pays.lg || 'en'];
  const fx = data.fx && pays.cur ? data.fx.rates[pays.cur] : null;
  const circuler = section(g, /^circuler|se d[ée]placer|transports?$/i);
  const secu = section(g, /s[ée]curit[ée]|sant[ée]|urgence|dangers?/i);
  const usages = USAGES[D.cc] || [];
  const conv = (v, sens) => { const x = parseFloat(String(v).replace(',', '.')) || 0; return sens ? x * fx : x / fx; };
  /* Où dormir : le quartier le plus pratique (là où sont les lieux à voir), les adresses du guide, et la recherche avec tes dates. */
  /* Le prochain voyage (pas encore terminé) qui passe par ici. */
  const trip = S.trips.filter(t => t.start && etapesDe(t).some(e => e.dest.name === D.name) && ecart(auj(), dIso(t.start)) + t.jours > 0).sort((a, b) => a.start < b.start ? -1 : 1)[0];
  let ci = '', co = '';
  if(trip){ const E = etapesDe(trip); let j0 = 0; for(const e of E){ if(e.dest.name === D.name) break; j0 += e.jours || 0; } const k = E.findIndex(x => x.dest.name === D.name), n = Math.max(1, E[k].jours || trip.jours); ci = iso(plusJ(dIso(trip.start), j0)); co = iso(plusJ(dIso(trip.start), Math.max(j0 + 1, j0 + n - (k === E.length - 1 ? 1 : 0)))); }
  const qs = {}; (derive.lieux || []).slice(0, 14).forEach(l => { if(l.quartier) qs[l.quartier] = (qs[l.quartier] || 0) + 1; });
  const qBest = Object.entries(qs).sort((a, b) => b[1] - a[1])[0];
  const loger = section(g, /^(se )?loger|^dormir|h[ée]bergement/i);
  const hotels = g ? g.listings.filter(l => l.type === 'dormir').slice(0, 6) : [];
  const villeQ = encodeURIComponent(D.name + (D.country ? ', ' + D.country : ''));
  const blocDormir = `<div class="sec" style="margin-top:4px"><h2>🛏️ Où dormir</h2></div><div class="card p col" style="gap:10px">
      <p>${qBest && qBest[1] >= 3 ? 'Pour tout faire à pied, loge dans le quartier <b>' + esc(qBest[0]) + '</b> : c\'est là que se trouvent la plupart des lieux à voir.' : 'Pour tout faire à pied, loge au plus près du centre historique.'}</p>
      ${loger.length && loger[0].text.length ? `<p class="small mute">${esc(Plan.court(loger[0].text[0], 260))}</p>` : ''}
      ${hotels.length ? hotels.map(h => `<button class="stop" style="padding:6px 0" ${act(() => ouvrir('https://www.google.com/maps/search/' + encodeURIComponent(h.nom + ' ' + D.name)))}><div class="dot">🏨</div><div class="flex1"><b>${esc(h.nom)}</b><div class="d">${esc([h.prix, h.quartier].filter(Boolean).join(' · ') || Plan.court(h.desc, 90))}</div></div></button>`).join('') : ''}
      <div class="btnrow"><button class="btn sm" ${act(() => ouvrir('https://www.booking.com/searchresults.fr.html?ss=' + villeQ + (ci ? '&checkin=' + ci + '&checkout=' + co : '') + '&group_adults=' + ((S.profil && S.profil.avec === 'solo') ? 1 : 2)))}>Booking ↗</button><button class="btn sm" ${act(() => ouvrir('https://www.airbnb.fr/s/' + villeQ + '/homes' + (ci ? '?checkin=' + ci + '&checkout=' + co : '')))}>Airbnb ↗</button></div>
      ${ci ? `<p class="small mute">Recherche réglée sur tes dates : du ${esc(jourFr(dIso(ci)))} au ${esc(jourFr(dIso(co)))}.</p>` : ''}</div>`;
  const home = Vols.info(Vols.depart());
  const dHome = home ? distKm(home.lat, home.lon, D.lat, D.lon) : 9999;
  const blocTrain = home && dHome < 1600 && ROUTE_PAYS.includes(D.cc) ? `<div class="sec"><h2>🚆 Sans prendre l'avion</h2></div><div class="card p"><p class="small mute">À ${nb(Math.round(dHome / 10) * 10)} km de ${esc(Vols.ville(home))} à vol d'oiseau.</p>
      <div class="btnrow mt"><button class="btn sm" ${act(() => ouvrir('https://www.google.com/maps/dir/?api=1&travelmode=transit&origin=' + encodeURIComponent(Vols.ville(home)) + '&destination=' + villeQ))}>🚆 Train et bus ↗</button><button class="btn sm" ${act(() => ouvrir('https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=' + encodeURIComponent(Vols.ville(home)) + '&destination=' + villeQ))}>🚗 En voiture ↗</button></div></div>` : '';
  c.innerHTML = `<div class="mt2"></div>${blocDormir}${blocTrain}
    ${pays.sos ? `<div class="sec"><h2>🆘 Urgences</h2></div><div class="col" style="gap:8px">${pays.sos.map(s => `<button class="sos tap" ${act(() => ouvrir('tel:' + s[0]))}><span>${esc(s[1])}</span><b>${esc(s[0])}</b></button>`).join('')}</div>` : ''}
    ${pays.cur && pays.cur !== 'EUR' && fx ? `<div class="sec"><h2>💶 L'argent</h2></div><div class="card p">
      <p class="small mute">1 € = <b>${nb(fx, fx < 10 ? 3 : 0)} ${esc(pays.cur)}</b> · 1 ${esc(pays.cur)} = ${nb(1 / fx, 1 / fx < 0.1 ? 4 : 2)} €</p>
      <div class="grid2 mt"><div class="field"><label>${esc(pays.cur)}</label><input class="inp" inputmode="decimal" id="cl" value="${Math.round(fx * 10) >= 10 ? nb(Math.round(fx * 10) / 1, 0).replace(/\s/g, '') : '10'}"></div><div class="field"><label>Euros</label><input class="inp" inputmode="decimal" id="ce"></div></div>
      <p class="small mt">💡 ${esc(pays.tip)}</p></div>` : pays.tip ? `<div class="sec"><h2>💶 Pourboire</h2></div><div class="card p"><p>${esc(pays.tip)}</p></div>` : ''}
    <div class="sec"><h2>🔌 Électricité et papiers</h2></div><div class="card p col" style="gap:10px">
      <p>Prises : <b>type ${esc(pays.pl || '?')}</b> · ${pays.v || '?'} V. ${pays.pl ? (/\b[CEF]\b/.test(pays.pl) && !/^G$|^I$/.test(pays.pl) ? 'Tes chargeurs français marchent.' : '<b>Prends un adaptateur.</b>') : ''}</p>
      ${pays.v && pays.v < 200 ? '<p>⚠️ Tension plus basse qu\'en France : les chargeurs de téléphone marchent, mais pas forcément le sèche-cheveux.</p>' : ''}
      <p>Papiers : <b>${pays.cni ? 'carte d\'identité ou passeport' : 'passeport'}</b>.${pays.note ? ' ' + esc(pays.note) : ''}</p>
      <p>Eau du robinet : ${pays.eau ? 'en général potable' : '<b>préférer l\'eau en bouteille</b>'}.${pays.eauNote ? ' ' + esc(pays.eauNote) : ''}</p>
      <p>On conduit <b>${pays.dr === 'g' ? 'à gauche' : 'à droite'}</b>.</p></div>
    ${usages.length ? `<div class="sec"><h2>🤝 Les usages</h2></div><div class="card p col" style="gap:10px">${usages.map(u => `<p>• ${esc(u)}</p>`).join('')}</div>` : ''}
    ${lg.p ? `<div class="sec"><h2>🗣️ ${esc(lg.n)}</h2><span class="small mute">🔊 pour écouter</span></div>${pays.lgNote ? `<p class="small mute" style="margin:-4px 0 8px">${esc(pays.lgNote)}</p>` : ''}
      <div class="card p" style="padding:6px 16px">${lg.p.map((x, i) => `<div class="phr"><div class="flex1"><div class="fr">${esc(PHRASES_FR[i])}</div><b>${esc(x[0])}</b><i>${esc(x[1])}</i></div><button ${act(() => parler(x[0], lg.tts))}>🔊</button></div>`).join('')}</div>` : ''}
    ${circuler.length ? `<div class="sec"><h2>🚇 Se déplacer</h2></div><div class="card p txt">${circuler.flatMap(s => s.text).slice(0, 4).map(t => `<p>${esc(t.length > 500 ? t.slice(0, 500) + '…' : t)}</p>`).join('')}</div>` : ''}
    ${secu.length ? `<div class="sec"><h2>🛡️ Sécurité et santé</h2></div><div class="card p txt">${secu.flatMap(s => s.text).slice(0, 4).map(t => `<p>${esc(t.length > 500 ? t.slice(0, 500) + '…' : t)}</p>`).join('')}</div>` : ''}
    ${['FR', 'RE', 'GP', 'MQ', 'PF', 'NC'].includes(D.cc) ? '' : `<button class="btn s w mt2" ${act(() => ouvrir(conseilsPays(D.cc)))}>🇫🇷 Conseils officiels pour ${esc((PAYS[D.cc] || {}).n || 'ce pays')} ↗</button>`}
    <p class="credit">Repères généraux donnés à titre indicatif. Les règles d'entrée peuvent changer : vérifie-les avant de partir. </p>`;
  const cl = $('#cl', c), ce = $('#ce', c);
  if(cl && fx){
    const fmt = v => nb(v, v < 100 ? 2 : 0).replace(/\s/g, ' ');
    ce.value = fmt(conv(cl.value.replace(/\s/g, ''), false));
    cl.addEventListener('input', () => ce.value = fmt(conv(cl.value.replace(/\s/g, ''), false)));
    ce.addEventListener('input', () => cl.value = fmt(conv(ce.value.replace(/\s/g, ''), true)));
  }
};

/* ---------- Carte ---------- */
/* La carte est créée une seule fois par écran : quand les données arrivent, seuls les points changent (le zoom reste). */
Onglets.carte = (c, st, p) => {
  const { D, derive } = st;
  let K = c.__carte;
  if(!K || !c.contains(K.el)){
    if(K) try { K.map.remove(); } catch(e){}
    c.innerHTML = `<div class="mt2"></div><div class="seg" id="mf" role="group" aria-label="Que montrer sur la carte"></div><div id="mj"></div><div class="map mt" id="map" role="region" aria-label="Carte"></div>`;
    if(typeof L === 'undefined'){
      /* Leaflet se charge juste après l'ouverture de l'appli : on attend qu'il soit là. */
      if(!c.__attL){ c.__attL = 1; $('#map', c).innerHTML = chargement('Je prépare la carte…'); leafletPret.then(() => { c.__attL = 0; if(c.isConnected && typeof L !== 'undefined') Onglets.carte(c, st, p); else if(c.isConnected) $('#map', c).innerHTML = vide('🗺️', 'Carte indisponible.'); }); }
      return;
    }
    const map = L.map($('#map', c), { zoomControl: false }).setView([D.lat, D.lon], 14);
    map.attributionControl.setPrefix(false);
    tuilesOSM(map);
    Moi.attacher(map);
    /* Au-delà des 25 premiers, les lieux n'apparaissent qu'en zoomant (zoom 15 et plus) : moins de ronds empilés. */
    const suite = L.layerGroup();
    const montrerSuite = () => { if(map.getZoom() >= 15){ if(!map.hasLayer(suite)) suite.addTo(map); } else if(map.hasLayer(suite)) map.removeLayer(suite); };
    map.on('zoomend', montrerSuite);
    K = c.__carte = { map, el: $('#map', c), groupe: L.layerGroup().addTo(map), suite, montrerSuite, vue: null };
    setTimeout(() => map.invalidateSize(), 200);
  }
  const { map, groupe, suite } = K;
  groupe.clearLayers(); suite.clearLayers();
  const filtres = [['prog', 'Programme'], ['voir', 'Lieux'], ['manger', 'Manger'], ['sortir', 'Sorties']];
  const mf = p.mapF || (p.carteJour != null ? 'prog' : 'voir');
  $('#mf', c).innerHTML = filtres.map(f => `<button class="chip ${mf === f[0] ? 'on' : ''}" aria-pressed="${mf === f[0]}" ${act(() => { p.mapF = f[0]; Onglets.carte(c, st, p); })}>${f[1]}</button>`).join('');
  $('#mj', c).innerHTML = mf === 'prog' && p.carteJour != null ? `<div class="btnrow"><button class="btn sm s" ${act(() => { p.carteJour = null; Onglets.carte(c, st, p); })}>Voir tous les jours</button></div>` : '';
  const pts = [];
  /* Les adresses Google ne vont pas sur une carte OpenStreetMap (conditions de Google). */
  /* Zone de toucher de 44 px ; le rond visible reste petit (28-32 px). */
  const mk = (o, html, col, num, cls = '', cible = groupe) => {
    if(o.lat == null || o.src === 'google') return;
    const m = L.marker([o.lat, o.lon], { title: o.nom, icon: L.divIcon({ className: 'mkzone', html: `<div class="mk ${num ? 'num' : ''} ${cls}" style="--c:${col}">${html}</div>`, iconSize: [44, 44], iconAnchor: [22, 22] }) }).addTo(cible);
    m.on('click', () => fichePlace(o, st));
    if(cible === groupe) pts.push([o.lat, o.lon]);
  };
  /* Les 25 premiers (les mieux classés) tout de suite, les suivants en zoomant. */
  const semer = (liste, max, html, col, cls) => liste.slice(0, max).forEach((o, i) => mk(o, html(o), col, false, cls, i < 25 ? groupe : suite));
  if(mf === 'prog'){
    if(!p.prog) Onglets.programme(document.createElement('div'), st, p);
    (p.prog || []).forEach((j, i) => {
      if(p.carteJour != null && p.carteJour !== i) return;
      if(!j.matin) return;
      const col = COULEURS[i % 7];
      const seq = j.matin.concat(j.dej && j.dej.lat != null && j.dej.src !== 'google' ? [j.dej] : [], j.aprem);
      /* Même numéro que dans le Programme : les visites seules sont comptées (le repas n'a pas de numéro). */
      let nv = 0;
      seq.forEach(o => mk(o, o === j.dej ? '🍽️' : String(++nv), col, o !== j.dej));
      L.polyline(seq.filter(o => o.lat != null).map(o => [o.lat, o.lon]), { color: col, weight: 4, opacity: .7, dashArray: '2 8', lineCap: 'round' }).addTo(groupe);
    });
  } else if(mf === 'voir') semer(derive.lieux || [], 80, o => (Plan.CATS[o.cat] || {}).e || '📍', 'var(--accent)', '');
  else if(mf === 'manger'){
    /* Visibles au départ : ~18 restaurants et ~7 cafés ; le reste en zoomant. */
    const R = derive.restos || [], C = derive.cafes || [], nc = Math.min(C.length, Math.max(7, 25 - R.length)), nr = Math.min(R.length, 25 - nc);
    semer(R.slice(0, nr).concat(C.slice(0, nc), R.slice(nr), C.slice(nc)), 120, o => o.amenity === 'cafe' ? '☕' : '🍽️', '#F2A20C', 'epais');
  } else semer(derive.sorties || [], 80, () => '🍸', '#8C6CFF', '');
  K.montrerSuite();
  /* On ne recadre que si le filtre (ou le jour) change, ou au premier affichage avec des points. */
  const vue = mf + '|' + p.carteJour;
  if(pts.length > 1 && K.vue !== vue){
    /* Les points d'une seule journée tiennent dans 1 km : on cadre un cran plus près. */
    const b = L.latLngBounds(coeurCarte(pts)), serre = b.getNorthWest().distanceTo(b.getSouthEast()) < 1000;
    map.fitBounds(b, { padding: [30, 30], maxZoom: serre ? 17 : 16 }); K.vue = vue;
  }
};

/* Cadrage de la carte : le cœur des lieux, sans qu'un seul lieu lointain (excursion à 50 km) dézoome tout. */
function coeurCarte(pts){
  if(pts.length < 5) return pts;
  const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const c = [med(pts.map(p => p[0])), med(pts.map(p => p[1]))];
  const d = pts.map(p => distKm(c[0], c[1], p[0], p[1]));
  const lim = Math.max(2, med(d) * 2.2);
  const garde = pts.filter((p, i) => d[i] <= lim);
  return garde.length >= Math.min(4, pts.length) ? garde : pts;
}

/* Page « Conseils aux voyageurs » du ministère des Affaires étrangères pour ce pays. */
function conseilsPays(cc){
  const base = 'https://www.diplomatie.gouv.fr/fr/conseils-aux-voyageurs/';
  const special = { CZ: 'republique-tcheque', IL: '' };
  const n = cc in special ? special[cc] : norm((PAYS[cc] || {}).n || '').replace(/ /g, '-');
  return n ? base + 'conseils-par-pays-destination/' + n + '/' : base;
}
