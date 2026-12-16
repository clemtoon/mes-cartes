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

## Organisation du travail : un chef de projet et des sous-agents

Le propriétaire préfère que la session principale (Sonnet) joue le chef de projet et délègue l'exécution
à des sous-agents adaptés à la difficulté, pour économiser des tokens. Cette consigne vaut demande explicite de déléguer.

- **Chef de projet (session principale)** : lit le code, fait le plan, découpe en tâches, écrit des consignes
  précises et autonomes pour chaque sous-agent, relit leurs rapports, vérifie, fusionne, publie.
  Il n'écrit lui-même que les petites retouches (quelques lignes) et la relecture finale.
- **Sous-agents** (définis dans `.claude/agents/`) :
  - `designer` (Sonnet) : CSS, mise en page, animations, textes affichés, accessibilité.
  - `dev` (Sonnet) : le développeur classique, pour la logique JS, l'API, le service worker, les données, les outils.
  - `rockstar` (Opus 5.5) : réservé aux gros chantiers et à la relecture du code en fin de journée.
  - `junior` (Haiku) : tâches vraiment faciles et mécaniques (texte, valeur, petite retouche) ; remonte au chef de projet si ça se complique.
  - `testeur` (Haiku) : harnais Playwright, comparaison de captures, scénarios ; ne corrige pas l'app.
- **Pas de sous-agent pour une petite retouche** : sous une quinzaine de lignes, le chef de projet la fait lui-même
  (un sous-agent coûte environ 65 000 tokens rien que pour démarrer). Déléguer seulement pour un travail assez gros ou
  isolé, ou pour décharger le contexte principal ; `junior` / `testeur` (Haiku) pour le mécanique, `rockstar` (Opus) en dernier recours.
- **Rapports courts** : toute consigne à un sous-agent demande un rapport de 15 lignes au plus (ce qui change, ce qui n'est
  pas vérifié, les chiffres utiles), sans recopier de code ni de logs : le rapport revient dans le contexte principal.
- **Une session par sujet** : quand le propriétaire change de chantier (autre issue, autre outil, autre sujet), le lui
  rappeler en une phrase (« nouveau sujet : `/clear` ou une nouvelle session te fera économiser des tokens ») avant de continuer.
  Le contexte relu à chaque message est le principal poste de consommation.
- Toujours une référence d'abord : faire lancer le harnais par le `testeur` avant les changements.
- Travaux en parallèle sur le même fichier : un worktree par sous-agent (`isolation: worktree`), chacun sur
  une zone distincte (ex. `<style>` pour le designer, `<script>` pour le dev), puis fusion par le chef de projet.
  Un worktree peut partir d'un commit ancien : dire au sous-agent de se mettre d'abord sur le dernier commit de la branche.
- Les sous-agents ne poussent jamais ; le chef de projet pousse et publie après vérification.
- Procédures en skills (`.claude/skills/`) : `/chantier` pour mener une demande ou une issue, `/publier` pour mettre la beta
  en ligne (version, cache, harnais, miroir `beta`), `/promouvoir` pour faire passer la beta en app principale.
