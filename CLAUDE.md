# Consignes pour les sessions Claude

Lire `README.md` d'abord (structure, serveur, données, tests, promotion de la beta).

- Travailler dans `beta/` ; ne toucher à l'app principale (racine : `index.html`, `sw.js`, `img/`, `data/`, `fonts/`)
  que si c'est demandé, en général pour y promouvoir la beta (liste d'étapes dans le README).
- Pas d'étape de build, pas de dépendance : l'app tient dans un seul `index.html` (CSS + HTML + JS). Garder ce format.
- Commentaires en français, qui expliquent le pourquoi (souvent un bug iPhone ou un choix d'usage), pas le quoi.
- Chemins : images dans `img/`, données dans `data/`, polices dans `fonts/` (sous `beta/` pour la beta).
  `beta/sw.js` reste dans `beta/` (portée /beta/). Ne pas toucher aux adresses externes (TCGdex, PokeAPI).
- À chaque publication : changer `<meta name="build">` (ex. `beta-64` → `beta-65` ; date `aaaa-mm-jj-n` pour l'app).
  Si un fichier de la liste `SHELL` du `sw.js` change (page exceptée), changer aussi `CACHE`.
- Préfixes de cache distincts, ne pas les mélanger : `whatstock-vN` / `whatstock-img` pour l'app,
  `whatstock-beta-vN` / `whatstock-beta-img` pour la beta. Chaque service worker n'efface que les siens.
- Avant chaque commit : `node tools/smoke.mjs <dossier> [beta|.]` puis `node tools/compare.mjs <référence> <dossier>`.
  Le harnais doit passer ; expliquer toute différence de capture ou de texte.
- Mobile d'abord : iPhone de 320 à 430 px de large, et respecter `prefers-reduced-motion`.
- Jamais de clé de l'app dans le code ni dans une adresse : elle vit dans `localStorage` (lien `#k=`).
- Commits en français, au format « Beta : … » (ou « App : … », « Outils : … »), décrivant l'effet visible
  pour l'utilisateur, plusieurs changements séparés par « ; ».
