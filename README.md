# Office des Coffres — Frontend

> Outil communautaire non officiel pour le jeu [Renaissance Kingdoms](https://www.renaissancekingdoms.com/).
> Ce site n'est pas affilié à Celsius Online, l'éditeur du jeu.

Site : [officedescoffres.creacube.be](https://officedescoffres.creacube.be)
Dépôt backend : [Office-des-coffres-backend](https://github.com/GV-Greg/Office-des-coffres-backend)

---

## Stack technique

| Outil | Version | Rôle |
|---|---|---|
| Node.js | 22.13+ | Exécution : CI (`npm ci`, build, tests), conteneur de dev (`Dockerfile.dev`) — 22 partout depuis le 18/11/2026 (avant : 20 en dev, 22 en CI) ; 22.13 est le minimum de `@intlify/unplugin-vue-i18n` 11 |
| @intlify/unplugin-vue-i18n | 11.2 | Compile les traductions (`src/locales/*.json`) au build — 2.0 → 11.2 le 18/11/2026, aligne le compilateur sur `vue-i18n` 11.4 |
| Vue.js | 3.5 | Framework (Composition API) |
| Vite | 6.4 | Bundler |
| Tailwind CSS | 3.4 | Styling utilitaire |
| Pinia | 2.1 | État global |
| Vue Router | 4.2 | Routage SPA |
| vue-i18n | 11.4 | Internationalisation (FR/EN) — 9.14 → 11.4 le 18/11/2026 (Dependabot #133) |
| notivue | 2.4 | Notifications toast |
| Axios | 1.20 | Requêtes HTTP |

---

## Structure du projet

Voir `docs/ARCHITECTURE.md` (source unique — vues, stores, composants, i18n, tests).

---

## Déploiement

### Production

Déploiement automatique via **GitHub Actions** sur push `main` :
1. Build Vite (`npm run build`) — variable `VITE_API_ENDPOINT_PROD` injectée depuis les secrets GitHub
2. Envoi par l'**action locale `.github/actions/deploy-site`** du dossier `dist/` vers l'hébergement
   (`officedescoffres.creacube.be`) : certificat du serveur **vérifié** et sa clé **épinglée** (connexion chiffrée
   obligatoire), seuls les fichiers modifiés sont envoyés (`index.html` en dernier), les fichiers suivis et
   disparus du dépôt sont supprimés (jamais un fichier ajouté à la main, un dossier seulement vide). Un envoi
   interrompu se rattrape au passage suivant, même si le commit est annulé. Secrets GitHub : `FTP_SERVER`,
   `FTP_USERNAME`, `FTP_PASSWORD`, `FTP_CERT_NAME`. Voir `docs/DECISIONS.md`.

#### Secret `FTP_CERT_NAME`

Le nom que le certificat du serveur porte **aujourd'hui** : celui de la **machine d'hébergement** (le nom que
l'hébergeur donne au serveur du compte, volontairement pas écrit ici), **pas** l'adresse de connexion (secret
`FTP_SERVER`, toujours la seule adresse utilisée pour se connecter). **Secret** (pas une variable : une variable
s'afficherait dans les journaux publics) à créer **dans chaque dépôt** (Settings, Secrets and variables, Actions,
onglet Secrets) ; le backend utilise la même valeur. Sans lui, le déploiement s'arrête avant tout envoi.

Quand la vérification échoue (« Certificat du serveur refusé (CODE) »), le journal ne dit que le code de l'erreur
(les journaux sont publics : ni nom ni adresse). `ERR_TLS_CERT_ALTNAME_INVALID` : le nom attendu n'est plus celui du
certificat ; relever les noms que le certificat porte avec l'outil de lecture de certificats de votre poste, puis
mettre à jour le secret **dans les deux dépôts**. Les autres codes disent une chaîne non reconnue ou un serveur
injoignable. Si un certificat futur porte l'adresse de connexion, elle est essayée la première (un avis l'écrit au
journal) et le secret devient inutile. Un secret qui commence ou finit par un blanc est **refusé** avec un message
clair (rien n'est rogné) : le recopier sans espace.

#### Modifier l'action d'envoi

Le **backend appelle cette action par son commit** (`deploy.yml` et `maintenance.yml`, trois lignes identiques,
Dependabot ignoré) : une modification ici n'a **aucun effet** sur lui avant sa PR de réépinglage. Toute PR qui
touche `.github/actions/deploy-site/` le dit dans sa description et rappelle la PR backend à faire. **Ne pas
renommer ce dépôt** (GitHub ne redirige pas les actions : le déploiement du backend casserait) et, s'il passait en
privé, ouvrir l'accès à ses actions dans ses réglages.

### Développement local

```bash
npm install
npm run dev       # Serveur dev Vite sur http://localhost:5001 (port fixé dans vite.config.js)
```

Le conteneur de dev reste en `NODE_ENV=development` (serveur Vite, rechargement à chaud) : **ne jamais le passer en production en local**.
Pour contrôler ponctuellement un build de production depuis le conteneur, l'option n'est posée que pour cette commande :
`docker exec -e NODE_ENV=production odc-frontend npm run build` (sans elle, le build suit le mode développement, produit un bundle plus gros
et échoue au budget de taille). Ainsi construit, le build du conteneur (Node 22) donne les mêmes fichiers, à l'octet près, que ceux servis
par le site (vérifié le 18/11/2026). Le site livré ne contient **aucune carte des sources** : pour déboguer un build de production (erreur vue
en ligne), ajouter `-- --sourcemap` à cette commande, sur le commit déployé (voir `docs/DECISIONS.md`). Après un merge qui
change `package-lock.json` : `docker exec odc-frontend npm install` puis `docker restart odc-frontend` (le conteneur a ses propres `node_modules`).

Variables d'environnement à configurer dans `.env` (voir `.env.example`) :
```
VITE_API_ENDPOINT_DEV=
VITE_API_ENDPOINT_PROD=
```

---

## Modules

| Module | Route | État |
|---|---|---|
| Accueil | `/app/` | Fonctionnel — intègre la "Chronique de l'Office" (`whatsNew.json`), entrées publiques et privées (connecté), et le **bandeau d'annonce** (plaque « Oyez, Oyez ! » : le message d'une maintenance à venir défile de droite à gauche, avec pause) |
| Sécurité — Guet | `/app/secu/guet` | Fonctionnel (liste "d'hier" pré-remplie via cookie comfort) |
| Économie — Bilan des mines | `/app/eco/mines` (`/app/eco` redirige) | Fonctionnel — colle le texte "mines" du jeu, bilan hebdo ou mise en forme du jour, export BBcode, mémorisation "confort", aide contextuelle. |
| Animation | `/app/anim` | En développement |
| Compagnie | `/app/company` | En développement |
| Vérification email | `/verify-email` | Fonctionnel — connexion auto après clic sur le lien reçu |
| Créer un personnage | `/app/character/new` | Fonctionnel — sélecteur royaume→province→ville en cascade |
| Profil | `/app/profil` | Fonctionnel — liste des personnages du compte, statut individuel, choix du personnage actif, suppression de compte self-service (zone dangereuse, art. 17 RGPD), FR/EN |
| Pages légales | `/legal/cookies`, `/legal/privacy`, `/legal/mentions` | Fonctionnel — politique cookies, politique de confidentialité, mentions légales (RGPD + APD belge). Liens accessibles via `AppFooter` (bas de page, toutes routes sauf Welcome qui a son propre footer fusionné) |
| Page introuvable | toute URL inconnue | Fonctionnel — retour à l'Office (app ou accueil public selon la connexion) et retour à la page précédente, FR/EN |

**Mode maintenance** (18/11/2026) : quand l'Office est fermé, l'API répond 503 `maintenance` et le site affiche une page
embarquée (logo, porte, message FR/EN) ; une sonde au démarrage et le loader global « Vous entrez dans l'Office… »
évitent qu'il s'affiche avant. L'administrateur **tape** le secret dans le champ de cette page (lien « Accès administrateur »)
pour essayer une mise à jour avant la réouverture : l'API l'échange contre un cookie HttpOnly de 12 h et le site ne garde que
un drapeau d'onglet, jamais le secret. Détail : `docs/ARCHITECTURE.md`.

Un compte s'inscrit désormais avec seulement email + mot de passe ; la création de personnage
(pseudo + ville) se fait ensuite via `/app/character/new`, un compte pouvant avoir plusieurs
personnages.

---

## Tests

```bash
npm test               # Tous les tests, one-shot (alias de `vitest run`)
npm run test:watch     # Mode watch — boucle de dev, ne repaie le démarrage qu'une fois
npm run test:auth      # Un domaine ciblé — voir docs/TESTS.md pour la liste complète
```

Tests répartis par domaine dans `tests/{auth,cookies,eco,anim,security,
mandates,province,common,enforcement,legal,fixtures}` — structure, scripts et méthode ("quoi lancer, et quand")
détaillés dans `docs/TESTS.md`.

Le décompte s'affiche à la fin de `npm test` et dans la CI : il n'est **plus recopié ici** (c'était la source de presque tous les conflits entre PR, et `scripts/docs-sync-check.sh` refuse sa réapparition).

Fixtures réelles dans `tests/fixtures/` :
- `Bug_ExportSorties.txt` — données anonymisées, non-régression du parsing des sorties (Guet)

Toute vue utilisant `useI18n()` doit recevoir un plugin `createI18n({ legacy: false, ... })`
dans `global.plugins` du test.

---

## Conventions spécifiques au frontend

Conventions transverses (traductions FR/EN, mention "outil non officiel"...) : voir `CLAUDE.md`
à la racine du workspace, source unique.

- **Exports BBcode : les trois régimes sont volontairement différents, ne pas les uniformiser.**
  `EconomyMines::bilanToBBcode()` (bilan hebdo) suit la langue de l'UI — le forum du jeu a aussi
  des parties anglaises ; `EconomyMines::formatDayForForum()` et `SecurityGuet::to_export()`
  restent en français fixe. Décision explicite de Greg (08/08/2026)
- **Dates lues par un joueur : toujours l'année du jeu** (`gameCalendar.js`, 2026 → 1474) —
  interface comme export. Les dates réelles ne servent qu'en interne (bornes de semaine,
  filtrage, clés de cache)
- Cookies : catégories "session" (connexion) et "comfort" (thème/langue/préférences par module, optionnelle, dégradation gracieuse) uniquement — aucun cookie publicitaire ni traçage
- Tests Vitest obligatoires pour chaque nouvelle fonctionnalité, avant commit
- Branches : `feat/<nom>`, `fix/<nom>`, `chore/<nom>` — jamais directement sur `main`
- Commits et push uniquement à la demande explicite
