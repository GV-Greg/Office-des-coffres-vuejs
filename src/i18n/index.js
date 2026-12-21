import { createI18n } from 'vue-i18n'
import fr from '../locales/fr.json'

/*
  Instance i18n unique de l'application.

  Elle était auparavant dédoublée : `main.js` en créait une pour les composants, et ce
  fichier une seconde pour les consommateurs hors contexte composant (`Validators.js`,
  `authStore.js`, qui ne peuvent pas appeler `useI18n()`). Personne ne changeant jamais la
  locale de la seconde, tout ce qu'elle produisait — messages d'erreur de formulaire, toasts
  d'authentification — restait en français même après un passage en anglais. Une seule
  instance supprime la classe de bug entière.

  Le français est embarqué dans le bundle d'entrée, l'anglais est chargé à la demande. Les TEXTES DES PAGES LÉGALES
  (le bloc `Legal`, un tiers des locales) sont chargés à la demande dans les deux langues : voir plus bas, « Pages légales ».
  Ceux du module ANIMATION aussi (13/12/2026) : voir plus bas, « Animation ».
  Charger aussi le français à la demande gagnait ~40 Ko de plus, mais au prix d'un mode de
  défaillance que le site n'avait pas : si la requête de la locale échoue (réseau coupé,
  chunk absent après un déploiement, cache empoisonné), l'interface affiche ses clés brutes
  (`Welcome.Intro`…) — constaté en navigateur le 24/09/2026. Avec le français toujours
  présent, l'application parle toujours : au pire en français au lieu de l'anglais.
*/

export const SUPPORTED_LOCALES = ['fr', 'en']
export const DEFAULT_LOCALE = 'fr'

// Chemins littéraux : Vite doit pouvoir les énumérer à la compilation pour produire un
// chunk par locale chargée à la demande. Le français n'y figure pas, il est déjà là.
const loaders = {
  en: () => import('../locales/en.json'),
}

// Textes des pages légales, un fichier par langue (le bloc `Legal`, sauf les trois libellés de liens du pied de page, de
// l'accueil et de l'inscription, qui restent dans `fr.json`/`en.json`). Chemins littéraux, pour la même raison que ci-dessus.
// Une Map plutôt qu'un objet indexé par la langue : pas d'appel de fonction par clé calculée (règle de sécurité du dépôt).
const legalLoaders = new Map([
  ['fr', () => import('../locales/legal.fr.json')],
  ['en', () => import('../locales/legal.en.json')],
])

// Textes du module Animation (le bloc `Animation` entier), un fichier par langue, sur le même modèle : voir plus bas, « Animation ».
const animationLoaders = new Map([
  ['fr', () => import('../locales/animation.fr.json')],
  ['en', () => import('../locales/animation.en.json')],
])

// Textes du Carrousel (le bloc `Carrousel`), un fichier par langue, chargés avec ses seules pages : voir plus bas, « Carrousel ».
const carrouselLoaders = new Map([
  ['fr', () => import('../locales/carrousel.fr.json')],
  ['en', () => import('../locales/carrousel.en.json')],
])

// Textes du module Sécurité nés après le 13/12/2026 (le bloc `SecurityWatch`), sur le même modèle : voir plus bas, « Sécurité ».
const securityLoaders = new Map([
  ['fr', () => import('../locales/security.fr.json')],
  ['en', () => import('../locales/security.en.json')],
])

// Textes de l'Économie et de Mon bureau nés après le 13/12/2026 (exports du forum), sur le même modèle.
const economyLoaders = new Map([
  ['fr', () => import('../locales/economy.fr.json')],
  ['en', () => import('../locales/economy.en.json')],
])
const deskLoaders = new Map([
  ['fr', () => import('../locales/desk.fr.json')],
  ['en', () => import('../locales/desk.en.json')],
])

const i18n = createI18n({
  legacy: false,
  locale: DEFAULT_LOCALE,
  // Le français étant toujours chargé, le fallback ne coûte plus rien : une clé oubliée
  // dans `en.json` s'affiche en français plutôt que brute. La parité des clés reste
  // vérifiée par `tests/enforcement/i18n-parity.unit.test.js`.
  fallbackLocale: DEFAULT_LOCALE,
  missingWarn: false,
  fallbackWarn: false,
  messages: { fr }
})

const loaded = new Set([DEFAULT_LOCALE])
const legalLoaded = new Set()
const animationLoaded = new Set()
const carrouselLoaded = new Set()
const securityLoaded = new Set()
const economyLoaded = new Set()
const deskLoaded = new Set()
// Langue VISÉE par la bascule en cours (renseignée dès l'appel de `setLocale`, avant la fin du chargement) : au démarrage, la
// première navigation part avant que l'anglais ne soit prêt ; sans elle, un visiteur anglais téléchargerait d'abord les textes légaux français.
let targetLocale = DEFAULT_LOCALE
// La bascule en cours (ou la dernière). Ne rejette jamais, comme `setLocale`.
let pending = Promise.resolve()

/*
  ⚠️ EXCEPTION ASSUMÉE à la règle du projet « tout texte d'interface vit dans fr.json ET
  en.json ». Ces deux messages sont des littéraux, volontairement.

  Ils disent qu'une langue n'a pas pu être chargée, et doivent se dire dans la langue
  DEMANDÉE : la personne qui clique sur « EN » veut de l'anglais, et ne lit peut-être pas le
  français. Or la langue demandée est précisément celle dont le fichier de traduction vient
  d'échouer — une clé dans `en.json` serait inatteignable par construction (elle ne
  s'afficherait que si `en.json` était chargé, soit exactement le cas où ce message ne sert
  pas). Un littéral, lui, part dans le bundle d'entrée comme le reste du code : il est
  toujours là.

  ⚠️ « RECHARGEZ LA PAGE », JAMAIS « RÉESSAYEZ ». Ne pas « améliorer » ce texte vers un
  réessai : il redeviendrait faux sans qu'aucun test ne tombe. Vérifié en navigateur le
  24/09/2026 : un import dynamique qui a échoué reste en échec dans le registre de modules du
  navigateur (Chrome) — le second clic ne refait AUCUNE requête, et échoue encore. Seul un
  rechargement retente le téléchargement. Rien ne se voit de l'extérieur : aucune erreur
  nouvelle, juste un bouton qui ne fait plus rien.

  La portée dépasse les locales : TOUT `import()` dynamique a cette propriété. Les routes de
  `src/router/index.js` sont découpées ainsi (13 pages) : une coupure réseau d'une seconde
  pendant une navigation rend la page inaccessible jusqu'au rechargement, et la personne n'a
  aucune raison de deviner que c'est le remède. Tout message d'échec de chargement d'un chunk,
  où qu'il soit, doit dire de recharger.

  L'entrée `fr` est inatteignable aujourd'hui (le français est embarqué, il ne peut pas
  échouer à se charger) : elle existe pour qu'une future locale chargée à la demande ne
  retombe pas sur un message dans la mauvaise langue.
*/
const LOAD_FAILED_MESSAGES = {
  fr: "Le français n'a pas pu être chargé. Rechargez la page pour réessayer.",
  en: 'English could not be loaded. Reload the page to try again.',
}

export function loadFailedMessage(locale) {
  return LOAD_FAILED_MESSAGES[locale] ?? LOAD_FAILED_MESSAGES.en
}

export async function loadLocaleMessages(locale) {
  if (loaded.has(locale)) return
  const messages = await loaders[locale]()
  // FUSION, jamais remplacement : les textes légaux de cette langue peuvent être arrivés AVANT elle (la première navigation part
  // avant la fin du chargement de la langue) ; les remplacer les ferait réafficher en clés brutes.
  i18n.global.mergeLocaleMessage(locale, messages.default ?? messages)
  loaded.add(locale)
}

/*
  Pages légales — textes chargés à la demande (06/12/2026).

  Le bloc `Legal` pesait un tiers des locales embarquées dans le bundle d'entrée, alors que seules les quatre pages
  `/legal/*` le lisent : le bundle principal était au ras de son budget (99 octets de marge), et la moindre phrase de texte
  légal le faisait dépasser. Il est maintenant chargé AVANT l'affichage d'une page légale, par la route (voir
  `legalPage` dans `router/index.js`) : une page légale ne s'affiche donc jamais avec ses clés brutes. Si le fichier ne se
  charge pas, c'est l'échec d'une page chargée à la demande comme les autres — `chunkReload.js` le traite, le message dit de
  recharger — et jamais une page vide.

  ⚠️ Les libellés de liens vers ces pages (pied de page, accueil, inscription) restent dans `fr.json`/`en.json` : ils
  s'affichent partout, la page légale pas. Tout nouveau texte légal va dans `legal.<langue>.json` ; tout texte lu ailleurs que
  dans les quatre pages reste dans le fichier principal (gardé par `tests/enforcement/i18n-parity.unit.test.js`).
*/
export function loadLegalMessages(locale) {
  return loadForPage((language) => loadBlock('Textes légaux', legalLoaders, legalLoaded, language), locale)
}

/*
  Animation — textes chargés à la demande (13/12/2026).

  Le bloc `Animation` pesait un quart du français embarqué (≈ 32 Ko du bundle d'entrée, alors au-dessus de son seuil d'alerte de
  300 Ko brut), et seules les pages d'Animation le lisent. Il suit le chemin des pages légales : la route le charge AVANT
  d'afficher la page (`animationPage` dans `router/index.js`), un échec est celui d'une page chargée à la demande, et changer de
  langue sur une page d'Animation charge d'abord les textes de la nouvelle langue.

  ⚠️ Un texte `Animation.*` ne se lit que dans les pages et composants d'Animation (gardé par
  `tests/enforcement/i18n-parity.unit.test.js`) : lu ailleurs, il s'afficherait en clé brute tant qu'aucune page d'Animation n'a
  été ouverte. Tout nouveau texte d'Animation va dans `animation.<langue>.json`.
*/
export function loadAnimationMessages(locale) {
  return loadForPage((language) => loadBlock('Textes d\'Animation', animationLoaders, animationLoaded, language), locale)
}

/*
  Carrousel — textes chargés à la demande (21/12/2026).

  Le Carrousel a son propre fichier (`carrousel.<langue>.json`, bloc `Carrousel`), chargé avec ses seules pages : la route les charge AVANT
  d'afficher une page du Carrousel (`carrouselPage` dans `router/index.js`), avec ceux de l'Animation, dont ces pages lisent aussi le nom
  de l'activité et la coquille de la page partagée.

  ⚠️ Un texte `Carrousel.*` ne se lit que dans les pages et composants du Carrousel montés par elles seules (gardé par
  `tests/enforcement/i18n-parity.unit.test.js`). Le nom et le descriptif de l'activité, lus par le menu et l'accueil d'Animation, sont
  dans `animation.<langue>.json` (bloc `Types`, entrée `carrousel`).
*/
export function loadCarrouselMessages(locale) {
  return loadForPage((language) => loadBlock('Textes du Carrousel', carrouselLoaders, carrouselLoaded, language), locale)
}

/*
  Sécurité — textes chargés à la demande (14/12/2026).

  Les textes du module nés AVANT cette date (`Security`, `SecurityCustoms`, `SecurityCustomsTable`) sont encore dans
  `fr.json`/`en.json` ; rien de neuf n'y entre. Les blocs `SecurityHome` (page principale), `SecurityWatch` (avertissement avant un retrait) et `SecurityExport` (message du forum)
  suivent le chemin de l'Animation : la route le charge AVANT d'afficher une page du module (`securityPage` dans `router/index.js`,
  posé sur `MainSecurity`), et changer de langue sur une page du module charge d'abord les textes de la nouvelle langue.

  ⚠️ Un texte de ces blocs ne se lit que dans les pages du module Sécurité et la fenêtre qu'elles seules montent (gardé par
  `tests/enforcement/i18n-parity.unit.test.js`). Tout nouveau texte du module va dans `security.<langue>.json`.
*/
export function loadSecurityMessages(locale) {
  return loadForPage((language) => loadBlock('Textes de Sécurité', securityLoaders, securityLoaded, language), locale)
}

/*
  Économie et Mon bureau — textes chargés à la demande (15/12/2026) : `economy.<langue>.json` (bloc `EconomyExport`) et
  `desk.<langue>.json` (bloc `DeskExport`), par `economyPage` et `deskPage` du routeur. Même règle : tout nouveau texte de ces modules y va,
  et ne se lit que dans leurs pages.
*/
export function loadEconomyMessages(locale) {
  return loadForPage((language) => loadBlock('Textes de l\'Économie', economyLoaders, economyLoaded, language), locale)
}
export function loadDeskMessages(locale) {
  return loadForPage((language) => loadBlock('Textes de Mon bureau', deskLoaders, deskLoaded, language), locale)
}

// Sans langue précisée, c'est une PAGE qui demande ses textes (la route) : elle ne s'affiche qu'une fois la bascule en cours
// terminée, sinon elle montrerait ses clés brutes entre deux langues. Le bloc part tout de suite, en parallèle de la langue ;
// le second appel ne télécharge rien, sauf si la bascule a échoué (retour à la langue précédente) ou qu'une autre a commencé.
// Avec une langue précisée (la bascule elle-même), pas d'attente : elle s'attendrait sans fin.
async function loadForPage(load, locale) {
  if (locale) return load(locale)
  await load(targetLocale)
  await pending
  await load(targetLocale)
}

async function loadBlock(label, blockLoaders, blockLoaded, locale) {
  if (blockLoaded.has(locale)) return
  const load = blockLoaders.get(locale)
  if (!load) throw new Error(`${label} : langue inconnue « ${locale} »`)
  const messages = await load()
  i18n.global.mergeLocaleMessage(locale, messages.default ?? messages)
  blockLoaded.add(locale)
}

/*
  Ne rejette jamais : une langue qui ne se charge pas laisse l'application dans la langue
  courante, avec un avertissement lisible en console, plutôt qu'une promesse rejetée que
  personne n'attrape. Renvoie la locale effectivement active — l'appelant sait ainsi si la
  bascule a eu lieu (SelectorLanguage ne mémorise la préférence qu'en cas de succès).
*/
export function setLocale(locale) {
  pending = applyLocale(locale)
  return pending
}

// Pour qui parle avant que la langue demandée ne soit là (la première navigation, hors composant) : un message déjà émis ne se
// retraduit pas. Résolue aussitôt quand aucune bascule n'est en cours ; ne rejette jamais, comme `setLocale`.
export const localeReady = () => pending

async function applyLocale(locale) {
  const target = SUPPORTED_LOCALES.includes(locale) ? locale : DEFAULT_LOCALE
  targetLocale = target
  try {
    await loadLocaleMessages(target)
    // Une page légale a déjà été ouverte : elle est peut-être affichée en ce moment, ses textes doivent suivre la langue.
    // Un échec ici laisse la langue courante, comme celui de la langue elle-même.
    if (legalLoaded.size > 0) await loadLegalMessages(target)
    // Même règle pour une page d'Animation déjà ouverte.
    if (animationLoaded.size > 0) await loadAnimationMessages(target)
    if (carrouselLoaded.size > 0) await loadCarrouselMessages(target)
    // Et pour une page de Sécurité.
    if (securityLoaded.size > 0) await loadSecurityMessages(target)
    if (economyLoaded.size > 0) await loadEconomyMessages(target)
    if (deskLoaded.size > 0) await loadDeskMessages(target)
  } catch (error) {
    console.warn(`[i18n] Impossible de charger la langue « ${target} », l'interface reste en « ${i18n.global.locale.value} ».`, error)
    targetLocale = i18n.global.locale.value
    return i18n.global.locale.value
  }
  i18n.global.locale.value = target
  document.documentElement?.setAttribute('lang', target)
  return target
}

export default i18n
