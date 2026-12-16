import { config } from '@vue/test-utils'
import { afterAll, afterEach, vi } from 'vitest'
import { timing } from '../src/modules/chestTiming'
import { createWarningGuard } from './helpers/warningGuard'
import { steadyClock } from './helpers/steadyClock'

// L'heure ne recule pas pendant un test (voir helpers/steadyClock.js). Les faux minuteurs de Vitest posent leur propre horloge, sans conflit.
Date.now = steadyClock(Date.now.bind(Date))

// Un avertissement de Vue ou de Vue Router imprévu fait échouer le test (voir helpers/warningGuard.js). `afterAll` rattrape ce qui arrive après le
// dernier test du fichier.
const warnings = createWarningGuard()
afterEach(() => warnings.verify())
afterAll(() => warnings.verify())

// Le coffre de chargement attend (délai anti-flash, ouverture) : en test, tout est synchrone. Les tests du coffre
// lui-même remettent `timing.instant = false` et pilotent des faux minuteurs.
timing.instant = true

// `main.js` enregistre `v-icon` globalement (app.component('v-icon', OhVueIcon)),
// mais les tests montent les composants sans passer par main.js : chaque icône
// rendue produisait un « [Vue warn]: Failed to resolve component: v-icon », par
// dizaines à chaque run. Aucun impact fonctionnel, mais assez de bruit pour noyer
// les vrais avertissements Vue.
//
// On stubbe plutôt que d'enregistrer le vrai composant : aucun test ne vérifie
// quelle icône est affichée, seulement le texte et le comportement.
// Pour la même raison, les icônes de l'application ne sont pas chargées en test : le vrai routeur les attend avant d'afficher une
// page chargée à la demande (src/icons/loadAppIcons.js), et lire les familles d'icônes du paquet à chaque fichier de test coûterait
// des secondes pour rien. Le chargement lui-même a son test (tests/common/appIconsLoading.test.js), qui lève ce bouchon.
vi.mock('../src/icons/loadAppIcons.js', () => ({ loadAppIcons: () => Promise.resolve() }))

config.global.stubs = {
  ...(config.global.stubs || {}),
  'v-icon': true,
}
