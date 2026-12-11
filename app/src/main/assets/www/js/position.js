/* Escale — « Je suis ici » sur les cartes : point bleu, cercle de précision, cap de la boussole.
   La position reste sur le téléphone : elle n'est envoyée nulle part. */
'use strict';

/* Tuiles OpenStreetMap nettes sur écran haute densité, sans tout charger en double :
   jusqu'au zoom 16, tuiles normales ; à partir de 16, tuiles du niveau au-dessus (2× plus nettes).
   Zoom 20 permis : la tuile 19 (la plus fine du serveur) est agrandie au lieu de bloquer. */
function tuilesOSM(map){
  const url = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  const attribution = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
  map.setMaxZoom(20);
  if((window.devicePixelRatio || 1) < 1.5) return L.tileLayer(url, { maxZoom: 20, maxNativeZoom: 19, className: 'tuiles', attribution }).addTo(map);
  L.tileLayer(url, { maxZoom: 16, className: 'tuiles', attribution }).addTo(map);
  return L.tileLayer(url, { minZoom: 16, maxZoom: 20, maxNativeZoom: 18, tileSize: 128, zoomOffset: 1, className: 'tuiles', attribution }).addTo(map);
}

const Moi = (() => {
  const cartes = new Set();
  let id = null, der = null, cap = null, veille = null, approxDit = false, refusDit = false;
  const visible = C => C.map.getContainer().isConnected && C.map.getContainer().offsetParent !== null;
  const precise = () => der && der.acc <= 150;

  function dessiner(C){
    if(!der || !visible(C)) return;
    const ll = [der.lat, der.lon];
    if(!C.point){
      C.cercle = L.circle(ll, { radius: der.acc, color: '#2E6BFF', weight: 1, opacity: .5, fillColor: '#2E6BFF', fillOpacity: .12, interactive: false }).addTo(C.map);
      C.point = L.marker(ll, { interactive: false, keyboard: false, zIndexOffset: 1000, icon: L.divIcon({ className: 'moi', html: '<i class="moi-cone"></i><b></b>', iconSize: [24, 24], iconAnchor: [12, 12] }) }).addTo(C.map);
    } else { C.cercle.setLatLng(ll).setRadius(der.acc); C.point.setLatLng(ll); }
    tourner(C);
    if(C.attente || C.suivre){ C.attente = false; C.map.setView(ll, C.suivre ? C.map.getZoom() : precise() ? Math.max(C.map.getZoom(), 18) : 14); }
  }
  function tourner(C){
    const e = C.point && C.point.getElement();
    if(!e) return;
    e.classList.toggle('cap', cap != null);
    if(cap != null) e.firstChild.style.transform = 'rotate(' + Math.round(cap) + 'deg)';
  }
  function maj(p){
    der = { lat: p.coords.latitude, lon: p.coords.longitude, acc: Math.max(3, p.coords.accuracy || 50), t: Date.now() };
    if(der.acc > 1000 && !approxDit){ approxDit = true; toast('Position approximative (≈ ' + Math.round(der.acc / 1000) + ' km) : choisis « précise » dans les réglages Android de l\'appli'); }
    cartes.forEach(dessiner);
  }
  function erreur(e){
    if(e && e.code === 1){ arreter(); if(!refusDit){ refusDit = true; toast('Autorise la localisation pour te voir sur la carte'); } }
    else if(e && e.code === 2) toast('Position introuvable : active la localisation du téléphone');
    /* code 3 (trop long) : le suivi continue tout seul. */
  }
  let rendu = 0;
  function boussole(e){
    const a = e.alpha;
    if(a == null) return;
    cap = (360 - a) % 360;
    if(!rendu) rendu = requestAnimationFrame(() => { rendu = 0; cartes.forEach(tourner); });
  }
  function demarrer(){
    if(id != null || !navigator.geolocation) return;
    id = navigator.geolocation.watchPosition(maj, erreur, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
    window.addEventListener('deviceorientationabsolute', boussole);
    if(!veille) veille = setInterval(nettoyer, 3000);
  }
  function arreter(){
    if(id != null) navigator.geolocation.clearWatch(id);
    id = null;
    window.removeEventListener('deviceorientationabsolute', boussole);
    if(veille){ clearInterval(veille); veille = null; }
  }
  /* Plus aucune carte à l'écran (onglet changé, écran quitté) : on coupe le GPS. */
  function nettoyer(){
    cartes.forEach(C => { if(!C.map.getContainer().isConnected) cartes.delete(C); });
    if(![...cartes].some(visible)) arreter();
  }
  document.addEventListener('visibilitychange', () => { if(document.hidden) arreter(); else if([...cartes].some(visible) && dejaPermis) demarrer(); });

  let dejaPermis = false;
  async function permis(){
    if(dejaPermis) return true;
    try { if(window.Android && Android.positionPermise) return dejaPermis = !!Android.positionPermise(); } catch(e){}
    try { dejaPermis = !!navigator.permissions && (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted'; } catch(e){}
    return dejaPermis;
  }

  /* Branche une carte Leaflet : bouton ◎ (1er appui : me centrer ; 2e : me suivre). */
  function attacher(map){
    if(!navigator.geolocation || !map || map.__moi) return;
    const C = map.__moi = { map, point: null, cercle: null, suivre: false, attente: false };
    cartes.add(C);
    const Btn = L.Control.extend({ options: { position: 'topright' }, onAdd(){
      const b = L.DomUtil.create('button', 'moi-btn');
      b.type = 'button'; b.textContent = '◎'; b.setAttribute('aria-label', 'Me situer sur la carte');
      L.DomEvent.disableClickPropagation(b);
      b.addEventListener('click', () => {
        dejaPermis = true;
        if(id == null) demarrer();
        if(!der){ C.attente = true; toast('Je cherche où tu es…'); return; }
        const pres = C.map.getCenter().distanceTo([der.lat, der.lon]) < 15;
        C.suivre = pres && !C.suivre;
        b.classList.toggle('on', C.suivre);
        if(C.suivre) toast('Je te suis sur la carte');
        C.attente = true; dessiner(C);
      });
      C.btn = b;
      return b;
    } });
    map.addControl(new Btn());
    map.on('dragstart', () => { if(C.suivre){ C.suivre = false; C.btn && C.btn.classList.remove('on'); } });
    if(der) dessiner(C);
    /* Localisation déjà permise : le point apparaît tout seul ; sinon, rien sans un appui sur ◎. */
    permis().then(ok => { if(ok && visible(C)) demarrer(); });
  }

  /* Dernière position précise et récente (pour « autour de moi »), sinon null. */
  function recente(maxMs = 120000, maxAcc = 100){ return der && Date.now() - der.t < maxMs && der.acc <= maxAcc ? { lat: der.lat, lon: der.lon, acc: der.acc } : null; }

  return { attacher, recente, arreter };
})();
