/* Escale — l'affichage du Programme, jour par jour (maquette validée « tableau des départs »).
   - horaire(j, o) : la liste des moments d'une journée, avec EXACTEMENT les heures de l'ancien écran
     (fonction pure, testée dans Node) ;
   - rendre(prog, X) : le HTML (onglets des jours, carte du jour, ligne de temps, repas A/B, bandes arrivée/départ) ;
   - brancher(c, X) : le mouvement (apparitions, en-tête collant, jour J), une fois le HTML posé.
   Tous les textes viennent de Textes (règles) ou sont fixes : aucune IA.
   Aucun onclick / onerror dans le HTML (CSP) : les boutons passent par act() de base.js,
   les photos cassées sont retirées par un seul écouteur d'erreurs. */
'use strict';

const ProgrammeJour = (() => {
  const MOM = {
    matin: { ico: '☀️', lb: 'Matin', c: 'var(--pj-matin)' },
    midi: { ico: '🍽️', lb: 'Midi', c: 'var(--pj-midi)' },
    aprem: { ico: '🌤️', lb: 'Après-midi', c: 'var(--pj-aprem)' },
    soir: { ico: '🌙', lb: 'Soir', c: 'var(--pj-soir)' }
  };
  const JOURS_N = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const r5 = m => Math.round(m / 5) * 5;
  const nombre = x => typeof x === 'number' && isFinite(x);
  const h_ = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const maj = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
  const virgule = x => String(Math.round((x || 0) * 10) / 10).replace('.', ',');
  const lieux = n => n + ' lieu' + (n > 1 ? 'x' : '');
  const visites = j => (j && Array.isArray(j.matin) ? j.matin.concat(j.aprem || []) : []);
  const dureeDe = o => { try { return Plan.duree(o) || 0; } catch(e){ return 0; } };
  const photo = o => o && o.img && (typeof photoOk !== 'function' || photoOk(o.img)) ? o.img : null;

  /* ================================================================ l'horloge de la journée
     Reprise telle quelle de l'ancien Onglets.programme (clk, suite, hDej, reprise au quart d'heure, pause de 16 h, hDin).
     o.traj(a, b) → { min, e, gm, txt, alt } (Trajet.ville) ; o.finH : heure de départ du centre (jour du départ). */
  function horaire(j, o){
    o = o || {};
    const traj = o.traj || ((a, b) => { const km = distKm(a.lat, a.lon, b.lat, b.lon) * 1.3, m = Math.max(1, Math.round(km / 4.5 * 60)); return { e: '🚶', txt: m + ' min à pied', gm: 'walking', min: m, km }; });
    const items = [], tous = visites(j), trajets = [];
    const out = { items, tous, trajets, debut: null, fin: null };
    if(!j || !Array.isArray(j.matin)) return out;
    const aprem = j.aprem || [];
    const num = new Map(tous.map((v, i) => [v, i + 1]));
    let clk = (j.hDebut != null ? j.hDebut : 9.5) * 60;
    const aLatLon = x => x && x.lat != null && x.lon != null;
    const suite = (list, avant, mom) => list.forEach((v, i) => {
      const a = i ? list[i - 1] : avant;
      if(aLatLon(a) && v.lat != null){
        const w = traj(a, v);
        const entreVisites = num.has(a);
        items.push({ t: 'walk', w, de: a, vers: v, mom, entreVisites });
        if(entreVisites) trajets.push(w.min);
        clk += w.min;
      }
      items.push({ t: 'visit', v, h: clk, mom, n: num.get(v), grand: i === 0 });
      clk += dureeDe(v);
    });
    if(j.pdj !== undefined && j.matin.length) items.push({ t: 'pdj', h: clk - 45, pt: j.matin[0] });
    if(j.matin.length){ items.push({ t: 'mom', m: 'matin' }); suite(j.matin, null, 'matin'); }
    const ptMidi = j.ptMidi || j.matin[j.matin.length - 1] || aprem[0];
    if(j.avecDej !== false && (j.matin.length || aprem.length)){
      const hDej = j.matin.length ? Math.max(clk, 12 * 60) : Math.max(((j.hApres || 14.25) - 1.25) * 60, (j.hA || 12) * 60);
      const der = j.matin[j.matin.length - 1];
      if(j.dejChoisi && j.dej && j.dej.lat != null && !j.dej.conseil && j.matin.length && aLatLon(der)) items.push({ t: 'walk', w: traj(der, j.dej), de: der, vers: j.dej, mom: 'midi', repas: true });
      items.push({ t: 'meal', meal: 'dej', h: hDej, pt: ptMidi });
      clk = hDej + 75;
    }
    if(aprem.length){
      clk = j.matin.length && j.avecDej !== false ? Math.ceil(clk / 15) * 15 : Math.max(clk, (j.hApres || 14.25) * 60);
      let cut = aprem.length, t = clk;
      if(j.pause) for(let k = 0; k < aprem.length; k++){ t += dureeDe(aprem[k]) + 10; if(t >= 15.75 * 60){ cut = k + 1; break; } }
      const a1 = aprem.slice(0, cut), a2 = aprem.slice(cut), avantA = j.dejChoisi ? j.dej : j.matin[j.matin.length - 1] || null;
      items.push({ t: 'mom', m: 'aprem' });
      suite(a1, avantA, 'aprem');
      if(j.pause){ items.push({ t: 'pause', h: clk, o: j.pause }); clk += 30; }
      if(a2.length) suite(a2, a1[a1.length - 1], 'aprem');
    } else if(j.pause) items.push({ t: 'pause', h: Math.max(clk, 16 * 60), o: j.pause });
    const vis = items.filter(x => x.t === 'visit');
    if(vis.length){ out.debut = vis[0].h; const d = vis[vis.length - 1]; out.fin = d.h + dureeDe(d.v); }
    const finJour = clk;
    const sansSoir = (j.demi && j.demi.startsWith('depart')) || (j.demi === 'court' && !j.diner);
    if(!sansSoir){
      const hDin = Math.max(clk + 45, 19.5 * 60);
      if(vis.length && hDin - finJour >= 90) items.push({ t: 'free', de: finJour, a: hDin });
      items.push({ t: 'mom', m: 'soir' });
      items.push({ t: 'meal', meal: 'diner', h: hDin, pt: j.ptSoir || aprem[aprem.length - 1] || j.matin[j.matin.length - 1] });
      if(j.soir) items.push({ t: 'soir', h: hDin + 105, o: j.soir });
    } else if(nombre(o.finH) && vis.length && o.finH * 60 - finJour >= 60) items.push({ t: 'free', de: finJour, a: o.finH * 60, depart: true });
    /* La plus longue marche du jour (entre deux visites, 20 min et plus). */
    const max = Math.max(0, ...items.filter(x => x.t === 'walk' && x.entreVisites).map(x => x.w.min));
    items.forEach(x => { if(x.t === 'walk') x.max = x.entreVisites && x.w.min === max; });
    out.finJour = finJour;
    return out;
  }

  /* Idées de repas montrées : 15 min à pied au plus, 2 au plus ; « Autour de moi » s'il en manque. */
  function tickets(idees){
    const ids = (Array.isArray(idees) ? idees : []).filter(x => x && x.nom && (x.min == null || x.min <= 15)).slice(0, 2);
    return { ids, autour: ids.length < 2 };
  }

  /* Heure « maintenant » sur place (fuseau de la destination si connu), en minutes. */
  function maintenant(tz){
    const s = tz && typeof Plan !== 'undefined' && Plan.heureLocale ? Plan.heureLocale(tz) : '';
    const m = /^(\d{1,2}):(\d{2})/.exec(s || '');
    if(m) return +m[1] * 60 + +m[2];
    const d = new Date(); return d.getHours() * 60 + d.getMinutes();
  }
  /* La date du jour sur place (fuseau de la destination si connu, sinon celui du téléphone), à minuit. */
  function aujLa(tz){
    if(tz){
      try {
        const s = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: tz }).format(new Date());
        const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
        if(m) return new Date(+m[1], +m[2] - 1, +m[3]);
      } catch(e){}
    }
    const d = new Date(); d.setHours(0, 0, 0, 0); return d;
  }
  /* L'heure réelle, à la minute près (les horaires prévus, eux, restent arrondis au quart d'heure / 5 min). */
  const hmPile = m => nombre(m) ? Math.floor(m / 60) % 24 + ' h ' + String(Math.floor(m) % 60).padStart(2, '0') : '';
  const cleDate = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  /* L'index du jour en cours dans cette étape, ou -1 (avant ou après le voyage, ou pas de dates). */
  function indexAuj(X){
    if(!X || !X.debut || !Array.isArray(X.prog)) return -1;
    const e = joursDepuis(X.debut, aujLa(X.D && X.D.tz));
    return e >= 0 && e < X.prog.length ? e : -1;
  }
  /* Nombre de jours entre le début du voyage et la date donnée (arrondi : les changements d'heure ne comptent pas). */
  const joursDepuis = (debut, d) => Math.round((d - new Date(debut).setHours(0, 0, 0, 0)) / 864e5);
  /* Jour J : la visite en cours (dernière dont l'heure prévue est passée), tant que les visites ne sont pas finies. */
  function enCours(items, now){
    if(!Array.isArray(items) || !nombre(now)) return null;
    const vIdx = items.map((x, i) => x && x.t === 'visit' && nombre(x.h) ? i : -1).filter(i => i >= 0);
    if(!vIdx.length) return null;
    const ci = vIdx.filter(i => items[i].h <= now).pop();
    if(ci == null) return null;
    const d = items[vIdx[vIdx.length - 1]], fin = d.h + dureeDe(d.v);
    if(now >= fin) return null;
    const ni = vIdx.find(i => i > ci);
    /* Ce qui se passe vraiment entre deux visites : la visite est finie (fini), on déjeune (repas),
       et le prochain repas à annoncer (puis), « avant » la prochaine visite ou après. */
    const finCur = items[ci].h + dureeDe(items[ci].v), fini = now >= finCur;
    const entre = items.slice(ci + 1, ni == null ? items.length : ni).map((x, k) => [x, ci + 1 + k]);
    const rp = fini ? entre.find(([x]) => x.t === 'meal' && nombre(x.h) && x.h <= now && now < x.h + DUREE_REPAS[x.meal]) : null;
    const repas = rp ? rp[1] : null;
    /* Visite finie ET repas d'entre-deux terminé : on est en route vers la visite suivante. */
    const enRoute = fini && !rp && ni != null && entre.some(([x]) => x.t === 'meal' && nombre(x.h) && x.h + DUREE_REPAS[x.meal] <= now);
    let puis = null, puisAvant = false;
    for(let k = ci + 1; k < items.length; k++){
      const x = items[k];
      if(x.t !== 'meal' || k === repas || !nombre(x.h) || x.h + DUREE_REPAS[x.meal] <= now) continue;
      puis = k; puisAvant = ni != null && k < ni; break;
    }
    return { ci, ni, vIdx, fini, repas, puis, puisAvant, enRoute };
  }
  const DUREE_REPAS = { dej: 75, diner: 90 };
  /* Jour J hors visite (avant la 1re, après la dernière, jour sans visite) : où poser le trait « MAINTENANT »
     dans la frise (index de l'élément devant lequel il se place), ou -1 si on est hors de la journée. */
  function placeMaintenant(items, now){
    if(!Array.isArray(items) || !nombre(now)) return -1;
    const hs = items.map((x, i) => x && nombre(x.h) ? i : -1).filter(i => i >= 0);
    if(!hs.length) return -1;
    const prem = items[hs[0]].h, der = items[hs[hs.length - 1]];
    if(now < prem - 120 || now >= finTrait(der)) return -1;
    let k = hs.find(i => items[i].h > now);
    /* Pendant le dîner (ou la soirée) : le trait se met juste dessous. */
    if(k == null) return hs[hs.length - 1] + 1;
    /* Le trait se met avant la marche et l'intertitre qui mènent à cet élément. */
    while(k > 0 && /^(walk|mom)$/.test(items[k - 1].t)) k--;
    return k;
  }
  const finTrait = der => der.h + (der.t === 'meal' ? DUREE_REPAS[der.meal] : 60);
  /* Jour J : la journée prévue est finie (après le dîner ou la soirée). */
  function journeeFinie(items, now){
    if(!Array.isArray(items) || !nombre(now)) return false;
    const hs = items.filter(x => x && nombre(x.h));
    return hs.length > 0 && now >= finTrait(hs[hs.length - 1]);
  }
  /* Clé de l'état du jour J : on ne redessine que si elle change (pas à chaque minute). */
  function cleEtat(items, now){
    const ec = enCours(items, now);
    return ec ? [ec.ci, ec.ni, ec.fini ? 1 : 0, ec.repas, ec.puis, ec.enRoute ? 1 : 0].join(',') : 'l' + placeMaintenant(items, now) + (journeeFinie(items, now) ? 'f' : '');
  }

  /* ================================================================ morceaux de HTML */
  function heure(m){
    if(!nombre(m)) return '';
    m = r5(m); const h = Math.floor(m / 60) % 24, mm = m % 60;
    return `<div class="pj-hr"><b>${h}</b><i>h${mm ? String(mm).padStart(2, '0') : ''}</i></div>`;
  }
  /* Vignettes en 330 px, grandes cartes en 960 px (tailles standard de Wikimedia). */
  const img = (u, w = 330) => u ? `<img src="${h_(typeof taillePhoto === 'function' ? taillePhoto(u, w) : u)}" alt="" loading="lazy" decoding="async">` : '';

  function accroche(a){
    if(!a) return '';
    const m = Textes.marque(a);
    return `<span class="pj-acc">${m ? h_(m.avant) + '<strong>' + h_(m.fort) + '</strong>' + h_(m.apres) : h_(a)}</span>`;
  }
  /* (Dans un bouton : rien que des <span>, pour un HTML valide.) */
  function pastilles(cs){
    return cs.length ? `<span class="pj-cs">${cs.map(c => `<span${c.e === '⚠️' || c.e === '🔒' || c.e === '🚪' ? ' class="neg"' : ''}>${c.e} ${h_(c.t)}</span>`).join('')}</span>` : '';
  }

  /* Une visite : photo (150 px au plus), libellé précis, numéro comme sur la carte, nom, accroche, 2 pastilles. */
  function carteVisite(it, X, deja){
    const o = it.v, D = X.D;
    const base = (() => { try { return Plan.conseils(o, X.rangMax) || []; } catch(e){ return []; } })().slice();
    const jd = X.jourDate;
    if(jd && Plan.fermeLe(o.horaire).includes(jd.getDay())) base.unshift({ e: '🔒', t: 'Fermé le ' + JOURS_N[jd.getDay()] + ' : change de jour', neg: true });
    const r = Textes.visite(o, { nom: D.name, pays: D.country }, deja, { conseils: base, rangMax: X.rangMax });
    const nom = r.nom || o.nom || '', g = Textes.libelle(o, nom), u = photo(o);
    const num = it.n ? `<span class="pj-num" aria-label="Étape ${it.n}">${it.n}</span>` : '';
    const dd = r.duree ? `<span class="d">⏱️ ${h_(r.duree)}</span>` : '';
    const fond = `--c1:${g.c1};--c2:${g.c2}`;
    if(dureeDe(o) < 30){
      return `<button class="pj-vcard pj-mini tap" ${act(() => fichePlace(o, X.st))}><span class="pj-th" style="${fond}">${g.e}${img(u)}</span>
        <span class="pj-bd"><span class="pj-nom">${num}${h_(nom)}</span>${accroche(r.accroche)}<span class="pj-tags"><span>${g.e} ${h_(g.t)}</span>${dd}</span>${pastilles(r.conseils)}</span></button>`;
    }
    const haut = it.grand ? 150 : dureeDe(o) >= 45 ? 132 : 112;
    return `<button class="pj-vcard tap" ${act(() => fichePlace(o, X.st))}><span class="pj-ph" style="--ph:${haut}px;${fond}">${g.e}${img(u, 960)}<span class="pj-tag"><span>${g.e} ${h_(g.t)}</span>${dd}</span></span>
      <span class="pj-bd"><span class="pj-nom">${num}${h_(nom)}</span>${accroche(r.accroche)}${pastilles(r.conseils)}</span></button>`;
  }

  /* Une marche (ou un trajet en transports / en voiture) : « 15 min à pied » + transition + rond ↗. */
  function marche(it, X){
    const w = it.w || {}, a = it.de, b = it.vers;
    let mn, mot, suite = '', longue = false;
    if(w.gm === 'walking' || !w.gm){
      const t = Textes.marche(w.min, a, b, it.max);
      mn = t.min + ' min'; mot = t.mot; suite = t.suite; longue = t.longue;
      if(it.repas) suite = 'Vers ton déjeuner';
    } else {
      const m = /^(.*?)\s+(en .+)$/.exec(w.txt || '');
      mn = m ? m[1] : (w.txt || ''); mot = m ? m[2] : ''; suite = w.alt ? maj(w.alt) : '';
    }
    const ok = a && b && a.lat != null && b.lat != null;
    /* Itinéraire réel (marche ou lignes de transport), calculé par transport.js quand la ligne devient visible. */
    const tr = ok && w.gm !== 'driving' && typeof Transport !== 'undefined' ? Transport.attrs(a, b, { jour: X.jourDate, min: it.hDep, tz: X.D && X.D.tz, nom: b.nom ? Textes.nomAffiche(b.nom, X.D && X.D.name) : '', ouvert: it.trOuvert }) : '';
    return `<div class="pj-row pj-walk${longue ? ' long' : ''}"${tr} style="--c:${MOM[it.mom] ? MOM[it.mom].c : MOM.matin.c}"><div class="pj-rail"><span class="pj-pied"><span>${w.e || '🚶'}</span></span></div>
      <div class="pj-wk"><div class="pj-txt"><span class="pj-mn">${h_(mn)} <small>${h_(mot)}</small></span>${suite ? `<span class="pj-sx${longue ? ' lg' : ''}">${h_(suite)}</span>` : ''}</div>
      ${ok ? `<button class="pj-go" aria-label="Itinéraire" ${act(() => ouvrir(Trajet.maps(a, b, w.gm || 'walking')))}>↗</button>` : ''}</div></div>`;
  }

  /* ---------- Repas : tickets A/B empilés, choisis le jour même ---------- */
  const allerA = (r, D) => ouvrir(r && r.lat != null ? `https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${r.lat},${r.lon}` : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(((r && r.nom) || 'restaurant') + ' ' + D.name));
  /* Aujourd'hui : Google Maps part de la vraie position du téléphone (pas de point dans le lien).
     Un autre jour : autour de l'étape prévue. ICI est posé par jour() avant de dessiner. */
  let ICI = false;
  const autourDe = (pt, quoi, ici) => ouvrir(ici ? `https://www.google.com/maps/search/${encodeURIComponent(quoi || 'restaurants')}/`
    : `https://www.google.com/maps/search/${encodeURIComponent(quoi || 'restaurants')}/@${pt.lat},${pt.lon},17z`);
  const motAutour = ici => ici ? 'Autour de moi' : 'Autour de cette étape';
  function optAutour(pt, txt){
    if(!pt || pt.lat == null) return '';
    const ici = ICI;
    return `<button class="pj-opt auto" ${act(() => autourDe(pt, 'restaurants', ici))}><span class="ab">📍</span><span class="nm"><b>${motAutour(ici)}</b><span>${h_(txt || 'Les restaurants tout près, sur la carte')}</span></span></button>`;
  }
  function optResto(r, lettre, attrs, on){
    const t = Textes.resto(r);
    return `<button class="pj-opt${on ? ' on' : ''}" ${attrs}><span class="ab">${lettre}</span><span class="nm"><b>${h_(t.nom)}</b>${t.sous ? `<span>${h_(t.sous.replace(/ /g, ' ').replace(/ · /g, ' · '))}</span>` : ''}</span>${t.min != null ? `<span class="mi"><b>${t.min} min</b><small>à pied</small></span>` : ''}</button>`;
  }
  function repas(it, j, X, jourX){
    const meal = it.meal, soir = meal === 'diner', D = X.D, st = X.st, pt = it.pt;
    const k = (X.off + j.n) + '-' + meal;
    const choisi = !!j[meal + 'Choisi'], o = soir ? j.diner : j.dej;
    /* Idées du jour même ; à défaut (ancienne forme, Google), l'adresse proposée par le programme devient l'idée A. */
    const ideesL = !choisi && j.idees && j.idees[meal] ? j.idees[meal]
      : !choisi && o && o.nom && !o.libre && !o.conseil && !o.piquenique && !o.hotel ? [o] : null;
    /* Rien à choisir à l'avance : on change d'idée en touchant l'autre ticket A/B (choisirAB). */
    const ou = it.ici ? 'Près de ton hôtel, ou dans le centre si tu y flânes' : pt ? maj(Textes.pres(pt, D.name)) : '';
    const tete = `<div class="pj-mh"><h3>${soir ? 'Dîner' : 'Déjeuner'}</h3>${ou ? `<p>${h_(ou)}</p>` : ''}</div>`;
    let corps = '', choix = false, aller = '';
    if(ideesL){
      if(!ideesL.length && meal === 'dej' && st.zoneFini === false){
        corps = `<p class="pj-info">⏳ Recherche des petites adresses autour…</p><div class="pj-opts">${optAutour(pt, 'Trouver un restaurant dans le coin')}</div>`;
      } else if(!ideesL.length && meal === 'dej' && !st.zoneRate){
        const pq = Repas.piquenique(st, pt, X.derive.lieux);
        corps = `<p class="pj-info">🧺 <b>Pique-nique conseillé</b> : pas de restaurant à moins de 25 min à pied.${pq.achat ? ' 🛒 Courses chez ' + h_(pq.achat.nom) + '.' : ''}${pq.spot ? ' 🌳 Joli coin : ' + h_(pq.spot.nom) + '.' : ''}</p><div class="pj-opts">${optAutour(pt, 'Voir quand même les restaurants autour')}</div>`;
      } else {
        const T = tickets(ideesL), pris = X.store[k + '~ab'];
        const deja = T.ids.find(x => x.nom === pris);
        corps = `<div class="pj-opts">${T.ids.map((r, n) => optResto(r, 'AB'[n], `data-ab aria-pressed="${r === deja}" ${act(b => choisirAB(b, k, r.nom, X))}`, r === deja)).join('')}${T.autour ? optAutour(pt) : ''}</div>`;
        if(T.ids.length && !jourX.choixDit){ jourX.choixDit = true; corps += `<p class="pj-ft">${h_(Textes.CHOIX_SUR_PLACE)}</p>`; }
        choix = !!deja;
        if(T.ids.length) aller = `<button class="pj-btn pj-aller" ${act(() => { const n = X.store[k + '~ab']; allerA(T.ids.find(x => x.nom === n) || T.ids[0], D); })}>Y aller ↗</button>`;
      }
    } else if(o && o.libre){
      corps = `<p class="pj-info">🤷 <b>Tu verras sur place</b></p><div class="pj-opts">${optAutour(pt, 'Les adresses bien notées autour')}</div>`;
    } else if(o && o.conseil){
      corps = `<div class="pj-opts">${optResto({ nom: o.nom, raisons: ['📌 L\'adresse qu\'on t\'a conseillée'] }, '📌', act(() => ouvrir('https://www.google.com/maps/search/' + encodeURIComponent(o.nom) + '/@' + o.lat + ',' + o.lon + ',15z')), true)}</div>`;
    } else if(o && o.piquenique){
      corps = `<p class="pj-info">🧺 <b>${h_(o.nom || 'Pique-nique')}</b>${o.achat ? ' · 🛒 chez ' + h_(o.achat.nom) : ''}</p>`;
    } else if(o && o.hotel){
      corps = '<p class="pj-info">🏨 <b>À ton hôtel</b></p>';
    } else if(o){
      /* Adresse déjà choisie dans un voyage enregistré (ancienne forme) : en noir, touchable pour sa fiche. */
      corps = `<div class="pj-opts">${optResto(o, '✓', act(() => fichePlace(o, st)), true)}</div>`;
      aller = `<button class="pj-btn pj-aller" ${act(() => allerA(o, D))}>Y aller ↗</button>`; choix = true;
    } else if(it.ici){
      corps = `<div class="pj-opts">${optAutour(D.lat != null ? D : pt, 'Les restaurants près de ton hôtel')}</div>`;
    } else {
      corps = `<div class="pj-opts">${optAutour(pt, soir ? 'Trouver où dîner dans le coin' : 'Trouver un restaurant dans le coin')}</div>`;
    }
    return `<div class="pj-meal ${soir ? 'soir' : 'midi'}${choix ? ' chosen' : ''}">${tete}${corps}${aller}</div>`;
  }
  function choisirAB(b, k, nom, X){
    const m = b.closest('.pj-meal'); if(!m) return;
    const deja = b.classList.contains('on');
    m.querySelectorAll('.pj-opt[data-ab]').forEach(x => { const on = !deja && x === b; x.classList.toggle('on', on); x.classList.toggle('off', !deja && x !== b); x.setAttribute('aria-pressed', on); });
    m.classList.toggle('chosen', !deja);
    if(deja) delete X.store[k + '~ab']; else X.store[k + '~ab'] = nom;
    if(typeof sauver === 'function') sauver();
  }

  /* ---------- Arrivée, changement de ville, départ : bandes noires, les étapes s'additionnent ---------- */
  const sansBalises = s => String(s || '').replace(/<br>/g, ' · ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  function etapes(st){ return `<div class="pj-steps">${st.map((s, i) => `<div class="${s[2] || ''}" style="--i:${i}"><b>${h_(s[0])}</b><span>${h_(s[1])}</span></div>`).join('')}</div>`; }
  function bandeArrivee(X, sansVisite){
    const t = X.et.textes || {}, o = X.et.opts || {};
    if(o.transfert && t.transfert){
      const m = /<b>(.+?) → (.+?)<\/b><br>([^,<]+),/.exec(t.transfert), v = Textes.vol(t.transfert), note = (/\.<br>(.+)$/.exec(t.transfert) || [])[1];
      if(!m || !nombre(o.debutH)) return { h: 9.5 * 60, ico: '🧳', html: `<div class="pj-band"><p class="k">Changement de ville</p><p>${h_(sansBalises(t.transfert))}</p></div>` };
      const st = [['9 h 30', 'Départ de ' + sansBalises(m[1])]];
      if(v.trajet) st.push(['~' + Textes.duree(r5(v.trajet)), maj(sansBalises(m[3])), 't']);
      st.push([Textes.hm(o.debutH * 60), 'Arrivée à ' + sansBalises(m[2])]);
      return { h: 9.5 * 60, ico: '🧳', html: `<div class="pj-band"><p class="k">Changement de ville</p>${etapes(st)}${note ? `<p>${h_(sansBalises(note))}</p>` : ''}<p>${h_(Textes.arrivee(o.debutH, sansVisite))}</p></div>` };
    }
    if(!t.arrivee) return null;
    const a = Textes.vol(t.arrivee), centre = nombre(o.debutH) ? o.debutH * 60 : null;
    const mode = /<br>(\S+)\s+([^,<]+),\s*~/.exec(t.arrivee), modeT = mode ? mode[1] + ' ' + maj(sansBalises(mode[2])) : 'Navette, bus ou train';
    const st = [];
    if(a.h != null) st.push([Textes.hm(a.h), 'Atterrissage']);
    if(a.h != null && centre != null && a.trajet != null){ const s = r5(centre - a.h - a.trajet); if(s > 0) st.push(['~' + Textes.duree(s), 'Sortie, bagages']); }
    if(a.trajet != null) st.push(['~' + Textes.duree(r5(a.trajet)), modeT, 't']);
    if(centre != null) st.push([Textes.hm(centre), a.h != null ? 'Dans le centre' : 'Dans le centre (estimé)']);
    const k = a.aeroport && a.aeroport !== X.D.name ? 'Arrivée · aéroport de ' + a.aeroport : 'Arrivée';
    return { h: a.h != null ? a.h : centre, ico: '✈️', html: `<div class="pj-band"><p class="k">${h_(k)}</p>${etapes(st)}${a.h == null ? '<p class="pj-band-n">Heure estimée : choisis ton vol pour un programme précis.</p>' : ''}<p>${h_(Textes.arrivee(o.debutH, sansVisite))}</p></div>` };
  }
  function bandeDepart(X, finVis){
    const t = X.et.textes || {}, o = X.et.opts || {};
    if(!t.depart || !nombre(o.finH)) return null;
    const d = Textes.vol(t.depart), q = o.finH * 60;
    const mode = /:\s*(\S+)\s+([^~<]+?)\s*~/.exec(t.depart), modeT = mode ? mode[1] + ' ' + maj(sansBalises(mode[2])) : 'Navette, bus ou train';
    const st = [[Textes.hm(q), 'Quitte le centre']];
    if(d.trajet != null) st.push(['~' + Textes.duree(r5(d.trajet)), modeT, 't']);
    if(d.h != null && d.trajet != null){ const aer = r5(d.h - q - d.trajet); if(aer > 0) st.push(['~' + Textes.duree(aer), 'À l\'aéroport']); }
    if(d.h != null) st.push([Textes.hm(d.h), 'Décollage']);
    const msg = Textes.depart(o.finH, nombre(finVis) ? finVis : null), diner = Textes.dinerVoyage(d.h);
    return { h: q, ico: '🧳', html: `<div class="pj-band"><p class="k">Retour</p>${etapes(st)}${d.h == null ? '<p class="pj-band-n">Heure estimée : choisis ton vol pour un programme précis.</p>' : ''}${msg && nombre(finVis) ? `<p>${h_(msg)}</p>` : ''}${diner ? `<p>🌙 ${h_(diner)}</p>` : ''}</div>` };
  }
  const rangBande = b => b ? `<div class="pj-row pj-plane" style="--c:var(--ink)"><div class="pj-rail">${heure(b.h)}<span class="pj-node">${b.ico}</span></div><div>${b.html}</div></div>` : '';

  /* ---------- Une ligne de la frise ---------- */
  function ligne(it, j, X, jourX){
    const m = MOM[it.mom || (it.meal === 'diner' ? 'soir' : 'midi')] || MOM.matin;
    switch(it.t){
      case 'mom': { const M = MOM[it.m]; return `<div class="pj-mom" data-pjmom="${it.m}" style="--c:${M.c}"><span class="ico">${M.ico}</span><span class="lb">${M.lb}</span></div>`; }
      case 'visit': return `<div class="pj-row pj-visit${it.cur ? ' cur' : ''}" data-pjk="v${h_(it.n || (it.v && it.v.nom) || '')}" style="--c:${m.c}"><div class="pj-rail">${heure(it.h)}<span class="pj-node"></span></div><div>${carteVisite(it, X, jourX.deja)}</div></div>`;
      case 'walk': return marche(it, X);
      case 'meal': return `<div class="pj-row pj-meal-r" data-pjk="m${it.meal}"${it.meal === 'dej' ? ' data-pjmom="midi"' : ''} style="--c:${it.meal === 'diner' ? MOM.soir.c : MOM.midi.c}"><div class="pj-rail">${heure(it.h)}<span class="pj-node"><em>${it.meal === 'diner' ? '🌙' : '🍽️'}</em></span></div><div>${repas(it, j, X, jourX)}</div></div>`;
      case 'pdj': case 'pause': case 'soir': return petitRepas(it, j, X);
      case 'free': {
        const T = Textes.tempsLibre(it.de, it.a, X.prog, X.D.name);
        return `<div class="pj-row pj-gap"><div class="pj-rail">${heure(it.de)}</div><div><div class="pj-free"><div class="fh"><b>${it.depart ? 'Temps libre' : h_(T.titre)}</b><span>${h_([T.duree, T.jusque].filter(Boolean).join(' · '))}</span></div>${T.idee && !it.depart ? `<p>${h_(T.idee)}</p>` : ''}</div></div></div>`;
      }
      case 'band': return rangBande(it.b);
      case 'vide': return jourVideHtml(it, j, X);
      case 'nowline': return `<div class="pj-row pj-nowline"><div class="pj-rail"></div><div class="pj-now-l"><b data-pjnow>MAINTENANT · ${hmPile(it.h)}</b>${it.reset && decal(X) ? `<button class="pj-decal-r tap" ${act(() => decaler(X, 0))}>↺ ${h_(txtDecal(decal(X)))}</button>` : ''}</div></div>`;
    }
    return '';
  }
  /* Petit-déjeuner, pause café, soirée : une petite ligne. */
  function petitRepas(it, j, X){
    if(it.t === 'pdj'){
      /* Rien à choisir à l'avance : une adresse connue s'ouvre sur sa fiche, sinon les cafés autour. */
      const o = j.pdj, nom = !o ? 'Un café dans le coin' : o.hotel ? 'À ton hôtel' : o.nom;
      const pt = o && !o.hotel && o.lat != null ? o : it.pt;
      const tx = `<span class="e">☕</span><span class="tx"><small>Petit-déjeuner</small><b>${h_(nom)}</b></span>`;
      const corps = o && o.hotel ? `<div class="pj-sm">${tx}</div>`
        : o && o.nom ? `<button class="pj-sm tap" ${act(() => fichePlace(o, X.st))}>${tx}</button>`
        : pt && pt.lat != null ? `<button class="pj-sm tap" ${act(((ici) => () => autourDe(pt, 'café', ici))(ICI))}>${tx}</button>` : `<div class="pj-sm">${tx}</div>`;
      return `<div class="pj-row pj-small" style="--c:var(--pj-matin)"><div class="pj-rail">${heure(it.h)}<span class="pj-node"></span></div>${corps}</div>`;
    }
    const o = it.o || {}, pause = it.t === 'pause';
    return `<div class="pj-row pj-small" style="--c:${pause ? 'var(--pj-aprem)' : 'var(--pj-soir)'}"><div class="pj-rail">${heure(it.h)}<span class="pj-node"></span></div><button class="pj-sm tap" ${act(() => fichePlace(o, X.st))}><span class="e">${pause ? '☕' : '🎶'}</span><span class="tx"><small>${pause ? 'Pause café' : 'Soirée'}</small><b>${h_(o.nom)}</b></span></button></div>`;
  }
  /* Journée d'arrivée ou de départ sans visite : jamais une page blanche. */
  function jourVideHtml(it, j, X){
    const V = it.v;
    if(it.depart){
      return `<div class="pj-row pj-gap"><div class="pj-rail">${heure(9.5 * 60)}</div><div><div class="pj-free big"><div class="fh"><b>${h_(V.titre)}</b><span>${h_(V.jusque)}</span></div>
        ${V.dernierRegard ? `<div class="li"><i>👋</i><div><b>${h_(V.dernierRegard)}</b><small>avant de filer</small></div></div>` : ''}
        ${V.midi ? `<div class="li"><i>🍽️</i><div><b>${h_(V.midi)}</b></div></div>` : ''}
        ${optAutourBtn(X.D)}</div></div></div>`;
    }
    return `<div class="pj-row pj-gap"><div class="pj-rail">${heure(it.de)}</div><div><div class="pj-free big"><div class="fh"><b>${h_(V.titre)}</b><span>${h_(V.jusque)}</span></div>
      ${V.midi ? `<div class="li"><i>🍽️</i><div><b>${h_(V.midi)}</b></div></div>` : ''}
      ${V.balade ? `<div class="li"><i>🌇</i><div><b>${h_(V.balade)}</b><small>pour la fin de journée</small></div></div>` : ''}
      ${optAutourBtn(X.D)}</div></div></div>`;
  }
  const optAutourBtn = D => { if(!D || D.lat == null) return ''; const ici = ICI; return `<button class="pj-btn" ${act(() => autourDe(D, 'restaurants', ici))}>📍 ${ici ? 'Autour de moi' : 'Restaurants du centre'}</button>`; };

  /* ---------- La carte du jour (une seule fois en haut) ---------- */
  function couverture(j, i, X, J){
    const D = X.D, vis = J.tous, fotos = vis.map(photo).filter(Boolean).slice(0, 3);
    const type = Textes.typeJour(j)[0], titre = X.titres[i] || j.titre || '';
    const date = X.jourDate ? jourFr(X.jourDate) : '';
    const w = j.pluie ? Plan.meteo(j.pluie.code) : null;
    const o = (X.et && X.et.opts) || {};
    let stats;
    if(vis.length){
      const ry = Textes.rythme(j, J.trajets);
      stats = `<span class="pj-stat"><b>${vis.length}</b> ${vis.length > 1 ? 'lieux' : 'lieu'}</span>${j.km >= 0.1 ? `<span class="pj-stat"><b>${virgule(j.km)}</b> km</span>` : ''}${nombre(J.debut) ? `<span class="pj-stat"><b>${Textes.hm(J.debut)}</b> → ${Textes.hm(J.fin)}</span>` : ''}<span class="pj-stat ry">${ry.e} ${h_(ry.t)}</span>`;
    } else if(j.excursion){
      stats = '';
    } else if(/^(arrivee|soir|nuit)$/.test(j.demi || '') && nombre(o.debutH)){
      const libres = r5(19.5 * 60) - r5(o.debutH * 60);
      stats = `<span class="pj-stat">au centre <b>${Textes.hm(o.debutH * 60)}</b></span>${libres > 0 ? `<span class="pj-stat"><b>${Textes.duree(libres)}</b> libres</span>` : ''}`;
    } else if(/^depart|^court$/.test(j.demi || '') && nombre(o.finH)){
      stats = `<span class="pj-stat">départ du centre <b>${Textes.hm(o.finH * 60)}</b></span>`;
    } else stats = '';
    if(w) stats += `<span class="pj-stat">${w[1]} <b>${Math.round(j.pluie.tx)}°</b>${j.pluie.pp != null ? ' 💧' + j.pluie.pp + ' %' : ''}</span>`;
    const c = vis.length >= 2 ? Textes.clou(j, { nom: D.name, pays: D.country }) : null;
    const maps = vis.length > 1 ? `https://www.google.com/maps/dir/?api=1&travelmode=${X.voiture ? 'driving' : 'walking'}&origin=${vis[0].lat},${vis[0].lon}&destination=${vis[vis.length - 1].lat},${vis[vis.length - 1].lon}&waypoints=${vis.slice(1, -1).slice(0, 8).map(o2 => o2.lat + ',' + o2.lon).join('|')}` : null;
    const idPc = 'pjpc' + X.off + '_' + i;
    const pluvieux = j.pluie && j.pluie.pp >= 50;
    const planB = (j.planB || []).length ? `<p class="pj-planb">☔ <b>${pluvieux ? 'Pluie probable : plan B au sec' : 'S\'il pleut'}</b> : ${(j.planB || []).map(x => h_(Textes.nomAffiche(x.nom, D.name))).join(', ')}.</p>` : '';
    return `<section class="pj-cover${fotos.length ? ' has-p' : ''}" data-pjcover>${fotos.length ? `<div class="pj-polas">${fotos.map(u => `<span class="pj-pola">${img(u)}</span>`).join('')}</div>` : ''}
      <p class="k">${X.estAuj ? '<span class="pj-auj">Aujourd\'hui</span>' : ''}${h_(type)}${date ? ' · ' + h_(date) : ''}</p><h2>${h_(titre)}</h2>
      ${stats ? `<div class="pj-stats">${stats}</div>` : ''}
      ${c ? `<p class="pj-clou"><span class="st">★</span><span>Le clou du jour : <b>${h_(Textes.nomAffiche(c.nom, D.name))}</b></span></p>` : ''}
      ${vis.length > 1 ? `<div class="pj-cbtns"><button class="pj-btn" ${act(b => parcoursJour(document.getElementById(idPc), vis, X.voiture, b))}>🗺️ Carte du jour</button>${maps ? `<button class="pj-btn s" aria-label="Suivre dans Google Maps" ${act(() => ouvrir(maps))}>Maps ↗</button>` : ''}</div><div class="parcours" id="${idPc}" hidden></div>` : ''}
      ${planB}</section>`;
  }

  /* ---------- Jour J : « Maintenant / Ensuite » (horaire PRÉVU, jamais une certitude) ---------- */
  function carteMaintenant(its, ec, now, X){
    const D = X.D, cur = its[ec.ci], nxt = ec.ni != null ? its[ec.ni] : null;
    const wk = marcheVers(its, ec);
    const meal = ec.puis != null ? its[ec.puis] : null, mange = ec.repas != null ? its[ec.repas] : null;
    const nomCur = Textes.nomAffiche(cur.v.nom, D.name);
    /* Retard ou avance déclaré : les heures de la carte suivent le programme décalé. */
    const dv = decal(X), hm = m => Textes.hm(m + dv);
    const finCur = cur.h + dureeDe(cur.v);
    const idees = m => { const T = tickets(((X.jour && X.jour.idees) || {})[m.meal]), mins = T.ids.map(x => x.min).filter(nombre);
      return mins.length ? `${mins.length} idée${mins.length > 1 ? 's' : ''} à ${Math.min(...mins) === Math.max(...mins) ? mins[0] : Math.min(...mins) + '–' + Math.max(...mins)} min` : ''; };
    /* Ce qu'on fait maintenant : la visite, le repas, ou la route vers la suite (visite finie). */
    let titre = nomCur, sous = `jusqu'à ~${hm(finCur)}`;
    if(mange){
      const id = idees(mange);
      titre = mange.meal === 'dej' ? '🍽️ Déjeuner' : '🌙 Dîner';
      sous = (nxt ? `jusqu'à ~${hm(nxt.h - (wk ? wk.w.min : 0))}` : 'près de ' + nomCur) + (id ? ' · ' + id : '');
    } else if(ec.enRoute && nxt){
      titre = '🚶 En route · ' + Textes.nomAffiche(nxt.v.nom, D.name);
      sous = `départ conseillé ~${hm(nxt.h - (wk ? wk.w.min : 0))}`;
    } else if(ec.fini) sous = `fini vers ~${hm(finCur)}`;
    let ens = '', go = '';
    if(nxt){
      const nN = Textes.nomAffiche(nxt.v.nom, D.name), g = Textes.libelle(nxt.v, nN), rN = Textes.visite(nxt.v, { nom: D.name, pays: D.country }, new Set(), { conseils: [] });
      ens = `<div class="pj-sep"></div><div class="pj-nx"><span class="pj-th" style="--c1:${g.c1};--c2:${g.c2}">${g.e}${img(photo(nxt.v))}</span><div><small>Ensuite · ~${hm(nxt.h)}</small><b>${h_(nN)}</b>${rN.accroche ? `<span>${h_(rN.accroche)}</span>` : ''}</div></div>`;
      const a = wk ? wk.de : cur.v, b = nxt.v;
      /* « Y aller » part de là où est la personne (Maps sans point de départ : le calcul se fait dans Maps,
         la position ne sort pas de l'appli). Pas de minutes ici : la durée exacte est dans la frise (trajet calculé)
         et dans Maps (depuis là où l'on est) ; deux chiffres différents prêteraient à confusion. */
      const gm = (wk && wk.w.gm) || 'walking', T = typeof Transport !== 'undefined';
      const deN = wk && wk.de && wk.de.nom ? Textes.nomAffiche(wk.de.nom, D.name) : '';
      if(a && b && a.lat != null && b.lat != null) go = `<button class="pj-go-big" ${act(() => ouvrir(T && gm !== 'driving' ? Transport.lienMaps(null, b, gm) : Trajet.maps(a, b, gm)))}><b>Y aller ↗</b>${wk && deN ? `<span><small>${h_((wk.w.gm === 'driving' ? 'en voiture' : wk.w.gm && wk.w.gm !== 'walking' ? 'en transports' : 'à pied'))}</small><small>depuis ${h_(deN)}</small></span>` : ''}</button>`;
    }
    let puis = '';
    if(meal){
      const id = idees(meal);
      puis = `<p class="pj-puis">${ec.puisAvant ? 'Avant ça :' : 'Puis'} ${meal.meal === 'dej' ? '🍽️' : '🌙'} <b>${meal.meal === 'dej' ? 'déjeuner' : 'dîner'} ~${hm(meal.h)}</b>${id ? ' · ' + id : ''}</p>`;
    }
    /* L'heure réelle (jamais dite « prévue ») ; « heure de Rome » si le téléphone n'est pas à l'heure du lieu. */
    const reel = nombre(X.nowReel) ? X.nowReel : now, tz = heureDuLieu(X);
    return `<section class="pj-now${X.calme ? ' calme' : ''}" data-pjcover><p class="k"><span class="dot"></span>Maintenant<em><span data-pjnowh>${hmPile(reel)}</span>${tz ? ` <small>${h_(tz)}</small>` : ''}</em></p>
      <h2>${h_(titre)}</h2><p class="sub">${h_(ec.enRoute || mange || ec.fini ? sous : 'prévu ' + sous)}</p>${ens}${go}${puis}${boutonsDecal(X)}</section>`;
  }
  /* « heure de Rome » quand l'heure du lieu n'est pas celle du téléphone, sinon rien. */
  function heureDuLieu(X){
    const tz = X.D && X.D.tz; if(!tz) return '';
    const d = new Date(), tel = d.getHours() * 60 + d.getMinutes();
    return Math.abs(maintenant(tz) - tel) % 1440 >= 1 ? 'heure de ' + (X.D.name || 'là-bas') : '';
  }
  /* ---------- En avance / en retard : un décalage en minutes, gardé sur le téléphone, remis à zéro chaque jour ---------- */
  const cleDecal = X => 'decal~' + X.off + '~' + cleDate(aujLa(X.D && X.D.tz));
  const decal = X => { const v = X && X.store ? +X.store[cleDecal(X)] : 0; return nombre(v) ? v : 0; };
  /* L'heure qui fait avancer le programme : l'horloge du lieu, moins le retard déclaré. */
  const nowJ = X => maintenant(X.D && X.D.tz) - decal(X);
  function decaler(X, m){
    if(!X.store) return;
    const k = cleDecal(X), v = m === 0 ? 0 : Math.max(-120, Math.min(180, decal(X) + m));
    Object.keys(X.store).forEach(x => { if(x.startsWith('decal~' + X.off + '~') && x !== k) delete X.store[x]; });
    if(v) X.store[k] = v; else delete X.store[k];
    if(typeof sauver === 'function') sauver();
    if(typeof X.__pjMaj === 'function') X.__pjMaj();
  }
  const txtDecal = v => Textes.duree(Math.abs(v)) + (v > 0 ? ' de retard' : ' d\'avance');
  function boutonsDecal(X){
    if(!X.store) return '';
    const v = decal(X);
    return `<div class="pj-decal"><button class="tap" ${act(() => decaler(X, 15))}>⏳ J'y suis encore · +15 min</button><button class="tap" ${act(() => decaler(X, -15))}>⏩ En avance</button></div>${v ? `<p class="pj-decal-n">Programme décalé : ${h_(txtDecal(v))} <button class="tap" ${act(() => decaler(X, 0))}>↺ Remettre à l'heure</button></p>` : ''}`;
  }
  /* La marche qui mène à la prochaine visite (la dernière avant elle : pas celle vers le restaurant). */
  function marcheVers(its, ec){
    if(!ec || ec.ni == null) return null;
    return its.slice(ec.ci, ec.ni).filter(x => x.t === 'walk' && !x.repas).pop() || null;
  }

  /* ================================================================ une journée complète */
  function moments(j, i, X){
    const J = horaire(j, { traj: (a, b) => Trajet.ville(a, b, X.voiture), finH: X.et && i === X.prog.length - 1 && X.et.opts ? X.et.opts.finH : null });
    const its = J.items.slice();
    const premier = i === 0 && X.et, dernier = i === X.prog.length - 1 && X.et;
    const sansVisite = !J.tous.length;
    /* Bandes d'arrivée / changement de ville et de départ. */
    if(premier){ const b = bandeArrivee(X, sansVisite); if(b) its.unshift({ t: 'band', b }); }
    if(j.libre && j.demi){
      const opts = (X.et && X.et.opts) || {}, V = Textes.jourVide(j, X.prog, X.D.name, { debutH: nombre(opts.debutH) ? opts.debutH : j.hA, finH: nombre(opts.finH) ? opts.finH : j.hD });
      if(j.demi.startsWith('depart') || j.demi === 'court') its.push({ t: 'vide', v: V, depart: true });
      else {
        const deb = nombre(opts.debutH) ? opts.debutH : nombre(j.hA) ? j.hA : null;
        if(deb == null || deb < 18) its.push({ t: 'vide', v: V, de: deb != null ? deb * 60 : null });
        its.push({ t: 'mom', m: 'soir' });
        its.push({ t: 'meal', meal: 'diner', h: 19.5 * 60, pt: X.D.lat != null ? { lat: X.D.lat, lon: X.D.lon, nom: X.D.name } : null, ici: true });
        its.push({ t: 'demain' });
      }
    }
    if(dernier){ const b = bandeDepart(X, J.fin); if(b) its.push({ t: 'band', b, dep: true }); }
    return { J, its };
  }
  function demain(i, X){
    const j = X.prog[i + 1]; if(!j) return '';
    const V = visites(j); if(!V.length) return '';
    const f = V.map(photo).filter(Boolean).slice(0, 3);
    return `<div class="pj-demain">${f.length ? `<div class="rd">${f.map(u => `<i>${img(u)}</i>`).join('')}</div>` : ''}<div><small>Demain</small><b>${h_(X.titres[i + 1] || '')}</b><span>${lieux(V.length)}${j.km >= 0.1 ? ' · ' + virgule(j.km) + ' km à pied' : ''}</span></div></div>`;
  }
  function finDeJournee(i, X){
    const j = X.prog[i + 1];
    let suite = 'Bonne nuit !';
    if(j){
      const t = X.titres[i + 1] || j.titre || '';
      let dep = null;
      try { dep = horaire(j, { traj: (a, b) => Trajet.ville(a, b, X.voiture) }).debut; } catch(e){}
      suite = 'Demain : ' + t + (nombre(dep) ? ', départ ~' + Textes.hm(dep) : '');
    }
    return `<p class="pj-passe pj-finj"><i>🌙</i><span>Journée finie · ${h_(suite)}</span></p>`;
  }
  function excursion(j, X){
    const ex = j.excursion, D = X.D, u = photo(ex);
    let tr = '';
    if(ex.lat != null && D.lat != null){
      const t = Trajet.entre(D, ex, X.voiture);
      tr = `<div class="pj-row pj-walk" style="--c:var(--pj-matin)"><div class="pj-rail"><span class="pj-pied"><span>${t.e}</span></span></div><div class="pj-wk"><div class="pj-txt"><span class="pj-mn">~${h_(dureeTxt(t.min))} <small>${h_(t.mode.toLowerCase())}</small></span><span class="pj-sx">Aller, autant au retour</span>${t.note ? `<span class="pj-sx">🚗 ${h_(t.note)}</span>` : ''}</div><button class="pj-go" aria-label="Itinéraire" ${act(() => ouvrir(Trajet.maps(D, ex, t.gm)))}>↗</button></div></div>`;
    }
    /* Phrases entières seulement (jamais coupées par « … »), sinon une phrase fixe. */
    const txt = Textes.extrait(ex.texte, 200, { nom: D.name, pays: D.country }) || 'Une journée pour découvrir ' + ex.nom + '.';
    return `${tr}<div class="pj-row pj-visit" style="--c:var(--pj-matin)"><div class="pj-rail"><span class="pj-node"></span></div><div><button class="pj-vcard tap" ${act(() => voirExcursion(ex, D))}><span class="pj-ph" style="--ph:150px;--c1:#A8E3CF;--c2:#0B7A60">🧭${img(u, 960)}<span class="pj-tag"><span>🧭 Excursion</span></span></span><span class="pj-bd"><span class="pj-nom">${h_(ex.nom)}</span><span class="pj-acc">${h_(txt)}</span><span class="pj-lien">Découvrir ${h_(ex.nom)} →</span></span></button></div></div>`;
  }
  function libre(j, X){
    const id = Textes.ideeLibre(X.prog), l = id.mer || id.vue;
    return `<div class="pj-row pj-gap"><div class="pj-rail"></div><div><div class="pj-free big"><div class="fh"><b>Journée libre</b></div><p>Pas de programme : refais ton coin préféré, flâne, ou repose-toi.</p>${l ? `<div class="li"><i>${l === id.mer ? '🌊' : '🌅'}</i><div><b>Une idée : retourner ${h_(Textes.a(Textes.nomAffiche(l.nom, X.D.name)))}</b><small>${l === id.mer ? 'côté mer' : 'pour la vue'}</small></div></div>` : ''}</div></div></div>`;
  }

  /* Le HTML d'un jour. X.jourDate, X.estAuj, X.jour sont posés ici. now : minutes (jour J) ou null. */
  function jour(j, i, X, now){
    X.jour = j; X.jourDate = X.debut ? plusJ(X.debut, i) : null;
    X.estAuj = !!X.jourDate && i === indexAuj(X);
    ICI = X.estAuj;
    /* now : l'heure qui fait avancer le programme (décalage compris) ; nowReel : l'heure affichée. */
    X.nowReel = X.estAuj && now != null ? maintenant(X.D && X.D.tz) : null;
    const jourX = { deja: new Set(), choixDit: false };
    const n = X.off + j.n, titre = X.titres[i] || j.titre || '';
    let h = '';
    if(j.excursion){
      h += collant(n, Textes.typeJour(j)[0], titre, '');
      h += couverture(j, i, X, { tous: [], trajets: [] }) + '<div class="pj-tl">' + excursion(j, X);
      if(i === X.prog.length - 1 && X.et){ const b = bandeDepart(X, null); if(b) h += rangBande(b); }
      return h + '</div>';
    }
    if(j.libre && !j.demi){
      h += collant(n, Textes.typeJour(j)[0], titre, '');
      return h + couverture(j, i, X, { tous: [], trajets: [] }) + '<div class="pj-tl">' + libre(j, X) + '</div>';
    }
    const { J, its } = moments(j, i, X);
    const ec = X.estAuj && now != null ? enCours(its, now) : null;
    let liste = its;
    /* Heure de départ prévue de chaque trajet (pour demander les horaires de ce moment-là). */
    its.forEach((x, k) => { if(x.t === 'walk'){ const s = its.slice(k + 1).find(y => nombre(y.h)); x.hDep = s && x.w ? s.h - (x.w.min || 0) : null; } });
    if(ec){
      const cur = its[ec.ci], nxt = ec.ni != null ? its[ec.ni] : null, wk = marcheVers(its, ec);
      if(wk) wk.trOuvert = true;
      h += collant(n, nxt ? 'Ensuite · ~' + Textes.hm(nxt.h) : 'Maintenant', nxt ? Textes.nomAffiche(nxt.v.nom, X.D.name) : Textes.nomAffiche(cur.v.nom, X.D.name),
        nxt && wk && wk.de && wk.de.lat != null ? `<button class="pj-sgo" ${act(() => ouvrir(typeof Transport !== 'undefined' && (wk.w.gm || 'walking') !== 'driving' ? Transport.lienMaps(null, nxt.v, wk.w.gm || 'walking') : Trajet.maps(wk.de, nxt.v, wk.w.gm || 'walking')))}>Y aller ↗</button>` : '');
      h += carteMaintenant(its, ec, now, X);
      const avant = its.slice(0, ec.ci).filter(x => x.t === 'visit');
      if(avant.length) h += `<p class="pj-passe"><i>✓</i><span>${avant.every(x => x.mom === 'matin') ? 'Ce matin' : 'Déjà vu'} : ${h_(avant.map(x => Textes.nomAffiche(x.v.nom, X.D.name)).join(', '))}</span></p>`;
      /* La frise reprend à la visite en cours (ce qui est passé tient dans « Ce matin : … »). */
      /* Le trait « MAINTENANT » : avant la visite en cours ; après elle si elle est finie ; devant le repas si on mange. */
      /* En route après le repas : le trait se met après le repas, devant la marche vers la visite suivante. */
      const reste = its.slice(ec.ci);
      let pos = ec.repas != null ? ec.repas - ec.ci : ec.fini ? 1 : 0;
      if(ec.enRoute){ pos = ec.ni - ec.ci; while(pos > 1 && /^(walk|mom)$/.test(reste[pos - 1].t) && !reste[pos - 1].repas) pos--; }
      liste = reste.slice(0, pos).concat([{ t: 'nowline', h: X.nowReel }], reste.slice(pos));
      if(!ec.fini) cur.cur = true;
    } else {
      h += collant(n, Textes.typeJour(j)[0], titre, '<span class="pj-pill" data-pjpill>☀️ Matin</span>');
      /* Jour J, journée finie : un repère pour la suite (demain), au lieu d'une frise muette. */
      if(X.estAuj && now != null && journeeFinie(its, now)) h += finDeJournee(i, X);
      h += couverture(j, i, X, J);
      /* Jour J avant la 1re visite ou après la dernière : juste le trait « MAINTENANT » à sa place. */
      const k = X.estAuj && now != null ? placeMaintenant(its, now) : -1;
      /* (Sans carte « Maintenant », le retour à l'heure se fait sur le trait.) */
      if(k >= 0) liste = its.slice(0, k).concat([{ t: 'nowline', h: X.nowReel, reset: true }], its.slice(k));
    }
    h += '<div class="pj-tl">';
    for(const it of liste) h += it.t === 'demain' ? '' : ligne(it, j, X, jourX);
    h += '</div>';
    if(liste.some(x => x.t === 'demain')) h += demain(i, X);
    const fin = liste.some(x => x.dep) ? 'Bon retour !' : J.tous.length && j.km >= 0.1 ? `<b>${virgule(j.km)} km</b> dans les jambes aujourd'hui` : 'Fin du jour ' + n;
    h += `<div class="pj-endday"><span class="dot"></span><p>${fin}</p></div>`;
    return h;
  }
  function collant(n, sous, titre, droite){
    return `<div class="pj-stick" data-pjstick><div class="in"><span class="n">J${n}</span><span class="tt"><small>${h_(sous)}</small><b>${h_(titre)}</b></span>${droite}</div></div>`;
  }

  /* Onglets des jours : un toucher montre le jour, sans tout redessiner. */
  function onglets(X, sel){
    if(X.prog.length < 2) return '';
    return `<div class="pj-days${X.prog.length <= 4 ? ' fit' : ''}" role="tablist" aria-label="Jours">${X.prog.map((j, i) => {
      const V = visites(j), t = Textes.typeJour(j)[1];
      const pts = V.length ? V.slice(0, 9).map(v => `<i class="${(j.matin || []).includes(v) ? 'm' : 'a'}"></i>`).join('') : '<i class="e"></i><i class="e"></i><i class="e"></i>';
      return `<button class="pj-dtab${i === sel ? ' on' : ''}" role="tab" aria-selected="${i === sel}" data-pjd="${i}" ${act(b => montrerJour(b, i, X))}><span class="t">Jour ${X.off + j.n}</span><span class="s"><span class="ty">${h_(t)} · </span>${V.length ? lieux(V.length) : j.excursion ? 'excursion' : 'libre'}</span><span class="pts">${pts}</span></button>`;
    }).join('')}</div>`;
  }
  function montrerJour(b, i, X){
    const racine = b.closest('[data-pjprog]'); if(!racine) return;
    X.p.jourSel = i; X.p.jourSelLe = cleDate(aujLa(X.D.tz));
    racine.querySelectorAll('.pj-dtab').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
    racine.querySelectorAll('[data-pjjour]').forEach(s => { s.hidden = +s.dataset.pjjour !== i; });
    try { b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: mouvementReduit() ? 'auto' : 'smooth' }); } catch(e){}
    const s = racine.querySelector('[data-pjjour="' + i + '"]');
    if(s){ animer(s, X); const r = racine.getBoundingClientRect(), haut = hauteurHaut(); if(r.top < haut) window.scrollBy(0, r.top - haut - 4); }
  }

  /* ================================================================ tout le Programme (une étape) */
  function rendre(prog, X){
    X.prog = prog;
    X.titres = Textes.titres(prog, X.D.name);
    /* Pendant le voyage, l'onglet s'ouvre sur le jour en cours ; un jour touché à la main
       n'est gardé que le jour même (le lendemain, on revient sur le nouveau jour). */
    const iAuj = indexAuj(X), cle = cleDate(aujLa(X.D.tz));
    let sel = X.p.jourSel;
    if(X.p.jourSelLe !== cle) sel = undefined;
    if(!(sel >= 0 && sel < prog.length)) sel = iAuj >= 0 ? iAuj : 0;
    if(X.p.jourSelLe !== cle){ X.p.jourSel = undefined; X.p.jourSelLe = cle; }
    X.sel = sel;
    let h = `<div class="pj" data-pjprog>${onglets(X, sel)}`;
    prog.forEach((j, i) => {
      h += `<section class="pj-jour" data-pjjour="${i}"${i === sel ? '' : ' hidden'}>${jour(j, i, X, i === iAuj ? nowJ(X) : null)}</section>`;
    });
    return h + '</div>';
  }

  /* ================================================================ mouvement */
  const hauteurHaut = () => { const t = document.querySelector('#app .tabs'); return (t ? t.getBoundingClientRect().bottom : 0) || 0; };
  /* Délai de la k-ième ligne d'une même vague : 70 ms d'écart, jamais plus de 420 ms d'attente. */
  const delaiCascade = k => Math.min(Math.max(0, k | 0) * 70, 420);
  /* Montre une vague de lignes en cascade ; le délai est retiré ensuite, sinon un appui sur une carte
     « rebondirait » avec retard. Seuls transform et opacity bougent (aucun calcul de mise en page). */
  function montrer(rows){
    rows.forEach((r, k) => {
      const d = delaiCascade(k);
      r.style.setProperty('--d', d + 'ms');
      r.classList.add('in');
      setTimeout(() => r.style.removeProperty('--d'), d + 1300);
    });
  }
  /* Apparitions une seule fois par jour (« Autre version » ne relance pas toute la cascade).
     Le contenu est visible par défaut : il n'est caché, le temps d'apparaître, que si la classe
     pj-anim a été posée ici (donc si le JS tourne et que le mouvement est permis). */
  function animer(sec, X){
    if(!sec || sec.hidden) return;
    const vus = X.p.__pjVus = X.p.__pjVus || new Set(), cle = X.off + '-' + sec.dataset.pjjour;
    if(sec.__pjIo){ sec.__pjIo.disconnect(); sec.__pjIo = null; }
    const rows = [...sec.querySelectorAll('.pj-row:not(.in)')];
    if(vus.has(cle) || mouvementReduit() || typeof IntersectionObserver === 'undefined'){
      rows.forEach(r => r.classList.add('in')); sec.classList.remove('pj-anim'); vus.add(cle); return;
    }
    vus.add(cle);
    /* Toutes les lectures d'abord, puis les écritures : pas de recalcul forcé ligne par ligne. */
    const tops = rows.map(r => r.getBoundingClientRect().top), h = innerHeight;
    sec.classList.add('pj-anim');
    const io = sec.__pjIo = new IntersectionObserver(es => {
      const vague = es.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top).map(e => e.target);
      vague.forEach(r => io.unobserve(r));
      montrer(vague);
    }, { rootMargin: '0px 0px -6% 0px' });
    montrer(rows.filter((r, k) => tops[k] < h));
    rows.forEach((r, k) => { if(tops[k] >= h) io.observe(r); });
  }
  /* En-tête collant (seulement quand la carte du jour est sortie de l'écran) et moment de la journée. */
  function brancher(c, X){
    if(!c || !c.isConnected) return;
    const racine = c.querySelector('[data-pjprog]'); if(!racine) return;
    const haut = () => { const t = document.querySelector('#app .tabs'); return t ? t.offsetHeight : 0; };
    racine.style.setProperty('--pj-tabs', haut() + 'px');
    racine.querySelectorAll('[data-pjjour]').forEach(s => animer(s, X));
    const maj = () => {
      if(!racine.isConnected){ window.removeEventListener('scroll', onScroll); return; }
      const s = racine.querySelector('[data-pjjour]:not([hidden])'); if(!s) return;
      const st = s.querySelector('[data-pjstick]'), cov = s.querySelector('[data-pjcover]'), lim = hauteurHaut();
      if(st && cov) st.classList.toggle('on', cov.getBoundingClientRect().bottom < lim);
      const pill = s.querySelector('[data-pjpill]');
      if(pill){
        let cur = 'matin'; const mi = innerHeight * .45;
        s.querySelectorAll('[data-pjmom]').forEach(m => { if(m.getBoundingClientRect().top < mi) cur = m.dataset.pjmom; });
        const M = MOM[cur] || MOM.matin, txt = M.ico + ' ' + M.lb;
        if(pill.textContent !== txt){ pill.textContent = txt; pill.dataset.m = cur; }
      }
    };
    let raf = 0;
    const onScroll = () => { if(!raf) raf = requestAnimationFrame(() => { raf = 0; maj(); }); };
    window.addEventListener('scroll', onScroll, { passive: true });
    maj();
    /* Jour J : l'heure « maintenant » avance à chaque minute pile (et au retour dans l'appli) ;
       le jour n'est redessiné que si l'état change (visite, repas, trait), jamais pendant le défilement.
       Rien du tout avant / après le voyage ni sans dates. */
    if(!X.debut || !X.prog || !X.prog.length) return;
    let auJ = indexAuj(X), avant = cleJourJ(auJ, X), tm = 0;
    const redessiner = (i, now) => {
      const s = i >= 0 ? racine.querySelector('[data-pjjour="' + i + '"]') : null;
      if(!s) return;
      /* La carte « La journée sur la carte » déjà ouverte est gardée telle quelle (pas de carte Leaflet orpheline). */
      const pc = s.querySelector('.parcours');
      /* Le voyageur lit plus bas : on note où est la 1re ligne visible pour qu'elle ne saute pas sous son doigt. */
      const lim = hauteurHaut(), cov0 = s.querySelector('[data-pjcover]');
      const reperes = !s.hidden && cov0 && cov0.getBoundingClientRect().bottom < lim
        ? [...s.querySelectorAll('[data-pjk]')].map(r => { const b = r.getBoundingClientRect(); return { k: r.dataset.pjk, top: b.top, bas: b.bottom }; }).filter(r => r.bas > lim).slice(0, 8) : [];
      X.calme = true;
      try { s.innerHTML = jour(X.prog[i], i, X, now); } finally { X.calme = false; }
      if(pc && pc._map){
        const place = pc.id ? [...s.querySelectorAll('.parcours')].find(x => x.id === pc.id) : null;
        if(place){ place.replaceWith(pc); try { pc._map.invalidateSize(); } catch(e){} }
        else { try { pc._map.remove(); } catch(e){} pc._map = null; }
      }
      if(reperes.length){
        const rows = [...s.querySelectorAll('[data-pjk]')];
        for(const r of reperes){
          const n = rows.find(x => x.dataset.pjk === r.k);
          if(n){ const d = n.getBoundingClientRect().top - r.top; if(Math.abs(d) > 1) window.scrollBy(0, d); break; }
        }
      }
      s.querySelectorAll('.pj-row').forEach(r => r.classList.add('in'));
      /* Redessin à la minute : polaroïds et étoile restent posés, ils ne retombent pas. */
      s.classList.add('pj-calme'); s.classList.remove('pj-anim');
      if(s.__pjIo){ s.__pjIo.disconnect(); s.__pjIo = null; }
    };
    /* Boutons « J'y suis encore » / « En avance » : redessin immédiat du jour J. */
    X.__pjMaj = () => { if(auJ < 0 || !racine.isConnected) return; avant = cleJourJ(auJ, X); redessiner(auJ, nowJ(X)); maj(); };
    /* Jour J, première ouverture seulement : on amène le trait « MAINTENANT » au milieu de l'écran. */
    const vu = X.off + '-' + cleDate(aujLa(X.D.tz));
    if(auJ >= 0 && X.sel === auJ && X.p.__pjDefile !== vu){
      X.p.__pjDefile = vu;
      const s = racine.querySelector('[data-pjjour="' + auJ + '"]'), t = s && !s.querySelector('.pj-now') ? s.querySelector('.pj-nowline') : null;
      if(t) requestAnimationFrame(() => { try { if(t.isConnected) t.scrollIntoView({ block: 'center' }); } catch(e){} });
    }
    const tic = () => {
      if(!racine.isConnected){ arreter(); return; }
      const i = indexAuj(X);
      if(i !== auJ){
        /* Minuit sur place : l'ancien jour redevient normal, le nouveau passe en jour J. */
        redessiner(auJ, null);
        auJ = i; avant = cleJourJ(auJ, X);
        redessiner(auJ, auJ >= 0 ? nowJ(X) : null);
        /* On passe sur le nouveau jour seulement si l'utilisateur n'a pas choisi un jour à la main. */
        const cle = cleDate(aujLa(X.D.tz));
        if(X.p.jourSelLe !== cle){ X.p.jourSel = undefined; X.p.jourSelLe = cle; }
        if(auJ >= 0 && X.p.jourSel === undefined){
          racine.querySelectorAll('.pj-dtab').forEach(x => { const on = +x.dataset.pjd === auJ; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
          racine.querySelectorAll('[data-pjjour]').forEach(s => { s.hidden = +s.dataset.pjjour !== auJ; });
        }
        maj();
        return;
      }
      if(auJ < 0) return;
      const now = maintenant(X.D.tz);
      const k = cleJourJ(auJ, X);
      if(k !== avant){ avant = k; redessiner(auJ, nowJ(X)); maj(); return; }
      racine.querySelectorAll('[data-pjnow]').forEach(b => { b.textContent = 'MAINTENANT · ' + hmPile(now); });
      racine.querySelectorAll('[data-pjnowh]').forEach(b => { b.textContent = hmPile(now); });
    };
    /* Pendant le voyage : un réveil à chaque minute pile. Avant : un seul réveil, au minuit (sur place) suivant.
       Après le dernier jour : on s'arrête pour de bon. */
    const planifier = () => {
      clearTimeout(tm);
      const e = joursDepuis(X.debut, aujLa(X.D.tz));
      if(e >= X.prog.length){ arreter(); return; }
      const reste = 60000 - Date.now() % 60000 + 250;
      tm = setTimeout(() => { tic(); if(racine.isConnected) planifier(); }, e < 0 ? delaiMinuit(maintenant(X.D.tz), reste) : reste);
    };
    const auRetour = () => { if(document.visibilityState === 'visible'){ tic(); if(racine.isConnected) planifier(); } };
    function arreter(){ clearTimeout(tm); document.removeEventListener('visibilitychange', auRetour); }
    /* Voyage déjà fini : pas de minuterie. */
    if(joursDepuis(X.debut, aujLa(X.D.tz)) >= X.prog.length) return;
    document.addEventListener('visibilitychange', auRetour);
    planifier();
  }
  /* Millisecondes jusqu'au prochain minuit : now = minutes déjà passées du jour, reste = ms jusqu'à la minute pile suivante. */
  const delaiMinuit = (now, reste) => Math.max(0, 1439 - (nombre(now) ? Math.floor(now) % 1440 : 0)) * 60000 + (nombre(reste) ? reste : 60250);
  function cleJourJ(i, X){
    if(i < 0) return '-';
    try { const { its } = moments(X.prog[i], i, X); return cleEtat(its, nowJ(X)); } catch(e){ return '-'; }
  }

  /* Photo cassée ou hors ligne : on retire l'image, le fond dégradé + emoji reste.
     Polaroïds et ronds « Demain » : le cadre part avec la photo (jamais de cadre vide). */
  if(typeof document !== 'undefined') document.addEventListener('error', e => {
    const t = e.target;
    if(!t || t.tagName !== 'IMG' || !t.closest || !t.closest('.pj')) return;
    const cadre = t.closest('.pj-pola, .pj-demain .rd i');
    if(!cadre){ t.remove(); return; }
    const boite = cadre.parentElement; cadre.remove();
    if(boite && !boite.children.length){
      const cov = boite.closest('.pj-cover');
      boite.remove();
      if(cov) cov.classList.remove('has-p');
    }
  }, true);

  return { horaire, tickets, enCours, placeMaintenant, journeeFinie, cleEtat, aujLa, indexAuj, maintenant, rendre, brancher, delaiCascade, delaiMinuit, _bandes: { arrivee: bandeArrivee, depart: bandeDepart } };
})();
