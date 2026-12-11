/* Escale — les outils (devises, phrases, urgences…) et petits ajouts à l'API. */
'use strict';

/* ================= Outils ================= */
Ecrans.outils = (el) => {
  const T = [
    ['devises', '💱', 'Convertisseur de devises', 'Toutes les monnaies, taux du jour', '#FFC23D33'],
    ['addition', '🧾', 'Partager l\'addition', 'Avec le pourboire, par personne', '#14B38E26'],
    ['phrases', '🗣️', 'Phrases utiles', '25 langues, avec la prononciation', '#2E6BFF22'],
    ['urgences', '🆘', 'Numéros d\'urgence', 'Pays par pays', '#FF3B3022'],
    ['avant', '✅', 'Avant de partir', 'La liste à ne pas oublier', '#8C6CFF26'],
    ['heures', '🕐', 'Quelle heure est-il là-bas ?', 'Décalage horaire', '#FF6FA526'],
    ['vols', '✈️', 'Mes vols', 'Aéroport de départ, vols directs', '#2E6BFF22'],
    ['profil', '🧭', 'Mon profil de voyageur', 'Rythme, envies, budget', '#0FA3B126'],
    ['rappels', '🔔', 'Rappel la veille du départ', S.profil && S.profil.rappels === false ? 'Coupé' : 'À 18 h la veille, avec l\'état de ta valise', '#FFC23D33'],
    ['apropos', 'ℹ️', 'À propos', 'Sources, confidentialité, noter Escale', '#9993']
  ];
  el.innerHTML = `<div class="top"><h1>Outils</h1><p class="mute mt">Tout ce qui sert en voyage, même sans destination.</p></div>
    <div class="pad list">${T.map(x => `<button class="card tool tap" ${act(() => x[0] === 'profil' ? Nav.go('bienvenue', {}) : x[0] === 'rappels' ? (S.profil.rappels = S.profil.rappels === false, sauver(), Nav.render(), toast(S.profil.rappels ? 'Rappel activé' : 'Rappel coupé')) : Nav.go('outil', { o: x[0] }))}><div class="ic" style="--c:${x[4]}">${x[1]}</div><div class="flex1"><b>${x[2]}</b><span class="small mute">${x[3]}</span></div>${x[0] === 'rappels' ? `<span class="tgl ${S.profil && S.profil.rappels === false ? '' : 'on'}"></span>` : '<span class="mute">›</span>'}</button>`).join('')}</div>`;
};

Ecrans.outil = (el, p) => {
  const titres = { devises: 'Devises', addition: 'L\'addition', phrases: 'Phrases utiles', urgences: 'Urgences', avant: 'Avant de partir', heures: 'Décalage horaire', apropos: 'À propos', vols: 'Mes vols', confidentialite: 'Confidentialité' };
  el.innerHTML = `<div class="top row" style="gap:14px"><button class="hbtn" style="position:static;background:var(--card);color:var(--ink)" ${act(() => Nav.back())}>${ICONES.back}</button><h2 style="font-size:26px">${titres[p.o]}</h2></div><div class="pad" id="o"></div>`;
  const c = $('#o', el);
  (OUTILS[p.o] || (() => {}))(c, p);
};

const OUTILS = {
  vols(c, p){ outilVols(c, p); },
  devises(c, p){
    c.innerHTML = chargement('Je récupère les taux du jour…');
    Api.taux().then(fx => {
      const R = fx.rates;
      const tripCur = [...new Set(S.trips.map(t => (PAYS[t.dest.cc] || {}).cur).filter(Boolean))];
      const top = [...new Set(['EUR', ...tripCur, 'USD', 'GBP', 'CHF', 'JPY', 'CAD', 'MAD', 'THB'])];
      const toutes = top.concat(Object.keys(R).filter(k => !top.includes(k)).sort());
      p.a = p.a || 'EUR'; p.b = p.b || (tripCur.find(x => x !== 'EUR') || 'USD'); p.v = p.v || '100';
      const opt = s => toutes.map(k => `<option ${k === s ? 'selected' : ''}>${k}</option>`).join('');
      const calc = () => { const v = parseFloat(String(p.v).replace(',', '.')) || 0; return v / R[p.a] * R[p.b]; };
      const r = () => {
        c.innerHTML = `<div class="card p">
          <div class="field"><label>MONTANT</label><input class="inp" style="font-size:28px;font-family:var(--font);font-weight:800" inputmode="decimal" value="${esc(p.v)}" id="v"></div>
          <div class="row mt"><select class="inp" id="a">${opt(p.a)}</select><button class="btn s" style="flex:none;width:52px;padding:14px 0" ${act(() => { [p.a, p.b] = [p.b, p.a]; r(); })}>⇄</button><select class="inp" id="b">${opt(p.b)}</select></div>
          <div class="sep"></div><p class="mute small" style="font-weight:650">Résultat</p><div class="bignum" id="res">${nb(calc(), 2)} ${esc(p.b)}</div>
          <p class="small mute mt">1 ${esc(p.a)} = ${nb(R[p.b] / R[p.a], 4)} ${esc(p.b)}</p></div>
          <p class="credit">Taux du ${esc(new Date(fx.date).toLocaleDateString('fr-FR'))} : <button class="lien-in" ${act(() => ouvrir('https://www.exchangerate-api.com'))}>Rates by Exchange Rate API</button>. Ta banque peut prendre des frais en plus.</p>`;
        $('#v', c).addEventListener('input', e => { p.v = e.target.value; $('#res', c).textContent = nb(calc(), 2) + ' ' + p.b; });
        $('#a', c).addEventListener('change', e => { p.a = e.target.value; r(); });
        $('#b', c).addEventListener('change', e => { p.b = e.target.value; r(); });
      };
      r();
    }).catch(() => c.innerHTML = vide('📡', 'Pas de connexion internet pour récupérer les taux.'));
  },
  addition(c, p){
    p.t = p.t || ''; p.n = p.n || 2; p.pb = p.pb == null ? 10 : p.pb;
    const r = () => {
      const tot = parseFloat(String(p.t).replace(',', '.')) || 0, avec = tot * (1 + p.pb / 100);
      c.innerHTML = `<div class="card p"><div class="field"><label>TOTAL DE L'ADDITION</label><input class="inp" style="font-size:28px;font-family:var(--font);font-weight:800" inputmode="decimal" value="${esc(p.t)}" id="t" placeholder="0"></div>
        <div class="field mt2"><label>POURBOIRE</label><div class="chips wrap">${[0, 5, 10, 15, 20].map(x => `<button class="chip ${p.pb === x ? 'on' : ''}" ${act(() => { p.pb = x; r(); })}>${x === 0 ? 'Aucun' : x + ' %'}</button>`).join('')}</div></div>
        <div class="field mt2"><label>NOMBRE DE PERSONNES</label><div class="row" style="gap:14px"><button class="btn s" style="width:52px;height:52px;padding:0;font-size:22px" ${act(() => { p.n = Math.max(1, p.n - 1); r(); })}>−</button><div class="bignum center flex1">${p.n}</div><button class="btn s" style="width:52px;height:52px;padding:0;font-size:22px" ${act(() => { p.n++; r(); })}>+</button></div></div>
        <div class="sep"></div><div class="row"><div class="flex1"><p class="mute small" style="font-weight:650">Chacun paie</p><div class="bignum">${nb(avec / p.n, 2)}</div></div><div style="text-align:right"><p class="mute small">Total avec pourboire</p><b>${nb(avec, 2)}</b></div></div></div>`;
      const i = $('#t', c); i.addEventListener('input', () => { p.t = i.value; const pos = i.selectionStart; r(); const j = $('#t', c); j.focus(); j.setSelectionRange(pos, pos); });
    };
    r();
  },
  phrases(c, p){
    const cles = Object.keys(LANGUES).filter(k => LANGUES[k].p);
    p.l = p.l || cles[0];
    const lg = LANGUES[p.l];
    c.innerHTML = `<div class="chips wrap">${cles.map(k => `<button class="chip ${p.l === k ? 'on' : ''}" ${act(() => { p.l = k; OUTILS.phrases(c, p); })}>${esc(LANGUES[k].n)}</button>`).join('')}</div>
      <div class="card p mt" style="padding:6px 16px">${lg.p.map((x, i) => `<div class="phr"><div class="flex1"><div class="fr">${esc(PHRASES_FR[i])}</div><b>${esc(x[0])}</b><i>${esc(x[1])}</i></div><button ${act(() => parler(x[0], lg.tts))}>🔊</button></div>`).join('')}</div>
      <p class="credit">La prononciation est écrite « à la française ». Le bouton 🔊 utilise la voix du téléphone (il faut parfois installer la langue dans les réglages du téléphone).</p>`;
  },
  urgences(c, p){
    const cles = Object.keys(PAYS).sort((a, b) => PAYS[a].n.localeCompare(PAYS[b].n, 'fr'));
    p.cc = p.cc || (S.trips[0] ? S.trips[0].dest.cc : 'FR');
    const pa = PAYS[p.cc];
    c.innerHTML = `<select class="inp" id="cc">${cles.map(k => `<option value="${k}" ${k === p.cc ? 'selected' : ''}>${drapeau(k)} ${esc(PAYS[k].n)}</option>`).join('')}</select>
      <div class="col mt2" style="gap:8px">${pa.sos.map(s => `<button class="sos tap" ${act(() => ouvrir('tel:' + s[0]))}><span>${esc(s[1])}</span><b>${esc(s[0])}</b></button>`).join('')}</div>
      <div class="card p mt2"><p>🇪🇺 Le <b>112</b> fonctionne dans toute l'Union européenne, gratuitement, même sans carte SIM.</p></div>
      <div class="card p mt"><p>🇫🇷 En cas de gros problème à l'étranger (papiers volés, accident), contacte l'ambassade ou le consulat de France.</p><button class="btn s sm mt" ${act(() => ouvrir('https://www.diplomatie.gouv.fr/fr/le-ministere-et-son-reseau/annuaires-et-adresses-du-ministere-de-l-europe-et-des-affaires-etrangeres-meae/ambassades-et-consulats-francais-a-l-etranger/'))}>Trouver l'ambassade</button></div>`;
    $('#cc', c).addEventListener('change', e => { p.cc = e.target.value; OUTILS.urgences(c, p); });
  },
  avant(c){
    const a = AVANT_DEPART;
    /* Même liste que dans la valise du prochain voyage : cocher ici coche là-bas. */
    const t = S.trips.filter(x => x.start && ecart(auj(), dIso(x.start)) >= 0).sort((x, y) => x.start < y.start ? -1 : 1)[0];
    const get = x => t ? !!t.check['@' + x] : !!S.avant[x];
    const set = (x, v) => { if(t) t.check['@' + x] = v; else S.avant[x] = v; };
    c.innerHTML = `${t ? `<p class="small mute" style="margin:0 0 10px">Pour ton voyage à <b>${esc(etapesDe(t).map(e => e.dest.name).join(' + '))}</b> (${esc(etatVoyage(t).txt)}).</p>` : ''}<div class="card" style="padding:2px 14px">${a.map(x => `<button class="check ${get(x) ? 'on' : ''}" ${act(() => { set(x, !get(x)); sauver(); OUTILS.avant(c); if(a.every(get)){ confettis(); toast('Tout est prêt, bon voyage ! ✈️'); } })}><div class="bx"></div><span>${esc(x)}</span></button>`).join('')}</div>
      <button class="btn s w mt" ${act(() => { a.forEach(x => set(x, false)); sauver(); OUTILS.avant(c); })}>Tout décocher</button>`;
  },
  heures(c){
    const villes = [['Paris', 'Europe/Paris'], ['Londres', 'Europe/London'], ['Lisbonne', 'Europe/Lisbon'], ['Athènes', 'Europe/Athens'], ['Istanbul', 'Europe/Istanbul'], ['Marrakech', 'Africa/Casablanca'], ['Dubaï', 'Asia/Dubai'], ['Bangkok', 'Asia/Bangkok'], ['Tokyo', 'Asia/Tokyo'], ['Sydney', 'Australia/Sydney'], ['New York', 'America/New_York'], ['Montréal', 'America/Toronto'], ['Los Angeles', 'America/Los_Angeles'], ['La Réunion', 'Indian/Reunion'], ['Pointe-à-Pitre', 'America/Guadeloupe']];
    S.trips.forEach(t => { if(t.dest.tz && !villes.some(v => v[1] === t.dest.tz)) villes.unshift([t.dest.name, t.dest.tz]); });
    c.innerHTML = `<div class="card" style="padding:4px 16px">${villes.map(v => { const d = Plan.decalage(v[1]); return `<div class="phr"><div class="flex1"><b>${esc(v[0])}</b><div class="fr">${d === 0 ? 'Même heure qu\'en France' : (d > 0 ? '+' : '') + String(d).replace('.', ',') + ' h par rapport à la France'}</div></div><span class="bignum" style="font-size:26px">${Plan.heureLocale(v[1])}</span></div>`; }).join('')}</div>`;
  },
  apropos(c){
    c.innerHTML = `<div class="card p txt"><p><b>Escale</b> prépare tes voyages avec des sources ouvertes et gratuites, sans compte ni publicité.</p>
      <p>📖 Guides : <b>Wikivoyage</b>, résumés : <b>Wikipédia</b>, faits : <b>Wikidata</b>. Textes sous licence <button class="lien-in" ${act(() => ouvrir('https://creativecommons.org/licenses/by-sa/4.0/deed.fr'))}>CC BY-SA 4.0</button>, adaptés et raccourcis. Photos : <b>Wikimedia Commons</b>, chaque photo garde les droits de son auteur.</p>
      <p>🗺️ Cartes, adresses et itinéraires à pied : <button class="lien-in" ${act(() => ouvrir('https://www.openstreetmap.org/copyright'))}>© les contributeurs d'OpenStreetMap</button> (ODbL).</p>
      <p>🌦️ Météo, climat et recherche de lieux : <b>Open-Meteo</b> (CC BY 4.0). 💱 Taux de change : <button class="lien-in" ${act(() => ouvrir('https://www.exchangerate-api.com'))}>Exchange Rate API</button>.</p>
      <p class="mt2"><b>🔒 Vie privée</b></p>
      <p>Pas de compte, pas de publicité, pas de mesure d'audience. Tes voyages, ta valise, ton budget et tes notes restent uniquement sur ton téléphone (et ne partent pas dans la sauvegarde en ligne).</p>
      <p>Pour trouver les infos, Escale envoie aux services ci-dessus le nom ou les coordonnées du lieu cherché. Ta position sert à trois choses, seulement si tu l'autorises : « Je suis déjà sur place » (la ville la plus proche, demandée à Nominatim d'OpenStreetMap, sinon BigDataCloud, avec une position arrondie à environ 1 km) ; le point bleu sur la carte (calculé sur le téléphone, rien n'est envoyé) ; l'itinéraire du jour depuis où tu es (départ et arrivée envoyés au calculateur de trajets).</p>
      ${modeAvance() ? '<p>✈️ Prix des vols : <b>SerpApi</b>. ⭐ Notes et avis : <b>Google Places</b>, affichés sans être stockés. Tes clés ne sont envoyées qu\'à SerpApi et Google.</p>' : ''}</div>
      <div class="list mt">
        <button class="card tool tap" ${act(() => ouvrir(PLAY))}><div class="ic" style="--c:#FFC23D33">⭐</div><div class="flex1"><b>Noter Escale</b><span class="small mute">Ton avis aide d'autres voyageurs à la trouver</span></div><span class="mute">↗</span></button>
        <button class="card tool tap" ${act(() => partager('Escale, l\'appli qui prépare tes voyages (programme, météo, repas, valise) : ' + PLAY))}><div class="ic" style="--c:#14B38E26">📤</div><div class="flex1"><b>Partager Escale</b><span class="small mute">À ceux qui partent avec toi</span></div><span class="mute">›</span></button>
        <button class="card tool tap" ${act(() => Nav.go('outil', { o: 'confidentialite' }))}><div class="ic" style="--c:#2E6BFF22">🔒</div><div class="flex1"><b>Politique de confidentialité</b><span class="small mute">Le texte complet</span></div><span class="mute">›</span></button>
      </div>
      <button class="btn s w mt" id="vider">Vider la mémoire des guides</button>
      <p class="small mute mt2" id="ver" style="text-align:center;padding:8px">Escale ${esc(versionAppli())} · fait en France</p>`;
    let sur = false;
    $('#vider', c).addEventListener('click', e => {
      if(!sur){ sur = true; e.target.textContent = 'Sûr ? Les guides seront rechargés (touche encore)'; setTimeout(() => { sur = false; if(e.target.isConnected) e.target.textContent = 'Vider la mémoire des guides'; }, 4000); return; }
      Object.keys(localStorage).filter(k => k.startsWith('esc.cache.')).forEach(k => localStorage.removeItem(k));
      S.trips.forEach(t => delete t.horsLigne); sauver();
      e.target.textContent = 'Vider la mémoire des guides'; sur = false; toast('Mémoire des guides vidée');
    });
    let n = 0;
    $('#ver', c).addEventListener('click', () => {
      if(++n < 7) return;
      n = 0; S.profil = S.profil || {}; S.profil.avance = !S.profil.avance; sauver();
      toast(S.profil.avance ? 'Réglages avancés affichés dans « Mes vols »' : 'Réglages avancés cachés');
      OUTILS.apropos(c);
    });
  },
  async confidentialite(c){
    c.innerHTML = '<div class="sk" style="height:300px"></div>';
    try {
      const doc = new DOMParser().parseFromString(await (await fetch('confidentialite.html')).text(), 'text/html');
      doc.querySelectorAll('h1, style, script').forEach(x => x.remove());
      doc.querySelectorAll('a').forEach(a => { const h = a.getAttribute('href') || ''; const b = document.createElement('button'); b.className = 'lien-in'; b.textContent = a.textContent; if(/^https:/.test(h)) b.setAttribute('data-lien', h); a.replaceWith(b); });
      c.innerHTML = '<div class="card p txt politique">' + doc.body.innerHTML + '</div>';
      c.querySelectorAll('[data-lien]').forEach(b => b.addEventListener('click', () => ouvrir(b.getAttribute('data-lien'))));
    } catch(e){ c.innerHTML = '<p class="mute">Texte indisponible.</p>'; }
  }
};

const PLAY = 'https://play.google.com/store/apps/details?id=fr.escale.voyage';
function versionAppli(){ try { return (NATIF && Android.version && Android.version()) || '1.2'; } catch(e){ return '1.2'; } }

/* ================= Petits ajouts à l'API ================= */
/* Photos et positions des idées de destinations (un seul appel pour toutes). */
Api.images = titles => cached('idees.img.v4', 24 * 30, async () => {
  const out = {};
  for(let i = 0; i < titles.length; i += 50){
    const j = await getJSON(WV + 'action=query&prop=pageimages|coordinates&piprop=thumbnail&pithumbsize=900&pilimit=max&colimit=max&redirects=1&titles=' + encodeURIComponent(titles.slice(i, i + 50).join('|')));
    const red = {}; ((j.query && j.query.redirects) || []).forEach(r => red[r.to] = r.from);
    ((j.query && j.query.pages) || []).forEach(p => {
      const c = p.coordinates && p.coordinates[0];
      const im = p.thumbnail && photoOk(p.thumbnail.source) ? p.thumbnail.source : null;
      out[red[p.title] || p.title] = { img: im, big: im, lat: c ? c.lat : null, lon: c ? c.lon : null };
    });
  }
  return out;
});
