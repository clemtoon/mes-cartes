---
name: promouvoir
description: Faire passer la beta de Whatstock (beta/) en app principale (racine du dépôt) — copie, titre sans β, version datée, caches de la racine préservés, harnais sur les deux, publication. À utiliser quand le propriétaire dit « passe la beta en prod », « promeus la beta », « la beta devient l'app ».
---
# Promouvoir la beta en app principale

La racine (`index.html`, `sw.js`, `img/`, `data/`, `fonts/`) est l'app principale ; `beta/` a la même structure.
Les deux partagent l'origine, donc le stockage des caches : leurs préfixes doivent rester distincts
(`whatstock-vN` / `whatstock-img` pour la racine, `whatstock-beta-vN` / `whatstock-beta-img` pour la beta).

Demander confirmation avant de pousser : c'est l'app que le propriétaire utilise tous les jours.

## 1. Partir de la beta en ligne
- `git fetch origin main` ; `main` à jour. La beta à promouvoir doit déjà être publiée (skill `publier`) et validée par le propriétaire.
- Référence de l'app actuelle : `node tools/smoke.mjs "$S/app-avant" .` (scratchpad `$S`).

## 2. Copier
```bash
cp beta/index.html index.html
cp -r beta/img/. img/ && cp -r beta/data/. data/ && cp -r beta/fonts/. fonts/
```
Supprimer à la racine les fichiers de `img/`, `data/`, `fonts/` qui n'existent plus dans `beta/` (`git rm`).
Ne PAS copier `beta/sw.js` tel quel (voir étape 4).

## 3. Adapter index.html (racine seulement)
- `<title>Whatstock β</title>` → `<title>Whatstock</title>` ; `apple-mobile-web-app-title` → `Whatstock`.
- Dans le `<h1 class="multi">`, retirer `<span>β</span>` (garder `aria-label="Whatstock"`).
- `<meta name="build">` → la date du jour au format `aaaa-mm-jj-n` (n = 1, ou suivant si déjà publiée ce jour).
- Chercher tout autre « β » ou « beta » affiché : `grep -n "β" index.html`.
- Contrôle : `diff beta/index.html index.html` ne doit montrer QUE ces lignes (build, title, apple title, h1).

## 4. Service worker de la racine
- Reporter dans `sw.js` les changements faits dans `beta/sw.js` depuis la dernière promotion (`git log -p -- beta/sw.js`), en gardant
  les lignes propres à la racine : `CACHE = 'whatstock-vN'`, `IMG = 'whatstock-img'`, le filtre d'`activate` `/^whatstock-v\d+$/`
  et ses commentaires.
- Passer `CACHE` à `whatstock-vN+1` si un fichier de `SHELL` a changé (en pratique presque toujours après une promotion).
- Contrôle : `diff beta/sw.js sw.js` ne montre que les noms de caches, le filtre d'`activate` et leurs commentaires.

## 5. Vérification (délégable au `testeur`)
- `node tools/smoke.mjs "$S/app-apres" .` et `node tools/smoke.mjs "$S/beta" beta` : 0 erreur, aucun 404.
- `node tools/compare.mjs "$S/beta" "$S/app-apres"` : seule différence attendue, le « β » du titre (zone x≈210–246, y≈18–42).
- `node tools/compare.mjs "$S/app-avant" "$S/app-apres"` : différences = les nouveautés de la beta ; les décrire.

## 6. Publier
Commit `App : <ce que la beta apporte, en effets visibles>` + lignes d'attribution de l'environnement ;
`git push origin HEAD:main` (avance rapide). La branche miroir `beta` ne change pas (sauf si `beta/` a changé).

## 7. Compte rendu
Version publiée, adresse `https://clemtoon.github.io/mes-cartes/`, différences constatées. Rappeler que l'app installée se
recharge seule à la prochaine ouverture, et que rien n'a été testé sur un vrai iPhone.
