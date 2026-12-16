import './assets/base.css'
import './assets/style.css'
// Boutons « relief 3D » (classes `odc-*`, hors Tailwind) : à côté de la charte `.btn-*`,
// qu'ils remplaceront page par page. Importés après style.css pour passer devant le preflight.
import './assets/odc-buttons.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import i18n, { setLocale, DEFAULT_LOCALE } from '@/i18n/index'
import { useCookieStore } from '@/stores/cookieStore'
import { coverArrival, probeMaintenance } from '@/use/maintenanceProbe'
import { createNotivue } from 'notivue'

// Importez le style de Notivue
import 'notivue/notifications.css' // Style de base
import 'notivue/animations.css'   // Animations (optionnel)

// Seules les icônes du bundle d'entrée sont enregistrées ici (`icons/shell.js`). Celles de l'application (`icons/app.js`) arrivent
// avec la première page chargée à la demande : le routeur les attend (`icons/loadAppIcons.js`).
import { OhVueIcon, addIcons } from 'oh-vue-icons'
import shellIcons from '@/icons/shell'

addIcons(...shellIcons)

// Configuration de Notivue
const notivue = createNotivue({
  position: 'top-right',
  limit: 4,
  enqueue: true,
  avoidDuplicates: true,
  // Les toasts entrent par la DROITE (et repartent par elle), au lieu de tomber du haut comme dans l'animation d'origine de Notivue : classes
  // `odc-toast-*` définies dans App.vue. `clearAll` garde celle de Notivue (un simple fondu). Mouvement réduit : coupé par base.css.
  animations: {
    enter: 'odc-toast-enter',
    leave: 'odc-toast-leave',
    clearAll: 'Notivue__clearAll',
  },
  notifications: {
    global: {
      duration: 10000
    }
  }
})
const app = createApp(App)

app.use(createPinia())
app.use(router)
app.use(i18n)
app.component('v-icon', OhVueIcon)

app.use(notivue)

// La locale est chargée AVANT le montage : elle était jusqu'ici appliquée dans un
// `onMounted` de SelectorLanguage, donc après un premier rendu en français — un visiteur
// anglophone voyait la page s'afficher en français puis basculer. Charger ici supprime ce
// flash, qui existait déjà, et empêche celui qu'aurait introduit le chargement à la demande.
//
// Enveloppé plutôt qu'en `await` de premier niveau : la cible de build (es2020) ne supporte
// pas le top-level await, et l'élever changerait la compatibilité navigateur du site pour
// une commodité d'écriture. `setLocale` ne rejette jamais : si l'anglais ne se charge pas,
// l'application se monte en français, embarqué dans le bundle (voir src/i18n/index.js).
// La langue mémorisée est relue via cookieStore, jamais par un accès direct au stockage :
// c'est la règle du projet (une seule porte d'entrée vers localStorage), tenue par
// tests/enforcement/storage-usage.unit.test.js. `initializeCookies()` est idempotente et
// sera rappelée par App.vue au montage — l'avancer ici ne fait que rendre la préférence
// disponible avant le premier rendu.
const cookieStore = useCookieStore()
cookieStore.initializeCookies()

// Mode maintenance : l'API est interrogée dès maintenant, en parallèle du chargement de la langue.
// Le loader global couvre le site jusqu'à sa réponse (use/maintenanceProbe.js).
// Sur le portail (`/`), le loader ne l'attend pas.
const arrivalShown = coverArrival({ probe: probeMaintenance(), atGate: window.location.pathname === '/' })

setLocale(cookieStore.getComfortData('locale', DEFAULT_LOCALE))
  .finally(() => {
    app.mount('#app')
    arrivalShown()
  })
