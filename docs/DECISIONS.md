# Décisions structurantes — Office des Coffres (frontend)

ADR minimalistes : titre, contexte, décision, conséquences. Une entrée par décision non triviale
qui aurait pu raisonnablement être prise autrement. But : que la raison derrière un choix
survive au contributeur qui l'a fait, sans avoir à fouiller `roadmap.md` ou l'historique git.

## Loaders : le portique pour un module, la porte pour sa salle, le coffre pour ses pages (15/12/2026)

**Contexte.** Le portique s'affichait selon deux listes de noms de routes tenues à la main, déjà fausses (couleur violette sur
des pages de l'Animation), et seulement si la page tardait plus de 150 ms. Dans les pages, un coffre, un cadenas, un texte ou
rien du tout ; des liens de menu surgissaient l'un après l'autre.

**Décision** (Greg, 15/12/2026). Une image par niveau :

- **portique** (plein écran) : on change de module, on arrive sur le site, ou on regagne le hall ; jamais dans un module ;
- **porte** : la page principale d'un module, celle où l'on choisit un coffre ;
- **coffre** : une page interne ; **cadenas** : une zone ou un menu qui attend un droit ;
- **parchemin** : un envoi au serveur, à la couleur du module où l'on est.

Le portique paraît tout de suite et dure 150 ms au moins : sans minimum, une page déjà chargée (30 ms) ne montrerait rien.
La porte et le portique de l'Économie sont au jaune du menu (`yellow-600`) ; le coffre garde l'ancien or. Chaque route déclare
son module (`meta.module`), et tout le reste s'en déduit.

**Conséquences.** Une route neuve sans `meta.module` fait échouer un test. Un menu ou des onglets qui dépendent d'un droit
attendent toutes leurs requêtes. « Vous entrez dans l'Office… » ne s'affiche
d'office qu'une fois, à l'arrivée, portail d'accueil (`/`) compris — la décision du 20/11/2026 (« on n'est pas encore entré ») est
remplacée. Ensuite, jusqu'à l'Accueil, il ne revient que si l'attente dépasse 150 ms : jamais trois portiques à la suite. Sur le
portail il n'attend pas la sonde de maintenance, qui cacherait la page d'entrée à chaque lenteur du serveur.

## Exports du forum : rapport des mines, guet et province dans la langue de l'interface (15/12/2026)

**Contexte.** Trois messages restaient en français fixe, même pour un joueur en anglais, alors que le bilan hebdomadaire suivait la langue.

**Décision** (Greg, 15/12/2026). Les trois suivent la langue, signature, dates et libellés compris. Les mots anglais du jeu viennent de
ses écrans (« Armed Retinue », « Deterioration threshold », « tons of stone » : même nombre, autre nom, jamais une conversion). Ne se
traduisent pas : pseudos, lieux, noms d'armées et tout ce qui est recopié d'un collage. Les textes vivent dans `economy.*.json`,
`desk.*.json` et `security.*.json`. Le français n'a pas changé, sauf le titre du rapport des mines sans relevé daté.

**Conséquences.** Les modules d'export reçoivent `t` et `locale` de leur écran. Restent en français fixe : les trois exports des stocks,
la Grille des lots et Décode le code.

## Salle des gardes : un groupe n'est plus signalé, seulement les personnages des listes (16/12/2026)

**Contexte.** « Groupe de PSEUDO » portait l'étiquette « Groupe à surveiller » (Registre, Table des douanes, export), même sans personnage
connu dedans, alors qu'un membre de la liste rouge dans une lance pouvait rester replié.

**Décision** (Greg, 16/12/2026). L'étiquette disparaît. Seuls les pseudos des listes sont marqués ; ceux de la liste rouge sont en gras et en
rouge partout. Au-delà de trois groupes, le Registre ne garde visibles que ceux qui contiennent un pseudo de la liste rouge. Les compteurs des
listes comptent chaque personnage une fois (par ville, dans la Table) parmi les habitants, visions, groupes et chefs d'armée.

**Conséquences.** Le site ne lit plus l'indicateur `alert`, que le serveur envoie encore : à retirer dans un prochain lot du backend.

## Interface : exceptions à la charte et niveaux de titres (15/12/2026)

**Décision** (Greg, 15/12/2026). Exceptions acceptées : le titre en dégradé de l'Accueil et des pages légales, les titres de
cartes des pages légales à 18 px, leurs cartes hors `.page-card`, et la plume `gi-quill` sur chaque bouton « Inscrire au
registre ». Les niveaux de titres se corrigent **sans changer aucune taille** : la balise garde son aspect, `aria-level` dit
son niveau. Le titre d'un menu de module n'est pas un titre de page (`.module-menu-title`).

**Menu de l'Économie** (Greg, 16/12/2026, choisi à l'écran). Les liens, d'abord en `yellow-800` (6,55 en clair, 5,53 en sombre, pour 4,5) et jugés
trop bruns, passent en `yellow-700` : 4,71 en clair, 3,98 en sombre. Les titres gardent `yellow-600`, et les titres de catégorie du Bilan des stocks
(12 px) prennent ce même jaune : 2,81 en clair, 2,37 en sombre, pour 4,5. **Deux écarts de contraste acceptés**, chacun avec son plancher dans
`page-title.unit.test.js` : 3,9 pour les liens en sombre, 2,3 pour les titres de catégorie.

**Petit tableau dans un cadre** (Greg, 16/12/2026) : en-tête gris, sans le dégradé des autres tableaux (`InventoryDiffTable`, au Registre des stocks).

**Dates.** Une date en toutes lettres suit la langue de l'interface, export du bilan hebdomadaire des mines compris
(`formatDateLong`) ; les nombres de ce bilan aussi.

**Tailles de cible.** 44 px jusqu'à 1023 px ; sur ordinateur, 28 px pour les aides « i » (zone agrandie sans déplacer l'icône), le reste
inchangé.

## Signal au changement de personnage : halo et transition du nom (14/12/2026)

**Contexte.** Changer de personnage dans la barre du haut ne se voyait pas : le nom changeait dans le bouton, rien
d'autre. Avec des données rangées par personnage, se tromper de personnage a des suites. Trois formes ont été proposées :
A (halo autour du bouton et transition du nom), B (message à l'écran), C (face du bouton qui s'éclaire).

**Décision** (Greg, 14/12/2026). **Forme A seule.** Le nom arrive par un fondu et un glissement, un halo violet extérieur
au bouton s'éteint ; les deux animations sont finies, jouées une fois, déclarées dans `tailwind.config.js` et employées
derrière `motion-safe:`. Une seule zone `role="status"` cachée, hors du bouton, annonce « Personnage actif : {pseudo} ».
Rien au chargement de la page. La face du bouton et sa variable `--glow` ne changent pas ; la forme C n'est pas codée.

**Conséquences.** Le signal est une animation automatique finie, bornée par le budget de 3 s de la charte (§8), pas par
la fourchette des transitions courtes (120 à 200 ms, réponse à un geste) : 600 ms pour le nom, qui arrive de la droite,
et 1,8 s pour le halo. Aux premières valeurs (200 ms et 800 ms), Greg ne voyait pas le signal à l'écran. En mouvement réduit, rien ne
bouge et l'annonce reste. Un lecteur d'écran peut dire le pseudo deux fois (l'annonce, puis le nom du bouton) : non
essayé avec un lecteur d'écran.

## Données gardées dans le navigateur : rangées par personnage (14/12/2026)

**Contexte.** Toutes les données de confort vivaient dans un seul sac (`comfort-cookies`), commun au navigateur. Un joueur
qui a plusieurs personnages retrouvait chez l'un les collages de l'autre (listes du guet, semaines de mines).

**Décision** (Greg, 14/12/2026). Quatre emplacements, tous sous le préfixe `comfort-` : le navigateur (thème, langue,
« Rester connecté », adresse mémorisée), le compte (personnage par défaut), le personnage (saisies des outils), et un
espace « sans compte ». Le rangement se décide **dans les fonctions centrales de `cookieStore`, d'après la clé** : les
appelants ne changent pas, et une clé inconnue va à l'espace du personnage. `authStore` dit qui est là.

- **Rien n'est effacé à la déconnexion** ni au changement de personnage. Effacé : tout au retrait du consentement ;
  l'espace du compte et de ses personnages à la suppression du compte depuis ce navigateur ; l'espace d'un personnage
  absent de la liste rendue par le serveur.
- **À la mise en ligne**, une fois par navigateur, les anciennes saisies du sac commun sont effacées (elles n'avaient pas
  de propriétaire) ; l'ancien personnage par défaut va au premier compte à qui il appartient, et s'efface sinon.
- **Inventaire** : les réglages faits sans compte sont toujours repris par le premier personnage à base vide ;
  l'inventaire collé sans compte ne l'est plus.
- Les écrans qui gardent une saisie (Relevé de guet, Bilan des mines, gestion d'une activité sans compte) repartent quand
  le propriétaire change sans rechargement (`cookieStore.ownerKey`).

**Conséquences.** Le rangement cache, il ne protège pas : tout reste lisible dans le navigateur, et la page des cookies le
dit. Un compte supprimé depuis un autre appareil, ou purgé, laisse ses espaces sur ce navigateur jusqu'au retrait du
consentement : limite acceptée, aucune durée de vie n'est posée sur un espace. Les semaines de mines, une clé par semaine,
ne sont pas bornées. Revenir en arrière : l'ancien code relit `comfort-cookies`, resté de la même forme.

## Icônes en deux listes et textes d'Animation à la demande (13/12/2026)

**Contexte** — Le bundle d'entrée pesait 330,7 Ko brut pour un seuil d'alerte de 300 Ko. Deux blocs y pesaient sans servir
au premier affichage : les 79 icônes, toutes enregistrées par `main.js` (55 Ko), et les textes du module Animation (32 Ko).

**Décision** (liste validée par Greg) — Les icônes sont en deux listes (`src/icons/shell.js`, `src/icons/app.js`) : le
bundle d'entrée ne garde que celles qu'un de ses fichiers emploie, les autres arrivent avec la première page chargée à la
demande, que le routeur n'affiche qu'une fois les icônes là. Les textes d'Animation suivent le chemin des textes légaux
(un fichier par langue, chargé par la route). Les deux pages de lien d'e-mail sont chargées à la demande.

**Le suffixe `?shell`** — Le paquet d'icônes range une famille entière dans un seul fichier, et un fichier ne part que
dans un seul morceau du site : importées normalement, les dix icônes d'entrée ramenaient toute leur famille dans le bundle
d'entrée. `shell.js` importe donc chaque famille avec `?shell`, ce qui en fait pour Vite un module à part. Écarté :
recopier les dessins des dix icônes dans le dépôt (code d'un paquet dupliqué, à tenir à jour à la main).

**Conséquences** — 243,2 Ko brut, 64,3 Ko brotli. Le découpage repose sur un comportement de Vite (un suffixe inconnu
garde un module distinct). Ce qui le garde : un test (`icons-registered.unit.test.js`) exige le suffixe dans `shell.js`.
Ce qui ne le garde pas : si Vite cessait d'en tenir compte, les icônes reviendraient dans le bundle d'entrée sans rien
casser à l'écran, **et le budget ne le verrait pas** (≈ 48 Ko de plus, soit ≈ 291 Ko, sous le seuil de 300 Ko) ; à
revérifier à la mesure lors d'une montée de version de Vite. Un échec de chargement du fichier d'icônes fait échouer la navigation vers toute
page à la demande jusqu'au rechargement, comme un échec de chargement de la page elle-même (`chunkReload.js`). Les deux
pages « mot de passe oublié », où l'on passe sans écran de chargement, n'attendent pas ce fichier : elles n'emploient que
des icônes d'entrée. Toute nouvelle icône va dans `app.js` ; tout nouveau texte d'Animation dans `animation.<langue>.json`.

## Bundle d'entrée : 300 Ko brut bloquant, et un fichier de textes par nouveau module (13/12/2026)

**Contexte** — Le poids brut du bundle d'entrée ne faisait qu'avertir au-dessus de 300 Ko ; seul le brotli (100 Ko)
bloquait. Les textes se compressent si bien que le brotli ne les voit pas venir : le brut est monté à 330,7 Ko, PR après
PR, sans que rien ne s'arrête. La cause principale est le français embarqué, où chaque module ajoutait ses textes.

**Décision** (Greg) — Le dépassement de 300 Ko brut **bloque** le build ; le seuil ne monte pas. La marge restante
s'affiche à chaque build et dans le résumé de la CI. Et **tout nouveau module naît avec son propre fichier de textes**
(`<module>.fr.json` / `<module>.en.json`, chargé avec ses pages) : rien de neuf n'entre dans `fr.json` / `en.json` hors
textes du démarrage. Un test fige la liste des blocs de premier niveau des deux fichiers
(`tests/enforcement/locale-startup-blocks.unit.test.js`) : une règle seulement écrite ne retient pas un ajout.

**Conséquences** — Une PR qui fait passer le seuil ne peut plus être fusionnée ni déployée (le build est dans la CI des
tests et dans le déploiement) : il faut sortir un bloc avant. Les modules existants gardent leurs textes dans le fichier
principal jusqu'à leur découpage, prévu quand la marge se réduit. Écarté : relever le seuil ; laisser le brut en simple
avertissement avec la marge affichée (c'est ce régime qui a laissé passer la dérive).

## Barre du haut en menu sur petit écran, titres et exceptions à la charte (12/12/2026)

**Contexte** — Au téléphone, les trois colonnes de la barre du haut se chevauchaient, « Gérer mes préférences » était
illisible et la page débordait en largeur. Une revue du site relevait aussi des écarts à la charte graphique.

**Décision** (Greg) — Sous le point de rupture `desktop` (1280 px), un **menu** : logo, « Accueil » en icône seule,
sélecteur de personnage, bouton menu ; le reste dans un panneau. Deux structures choisies par `matchMedia`, et non
masquées en CSS : le sélecteur de personnage ne doit exister qu'une fois (identifiants de la liste). Le titre principal
des pages de module est un `h1` de taille unique dans la teinte foncée du module (blanc sur les bandeaux sombres) ; les
titres de section gardent la couleur de leur sujet.

**Exceptions assumées à la charte** — « Ajouter un personnage » reste orange, « Modifier la résidence » et
« S'enregistrer » restent bleus. « Découvrir » et « Confier au scribe » gardent leur icône détaillée de l'univers du jeu.
Le titre de bienvenue de l'accueil garde sa taille et sa graisse ; son bleu devient l'ardoise du fond sombre. Les
intertitres de l'accueil restent en petites capitales.

**Couleurs** (Greg, 13/12/2026) — L'Accueil prend l'orange, signature du site (menu rond et barre) ; le bleu devient la
couleur de « Compagnie ». Comme un seul orange doit ressortir dans la barre, le bouton du personnage passe au violet de
« Mon bureau ». Au menu rond, l'Économie emploie les teintes jaunes et non ambre, pour se détacher de l'orange voisin ; les titres, les
sous-titres de la Salle des comptes, le filet des cartes, la porte d'ouverture et les boutons or prennent le jaune de son
menu. Écartées : une teinte propre à « Compagnie » (prune, olive, cyan, brun), toutes trop proches d'une couleur déjà prise.

**Écarts de contraste acceptés** (Greg, 13/12/2026, chiffres annoncés avant l'accord ; WCAG 1.4.3 non tenu) — titres de
l'Économie en `yellow-600` : 2,81 (clair) et 2,37 (sombre) pour 3 ; sous-titres de la Salle des comptes, mêmes valeurs
pour 4,5 ; texte blanc des boutons or : 2,94 en haut de la face pour 4,5 ; intertitre « Chroniques » de l'accueil en
`orange-700` sur la carte sombre : 4,18 pour 4,5. Écartés : `yellow-700` pour les titres (conforme, jugé trop brun) et un
texte brun foncé sur les boutons (conforme).

**Conséquences** — Sous 1280 px, thème, langue et préférences demandent un geste de plus. Une nouvelle action de la barre
est à ajouter dans les deux structures de `NavBar.vue`. Les autres boutons bleus (connexion, compte) restent bleus.

## Pas de cartes des sources dans le site livré (03/12/2026)

**Contexte** — La construction de production générait 99 cartes (`.map`), environ 17 Mo sur 19 Mo construits, envoyées et
servies avec le site, code source inclus. Aucun outil de suivi d'erreurs, script ni test ne les consommait.

**Décision** — Ne plus les générer. Écartés : une exclusion `**/*.map` à l'envoi (l'action retire de son état ce qui est
exclu et n'y touche plus : les cartes déjà en ligne seraient restées servies) et `sourcemap: 'hidden'` (cartes toujours
envoyées, à une adresse devinable).

**Conséquences** — Pour une erreur vue en production, reconstruire le commit déployé avec `--sourcemap` (README,
« Développement local ») : le réglage ne change pas les noms des fichiers. Le serveur de dev garde ses cartes.

## Une action d'envoi unique, vérifiée, dans le dépôt frontend (01/12/2026)

**Contexte** — L'action d'envoi tierce ne savait pas épingler la clé du serveur (certificat jamais vérifié),
tournait sur un Node que GitHub peut cesser d'accepter et manipulait les secrets. Un envoi interrompu puis un commit
annulé laissait en outre le serveur dans la mauvaise version, sans signal.

**Décision** — Une **action JavaScript sans dépendance** (`.github/actions/deploy-site`) : certificat vérifié **pendant la
négociation TLS** (Node, autorités du système ; le serveur de fichiers n'envoie pas ses intermédiaires, le port 443 du
même hébergement les envoie avec la même clé : la vérification se fait là, sans aucune connexion non vérifiée ; décision
de Greg du 06/12/2026, alertes CodeQL), clé épinglée pour `curl` (chiffrement obligatoire, contrôlée à chaque
connexion) et `curl` vérifie lui-même chaîne et nom (`connect-to`, `cacert` = les intermédiaires vérifiés), sans `insecure`, même fichier d'état que l'ancienne action (retour
possible en annulant la PR), **état d'intention** écrit avant le premier transfert, ordre sûr, 4 connexions. Le
**backend l'appelle par son commit complet** : un seul code, plus de copie à tenir identique. Voir
`docs/DECISIONS.md` du backend.

**Écarts voulus avec l'action remplacée** — un dossier retiré du dépôt n'est supprimé que vide (elle effaçait aussi
les fichiers non suivis) ; sans fichier d'état, arrêt (elle renvoyait tout en silence) sauf `allow-missing-state` ;
seuls `*`, `?` et `**` sont admis dans les motifs d'exclusion (équivalence vérifiée sur 120 000 chemins et sur les
arbres réels : 227 et 471 entrées, celles de l'état de production).

**Conséquences** — **Renommer ce dépôt casse le déploiement du backend** (GitHub ne redirige pas les actions) ;
**le passer en privé demande d'ouvrir l'accès à ses actions** dans ses réglages. Le backend peut avoir une version de
retard : Dependabot est ignoré pour cette action (il proposerait la tête de `main` à presque chaque fusion), la mise
à jour est manuelle et un contrôle du déploiement du backend avertit en cas de retard. Le **secret**
`FTP_CERT_NAME` (nom de la machine d'hébergement, pas l'adresse de connexion) est à tenir à jour dans les deux
dépôts ; c'est un secret et non une variable, pour qu'il n'apparaisse pas dans les journaux publics. Essais du
01/12/2026 : renommage par-dessus un fichier existant accepté par le serveur, 8 sessions simultanées sans refus,
essai à blanc contre la production : zéro opération.

## Un fichier manquant recharge la page, sans conserver les anciens fichiers (01/12/2026)

**Contexte** — Un déploiement retire aussitôt les fichiers de la version précédente : un onglet resté
ouvert ne peut plus charger les pages à la demande, et un `import()` raté reste en échec jusqu'au
rechargement.

**Décision** — Charger en entier la destination demandée (`src/modules/chunkReload.js`). La garde
contre une boucle ne stocke rien : après un rechargement, la destination est la navigation initiale,
qui ne recharge jamais. Garder les anciens fichiers sur le serveur a été écarté : une version de plus
protège quelques minutes les jours à plusieurs déploiements, et une durée en jours changerait la règle
de suppression sans couvrir les onglets plus anciens.

**Conséquences** — Les onglets ouverts avant la mise en ligne de cette reprise n'en profitent pas.

## Construire sans secret, envoyer sans paquet (29/11/2026)

**Contexte** — Un paquet npm compromis, installé dans le job d'envoi, aurait pu lire les identifiants
de production.

**Décision** — Deux jobs : `build` (aucun secret sensible) et `deploy` (aucun paquet). Le site passe de
l'un à l'autre en archive, pour ne perdre aucun fichier caché. Détail : `docs/DECISIONS.md` du
backend, même titre.

## Déploiement en FTPS, actions désignées par commit (29/11/2026)

**Contexte** — Le déploiement envoyait le mot de passe FTP de production en clair.

**Décision** — FTPS explicite avec le même compte limité (`protocol: ftps`, `security: loose` :
chiffré, certificat non vérifié pour l'instant), actions désignées par leur commit, jeton des
workflows en lecture seule. Le SFTP est écarté (il aurait exigé de confier à GitHub un jeton cPanel
à portée totale). Contexte complet, conséquences et suite prévue : `docs/DECISIONS.md` du backend,
même titre de date.

**Conséquences** — Une montée de version d'une action est un geste volontaire (nouveau commit à
reporter, avec la version en commentaire). Dependabot les propose chaque mois en une PR groupée,
sauf l'action d'envoi, gardée dans sa version essayée (`.github/dependabot.yml`).

## Une seule catégorie de cookie "comfort" plutôt que fonctionnel/essentiel séparés

**Contexte** — Le modèle initial distinguait "fonctionnel" (connexion persistante) des
préférences hors-consentement (thème/langue, sans UI de consentement du tout). Deux traitements
différents pour des données qui ont la même finalité réelle : accélérer l'usage du site, jamais
de tracking.

**Décision** — Fusionner en une seule catégorie "comfort", un seul toggle dans la modale, une
seule finalité expliquée à l'utilisateur. Générique et réutilisable par tout module futur
(`cookieStore.getComfortData`/`setComfortData`).

**Conséquences** — UX plus simple (un seul choix à faire), dégradation gracieuse uniforme : sans
consentement, tout fonctionne quand même, juste sans mémorisation d'une visite à l'autre.

## Palette de boutons dégradée `.btn-grad-*` plutôt que `.btn-ghost`

**Contexte** — `.btn-ghost` (fond plat + teinte au survol) traitait certaines actions
(`ProfilView`, ex. "Modifier la résidence") comme secondaires alors qu'elles avaient le même
poids fonctionnel que les actions primaires (ex. "Ajouter un personnage").

**Décision** — Nouvelle palette dégradée `.btn-grad-{couleur}` (blue/slate/red/green/yellow/cyan/
purple/light/dark), même traitement visuel que `.btn-primary`, seule la teinte change selon la
sémantique (bleu = édition, slate = neutre, rouge = danger, vert = confirmation).

**Conséquences** — `.btn-ghost` n'a plus aucun usage mais reste dans `style.css`, pas supprimé
(pas de raison de le faire, aucun risque de régression). Les classes plates existantes
(`.btn-secondary`, `.btn-slate`, `.btn-yellow`, etc.) ne sont **jamais** retouchées : elles sont
consommées dynamiquement par `NavMenu.vue` (`:class="'btn-${page.color}'"`), qui doit rester
visuellement inchangé. *(27/09/2026 : les classes plates du menu sont supprimées, voir
« Identité visuelle : menu M1 et boutons `odc-*` ».)*

## Régime i18n différencié entre les trois exports BBcode

*(Remplacée le 15/12/2026 : voir « Exports du forum : rapport des mines, guet et province dans la langue de l'interface ».)*

**Contexte** — `EconomyMines::bilanToBBcode()` suit la langue de l'UI (i18n), tandis que
`EconomyMines::formatDayForForum()` et `SecurityGuet::to_export()` restent en français fixe.
Écart repéré et signalé comme incohérence potentielle.

**Décision** — Ne rien uniformiser. Le forum du jeu a aussi des parties anglophones : l'i18n du
bilan hebdomadaire est un atout (basculer l'UI en anglais produit un bilan postable côté
anglophone), pas une dette. Les deux autres exports restent volontairement fixes.

**Conséquences** — Le régime dépend du contexte d'usage de chaque export, pas d'une règle
uniforme. Ne pas rouvrir ce sujet sans une raison nouvelle et explicite de Greg.

## `NavMenu` exempté de la charte de boutons

> ⚠️ **Remplacée le 27/09/2026** par « Identité visuelle : menu M1 et boutons `odc-*` » ci-dessous.
> Conservée pour l'historique.

**Contexte** — Le menu circulaire des modules (`NavMenu.vue`) utilise un système de couleurs
dynamique propre (`:class="'btn-${page.color}'"`, classes plates `.btn-slate`/`.btn-yellow`/
`.btn-rose`/`.btn-teal`), antérieur à la charte dégradée.

**Décision** — Veto explicite de Greg : ne jamais convertir `NavMenu` vers la palette dégradée,
même par cohérence. Design volontairement distinct, à préserver tel quel.

**Conséquences** — Deux systèmes de boutons coexistent dans le code (dégradé partout ailleurs,
plat pour `NavMenu`) — ce n'est pas une incohérence à corriger, c'est un choix design assumé.

## Identité visuelle : menu M1 et boutons `odc-*` (27/09/2026)

> ⚠️ **Partie « menu » remplacée le 27/09/2026** par « Menu circulaire : mix M1 + D2 (variante X3) »
> ci-dessous. La partie « boutons `odc-*` » reste valable.

**Contexte** — Greg a arrêté une identité visuelle (logo, favicon, menu circulaire M1, boutons
« relief 3D »), sources hors dépôt dans `ODC/logo/`, brief `admin/content/archives/brief-identite-visuelle.md`.
Elle entre en conflit avec l'entrée précédente, « `NavMenu` exempté de la charte de boutons »,
dont le veto (« ne jamais convertir `NavMenu` vers la palette dégradée ») protégeait le design
plat d'origine.

**Décision** — Greg lève lui-même ce veto en validant le menu M1. Ce n'est pas une conversion
vers la palette `.btn-grad-*` : c'est un nouveau design propre au menu, en relief 3D, couleurs
passées en variables CSS. Les boutons `odc-*` (`assets/odc-buttons.css`) deviennent la cible de
toute action, et remplaceront `btn-primary`/`btn-grad-*` page par page. Retouches arbitrées à
l'écran le jour même (taille du menu, sans tranche ni liseré foncé extérieur, plaque sur le gris
du fond, survol sans éclaircissement des boutons texte), consignées dans les README de
`ODC/logo/` (« Retouches validées à l'intégration »), qui priment sur les fichiers sources.

**Conséquences** — Les classes plates `.btn-blue`/`.btn-yellow`/`.btn-rose`/`.btn-teal`/
`.btn-slate`/`.btn-menu-rounded` et le safelist Tailwind qui les protégeait sont supprimés : plus
aucune classe n'est construite à l'exécution (garde-fou `tailwind-safelist.unit.test.js`, réécrit
pour l'état inverse). Deux chartes coexistent le temps de la migration : `odc-*` (NavBar,
chronique, Profil) et `.btn-grad-*` (le reste). Tant que les deux existent, le contraste se garde
des deux côtés (`btn-grad-contrast`, `odc-buttons-contrast`).

**Clos le 17/10/2026** : `.btn-grad-*`, `.btn-primary` et `btn-grad-contrast` sont supprimés, plus aucune vue ne les emploie ; seul `odc-*` subsiste.

## Menu circulaire : mix M1 + D2 (variante X3) (27/09/2026)

**Contexte** — Le menu M1, fusionné par #62, a été jugé à l'écran moins lumineux et moins lisible
que la planche D2. Brief `admin/content/archives/brief-menu-d2.md` : revenir à D2, ou mélanger les deux
en gardant le relief de M1. Trois mélanges comparés hors dépôt
(`logo/menu-circulaire/mix/menu-mix-comparaison.html`, fond sombre et fond clair, 4 états).

**Décision** — Greg retient **X3 « équilibre »** : l'anneau laiton lumineux, le disque et les
états de D2 (halo de survol, page courante enfoncée et cerclée d'or, plaque dorée corrigée), le
biseau fin et l'icône gravée de M1. Deux retouches : l'icône remontée de 3 unités (géométriquement
centrée, elle paraissait basse à cause de son ombre gravée et du reflet), et la **plaque au fond
ardoise de M1** (bord ambre de D2). Pas de tranche bronze ni de liseré foncé extérieur,
conformément aux retouches précédentes. Elle remplace la partie « menu » de l'entrée
« Identité visuelle : menu M1 et boutons `odc-*` ».

**Conséquences** — Les couleurs vivent dans `components/navMenuPalette.js` : trois teintes de
disque par entrée (repos, survol, page courante — pas de `filter: brightness`, qui éclaircirait
aussi l'anneau et la plaque) et les plaques par état, passées en variables CSS au composant et
lues telles quelles par le garde-fou `navmenu-plate-contrast`. Toujours aucune classe construite
ni safelist. La plaque dorée finit à `#d97706`, jamais `#b45309` (3,82:1).

## Salon Discord Forum pour les correctifs, Texte pour les nouveautés

**Contexte** — Trois salons Discord distincts pour les annonces automatiques de déploiement :
admin (déploiement), nouveautés, correctifs.

**Décision** — Le salon correctifs est un salon **Forum** (pas Texte) — permet aux testeurs de
discuter/confirmer chaque correctif individuellement dans son propre thread, contrairement aux
nouveautés qui restent un flux groupé.

**Conséquences** — Contrainte technique en cascade : un salon Forum **exige** un `thread_name`
par appel webhook, impossible d'y poster un message "plat" — `whatsNewAnnounce.mjs` a donc deux
chemins de publication différents (`buildPayload()` groupé pour les nouveautés,
`buildForumPayloads()` un post par entrée pour les correctifs).

## `WelcomeView` exemptée du guard "déjà connecté"

**Contexte** — `redirectToHomeIfLoggedIn` redirige un compte déjà connecté qui tente d'aller sur
`/login` ou `/register` directement vers `/app/`. La question s'est posée de l'appliquer aussi à
`WelcomeView` (`/`).

**Décision explicite de Greg** — Non : "si on arrive sur welcome connecté, on fait rien".
`WelcomeView` reste accessible telle quelle, connecté ou non.

**Conséquences** — Le guard ne s'applique qu'à `/login` et `/register`, pas à la landing. Un
comportement volontairement asymétrique, pas un oubli.

## Thème sombre par défaut, sans lecture de `prefers-color-scheme`

**Contexte** — Au premier chargement (`localStorage` vide), le thème part de
`DEFAULT_COMFORT_DATA.theme = 'dark'` (`src/stores/cookieStore.js`) : la préférence clair/sombre
du système n'est pas lue. Relevé le 24/09/2026 pendant l'audit d'accessibilité — un visiteur dont
l'OS est en clair arrive quand même en sombre. Sans décision écrite, ça se lit comme un oubli.

**Décision (Greg, 24/09/2026)** — Le sombre par défaut est **délibéré**, et on ne lit pas
`prefers-color-scheme`. Raisons :
- **L'identité visuelle** : le site est conçu sombre ; c'est le thème fini, celui dont le rendu a
  été travaillé et vérifié.
- **L'état du thème clair** : au 24/09/2026, la mesure au ratio (`tests/browser/textContrast.mjs`)
  relève **26 textes sous le seuil** sur les pages publiques, et le clair a porté un défaut
  bloquant (texte blanc sur blanc des pages légales, PR #54). Suivre le réglage système
  exposerait d'un coup à ce thème tous les visiteurs dont l'appareil est en clair.

**Condition de réouverture** — La bascule vers `prefers-color-scheme` redevient envisageable
**quand la mesure au ratio passe au vert sur les deux thèmes**. Pas avant, et pas sur un autre
critère.

**Remarque secondaire, bornée** — Un fond sombre consomme moins d'énergie à l'affichage, mais
surtout sur écran **OLED** ; sur un LCD le rétroéclairage reste allumé quel que soit le contenu,
et ce site s'utilise sur **ordinateur** (arbitrage du 20/09/2026 : pas de copier-coller depuis le
client de jeu mobile). Ce n'est donc pas une raison de la décision, tout au plus un effet de bord
favorable sur les écrans qui s'y prêtent.

**Conséquences** —
- **Ne pas « corriger » en lisant `prefers-color-scheme`** tant que la condition de réouverture
  n'est pas remplie.
- Le thème clair n'en est pas secondaire pour autant : tout audit (contraste, axe) couvre **les
  deux thèmes explicitement**, en constatant la bascule — le défaut sombre fait qu'un audit qui
  ne force rien ne mesure que le sombre.
