// Tests des itinéraires (js/transport.js), sans internet : réponses réelles enregistrées dans transport-reponses.json.
// Lancer : node --test tests/transport.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), vm = require('vm');

const JS = path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'www', 'js', 'transport.js');
const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'transport-reponses.json'), 'utf8')).trajets;

/* Charge transport.js dans un bac à sable ; fetch répond avec les données enregistrées du trajet en cours. */
function charger(o = {}){
  const mem = {}, appels = [], entetes = [];
  let courant = null;
  const fetch = async (url, opt) => {
    appels.push(url); entetes.push((opt && opt.headers) || {});
    const t = R[courant] || {};
    const trip = /transitous\.org\/api\/v5\/trip\?tripId=([^&]+)/.exec(url);
    const j = trip ? (t.trips || {})[decodeURIComponent(trip[1])] : /transitous/.test(url) ? t.transitous : /tfl\.gov/.test(url) ? t.tfl : /routing\.openstreetmap/.test(url) ? t.osrm : null;
    if(!j || o.panne) throw new Error('pas de réseau pendant les tests');
    return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(j)) };
  };
  const ctx = {
    console, setTimeout, clearTimeout, Intl, Date, Math, JSON, Promise, AbortController, fetch,
    localStorage: { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; },
      key: i => Object.keys(mem)[i], get length(){ return Object.keys(mem).length; } }
  };
  if(o.horsLigne) ctx.navigator = { onLine: false };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(JS, 'utf8') + '\n;globalThis.Transport = Transport;', ctx, { filename: 'transport.js' });
  const T = ctx.Transport;
  T.config.transitous = o.transitous !== false;
  return { T, appels, entetes, mem, va: id => { courant = id; return R[id]; } };
}
async function trajet(X, id){ const t = X.va(id); return X.T.itineraire(t.a, t.b, t.heure, { demande: true }); }
const transports = r => r.etapes.filter(e => e.mode !== 'marche');

test('Paris : Saint-Lazare → Montparnasse = métro 13 bleu ciel direction Châtillon - Montrouge', async () => {
  const X = charger();
  const r = await trajet(X, 'paris2');
  const [m] = transports(r);
  assert.equal(transports(r).length, 1);
  assert.equal(m.mode, 'metro');
  assert.equal(m.ligne, '13');
  assert.equal(m.couleur, '#82C8E6');       /* couleur IDFM officielle */
  assert.equal(m.nomCouleur, 'bleu ciel');
  assert.equal(m.direction, 'Châtillon - Montrouge');
  assert.equal(m.debut, 'Saint-Denis - Université');
  assert.equal(m.depuis, 'Liège');
  assert.equal(m.vers, 'Gare Montparnasse');
  assert.equal(m.arrets, 8);
  assert.equal(r.source, 'transitous');
  assert.match(r.maps, /travelmode=transit/);
  assert.ok(r.attribution.some(a => /transitous\.org\/sources/.test(a.lien)));
  const txt = X.T.texte(r).join('\n');
  assert.match(txt, /Métro 13 bleu ciel · direction Châtillon - Montrouge/);
});

test('Paris : Tour Eiffel → Sacré-Cœur, une correspondance annoncée avec la ligne suivante', async () => {
  const X = charger();
  const r = await trajet(X, 'paris');
  const v = transports(r);
  assert.equal(v.length, 2);
  assert.equal(r.correspondances, 1);
  assert.equal(v[1].ligne, '2');
  assert.equal(v[1].direction, 'Nation');
  assert.equal(v[1].couleur, '#0055C8');
  const txt = X.T.texte(r);
  assert.ok(txt.some(l => /^🔁 Changement à Charles de Gaulle - Étoile \(\d+ min\) : Métro 2 bleu · direction Nation/.test(l)), txt.join('\n'));
});

test('Londres : TfL (sans Transitous), lignes et directions de TfL', async () => {
  const X = charger({ transitous: false });
  const r = await trajet(X, 'londres');
  assert.equal(r.source, 'tfl');
  assert.ok(X.appels.some(u => /api\.tfl\.gov\.uk/.test(u)));
  assert.ok(!X.appels.some(u => /transitous/.test(u)));
  assert.ok(transports(r).every(e => e.ligne && e.direction));
  assert.ok(r.attribution.some(a => /TfL Open Data/.test(a.texte)));
});

test('Londres : lecture TfL d\'un trajet en métro, couleur Wikidata du District', async () => {
  const X = charger();
  const j = R.londres.tfl;
  const its = X.T.lireTfl(j).its;
  const metro = its.find(it => it.etapes.some(e => e.ligne === 'District'));
  const d = metro.etapes.find(e => e.ligne === 'District');
  assert.equal(d.mode, 'metro');
  assert.equal(d.couleur, '#007D32');
  assert.ok(/Ealing Broadway|Upminster/.test(d.direction));
  assert.ok(!/Underground Station/.test(d.direction));
});

test('Tokyo : le trajet direct (Ginza Line, sans changement) passe avant un trajet à 2 changements', async () => {
  const X = charger();
  const r = await trajet(X, 'tokyo');
  const v = transports(r);
  assert.equal(v.length, 1);
  assert.equal(v[0].ligne, 'G');
  assert.equal(v[0].nomLigne, 'Ginza Line');
  assert.equal(v[0].direction, 'Shibuya');      /* « (普通 Local) 渋谷 Shibuya » → Shibuya */
  assert.equal(v[0].debut, 'Asakusa');
  assert.equal(v[0].nomCouleur, 'orange');
});

test('Florence : la marche gagne quand le bus ne fait pas gagner de temps, le bus reste proposé', async () => {
  const X = charger();
  const r = await trajet(X, 'florence');
  assert.equal(transports(r).length, 0);
  assert.equal(r.etapes[0].mode, 'marche');
  assert.ok(r.autre && transports(r.autre).length >= 1);
  assert.match(r.maps, /travelmode=walking/);
});

test('Prague : métro A conseillé, « ou 24 min à pied » en plus', async () => {
  const X = charger();
  const r = await trajet(X, 'prague');
  const [m] = transports(r);
  assert.equal(m.ligne, 'A');
  assert.equal(m.direction, 'Depo Hostivař');
  assert.equal(m.depuis, 'Malostranská');
  assert.equal(m.vers, 'Staroměstská');
  assert.ok(r.autre && r.autre.etapes[0].mode === 'marche');
});

test('Berlin : noms nettoyés (« S+U … (Berlin) »), sans lettres inventées', async () => {
  const X = charger();
  const r = await trajet(X, 'berlin');
  for(const e of transports(r)){
    assert.ok(!/\(Berlin\)|^S\+U /.test(e.depuis + e.vers + e.direction), e.depuis + ' ' + e.vers);
    assert.ok(e.direction);
  }
});

test('Bruges : 15 min à pied, aucun appel aux transports', async () => {
  const X = charger();
  const r = await trajet(X, 'bruges');
  assert.equal(r.etapes.length, 1);
  assert.equal(r.etapes[0].mode, 'marche');
  assert.equal(r.duree, 15);
  assert.ok(!X.appels.some(u => /transitous/.test(u)));
});

test('Transitous coupé (réglage par défaut) hors de Londres : pas de ligne devinée, lien Google Maps', async () => {
  const X = charger({ transitous: false });
  const r = await trajet(X, 'paris2');
  assert.equal(transports(r).length, 0);
  assert.equal(r.transports, true);
  assert.ok(!X.appels.some(u => /transitous/.test(u)));
  assert.match(r.maps, /travelmode=transit/);
  assert.match(X.T.texte(r)[0], /Google Maps/);
});

test('Hors ligne : estimation « environ », sans appel ; puis le cache resservi', async () => {
  const X = charger({ horsLigne: true });
  const r = await trajet(X, 'bruges');
  assert.equal(X.appels.length, 0);
  assert.equal(r.approx, true);
  assert.match(X.T.texte(r)[0], /Environ \d+ min à pied/);
  const Y = charger();
  await trajet(Y, 'paris2');
  const n = Y.appels.length;
  await trajet(Y, 'paris2');
  assert.equal(Y.appels.length, n, 'deuxième demande servie par le cache');
});

test('Panne des serveurs : estimation à vol d\'oiseau, jamais de plantage', async () => {
  const X = charger({ panne: true });
  const r = await trajet(X, 'paris2');
  assert.ok(r.transports || r.approx);
  assert.equal(transports(r).length, 0);
  assert.match(r.maps, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&/);
});

test('Toutes les villes : chaque étape en transports a une ligne, une direction et des arrêts venant des données', async () => {
  const X = charger();
  for(const id of Object.keys(R)){
    const r = await trajet(X, id);
    for(const e of transports(r)){
      assert.ok(['metro', 'tram', 'bus', 'train', 'ferry', 'funiculaire'].includes(e.mode), id);
      assert.ok(e.ligne, id + ' sans ligne');
      assert.ok(e.direction, id + ' sans direction');
      assert.ok(e.depuis && e.vers, id);
      if(e.couleur) assert.match(e.couleur, /^#[0-9A-F]{6}$/);
    }
    assert.ok(r.duree > 0, id);
  }
});

test('Noms de couleur en français simple (couleurs IDFM)', () => {
  const { T } = charger();
  const c = { '82c8e6': 'bleu ciel', '82dc73': 'vert clair', '00643c': 'vert foncé', '0055c8': 'bleu', 'ffbe00': 'jaune', '640082': 'violet foncé', '000000': 'noir', 'ff9500': 'orange', 'e2001a': 'rouge' };
  for(const [h, n] of Object.entries(c)) assert.equal(T.nomCouleur(h), n, h);
  assert.equal(T.nomCouleur(''), '');
  assert.equal(T.propre('CRESCENZIO/RISORGIMENTO'), 'Crescenzio/Risorgimento');
  assert.equal(T.propre('田原町 Tawaramachi'), 'Tawaramachi');
  assert.equal(T.propre('Kennington Underground Station'), 'Kennington');
});

/* ---------- Affichage dans l'écran Programme ---------- */
test('Affichage Paris : pastille 13 bleu ciel, texte foncé, direction, monte à / descends à, début de ligne', async () => {
  const X = charger();
  const t = X.va('paris2');
  const r = await X.T.itineraire(t.a, t.b, t.heure, { demande: true });
  const B = X.T.bloc(r, { a: t.a, b: t.b, nom: 'Tour Montparnasse' });
  assert.equal(B.ouvrable, true);
  assert.equal(B.ouvert, true, 'sans changement : déplié d\'office');
  assert.equal(B.ico, '🚇');
  assert.match(B.tete, /--lc:#82C8E6;--lt:#000000/);   /* texte du GTFS (noir), contraste suffisant */
  assert.match(B.tete, /<i>M<\/i><b>13<\/b>/);
  assert.match(B.tete, /→ Châtillon – Montrouge/);
  assert.match(B.tete, /data-trmaps="https:\/\/www\.google\.com\/maps\/dir\/\?api=1&amp;origin=/);
  assert.match(B.details, /Monte à<\/small><b>Liège/);
  assert.match(B.details, /Descends à<\/small><b>Gare Montparnasse/);
  assert.match(B.details, /La ligne va de Saint-Denis – Université à Châtillon – Montrouge/);
  assert.match(B.details, /<small>bleu ciel<\/small>/);
  assert.match(B.details, /<b>8<\/b> arrêts/);
  assert.match(B.details, /jusqu'à Tour Montparnasse/);
  assert.ok(!/onclick|onerror/i.test(B.tete + B.details), 'CSP : aucun gestionnaire en ligne');
});

test('Affichage Paris : changement annoncé en bandeau, texte blanc sur le métro 2', async () => {
  const X = charger();
  const t = X.va('paris');
  const r = await X.T.itineraire(t.a, t.b, t.heure, { demande: true });
  const B = X.T.bloc(r, { a: t.a, b: t.b });
  assert.equal(B.ouvert, false, 'avec changement : replié');
  assert.match(B.details, /tr-chg[\s\S]*Change à Charles de Gaulle – Étoile/);
  assert.match(B.tete, /--lc:#0055C8;--lt:#FFFFFF/);
  assert.match(B.tete, /→ Pigalle <small>puis<\/small> → Nation/);
});

test('Affichage Rome : bus sans couleur dans les données → pastille neutre, aucune couleur inventée', async () => {
  const X = charger();
  const t = X.va('rome');
  const r = await X.T.itineraire(t.a, t.b, t.heure, { demande: true });
  const B = X.T.bloc(r, { a: t.a, b: t.b });
  assert.match(B.tete, /class="tr-b n"/);
  assert.ok(!/--lc:/.test(B.tete + B.details));
  assert.match(B.tete, /<i>Bus<\/i><b>87<\/b>/);
});

test('Affichage : marche gagnante avec « ou Bus » ; sans source, « Environ » et Maps, sans ligne', async () => {
  const X = charger();
  const t = X.va('florence');
  const r = await X.T.itineraire(t.a, t.b, t.heure, { demande: true });
  const B = X.T.bloc(r, { a: t.a, b: t.b, suite: '<span class="pj-sx">Une belle montée</span>' });
  assert.equal(B.ouvrable, false);
  assert.match(B.tete, /27 min <small>à pied/);
  assert.match(B.tete, /Une belle montée/);
  assert.match(B.tete, /class="tr-alt" data-trmaps="[^"]*travelmode=transit">ou <span class="tr-b/);
  const Y = charger({ transitous: false });
  const u = Y.va('paris2');
  const r2 = await Y.T.itineraire(u.a, u.b, u.heure);
  const B2 = Y.T.bloc(r2, { a: u.a, b: u.b });
  assert.match(B2.tete, /≈ \d+ min <small>en transports<\/small> <span class="tr-env">Environ/);
  assert.ok(!/tr-b/.test(B2.tete), 'aucune ligne devinée');
  assert.match(B2.tete, /travelmode=transit/);
});

test('Heure demandée : heure de la ville (fuseau), jour lointain ramené dans la semaine qui vient', () => {
  const { T } = charger();
  const now = new Date('2026-12-11T08:00:00Z');
  /* 14 déc. 2026 à 10 h à Rome (UTC+1) = 9 h UTC */
  assert.equal(T.quand('2026-12-14', 600, 'Europe/Rome', now).toISOString(), '2026-12-14T09:00:00.000Z');
  /* Juillet 2027 (un jeudi) → le jeudi qui vient, à 10 h heure de Rome */
  const q = T.quand('2027-07-15', 600, 'Europe/Rome', now);
  assert.ok(q > now && q - now < 7 * 864e5);
  assert.equal(new Date(q.getTime() + 36e5).getUTCDay(), 4);
  assert.equal(T.quand('', 600, 'Europe/Rome', now), now);
  assert.equal(T.attrs({ lat: 1, lon: 2 }, { lat: 3, lon: 4 }, { nom: 'A"B' }), ' data-tr="1,2|3,4" data-trn="A&quot;B"');
  assert.equal(T.attrs(null, { lat: 3, lon: 4 }), '');
});

test('Contraste : texte de pastille toujours lisible (4,5 au moins)', () => {
  const { T } = charger();
  for(const c of ['#82C8E6', '#82DC73', '#FFCE00', '#0055C8', '#640082', '#000000', '#F4A9BE', '#A1A5A7']){
    const e = { couleur: c, couleurTexte: '#FFFFFF' };
    const t = T.teintes(e).st.match(/--lt:(#[0-9A-F]{6})/)[1];
    assert.ok(T.contraste(c, t) >= 4.5, c + ' / ' + t);
  }
  assert.equal(T.teintes({}).cls, ' n');
});

test('Noms propres : « Station » (TfL), « - Final de trajecte » (Barcelone), espaces doubles', async () => {
  const X = charger({ transitous: false });
  const r = await trajet(X, 'londres');
  for(const e of transports(r)) assert.ok(!/Station|Underground/.test(e.depuis + e.vers + e.direction), e.depuis + ' ' + e.vers + ' ' + e.direction);
  assert.equal(X.T.propre('Metro Onze de Setembre - Final de trajecte'), 'Metro Onze de Setembre');
  assert.equal(X.T.propre('Westminster Stn  / Parliament Square'), 'Westminster Stn / Parliament Square');
});

test('Londres : à égalité, le trajet sans bus (lignes à couleur et direction) gagne', async () => {
  const X = charger({ transitous: false });
  const r = await trajet(X, 'londres');
  assert.equal(transports(r).filter(e => e.mode === 'bus').length, 0);
});

test('Île de la Liberté → Battery Park : la « marche » d\'OSRM passe par un bac → jamais « à pied »', async () => {
  const { T } = charger({ transitous: false });
  const appels = [];
  /* Réponse réelle d'OSRM piéton (11/12/2026), réduite : un tronçon « ferry » (Liberty Landing Ferry). */
  T.fetch = async u => { appels.push(u); return { ok: true, status: 200, json: async () => ({ code: 'Ok', waypoints: [{ distance: 30 }, { distance: 5 }],
    routes: [{ duration: 3052.6, distance: 4822.4, legs: [{ steps: [{ mode: 'walking', distance: 1100 }, { mode: 'ferry', distance: 1972 }, { mode: 'walking', distance: 1600 }] }] }] }) }; };
  const r = await T.itineraire({ lat: 40.698611, lon: -74.04 }, { lat: 40.703717, lon: -74.016094 });
  assert.ok(r.transports);
  assert.equal(r.autre, undefined);
  assert.doesNotMatch(T.texte(r).join('\n'), /à pied/);
  assert.match(appels[0], /steps=true/);
});

test('Nom de ligne qui répète le numéro (Annecy « Ligne 13 - … ») : non affiché ; « Ginza Line » gardé', () => {
  const { T } = charger();
  const leg = { mode: 'BUS', routeType: 3, routeShortName: '13', routeLongName: 'Ligne 13 - Colmyr / Piscine Patinoire', headsign: 'Piscine Patinoire', from: { name: 'Hotel De Ville' }, to: { name: 'Imperial' }, duration: 300, intermediateStops: [{}] };
  const j = l => ({ itineraries: [{ duration: 600, transfers: 0, legs: [l] }] });
  assert.equal(T.lireMotis(j(leg)).its[0].etapes[0].nomLigne, '');
  assert.equal(T.lireMotis(j(Object.assign({}, leg, { routeType: 1, routeShortName: 'G', routeLongName: 'Tokyo Metro Ginza Line' }))).its[0].etapes[0].nomLigne, 'Ginza Line');
});

/* ---------- Noms en anglais à côté des noms locaux (réponses réelles du 11/12/2026) ---------- */
test('Tokyo, Ginza Line : nom double des données « 田原町 Tawaramachi » séparé, sans appel en plus', async () => {
  const X = charger();
  const r = await trajet(X, 'tokyo');
  const [g] = transports(r);
  assert.equal(g.depuis, 'Tawaramachi');
  assert.equal(g.local.depuis, '田原町');
  assert.equal(g.direction, 'Shibuya');
  assert.equal(g.local.direction, '渋谷');        /* « (普通 Local) 渋谷 Shibuya » : sans le type de train */
  assert.equal(g.local.nomLigne, '銀座線');      /* « 東京メトロ銀座線 » sans la compagnie */
  assert.equal(g.lang, 'ja');
  assert.ok(!X.appels.some(u => /\/trip\?/.test(u)), 'aucun /trip : les noms latins sont déjà là');
  const B = X.T.bloc(r, { a: X.va('tokyo').a, b: X.va('tokyo').b });
  assert.match(B.details, /Monte à<\/small><b>Tawaramachi <span class="tr-loc" lang="ja">田原町<\/span><\/b>/);
  assert.match(B.details, /Direction<\/small><b>Shibuya <span class="tr-loc" lang="ja">渋谷<\/span>/);
  assert.match(B.details, /Ginza Line <span class="tr-loc" lang="ja">銀座線<\/span>/);
  assert.match(X.T.texte(r).join('\n'), /direction Shibuya \(渋谷\)/);
});

test('Tokyo, ligne Toei Shinjuku écrite en japonais seul : noms anglais demandés à /trip (language=en), local à côté', async () => {
  const X = charger();
  const r = await trajet(X, 'tokyo-toei');
  const trips = X.appels.filter(u => /\/trip\?/.test(u));
  assert.equal(trips.length, 1, 'un seul /trip : la ligne Toei (TX et Hanzōmon ont déjà leurs noms latins)');
  assert.match(trips[0], /language=en/);
  assert.equal(X.appels.filter(u => /\/plan\?/.test(u)).length, 1);
  assert.doesNotMatch(X.appels.find(u => /\/plan\?/.test(u)), /language=/, '/plan en langue locale');
  const s = transports(r).find(e => e.local && e.local.ligne === '新宿線');
  assert.ok(s, 'ligne Shinjuku');
  assert.equal(s.ligne, 'Shinjuku Line');
  assert.deepEqual([s.depuis, s.vers, s.direction, s.debut, s.fin], ['Iwamotocho', 'Kudanshita', 'Hashimoto', 'Motoyawata', 'Shinjuku']);
  assert.deepEqual([s.local.depuis, s.local.vers, s.local.direction], ['岩本町', '九段下', '橋本']);
  /* La marche de correspondance vers le même arrêt prend le même nom (Akihabara → Iwamotocho). */
  const w = r.etapes.find(e => e.mode === 'marche' && e.local && e.local.vers === '岩本町');
  assert.equal(w.vers, 'Iwamotocho');
  const B = X.T.bloc(r, { a: X.va('tokyo-toei').a, b: X.va('tokyo-toei').b });
  assert.match(B.details, /Monte à<\/small><b>Iwamotocho <span class="tr-loc" lang="ja">岩本町<\/span>/);
  assert.match(B.details, /Change à Akihabara <span class="tr-loc" lang="ja">秋葉原<\/span><\/b><span>5 min à pied jusqu'à Iwamotocho/);
  /* Gardé : la même ligne redemandée plus tard ne refait pas d'appel. */
  const n = X.appels.length;
  Object.keys(X.mem).filter(k => k.startsWith('tr1:t:')).forEach(k => delete X.mem[k]);
  await trajet(X, 'tokyo-toei');
  assert.equal(X.appels.filter(u => /\/trip\?/.test(u)).length, 1, 'noms anglais pris dans le cache');
  assert.equal(X.appels.length, n + 1, 'seul le /plan est refait');
});

test('Tokyo, bus Toei : arrêts sans nom latin dans les données → nom local seul, rien d\'inventé', async () => {
  const X = charger();
  const r = await trajet(X, 'tokyo-bus');
  const b = transports(r).find(e => e.mode === 'bus');
  assert.equal(b.depuis, '浅草雷門');
  assert.equal(b.vers, '浅草一丁目');
  assert.ok(!(b.local && (b.local.depuis || b.local.vers)), 'pas de doublon');
  assert.equal(b.direction, 'Ueno-Matsuzakaya (Ueno-Matsuzakaya Department Store)');   /* traduction GTFS du réseau */
  assert.equal(b.local.direction, '上野松坂屋前');
  assert.equal(b.ligne, '上23');
});

test('Écritures latines inchangées ; grec, cyrillique, coréen : nom double séparé', () => {
  const { T } = charger();
  const leg = (from, to) => ({ mode: 'SUBWAY', routeType: 1, routeShortName: '1', headsign: to, from: { name: from, tz: 'Asia/Seoul' }, to: { name: to }, duration: 300, intermediateStops: [] });
  const j = l => T.lireMotis({ itineraries: [{ duration: 600, transfers: 0, legs: [l] }] }).its[0].etapes[0];
  const p = j(leg('Gare Montparnasse', 'Châtillon - Montrouge'));
  assert.equal(p.depuis, 'Gare Montparnasse');
  assert.equal(p.local, undefined);
  const k = j(leg('시청 City Hall', '서울역 Seoul Station'));
  assert.deepEqual([k.depuis, k.local.depuis, k.vers, k.local.vers, k.lang], ['City Hall', '시청', 'Seoul Station', '서울역', 'ko']);
  const g = j(leg('Σύνταγμα / Syntagma', 'Πειραιάς'));
  assert.deepEqual([g.depuis, g.local.depuis, g.vers], ['Syntagma', 'Σύνταγμα', 'Πειραιάς']);
  assert.ok(!g.local.vers, 'aucun nom latin : le nom local seul');
});

test('Athènes : métro M3 sans couleur dans le GTFS → bleu Wikidata ; Tel-Aviv : « ville_destination » lisible', () => {
  const { T } = charger();
  /* Extraits réels de Transitous (Syntagma → Le Pirée, Jaffa → musée ANU, 12/12/2026). */
  const j = l => T.lireMotis({ itineraries: [{ duration: 1500, transfers: 0, legs: [Object.assign({ duration: 600, intermediateStops: [] }, l)] }] }).its[0].etapes[0];
  const m3 = j({ mode: 'SUBWAY', routeType: 1, routeShortName: 'M3', routeLongName: 'ΓΡΑΜΜΗ 3', headsign: 'ΔΗΜΟΤΙΚΟ ΘΕΑΤΡΟ', agencyName: 'Urban Rail Transport S.A.',
    from: { name: 'ΣΥΝΤΑΓΜΑ', tz: 'Europe/Athens' }, to: { name: 'ΠΕΙΡΑΙΑΣ' } });
  assert.deepEqual([m3.couleur, m3.nomCouleur, m3.depuis, m3.local], ['#10069F', 'bleu', 'ΣΥΝΤΑΓΜΑ', undefined]);
  /* Bus d'Athènes (autre réseau) : rien d'inventé. */
  assert.equal(j({ mode: 'BUS', routeType: 3, routeShortName: 'M3', agencyName: 'OASA', from: { name: 'Α' }, to: { name: 'Β' } }).couleur, undefined);
  const b = j({ mode: 'BUS', routeType: 3, routeShortName: '44', headsign: 'תל אביב יפו_קריית עתידים', agencyName: 'דן',
    from: { name: 'שוק הפשפשים/יפת', tz: 'Asia/Jerusalem' }, to: { name: 'דרך נמיר/יהודה המכבי' } });
  assert.equal(b.direction, 'תל אביב יפו - קריית עתידים');
  assert.equal(T.propre('Gare_du_Nord'), 'Gare_du_Nord', 'écriture latine inchangée');
  /* Le Caire : numéro de ligne « CTA 1090 » gardé ; un nom en capitales (Rome) toujours adouci. */
  assert.equal(T.propre('CTA 1090'), 'CTA 1090');
  assert.equal(T.propre('TERMINI (MA-MB-FS)'), 'Termini (MA-MB-FS)');
});

test('Bangkok : noms « thaï;anglais » des données (BMTA, Transitous) séparés ; JR Nara B67C2B = « marron »', () => {
  const { T } = charger();
  /* Extrait réel de Transitous (Grand Palais → Chatuchak, 14/12/2026). */
  const e = T.lireMotis({ itineraries: [{ duration: 1500, transfers: 0, legs: [{ mode: 'BUS', routeType: 3, routeShortName: 'M8', routeColor: 'ff0000',
    headsign: 'หมอชิต 2;Mo Chit 2', agencyName: 'องค์การขนส่งมวลชนกรุงเทพ (ขสมก.);Bangkok Mass Transit Authority',
    from: { name: 'สนามหลวง (ตรงข้ามศาลฎีกา);Sanamluang Stop.1', tz: 'Asia/Bangkok' },
    to: { name: '[จุดส่งผู้โดยสาร] สถานีกลางกรุงเทพอภิวัฒน์;[Drop off] Krung Thep Aphiwat Central Terminal' }, duration: 780, intermediateStops: [] }] }] }).its[0].etapes[0];
  assert.deepEqual([e.depuis, e.local.depuis, e.direction, e.local.direction, e.lang],
    ['Sanamluang Stop.1', 'สนามหลวง (ตรงข้ามศาลฎีกา)', 'Mo Chit 2', 'หมอชิต 2', 'th']);
  assert.equal(e.vers, '[Drop off] Krung Thep Aphiwat Central Terminal');
  assert.ok(!/;/.test(T.texte({ etapes: [e] }).join('')), 'plus de « ; » à l\'écran');
  assert.equal(T.nomCouleur('B67C2B'), 'marron');
});

test('Transitous : seulement au toucher (« Voir les lignes »), User-Agent avec nom, version et contact, plafond du jour', async () => {
  const X = charger();
  const t = X.va('paris2');
  const r = await X.T.itineraire(t.a, t.b, t.heure);
  assert.ok(!X.appels.some(u => /transitous/.test(u)), 'rien en faisant défiler');
  assert.equal(r.aDemander, true);
  assert.match(X.T.bloc(r, { a: t.a, b: t.b }).tete, /data-trlignes>🚇 Voir les lignes/);
  const r2 = await X.T.itineraire(t.a, t.b, t.heure, { demande: true });
  assert.equal(r2.source, 'transitous');
  const i = X.appels.findIndex(u => /transitous/.test(u));
  assert.match(X.entetes[i]['User-Agent'], /^EscaleApp\/\d+\.\d+ \(fr\.escale\.voyage; \S+\)$/);
  assert.ok(r2.attribution.some(a => a.lien === 'https://transitous.org/sources/'));
  assert.ok(r2.attribution.some(a => /OpenStreetMap/.test(a.texte) && /openstreetmap\.org\/copyright/.test(a.lien)));
  /* Ensuite, même sans toucher : servi par le cache (7 jours). */
  const n = X.appels.length;
  const r3 = await X.T.itineraire(t.a, t.b, t.heure);
  assert.equal(X.appels.length, n);
  assert.equal(r3.source, 'transitous');
  /* Plafond : au-delà de config.parJour calculs, plus d'appel (lien Google Maps). */
  const Y = charger();
  Y.T.config.parJour = 1;
  await trajet(Y, 'paris2');
  const u = Y.va('paris');
  const r4 = await Y.T.itineraire(u.a, u.b, u.heure, { demande: true });
  assert.equal(Y.appels.filter(x => /\/plan\?/.test(x)).length, 1);
  assert.equal(transports(r4).length, 0);
});

test('Tokyo : chiffres pleine chasse ramenés (« 高７１ » → « 高71 ») ; ligne Yūrakuchō C1A470 = « doré »', () => {
  const { T } = charger();
  assert.equal(T.propre('高７１'), '高71');
  assert.equal(T.nomCouleur('C1A470'), 'doré');
  assert.equal(T.nomCouleur('FF9500'), 'orange');
});
