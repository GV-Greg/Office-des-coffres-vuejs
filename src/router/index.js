import { createRouter, createWebHistory, isNavigationFailure, NavigationFailureType } from 'vue-router'
import { useAuthStore } from "@/stores/authStore"
import WelcomeView from '@/views/WelcomeView.vue'
import LoginView from '@/views/auth/LoginView.vue'
import RegisterView from '@/views/auth/RegisterView.vue'
import { push } from 'notivue'
import useNavigationLoading from '@/use/useNavigationLoading'
import { portalFor, moduleOf } from '@/modules/navigationPortal'
import { recoverFromChunkFailure, closedDoor } from '@/modules/chunkReload'
import i18n, { loadLegalMessages, loadAnimationMessages, loadCarrouselMessages, loadSecurityMessages, loadEconomyMessages, loadDeskMessages, localeReady } from '@/i18n/index'
import { loadAppIcons } from '@/icons/loadAppIcons'

// Page légale : la vue ET ses textes (chargés à la demande, voir src/i18n/index.js) arrivent ensemble. Promise.all laisse
// passer telle quelle l'erreur d'un chunk manquant : `chunkReload.js` la reconnaît et la traite comme celle de n'importe
// quelle page chargée à la demande, au lieu d'afficher la page avec ses clés brutes.
const legalPage = (view) => () => Promise.all([view(), loadLegalMessages()]).then(([module]) => module)

// Page d'Animation : même principe, avec les textes du module (`animation.<langue>.json`). Posé sur le cadre du module
// (`MainAnimation`, parent de toutes les pages `/app/anim/*`) et sur les deux pages publiques : aucune page d'Animation ne
// s'affiche sans ses textes.
const animationPage = (view) => () => Promise.all([view(), loadAnimationMessages()]).then(([module]) => module)
// Page du Carrousel : ses propres textes (`carrousel.<langue>.json`), chargés avec ses seules pages, plus ceux de l'Animation (le nom de
// l'activité, la coquille de la page partagée). Posé sur chacune de ses pages, la page partagée comprise.
const carrouselPage = (view) => () => Promise.all([view(), loadAnimationMessages(), loadCarrouselMessages()]).then(([module]) => module)

// Page de Sécurité : même principe (`security.<langue>.json`), posé sur le cadre du module (`MainSecurity`, parent de toutes les
// pages `/app/secu/*`).
const securityPage = (view) => () => Promise.all([view(), loadSecurityMessages()]).then(([module]) => module)

// Économie et Mon bureau : même principe (`economy.<langue>.json`, `desk.<langue>.json`).
const economyPage = (view) => () => Promise.all([view(), loadEconomyMessages()]).then(([module]) => module)
const deskPage = (view) => () => Promise.all([view(), loadDeskMessages()]).then(([module]) => module)

// Le refus attend la langue : sur une adresse tapée directement, l'anglais n'est pas encore chargé.
const sayAccessDenied = async () => {
  await localeReady()
  push.error(i18n.global.t('Auth.Errors.AccessDenied'))
}

export const redirectToHomeIfNotLoggedIn = async (to, from, next) => {
  const authStore = useAuthStore()

  if (!authStore.isLoggedIn) {
    await sayAccessDenied()
    next({ name: "login" })
    return
  }

  // Le token peut être présent en local mais invalide côté serveur (session
  // expirée, compte supprimé) : on vérifie réellement avant de laisser passer.
  const stillValid = await authStore.checkAuth()
  if (!stillValid) {
    await sayAccessDenied()
    next({ name: "login" })
  } else {
    next()
  }
};

// Inverse : un compte déjà connecté qui atterrit sur /login ou /register n'a rien à y faire,
// redirigé directement vers l'app. Pas de push.error ici (ce n'est pas un refus d'accès).
export const redirectToHomeIfLoggedIn = async (to, from, next) => {
  const authStore = useAuthStore()

  if (!authStore.isLoggedIn) {
    next()
    return
  }

  const stillValid = await authStore.checkAuth()
  if (stillValid) {
    next({ name: "home" })
  } else {
    next()
  }
};

// lazy-loaded
const Nav = () => import('@/components/NavBar.vue')

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  // Ancres seulement (ex. /legal/data#guet, liens de la politique vers chaque outil) : toute autre
  // navigation garde le comportement d'avant, sans défilement imposé.
  scrollBehavior(to) {
    if (to.hash) return { el: to.hash }
  },
  routes: [
    {
      path: '/',
      name: 'welcome',
      component: WelcomeView,
      meta: { public: true, module: null },
    },
    {
      path: '/login',
      name: 'login',
      component: LoginView,
      beforeEnter: redirectToHomeIfLoggedIn,
      meta: { public: true, module: null },
    },
    {
      path: '/register',
      name: 'register',
      component: RegisterView,
      beforeEnter: redirectToHomeIfLoggedIn,
      meta: { public: true, module: null },
    },
    {
      // « Mot de passe oublié » (24/11/2026) : publiques toutes les deux, SANS garde « déjà connecté » — un joueur connecté qui clique le lien de l'email doit pouvoir l'utiliser.
      path: '/forgot-password',
      name: 'forgot-password',
      component: () => import('@/views/auth/ForgotPasswordView.vue'), // chargée à la demande : hors du bundle initial
      meta: { public: true, module: null },
    },
    {
      path: '/reset-password',
      name: 'reset-password',
      component: () => import('@/views/auth/ResetPasswordView.vue'),
      meta: { public: true, module: null },
    },
    {
      // Les deux pages qu'on n'atteint que par un lien reçu par e-mail : chargées à la demande, hors du bundle initial.
      path: '/verify-email',
      name: 'verify-email',
      component: () => import('@/views/auth/VerifyEmailView.vue'),
      meta: { public: true, module: null },
    },
    {
      path: '/verify-email-change',
      name: 'verify-email-change',
      component: () => import('@/views/auth/VerifyEmailChangeView.vue'),
      meta: { public: true, module: null },
    },
    {
      // Ancienne entrée de l'administrateur pendant une maintenance (jusqu'au 06/12/2026) : le secret passait par l'adresse, donc par
      // l'historique du navigateur. Il se TAPE désormais dans le champ de la page de maintenance (use/useMaintenance.js) ; cette adresse
      // ne lit PLUS RIEN et renvoie à l'accueil (`replace` : le secret ne reste pas dans l'historique). Gardée pour ne pas tomber sur
      // une page « introuvable » avec un vieux marque-page.
      path: '/maintenance/:secret',
      name: 'maintenance-bypass',
      meta: { public: true, module: null },
      component: { render: () => null },
      beforeEnter: () => ({ name: 'home', replace: true }),
    },
    {
      path: '/legal/cookies',
      name: 'legal-cookies',
      component: legalPage(() => import('@/views/legal/CookiesPolicyView.vue')),
      meta: { public: true, module: null },
    },
    {
      path: '/legal/privacy',
      name: 'legal-privacy',
      component: legalPage(() => import('@/views/legal/PrivacyPolicyView.vue')),
      meta: { public: true, module: null },
    },
    {
      // « Vos données, outil par outil » : le détail propre à chaque outil, dont la politique renvoie
      // ici.
      path: '/legal/data',
      name: 'legal-data',
      component: legalPage(() => import('@/views/legal/DataPageView.vue')),
      meta: { public: true, module: null },
    },
    {
      path: '/legal/mentions',
      name: 'legal-mentions',
      component: legalPage(() => import('@/views/legal/MentionsLegalesView.vue')),
      meta: { public: true, module: null },
    },
    {
      path: '/app/',
      meta: { module: 'home' },
      name: 'home',
      components: {
        Nav,
        default: () => import('@/views/HomeView.vue')
      },
    },
    {
      path: '/app/eco',
      meta: { module: 'economy' },
      name: 'economy',
      redirect: { name: 'economy-home' },
      components: {
        Nav,
        default: economyPage(() => import('@/views/modules/economy/MainEconomy.vue')),
      },
      children: [
        {
          // Page d'accueil du module Économie : cartes vers les outils disponibles (brief-accueil-economie.md).
          path: '',
          name: 'economy-home',
          component: () => import('@/views/modules/economy/EconomyHomeView.vue'),
        },
        {
          path: 'mines',
          name: 'economy-mines',
          component: () => import('@/views/modules/economy/EconomyMines.vue'),
        },
        {
          // Registre des mines : lecture (PR 4) — commissaire aux mines, bailli, dirigeant.
          path: 'registre',
          name: 'economy-registry',
          component: () => import('@/views/modules/economy/EconomyRegistry.vue'),
          beforeEnter: redirectToHomeIfNotLoggedIn,
        },
        {
          // Prix des mines par période (lot 2) : historique, ajout et correction. Le serveur dit qui peut quoi.
          path: 'registre/prix',
          name: 'economy-prices',
          component: () => import('@/views/modules/economy/EconomyPrices.vue'),
          beforeEnter: redirectToHomeIfNotLoggedIn,
        },
        {
          // Inventaires économiques (phase 1) : copier-coller, catégorisation, export BBCode. Public.
          path: 'inventaire',
          name: 'economy-inventory',
          component: () => import('@/views/modules/economy/EconomyInventory.vue'),
        },
        {
          // Le Livre des naissances (partie Finances) : calculateur public du coût des animaux ; avec un poste, le registre des naissances sur la même page.
          path: 'naissances',
          name: 'economy-births',
          component: () => import('@/views/modules/economy/EconomyBirths.vue'),
        },
        {
          // Le Bilan financier (partie Finances) : un jour des statistiques financières collé, lu et confié au scribe ; avec un compte, le
          // bailli l'inscrit au Registre financier. Ouvert à tous, ne garde rien dans le navigateur.
          path: 'finances/bilan',
          name: 'economy-finance-report',
          component: () => import('@/views/modules/economy/EconomyFinanceReport.vue'),
        },
        {
          // Le Registre financier (lot 2) : les jours inscrits par le bailli, lus par lui et le dirigeant ; un ancien titulaire relit son
          // mandat. Connecté ; le droit de lecture vient du serveur (GET characters/{id}/finance), le lien du menu le suit.
          path: 'finances/registre',
          name: 'economy-finance-registry',
          component: () => import('@/views/modules/economy/EconomyFinanceRegistry.vue'),
          beforeEnter: redirectToHomeIfNotLoggedIn,
        },
        {
          // La Balance des stocks : compare deux inventaires collés (fil inventaire-comparaison). Public, ne stocke rien.
          path: 'balance',
          name: 'economy-inventory-balance',
          component: () => import('@/views/modules/economy/EconomyInventoryBalance.vue'),
        },
        {
          // Le Registre des stocks (fil registre-stocks) : l'historique des inventaires inscrits de la ville (maire) ou de la province
          // (commissaire au commerce, dirigeant). Connecté ; le droit de lecture vient du serveur (scopes), le lien du menu le suit.
          path: 'registre-stocks',
          name: 'economy-inventory-registry',
          component: () => import('@/views/modules/economy/EconomyInventoryRegistry.vue'),
          beforeEnter: redirectToHomeIfNotLoggedIn,
        },
      ],
    },
    {
      path: '/app/secu',
      meta: { module: 'security' },
      name: 'security',
      redirect: { name: 'security-home' },
      components: {
        Nav,
        default: securityPage(() => import('@/views/modules/security/MainSecurity.vue')),
      },
      children: [
        {
          // Page principale du module : une carte par page, selon les droits (15/12/2026).
          path: '',
          name: 'security-home',
          component: () => import('@/views/modules/security/SecurityHomeView.vue'),
        },
        {
          path: 'guet',
          name: 'security-guet',
          // Chargée à la demande (comme le Registre) : le Relevé unique porte les parseurs et l'affichage des bilans, trop lourds pour le bundle principal.
          component: () => import('@/views/modules/security/SecurityGuet.vue'),
        },
        {
          path: 'douane',
          name: 'security-customs',
          component: () => import('@/views/modules/security/SecurityCustoms.vue'),
          beforeEnter: redirectToHomeIfNotLoggedIn,
          // La vue de la province renvoie ici avec `?city=&day=` : la ville et le jour du bilan à ouvrir.
          props: route => ({ initialCity: Number(route.query.city) || null, initialDay: typeof route.query.day === 'string' ? route.query.day : null }),
        },
        {
          // « Table des douanes » (PR 5, Greg le 24/11/2026) : la vue d'ensemble de la province, chargée à la demande ; le serveur dit si on la voit
          // (au moins deux villes lisibles).
          path: 'customs-table',
          name: 'security-customs-table',
          component: () => import('@/views/modules/security/SecurityCustomsTable.vue'),
          beforeEnter: redirectToHomeIfNotLoggedIn,
        },
        // L'ancienne page des douaniers est devenue un onglet de Mon bureau (Greg, 22/11/2026) : on garde l'adresse pour les signets.
        {
          path: 'douaniers',
          meta: { module: 'desk' }, // redirigée : c'est dans Mon bureau qu'on entre
          redirect: { name: 'province', params: { section: 'douaniers' } },
        },
      ]
    },
    {
      path: '/app/company',
      meta: { module: 'company' },
      name: 'company',
      components: {
        Nav,
        default: () => import('@/views/modules/company/MainCompany.vue'),
      },
    },
    {
      path: '/app/anim',
      meta: { module: 'animation' },
      // Pas de nom ici : le nom `animation` est celui de l'ACCUEIL (enfant au chemin vide), pour que `{ name: 'animation' }` rende la page.
      components: {
        Nav,
        default: animationPage(() => import('@/views/modules/animation/MainAnimation.vue')),
      },
      children: [
        {
          // Accueil du module : une carte par activité (nom + descriptif). Chaque module aura le même modèle.
          path: '',
          name: 'animation',
          component: () => import('@/views/modules/animation/AnimationHomeView.vue'),
        },
        {
          // Décode le code : l'ENTRÉE des salles (créer, retrouver, reprendre). La page publique d'une activité, elle, est
          // à partager : elle vit sous `/public/` (route `animation-public`, plus bas). Aucun compte requis.
          path: 'decode',
          name: 'animation-decode',
          component: () => import('@/views/modules/animation/DecodeActivityView.vue'),
        },
        {
          // Organiser une activité SANS COMPTE (D2) : formulaire puis écran de confirmation.
          path: 'decode/creer',
          name: 'animation-create',
          component: () => import('@/views/modules/animation/DecodeCreateAnonymousView.vue'),
        },
        {
          // Retrouver SON activité sans compte : adresse + mot de passe (D3, D10).
          path: 'decode/gerer',
          name: 'animation-manage',
          component: () => import('@/views/modules/animation/DecodeManageView.vue'),
        },
        {
          // Choisir un nouveau mot de passe avec le lien à usage unique, reçu par email ou par message en jeu (D35, D36).
          path: 'decode/reinitialiser',
          name: 'animation-reset',
          component: () => import('@/views/modules/animation/DecodeResetView.vue'),
        },
        {
          // Confirmation de l'adresse email par le lien signé reçu à cette adresse (D29).
          path: 'decode/confirmer-email',
          name: 'animation-confirm-email',
          component: () => import('@/views/modules/animation/DecodeEmailConfirmView.vue'),
        },
        {
          // « Ma salle » (joueur connecté, mode privé) : créer, sceller, inscrire les propositions, clore. Le serveur décide de tout.
          path: 'decode/ma-salle',
          name: 'animation-mine',
          component: () => import('@/views/modules/animation/MyDecodeActivities.vue'),
          beforeEnter: redirectToHomeIfNotLoggedIn,
        },
        // ── Grille des lots ───────────────────────────────────────────────────────────────────────
        {
          // Entrée de l'activité Grille des lots : panneau contextuel selon le visiteur (connecté/anonyme/mémorisé).
          path: 'grille',
          name: 'animation-rewards',
          component: () => import('@/views/modules/animation/RewardsGridEntryView.vue'),
        },
        {
          // Créer une grille SANS COMPTE.
          path: 'grille/creer',
          name: 'animation-rewards-create',
          component: () => import('@/views/modules/animation/RewardsGridCreateView.vue'),
        },
        {
          // Retrouver SA grille sans compte : adresse + mot de passe.
          path: 'grille/gerer',
          name: 'animation-rewards-manage',
          component: () => import('@/views/modules/animation/RewardsGridManageView.vue'),
        },
        {
          // Choisir un nouveau mot de passe avec le lien à usage unique reçu par email ou en jeu.
          path: 'grille/reinitialiser',
          name: 'animation-rewards-reset',
          component: () => import('@/views/modules/animation/RewardsGridResetView.vue'),
        },
        {
          // Confirmation de l'adresse email par le lien signé reçu à cette adresse.
          path: 'grille/confirmer-email',
          name: 'animation-rewards-confirm-email',
          component: () => import('@/views/modules/animation/RewardsGridConfirmEmailView.vue'),
        },
        {
          // Créer une grille avec un compte. La liste de ses grilles, elle, est sur l'entrée (`animation-rewards`).
          path: 'grille/nouvelle',
          name: 'animation-rewards-new',
          component: () => import('@/views/modules/animation/RewardsGridNewPage.vue'),
          beforeEnter: redirectToHomeIfNotLoggedIn,
        },
        {
          // Gérer UNE grille avec un compte : lots, tirage, attribution, clôture.
          path: 'grille/mes-grilles/:id(\\d+)',
          name: 'animation-rewards-grid',
          component: () => import('@/views/modules/animation/RewardsGridPage.vue'),
          beforeEnter: redirectToHomeIfNotLoggedIn,
        },
        {
          // Ancienne page « Ma grille » : ses trois métiers sont répartis entre l'entrée et les deux pages ci-dessus.
          path: 'grille/ma-grille',
          redirect: { name: 'animation-rewards' },
        },
        // ── Le Carrousel ──────────────────────────────────────────────────────────────────────────
        {
          // Entrée du Carrousel : les compétitions du personnage. Le Carrousel n'a aucun mode sans compte : fermée au visiteur
          // comme les autres pages réservées (renvoi à la connexion, « Accès refusé »), retouche de Greg du 21/12/2026.
          path: 'carrousel',
          name: 'animation-carrousel',
          component: carrouselPage(() => import('@/views/modules/animation/CarrouselEntryView.vue')),
          beforeEnter: redirectToHomeIfNotLoggedIn,
        },
        {
          // Ouvrir une compétition : une page à part.
          path: 'carrousel/nouvelle',
          name: 'animation-carrousel-new',
          component: carrouselPage(() => import('@/views/modules/animation/CarrouselNewPage.vue')),
          beforeEnter: redirectToHomeIfNotLoggedIn,
        },
        {
          // Gérer UNE compétition : présentation, modification, clôture, réouverture, suppression.
          path: 'carrousel/mes-competitions/:id(\\d+)',
          name: 'animation-carrousel-competition',
          component: carrouselPage(() => import('@/views/modules/animation/CarrouselCompetitionPage.vue')),
          beforeEnter: redirectToHomeIfNotLoggedIn,
        },
        {
          // Ajouter une épreuve à une compétition : une page à part, avec la frise des étapes.
          path: 'carrousel/mes-competitions/:id(\\d+)/epreuves/nouvelle',
          name: 'animation-carrousel-event-new',
          component: carrouselPage(() => import('@/views/modules/animation/CarrouselEventNewPage.vue')),
          beforeEnter: redirectToHomeIfNotLoggedIn,
        },
      ],
    },
    {
      // Page partagée d'une compétition du Carrousel : lisible sans compte, dès la création.
      path: '/public/activite/carrousel/:slug',
      name: 'animation-carrousel-public',
      component: carrouselPage(() => import('@/views/modules/animation/CarrouselPublicView.vue')),
      meta: { public: true, noFooter: true, module: null },
    },
    {
      // Page à PARTAGER avec la communauté (le lien de l'export BBCode, D8) : `/public/` pour ce qui se partage, `/app/` pour les pages
      // de l'application. Aucun mot réservé (D14) : le slug est le dernier segment. Pas de NavBar, comme les pages légales.
      path: '/public/activite/decode/:slug',
      name: 'animation-public',
      component: animationPage(() => import('@/views/modules/animation/DecodePublicView.vue')),
      // Page à partager : ni NavBar ni footer commun (le menu de la page porte logo, thème et langue).
      meta: { public: true, noFooter: true, module: null },
    },
    {
      // Page publique de la Grille des lots (visible depuis le statut `drawed`).
      path: '/public/activite/grille/:slug',
      name: 'animation-rewards-public',
      component: animationPage(() => import('@/views/modules/animation/RewardsGridPublicView.vue')),
      meta: { public: true, noFooter: true, module: null },
    },
    {
      path: '/app/profil',
      meta: { module: 'profile' },
      name: 'profil',
      components: {
        Nav,
        default: () => import('@/views/auth/ProfilView.vue'),
      },
      beforeEnter: redirectToHomeIfNotLoggedIn,
    },
    {
      // « Mon bureau » : une section à la fois — `province` (défaut), `prix`, `categories` — chacune avec son adresse
      // (/app/mon-bureau/categories), pour qu'une autre page y renvoie directement. Ancienne route /app/province redirigée.
      path: '/app/mon-bureau/:section(province|prix|cheptel|douaniers|categories)?',
      meta: { module: 'desk' },
      name: 'province',
      components: {
        Nav,
        default: deskPage(() => import('@/views/MonBureauView.vue')),
      },
      beforeEnter: redirectToHomeIfNotLoggedIn,
    },
    {
      path: '/app/province',
      meta: { module: 'desk' },
      redirect: { name: 'province' },
    },
    {
      path: '/app/character/new',
      meta: { module: 'profile' },
      name: 'character-new',
      component: () => import('@/views/auth/AddCharacterView.vue'),
      beforeEnter: redirectToHomeIfNotLoggedIn,
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@/views/404.vue'),
      // Publique : une URL cassée peut être atteinte déconnecté, le footer doit y porter
      // "Gérer mes préférences" et la mention "outil non officiel" comme sur les autres
      // pages hors /app/*.
      meta: { public: true, module: null },
    },
  ]
})

// Les trois pages embarquées dans le bundle d'entrée : elles n'emploient que les icônes de `icons/shell.js`. Toute autre page
// est chargée à la demande et peut employer une icône de l'application (`icons/app.js`).
export const SHELL_ROUTE_NAMES = new Set(['welcome', 'login', 'register'])

// Les pages qui n'attendent PAS les icônes de l'application : les trois pages embarquées, plus les deux pages « mot de passe
// oublié ». Celles-ci sont chargées à la demande mais n'emploient que des icônes de `icons/shell.js`, et on y passe depuis la
// connexion SANS écran de chargement (modules/navigationPortal.js) : leur faire attendre un fichier dont elles n'ont pas besoin
// allongerait un passage que rien ne couvre. Gardé par tests/enforcement/icons-registered.unit.test.js.
export const NO_APP_ICON_ROUTE_NAMES = new Set([...SHELL_ROUTE_NAMES, 'forgot-password', 'reset-password'])

const { startNavigationLoading, startInnerLoading, stopNavigationLoading, skipNavigationLoading, currentModule } = useNavigationLoading()

// Icônes de l'application : le téléchargement part ICI, en même temps que celui de la page (aucune attente ajoutée en série) ;
// `beforeResolve`, plus bas, attend qu'il soit fini avant que la page ne s'affiche. L'échec est traité là-bas, pas ici.
router.beforeEach((to) => {
  if (!NO_APP_ICON_ROUTE_NAMES.has(to.name)) loadAppIcons().catch(() => {})
})

// Le portique : quand, quelle phrase, quelle couleur — modules/navigationPortal.js, d'après `meta.module` de chaque route.
router.beforeEach((to, from) => {
  const portal = portalFor(to, from, { loggedIn: useAuthStore().isLoggedIn })
  if (portal) {
    startNavigationLoading(portal.context, { accent: portal.accent, delayed: portal.delayed })
    return
  }
  skipNavigationLoading()
  if (moduleOf(to) && moduleOf(to) === moduleOf(from) && to.name !== from.name) startInnerLoading(() => router.push(to.fullPath))
})

// Une page chargée à la demande ne s'affiche qu'avec ses icônes. Si leur fichier ne se charge pas, la navigation échoue avec
// l'erreur d'origine : `router.onError` la confie à `chunkReload.js`, comme pour une page qui ne se charge pas.
router.beforeResolve(async (to) => {
  if (!NO_APP_ICON_ROUTE_NAMES.has(to.name)) await loadAppIcons()
})

router.afterEach((to, from, failure) => {
  // Remplacée par une navigation plus récente (double clic) : l'écran est celui de la nouvelle, qui le fermera.
  if (isNavigationFailure(failure, NavigationFailureType.cancelled)) return
  stopNavigationLoading()
  if (failure) return
  currentModule.value = moduleOf(to)
  closedDoor.value = false
})

router.onError((error, to, from) => {
  stopNavigationLoading({ now: true })
  recoverFromChunkFailure(router, error, to, from)
})

export default router
