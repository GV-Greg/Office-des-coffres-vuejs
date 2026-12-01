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
  - À l'arrivée il n'y aurait rien à l'écran : la page « porte close » prend la place. En cours
    de navigation, la page affichée reste, avec un message.
  - Les autres erreurs de navigation ne sont pas touchées : seules celles que Vite signale par
    `vite:preloadError` (construction de production uniquement) sont reconnues.
*/
import { ref } from 'vue'
import { START_LOCATION } from 'vue-router'
import { push } from 'notivue'
import i18n, { setLocale, DEFAULT_LOCALE } from '@/i18n/index'
import { useCookieStore } from '@/stores/cookieStore'

export const SITE_CHECK_TIMEOUT_MS = 5000

// Lu par App.vue ; refermé par le routeur dès qu'une navigation aboutit.
export const closedDoor = ref(false)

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

  if (initial) {
    // À la navigation initiale, la langue mémorisée n'est pas forcément déjà chargée.
    await setLocale(useCookieStore().getComfortData('locale', DEFAULT_LOCALE))
    closedDoor.value = true
    return
  }
  push.error(i18n.global.t('Common.PageLoadFailed'))
}
