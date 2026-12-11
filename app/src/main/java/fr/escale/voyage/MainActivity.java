package fr.escale.voyage;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import androidx.webkit.WebViewAssetLoader;

import java.util.Locale;

/**
 * Escale : l'interface est une page web locale (assets/www), servie à une adresse https
 * interne pour que la localisation et les appels aux guides fonctionnent comme sur un vrai site.
 */
public class MainActivity extends Activity {

    private static final String ACCUEIL = "https://appassets.androidplatform.net/assets/www/index.html";
    private static final int DEMANDE_POSITION = 7;

    private WebView web;
    private FrameLayout racine;
    private WebViewAssetLoader assets;
    private CachePhotos photos;
    private TextToSpeech voix;
    private boolean voixPrete = false;
    private String origineGeo;
    private GeolocationPermissions.Callback rappelGeo;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);

        racine = new FrameLayout(this);
        web = new WebView(this);
        web.setBackgroundColor(estSombre() ? Color.rgb(14, 14, 18) : Color.rgb(246, 242, 236));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setGeolocationEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        /* Les serveurs d'OpenStreetMap et Transitous demandent qu'une appli se nomme, avec sa version et un contact :
           on l'ajoute à l'identité du navigateur (fetch ne peut pas changer le User-Agent dans une WebView).
           Le contact vient de config.contact dans js/transport.js (relu par app/build.gradle.kts). */
        s.setUserAgentString(s.getUserAgentString() + " EscaleApp/" + BuildConfig.VERSION_NAME + " (fr.escale.voyage"
                + (BuildConfig.CONTACT.isEmpty() ? "" : "; " + BuildConfig.CONTACT) + ")");
        photos = new CachePhotos(this, s.getUserAgentString());

        assets = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        web.addJavascriptInterface(new Pont(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                /* Photos de Wikimedia : gardées sur le téléphone, sans redirection (voir CachePhotos). */
                WebResourceResponse ph = photos.reponse(r);
                if (ph != null) return ph;
                return assets.shouldInterceptRequest(r.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if ("appassets.androidplatform.net".equals(u.getHost())) return false;
                ouvrirDehors(u.toString());
                return true;
            }

            @Override
            public void onPageStarted(WebView v, String url, android.graphics.Bitmap icone) { pageSure = url != null && url.startsWith("https://appassets.androidplatform.net/"); }

            @Override
            public void onPageFinished(WebView v, String url) { envoyerMarges(); }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
                if (aLaPosition()) { cb.invoke(origin, true, false); return; }
                origineGeo = origin; rappelGeo = cb;
                /* Précise si possible (point sur la carte) ; Android impose de demander aussi l'approximative. */
                requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, DEMANDE_POSITION);
            }
            /* Les erreurs de la page vont dans le journal du téléphone (étiquette EscaleJS), pour les retrouver. */
            @Override
            public boolean onConsoleMessage(android.webkit.ConsoleMessage m) {
                if (m.messageLevel() == android.webkit.ConsoleMessage.MessageLevel.ERROR)
                    android.util.Log.w("EscaleJS", m.message() + " @" + m.sourceId() + ":" + m.lineNumber());
                return true;
            }
        });

        racine.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(racine);

        /* Plein écran jusqu'aux bords : la page reçoit la hauteur de la barre d'état et de la barre du bas. */
        racine.setOnApplyWindowInsetsListener((v, in) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets barres = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                Insets clavier = in.getInsets(WindowInsets.Type.ime());
                haut = barres.top; bas = barres.bottom;
                v.setPadding(barres.left, 0, barres.right, Math.max(0, clavier.bottom));
            } else {
                haut = in.getSystemWindowInsetTop();
                int bb = in.getSystemWindowInsetBottom();
                /* Avant Android 11, un grand « bas » veut dire que le clavier est ouvert. */
                boolean clavier = bb > getResources().getDisplayMetrics().heightPixels / 5;
                bas = clavier ? 0 : bb;
                v.setPadding(in.getSystemWindowInsetLeft(), 0, in.getSystemWindowInsetRight(), clavier ? bb : 0);
            }
            envoyerMarges();
            return in;
        });

        barres(!estSombre());
        suivreReseau();
        web.loadUrl(ACCUEIL);

        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::retour);
        }
    }

    private int haut = 0, bas = 0;

    /** Android 13 et plus : autorisation d'afficher le rappel, demandée une seule fois. */
    private void demanderNotifications() {
        if (Build.VERSION.SDK_INT < 33) return;
        if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return;
        android.content.SharedPreferences p = getSharedPreferences("reglages", MODE_PRIVATE);
        if (p.getBoolean("notifDemandee", false)) return;
        p.edit().putBoolean("notifDemandee", true).apply();
        runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 8));
    }

    /** Sans réseau : les pages, cartes et photos déjà vues sont relues dans le cache. */
    private void suivreReseau() {
        android.net.ConnectivityManager cm = (android.net.ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
        if (cm == null) return;
        boolean co = cm.getActiveNetwork() != null;
        web.getSettings().setCacheMode(co ? WebSettings.LOAD_DEFAULT : WebSettings.LOAD_CACHE_ELSE_NETWORK);
        cm.registerDefaultNetworkCallback(new android.net.ConnectivityManager.NetworkCallback() {
            @Override public void onAvailable(android.net.Network n) { runOnUiThread(() -> web.getSettings().setCacheMode(WebSettings.LOAD_DEFAULT)); }
            @Override public void onLost(android.net.Network n) { runOnUiThread(() -> web.getSettings().setCacheMode(WebSettings.LOAD_CACHE_ELSE_NETWORK)); }
        });
    }
    /** Le pont ne répond qu'à la page de l'appli (jamais à une page venue d'internet). */
    private volatile boolean pageSure = false;
    private String empreinte = null;

    /** Empreinte SHA-1 du certificat de l'appli : permet de restreindre la clé Google à cette seule appli. */
    private String empreinteAppli() {
        if (empreinte != null) return empreinte;
        try {
            android.content.pm.Signature[] sig;
            if (Build.VERSION.SDK_INT >= 28) sig = getPackageManager().getPackageInfo(getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES).signingInfo.getApkContentsSigners();
            else sig = getPackageManager().getPackageInfo(getPackageName(), PackageManager.GET_SIGNATURES).signatures;
            byte[] h = java.security.MessageDigest.getInstance("SHA-1").digest(sig[0].toByteArray());
            StringBuilder sb = new StringBuilder();
            for (byte x : h) sb.append(String.format("%02X", x));
            empreinte = sb.toString();
        } catch (Exception e) { empreinte = ""; }
        return empreinte;
    }

    private void envoyerMarges() {
        if (web == null) return;
        float d = getResources().getDisplayMetrics().density;
        String js = "(function(e){if(!e)return;e.style.setProperty('--top','" + Math.round(haut / d) + "px');"
                + "e.style.setProperty('--bottom','" + Math.round(bas / d) + "px');})(document.documentElement)";
        web.evaluateJavascript(js, null);
    }

    /** Dernier choix de la page pour les icônes (sombres sur fond clair). */
    private boolean barresDemandees = true;

    /** Mode sombre changé pendant que l'appli est ouverte : icônes de la barre d'état et fond remis d'accord. */
    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        if (web != null) web.setBackgroundColor(estSombre() ? Color.rgb(14, 14, 18) : Color.rgb(246, 242, 236));
        barres(barresDemandees && !estSombre());
    }

    private boolean estSombre() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    /** Icônes de la barre d'état : sombres sur fond clair, claires sur une photo ou en mode sombre. */
    private void barres(boolean iconesSombres) {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            int f = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            c.setSystemBarsAppearance(iconesSombres ? f : 0, f);
        } else {
            View dv = getWindow().getDecorView();
            int f = dv.getSystemUiVisibility();
            f = iconesSombres ? (f | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR) : (f & ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
            dv.setSystemUiVisibility(f);
        }
    }

    private boolean aLaPosition() {
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        super.onRequestPermissionsResult(code, p, r);
        if (code == DEMANDE_POSITION && rappelGeo != null) {
            rappelGeo.invoke(origineGeo, aLaPosition(), false);
            rappelGeo = null;
        }
    }

    private void ouvrirDehors(String url) {
        /* Seulement des liens web et des numéros de téléphone. */
        if (url == null || !(url.startsWith("https://") || url.startsWith("http://") || url.startsWith("tel:"))) return;
        try {
            Intent i;
            if (url.startsWith("tel:")) i = new Intent(Intent.ACTION_DIAL, Uri.parse(url));
            else i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "Aucune appli pour ouvrir ce lien", Toast.LENGTH_SHORT).show();
        }
    }

    /** Ce que la page peut demander au téléphone. */
    private class Pont {
        @JavascriptInterface
        public void open(String url) { if (pageSure) runOnUiThread(() -> ouvrirDehors(url)); }

        /** Localisation déjà permise ? (la WebView ne le dit pas) : le point bleu s'affiche sans redemander. */
        @JavascriptInterface
        public boolean positionPermise() { return pageSure && aLaPosition(); }

        @JavascriptInterface
        public void share(String texte) {
            if (!pageSure) return;
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain");
                i.putExtra(Intent.EXTRA_TEXT, texte);
                startActivity(Intent.createChooser(i, "Partager"));
            });
        }

        /** Rappel la veille du départ (quand = millisecondes, en texte). */
        @JavascriptInterface
        public void rappel(String id, String quand, String titre, String texte) {
            if (!pageSure || id == null) return;
            try { Rappels.programmer(MainActivity.this, id, Long.parseLong(quand), titre, texte); } catch (NumberFormatException ignore) { }
            demanderNotifications();
        }

        /** Les voyages encore présents (séparés par des virgules) : les autres rappels sont annulés. */
        @JavascriptInterface
        public void rappelsGarder(String ids) {
            if (!pageSure) return;
            Rappels.garderSeulement(MainActivity.this, new java.util.HashSet<>(java.util.Arrays.asList((ids == null ? "" : ids).split(","))));
        }

        /** Ajoute le voyage à l'agenda du téléphone (l'appli Agenda s'ouvre, rien n'est enregistré sans accord). */
        @JavascriptInterface
        public void agenda(String titre, String debut, String fin, String lieu, String description) {
            if (!pageSure) return;
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_INSERT).setData(android.provider.CalendarContract.Events.CONTENT_URI)
                            .putExtra(android.provider.CalendarContract.Events.TITLE, titre)
                            .putExtra(android.provider.CalendarContract.EXTRA_EVENT_BEGIN_TIME, Long.parseLong(debut))
                            .putExtra(android.provider.CalendarContract.EXTRA_EVENT_END_TIME, Long.parseLong(fin))
                            .putExtra(android.provider.CalendarContract.EXTRA_EVENT_ALL_DAY, true)
                            .putExtra(android.provider.CalendarContract.Events.EVENT_LOCATION, lieu)
                            .putExtra(android.provider.CalendarContract.Events.DESCRIPTION, description);
                    startActivity(i);
                } catch (Exception e) { Toast.makeText(MainActivity.this, "Aucune appli d'agenda trouvée", Toast.LENGTH_SHORT).show(); }
            });
        }

        /** Photos à ne jamais effacer (un groupe : « voyages » ou « hl.<id> »), adresses séparées par des retours à la ligne. */
        @JavascriptInterface
        public void photosGarder(String groupe, String urls) { if (pageSure) photos.garder(groupe, urls); }

        /** Groupes de photos encore utiles (séparés par des virgules) : les autres peuvent être effacés. */
        @JavascriptInterface
        public void photosGroupes(String csv) { if (pageSure) photos.groupes(csv); }

        /** Numéro de version affiché dans « À propos ». */
        @JavascriptInterface
        public String version() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return ""; }
        }

        /** Empreinte publique du certificat (pour restreindre la clé Google à cette appli). */
        @JavascriptInterface
        public String geoapify() { return pageSure ? BuildConfig.GEOAPIFY : ""; }

        @JavascriptInterface
        public String empreinte() { return pageSure ? empreinteAppli() : ""; }

        @JavascriptInterface
        public void tap() { runOnUiThread(() -> web.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)); }

        @JavascriptInterface
        public void bars(boolean iconesSombres) { runOnUiThread(() -> { barresDemandees = iconesSombres; barres(iconesSombres && !estSombre()); }); }

        @JavascriptInterface
        public void speak(String texte, String langue) {
            runOnUiThread(() -> parler(texte, langue));
        }

        /** Requête web faite par le téléphone (pas de blocage CORS) ; la réponse revient dans window.__http(id, statut, texte). */
        @JavascriptInterface
        public void http(String id, String url) { requete(id, "GET", url, null, null); }

        /** Même chose avec une méthode, un corps et des en-têtes (JSON {"Nom":"valeur"}) : pour l'API Google Places. */
        @JavascriptInterface
        public void http2(String id, String methode, String url, String corpsEnvoye, String entetes) { requete(id, methode, url, corpsEnvoye, entetes); }

        private final java.util.Set<String> HOTES = new java.util.HashSet<>(java.util.Arrays.asList(
            "serpapi.com", "places.googleapis.com", "query.wikidata.org", "routing.openstreetmap.de"));

        private void requete(String id, String methode, String url, String corpsEnvoye, String entetes) {
            if (!pageSure || url == null || !url.startsWith("https://")) return;
            /* Seulement les services dont l'appli a besoin : la clé de l'utilisateur ne peut partir nulle part ailleurs. */
            String hote;
            try { hote = new java.net.URL(url).getHost(); } catch (Exception e) { return; }
            if (!HOTES.contains(hote)) {
                final String refus = "window.__http && window.__http(" + org.json.JSONObject.quote(id) + ",0,\"Adresse non autorisée\")";
                runOnUiThread(() -> web.evaluateJavascript(refus, null));
                return;
            }
            new Thread(() -> {
                int code = 0;
                String corps = "";
                java.net.HttpURLConnection c = null;
                try {
                    c = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
                    c.setConnectTimeout(15000);
                    c.setReadTimeout(30000);
                    c.setRequestProperty("User-Agent", "EscaleApp/1.1 (application de voyage Android)");
                    if ("places.googleapis.com".equals(hote)) {
                        c.setRequestProperty("X-Android-Package", getPackageName());
                        c.setRequestProperty("X-Android-Cert", empreinteAppli());
                    }
                    if (entetes != null && !entetes.isEmpty()) {
                        org.json.JSONObject h = new org.json.JSONObject(entetes);
                        java.util.Iterator<String> k = h.keys();
                        while (k.hasNext()) { String n = k.next(); c.setRequestProperty(n, h.getString(n)); }
                    }
                    if ("POST".equals(methode)) {
                        c.setRequestMethod("POST");
                        c.setDoOutput(true);
                        byte[] out = (corpsEnvoye == null ? "" : corpsEnvoye).getBytes("UTF-8");
                        c.getOutputStream().write(out);
                        c.getOutputStream().close();
                    }
                    code = c.getResponseCode();
                    java.io.InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
                    if (in != null) {
                        java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream();
                        byte[] buf = new byte[8192];
                        int n;
                        while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
                        corps = b.toString("UTF-8");
                    }
                } catch (Exception e) {
                    code = 0;
                    corps = String.valueOf(e.getMessage());
                } finally {
                    if (c != null) c.disconnect();
                }
                final String js = "window.__http && window.__http(" + org.json.JSONObject.quote(id) + "," + code + "," + org.json.JSONObject.quote(corps) + ")";
                runOnUiThread(() -> web.evaluateJavascript(js, null));
            }).start();
        }
    }

    /** Lit une phrase avec la voix du téléphone, dans la langue demandée. */
    private void parler(String texte, String langue) {
        if (voix == null) {
            voix = new TextToSpeech(this, st -> {
                voixPrete = st == TextToSpeech.SUCCESS;
                if (voixPrete) parler(texte, langue);
                else Toast.makeText(this, "La voix du téléphone n'est pas disponible", Toast.LENGTH_SHORT).show();
            });
            return;
        }
        if (!voixPrete) return;
        Locale l = Locale.forLanguageTag(langue);
        int ok = voix.setLanguage(l);
        if (ok == TextToSpeech.LANG_MISSING_DATA || ok == TextToSpeech.LANG_NOT_SUPPORTED) {
            Toast.makeText(this, "Cette langue n'est pas installée dans la voix du téléphone", Toast.LENGTH_LONG).show();
            return;
        }
        voix.setSpeechRate(0.85f);
        voix.speak(texte, TextToSpeech.QUEUE_FLUSH, null, "escale");
    }

    /** Retour : la page revient en arrière si elle le peut, sinon l'appli passe en arrière-plan. */
    private void retour() {
        web.evaluateJavascript("window.escBack ? window.escBack() : false", r -> {
            if (!"true".equals(r)) moveTaskToBack(true);
        });
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() { retour(); }

    @Override
    protected void onDestroy() {
        if (voix != null) voix.shutdown();
        super.onDestroy();
    }
}
