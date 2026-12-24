# Changer l'appli sans repasser par Apple ni Google

Demande de Damien, 24/12/2026 : « on peut tout modifier directement ». Les écrans (textes,
images, offres, parcours, corrections) se changent en quelques minutes. L'appli va les chercher à
chaque ouverture sur `lisetlead.com/ecrans/`, et les montre à l'ouverture suivante.

## Publier un changement

1. Écrire le changement sur `appli-mois` (dossier `readest-mois`), essais verts.
2. `git push github appli-mois:appli-ecrans` : GitHub construit, signe et contrôle les deux
   paquets (« Écrans de l'appli », 5 à 8 minutes).
3. `node scripts/ecrans/mettre-en-ligne.mjs <numéro de la construction>` depuis
   `apps/readest-app`. Il contrôle encore, met en ligne, et relit depuis l'extérieur.
4. Vérifier sur un téléphone : ouvrir l'appli, la fermer, la rouvrir. « À propos » dit de quel jour
   sont ses écrans.

Un défaut est parti ? Republier le commit d'avant (étapes 2 et 3) : les téléphones prennent toujours
le plus récent. `mettre-en-ligne.mjs retirer <ios|android>` arrête seulement la distribution.

## Ce qui repasse quand même par les boutiques

Tout ce qui est dans le téléphone et pas dans la page : `src-tauri` (Rust, Swift, Kotlin), donc les
achats, les notifications, l'icône, le nom, les autorisations. Quand la page a besoin de quelque
chose de nouveau là-dedans, augmenter `SOCLE` (`src-tauri/src/ecrans.rs`) dans la même version :
les anciennes applis gardent alors les écrans faits pour elles.

Les règles d'Apple (accord développeur, 3.3.1 B) et de Google permettent ces mises à jour tant que
l'appli reste ce qu'elle est : une liseuse. Ne jamais s'en servir pour autre chose.

## Après chaque version envoyée aux boutiques

Copier `ecrans-<plateforme>-<version>.json` (joint à la construction) dans
`socles/<socle>/<plateforme>-<version>.json`, et l'enregistrer dans git. Un paquet ne contient que
ce qui a changé depuis ces versions-là : sans ce fichier, l'appli refuse le paquet. Retirer les
fichiers des versions que plus personne n'a allège les paquets.

## Ce qui protège le lecteur

- Un paquet doit être signé par nous (clé `TAURI_SIGNING_PRIVATE_KEY`, chez GitHub) et complet.
- Des écrans qui ne s'affichent pas en 25 secondes, ou après trois ouvertures, sont abandonnés :
  ceux d'avant reviennent tout seuls.
- La recherche et le téléchargement sont dans la partie native : une page cassée n'empêche pas la
  suivante d'arriver.
