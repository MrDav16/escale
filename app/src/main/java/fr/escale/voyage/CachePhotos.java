package fr.escale.voyage;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Photos de Wikimedia gardées sur le téléphone (dossier privé de l'appli, rien n'est envoyé ailleurs).
 * - Une photo déjà vue se relit sur place, même sans réseau, sans redirection ni attente.
 * - Une photo absente est chargée par le navigateur (rapide), et copiée ici en arrière-plan
 *   (pour un lien « Special:FilePath », par le lien direct de la miniature).
 * - Les photos des voyages enregistrés ne sont jamais effacées ; les autres le sont, des plus anciennes
 *   aux plus récentes, au-delà de 150 Mo.
 */
final class CachePhotos {
    private static final long MAX = 150L * 1024 * 1024;
    private static final int[] TAILLES = {120, 250, 330, 500, 960, 1280, 1920};

    private final File dir;
    private final String ua;
    private final SharedPreferences prefs;
    private final ExecutorService pool = Executors.newFixedThreadPool(3);
    private final ConcurrentHashMap<String, Future<?>> enCours = new ConcurrentHashMap<>();
    private final AtomicInteger ecrits = new AtomicInteger();
    private volatile Set<String> gardes = null;

    CachePhotos(Context ctx, String userAgent) {
        dir = new File(ctx.getFilesDir(), "photos");
        //noinspection ResultOfMethodCallIgnored
        dir.mkdirs();
        ua = userAgent;
        /* Connexions gardées ouvertes pour les photos suivantes (5 par défaut). */
        System.setProperty("http.maxConnections", "12");
        prefs = ctx.getSharedPreferences("photos", Context.MODE_PRIVATE);
        new Thread(this::menage, "photos-menage").start();
    }

    static boolean concerne(Uri u) {
        if (u == null || !"https".equals(u.getScheme())) return false;
        String h = u.getHost(), p = u.getPath();
        if ("upload.wikimedia.org".equals(h) || "thumb.wikimedia.org".equals(h)) return p != null && p.startsWith("/wikipedia/");
        return "commons.wikimedia.org".equals(h) && p != null && p.startsWith("/wiki/Special:FilePath/");
    }

    WebResourceResponse reponse(WebResourceRequest r) {
        if (!"GET".equalsIgnoreCase(r.getMethod()) || !concerne(r.getUrl())) return null;
        String url = r.getUrl().toString();
        File f = new File(dir, cle(url));
        if (!(f.isFile() && f.length() > 0)) {
            /* Pas encore sur le téléphone : le navigateur la charge lui-même (le plus rapide, en parallèle),
               et une copie est rangée ici en arrière-plan pour les fois suivantes et le hors ligne. */
            ranger(url, f);
            return null;
        }
        long now = System.currentTimeMillis();
        if (now - f.lastModified() > 3600_000L) //noinspection ResultOfMethodCallIgnored
            f.setLastModified(now);
        Map<String, String> h = new HashMap<>();
        h.put("Access-Control-Allow-Origin", "*");
        h.put("Cache-Control", "public, max-age=31536000");
        try {
            return new WebResourceResponse(mime(url), null, 200, "OK", h, new FileInputStream(f));
        } catch (IOException e) {
            return null;
        }
    }

    /** Copie en arrière-plan (une seule à la fois par photo, 3 en parallèle au plus). */
    private void ranger(String url, File f) {
        String k = f.getName();
        enCours.computeIfAbsent(k, x -> pool.submit(() -> {
            try { if (!(f.isFile() && f.length() > 0)) telecharger(url, f); }
            catch (IOException ignore) { /* réessayé à la prochaine demande */ }
            finally { enCours.remove(k); }
            return null;
        }));
    }

    /* ---------- Photos à garder (voyages) ---------- */

    void garder(String groupe, String urls) {
        if (groupe == null) return;
        Set<String> s = new HashSet<>();
        List<String> manquent = new ArrayList<>();
        if (urls != null) for (String u : urls.split("\n")) {
            if (u.isEmpty()) continue;
            String k = cle(u);
            s.add(k);
            if (!new File(dir, k).isFile() && concerne(Uri.parse(u))) manquent.add(u);
        }
        prefs.edit().putStringSet("g." + groupe, s).apply();
        gardes = null;
        /* Photo d'un voyage pas encore sur le téléphone : on la range tout de suite (hors ligne assuré). */
        for (String u : manquent) ranger(u, new File(dir, cle(u)));
    }

    /** Seuls ces groupes restent (les voyages supprimés libèrent leurs photos). */
    void groupes(String csv) {
        Set<String> ok = new HashSet<>(Arrays.asList((csv == null ? "" : csv).split(",")));
        SharedPreferences.Editor e = prefs.edit();
        for (String k : prefs.getAll().keySet()) if (k.startsWith("g.") && !ok.contains(k.substring(2))) e.remove(k);
        e.apply();
        gardes = null;
    }

    private Set<String> gardes() {
        Set<String> g = gardes;
        if (g != null) return g;
        g = new HashSet<>();
        for (Map.Entry<String, ?> e : prefs.getAll().entrySet())
            if (e.getKey().startsWith("g.") && e.getValue() instanceof Set) for (Object o : (Set<?>) e.getValue()) g.add(String.valueOf(o));
        return gardes = g;
    }

    /** Au-delà de 150 Mo : on efface les photos vues il y a le plus longtemps (sauf celles des voyages). */
    private synchronized void menage() {
        File[] fs = dir.listFiles();
        if (fs == null) return;
        long total = 0, vieux = System.currentTimeMillis() - 3600_000L;
        for (File f : fs) {
            if (f.getName().endsWith(".part") && f.lastModified() < vieux) { //noinspection ResultOfMethodCallIgnored
                f.delete(); continue;
            }
            total += f.length();
        }
        if (total <= MAX) return;
        Arrays.sort(fs, (a, b) -> Long.compare(a.lastModified(), b.lastModified()));
        Set<String> g = gardes();
        for (File f : fs) {
            if (total <= MAX * 8 / 10) break;
            if (g.contains(f.getName()) || f.getName().endsWith(".part")) continue;
            long n = f.length();
            if (f.delete()) total -= n;
        }
    }

    /* ---------- Téléchargement ---------- */

    private void telecharger(String url, File f) throws IOException {
        IOException err = null;
        boolean fp = "commons.wikimedia.org".equals(Uri.parse(url).getHost());
        List<String> l = essais(url);
        for (int n = 0; n < l.size(); n++) {
            String essai = l.get(n);
            /* Service saturé (429) : FilePath passe tout de suite à l'adresse suivante ; une miniature est
               redemandée une fois après 1,2 s (jamais la photo d'origine, trop lourde, pour un simple refus). */
            for (int tour = 0; tour < 2; tour++) {
                int code;
                try { code = enregistrer(essai, f); } catch (IOException x) { err = x; break; }
                if (code == 200) {
                    if (ecrits.incrementAndGet() % 40 == 0) new Thread(this::menage, "photos-menage").start();
                    return;
                }
                err = new IOException("HTTP " + code);
                boolean sature = code == 429 || code >= 500;
                if (!sature) break;
                if (fp && n < l.size() - 1) break;
                if (tour == 1) throw err;
                try { Thread.sleep(1200); } catch (InterruptedException ie) { Thread.currentThread().interrupt(); throw err; }
            }
        }
        throw err != null ? err : new IOException("photo introuvable");
    }

    private int enregistrer(String url, File f) throws IOException {
        /* Pas de disconnect() : la connexion reste ouverte et sert aux photos suivantes (plus rapide). */
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        {
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setInstanceFollowRedirects(true);
            c.setRequestProperty("User-Agent", ua);
            int code = c.getResponseCode();
            String type = c.getContentType();
            if (code != 200 || (type != null && !type.startsWith("image/"))) {
                try (InputStream e = code >= 400 ? c.getErrorStream() : c.getInputStream()) {
                    if (e != null) { byte[] b = new byte[4096]; while (e.read(b) > 0) { /* vider */ } }
                } catch (IOException ignore) { }
                return code != 200 ? code : 415;
            }
            File tmp = new File(f.getPath() + "." + Thread.currentThread().getId() + ".part");
            try (InputStream i = c.getInputStream(); FileOutputStream o = new FileOutputStream(tmp)) {
                byte[] buf = new byte[16384];
                int n;
                while ((n = i.read(buf)) > 0) o.write(buf, 0, n);
            }
            if (tmp.length() == 0 || !tmp.renameTo(f)) { //noinspection ResultOfMethodCallIgnored
                tmp.delete();
                if (!f.isFile()) throw new IOException("écriture impossible");
            }
            return 200;
        }
    }

    /** Adresses à essayer, dans l'ordre : lien direct, puis l'adresse demandée, puis la photo d'origine. */
    static List<String> essais(String url) {
        List<String> l = new ArrayList<>();
        Uri u = Uri.parse(url);
        if ("commons.wikimedia.org".equals(u.getHost())) {
            String direct = direct(u);
            if (direct != null) l.add(direct);
            l.add(url);
        } else {
            /* upload.wikimedia.org/…/thumb/… : même miniature, servie par thumb.wikimedia.org (moins de refus 429). */
            String p0 = u.getEncodedPath();
            if ("upload.wikimedia.org".equals(u.getHost()) && p0 != null && p0.contains("/thumb/"))
                l.add(url.replaceFirst("^https://upload\\.", "https://thumb."));
            else l.add(url);
            /* Miniature refusée (taille non standard, original plus petit) : la photo d'origine. */
            String p = u.getEncodedPath();
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("^(/wikipedia/[^/]+/)thumb/([0-9a-f]/[0-9a-f]{2}/[^/]+)/[^/]+$").matcher(p == null ? "" : p);
            if (m.find()) l.add("https://upload.wikimedia.org" + m.group(1) + m.group(2));
        }
        return l;
    }

    /** Special:FilePath/Fichier?width=N → thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Fichier/Wpx-Fichier */
    static String direct(Uri u) {
        List<String> seg = u.getPathSegments();
        if (seg.size() < 3) return null;
        String nom = seg.get(2).replace(' ', '_');
        if (nom.isEmpty() || nom.contains("/")) return null;
        String ext = nom.contains(".") ? nom.substring(nom.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT) : "";
        String h = hex("MD5", nom);
        /* Même encodage que l'appli (base.js encWM) : la clé de la photo sur le téléphone est la même. */
        String enc = Uri.encode(nom).replace("!", "%21").replace("'", "%27").replace("(", "%28").replace(")", "%29").replace("*", "%2A");
        String base = "https://upload.wikimedia.org/wikipedia/commons/";
        String w = u.getQueryParameter("width");
        if (w == null) return base + h.charAt(0) + "/" + h.substring(0, 2) + "/" + enc;
        int t;
        try { t = standard(Integer.parseInt(w)); } catch (NumberFormatException e) { return null; }
        String miniature;
        switch (ext) {
            case "jpg": case "jpeg": case "png": case "gif": case "webp": miniature = t + "px-" + enc; break;
            case "svg": miniature = t + "px-" + enc + ".png"; break;
            case "tif": case "tiff": miniature = "lossy-page1-" + t + "px-" + enc + ".jpg"; break;
            default: return null;
        }
        /* Les miniatures sont servies par thumb.wikimedia.org (là où mène la redirection de FilePath). */
        return "https://thumb.wikimedia.org/wikipedia/commons/thumb/" + h.charAt(0) + "/" + h.substring(0, 2) + "/" + enc + "/" + miniature;
    }

    static int standard(int w) {
        for (int t : TAILLES) if (t >= w) return t;
        return TAILLES[TAILLES.length - 1];
    }

    static String mime(String url) {
        String p = url.toLowerCase(Locale.ROOT);
        int q = p.indexOf('?');
        if (q >= 0) p = p.substring(0, q);
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".gif")) return "image/gif";
        if (p.endsWith(".webp")) return "image/webp";
        return "image/jpeg";
    }

    static String cle(String url) { return hex("SHA-1", url); }

    private static String hex(String algo, String s) {
        try {
            byte[] d = MessageDigest.getInstance(algo).digest(s.getBytes("UTF-8"));
            StringBuilder b = new StringBuilder();
            for (byte x : d) b.append(String.format("%02x", x));
            return b.toString();
        } catch (Exception e) {
            return Integer.toHexString(s.hashCode());
        }
    }
}
