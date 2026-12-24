# Changer l'appli sans repasser par Apple ni Google

Demande de Damien, 24/12/2026 : « on peut tout modifier directement ». Les écrans (textes,
images, offres, parcours, corrections) se changent en quelques minutes. L'appli va les chercher à
chaque ouverture sur `lisetlead.com/ecrans/`, et les montre à l'ouverture suivante.

## Publier un changement

1. Écrire le changement sur `appli-mois` (dossier `readest-mois`), essais verts.
2. `git push github appli-mois:appli-ecrans` : GitHub construit, signe et contrôle les deux
   paquets (« Écrans de l'appli », 3 à 5 minutes, 2 Mo environ quand peu de choses changent).
3. `node scripts/ecrans/mettre-en-ligne.mjs <numéro de la construction>` depuis
   `apps/readest-app`. Il contrôle encore, met en ligne, et relit depuis l'extérieur.
4. Vérifier sur un téléphone : ouvrir l'appli, la fermer, la rouvrir. « À propos » dit de quel jour
   sont ses écrans.

Un défaut est parti ? Republier le commit d'avant (étapes 2 et 3) : les téléphones prennent toujours
le plus récent. `mettre-en-ligne.mjs retirer <ios|android>` arrête seulement la distribution.

Tant qu'un paquet est en ligne, quelqu'un qui vient d'installer l'appli l'attend à sa toute première
ouverture (quatre secondes au plus), pour voir tout de suite les bons écrans. Ne publier que ce qui
le vaut, et retirer le paquet quand une version des boutiques contient déjà tout.

Ne jamais pousser `appli-mois` pour ça : cette branche fabrique les applis des boutiques.

## Ce qui repasse quand même par les boutiques

Tout ce qui est dans le téléphone et pas dans la page : `src-tauri` (Rust, Swift, Kotlin), donc les
achats, les notifications, l'icône, le nom, les autorisations. Quand la page a besoin de quelque
chose de nouveau là-dedans, augmenter `SOCLE` (`src-tauri/src/ecrans.rs`) dans la même version :
les anciennes applis gardent alors les écrans faits pour elles.

Règles relues le 24/12/2026. Google (« Device and Network Abuse ») le permet pour les pages web
d'une appli. Apple aussi (accord développeur, 3.3.1 B) tant que l'appli reste ce qu'elle est, une
liseuse ; mais son règlement d'examen (2.5.2) refuse le code téléchargé qui ajoute une fonction, et
depuis octobre 2026 (2.5.19) une fonction cachée, ou ajoutée après coup, peut coûter l'appli et le
compte de développeur. Le mécanisme est déclaré dans les notes envoyées à Apple : « corrections,
such as wording, layout and bug fixes ».
Donc : textes, images, offres, parcours et corrections en direct ; une vraie nouvelle fonction part
avec une version des boutiques. Pendant un examen d'Apple, ne rien changer en ligne pour l'iPhone.

## Après chaque version envoyée aux boutiques

Copier `ecrans-<plateforme>-<version>.json` (joint à la construction) dans
`socles/<socle>/<plateforme>-<version>.json`, et l'enregistrer dans git. Un paquet ne contient que
ce qui a changé depuis ces versions-là : sans ce fichier, l'appli refuse le paquet. Retirer les
fichiers des versions que plus personne n'a allège les paquets.

## Ce qui protège le lecteur

- Un paquet doit être signé par nous (clé `TAURI_SIGNING_PRIVATE_KEY`, chez GitHub) et complet.
- Des écrans qui ne s'affichent pas en 25 secondes sous les yeux du lecteur, ou la troisième fois
  qu'il les ouvre, sont abandonnés : ceux d'avant reviennent tout seuls.
- Donc ce que l'appli garde sur le téléphone (réglages, progression, livres) doit toujours pouvoir
  être relu par les écrans d'avant : ajouter une information, ne pas en changer la forme.
- La recherche et le téléchargement sont dans la partie native : une page cassée n'empêche pas la
  suivante d'arriver.
