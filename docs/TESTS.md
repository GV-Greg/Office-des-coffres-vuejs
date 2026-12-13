# Tests — Office des Coffres (frontend)

Référence structurelle chargée à la demande (voir `_IA/ODC/ODC-strategie-tests.md` pour le
raisonnement complet). Le décompte s'affiche à la fin de la suite et dans la CI (plus recopié, 25/11/2026).

Les contrôles automatiques d'une PR (ESLint, secrets, motifs dangereux, audits) sont à part : voir `CONTROLES.md`.

## Principe : adapter la portée du test au périmètre du changement

Pendant le développement, ne lancer que les tests du domaine concerné. La suite complète est
réservée à la fin d'une tâche cohérente ou juste avant un push.

## Structure de `tests/`

**Dossier = domaine métier**, aligné sur `src/views/modules/*` :

| Domaine | Dossier | Script | Contenu |
|---|---|---|---|
| Auth | `tests/auth/` | `npm run test:auth` | `authStore`, `LoginView`, `RegisterView`, `ProfilView`, `AddCharacterView`, `VerifyEmailView`, guards de route |
| Mandats | `tests/mandates/` + `tests/province/` | `npm run test:mandates` | bloc « Postes » du Profil, modales de demande et de déclaration de poste, messages d'erreur de l'API |
| Cookies | `tests/cookies/` | `npm run test:cookies` | `cookieStore`, `CookiesBanner`, `CookiesModal` |
| Économie | `tests/eco/` | `npm run test:eco` | `mineParser` (logique pure), `EconomyMines`, `MineRegistrySave` (Registre des mines : province affichée avant l'envoi, confirmation du remplacement, refus de l'API), `EconomyRegistry` (page du registre : âge du dernier relevé, état du parc, trous de collage, prédécesseur en fait, bilans du mandat, niveaux, historique), `mineRegistry` (historique des niveaux, bilans de mi-mandat et de fin de mandat, bilan en cours du mois de mandat, jours sans données) |
| Animation | `tests/anim/` | `npm run test:anim` | `AnimationHomeView`, `ModuleHomeCards`, `DecodeStartPanel` (scénarios et redirections), `DecodeCreateForm`, `DecodeActivityCard`, `DecodeAnonymousViews` (création, gestion, réinitialisation, confirmation) ; `MainAnimation` (un lien par type ouvert, types désactivés ou inconnus absents, « Ma salle » si connecté), `DecodeActivityView` (page publique : règles, tentatives, combinaison révélée des coffres ouverts, classement, jamais un code scellé, 404, recherche), `MyDecodeActivities` (création province OU ville, sceller, proposition et note de l'API, rouvrir, clore, suppression d'une activité close seulement, refus de l'API dans la langue, exports BBCode), `useRewardsGrid` (routes, mot de passe dans le corps), `RewardsStartPanel` (six scénarios + reprise d'une grille pas encore tirée + liste de ses grilles : ordre, dates, « Gérer », « Créer »), `RewardsGridPages` (gérer une grille, créer une grille), `RewardsGridBoard`/`RewardsGridVisual`, `RewardsGridCard` (remplissage, tirage, attribution, exports, clôture), `RewardsGridViews` (création, retrouver, réinitialiser, confirmer, entrée, page publique), `rewardsBBcode` |
| Sécurité | `tests/security/` | `npm run test:security` | `SecurityGuet` |
| Commun | `tests/common/` | `npm run test:common` | `NavBar`, `NavMenu`, `HomeView`, `WelcomeView` (footer fusionné, logo en `<h1>`, rebond de l’invite au survol et son absence en mouvement réduit), `App` (footer légal conditionnel), `goBackOrWelcome`, `HelpModal`, `Validators`, `kingdomTranslations`, `whatsNewAnnounce`, `gameCalendar`, `checkBundleBudget`, `i18nLocaleLoading` (anglais indisponible → repli français, préférence non persistée, instance i18n unique) (transverse — utilisé par Économie et à terme le Guet/la Douane, pas propre à un domaine) |
| Légal | `tests/legal/` | `npm run test:legal` | `CookiesPolicyView`/`PrivacyPolicyView`/`MentionsLegalesView`, routes `/legal/cookies`, `/legal/privacy` et `/legal/mentions`, `legalCardTextColor` (la carte déclare sa couleur de texte dans les deux thèmes), `privacyPromises` (les chaînes du §5 appliquées par `accounts:purge`, au mot près), `privacyMineRegistry` (texte du Registre des mines : engagements « le lien est supprimé » et « aucun relevé ne peut être effacé », termes anglais du jeu), `DataPageView` + route `/legal/data`, `dataPageSingleSource` (aucune phrase à la fois dans « Vos données » et dans la politique, aucune ligne retirée de la politique), `badgeContrast` (texte des badges d'accès ≥ 4,5:1 dans les deux thèmes, avec contrôle positif) |
| Enforcement | `tests/enforcement/` | `npm run test:enforcement` | `storage-usage` (logique pure) — garde-fou admin/strategies/cookies.md §9 : `localStorage`/`sessionStorage`/`document.cookie` interdits hors `cookieStore.js` (whitelist `authStore.js`) ; `i18n-parity` (clés FR/EN identiques) ; `locale-startup-blocks` (aucun nouveau bloc de premier niveau dans `fr.json` / `en.json` : les textes d'un nouveau module vont dans son propre fichier) ; `no-quiet-button` (aucune vue ne pose `odc-btn--quiet` ni `btn-grad-*`/`btn-primary`/`btn-default` ; `fa-reply` réservée à Retour) ; `odc-buttons-contrast` (texte des boutons `odc-*` ≥ 4,5:1 sur `--b1`, pas d'éclaircissement au survol) ; `tailwind-safelist` (aucune classe Tailwind construite dans `NavMenu`, pas de safelist) ; `navmenu-plate-contrast` (texte des plaques du menu ≥ 4,5:1 sur chaque arrêt, repos/survol/page courante, lu dans `navMenuPalette.js`) ; `motion` (WCAG 2.2.2 : animations maison de la config finies, ≤ 3 s de budget et strictement < 5 s, aucune animation Tailwind infinie dans une vue, règle globale `prefers-reduced-motion` présente dans `base.css`) ; `page-container-no-text-color` ; `warningGuard` (le garde-fou des avertissements Vue et Vue Router, et sa pose sur la console de la suite) |
| Déploiement | `tests/deploy/` | `npm run test:deploy` | Action d'envoi `.github/actions/deploy-site` : motifs d'exclusion (équivalents à ceux de l'action remplacée), différences, **envoi interrompu à chaque opération puis annulation du commit**, transport `curl` (dont le vrai `curl` sur une adresse qui ne se résout pas), certificat et clé épinglée (autorité d'essai), entrées, nouvel essai des redirections de `deploy.yml` |
| Navigateur | `tests/browser/` | `bash scripts/controles.sh navigateur` (ou `npm run test:navigateur` si un navigateur est installé) | **Hors Vitest**, vrai navigateur sur le site construit, API simulée : `pages.pw.js` (cinq pages publiques : affichage, console, axe-core) et `contraste.pw.js`, qui lance `textContrast.mjs` (contraste contre le fond résolu, référence figée, `npm run test:contrast -- <url> [chrome]`). Lancés en CI par le travail `navigateur` de `controles.yml`, voir `CONTROLES.md` |
| — | `tests/fixtures/` | — | Données réelles anonymisées, partagées entre domaines |

**Suffixe `.unit.test.js` = logique pure sans DOM** (parseurs, calculs, helpers) — rapide, pas de
jsdom à monter. Pas de suffixe = integration/jsdom (composants, vues, stores).

Ajouter un test dans le bon dossier suffit — aucun script `package.json` à mettre à jour, les
scripts pointent sur le dossier entier (`vitest run tests/<domaine>`).

## Avertissements et routeur de test

- **Un avertissement de Vue ou de Vue Router fait échouer le test** (`tests/helpers/warningGuard.js`, posé par `tests/setup.js`). Un test qui en
  attend un l'intercepte (`vi.spyOn(console, 'warn').mockImplementation(…)`) et le vérifie.
- **Un composant qui a besoin du routeur** : `createTestRouter('/adresse/de/départ')` (`tests/helpers/testRouter.js`) dans `global.plugins`. Il porte
  la vraie table des routes, pages remplacées par un bouchon et gardes retirées : ne pas redéclarer de routes à la main.
- **Lire les textes réels d'une langue** : `readLocale(lang)` (`tests/helpers/readLocale.js`) — le fichier principal PLUS les textes des pages légales, chargés à la
  demande dans l'application (`legal.<langue>.json`) mais toujours réunis dans un test ; `withRealLocales` s'en sert. Jamais un `import` de `src/locales/*.json`
  (précompilé par le plugin, inutilisable en test), ni une lecture de `fr.json` seul pour un texte légal.
- ⚠️ **Sortie console masquée dans une session d'agent** : quand Vitest détecte un agent de code (variables d'environnement posées par l'outil, par
  exemple `CLAUDECODE`), il prend le rapporteur `minimal`, qui n'affiche la console que des tests **en échec**. La CI et un terminal ordinaire
  affichent tout. Pour voir la même chose qu'eux : `npm run test:fast -- --reporter=default`.

## Scripts

| Script | Ce qu'il fait |
|---|---|
| `npm test` / `npm run test:run` | Suite complète, one-shot |
| `npm run test:fast [-- --lint] [-- <filtre>]` | **Passe rapide sous WSL** : copie le dossier de travail vers le système de fichiers Linux puis y lance la suite (voir ci-dessous) |
| `npm run test:watch` | Mode watch (dev interactif uniquement) |
| `npm run test:changed` | Seulement les tests impactés par le diff git |
| `npm run test:logic` | Tests `.unit.test.js` uniquement (voir piège ci-dessous) |
| `npm run test:<domaine>` | Un domaine ciblé (table ci-dessus) |
| `npm run test:coverage` | Suite complète + rapport de couverture |
| `npm run test:contrast -- <url> [chrome] [--update-baseline]` | Mesure de contraste en navigateur (`tests/browser/`, hors Vitest) |

### ⚠️ Piège : un glob ne fonctionne pas en argument positionnel Vitest

`vitest run '**/*.unit.test.js'` échoue (`No test files found`) — l'argument positionnel de
`vitest run` est un **filtre substring** appliqué sur le chemin résolu de chaque fichier de test
matché par `include` (config), pas un glob qui remplace `include`. `test:logic` utilise donc un
filtre substring sur la convention de nommage : `vitest run unit.test`, qui matche tout fichier
dont le chemin contient `unit.test` — fonctionne car c'est exactement notre convention de suffixe.

## Temps de référence (mesurés le 08/08/2026, machine de dev)

| Suite | Fichiers | Tests | Durée |
|---|---|---|---|
| `test:logic` (fichiers `.unit.test.js`) | 5 | 79 | ~6 s |
| `test:auth` (le plus gros domaine) | 8 | 46 | ~29 s |
| Suite complète (`npx vitest run`) | 22 | 199 | ~45 s |

Si un chiffre dérape de plus de 50 % lors d'une prochaine mesure, investiguer (jsdom qui traîne,
mock manquant qui fait un vrai appel réseau, etc.).

### D'où vient le coût d'un run

Ce n'est **pas** le nombre de tests qui coûte — l'exécution proprement dite prend moins de 2 s
pour toute la suite. Le coût vient du nombre de **fichiers** qui montent un jsdom (~11 s pièce
sur `/mnt/d` en WSL2) et du démarrage de Vite (~20 s, incompressible une fois par run). D'où
l'intérêt réel de `.unit.test.js` : pas de découpage arbitraire, juste éviter de payer un jsdom
quand le test n'en a pas besoin. En développement, le mode watch (`npm run test:watch`) ne paie
le démarrage qu'une fois — chaque sauvegarde ne relance que les fichiers concernés, en moins
d'une seconde.

### Passe rapide sous WSL (`scripts/test-fast.sh`)

Mesuré le 25/11/2026, même commit, même machine : la suite complète prend **186 s sur `/mnt/d`** et **16 à 18 s sur le système de fichiers Linux de WSL** (÷ 10) ; le lint, 13 s contre 4 s. Le coût de `/mnt/d` est celui d'ouvrir des milliers de fichiers à travers le pont vers Windows, pas du calcul. Le script **copie** le dossier de travail (`rsync`, 0,5 à 1,5 s) vers `~/odc-front-fast` (réglable : `ODC_FAST_DIR`, jamais sous `/mnt`), puis y lance Vitest :

```bash
npm run test:fast                      # toute la suite (≈ 19 s au total)
npm run test:fast -- tests/security    # un dossier ou un fichier, comme `vitest run`
npm run test:fast -- --lint            # eslint puis la suite
npm run test:fast -- --lint-only       # eslint seulement
```

L'IDE et le serveur de dev restent sur le dossier de travail : le script ne le modifie jamais. `node_modules` vit dans la copie ; `npm ci` n'y est relancé que si `package-lock.json` a changé (empreinte gardée dans `node_modules/.odc-lock-hash`). Le code de sortie est celui d'eslint ou de Vitest, comme en CI. **Limites** : la copie ignore `.git`, `dist` et `node_modules` du dossier de travail ; la CI reste la référence (elle ne passe pas par ce script) ; hors WSL (dépôt déjà sur ext4), le script lance simplement Vitest sur place.

## CI

`tests.yml` : `on: pull_request` + `on: workflow_call` (appelé par `deploy.yml`, qui bloque le
déploiement si la suite échoue — voir `_IA/ODC/ODC-strategie-git.md` §6bis pour le contexte).
Une étape d'enforcement précède `npx vitest run` : échoue si un `*.test.js` traîne à la racine
de `tests/` plutôt que dans un dossier de domaine (garantit que la structure ci-dessus reste
respectée sans dépendre de la vigilance humaine). Une seconde étape,
`scripts/docs-sync-check.sh` (Docs #10 de `admin/strategies/docs.md`), tourne juste après le
checkout (`fetch-depth: 0`, nécessaire au calcul de fraîcheur) : échoue si plusieurs chiffres de
tests différents apparaissent dans les `.md` du repo, ou si `docs/ARCHITECTURE.md` annonce une
date de mise à jour de plus de 30 jours antérieure au dernier commit dans `src/`.
