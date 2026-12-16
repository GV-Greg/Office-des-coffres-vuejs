/*
  Le PORTIQUE (écran plein, LoadingOverlay) : quand il se montre, sa phrase et sa couleur (Greg, 15/12/2026). Chaque route porte son
  module (`meta.module`, router/index.js ; `null` = hors module) : aucune liste de noms de routes ici. Garde-fou :
  tests/common/portalRules.test.js.

  - Arrivée sur le site (premier chargement, rechargement) : toujours un portique, portail d'accueil (`/`) compris. Page d'un module : sa couleur, « la salle ». Accueil, pages publiques : orange, « l'Office ».
  - Dans le site : seulement en changeant de module (« la salle ») et en revenant à l'Accueil (« le hall »). Vers une page hors
    module (légales, inscription, mot de passe oublié) : aucun.
  - « L'Office » ne s'affiche d'office qu'une fois, à l'arrivée : des pages d'avant l'entrée (portail, connexion…) vers l'Accueil, il ne
    revient que si le joueur attend plus de 150 ms (`delayed`).
  - D'une page à l'autre dans le même module : aucun portique ; un coffre prend la place du contenu si la page tarde
    (InnerPageLoader).

  `portal` : couleur du portique, celle de l'entrée du menu. `page` : couleur des loaders DANS la page (le coffre de l'Économie garde
  l'ancien or).
*/
import { START_LOCATION } from 'vue-router'

export const SITE_MODULES = {
  home: { portal: 'orange', page: 'orange' },
  economy: { portal: 'yellow', page: 'gold' },
  security: { portal: 'rose', page: 'rose' },
  animation: { portal: 'teal', page: 'teal' },
  desk: { portal: 'violet', page: 'violet' },
  profile: { portal: 'slate', page: 'slate' },
  company: { portal: 'blue', page: 'blue' },
}

export const moduleOf = route => route?.meta?.module ?? null
export const portalColor = name => SITE_MODULES[name]?.portal ?? 'orange'
export const pageColor = name => SITE_MODULES[name]?.page ?? 'orange'

// Les pages d'avant l'entrée : de là, l'Accueil est une arrivée (« l'Office »), pas un retour (« le hall »).
const DOORSTEP = ['welcome', 'login', 'register', 'forgot-password', 'reset-password', 'verify-email', 'verify-email-change']

const OFFICE = { context: 'entry', accent: 'orange' }
const OFFICE_IF_SLOW = { ...OFFICE, delayed: true }
const room = name => ({ context: 'room', accent: portalColor(name) })

/** Le portique d'une navigation : `{ context, accent, delayed? }`, ou `null` s'il n'y en a pas. */
export function portalFor(to, from, { loggedIn = false } = {}) {
  const target = moduleOf(to)
  if (!from || from === START_LOCATION) {
    return target && target !== 'home' ? room(target) : OFFICE
  }
  // Le cadenas du portail : un joueur déjà connecté passe par /login, qui le redirige vers l'Accueil. Une seule phrase du clic à l'arrivée.
  if (from.name === 'welcome' && to.name === 'login') return loggedIn ? OFFICE_IF_SLOW : null
  const origin = moduleOf(from)
  if (!target || target === origin) return null
  if (target !== 'home') return room(target)
  return DOORSTEP.includes(from.name) ? OFFICE_IF_SLOW : { context: 'hall', accent: 'orange' }
}
