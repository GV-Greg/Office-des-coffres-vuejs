import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia, setActivePinia } from 'pinia'
import { createTestingPinia } from '@pinia/testing'
import { createRouter, createMemoryHistory } from 'vue-router'
import { ref } from 'vue'
import { readLocale } from '../helpers/readLocale.js'
import { createTestRouter } from '../helpers/testRouter.js'
import ChestLoader from '../../src/components/loading/ChestLoader.vue'
import ChestIllustration from '../../src/components/loading/ChestIllustration.vue'
import MainSecurity from '../../src/views/modules/security/MainSecurity.vue'
import SecurityHomeView from '../../src/views/modules/security/SecurityHomeView.vue'
import EconomyHomeView from '../../src/views/modules/economy/EconomyHomeView.vue'
import EconomyBirths from '../../src/views/modules/economy/EconomyBirths.vue'
import EconomyInventory from '../../src/views/modules/economy/EconomyInventory.vue'
import AnimationHomeView from '../../src/views/modules/animation/AnimationHomeView.vue'
import { useAuthStore } from '../../src/stores/authStore'
import { http } from '../../src/api.js'

/*
  Porte sur la page principale d'un module, coffre ailleurs (Greg, 15/12/2026). Pendant le chargement, la page principale (Économie,
  Sécurité, Animation) montre la PORTE ; une page interne (le Livre des naissances, la Gestion des stocks) montre le COFFRE.
  On regarde ce qui est rendu : l'icône de la porte (`gate-loader-icon`) ou le dessin du coffre (ChestIllustration), et la prop reçue.
*/
vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), put: vi.fn(), post: vi.fn() } }))

const messages = { fr: readLocale('fr'), en: readLocale('en') }
const i18n = () => createI18n({ legacy: false, locale: 'fr', messages })
const stub = { render: () => null }

let wrappers
let pending

const never = () => {
  let release
  const promise = new Promise((resolve) => { release = resolve })
  pending.push(() => release({ data: { success: true } }))
  return promise
}

// Ce que l'attente montre : un chargement, et la porte OU le coffre.
const shown = w => ({
  waiting: w.find('[data-testid="chest-loader"]').exists(),
  gate: w.find('[data-testid="gate-loader-icon"]').exists(),
  chest: w.findComponent(ChestIllustration).exists(),
  illustration: w.findComponent(ChestLoader).exists() ? w.findComponent(ChestLoader).props('illustration') : null,
})
const GATE = { waiting: true, gate: true, chest: false, illustration: 'gate' }
const CHEST = { waiting: true, gate: false, chest: true, illustration: 'chest' }

beforeEach(() => {
  vi.clearAllMocks()
  wrappers = []
  pending = []
})

afterEach(async () => {
  wrappers.forEach(w => w.unmount())
  pending.forEach(release => release())
  await flushPromises()
})

const track = (w) => { wrappers.push(w); return w }

describe('le composant du chargement', () => {
  it('la porte quand on la demande, le coffre sinon', async () => {
    const mountLoader = props => track(mount(ChestLoader, { props: { loading: true, ...props }, global: { plugins: [i18n()] } }))

    expect(shown(mountLoader({ illustration: 'gate' }))).toEqual(GATE)
    expect(shown(mountLoader({}))).toEqual(CHEST)
  })
})

describe('la page principale d\'un module montre la porte', () => {
  it('Sécurité : pendant que les droits arrivent, la porte, pas le coffre', async () => {
    setActivePinia(createPinia())
    useAuthStore().$patch({ user: { characters: [{ id: 7, pseudo: 'Artifice' }] }, token: 'jeton' })
    http.get.mockImplementation(() => never())
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/app/secu', name: 'security-home', component: SecurityHomeView },
        { path: '/app/secu/guet', name: 'security-guet', component: stub },
        { path: '/app/secu/douane', name: 'security-customs', component: stub },
        { path: '/app/secu/customs-table', name: 'security-customs-table', component: stub },
      ],
    })
    await router.push('/app/secu')
    await router.isReady()
    const w = track(mount(MainSecurity, { global: { plugins: [i18n(), router], stubs: { NavMenu: true } } }))
    await flushPromises()

    expect(w.findComponent(SecurityHomeView).exists()).toBe(true)
    expect(shown(w)).toEqual(GATE)
  })

  it('Économie : pendant que les droits arrivent, la porte, pas le coffre', () => {
    const w = track(mount(EconomyHomeView, {
      global: { plugins: [i18n()], provide: { economyAccessReady: ref(false) }, stubs: { RouterLink: true } },
    }))

    expect(shown(w)).toEqual(GATE)
  })

  it('Animation : pendant que la liste des activités arrive, la porte, pas le coffre', () => {
    const w = track(mount(AnimationHomeView, {
      global: { plugins: [i18n()], provide: { animationTypesReady: ref(false) }, stubs: { RouterLink: true } },
    }))

    expect(shown(w)).toEqual(GATE)
  })

  it('témoin : prêtes, ces pages n\'ont plus ni porte ni coffre', () => {
    const economy = track(mount(EconomyHomeView, { global: { plugins: [i18n()], provide: { economyAccessReady: ref(true) }, stubs: { RouterLink: true } } }))
    const animation = track(mount(AnimationHomeView, { global: { plugins: [i18n()], provide: { animationTypesReady: ref(true) }, stubs: { RouterLink: true } } }))

    for (const w of [economy, animation]) {
      expect(w.find('[data-testid="chest-loader"]').exists()).toBe(false)
      expect(shown(w)).toMatchObject({ gate: false, chest: false })
    }
  })
})

describe('une page interne montre le coffre', () => {
  it('Livre des naissances (Économie) : pendant que le livre arrive, le coffre, pas la porte', async () => {
    const pinia = createTestingPinia({ createSpy: vi.fn, stubActions: false })
    useAuthStore(pinia).$patch({ user: { characters: [{ id: 7, pseudo: 'Intendant' }] }, token: 'jeton' })
    http.get.mockImplementation(() => never())
    const w = track(mount(EconomyBirths, { global: { plugins: [i18n(), pinia], stubs: { RouterLink: true } } }))
    await flushPromises()

    expect(http.get).toHaveBeenCalledWith('characters/7/livestock', expect.anything())
    expect(shown(w)).toEqual(CHEST)
  })

  it('Gestion des stocks (Économie) : pendant que l\'inventaire arrive, le coffre, pas la porte', async () => {
    setActivePinia(createPinia())
    useAuthStore().$patch({ user: { characters: [{ id: 7, pseudo: 'Artifice' }] }, token: 'jeton' })
    const ok = data => Promise.resolve({ data })
    http.get.mockImplementation((url) => {
      if (url.endsWith('inventory-scopes')) return ok({ success: true, personal: { id: 7, name: 'Artifice', can_write: true, can_read: true }, city: null, province: null })
      if (url.includes('inventory-settings/')) return ok({ settings: { data: {}, version: 1, scope: {} } })
      if (url.endsWith('inventory/personal')) return never()
      return ok({})
    })
    const w = track(mount(EconomyInventory, { global: { plugins: [i18n(), createTestRouter('/app/eco/inventaire')] } }))
    await flushPromises()

    expect(http.get).toHaveBeenCalledWith('characters/7/inventory/personal', expect.anything())
    expect(shown(w)).toEqual(CHEST)
  })
})
