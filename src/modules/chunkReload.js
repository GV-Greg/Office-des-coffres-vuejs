/*
  Une page chargée à la demande qui ne se charge pas.

  Cas courant : un onglet resté ouvert pendant un déploiement demande un fichier au nom
  versionné que le serveur n'a plus (404). Un `import()` raté reste en échec dans le registre de
  modules du navigateur : seul un rechargement retente le téléchargement. On charge donc la
  destination demandée en entier, avec le nouvel `index.html`.

  - Au plus un rechargement, sans rien stocker : après lui, la destination est la navigation
    INITIALE, qui ne recharge jamais.
  - Réseau coupé : recharger remplacerait le site par la page d'erreur du navigateur. On vérifie
    d'abord que le site répond, sinon on le dit.
  - Les autres erreurs de navigation ne sont pas touchées : seules celles que Vite signale par
    `vite:preloadError` (construction de production uniquement) sont reconnues.
*/
import { START_LOCATION } from 'vue-router'
import { push } from 'notivue'
import i18n, { setLocale, DEFAULT_LOCALE } from '@/i18n/index'
import { useCookieStore } from '@/stores/cookieStore'

export const SITE_CHECK_TIMEOUT_MS = 5000

const chunkFailures = new WeakSet()

// Sans `preventDefault()` : l'erreur doit continuer son chemin jusqu'au routeur.
window.addEventListener('vite:preloadError', (event) => {
  if (event.payload instanceof Object) chunkFailures.add(event.payload)
})

async function siteAnswers() {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), SITE_CHECK_TIMEOUT_MS)
  try {
    const response = await fetch(import.meta.env.BASE_URL, { method: 'HEAD', cache: 'no-store', signal: controller.signal })
    return response.ok
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

const loadPage = (url) => window.location.assign(url)

export async function recoverFromChunkFailure(router, error, to, from, assign = loadPage) {
  if (!chunkFailures.has(error)) return

  const initial = from === START_LOCATION
  if (!initial && await siteAnswers()) {
    // La personne a pu aller ailleurs pendant la vérification : ne pas la ramener.
    if (router.currentRoute.value === from) assign(router.resolve(to.fullPath).href)
    return
  }

  // À la navigation initiale, la langue mémorisée n'est pas forcément déjà chargée.
  if (initial) await setLocale(useCookieStore().getComfortData('locale', DEFAULT_LOCALE))
  const message = i18n.global.t('Common.PageLoadFailed')
  // À l'arrivée, la page est vide : le message reste jusqu'à ce qu'on le ferme.
  push.error(initial ? { message, duration: Infinity } : message)
}
