// Charge les scripts de l'appli dans Node (sans téléphone) pour les tests.
const fs = require('fs'), path = require('path'), vm = require('vm');
const WWW = path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'www', 'js');
const CACHE = path.join(__dirname, 'cache'); fs.mkdirSync(CACHE, { recursive: true });
const crypto = require('crypto');
/* Réponses mises en cache sur disque : évite la limite de requêtes de Wikipédia pendant les essais. */
/* File d'attente commune à tous les essais lancés en même temps sur ce PC (plusieurs programmes node) :
   les demandes à Wikipédia / Wikivoyage / Wikidata partent UNE PAR UNE, espacées, comme le demandent leurs règles,
   et quand Wikimedia répond « trop de demandes », tout le monde attend ensemble au lieu d'insister. */
/* Une file par service (Wikipédia, Wikidata, Wikivoyage : limites séparées) ; l'écart s'adapte : il se resserre tant que
   tout passe, il double dès qu'un service demande de ralentir. */
const fileDe = u => { const h = /^https:\/\/([a-z.]+)\//.exec(String(u)); const s = h ? h[1].replace(/^(fr|en|www|query|commons|upload)\./, '') : 'autre'; return path.join(CACHE, '_file-' + s + '.json'); };
const dort = ms => new Promise(r => setTimeout(r, ms));
async function verrouiller(FILE, fn){
  const VERROU = FILE + '.verrou';
  for(;;){
    try { const fd = fs.openSync(VERROU, 'wx'); fs.closeSync(fd); break; }
    catch(e){ try { if(Date.now() - fs.statSync(VERROU).mtimeMs > 3000) fs.unlinkSync(VERROU); } catch(_){} await dort(15 + Math.random() * 30); }
  }
  try { return fn(); } finally { try { fs.unlinkSync(VERROU); } catch(_){} }
}
const lire = FILE => { try { return Object.assign({ prochain: 0, ecart: 150 }, JSON.parse(fs.readFileSync(FILE, 'utf8'))); } catch(e){ return { prochain: 0, ecart: 150 }; } };
async function tourWikimedia(u){
  const FILE = fileDe(u);
  const quand = await verrouiller(FILE, () => { const f = lire(FILE), q = Math.max(Date.now(), f.prochain); f.prochain = q + f.ecart; fs.writeFileSync(FILE, JSON.stringify(f)); return q; });
  if(quand > Date.now()) await dort(quand - Date.now());
}
function reussiteWikimedia(u){
  const FILE = fileDe(u);
  return verrouiller(FILE, () => { const f = lire(FILE); f.ecart = Math.max(100, Math.round(f.ecart * 0.97)); fs.writeFileSync(FILE, JSON.stringify(f)); });
}
function pauseWikimedia(u, ms){
  const FILE = fileDe(u);
  return verrouiller(FILE, () => { const f = lire(FILE); f.ecart = Math.min(3000, f.ecart * 2); f.prochain = Math.max(f.prochain, Date.now() + ms); fs.writeFileSync(FILE, JSON.stringify(f)); });
}
/* Copie locale officielle de Wikivoyage (dumps.wikimedia.org, dev/wikivoyage/pages.json) : le texte des guides
   est lu sur le disque, sans aucune demande à Wikivoyage. Page absente de la copie : on la demande en ligne. */
let WVL;
function wikivoyageLocal(u){
  const m = /^https:\/\/fr\.wikivoyage\.org\/w\/api\.php\?(.*)$/.exec(String(u));
  if(!m) return null;
  const q = new URLSearchParams(m[1]);
  if(q.get('action') !== 'parse' || q.get('prop') !== 'wikitext' || !q.get('page')) return null;
  if(WVL === undefined){ const f = path.join(__dirname, 'wikivoyage', 'pages.json'); WVL = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; }
  if(!WVL) return null;
  let titre = q.get('page').replace(/_/g, ' ').trim(); titre = titre.charAt(0).toUpperCase() + titre.slice(1);
  if(q.get('redirects') && WVL.redir[titre]) titre = WVL.redir[titre];
  const txt = WVL.pages[titre] != null ? WVL.pages[titre] : (!q.get('redirects') && WVL.redir[titre] ? '#REDIRECTION [[' + WVL.redir[titre] + ']]' : null);
  return txt == null ? null : new Response(JSON.stringify({ parse: { title: titre, pageid: 0, wikitext: txt } }), { status: 200 });
}
async function fetchCache(u, o = {}){
  const loc = wikivoyageLocal(u); if(loc) return loc;
  const fic = path.join(CACHE, crypto.createHash('md5').update(String(u) + (o && o.body ? '|' + String(o.body) : '')).digest('hex') + '.txt');
  if(fs.existsSync(fic)){ const t = fs.readFileSync(fic, 'utf8'); if(!t.startsWith('{"error"')) return new Response(t, { status: 200 }); }
  const wm = /^https:\/\/[a-z.]*(wikipedia|wikivoyage|wikidata|wikimedia)\.org\//.test(String(u));
  let r, t;
  for(let essai = 0; ; essai++){
    if(wm) await tourWikimedia(u);
    /* En essai, une demande qui patiente dans la file ne doit pas être coupée par le délai de l'appli. */
    const oo = wm ? Object.assign({}, o, { signal: AbortSignal.timeout(30000) }) : o;
    r = await fetch(u, Object.assign({}, oo, { headers: Object.assign({ 'User-Agent': 'EscaleApp/1.2 (essais sur ordinateur)' }, oo.headers || {}) }));
    t = r.ok ? await r.text() : '';
    const occupe = r.status === 429 || r.status === 503 || (r.ok && /^\{"error":\{"code":"[^"]*(busy|ratelimit|maxlag|toomany)/i.test(t));
    if(wm && !occupe) await reussiteWikimedia(u);
    if(!wm || !occupe || essai >= 6) break;
    /* Wikimedia demande de ralentir : TOUS les essais en cours sur ce PC font une pause ensemble. */
    const ra = +r.headers.get('retry-after') || 0;
    await pauseWikimedia(u, Math.max(ra * 1000, 4000 * (essai + 1)));
  }
  if(!r.ok) return r; if(!t.startsWith('{"error"') && !/^\s*</.test(t)) fs.writeFileSync(fic, t); return new Response(t, { status: 200 });
}
function charger(files, extra = []){
  const mem = {};
  const ctx = {
    console, AbortController, fetch: fetchCache, Response, setTimeout, clearTimeout, Intl, Date, Math, JSON, Promise, URL,
    localStorage: {
      getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); },
      removeItem: k => { delete mem[k]; }, key: i => Object.keys(mem)[i], get length(){ return Object.keys(mem).length; }
    }
  };
  /* Clé Geoapify des essais : la même que l'appli (cles/geoapify.txt), jamais affichée. */
  const fg = path.join(__dirname, '..', 'cles', 'geoapify.txt');
  ctx.process = { env: { GEOAPIFY: fs.existsSync(fg) ? fs.readFileSync(fg, 'utf8').trim() : '' } };
  ctx.window = ctx; ctx.document = { addEventListener(){}, querySelector(){ return null; }, querySelectorAll(){ return []; } }; ctx.navigator = { onLine: true };
  vm.createContext(ctx);
  const aide = files.includes('voyage.js') ? "const esc = s => String(s == null ? '' : s).replace(/[&<>\"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', \"'\": '&#39;' }[c]));\n" : '';
  const src = aide + files.map(f => fs.readFileSync(path.join(WWW, f), 'utf8')).join('\n;\n') +
    '\n;globalThis.__x = { PAYS, LANGUES, IDEES, Api, Guide, Store, distKm, ' + (files.includes('plan.js') ? 'Plan, ' : '') + extra.map(x => x + ', ').join('') + 'drapeau };';
  vm.runInContext(src, ctx, { filename: 'escale.js' });
  return ctx.__x;
}
module.exports = { charger };
