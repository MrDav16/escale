# Escale

« Pars léger, Escale prépare le reste. »

Escale est une appli Android de voyage, gratuite, sans compte, sans publicité et sans pistage.
Tu choisis une destination et une durée, Escale prépare le programme jour par jour, les idées de repas,
les trajets, la météo, la valise et les infos pratiques. Tes voyages restent sur ton téléphone.

L'appli est faite en Java (une `WebView`) ; tout l'écran est en HTML, CSS et JavaScript dans
`app/src/main/assets/www`.

## Licence

Escale est un logiciel libre, sous **GNU GPL version 3** (voir le fichier `LICENSE`).
Tu peux l'utiliser, l'étudier, le modifier et le partager. Si tu diffuses une version modifiée,
elle doit rester sous la même licence, avec son code source.

Escale est un projet **non commercial**.

## Sources de données et attributions

Escale ne stocke pas ces données : elle les demande en direct, au moment où tu cherches une destination.

| Source | Utilisée pour | Licence ou conditions |
|---|---|---|
| [Wikivoyage](https://www.wikivoyage.org) | guides, lieux, avis | CC BY-SA, contributeurs de Wikivoyage |
| [Wikipédia](https://www.wikipedia.org) | résumés, photos | CC BY-SA, contributeurs de Wikipédia ; photos de Wikimedia Commons sous leur propre licence |
| [Wikidata](https://www.wikidata.org) | faits, couleurs de lignes | CC0 |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | carte, lieux (Overpass), restaurants | © contributeurs d'OpenStreetMap, ODbL |
| [Geoapify](https://www.geoapify.com) | restaurants autour des repas | « Powered by Geoapify », données OpenStreetMap |
| [OSRM de FOSSGIS](https://routing.openstreetmap.de) | trajets à pied | données OpenStreetMap |
| [Transitous](https://transitous.org) | trajets en transports (hors Londres) | usage non commercial, [liste des sources](https://transitous.org/sources/) |
| [TfL Open Data](https://tfl.gov.uk/info-for/open-data-users/) | trajets à Londres | « Powered by TfL Open Data » |
| [Open-Meteo](https://open-meteo.com) | météo et climat | CC BY 4.0 |
| [ExchangeRate-API](https://www.exchangerate-api.com) | taux de change | « Rates by Exchange Rate API » |
| [OurAirports](https://ourairports.com/data/) | liste des aéroports (`js/aeroports.js`) | domaine public |

Le fichier `tests/transport-reponses.json` contient de petits extraits de réponses réelles
(Transitous, TfL, OSRM) pour les essais ; ces données restent sous la licence de leurs sources.

### Bibliothèques et polices incluses

- [Leaflet](https://leafletjs.com) 1.9.4 (`www/lib`) : licence BSD 2 clauses, voir `www/lib/LICENSE-leaflet.txt`.
- Police [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) (`www/fonts`) : SIL Open Font License 1.1, voir `www/fonts/OFL.txt`.
- `androidx.webkit` (Google), téléchargée à la compilation : licence Apache 2.0.

## Compiler

Il faut le JDK 17 (ou plus récent) et le SDK Android.

1. Crée `local.properties` à la racine avec le chemin de ton SDK :
   `sdk.dir=/chemin/vers/Android/Sdk`
2. Version d'essai : `./gradlew assembleDebug` (sous Windows : `gradlew.bat assembleDebug`).
   L'appli se trouve dans `app/build/outputs/apk/debug/`.
3. Essais JavaScript (Node.js) : `node tests/escale.test.js`, `node tests/transport.test.js`.

### Les clés ne sont pas fournies

Deux dossiers privés ne sont pas publiés : `cles/` et `signature/`. Mets les tiens :

- **Clé Geoapify** (facultative) : crée une clé gratuite sur geoapify.com et colle-la seule dans
  `cles/geoapify.txt`. Sans elle, les restaurants passent par Overpass (plus lent).
- **Clé de signature** (seulement pour `assembleRelease`) : crée ta propre clé
  `signature/escale.jks` (alias `escale`), puis `signature/signature.properties` avec la ligne
  `motdepasse=...`. Ne publie jamais ces fichiers.

## Transitous : le contact à remplir, la limite à suivre

**Une seule ligne à changer** quand le dépôt public existera : dans
`app/src/main/assets/www/js/transport.js`, remplace

    contact: 'contact-a-remplir.invalid',

par l'adresse publique du dépôt, par exemple sa page « Issues » :

    contact: 'https://codeberg.org/TONPSEUDO/escale/issues',

Puis recompile. `app/build.gradle.kts` relit cette ligne et `MainActivity.java` l'ajoute à
l'identité de la WebView (une WebView ne laisse pas `fetch` changer le `User-Agent`). Chaque
requête part donc avec `... EscaleApp/<version> (fr.escale.voyage; <contact>)`, comme
Transitous le demande (nom, version, contact). Tant que la valeur d'attente est là, c'est
seulement pour les essais : ne publie pas l'appli avant de l'avoir remplacée. Si la ligne est
vide, l'appli n'appelle plus Transitous.

Transitous demande aussi de rester léger : au-delà de **720 calculs d'itinéraire (`/plan`) par
jour pour toute l'appli**, il faut les prévenir sur leur salon Matrix
(https://matrix.to/#/%23transitous:matrix.spline.de). Ce que fait Escale :

- un calcul seulement quand le voyageur touche « Voir les lignes » sur un trajet, jamais en
  faisant défiler le programme ;
- le résultat est gardé 7 jours sur le téléphone, la marche courte ne demande rien à Transitous ;
- au plus `config.parJour` (30) calculs par téléphone et par jour, ensuite le lien Google Maps ;
- les noms en anglais (Japon, Chine, Grèce…) viennent de `/trip?language=en` (pas `/plan`),
  une fois par ligne, gardés 60 jours.

Comment suivre la limite : 720 / 30 = 24 téléphones au plafond chaque jour. Dès que l'appli
compte une vingtaine d'utilisateurs actifs par jour (console Google Play), écris à Transitous
sur Matrix avant d'aller plus loin ; baisse `config.parJour` si besoin.

## Si tu réutilises ce code

- Transitous est réservé aux projets libres et non commerciaux. Respecte
  [ses conditions](https://transitous.org/api/) : mets ton propre nom d'appli et ton contact
  dans le `User-Agent` (`js/transport.js`, `config.contact`) et garde le lien visible vers
  https://transitous.org/sources/.
- Garde les attributions ci-dessus (Wikivoyage, OpenStreetMap, etc.).

## Contact

Questions, erreurs, demandes des fournisseurs de données : la page « Issues » du dépôt.
