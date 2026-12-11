/* Escale — outils de base, état, navigation (chargé en premier des écrans). */
'use strict';

/* ================= Outils de base ================= */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NATIF = typeof window.Android !== 'undefined';

const ACT = { main: new Map(), sheet: new Map() };
let actN = 0;
/* Attache une action à un élément : <button ${act(() => ...)}> */
function act(fn, scope = 'main'){ const id = 'a' + (++actN); ACT[scope].set(id, fn); return `data-a="${id}"`; }
function onIn(fn, scope = 'main'){ const id = 'i' + (++actN); ACT[scope].set(id, fn); return `data-i="${id}"`; }
const trouverAct = id => ACT.sheet.get(id) || ACT.main.get(id);
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]');
  if(!el) return;
  const f = trouverAct(el.dataset.a);
  if(f){ tap(); f(el, e); }
});
document.addEventListener('input', e => { const el = e.target.closest('[data-i]'); if(el){ const f = trouverAct(el.dataset.i); if(f) f(el, e); } });
document.addEventListener('change', e => { const el = e.target.closest('[data-i]'); if(el && (el.type === 'date' || el.tagName === 'SELECT')){ const f = trouverAct(el.dataset.i); if(f) f(el, e); } });

function tap(){ try { if(NATIF && Android.tap) Android.tap(); } catch(e){} }
function ouvrir(url){ if(NATIF) Android.open(url); else window.open(url, '_blank'); }
function partager(txt){
  if(NATIF) return Android.share(txt);
  if(navigator.share) return navigator.share({ text: txt }).catch(() => {});
  navigator.clipboard && navigator.clipboard.writeText(txt); toast('Copié !');
}
function parler(txt, lang){
  if(NATIF && Android.speak) return Android.speak(txt, lang);
  try { const u = new SpeechSynthesisUtterance(txt); u.lang = lang; speechSynthesis.speak(u); } catch(e){}
}
let toastT;
function toast(msg, annuler){
  const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT);
  if(annuler){ const b = document.createElement('button'); b.className = 'tannul'; b.textContent = 'Annuler'; b.onclick = () => { tap(); t.hidden = true; annuler(); }; t.appendChild(b); }
  toastT = setTimeout(() => t.hidden = true, annuler ? 5000 : 2600);
}
/* Le vrai motif d'un échec, en clair. */
function erreurTxt(e){
  const s = String(e && e.message || e || '');
  if(navigator.onLine === false) return 'Pas de connexion internet';
  if(/429|busy|toomany|ratelimit/i.test(s)) return 'Service très demandé : réessaie dans une minute';
  if(/abort|timeout/i.test(s)) return 'Le service met trop de temps à répondre';
  return 'Service indisponible pour l\'instant';
}
/* Fond coloré propre à chaque pays, quand il n'y a pas (encore) de photo. */
function fondPays(cc){
  const h = [...String(cc || 'XX')].reduce((s, c) => s * 31 + c.charCodeAt(0), 7) % 360;
  return `background:linear-gradient(135deg,hsl(${h} 58% 46%),hsl(${(h + 45) % 360} 62% 28%))`;
}
/* Photos de Wikimedia : la taille standard juste au-dessus du besoin (les autres sont refusées).
   120-330 : vignettes ; 500 : petites cartes ; 960 : fiches et cartes ; 1280 : grande photo du haut. */
const TAILLES_PH = [120, 250, 330, 500, 960, 1280, 1920];
function taillePhoto(u, w){
  if(!u || typeof u !== 'string' || !/^https:\/\/(upload|thumb|commons)\.wikimedia\.org\//.test(u)) return u;
  const t = TAILLES_PH.find(x => x >= w) || 1920;
  /* Miniatures : servies par thumb.wikimedia.org (upload.wikimedia.org/…/thumb refuse vite les rafales : 429). */
  if(/\/thumb\//.test(u)) return u.replace(/^https:\/\/upload\./, 'https://thumb.').replace(/\/((?:lossy-)?page\d+-)?\d+px-(?=[^/]*$)/, (m, pg) => '/' + (pg || '') + t + 'px-');
  const m = u.match(/^https:\/\/(?:upload|thumb)\.wikimedia\.org(\/wikipedia\/[^/]+\/)([0-9a-f]\/[0-9a-f]{2}\/)([^/?#]+\.(?:jpe?g|png|gif|webp))(\?[^#]*)?$/i);
  if(m) return 'https://thumb.wikimedia.org' + m[1] + 'thumb/' + m[2] + m[3] + '/' + t + 'px-' + m[3] + (m[4] || '');
  if(/\/wiki\/Special:FilePath\//.test(u)) return lienDirect(u, t) || (/[?&]width=\d+/.test(u) ? u.replace(/([?&]width=)\d+/, '$1' + t) : u + (u.includes('?') ? '&' : '?') + 'width=' + t);
  return u;
}
/* Special:FilePath (2 redirections, ~230 ms) → lien direct de la miniature, calculé comme Wikimedia :
   thumb/<a>/<ab>/<Fichier>/<W>px-<Fichier>, a et ab = début du MD5 du nom. */
const encWM = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
function nomCommons(u){
  const m = /\/wiki\/Special:FilePath\/([^?#]+)/.exec(u || '');
  if(!m) return null;
  let n; try { n = decodeURIComponent(m[1]); } catch(e){ return null; }
  n = n.normalize('NFC').replace(/[ _]+/g, '_').replace(/^_+|_+$/g, '');
  return n ? n.charAt(0).toUpperCase() + n.slice(1) : null;
}
function lienDirect(u, t){
  const n = nomCommons(u);
  if(!n || /[/#?]/.test(n)) return null;
  const ext = (n.split('.').pop() || '').toLowerCase(), h = md5(n), e = encWM(n);
  const fin = /^(jpe?g|png|gif|webp)$/.test(ext) ? t + 'px-' + e : /^tiff?$/.test(ext) ? 'lossy-page1-' + t + 'px-' + e + '.jpg' : null;
  return fin ? `https://thumb.wikimedia.org/wikipedia/commons/thumb/${h[0]}/${h.slice(0, 2)}/${e}/${fin}` : null;
}
/* MD5 (texte UTF-8 → 32 caractères hexadécimaux). */
function md5(s){
  const b = new TextEncoder().encode(s), n = ((b.length + 8 >> 6) + 1) * 16, x = new Array(n).fill(0);
  for(let i = 0; i < b.length; i++) x[i >> 2] |= b[i] << (i % 4 * 8);
  x[b.length >> 2] |= 0x80 << (b.length % 4 * 8); x[n - 2] = b.length * 8;
  const K = [], R = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  for(let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0;
  let a0 = 0x67452301, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476;
  for(let k = 0; k < n; k += 16){
    let A = a0, B = b0, C = c0, D = d0;
    for(let i = 0; i < 64; i++){
      let F, g;
      if(i < 16){ F = (B & C) | (~B & D); g = i; }
      else if(i < 32){ F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if(i < 48){ F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      const r = R[(i >> 4) * 4 + i % 4], v = (A + F + K[i] + x[k + g]) | 0;
      A = D; D = C; C = B; B = (B + ((v << r) | (v >>> (32 - r)))) | 0;
    }
    a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
  }
  return [a0, b0, c0, d0].map(v => [0, 8, 16, 24].map(s => ((v >>> s) & 255).toString(16).padStart(2, '0')).join('')).join('');
}
/* Photo d'origine (pas une miniature) : sa vraie largeur n'est connue qu'une fois chargée. */
const photoOrigine = u => /^https:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/[^/]+\/[0-9a-f]\/[0-9a-f]{2}\/[^/?#]+(\?|$)/.test(u || '');
/* Photos des carrousels : <img data-src> chargée seulement à l'approche (loading=lazy ne joue pas à l'horizontale). */
const OBS_PH = new WeakMap();
let obsPhPage = null;
function photosDifferees(racine){
  (racine || document).querySelectorAll('img[data-src]').forEach(i => {
    if(i.__obs) return;
    i.__obs = 1;
    const go = im => { im.src = im.dataset.src; im.removeAttribute('data-src'); };
    if(typeof IntersectionObserver === 'undefined') return go(i);
    const root = i.closest('.hs');
    let o = root ? OBS_PH.get(root) : obsPhPage;
    if(!o){
      o = new IntersectionObserver(es => es.forEach(e => { if(e.isIntersecting){ o.unobserve(e.target); go(e.target); } }), { root, rootMargin: root ? '0px 320px' : '400px 0px' });
      if(root) OBS_PH.set(root, o); else obsPhPage = o;
    }
    o.observe(i);
  });
}
/* Fondu à l'arrivée de chaque photo (classe .ok), sans attribut onload (CSP). */
document.addEventListener('load', e => { if(e.target.tagName === 'IMG') e.target.classList.add('ok'); }, true);
/* Lien direct refusé (nom de fichier mal deviné) : une seconde chance par Special:FilePath. */
document.addEventListener('error', e => {
  const i = e.target;
  if(i.tagName !== 'IMG' || i.__fp) return;
  const m = /^https:\/\/thumb\.wikimedia\.org\/wikipedia\/commons\/thumb\/[0-9a-f]\/[0-9a-f]{2}\/([^/]+)\/(?:lossy-page1-)?(\d+)px-/.exec(i.currentSrc || i.src || '');
  if(!m) return;
  i.__fp = 1;
  try { i.src = 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(decodeURIComponent(m[1])) + '?width=' + m[2]; } catch(x){}
}, true);
function photosPretes(racine){ (racine || document).querySelectorAll('img:not(.ok)').forEach(i => { if(i.complete && i.naturalWidth) i.classList.add('ok'); }); }
/* Leaflet (144 Ko) n'est pas utile à l'ouverture : il se charge juste après le premier affichage. */
const leafletPret = new Promise(ok => {
  const go = () => { if(typeof L !== 'undefined') return ok(); const s = document.createElement('script'); s.src = 'lib/leaflet.js'; s.onload = s.onerror = () => ok(); document.head.appendChild(s); };
  const plusTard = () => requestAnimationFrame(() => setTimeout(go, 30));
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', plusTard); else plusTard();
});
/* Le téléphone garde les photos des voyages pour de bon (hors ligne) : groupe → liste d'adresses. */
function garderPhotos(groupe, urls){
  try {
    if(!NATIF || !Android.photosGarder) return;
    const l = [...new Set(urls.filter(Boolean).map(u => { try { return new URL(u, location.href).href; } catch(e){ return ''; } }).filter(Boolean))];
    Android.photosGarder(groupe, l.join('\n'));
  } catch(e){}
}
/* Bandeau « hors ligne » : ce qui a déjà été vu reste lisible. */
function bandeauReseau(){
  let b = $('#horsligne');
  if(navigator.onLine !== false){ if(b) b.remove(); return; }
  if(b) return;
  b = document.createElement('div'); b.id = 'horsligne'; b.setAttribute('role', 'status');
  b.textContent = '📴 Hors ligne : tu vois ce qui a déjà été chargé';
  document.body.appendChild(b);
}
window.addEventListener('online', bandeauReseau); window.addEventListener('offline', bandeauReseau);
const mouvementReduit = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Dates */
const auj = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const dIso = s => { const [y, m, j] = s.split('-').map(Number); return new Date(y, m - 1, j); };
const plusJ = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const ecart = (a, b) => Math.round((b - a) / 864e5);
const jourFr = d => d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
const jourLong = d => d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const nb = (n, d = 0) => Number(n).toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: d });
const pluriel = (n, s, p) => n + ' ' + (n > 1 ? (p || s + 's') : s);

/* ================= État ================= */
const S = {
  profil: Store.get('profil', null),
  trips: Store.get('trips', []),
  favs: Store.get('favs', {}),
  destFavs: Store.get('destFavs', []),
  duree: Store.get('duree', 'w'),
  humeur: null,
  avant: Store.get('avant', {})
};
/* Enregistrement groupé (pas à chaque lettre tapée), et forcé quand l'appli passe en arrière-plan. */
let sauverT = 0;
function sauverMaintenant(){ clearTimeout(sauverT); sauverT = 0; Store.set('trips', S.trips); Store.set('favs', S.favs); Store.set('destFavs', S.destFavs); Store.set('profil', S.profil); Store.set('duree', S.duree); Store.set('avant', S.avant); if(typeof rappelsSync === 'function') rappelsSync(); }
function sauver(){ clearTimeout(sauverT); sauverT = setTimeout(sauverMaintenant, 300); }
document.addEventListener('visibilitychange', () => { if(document.hidden && sauverT) sauverMaintenant(); });
window.addEventListener('pagehide', () => { if(sauverT) sauverMaintenant(); });
const dureeJours = k => k === 'p' ? 10 : (DUREES.find(d => d[0] === k) || DUREES[2])[2];
const dureeNom = j => j === 1 ? 'Une journée' : j === 2 ? '2 jours' : j === 3 ? 'Un week-end' : j === 7 ? 'Une semaine' : j + ' jours';

/* ================= Navigation ================= */
const Nav = {
  tab: 'explorer', stack: [],
  go(name, p = {}){ Nav.stack.push({ name, p, y: 0 }); Nav.render(); window.scrollTo(0, 0); },
  remplacer(name, p = {}){ Nav.stack[Nav.stack.length - 1] = { name, p, y: 0 }; Nav.render(); },
  back(){
    if(!$('#sheet').hidden){ fermerSheet(); return true; }
    if(Nav.stack.length > 1){ Nav.stack.pop(); Nav.render(true); const y = Nav.stack[Nav.stack.length - 1].y || 0; requestAnimationFrame(() => window.scrollTo(0, y)); return true; }
    if(Nav.tab !== 'explorer'){ Nav.onglet('explorer'); return true; }
    return false;
  },
  onglet(t){
    Nav.tab = t;
    document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    Nav.stack = [{ name: t, p: {} }]; Nav.render(); window.scrollTo(0, 0);
  },
  courant(){ return Nav.stack[Nav.stack.length - 1]; },
  render(back){
    const c = Nav.courant();
    ACT.main.clear();
    ABOS.splice(0).forEach(([st, f]) => st.subs.delete(f));
    const app = $('#app');
    app.innerHTML = '';
    const el = document.createElement('div');
    el.className = 'screen' + (back ? ' back' : '');
    app.appendChild(el);
    document.body.classList.toggle('focus', !['explorer', 'voyages', 'outils'].includes(c.name));
    /* Écrans avec une grande photo en haut : icônes blanches dans la barre d'état. */
    colle = null; voile = null; document.body.classList.remove('defile');
    try { if(NATIF && Android.bars) Android.bars(!['dest', 'trip'].includes(c.name)); } catch(e){}
    (Ecrans[c.name] || Ecrans.explorer)(el, c.p);
  }
};
let colle = null, scrollRaf = 0;
const ABOS = [];
function abonner(st, f){ if(!f) return; st.subs.add(f); ABOS.push([st, f]); }
/* Défilement : un seul calcul par image affichée, sans relire les styles. */
let voile = null;
window.addEventListener('scroll', () => {
  if(scrollRaf) return;
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = 0;
    const c = Nav.courant(); if(c) c.y = window.scrollY;
    /* Onglets collés en haut : fond plein derrière la barre d'état et icônes sombres. */
    const t = document.querySelector('#app .tabs');
    if(!t){
      /* Sans onglets : un fond derrière la barre d'état dès que le contenu passe dessous. */
      const h = document.querySelector('#app .hero');
      const v = h ? window.scrollY > h.offsetHeight - 60 : window.scrollY > 8;
      if(v !== voile){ voile = v; document.body.classList.toggle('defile', v); if(h) try { if(NATIF && Android.bars) Android.bars(v); } catch(e){} }
      return;
    }
    if(t._top == null) t._top = parseFloat(getComputedStyle(t).top) || 0;
    const s = t.getBoundingClientRect().top <= t._top + 0.5 && window.scrollY > 40;
    if(s !== colle){ colle = s; t.classList.toggle('stuck', s); try { if(NATIF && Android.bars) Android.bars(s); } catch(e){} }
  });
}, { passive: true });
window.escBack = () => Nav.back();
document.querySelectorAll('#nav button').forEach(b => b.addEventListener('click', () => { tap(); Nav.onglet(b.dataset.tab); }));

/* Feuille qui monte du bas */
function ouvrirSheet(html, apres){
  /* Texte déjà prêt : ses boutons sont enregistrés juste avant l'appel, on ne garde que ceux-là. */
  if(typeof html === 'function') ACT.sheet.clear();
  else { const gardes = new Set((html.match(/data-[ai]="([ai]\d+)"/g) || []).map(m => m.split('"')[1])); [...ACT.sheet.keys()].forEach(k => { if(!gardes.has(k)) ACT.sheet.delete(k); }); }
  const s = $('#sheet');
  /* Même feuille redessinée (un choix coché) : on garde l'endroit où l'on était. */
  const card = s.querySelector('.sheet-card'), meme = !s.hidden && s.__src === html, y = card.scrollTop;
  s.__src = html;
  s.querySelector('.sheet-body').innerHTML = typeof html === 'function' ? html() : html;
  s.hidden = false;
  card.scrollTop = meme ? y : 0;
  if(apres) apres(s.querySelector('.sheet-body'));
}
function fermerSheet(){ $('#sheet').hidden = true; ACT.sheet.clear(); }
$('#sheet .sheet-bg').addEventListener('click', fermerSheet);
/* Glisser vers le bas pour fermer */
(() => {
  const card = $('#sheet .sheet-card'); let y0 = null, dy = 0;
  card.addEventListener('touchstart', e => { if(card.scrollTop <= 0) y0 = e.touches[0].clientY; }, { passive: true });
  card.addEventListener('touchmove', e => { if(y0 == null) return; dy = e.touches[0].clientY - y0; if(dy > 0) card.style.transform = `translateY(${dy}px)`; }, { passive: true });
  card.addEventListener('touchend', () => { if(y0 != null && dy > 110) fermerSheet(); card.style.transform = ''; y0 = null; dy = 0; });
})();

/* Confettis (création d'un voyage) */
function confettis(){
  if(mouvementReduit()) return;
  const c = $('#confetti'), x = c.getContext('2d');
  c.width = innerWidth * devicePixelRatio; c.height = innerHeight * devicePixelRatio;
  /* Tout le canevas est effacé (en pixels réels), même si la fenêtre change de taille entre-temps (clavier, feuille). */
  const effacer = () => { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); };
  const cols = ['#FF5A36', '#FFC23D', '#14B38E', '#2E6BFF', '#8C6CFF', '#FF6FA5'];
  const P = Array.from({ length: 140 }, () => ({ x: innerWidth / 2 + (Math.random() - .5) * 80, y: innerHeight * .45, vx: (Math.random() - .5) * 13, vy: -Math.random() * 15 - 4, r: Math.random() * 6 + 4, c: cols[Math.random() * 6 | 0], a: Math.random() * 6, va: (Math.random() - .5) * .4 }));
  let t = 0;
  (function f(){
    effacer();
    P.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += .42; p.vx *= .99; p.a += p.va; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); x.restore(); });
    if(++t < 150) requestAnimationFrame(f); else effacer();
  })();
}

/* La marque : l'avion en papier qui décolle vers le soleil, sur un fond corail. */
const LOGO = '<svg class="logo" viewBox="18 18 72 72" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF7A45"/><stop offset="1" stop-color="#FF3D5E"/></linearGradient></defs><rect x="18" y="18" width="72" height="72" rx="20" fill="url(#lg)"/><circle cx="76" cy="30" r="7" fill="#FFC23D"/><path fill="#fff" d="M33,55 L76,37 L52,61 Z"/><path fill="#fff" fill-opacity=".82" d="M52,61 L76,37 L63,74 Z"/><path fill="#fff" fill-opacity=".6" d="M52,61 L55,71 L59,66 Z"/><path fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="3" stroke-linecap="round" d="M30,72 Q36,70 40,66 M45,74 Q47,73 48,71"/></svg>';
/* L'avion en papier seul (sans fond), couleur du texte du bouton : pour « Créer mon voyage ». */
const AVION = '<svg class="avion" width="18" height="18" viewBox="30 34 48 42" aria-hidden="true"><path fill="currentColor" d="M33,55 L76,37 L52,61 Z"/><path fill="currentColor" fill-opacity=".82" d="M52,61 L76,37 L63,74 Z"/><path fill="currentColor" fill-opacity=".6" d="M52,61 L55,71 L59,66 Z"/></svg>';
const SIGNATURE = 'Pars léger, Escale prépare le reste.';
const ICONES = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.6-9 9-9 9z"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 8l5-5 5 5M5 14v5h14v-5"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>'
};
const COULEURS = ['#C73E1D', '#2E6BFF', '#0B7A60', '#6E4FE0', '#B8337A', '#8A6200', '#0B7F8C'];

/* Accessibilité : un nom lisible pour chaque bouton à icône, et l'état des interrupteurs (lecteur d'écran). */
(function(){
  const NOMS = { '✕': 'Retirer', '−': 'Moins', '-': 'Moins', '+': 'Plus', '⇄': 'Inverser', '⋯': "Plus d'options", '‹': 'Retour', '×': 'Fermer' };
  const nommer = racine => {
    racine.querySelectorAll('button:not([aria-label])').forEach(b => {
      const txt = b.textContent.trim();
      if(NOMS[txt]) b.setAttribute('aria-label', NOMS[txt]);
      else if(!txt && b.classList.contains('hbtn')) b.setAttribute('aria-label', b.classList.contains('l') ? 'Retour' : b.classList.contains('fav') || /fav/.test(b.className) ? 'Coup de cœur' : b.classList.contains('r') ? "Plus d'options" : 'Action');
    });
    racine.querySelectorAll('.tgl,.check').forEach(b => { b.setAttribute('role', b.classList.contains('tgl') ? 'switch' : 'checkbox'); b.setAttribute('aria-checked', b.classList.contains('on') ? 'true' : 'false'); });
    racine.querySelectorAll('input:not([aria-label])').forEach(i => { if(i.placeholder) i.setAttribute('aria-label', i.placeholder); });
  };
  let attente = 0;
  new MutationObserver(() => { cancelAnimationFrame(attente); attente = requestAnimationFrame(() => { nommer(document.body); photosDifferees(document.body); photosPretes(document.body); }); }).observe(document.body, { childList: true, subtree: true });
})();

/* Lien vers l'article du guide (licence CC BY-SA : on cite la page d'origine). */
function lienGuide(st, portee = 'main'){
  const g = st && st.data && st.data.guide;
  return g && g.title ? `<button class="lien-in" ${act(() => ouvrir('https://fr.wikivoyage.org/wiki/' + encodeURIComponent(g.title.replace(/ /g, '_'))), portee)}>Wikivoyage « ${esc(g.title)} »</button>` : 'Wikivoyage';
}
/* Barre d'onglets : un fondu à droite tant qu'il reste des onglets cachés de ce côté. */
function ongletsFondu(tb){
  if(!tb) return;
  const maj = () => tb.classList.toggle('suite', tb.scrollLeft + tb.clientWidth < tb.scrollWidth - 4);
  tb.addEventListener('scroll', maj, { passive: true });
  /* La barre rétrécit quand elle se colle en haut (flèche retour) ou quand l'écran tourne. */
  if(typeof ResizeObserver !== 'undefined') new ResizeObserver(maj).observe(tb);
  else window.addEventListener('resize', maj);
  requestAnimationFrame(maj);
}
/* Remplit les petites mentions « © Auteur · licence » des grandes photos (sans adresse web). */
function creditsPhotos(racine){
  (racine || document).querySelectorAll('.phcred[data-ph]:not([data-ok])').forEach(s => {
    s.dataset.ok = '1';
    creditPhoto(s.dataset.ph).then(cr => {
      if(!cr) return;
      const aut = String(cr.auteur || '').replace(/\s*\([^)]*(https?:|www\.)[^)]*\)?/gi, '').replace(/https?:\/\/\S+|www\.\S+/gi, '').replace(/\s+(and|et)\s*$/i, '').replace(/\(\s*\)/g, '').replace(/\s{2,}/g, ' ').trim();
      s.textContent = '© ' + ([aut, cr.licence].filter(Boolean).join(' · ') || 'Wikimedia Commons');
      s.onclick = e => { e.stopPropagation(); ouvrir(cr.page); };
      s.setAttribute('role', 'link');
    });
  });
}
