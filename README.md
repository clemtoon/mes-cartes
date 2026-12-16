# Whatstock

PWA (sans étape de build) pour suivre l'achat et la revente de cartes Pokémon (Wizards) et tenir un binder de collection.
Servie telle quelle par GitHub Pages ; l'interface, les commentaires et les messages de commit sont en français.

## Structure

```
index.html                   app de PRODUCTION (ancienne version, serveur Google Apps Script, pas de service worker)
img/                         icônes et logo Édition 1 de la prod
beta/                        app BETA (version en cours), autonome sous /beta/ pour le service worker
  index.html                 toute l'app : CSS + HTML + JS dans un seul fichier
  sw.js                      service worker (portée /beta/) : hors ligne, cache des images de cartes
  img/                       icônes (96, 180) et logo Édition 1
  data/wiz.json              cartes Wizards et noms d'extension (figés depuis TCGdex)
  data/dex-fr.json           Pokédex 1–251 en français (type, catégorie, description)
  fonts/                     polices VT323 et Press Start 2P (woff2)
tools/smoke.mjs              harnais de test Playwright de la beta (base simulée, captures)
tools/compare.mjs            comparaison de deux passages du harnais (textes et captures)
.github/workflows/keep-alive.yml   ping quotidien de la base Supabase
```

## Prod et beta

- **Prod** : `https://clemtoon.github.io/mes-cartes/` (racine du dépôt).
- **Beta** : `…/mes-cartes/beta/`, là où se fait le développement.

Chaque canal garde sa propre copie des images : la beta doit rester autonome sous `/beta/` (portée du service worker).
Le passage d'une beta en prod n'est pas automatisé : le chemin prévu est de recopier le contenu de `beta/` à la racine
(page, `sw.js`, `img/`, `data/`, `fonts/` ; les chemins sont relatifs, la portée du service worker suit), de donner
une valeur de prod à `<meta name="build">`, puis de publier (la prod passe alors sur Supabase).

## Publier

Un push sur la branche par défaut publie le site (GitHub Pages).
- **Toujours** changer `<meta name="build" content="…">` dans la page publiée : l'app installée compare cette valeur
  et se recharge seule.
- Changer aussi `const CACHE = 'whatstock-vN'` dans `beta/sw.js` dès qu'un fichier de la coquille change
  (liste `SHELL` : page, images, données, polices), sinon les téléphones gardent l'ancien.

## Serveur

- Beta : base **Supabase**, une seule fonction RPC `api(key, action, args)` (`POST /rest/v1/rpc/api`).
  Actions utilisées : `rows` (lignes + boîte de réception Vinted), `add`, `update`, `sold`, `delete`, `inboxDone`.
- La clé de l'app reste sur l'appareil (`localStorage`) : elle arrive par le lien d'installation `…/beta/#k=<clé>`
  ou en la collant sur l'écran d'accès. Elle ne doit jamais apparaître dans le code.
- La clé `sb_publishable_…` présente dans le code est publique par conception : sans la clé de l'app, `api()` refuse tout.
- `keep-alive.yml` interroge la base chaque jour (le plan gratuit met en pause un projet inactif) et échoue,
  donc prévient par e-mail, si la réponse n'est pas le refus attendu.
- Hors du dépôt : le SQL Supabase (table, fonction `api`) et le script Apps Script `gmail-vinted/Code.gs`
  qui lit les reçus Vinted dans Gmail pour alimenter la boîte de réception.
- Prod : ancien serveur Google Apps Script (adresse dans `index.html`).

## Données de la beta

- `data/wiz.json` : `{ sets: { id: nom }, cards: { set: [[n°, nom, chemin image, rareté, type TCG], …] } }`
  (ex. `["1", "Alakazam", "base/base1/1", "R", "P"]`).
- `data/dex-fr.json` : tableau indexé par n° de Pokédex − 1 → `[type, catégorie, description]`.

Les deux ont été générés depuis TCGdex par `tools/buildwiz.js`, qui **n'est pas dans le dépôt**. S'il est réécrit,
il doit produire le 5e élément (type TCG) de chaque carte de `wiz.json`.

## Tests

Node 22 ou plus et Playwright (Chromium) : déjà présents dans les sessions Claude ; en local `npm i -D playwright`
puis `npx playwright install chromium`.

```
node tools/smoke.mjs /tmp/avant            # avant la modification
node tools/smoke.mjs /tmp/apres            # après
node tools/compare.mjs /tmp/avant /tmp/apres
```

`smoke.mjs` sert `beta/` en local, simule Supabase, TCGdex et les sprites, fige la date, parcourt les onglets et les
fiches, et sort en erreur sur toute erreur JS / console, étape ratée ou fichier local introuvable (HTTP ≥ 400).
`compare.mjs` signale les textes changés et les captures qui diffèrent de plus de 0,1 % des pixels.
