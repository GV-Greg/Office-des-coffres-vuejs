import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia, setActivePinia } from 'pinia'
import { reactive } from 'vue'
import MainEconomy from '../../src/views/modules/economy/MainEconomy.vue'
import { http } from '../../src/api.js'
import { readLocale } from '../helpers/readLocale.js'

/*
  Le menu de l'Économie arrive en une fois (Greg, 15/12/2026) : avec un compte, il attend les DEUX réponses (`mine-registry` et
  `inventory-scopes`). Tant qu'il en manque une, aucun lien de page, le cadenas tient la place ; un échec compte comme une fin.
*/
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn() } }))
vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
const auth = reactive({ isLoggedIn: true, activeCharacter: { id: 7, pseudo: 'Artifice' }, getToken: 'jeton' })
vi.mock('../../src/stores/authStore', () => ({ useAuthStore: () => auth }))

const messages = { fr: readLocale('fr'), en: readLocale('en') }

const REGISTRY_READ = { data: { success: true, read: { id: 1, name: 'Artois' }, write: null, prices: { write: null, read: null } } }
const REGISTRY_NONE = { data: { success: true, read: null, write: null, prices: { write: null, read: null } } }
const SCOPES_CITY = { data: { success: true, personal: { id: 7, can_write: true }, city: { id: 1, name: 'Arras', can_write: true, can_read: true }, province: null } }
const SCOPES_NONE = { data: { success: true, personal: { id: 7, can_write: true }, city: null, province: null } }

const LINKS = ['balance-link', 'births-link', 'registry-link', 'stock-registry-link']
const GROUPS = ['menu-group-mines', 'menu-group-inventories', 'menu-group-finances']

let pending
let wrappers

function deferred() {
  const d = {}
  d.promise = new Promise((resolve, reject) => { d.resolve = resolve; d.reject = reject })
  d.settled = false
  pending.push(d)
  return d
}

async function mountMenu({ registry = deferred(), scopes = deferred() } = {}) {
  setActivePinia(createPinia())
  http.get.mockImplementation((url) => {
    if (url === 'characters/7/mine-registry') return registry.promise
    if (url === 'characters/7/inventory-scopes') return scopes.promise
    return Promise.resolve({ data: { success: true } })
  })
  const wrapper = mount(MainEconomy, {
    global: {
      plugins: [createI18n({ legacy: false, locale: 'fr', messages })],
      stubs: { NavMenu: true, RouterView: true, RouterLink: { template: '<a><slot /></a>' } },
    },
  })
  wrappers.push(wrapper)
  await flushPromises()
  return { wrapper, registry, scopes }
}

const loader = w => w.find('[data-testid="module-menu-loader"]')
const present = (w, ids) => ids.filter(id => w.find(`[data-testid="${id}"]`).exists())

beforeEach(() => {
  vi.clearAllMocks()
  auth.isLoggedIn = true
  pending = []
  wrappers = []
})

// Aucune requête ne reste en vol d'un test à l'autre (les demandes simultanées partagent une requête par clé).
afterEach(async () => {
  wrappers.forEach(w => w.unmount())
  pending.forEach(d => d.resolve({ data: { success: true } }))
  await flushPromises()
})

describe('le menu de l\'Économie attend ses deux réponses', () => {
  it('sans aucune réponse : le cadenas, le titre, et pas un lien de page', async () => {
    const { wrapper: w } = await mountMenu()

    expect(http.get).toHaveBeenCalledWith('characters/7/mine-registry', expect.anything())
    expect(http.get).toHaveBeenCalledWith('characters/7/inventory-scopes', expect.anything())
    expect(loader(w).exists()).toBe(true)
    expect(present(w, [...LINKS, ...GROUPS])).toEqual([])
    expect(w.findAll('a').map(a => a.text())).toEqual(['Coffres Économie'])
  })

  it('le registre des mines répond, pas les niveaux : toujours le cadenas, puis tous les liens d\'un coup', async () => {
    const { wrapper: w, registry, scopes } = await mountMenu()

    registry.resolve(REGISTRY_READ)
    await flushPromises()
    expect(loader(w).exists()).toBe(true)
    expect(present(w, [...LINKS, ...GROUPS])).toEqual([])

    scopes.resolve(SCOPES_CITY)
    await flushPromises()
    expect(loader(w).exists()).toBe(false)
    expect(present(w, LINKS)).toEqual(LINKS)
    expect(present(w, GROUPS)).toEqual(GROUPS)
  })

  it('les niveaux répondent, pas le registre des mines : toujours le cadenas, puis tous les liens d\'un coup', async () => {
    const { wrapper: w, registry, scopes } = await mountMenu()

    scopes.resolve(SCOPES_CITY)
    await flushPromises()
    expect(loader(w).exists()).toBe(true)
    expect(present(w, [...LINKS, ...GROUPS])).toEqual([])

    registry.resolve(REGISTRY_READ)
    await flushPromises()
    expect(loader(w).exists()).toBe(false)
    expect(present(w, LINKS)).toEqual(LINKS)
  })

  it('un échec des niveaux compte comme une fin : le menu s\'affiche avec les liens ouverts à tous', async () => {
    const { wrapper: w, registry, scopes } = await mountMenu()

    registry.resolve(REGISTRY_NONE)
    await flushPromises()
    expect(loader(w).exists()).toBe(true) // les niveaux manquent encore

    scopes.reject(new Error('panne'))
    await flushPromises()
    expect(loader(w).exists()).toBe(false)
    expect(present(w, ['balance-link', 'births-link'])).toEqual(['balance-link', 'births-link'])
    expect(present(w, GROUPS)).toEqual(GROUPS)
    expect(present(w, ['registry-link', 'stock-registry-link'])).toEqual([])
  })

  it('un échec des niveaux avant la réponse du registre : le cadenas tient jusqu\'à la dernière réponse', async () => {
    const { wrapper: w, registry, scopes } = await mountMenu()

    scopes.reject(new Error('panne'))
    await flushPromises()
    expect(loader(w).exists()).toBe(true)
    expect(present(w, ['balance-link', 'births-link'])).toEqual([])

    registry.resolve(REGISTRY_READ)
    await flushPromises()
    expect(loader(w).exists()).toBe(false)
    expect(present(w, ['balance-link', 'births-link', 'registry-link'])).toEqual(['balance-link', 'births-link', 'registry-link'])
    expect(present(w, ['stock-registry-link'])).toEqual([])
  })

  it('un échec du registre des mines compte aussi comme une fin', async () => {
    const { wrapper: w, registry, scopes } = await mountMenu()

    scopes.resolve(SCOPES_CITY)
    await flushPromises()
    expect(loader(w).exists()).toBe(true)

    registry.reject(new Error('panne'))
    await flushPromises()
    expect(loader(w).exists()).toBe(false)
    expect(present(w, ['balance-link', 'births-link', 'stock-registry-link'])).toEqual(['balance-link', 'births-link', 'stock-registry-link'])
    expect(present(w, ['registry-link'])).toEqual([])
  })

  it('sans droit particulier : les deux réponses venues, seuls les liens ouverts à tous', async () => {
    const { wrapper: w, registry, scopes } = await mountMenu()
    registry.resolve(REGISTRY_NONE)
    scopes.resolve(SCOPES_NONE)
    await flushPromises()

    expect(loader(w).exists()).toBe(false)
    expect(present(w, LINKS)).toEqual(['balance-link', 'births-link'])
  })

  it('sans compte : rien à attendre, le menu est là tout de suite et aucune requête ne part', async () => {
    auth.isLoggedIn = false
    const { wrapper: w } = await mountMenu()

    expect(http.get).not.toHaveBeenCalled()
    expect(loader(w).exists()).toBe(false)
    expect(present(w, ['balance-link', 'births-link'])).toEqual(['balance-link', 'births-link'])
  })
})
