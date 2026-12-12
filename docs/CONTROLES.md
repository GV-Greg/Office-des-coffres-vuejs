# Contrôles automatiques (frontend)

Des programmes vérifient chaque proposition de fusion. Ils vivent dans
`.github/workflows/controles.yml`, **que `deploy.yml` n'appelle pas** : un contrôle rouge bloque la fusion (une fois
`main` protégée), jamais une mise en production. Les tests et la construction (`tests.yml`, voir `TESTS.md`, dont la
parité FR/EN) restent les seuls à garder le déploiement.

**Aucun contrôle ne réécrit le code** et aucun n'a besoin d'un secret ni d'un fichier d'environnement.

## Ce qui tourne

| Travail | Quand | Ce qui bloque | Ligne de base |
|---|---|---|---|
| `secrets` | PR | un secret dans un commit de la PR (`gitleaks`, valeurs masquées), résolutions de conflit comprises | `.gitleaks.toml` ; `.gitleaksignore` pour les alertes anciennes |
| `motifs` | PR | un motif dangereux **absent de la base** (Semgrep : Vue, JavaScript) | aucune : seul le nouveau est vu |
| `workflows` | PR, à la demande | une erreur dans `.github/workflows/` (`actionlint`) | le seul message sur `queue` est écarté |
| `scripts` | PR | une alerte « warning » ou plus (`shellcheck`) dans un `.sh` ajouté ou modifié | sans objet |
| `eslint` | PR, à la demande | une erreur ESLint, dont un **texte en dur** nouveau dans un gabarit Vue | `eslint-suppressions.json` |
| `navigateur` | PR, à la demande | sur cinq pages publiques : page absente, erreur en console, défaut d'accessibilité nouveau (axe-core), contraste différent de la référence | `tests/browser/axe.baseline.json`, `tests/browser/textContrast.baseline.json` |
| `audits` | PR, à la demande, chaque lundi | un avis « high », « critical » ou sans gravité sur une dépendance de production, ou une exception expirée | `scripts/audit-exceptions.json` (vide) |

Chaque travail garde 30 jours son rapport (JSON ou SARIF) en artefact.

## Lancer en local

Les contrôles en image Docker (images désignées par empreinte) portent sur **l'état commité** : le dépôt est
cloné dans un dossier temporaire.
Les images de Docker Hub sont demandées d'abord à son miroir public chez Google (`mirror.gcr.io`), puis à Docker Hub,
avec la même empreinte. Un téléchargement refusé (image ou règles) est redemandé jusqu'à cinq fois avant l'échec (code 4).

```bash
bash scripts/controles.sh secrets     # depuis l'ancêtre commun avec origin/main jusqu'à HEAD
bash scripts/controles.sh motifs
bash scripts/controles.sh workflows
bash scripts/controles.sh scripts
bash scripts/controles.sh navigateur   # construit le site et ouvre les pages, environ 1 min (image de 2 Go au premier lancement)
```

Les autres :

```bash
npm run lint:check                     # sans --fix ; `bash scripts/test-fast.sh --lint-only` sous WSL
npm audit --package-lock-only --omit=dev --json > npm-audit.json
node scripts/audits.mjs --exceptions=scripts/audit-exceptions.json --npm=npm-audit.json
```

`npm run lint` corrige le code : aucun contrôle ne l'appelle.

## Navigateur

Le site est construit puis servi par `vite preview` dans l'image officielle de Playwright, **sans réseau** après
l'installation des paquets ; l'API est placée sur la même origine et simulée. Pages : `/`, `/app/secu/guet`,
`/app/eco/mines`, `/login`, `/legal/privacy` (`tests/browser/pages.pw.js`). La règle de contraste d'axe est éteinte :
`tests/browser/textContrast.mjs` mesure le contraste sur sa propre liste de pages (dont `/app/`), en clair et en
sombre.

**Au téléphone** (`tests/browser/telephone.pw.js`, 375 px) : les pages ci-dessus et `/app/` ne débordent pas en
largeur ; avec un compte d'administrateur au long pseudo, les éléments de la barre et du menu ne se recouvrent pas et
font au moins 44 px. La barre complète est vérifiée à 1280 px, son seuil.

La version de l'image (`scripts/controles.sh`) doit être celle de `@playwright/test` et `playwright-core` :
un test le vérifie. Monter de version, c'est changer les trois, empreinte comprise.

## Textes en dur

La règle `vue/no-bare-strings-in-template` admet les symboles et les noms propres listés dans `eslint.config.js`.
Tout autre texte passe par vue-i18n, en français et en anglais. Elle ne lit que les gabarits, pas le script.

## Mettre à jour une ligne de base

Écarter une alerte, c'est accepter le défaut : **c'est une décision de Greg**, prise sur une PR qui dit pourquoi.
Corriger un défaut ancien n'oblige à rien.

- **ESLint** : `npx eslint . --suppress-rule vue/no-bare-strings-in-template` ajoute les violations présentes ;
  `npx eslint . --prune-suppressions` retire les lignes devenues inutiles.
- **Accessibilité** : `ACTUALISER_REFERENCE_AXE=1 CONTROLES_SORTIE=<dossier> bash scripts/controles.sh navigateur` écrit
  `axe.baseline.json` dans ce dossier ; le recopier dans `tests/browser/` et relire le diff.
- **Contraste** : voir l'en-tête de `textContrast.mjs` ; un défaut corrigé se retire de la référence dans le même commit.
- **Secrets** : ajouter l'empreinte donnée par le rapport dans `.gitleaksignore`, avec une ligne de commentaire. Un
  secret réel ne s'écarte pas : il se remplace.
- **Audits** : une faille sans correctif s'écarte par une entrée de `scripts/audit-exceptions.json`, les trois champs
  étant obligatoires. L'exception vaut jusqu'à sa date comprise ; le travail la signale sept jours avant, puis échoue.

```json
[{ "id": "GHSA-xxxx-xxxx-xxxx", "motif": "pas encore de version corrigée", "expiration": "2027-01-31" }]
```

- **Motifs** : un faux positif s'écarte sur la ligne par un commentaire `nosemgrep: <règle>`, avec la raison.

## Versions

Images et règles Semgrep (commit fixé) sont écrites en tête de `scripts/controles.sh`, copie de celui du backend hors
les dossiers de règles ; les actions, dans le workflow, suivies par Dependabot. Monter une image ou les règles peut
faire apparaître des alertes : le faire dans une PR à part.

## Limites

- `secrets` ne lit que les commits de la PR. L'historique a été analysé à l'adoption.
- Les contrôles ne sont **obligatoires** qu'une fois `main` protégée dans les réglages du dépôt.
- GitHub suspend la passe du lundi après 60 jours sans activité sur le dépôt.
