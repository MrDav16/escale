# Essais avec 50 voyageurs simulés — 10 décembre 2026

## Comment

- **Le simulateur** (`tests/voyageurs.js`) fait « voyager » 50 personnes avec le vrai code de l'appli et les vraies données d'Internet.
  - Les destinations : grandes villes, villages, îles, montagne, et des voyages en plusieurs étapes (Naples + Capri + Pompéi, Lisbonne + Sintra, Venise + Vérone).
  - Il varie les heures d'avion et les rythmes : cool, équilibré, intense.
- **Il vérifie chaque journée :**
  - pas de lieu en double, pas 5 églises le même jour ;
  - pas de trajet de plus de 40 min ;
  - le jour du départ, on ne rate pas l'heure de l'aéroport ;
  - le jour d'arrivée et le jour du départ sont bien remplis ;
  - pas plus de 14 km à pied dans la journée ;
  - les photos sont là ;
  - à chaque repas, de vraies idées de restaurant tout près : typiques, pas de chaîne, pas de snack le soir.
- **Visite de l'appli sur l'émulateur, écran par écran**, pour 13 destinations :
  - Paris, Hallstatt, Santorin, Barcelone, Édimbourg, Kotor, Zermatt, Rome, Berlin, Lisbonne, Dubrovnik, Positano, Porto ;
  - les erreurs JavaScript sont maintenant écrites dans le journal du téléphone (étiquette `EscaleJS`) : **aucune erreur**.

## Résultat

| | Résultat |
|---|---|
| Voyageurs sans aucun problème (série finale) | 46 / 50 |
| Repas avec au moins une idée « typique » à quelques minutes | 184 / 204 (90 %) |
| Temps pour trouver les restaurants autour des repas | moins de 1 s, contre environ 53 s avant, souvent en échec |
| Erreurs JavaScript sur l'émulateur | 0 |

Dans la première série, avant les corrections, les 9 premiers voyageurs comptaient déjà 3 voyages à problèmes : Londres, Berlin, Budapest.

Les 4 cas restants sont des journées un peu légères dans des destinations où les sources ouvertes connaissent peu de lieux : Santorin, Dubrovnik, Pompéi, Tromsø.

## Bugs trouvés et corrigés

1. **Porto sans guide.** Le district s'appelle aussi « Porto », et l'appli écartait la page pour ne pas confondre la ville avec sa région. Le guide est maintenant chargé : 52 lieux.
2. **Rome sans Vatican ni Panthéon.**
   - La page principale du guide ne listait aucun lieu, et les quartiers n'étaient pas lus. C'est corrigé.
   - Les monuments cités dans le texte avec leur position sont maintenant repris.
   - La notoriété compte plus : le Colisée passe devant une petite église.
3. **Londres sans Westminster, Big Ben ni Buckingham.** Ces lieux mondialement connus, absents du guide, valent maintenant un lieu du guide. Le « Carnaval de Notting Hill » (un événement) n'est plus proposé comme visite.
4. **Berlin, jour du départ.** La dernière visite finissait 34 min après l'heure de départ pour l'aéroport : les trajets en métro sont maintenant comptés.
5. **Berlin, journée en banlieue.** Une journée entière était passée à Hohenschönhausen, alors qu'il restait l'Alexanderplatz. Les lieux à plus de 4 km du centre doivent maintenant être nettement meilleurs pour passer devant.
6. **Kotor.**
   - Les banlieues (« Glavati, ville du Monténégro ») étaient présentées comme des monuments, à cause du mot « Monténégro » pris pour un « mont ».
   - Les villages voisins chassaient les vrais monuments de la liste.
7. **Positano.** Le programme partait visiter des églises d'une autre ville (13 km) et une chaîne de montagnes entière. Les petites destinations restent maintenant près du village, avec une « flânerie dans les ruelles », et le reste devient des excursions.
8. **Dubrovnik.** Les 13 lieux étaient étalés sur 4 jours, soit 1 h 30 de visites par jour. L'appli fait maintenant 2 bonnes journées, puis des excursions.
9. **Pique-nique absurde.**
   - Un pique-nique était conseillé en plein Londres quand le serveur de restaurants ne répondait pas, ou au centre de Zermatt avant la fin de la recherche.
   - Le pique-nique est maintenant proposé seulement quand on sait qu'il n'y a vraiment rien autour.
   - Pendant la recherche, l'appli affiche « Recherche des petites adresses autour… ».
10. **Dîner introuvable.**
    - Le dîner était cherché au milieu du Tage (pont du 25-Avril) ou au sommet de Santorin.
    - L'appli cherche maintenant près de la visite d'avant, sinon au centre.
11. **Venise.** 5 églises le jour du départ : la limite de 3 s'applique maintenant aussi ce jour-là.
12. **Pause gourmande au Starbucks.** Les chaînes sont écartées.
13. **Ouzerie grecque à Rome marquée « typique ».** Corrigé.
14. **« Métro, tram ou bus » à Positano.** Remplacé par « transports en commun ».

## Changement de serveur : Geoapify

- Les restaurants, cafés et commerces viennent toujours d'OpenStreetMap, mais passent maintenant par Geoapify : un serveur professionnel, rapide et fiable.
- Le compte est gratuit : 3 000 crédits par jour, soit environ 60 voyages préparés par jour.
- La clé est dans `cles\geoapify.txt`. C'est un fichier privé, à garder comme le dossier `signature`. Elle est intégrée à l'appli au moment de la compilation.
- Sans clé, ou si Geoapify ne répond pas, l'appli repasse par les anciens serveurs.
- Geoapify est déclaré dans la politique de confidentialité, la fiche Google Play et la page sécurité des données.

## Limites connues

- **Grande île tapée seule** (« Majorque ») : le centre tombe au milieu de l'île. Il vaut mieux choisir la ville (Palma).
- **Données incomplètes :** les sources ouvertes connaissent peu de lieux dans certaines petites villes (Funchal, Óbidos), et le type de cuisine ou la terrasse ne sont pas toujours renseignés pour les restaurants.
