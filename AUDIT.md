# Audit d'Escale — 10 décembre 2026 (5e passe : les journées à l'heure)

## 7e passe : 50 voyageurs simulés
Détail complet dans RAPPORT-ESSAIS.md.
- **Simulateur** : `tests/voyageurs.js`, avec 50 voyages variés. Série finale : 46 sur 50 sans aucun problème, et 184 repas sur 204 avec une idée typique à quelques minutes.
- **Émulateur** : visite de 13 destinations, zéro erreur JavaScript. Les erreurs sont maintenant écrites dans le journal du téléphone (EscaleJS).
- **14 bugs corrigés**, dont :
  - Porto sans guide ;
  - Rome sans Vatican, Londres sans Westminster ;
  - le départ raté de Berlin ;
  - les banlieues de Kotor présentées comme des monuments ;
  - un pique-nique conseillé en pleine ville.
- **Restaurants via Geoapify** : clé gratuite dans `cles/geoapify.txt`, réponse en moins de 1 s au lieu d'environ 53 s ; les serveurs Overpass restent en secours.

Note globale : **96/100**.

## 6e passe : où manger, là où l'on sera
Avant, les restaurants n'étaient cherchés qu'à 1,2 km du centre-ville. À Rome (guide sans adresses localisées), un déjeuner près du Colisée ou du Latran tombait à 20 min de marche, ou sur rien.

**Corrigé**
- Escale cherche les restaurants à 500 m autour de chaque déjeuner et chaque dîner du programme (une seule demande à OpenStreetMap pour tout le voyage, gardée 7 jours). Rome : 314 adresses trouvées autour des repas au lieu de 0. Les idées sont à 3–7 min à pied.
- Chaque idée est classée comme le ferait un habitué :
  - **tout près** d'où l'on est ;
  - **typique du pays** (trattoria, osteria, tasca, taberna, casa de pasto, bouchon, konoba, Gasthaus…) ;
  - **petit budget** (friggitoria, pizza à la part, bifanas, tasca…) ;
  - **conseillée par le guide** ou bien notée sur Google (avec la clé).
- Ce qui recule ou disparaît :
  - les chaînes sont écartées ;
  - les cuisines d'ailleurs (pub irlandais à Rome, sushi, burger) reculent ;
  - les enseignes collées au grand monument ou qui portent son nom (« … al Colosseo ») reculent.
- La 2e idée change d'ambiance : une petite adresse pas chère si la 1re est un vrai restaurant.
- Le soir, pas de snack : seulement de vrais restaurants.
- Chaque idée dit pourquoi elle est là : 🚶 4 min · 🏠 Typique · 💶 Petit budget · 📖 Conseillé par le guide · ☀️ Terrasse.
- Rien à moins de 25 min à pied (parc en colline, site isolé) : Escale conseille un pique-nique, avec la boutique où l'acheter et un joli coin.
- Petit-déjeuner : plus de pizzeria proposée pour un café-croissant.
- L'appli se présente maintenant aux serveurs OpenStreetMap sous le nom « EscaleApp », comme ils le demandent.
- Nouveau test : la trattoria passe devant, pas de chaîne, pas de pub irlandais typique à Rome, pas de snack le soir (17 tests sur 17).

Note globale : **95/100**.

## 5e passe : ce que les audits n'avaient pas vu
Les passes précédentes vérifiaient qu'un programme existait, pas qu'il **remplissait la journée**. Le planificateur comptait des visites (3, 4 ou 6), pas des heures. Avec un atterrissage à 11 h 20, l'arrivée était classée « demi-journée » : 2 lieux de 30 min l'après-midi, et pas de déjeuner.

**Corrigé**
- Les journées se remplissent à l'heure : Tranquille 10 h → 17 h 45, Équilibré 9 h 30 → 18 h 30, À fond 9 h → 19 h (pause déjeuner comprise). Petits lieux = plus de visites, grandes visites = moins.
- Jour d'arrivée et de départ : le temps libre réel est calculé avec l'heure du vol. Atterrissage à 11 h 20 → déjeuner vers 13 h puis visites de 14 h 15 à 18 h 15. Retour à 18 h 30 → visites jusqu'à 15 h 35, départ du centre à 16 h.
- Chaque moment a son heure : petit-déjeuner, matin, déjeuner, après-midi, pause gourmande vers 16 h (glissée entre deux visites), dîner, soirée.
- Chaque visite affiche son heure d'arrivée (« 14 h 30 »), sa photo, son type (🏛️ Monument, 🌿 Parc & nature, 🖼️ Musée, 🌅 Point de vue, 🧭 Quartier à flâner, 🧺 Marché), sa durée et si elle est payante.
- Le nombre de visites est écrit dans l'en-tête de chaque jour.
- Plus de doublons : un même lieu sous deux noms (« Mosteiro dos Jerónimos » et « Monastère des Hiéronymites », « Pont du 25 Avril » et « Pont du 25-Avril ») n'apparaît qu'une fois.
- Plus de séries lassantes : au plus 1 phare, 2 ponts, 3 temples, 3 églises ou 3 musées par jour.
- Plus d'œuvres seules (une statue de musée) proposées comme visite.
- Réglage du rythme : il affiche maintenant les horaires de la journée au lieu de « 4 visites/jour ».
- Vol choisi sans compagnie : plus de virgule en trop.
- Nouveau test : une arrivée à 12 h 40 doit donner au moins 2 h de visites et un déjeuner (16 tests sur 16).

Vérifié sur l'émulateur avec un voyage d'essai Lisbonne (atterrissage 11 h 20, retour 18 h 30), supprimé ensuite.

| Domaine | 4e passe | Maintenant |
|---|---|---|
| Fonctionnalités (programme) | 94 (surestimé) | **95** |
| Côté ludique et lisibilité | 80 | **85** |
| Qualité des données | 87 | **88** |
| **Global** | **93** (surestimé) | **94** |

Reste pour 100 : à Rome, le guide range les restaurants par quartier, donc les idées de repas viennent surtout d'OpenStreetMap ou de Google. Réserver dans l'appli reste impossible sans contrat avec les sites.

---

# 4e passe : version 1.2, prête pour Google Play

| Domaine | 3e passe | Maintenant | Ce qui manque encore pour 100 |
|---|---|---|---|
| Design et identité | 90 | **93** | Essai sur un vrai téléphone (tailles d'écran variées) |
| Côté ludique | 75 | **80** | Volontairement sobre : confettis, compte à rebours qui parle, pas de quiz ni de passeport à tampons (retiré à ta demande) |
| Boutons et menus utiles | — | **95** | Plus aucun bouton mort ni doublon trouvé à l'inventaire |
| Fonctionnalités | 91 | **94** | Réserver dans l'appli (impossible sans contrat avec les sites) |
| Fiabilité | 91 | **93** | Mémoire des guides plus grande (IndexedDB) |
| Qualité des données | 84 | **87** | Clé Google (restaurants quand OpenStreetMap sature) |
| Conformité Play Store | 90 | **96** | Mettre la politique en ligne (étape 4 du guide) |
| **Global** | **89** | **93** | |

## Fait dans la 4e passe
**Identité** : nom, logo (avion en papier et soleil), signature « Pars léger, Escale prépare le reste. », couleurs, écran de démarrage corail. Tout est décrit dans GooglePlay/IDENTITE.md.

**Boutons corrigés**
- « 📍 Sur la carte » cassait l'écran d'un voyage : retiré (la carte du jour reste dans « Le parcours »).
- « ✈️ Enregistrer » renommé « Créer mon voyage » (c'est ce qu'il fait).
- « Partager » et « Ajouter à mon agenda » prennent maintenant **toutes les étapes** (Lisbonne + Sintra, jours 1 à 3), avec un seul titre.
- Changer les dates retire les vols choisis pour l'ancienne date et le dit.
- Destination sans aéroport à moins de 200 km : message clair (train ou voiture) au lieu d'une case vide.
- Faux boutons « Par quartier » remplacés par une phrase.
- « Vider la mémoire des guides » demande confirmation et remet à zéro le hors ligne.
- Doublon « Notes et avis sur Google Maps » retiré de la fiche d'un lieu.
- Rappel la veille : un vrai interrupteur au lieu d'une flèche.
- Valise : on peut retirer ses propres ajouts (✕), bouton « Ajouter » écrit en toutes lettres.
- « Avant de partir » (Outils) coche la même liste que la valise du prochain voyage.
- « Conseils officiels » ouvre la page du bon pays sur diplomatie.gouv.fr.
- Liste « À voir » vide : bouton « Voir tous les lieux ».

**Bugs trouvés en essayant**
- Météo d'un voyage : les jours du voyage prenaient le style des grandes cartes, on ne voyait que 2 jours sur 16.
- Le compteur des soirs avançait de travers : certains soirs n'avaient pas de dîner.
- Une pâtisserie proposée pour le dîner : les pâtisseries, glaciers et salons de thé ne sont plus proposés le soir.
- « Accident du funiculaire de Glória » proposé comme visite : accidents, attentats et catastrophes écartés.
- Bar de nuit proposé à un couple qui n'avait pas coché « Sortir » : seulement si on a envie de sortir ou entre amis.
- Feuilles de choix qui remontaient en haut à chaque touche.
- Noms d'aéroport trop longs (« Paris (Roissy-en-France, Val-d'Oise) ») ou en anglais (« Lisbon ») : « Paris », « Lisbonne ».
- Petits aérodromes proposés à côté d'un grand aéroport (Cascais à côté de Lisbonne) : écartés.
- Colmar affichait « 5 h 45 de route » depuis Paris : maintenant « 2 h 20 de train ».
- Climat : « jui » et « jui » pour juin et juillet.
- « Mon passeport » et ses tampons retirés à ta demande : les voyages terminés sont rangés dans « Déjà faits ».

**Repas décidés le jour même** (à ta demande) : plus de questions sur les repas avant le programme (parcours en 2 étapes : vols, style). Chaque midi et chaque soir propose 2 adresses recommandées près de l'endroit où l'on sera (notées 4,2+ sur Google avec la clé, sinon conseillées par les voyageurs du guide). Le jour même, la question « tu as envie de quoi ? » est mise en avant : une envie, un pique-nique, une adresse conseillée par quelqu'un, ou « je verrai sur place ». Le partage écrit « Idée : … » tant que rien n'est choisi.

**Y aller** : chaque destination montre le meilleur aéroport (les grands avant les petits aérodromes), la distance, le trajet jusqu'à la destination (bateau pour les îles : Capri → Naples NAP, navette puis bateau), un bouton vers les vols depuis ton aéroport et une autre possibilité.

**Pour développeurs uniquement** : réglages des clés SerpApi/Google cachés (7 touches sur le numéro de version pour les montrer).

**Google Play** : dossier GooglePlay complet (AAB signé, fiche, images, questionnaires, guide). 15 tests automatiques sur 15 réussis.

---

## Archive : 3e passe

Notes sur 100. La colonne « Avant » reprend la note sévère donnée juste avant cette passe.

| Domaine | Avant | Maintenant | Ce qui manque encore pour 100 |
|---|---|---|---|
| Design | 80 | **90** | Essai sur un vrai téléphone (tailles d'écran variées), petites animations de transition |
| Côté ludique | 70 | **75** | Volontairement simple, à ta demande : parcours en 3 étapes, compte à rebours, passeport. Pas de quiz ni de badges. |
| Fonctionnalités | 78 | **91** | Réserver dans l'appli (impossible sans contrat avec les sites), monde entier (prévu plus tard) |
| Toutes les destinations d'Europe | — | **85** | Petits lieux peu décrits sur Wikipédia : programme plus court ; essai réel complet à refaire depuis un téléphone (Wikipédia bloque le PC après trop de demandes) |
| Sécurité | 95 | **95** | Pont Android plus moderne (`addWebMessageListener`) |
| Vie privée | 96 | **96** | Mettre la politique en ligne avec une adresse de contact |
| Fiabilité | 89 | **91** | Mémoire des guides plus grande (IndexedDB) |
| Performance | 83 | **83** | — |
| Accessibilité | 87 | **89** | Essai avec TalkBack |
| Conformité Play Store | 90 | **90** | Héberger la politique, fiche « Sécurité des données » |
| Qualité du code | 82 | **85** | Tests de l'interface (clics simulés) |
| Qualité des données | 78 | **84** | Clé Google (restaurants quand OpenStreetMap sature) |
| **Global** | **85** | **89** | |

## Fait dans la 3e passe

**Design**
- Photo de secours quand le guide n'en a pas de bonne : Wikipédia en français, puis en anglais, puis Wikidata (Lisbonne a retrouvé une vraie photo).
- Montages de plusieurs photos écartés, comme les plans de métro.
- Sans photo : un fond coloré propre au pays, au lieu d'une carte grise.
- Le nom sous chaque icône de la barre du bas.
- Mode sombre vérifié écran par écran.
- Passeport moins chargé (3 cases vides au lieu de 6), texte qui ne se coupe plus.

**Fonctionnalités**
- 🔔 Rappel à 18 h la veille du départ, avec ton vol et l'état de ta valise (reprogrammé après un redémarrage du téléphone ; interrupteur dans Outils).
- 📅 « Ajouter à mon agenda » : le voyage et tout le programme dans Google Agenda.
- 📥 « Préparer pour le hors ligne » : guides, météo, programme et photos chargés d'avance ; bandeau « 📴 Hors ligne » quand le réseau coupe ; les pages et cartes déjà vues restent lisibles.
- 🔒 Jours de fermeture lus dans le guide : « Fermé le lundi d'après le guide » s'affiche sur le bon jour du programme.
- 🛏️ Où dormir (onglet Pratique) : le quartier le plus pratique, les adresses du guide, Booking et Airbnb déjà réglés sur tes dates.
- 🚆 Sans prendre l'avion : train, bus ou voiture depuis ta ville, sur Google Maps.
- Temps de trajet des idées calculés depuis ton aéroport (et non plus depuis Paris).

**Toutes les destinations d'Europe** (essai réel sur 50 lieux)
- « Porto » trouvait Porto-Novo (Bénin) : l'Europe passe maintenant devant.
- « Valletta » trouvait un village italien : La Valette (Malte) d'abord.
- « Taormine » était introuvable : recherche de secours par Wikipédia.
- Positano prenait le guide de Naples (à 50 km) : un guide d'un autre nom n'est accepté que sur place.
- Giethoorn n'avait rien à visiter : Wikipédia en anglais en renfort, et « Flâner dans le village » quand le lieu est la visite.
- Une réponse incomplète de Wikipédia n'est plus gardée 14 jours.

**Code** : 15 tests automatiques (`node --test tests/escale.test.js`), plus l'essai réel `node tests/europe.js`.

## Ce qui dépend de toi
1. Mettre `politique-confidentialite.html` en ligne (mise à jour : rappel, agenda, liens) avec une adresse de contact dédiée.
2. La clé Google, quand tu auras ta carte : le projet « Escale » est déjà créé dans ta console.
