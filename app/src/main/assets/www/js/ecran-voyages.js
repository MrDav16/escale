/* Escale — mes voyages : liste, écran du voyage, valise, budget, notes. */
'use strict';

/* ================= Voyages ================= */
/* creerVoyage : dans voyage.js (voyage à plusieurs étapes, vols). */

function etatVoyage(t){
  if(!t.start) return { k: 'idee', txt: t.mois != null ? 'En ' + MOIS[t.mois] : 'Date à choisir' };
  const d = ecart(auj(), dIso(t.start));
  if(d > 0) return { k: 'avant', j: d, txt: d === 1 ? 'Demain ! Papiers prêts ?' : d <= 3 ? 'Dans ' + d + ' jours · on sort la valise ?' : d <= 7 ? 'Plus qu\'une semaine' : 'Dans ' + d + ' jours' };
  if(d === 0) return { k: 'pendant', j: 1, txt: 'C\'est le grand jour ✈️' };
  if(-d < t.jours) return { k: 'pendant', j: -d + 1, txt: 'Jour ' + (-d + 1) + ' sur ' + t.jours };
  return { k: 'fini', txt: 'Terminé' };
}

function carteVoyage(t, accueil){
  if(t.dest.img && !photoOk(t.dest.img)){ delete t.dest.img; if(t.etapes) t.etapes.forEach(e => { if(!photoOk(e.dest.img)) delete e.dest.img; }); }
  const e = etatVoyage(t);
  return `<button class="trip tap ${accueil ? 'mt2' : ''}" style="${fondPays(t.dest.cc)}" ${act(() => { if(accueil){ Nav.onglet('voyages'); Nav.go('trip', { id: t.id, tab: 'programme' }); } else Nav.go('trip', { id: t.id, tab: 'programme' }); })}>
    ${t.dest.img ? `<img loading="lazy" decoding="async" src="${esc(taillePhoto(t.dest.img, 960))}" alt="">` : ''}<div class="ov">
    <div><p style="font-weight:650;opacity:.9">${drapeau(t.dest.cc)} ${accueil ? 'Ton prochain voyage' : esc(t.dest.country || '')}</p><h2>${esc(etapesDe(t).map(x => x.dest.name).join(' + '))}</h2></div>
    <div class="cd">${e.k === 'avant' ? 'J-' + e.j : e.k === 'pendant' ? '🧳 J' + e.j : '✈️'}<small>${esc(e.txt)} · ${esc(dureeNom(t.jours).toLowerCase())}</small></div></div></button>`;
}

/* Les photos des voyages restent sur le téléphone, même quand la mémoire des photos est pleine. */
function garderPhotosVoyages(){
  garderPhotos('voyages', S.trips.flatMap(t => etapesDe(t).flatMap(e => e.dest.img ? [taillePhoto(e.dest.img, 960), taillePhoto(e.dest.img, 1280), e.dest.img] : [])));
  try { if(NATIF && Android.photosGroupes) Android.photosGroupes(['voyages'].concat(S.trips.map(t => 'hl.' + t.id)).join(',')); } catch(e){}
}
/* Aussi au lancement (sans passer par « Mes voyages »), un peu après le premier affichage. */
setTimeout(garderPhotosVoyages, 4000);

Ecrans.voyages = (el) => {
  const tri = S.trips.slice().sort((a, b) => (a.start || '9999') < (b.start || '9999') ? -1 : 1);
  const actifs = tri.filter(t => etatVoyage(t).k !== 'fini');
  const finis = tri.filter(t => etatVoyage(t).k === 'fini');
  el.innerHTML = `<div class="top"><h1>Mes voyages</h1></div><div class="pad">
    <div class="col">${actifs.length ? actifs.map(t => carteVoyage(t)).join('') : vide('🧳', 'Aucun voyage prévu.<br>Choisis une destination et touche « Créer mon voyage ».') + `<button class="btn a w" ${act(() => Nav.onglet('explorer'))}>Trouver une destination</button>`}</div>
    ${finis.length ? `<div class="sec"><h2>Déjà faits</h2></div><div class="col">${finis.slice().reverse().map(t => carteVoyage(t)).join('')}</div>` : ''}
  </div>`;
  garderPhotosVoyages();
  /* Voyages sans photo : on en cherche une, puis on redessine. */
  S.trips.filter(t => !t.dest.img && t.dest.lat != null).slice(0, 4).forEach(t => Api.photoLieu(t.dest.name, t.dest.lat, t.dest.lon).then(u => {
    if(!u || t.dest.img) return;
    t.dest.img = u; etapesDe(t)[0].dest.img = u; sauver();
    if(Nav.courant().name === 'voyages') Nav.render();
  }).catch(() => {}));
};

Ecrans.trip = (el, p) => {
  const t = S.trips.find(x => x.id === p.id);
  if(!t){ Nav.back(); return; }
  const D = Object.assign({}, t.dest);
  let attente = 0;
  const redessiner = () => { if(Nav.courant().p !== p) return;
    if(!t.dest.img && D.img){ t.dest.img = D.img; etapesDe(t)[0].dest.img = D.img; sauver(); } clearTimeout(attente); attente = setTimeout(dessiner, 80); };
  const st = charger(D, redessiner);
  const e = etatVoyage(t);
  const noms = etapesDe(t).map(x => x.dest.name);
  const ong = [['programme', 'Programme'], ['trajets', t.avion === false ? 'Trajets' : 'Vols et trajets'], ['meteo', 'Météo'], ['valise', 'Valise'], ['budget', 'Budget'], ['notes', 'Notes']];
  el.innerHTML = `<div class="hero" style="height:calc(36vh + var(--top));min-height:250px;${fondPays(t.dest.cc)}">${t.dest.img ? `<img src="${esc(taillePhoto(t.dest.img, 1280))}" alt="" fetchpriority="high">` : ''}
    <button class="hbtn l" ${act(() => Nav.back())}>${ICONES.back}</button>
    <button class="hbtn r" ${act(() => menuVoyage(t, D))}><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg></button>
    <div class="ov"><p style="font-weight:650;opacity:.9">${drapeau(t.dest.cc)} ${esc(t.start ? jourFr(dIso(t.start)) + ' → ' + jourFr(plusJ(dIso(t.start), t.jours - 1)) : e.txt)}</p><h1${noms.length > 1 ? ' style="font-size:clamp(26px,8vw,40px)"' : ''}>${esc(noms.join(' + '))}</h1>
    <div class="meta"><span class="pill">${e.k === 'avant' ? '⏳ J-' + e.j : e.k === 'pendant' ? '🧳 ' + esc(e.txt) : e.k === 'fini' ? '✅ Terminé' : '🗓️ ' + esc(e.txt)}</span><span class="pill">${esc(dureeNom(t.jours))}</span>
    <button class="pill" style="color:#fff" ${act(() => Nav.go('dest', { D, tab: 'apercu' }))}>📖 Le guide →</button></div>${t.dest.img ? `<span class="phcred" data-ph="${esc(t.dest.img)}"></span>` : ''}</div></div>
    <div class="tabs"><button class="tback" aria-label="Retour" ${act(() => Nav.back())}>${ICONES.back}</button><div class="chips" id="tabs">${ong.map(o => `<button class="chip ${p.tab === o[0] ? 'on' : ''}" data-t="${o[0]}">${o[1]}</button>`).join('')}</div></div>
    <div class="pad" id="corps"></div>`;
  ongletsFondu($('#tabs', el));
  $('#tabs', el).addEventListener('click', ev => {
    const b = ev.target.closest('[data-t]'); if(!b) return;
    tap(); p.tab = b.dataset.t; $('#tabs', el).querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b)); dessiner();
  });
  function dessiner(){
    const c = $('#corps', el); if(!c) return;
    creditsPhotos(el);
    p.trip = t;
    if(p.tab === 'programme') ongletProgrammeVoyage(c, t, p, redessiner);
    else if(p.tab === 'trajets') ongletTrajets(c, t, p, redessiner);
    else if(p.tab === 'meteo') Onglets.meteo(c, st, p);
    else if(p.tab === 'valise') ongletValise(c, st, t);
    else if(p.tab === 'budget') ongletBudget(c, st, t);
    else ongletNotes(c, t);
  }
  dessiner();
};

function menuVoyage(t, D){
  ouvrirSheet(() => `<h2>${esc(etapesDe(t).map(e => e.dest.name).join(' + '))}</h2>
    <div class="col mt2">
      <button class="btn s w" ${act(() => { fermerSheet(); const st = charger(D, null); creerDates(t); }, 'sheet')}>🗓️ Changer les dates</button>
      <button class="btn s w" ${act(() => { fermerSheet(); agendaVoyage(t, D); }, 'sheet')}>📅 Ajouter à mon agenda</button>
      <button class="btn s w" ${act(() => { fermerSheet(); horsLigne(t); }, 'sheet')}>📥 Préparer pour le hors ligne${t.horsLigne ? ' · fait' : ''}</button>
      <button class="btn s w" style="color:#E5332A" ${act(() => {
        ouvrirSheet(`<h2>Supprimer ce voyage ?</h2><p class="mute mt">Le programme, la valise, le budget et les notes du voyage ${esc(etapesDe(t).map(e => e.dest.name).join(' + '))} seront effacés. Impossible de revenir en arrière.</p>
          <div class="btnrow mt2"><button class="btn s" style="flex:1" ${act(fermerSheet, 'sheet')}>Annuler</button><button class="btn" style="flex:1;background:#E5332A;color:#fff" ${act(() => { S.trips = S.trips.filter(x => x.id !== t.id); sauver(); fermerSheet(); Nav.back(); toast('Voyage supprimé'); }, 'sheet')}>Supprimer</button></div>`);
      }, 'sheet')}>🗑️ Supprimer le voyage</button>
    </div>`);
}

function creerDates(t){
  const o = { start: t.start || iso(plusJ(auj(), 14)), jours: t.jours };
  const r = () => `<h2>Les dates</h2>
    <div class="field mt2"><label>DÉPART</label><input type="date" class="inp" value="${o.start}" ${onIn(el => o.start = el.value, 'sheet')}></div>
    <div class="field mt2"><label>NOMBRE DE JOURS</label><div class="row" style="gap:14px"><button class="btn s" style="width:52px;height:52px;padding:0;font-size:22px" ${act(() => { o.jours = Math.max(1, o.jours - 1); ouvrirSheet(r); }, 'sheet')}>−</button><div class="bignum center flex1">${o.jours}</div><button class="btn s" style="width:52px;height:52px;padding:0;font-size:22px" ${act(() => { o.jours = Math.min(30, o.jours + 1); ouvrirSheet(r); }, 'sheet')}>+</button></div></div>
    <button class="btn a w mt2" ${act(() => { const change = t.start !== (o.start || null) || t.jours !== o.jours; t.start = o.start || null; t.mois = t.start ? dIso(t.start).getMonth() : t.mois; if(t.jours !== o.jours){ t.jours = o.jours; t.joursManuel = false; } const avaitVols = t.vol && (t.vol.aller || t.vol.retour); if(change && avaitVols){ delete t.vol.aller; delete t.vol.retour; } sauver(); fermerSheet(); Nav.render(); toast(change && avaitVols ? 'Dates changées : choisis tes nouveaux vols ✈️' : 'Dates enregistrées'); rappelsSync(); }, 'sheet')}>Enregistrer</button>`;
  ouvrirSheet(r);
}

/* ---------- Rappel la veille, agenda, hors ligne ---------- */
/* Un rappel à 18 h la veille de chaque voyage daté (refait à chaque enregistrement, texte toujours à jour). */
let rappelsT = 0;
function rappelsSync(){
  if(!NATIF || !Android.rappel) return;
  clearTimeout(rappelsT);
  rappelsT = setTimeout(() => {
    const ids = [];
    S.trips.forEach(t => {
      if(!t.start || (S.profil && S.profil.rappels === false)) return;
      const q = plusJ(dIso(t.start), -1); q.setHours(18, 0, 0, 0);
      if(q <= new Date()) return;
      ids.push(t.id);
      const v = t.vol || {}, a = v.aller;
      const items = Plan.valise({ jours: t.jours, mois: t.mois, cc: t.dest.cc, profil: S.profil, climat: null, dest: t.dest.name }).concat((t.perso || []).map(x => ({ t: x })));
      const fait = items.filter(i => t.check[i.t]).length;
      const txt = [a && a.dep ? '✈️ Vol ' + (a.num || '') + ' à ' + a.dep + '.' : '', '🧳 Valise : ' + fait + ' sur ' + items.length + '.', '🪪 ' + ((PAYS[t.dest.cc] || {}).cni ? 'Carte d\'identité' : 'Passeport') + ', billets, chargeur.'].filter(Boolean).join(' ');
      Android.rappel(String(t.id), String(q.getTime()), 'Demain : ' + etapesDe(t).map(x => x.dest.name).join(' + ') + ' !', txt);
    });
    if(Android.rappelsGarder) Android.rappelsGarder(ids.join(','));
  }, 1500);
}

/* Le voyage dans l'agenda du téléphone, avec le programme en description. */
function agendaVoyage(t, D){
  if(!t.start) return toast('Choisis d\'abord les dates');
  const desc = texteVoyage(t) || 'Préparé avec Escale.';
  const debut = dIso(t.start), fin = plusJ(debut, t.jours);
  const titre = '✈️ ' + etapesDe(t).map(x => x.dest.name).join(' + ');
  if(NATIF && Android.agenda) Android.agenda(titre, String(Date.UTC(debut.getFullYear(), debut.getMonth(), debut.getDate())), String(Date.UTC(fin.getFullYear(), fin.getMonth(), fin.getDate())), etapesDe(t).map(x => x.dest.name).join(', ') + ', ' + (t.dest.country || ''), desc);
  else partager(titre + '\n' + desc);
}

/* Tout charger avant de partir : guides, météo, programme et photos restent lisibles sans réseau. */
async function horsLigne(t){
  const E = etapesDe(t), tout = [];
  toast('Préparation en cours…');
  const att = st => new Promise(ok => { const t0 = Date.now(); const v = () => (st.pret && 'clim' in st.data) || Date.now() - t0 > 40000 ? ok() : setTimeout(v, 500); v(); });
  for(const e of E){
    const D = Object.assign({}, e.dest);
    const st = charger(D, null);
    await att(st);
    /* Aux tailles affichées : vignette (330) et fiche (960) de chaque lieu, carte (960) et grande photo (1280). */
    const brutes = (st.derive.lieux || []).slice(0, 30).map(l => l.img).concat((st.derive.environs || []).map(x => x.img)).filter(Boolean);
    const imgs = brutes.flatMap(u => [taillePhoto(u, 330), taillePhoto(u, 960)]).concat(D.img ? [taillePhoto(D.img, 960), taillePhoto(D.img, 1280), D.img] : []);
    tout.push(...imgs);
    await Promise.allSettled(imgs.map(u => new Promise(ok => { const i = new Image(); i.onload = i.onerror = ok; i.src = u; })));
  }
  garderPhotos('hl.' + t.id, tout);
  t.horsLigne = Date.now(); sauver();
  toast('✅ Prêt : tout reste lisible sans réseau');
}

/* ---------- Valise ---------- */
function ongletValise(c, st, t){
  const items = Plan.valise({ jours: t.jours, mois: t.mois, cc: t.dest.cc, profil: S.profil, climat: st.data.clim, dest: t.dest.name }).concat((t.perso || []).map(x => ({ cat: 'Mes ajouts', t: x })));
  const fait = items.filter(i => t.check[i.t]).length;
  const cats = [...new Set(items.map(i => i.cat))];
  const avant = AVANT_DEPART;
  const faitA = avant.filter(a => t.check['@' + a]).length;
  c.innerHTML = `<div class="mt2"></div>
    <div class="card p"><div class="row" style="justify-content:space-between"><div><p class="mute small" style="font-weight:650">Ma valise</p><div class="bignum">${fait}<span class="mute" style="font-size:22px"> sur ${items.length}</span></div></div><div style="font-size:44px">${fait === items.length ? '🎉' : '🧳'}</div></div>
    <div class="prog mt"><i style="width:${items.length ? fait / items.length * 100 : 0}%"></i></div>
    <p class="small mute mt">${st.data.clim ? 'Adaptée au climat de ' + MOIS[t.mois != null ? t.mois : new Date().getMonth()] + ', à la durée et au pays.' : 'Liste adaptée à la durée et au pays (le climat arrive…).'}</p></div>
    ${cats.map(k => `<div class="sec"><h2 style="font-size:18px">${esc(k)}</h2></div><div class="card" style="padding:2px 14px">${items.filter(i => i.cat === k).map(i => `${i.cat === 'Mes ajouts' ? '<div class="row" style="gap:4px">' : ''}<button class="check ${t.check[i.t] ? 'on' : ''} ${i.cat === 'Mes ajouts' ? 'flex1' : ''}" ${act(() => { t.check[i.t] = !t.check[i.t]; sauver(); ongletValise(c, st, t); if(t.check[i.t] && items.every(x => t.check[x.t])){ confettis(); toast('Valise bouclée ! Plus qu\'à partir 🎉'); } })}><div class="bx"></div><span>${esc(i.t)}</span></button>${i.cat === 'Mes ajouts' ? `<button class="mute" style="padding:10px" aria-label="Retirer ${esc(i.t)}" ${act(() => { t.perso = t.perso.filter(x => x !== i.t); delete t.check[i.t]; sauver(); ongletValise(c, st, t); })}>✕</button></div>` : ''}`).join('')}</div>`).join('')}
    <div class="row mt"><input class="inp flex1" id="ajout" placeholder="Ajouter un objet…"><button class="btn" ${act(() => { const v = $('#ajout', c).value.trim(); if(!v) return; t.perso = t.perso || []; t.perso.push(v); sauver(); ongletValise(c, st, t); })} aria-label="Ajouter à la valise">Ajouter</button></div>
    <div class="sec"><h2 style="font-size:18px">Avant de partir</h2><span class="small mute">${faitA} sur ${avant.length}</span></div>
    <div class="card" style="padding:2px 14px">${avant.map(a => `<button class="check ${t.check['@' + a] ? 'on' : ''}" ${act(() => { t.check['@' + a] = !t.check['@' + a]; sauver(); ongletValise(c, st, t); })}><div class="bx"></div><span>${esc(a)}</span></button>`).join('')}</div>`;
}

/* ---------- Budget ---------- */
const CATS_DEP = [['repas', '🍽️', 'Repas'], ['visites', '🏛️', 'Visites'], ['transport', '🚇', 'Transport'], ['logement', '🛏️', 'Logement'], ['achats', '🛍️', 'Achats'], ['autre', '☕', 'Autre']];
function ongletBudget(c, st, t){
  const pays = PAYS[t.dest.cc] || {};
  const fx = st.data.fx ? st.data.fx.rates : null;
  const enEur = d => d.cur === 'EUR' ? d.v : (fx && fx[d.cur] ? d.v / fx[d.cur] : (d.eur || 0));
  const total = t.depenses.reduce((s, d) => s + enEur(d), 0);
  const parCat = CATS_DEP.map(k => [k, t.depenses.filter(d => d.cat === k[0]).reduce((s, d) => s + enEur(d), 0)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
  const o = c._o = c._o || { cat: 'repas', cur: pays.cur && pays.cur !== 'EUR' ? pays.cur : 'EUR' };
  c.innerHTML = `<div class="mt2"></div>
    <div class="card p"><p class="mute small" style="font-weight:650">Dépensé pendant le voyage</p><div class="bignum">${nb(total, 0)} €</div>
    ${t.budget ? `<div class="prog mt"><i style="width:${Math.min(100, total / t.budget * 100)}%;background:${total > t.budget ? '#E5332A' : 'var(--mint)'}"></i></div><p class="small mute mt">${total > t.budget ? 'Budget dépassé de ' + nb(total - t.budget) + ' €' : 'Il reste ' + nb(t.budget - total) + ' € sur ' + nb(t.budget) + ' €'}</p>` : ''}
    <div class="row mt"><input class="inp flex1" inputmode="numeric" placeholder="Mon budget total (€)" value="${t.budget || ''}" ${onIn(el => { t.budget = parseFloat(el.value) || 0; sauver(); })}></div>
    ${parCat.length ? `<div class="sep"></div>${parCat.map(([k, v]) => `<div class="row" style="padding:4px 0"><span>${k[1]}</span><span class="flex1">${k[2]}</span><b>${nb(v)} €</b></div>`).join('')}<p class="small mute mt">${t.jours > 1 ? 'Soit environ ' + nb(total / t.jours) + ' € par jour.' : ''}</p>` : ''}</div>
    <div class="sec"><h2 style="font-size:18px">Ajouter une dépense</h2></div>
    <div class="card p">
      <div class="chips wrap">${CATS_DEP.map(k => `<button class="chip ${o.cat === k[0] ? 'on' : ''}" ${act(() => { o.cat = k[0]; ongletBudget(c, st, t); })}>${k[1]} ${k[2]}</button>`).join('')}</div>
      <div class="row mt"><input class="inp flex1" id="mt" inputmode="decimal" placeholder="Montant"><select class="inp" style="width:110px" id="cur">${['EUR'].concat(pays.cur && pays.cur !== 'EUR' ? [pays.cur] : []).concat(['USD', 'GBP', 'CHF'].filter(x => x !== pays.cur)).map(x => `<option ${o.cur === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      <input class="inp mt" id="lib" placeholder="Quoi ? (facultatif)">
      <button class="btn a w mt" ${act(() => {
        const v = parseFloat($('#mt', c).value.replace(',', '.'));
        if(!(v > 0)) return toast('Indique un montant');
        o.cur = $('#cur', c).value;
        const d = { v, cur: o.cur, cat: o.cat, lib: $('#lib', c).value.trim(), at: Date.now() };
        d.eur = enEur(d);
        t.depenses.unshift(d); sauver(); ongletBudget(c, st, t); toast('Dépense ajoutée');
      })}>Ajouter</button></div>
    ${t.depenses.length ? `<div class="sec"><h2 style="font-size:18px">Historique</h2></div><div class="card" style="padding:4px 16px">${t.depenses.map((d, i) => `<div class="phr"><span style="font-size:22px">${(CATS_DEP.find(k => k[0] === d.cat) || CATS_DEP[5])[1]}</span><div class="flex1"><b style="font-size:15px">${esc(d.lib || (CATS_DEP.find(k => k[0] === d.cat) || CATS_DEP[5])[2])}</b><div class="fr">${new Date(d.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}${d.cur !== 'EUR' ? ' · ' + nb(enEur(d), 2) + ' €' : ''}</div></div><b>${nb(d.v, 2)} ${esc(d.cur)}</b><button aria-label="Supprimer cette dépense" ${act(() => { const [x] = t.depenses.splice(i, 1); sauver(); ongletBudget(c, st, t); toast('Dépense supprimée', () => { t.depenses.splice(i, 0, x); sauver(); ongletBudget(c, st, t); }); })}>✕</button></div>`).join('')}</div>` : ''}`;
}

/* ---------- Notes ---------- */
function ongletNotes(c, t){
  c.innerHTML = `<div class="mt2"></div><p class="mute small">Réservations, adresse de l'hôtel, numéro de vol, idées… tout reste sur ton téléphone.</p>
    <textarea class="inp mt" style="min-height:300px;resize:vertical;line-height:1.5" placeholder="Écris ici…" ${onIn(el => { t.notes = el.value; sauver(); })}>${esc(t.notes || '')}</textarea>`;
}

/* Le programme complet d'un voyage (toutes les étapes), en texte. */
function texteVoyage(t){
  const p = {}, c = document.createElement('div');
  try { ongletProgrammeVoyage(c, t, p, () => {}); } catch(e){}
  const E = etapesDe(t), sp = p.sp || [];
  if(!sp.some(s => s.prog && s.prog.length)) return null;
  if(E.length === 1) return texteProgramme(sp[0].prog || [], { name: E[0].dest.name }, sp[0].etape && sp[0].etape.debut);
  /* Un seul titre, puis chaque étape avec des jours qui se suivent (Sintra = jour 3). */
  let off = 0;
  const corps = sp.map((s, i) => {
    const lignes = texteProgramme(s.prog || [], { name: E[i].dest.name }, s.etape && s.etape.debut).split('\n').slice(1);
    const o = off; off += E[i].jours || (s.prog || []).length;
    return '📍 ' + E[i].dest.name.toUpperCase() + '\n' + lignes.join('\n').replace(/^Jour (\d+)/gm, (m, n) => 'Jour ' + (+n + o)).trim();
  });
  return '🧳 ' + E.map(e => e.dest.name).join(' + ') + ' — mon programme (Escale)\n\n' + corps.join('\n\n');
}
