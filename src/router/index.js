import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from "@/stores/authStore"
import WelcomeView from '@/views/WelcomeView.vue'
import LoginView from '@/views/auth/LoginView.vue'
import RegisterView from '@/views/auth/RegisterView.vue'
import { push } from 'notivue'
import useNavigationLoading from '@/use/useNavigationLoading'
import { recoverFromChunkFailure, closedDoor } from '@/modules/chunkReload'
import i18n, { loadLegalMessages, loadAnimationMessages, loadSecurityMessages, localeReady } from '@/i18n/index'
import { loadAppIcons } from '@/icons/loadAppIcons'

// Page légale : la vue ET ses textes (chargés à la demande, voir src/i18n/index.js) arrivent ensemble. Promise.all laisse
// passer telle quelle l'erreur d'un chunk manquant : `chunkReload.js` la reconnaît et la traite comme celle de n'importe
// quelle page chargée à la demande, au lieu d'afficher la page avec ses clés brutes.
const legalPage = (view) => () => Promise.all([view(), loadLegalMessages()]).then(([module]) => module)

// Page d'Animation : même principe, avec les textes du module (`animation.<langue>.json`). Posé sur le cadre du module
// (`MainAnimation`, parent de toutes les pages `/app/anim/*`) et sur les deux pages publiques : aucune page d'Animation ne
// s'affiche sans ses textes.
const animationPage = (view) => () => Promise.all([view(), loadAnimationMessages()]).then(([module]) => module)

// Page de Sécurité : même principe (`security.<langue>.json`), posé sur le cadre du module (`MainSecurity`, parent de toutes les
// pages `/app/secu/*`).
const securityPage = (view) => () => Promise.all([view(), loadSecurityMessages()]).then(([module]) => module)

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
      meta: { public: true },
    },
    {
      path: '/login',
      name: 'login',
      component: LoginView,
      beforeEnter: redirectToHomeIfLoggedIn,
      meta: { public: true },
    },
    {
      path: '/register',
      name: 'register',
      component: RegisterView,
      beforeEnter: redirectToHomeIfLoggedIn,
      meta: { public: true },
    },
    {
      // « Mot de passe oublié » (24/11/2026) : publiques toutes les deux, SANS garde « déjà connecté » — un joueur connecté qui clique le lien de l'email doit pouvoir l'utiliser.
      path: '/forgot-password',
      name: 'forgot-password',
      component: () => import('@/views/auth/ForgotPasswordView.vue'), // chargée à la demande : hors du bundle initial
      meta: { public: true },
    },
    {
      path: '/reset-password',
      name: 'reset-password',
      component: () => import('@/views/auth/ResetPasswordView.vue'),
      meta: { public: true },
    },
    {
      // Les deux pages qu'on n'atteint que par un lien reçu par e-mail : chargées à la demande, hors du bundle initial.
      path: '/verify-email',
      name: 'verify-email',
      component: () => import('@/views/auth/VerifyEmailView.vue'),
      meta: { public: true },
    },
    {
      path: '/verify-email-change',
      name: 'verify-email-change',
      component: () => import('@/views/auth/VerifyEmailChangeView.vue'),
      meta: { public: true },
    },
    {
      // Ancienne entrée de l'administrateur pendant une maintenance (jusqu'au 06/12/2026) : le secret passait par l'adresse, donc par
      // l'historique du navigateur. Il se TAPE désormais dans le champ de la page de maintenance (use/useMaintenance.js) ; cette adresse
      // ne lit PLUS RIEN et renvoie à l'accueil (`replace` : le secret ne reste pas dans l'historique). Gardée pour ne pas tomber sur
      // une page « introuvable » avec un vieux marque-page.
      path: '/maintenance/:secret',
      name: 'maintenance-bypass',
      meta: { public: true },
      component: { render: () => null },
      beforeEnter: () => ({ name: 'home', replace: true }),
    },
    {
      path: '/legal/cookies',
      name: 'legal-cookies',
      component: legalPage(() => import('@/views/legal/CookiesPolicyView.vue')),
      meta: { public: true },
    },
    {
      path: '/legal/privacy',
      name: 'legal-privacy',
      component: legalPage(() => import('@/views/legal/PrivacyPolicyView.vue')),
      meta: { public: true },
    },
    {
      // « Vos données, outil par outil » : le détail propre à chaque outil, dont la politique renvoie
      // ici.
      path: '/legal/data',
      name: 'legal-data',
      component: legalPage(() => import('@/views/legal/DataPageView.vue')),
      meta: { public: true },
    },
    {
      path: '/legal/mentions',
      name: 'legal-mentions',
      component: legalPage(() => import('@/views/legal/MentionsLegalesView.vue')),
      meta: { public: true },
    },
    {
      path: '/app/',
      name: 'home',
      components: {
        Nav,
        default: () => import('@/views/HomeView.vue')
      },
    },
    {
      path: '/app/eco',
      name: 'economy',
      redirect: { name: 'economy-home' },
      components: {
        Nav,
        default: () => import('@/views/modules/economy/MainEconomy.vue'),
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
      name: 'security',
      components: {
        Nav,
        default: securityPage(() => import('@/views/modules/security/MainSecurity.vue')),
      },
      children: [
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
          redirect: { name: 'province', params: { section: 'douaniers' } },
        },
      ]
    },
    {
      path: '/app/company',
      name: 'company',
      components: {
        Nav,
        default: () => import('@/views/modules/company/MainCompany.vue'),
      },
    },
    {
      path: '/app/anim',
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
      ],
    },
    {
      // Page à PARTAGER avec la communauté (le lien de l'export BBCode, D8) : `/public/` pour ce qui se partage, `/app/` pour les pages
      // de l'application. Aucun mot réservé (D14) : le slug est le dernier segment. Pas de NavBar, comme les pages légales.
      path: '/public/activite/decode/:slug',
      name: 'animation-public',
      component: animationPage(() => import('@/views/modules/animation/DecodePublicView.vue')),
      // Page à partager : ni NavBar ni footer commun (le menu de la page porte logo, thème et langue).
      meta: { public: true, noFooter: true },
    },
    {
      // Page publique de la Grille des lots (visible depuis le statut `drawed`).
      path: '/public/activite/grille/:slug',
      name: 'animation-rewards-public',
      component: animationPage(() => import('@/views/modules/animation/RewardsGridPublicView.vue')),
      meta: { public: true, noFooter: true },
    },
    {
      path: '/app/profil',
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
      name: 'province',
      components: {
        Nav,
        default: () => import('@/views/MonBureauView.vue'),
      },
      beforeEnter: redirectToHomeIfNotLoggedIn,
    },
    {
      path: '/app/province',
      redirect: { name: 'province' },
    },
    {
      path: '/app/character/new',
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
      meta: { public: true },
    },
  ]
})

// Modules "Coffres X" (voir la charte de titres Economy/Security/Animation) — le reste de la
// navigation (Accueil, compte, pages publiques) reste dans le contexte "office".
const CHEST_MODULE_ROUTE_NAMES = new Set([
  'economy', 'economy-home', 'economy-mines', 'economy-registry', 'economy-prices', 'economy-inventory', 'economy-inventory-balance', 'economy-inventory-registry', 'economy-births',
  'security', 'security-guet', 'security-customs', 'security-customs-table',
  'animation', 'animation-decode', 'animation-public', 'animation-mine', 'animation-create', 'animation-manage', 'animation-reset', 'animation-confirm-email',
  'animation-rewards', 'animation-rewards-mine', 'animation-rewards-create', 'animation-rewards-manage', 'animation-rewards-reset', 'animation-rewards-confirm-email', 'animation-rewards-public',
])

// Couleur du module (charte §3.3) : la porte de l'overlay et le coffre de la page la reprennent.
const MODULE_ACCENT_BY_ROUTE = {
  // `economy-home` : `/app/eco` redirige vers elle, c'est donc ce nom que le routeur voit en entrant dans le module (sans lui, le
  // portique de l'Économie était violet, comme hors module).
  economy: 'gold', 'economy-home': 'gold', 'economy-mines': 'gold', 'economy-registry': 'gold', 'economy-prices': 'gold', 'economy-inventory': 'gold', 'economy-inventory-balance': 'gold', 'economy-inventory-registry': 'gold', 'economy-births': 'gold',
  security: 'rose', 'security-guet': 'rose', 'security-customs': 'rose', 'security-customs-table': 'rose',
  animation: 'teal', 'animation-decode': 'teal', 'animation-public': 'teal', 'animation-mine': 'teal', 'animation-create': 'teal', 'animation-manage': 'teal', 'animation-reset': 'teal', 'animation-confirm-email': 'teal',
  'animation-rewards': 'teal', 'animation-rewards-mine': 'teal', 'animation-rewards-create': 'teal', 'animation-rewards-manage': 'teal', 'animation-rewards-reset': 'teal', 'animation-rewards-confirm-email': 'teal', 'animation-rewards-public': 'teal',
}

// Pages d'authentification (connexion, inscription, mot de passe oublié, nouveau mot de passe) : on passe de l'une à l'autre SANS écran de chargement
// (Greg, 25/11/2026 : « Vous entrez dans la salle… » entre la connexion et « mot de passe oublié » n'avait pas de sens). Les pages « mot de passe oublié » sont
// chargées à la demande : au premier passage, le chargement dépasse le délai d'affichage de l'overlay et il apparaissait.
const AUTH_PAGE_ROUTE_NAMES = new Set(['login', 'register', 'forgot-password', 'reset-password'])

// Les trois pages embarquées dans le bundle d'entrée : elles n'emploient que les icônes de `icons/shell.js`. Toute autre page
// est chargée à la demande et peut employer une icône de l'application (`icons/app.js`).
export const SHELL_ROUTE_NAMES = new Set(['welcome', 'login', 'register'])

// Les pages qui n'attendent PAS les icônes de l'application : les trois pages embarquées, plus les deux pages « mot de passe
// oublié ». Celles-ci sont chargées à la demande mais n'emploient que des icônes de `icons/shell.js`, et on y passe depuis la
// connexion SANS écran de chargement (voir AUTH_PAGE_ROUTE_NAMES) : leur faire attendre un fichier dont elles n'ont pas besoin
// allongerait un passage que rien ne couvre. Gardé par tests/enforcement/icons-registered.unit.test.js.
export const NO_APP_ICON_ROUTE_NAMES = new Set([...SHELL_ROUTE_NAMES, 'forgot-password', 'reset-password'])

const { startNavigationLoading, stopNavigationLoading } = useNavigationLoading()

// Icônes de l'application : le téléchargement part ICI, en même temps que celui de la page (aucune attente ajoutée en série) ;
// `beforeResolve`, plus bas, attend qu'il soit fini avant que la page ne s'affiche. L'échec est traité là-bas, pas ici.
router.beforeEach((to) => {
  if (!NO_APP_ICON_ROUTE_NAMES.has(to.name)) loadAppIcons().catch(() => {})
})

router.beforeEach((to, from, next) => {
  if (AUTH_PAGE_ROUTE_NAMES.has(to.name) && AUTH_PAGE_ROUTE_NAMES.has(from.name)) {
    next()
    return
  }
  // Du portail d'accueil (le cadenas « Entrer dans l'Office ») vers l'Accueil ou la connexion : on entre dans l'Office, pas dans
  // « la salle » — contexte 'entry', même portique que 'office', autre phrase. `login` compte aussi : pour un connecté, /login
  // redirige vers `home` APRÈS le délai d'affichage ; sans cela le loader dirait « la salle » puis, la redirection faite, « l'Office ».
  // L'Accueil n'est pas une salle (Greg, 14/12/2026) : y arriver, d'où que l'on vienne (rechargement, lien du menu, retour d'un
  // module), dit « Vous entrez dans l'Office ». Sans cela, au rechargement de l'Accueil, la vérification de démarrage disait
  // « l'Office » puis la navigation « la salle ».
  const entering = to.name === 'home' || (from.name === 'welcome' && to.name === 'login')
  const context = entering ? 'entry' : (CHEST_MODULE_ROUTE_NAMES.has(to.name) ? 'chest' : 'office')
  startNavigationLoading(context, { accent: MODULE_ACCENT_BY_ROUTE[to.name] ?? 'office' })
  next()
})

// Une page chargée à la demande ne s'affiche qu'avec ses icônes. Si leur fichier ne se charge pas, la navigation échoue avec
// l'erreur d'origine : `router.onError` la confie à `chunkReload.js`, comme pour une page qui ne se charge pas.
router.beforeResolve(async (to) => {
  if (!NO_APP_ICON_ROUTE_NAMES.has(to.name)) await loadAppIcons()
})

router.afterEach((to, from, failure) => {
  stopNavigationLoading()
  if (!failure) closedDoor.value = false
})

router.onError((error, to, from) => {
  stopNavigationLoading()
  recoverFromChunkFailure(router, error, to, from)
})

export default router
