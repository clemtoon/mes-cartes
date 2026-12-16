---
name: publier
description: Publier la beta de Whatstock (dossier beta/) — version et cache à jour, harnais vérifié, commit « Beta : … » poussé sur main, puis miroir sur la branche beta. À utiliser quand le propriétaire dit « publie », « pousse sur la beta », « mets en ligne la beta ».
---
# Publier la beta

GitHub Pages sert `main` : la beta est en ligne dès que `main` contient le nouveau `beta/`.
La branche `beta` est un miroir du dossier `beta/` : à chaque publication, un commit dont l'arbre est exactement `beta/`.

Arrête-toi et demande au propriétaire si une étape échoue ; ne force jamais un push (`--force`), ne réécris pas l'historique.

## 1. État de départ
- `git fetch origin main beta` ; travailler sur `main` à jour (ou sur la branche de session, à fusionner en avance rapide dans `main` à l'étape 5).
- `git diff --stat origin/main -- beta/` : il doit y avoir quelque chose à publier. Sinon, le dire et s'arrêter.
- Rien d'autre que `beta/` (et éventuellement `tools/`, docs) ne doit changer : si la racine (`index.html`, `sw.js`, `img/`, `data/`, `fonts/`) a changé, c'est une promotion → skill `promouvoir`.

## 2. Version et cache
- `beta/index.html` : `<meta name="build" content="beta-N">` → `beta-N+1` (toujours, sinon les apps installées ne se rechargent pas).
- Si un fichier de la liste `SHELL` de `beta/sw.js` a changé depuis `origin/main` (hors `index.html`) — vérifier avec
  `git diff --name-only origin/main -- beta/img beta/data beta/fonts beta/sw.js` — passer `CACHE` de `whatstock-beta-vN` à `whatstock-beta-vN+1`.
  Ne jamais toucher au préfixe : `whatstock-beta-` est réservé à la beta (`whatstock-v` / `whatstock-img` sont à l'app).

## 3. Vérification
Dossiers de sortie dans le scratchpad de la session (`$S` ci-dessous), jamais dans le dépôt.
- Référence = la beta actuellement en ligne :
  `git worktree add "$S/ref" origin/main && (cd "$S/ref" && node tools/smoke.mjs "$S/avant" beta) ; git worktree remove --force "$S/ref"`
- Nouvelle version : `node tools/smoke.mjs "$S/apres" beta` puis `node tools/compare.mjs "$S/avant" "$S/apres"`.
- Le smoke doit passer (0 erreur, aucun 404). Chaque différence de compare doit correspondre à un changement voulu :
  regarder les captures concernées et le dire. Une différence inexpliquée = on ne publie pas.
- Délégable au sous-agent `testeur`.

## 4. Commit
Message en français, au format du dépôt : `Beta : <effet visible 1> ; <effet visible 2>` (ajouter `Closes #n` pour une issue),
suivi des lignes d'attribution demandées par l'environnement. Pas d'identifiant de modèle dans le message.

## 5. Pousser sur main
- `git push origin HEAD:main` (doit être une avance rapide). Si refusé : `git fetch origin main && git merge --no-edit origin/main`,
  relancer l'étape 3 si `beta/` a bougé, puis pousser.
- Pousser aussi la branche de session si on travaille sur une branche `claude/…`.

## 6. Miroir sur la branche beta
```bash
git fetch origin beta
C=$(git commit-tree HEAD:beta -p origin/beta -m "<même message que le commit>")
git push origin "$C:refs/heads/beta"
```
Vérifier : `git rev-parse origin/beta^{tree}` (après `git fetch origin beta`) = `git rev-parse HEAD:beta`.

## 7. Compte rendu
Version publiée (`beta-N`), cache changé ou non, résultat du harnais et différences expliquées, adresses :
beta `https://clemtoon.github.io/mes-cartes/beta/`. Rappeler que rien n'a été testé sur un vrai iPhone.
