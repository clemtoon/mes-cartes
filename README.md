# Whatstock

PWA (sans étape de build) pour suivre l'achat et la revente de cartes Pokémon (Wizards) et tenir un binder de collection.
Servie telle quelle par GitHub Pages ; l'interface, les commentaires et les messages de commit sont en français.

## Structure

```
index.html                   app PRINCIPALE : CSS + HTML + JS dans un seul fichier (base Supabase)
sw.js                        service worker de l'app (portée /mes-cartes/) : hors ligne, cache des images de cartes
img/                         icônes (96, 180) et logo Édition 1
data/wiz.json                cartes Wizards et noms d'extension (figés depuis TCGdex)
data/dex-fr.json             Pokédex 1–251 en français (type, catégorie, description)
fonts/                       polices VT323 et Press Start 2P (woff2)
beta/                        canal BETA : même structure (index.html, sw.js, img/, data/, fonts/), autonome sous /beta/
tools/smoke.mjs              harnais de test Playwright (base simulée, captures) de l'app ou de la beta
tools/compare.mjs            comparaison de deux passages du harnais (textes et captures)
tools/conso.html             tableau de bord de consommation de tokens Claude Code (hors app) ; conso-export.mjs et conso-serve.mjs l'alimentent
.github/workflows/keep-alive.yml   ping quotidien de la base Supabase
```

## App et beta

- **App** : `https://clemtoon.github.io/mes-cartes/` (racine du dépôt).
- **Beta** : `…/mes-cartes/beta/`, là où se fait le développement ; on y teste avant de promouvoir à la racine.

Les deux parlent à la même base Supabase. Chaque canal garde sa propre copie des fichiers : la beta doit rester
autonome sous `/beta/` (portée de son service worker).

La branche `beta` du dépôt (sur `origin`) est un miroir du dossier `beta/` : chaque publication de la beta y ajoute un
commit dont l'arborescence est le contenu de `beta/`.

### Caches hors ligne séparés

L'app et la beta sont sur la même origine, donc partagent le même stockage de caches du navigateur. Chaque service worker
a son préfixe et, à l'activation, n'efface que ses propres anciennes versions :

- app (`sw.js`) : `whatstock-vN` (coquille) et `whatstock-img` (images) ; efface les `whatstock-vN` autres que le sien ;
- beta (`beta/sw.js`) : `whatstock-beta-vN` et `whatstock-beta-img` ; efface les `whatstock-beta-vN` autres que le sien.

Avec les mêmes noms, mettre à jour l'une effaçait la coquille hors ligne de l'autre. La portée de l'app (`/mes-cartes/`)
contient `/mes-cartes/beta/`, mais les pages de la beta sont contrôlées par le service worker de la beta (portée plus précise).

### Promouvoir la beta en app (à la main, pas de script)

1. Recopier `beta/index.html`, `beta/sw.js`, `beta/img/`, `beta/data/`, `beta/fonts/` à la racine (les chemins sont relatifs).
2. Dans `index.html` de la racine uniquement :
   - `<title>Whatstock β</title>` → `Whatstock`, et `apple-mobile-web-app-title` → `Whatstock` ;
   - retirer le `<span>β</span>` du titre `h1.multi` (garder `aria-label="Whatstock"`) ;
   - `<meta name="build">` → valeur de l'app au format date, ex. `2026-12-16-2` (suffixe incrémenté dans la journée).
   Vérifier qu'il ne reste aucun « β » : `grep -n "β" index.html`.
3. Dans `sw.js` de la racine : remettre le préfixe de l'app, `CACHE = 'whatstock-vN'` (N plus grand que le précédent de
   l'app) et `IMG = 'whatstock-img'`, avec le filtre d'activation `/^whatstock-v\d+$/` (ne jamais effacer `whatstock-beta-`).
4. Lancer le harnais sur les deux (`node tools/smoke.mjs <dossier> .` et `… beta`) et les comparer : seule différence
   attendue, le « β » du titre.
5. Publier.

### Première ouverture de la nouvelle app

L'ancienne version de l'app gardait sa propre clé sur le téléphone. Si elle diffère de la clé de la base, l'app installée
affiche l'écran d'accès à sa première ouverture : coller la clé, ou ouvrir le lien d'installation `…/mes-cartes/#k=<clé>`.

## Publier

Un push sur la branche par défaut publie le site (GitHub Pages).
- **Toujours** changer `<meta name="build" content="…">` dans la page publiée : l'app installée compare cette valeur
  et se recharge seule (`beta-N` pour la beta, date `aaaa-mm-jj-n` pour l'app).
- Changer aussi `CACHE` dans le `sw.js` du canal (`whatstock-vN` à la racine, `whatstock-beta-vN` dans `beta/`) dès
  qu'un fichier de la coquille change (liste `SHELL` : page, images, données, polices), sinon les téléphones gardent l'ancien.

## Suivre sa consommation

Outils pour voir les tokens (et un coût **estimé**) de Claude Code par session, requête et agent, avec un peu de jeu (niveau, boss du budget, score, succès).
Aucune dépendance ; les données restent dans le navigateur (`localStorage`), rien n'est envoyé.

- **Exporter** (fin de session) : `node tools/conso-export.mjs [dossier]` lit `~/.claude/projects/**/*.jsonl` et écrit un petit
  `conso-AAAA-MM-JJ.json` (quelques Ko) dans le dossier courant (`--out <dossier>` pour changer). Les transcriptions d'une session cloud disparaissent avec
  le conteneur : exporter avant la fin, récupérer le fichier.
- **Déposer** : ouvrir `tools/conso.html` (en fichier, ou via le serveur ci-dessous), puis Réglages (ou accueil) → choisir le(s) fichier(s) ou les glisser sur la page.
  Les `.json` exportés et les `.jsonl` bruts (plusieurs à la fois, dossier sur ordinateur) fusionnent l'historique par session, sans doublons.
- **Lire** : Bilan (totaux, dresseur, boss du jour, score A–S, 14 jours, podium ; toucher un jour filtre tout), Sessions (détail par requête, agent, modèle),
  Agents, Succès, Réglages (prix par modèle, budget quotidien, effacer). Bouton « Données de démo » pour essayer.
- **En direct** : `node tools/conso-serve.mjs [dossier] [--port 8787]` sert la page sur `http://localhost:8787` (127.0.0.1 uniquement) et pousse chaque
  nouvel appel (Server-Sent Events) : pastille « EN DIRECT », session en cours, agents actifs, XP et PV du boss qui bougent. Le direct fonctionne là où les
  transcriptions sont lues : sur l'ordinateur pour les sessions locales. Pour une session cloud, il faudrait lancer le serveur dans le conteneur, que le
  téléphone ne peut pas joindre : d'où l'export de fin de session.
- Le fichier exporté contient le début (70 caractères) de chaque requête : ne pas le committer dans un dépôt public
  (`node tools/conso-export.mjs --anonyme` produit la version sans texte : « Requête N », sans descriptions ni dossier).
- **Suivi cloud (presque en direct, y compris sur téléphone)** : `.claude/settings.json` déclenche `tools/conso-sync.mjs` à chaque fin de réponse
  (hooks `Stop`, `SubagentStop`, `SessionEnd`). Le script rend la main tout de suite, puis, en tâche de fond, lit les transcriptions, en tire un JSON
  anonyme et le pousse (sans `--force`, sans toucher à l'arbre de travail ni à l'index) dans `conso.json` sur la branche orpheline **`conso`**,
  en fusionnant avec ce que d'autres sessions y ont déjà mis. Au plus un push toutes les 20 s, rien si rien n'a changé, erreurs avalées
  (journal : `<tmp>/conso-sync.log`). `tools/conso.html` lit ce fichier toutes les 20 s (API GitHub, `ETag` : les 304 ne comptent pas dans les
  60 requêtes/h) : pastille « CLOUD · il y a X s » ; dépôt, branche et activation se règlent dans Réglages → Cloud. Délai attendu : 20 à 60 s.
  Le mode direct local (`conso-serve.mjs`) prime quand il est actif.
- **Ouverture automatique** (ordinateur) : le hook `SessionStart` lance `tools/conso-ouvre.mjs`, qui démarre `conso-serve.mjs` (port 8787) s'il ne tourne pas
  et ouvre la page dans le navigateur, une seule fois. Ignoré en session cloud (pas d'écran) : là, ouvrir la page et lire la source Cloud.
  Pour l'avoir dans tous les projets, mettre le même hook dans `~/.claude/settings.json` avec le chemin complet du script.
  - **Public** (le dépôt l'est) : identifiant de session, heures (à l'heure près), tokens, famille de modèle, types d'agents (`dev`, `designer`…), nombres d'appels.
  - **Jamais publié** : texte des prompts (les requêtes sont « Requête 1 », « Requête 2 »…), descriptions des sous-agents, chemins, noms de branches.
    `node tools/conso-anonyme-test.mjs` le vérifie sur de fausses transcriptions ; la synchro refuse de pousser si un texte d'origine survit.
  - **Désactiver** : retirer les hooks de `.claude/settings.json`, puis supprimer la branche (`git push origin --delete conso`). La page peut aussi
    ne plus lire le cloud (Réglages → Cloud).
- Les montants sont des estimations (grille modifiable dans Réglages) ; la « facture Claude Code » (`cost-state`) n'est affichée que si la transcription la contient.

## Serveur

- Base **Supabase**, une seule fonction RPC `api(key, action, args)` (`POST /rest/v1/rpc/api`).
  Actions utilisées : `rows` (lignes + boîte de réception Vinted), `add`, `update`, `sold`, `delete`, `inboxDone`.
- La clé de l'app reste sur l'appareil (`localStorage`) : elle arrive par le lien d'installation `…/#k=<clé>`
  (ou `…/beta/#k=<clé>`) ou en la collant sur l'écran d'accès. Elle ne doit jamais apparaître dans le code.
- La clé `sb_publishable_…` présente dans le code est publique par conception : sans la clé de l'app, `api()` refuse tout.
- `keep-alive.yml` interroge la base chaque jour (le plan gratuit met en pause un projet inactif) et échoue,
  donc prévient par e-mail, si la réponse n'est pas le refus attendu.
- Hors du dépôt : le SQL Supabase (table, fonction `api`) et la lecture des reçus Vinted dans Gmail, qui alimente
  la boîte de réception de la base.

## Données

- `data/wiz.json` : `{ sets: { id: nom }, cards: { set: [[n°, nom, chemin image, rareté, type TCG], …] } }`
  (ex. `["1", "Alakazam", "base/base1/1", "R", "P"]`).
- `data/dex-fr.json` : tableau indexé par n° de Pokédex − 1 → `[type, catégorie, description]`.

Les deux ont été générés depuis TCGdex par `tools/buildwiz.js`, qui **n'est pas dans le dépôt**. S'il est réécrit,
il doit produire le 5e élément (type TCG) de chaque carte de `wiz.json`.

## Tests

Node 22 ou plus et Playwright (Chromium) : déjà présents dans les sessions Claude ; en local `npm i -D playwright`
puis `npx playwright install chromium`.

```
node tools/smoke.mjs /tmp/avant            # avant la modification (beta/ par défaut)
node tools/smoke.mjs /tmp/apres            # après
node tools/compare.mjs /tmp/avant /tmp/apres
node tools/smoke.mjs /tmp/app .            # l'app principale (racine du dépôt)
```

`smoke.mjs <sortie> [dossier de l'app = beta]` sert le dossier en local, simule Supabase, TCGdex et les sprites, fige la
date, parcourt les onglets et les fiches, et sort en erreur sur toute erreur JS / console, étape ratée ou fichier local
introuvable (HTTP ≥ 400). `compare.mjs` signale les textes changés et les captures qui diffèrent de plus de 0,1 % des pixels.
