import { ref, shallowRef } from 'vue'

// Envoi à l'API et page interne à un module : rien ne s'affiche avant, pour ne pas clignoter sur une réponse rapide.
const SHOW_DELAY_MS = 150
// Portique d'un changement de module : affiché tout de suite, et au moins ce temps-là, même si la page est déjà prête (Greg, 15/12/2026).
export const PORTAL_MIN_MS = 150

const isNavigationLoading = ref(false)
// 'room' = on entre dans la salle d'un module ; 'entry' = on entre dans l'Office ; 'hall' = on revient à l'Accueil ; 'api' = un envoi à
// l'API (même écran, autre image et autre phrase). Règles : modules/navigationPortal.js.
const navigationContext = ref('entry')
// Couleur du portique (celle de l'entrée du menu).
const navigationAccent = ref('orange')
// Module de la page AFFICHÉE (tenu par le routeur) : le parchemin d'un envoi en prend la couleur. `null` = hors module.
const currentModule = ref(null)
// Page du même module qui tarde à arriver : de quoi relancer sa navigation, sinon `null`. Le contenu laisse la place au coffre
// (InnerPageLoader).
const innerRetry = shallowRef(null)

let showTimer = null
let hideTimer = null
let innerTimer = null
let shownAt = 0
let isPortal = false
// Écran « tenu » : la navigation qui suit un envoi (connexion → /app/) garde la même phrase au
// lieu de la remplacer, et n'en relance pas le délai — un seul écran du clic à l'arrivée. stop()
// (afterEach/onError du routeur, ou l'échec de l'envoi) le libère.
let held = false

const show = () => {
  showTimer = null
  if (!isNavigationLoading.value) shownAt = Date.now()
  isNavigationLoading.value = true
}
const hide = () => {
  clearTimeout(hideTimer)
  hideTimer = null
  isNavigationLoading.value = false
}

export default function useNavigationLoading() {
  const startNavigationLoading = (context = 'room', { hold = false, accent = 'orange', delayed = false } = {}) => {
    if (held) return
    held = hold
    navigationContext.value = context
    navigationAccent.value = accent
    clearTimeout(hideTimer)
    isPortal = context !== 'api' && !hold
    // `delayed` : seulement si l'attente dure. Une redirection (portail → connexion → Accueil) ne relance pas le délai en cours.
    if (delayed && (showTimer !== null || isNavigationLoading.value)) return
    clearTimeout(showTimer)
    if (isPortal && !delayed) show()
    else showTimer = setTimeout(show, SHOW_DELAY_MS)
  }

  // Page du même module : pas de portique ; le coffre ne vient que si elle tarde.
  const startInnerLoading = (retry) => {
    if (held) return
    clearTimeout(innerTimer)
    innerTimer = setTimeout(() => { innerRetry.value = retry }, SHOW_DELAY_MS)
  }

  // `now` : un échec, ou une navigation sans portique — l'écran se ferme sans attendre sa durée minimale.
  const stopNavigationLoading = ({ now = false } = {}) => {
    held = false
    clearTimeout(showTimer)
    showTimer = null
    clearTimeout(hideTimer)
    clearTimeout(innerTimer)
    innerRetry.value = null
    const left = isPortal && isNavigationLoading.value ? PORTAL_MIN_MS - (Date.now() - shownAt) : 0
    if (now || left <= 0) hide()
    else hideTimer = setTimeout(hide, left)
  }

  // La navigation qui commence n'a pas de portique : celui d'une navigation précédente (redirection) se retire. Un écran tenu reste.
  const skipNavigationLoading = () => {
    if (!held) stopNavigationLoading({ now: true })
  }

  // Couvre une requête lancée par l'utilisateur : sans ça, rien ne bouge pendant l'attente (jusqu'à
  // 20 s, délai d'api.js). `navigates` : le succès enchaîne sur router.push, dont l'arrivée
  // fermera l'écran ; sinon il se ferme à la réponse. Un échec le ferme toujours.
  const trackApiCall = (promise, { context = 'api', navigates = false } = {}) => {
    startNavigationLoading(context, { hold: navigates })
    return promise.then(
      (result) => {
        if (!navigates) stopNavigationLoading()
        return result
      },
      (error) => {
        stopNavigationLoading({ now: true })
        throw error
      },
    )
  }

  return {
    isNavigationLoading, navigationContext, navigationAccent, currentModule, innerRetry,
    startNavigationLoading, startInnerLoading, stopNavigationLoading, skipNavigationLoading, trackApiCall,
  }
}
