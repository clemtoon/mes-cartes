# Consignes pour les sessions Claude

Lire `README.md` d'abord (structure, serveur, données, tests).

- Travailler dans `beta/` ; ne toucher à la prod (`index.html` et `img/` à la racine) que si c'est demandé.
- Pas d'étape de build, pas de dépendance : l'app tient dans `beta/index.html` (CSS + HTML + JS). Garder ce format.
- Commentaires en français, qui expliquent le pourquoi (souvent un bug iPhone ou un choix d'usage), pas le quoi.
- Chemins : images dans `img/`, données dans `data/`, polices dans `fonts/` (sous `beta/` pour la beta).
  `beta/sw.js` reste dans `beta/` (portée /beta/). Ne pas toucher aux adresses externes (TCGdex, PokeAPI).
- À chaque publication : changer `<meta name="build">` (ex. `beta-63` → `beta-64`). Si un fichier de la liste
  `SHELL` de `beta/sw.js` change (page exceptée), changer aussi `CACHE` (`whatstock-vN`).
- Avant chaque commit : `node tools/smoke.mjs <dossier>` puis `node tools/compare.mjs <référence> <dossier>`.
  Le harnais doit passer ; expliquer toute différence de capture ou de texte.
- Mobile d'abord : iPhone de 320 à 430 px de large, et respecter `prefers-reduced-motion`.
- Jamais de clé de l'app dans le code ni dans une adresse : elle vit dans `localStorage` (lien `#k=`).
- Commits en français, au format « Beta : … » (ou « Prod : … », « Outils : … »), décrivant l'effet visible
  pour l'utilisateur, plusieurs changements séparés par « ; ».
