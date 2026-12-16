import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import { readLocale } from '../helpers/readLocale.js'
import MainSecurity from '../../src/views/modules/security/MainSecurity.vue'
import SecurityHomeView from '../../src/views/modules/security/SecurityHomeView.vue'
import { useAuthStore } from '../../src/stores/authStore'
import { http } from '../../src/api.js'

/*
  La page principale de la Sécurité suit les droits, comme le menu (Greg, 15/12/2026) : MainSecurity monté avec la VRAIE page à l'intérieur,
  la réponse de `characters/{id}/customs-access` simulée. Une case pour chaque page que le personnage peut ouvrir, pas une de plus.
*/
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn() } }))

const messages = { fr: readLocale('fr'), en: readLocale('en') }
const stub = { render: () => null }

let wrappers = []
let pending = []

async function mountSecurity({ loggedIn = true, access = null, hold = false } = {}) {
  setActivePinia(createPinia())
  if (loggedIn) useAuthStore().$patch({ user: { characters: [{ id: 7, pseudo: 'Artifice' }] }, token: 'jeton' })
  let release = null
  http.get.mockImplementation(() => {
    if (!hold) return Promise.resolve({ data: { success: true, access } })
    return new Promise((resolve) => { release = () => resolve({ data: { success: true, access } }) }).then((answer) => answer)
  })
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
  const wrapper = mount(MainSecurity, {
    global: { plugins: [createI18n({ legacy: false, locale: 'fr', messages }), router], stubs: { NavMenu: true } },
  })
  wrappers.push(wrapper)
  await flushPromises()
  if (release) pending.push(release)
  return { wrapper, release: () => release?.() }
}

const cards = w => w.findAll('article[data-testid^="card-"]').map(card => card.attributes('data-testid'))
const menuLinks = w => ['customs-link', 'customs-table-link'].filter(id => w.find(`[data-testid="${id}"]`).exists())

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

describe('page principale de la Sécurité : les cartes suivent les droits', () => {
  it('sans compte : la seule case du guet, et aucune requête', async () => {
    const { wrapper: w } = await mountSecurity({ loggedIn: false })

    expect(http.get).not.toHaveBeenCalled()
    expect(w.find('[data-testid="security-home-title"]').exists()).toBe(true)
    expect(cards(w)).toEqual(['card-guet'])
    expect(menuLinks(w)).toEqual([])
  })

  it('avec un compte mais sans rôle (`access` à null) : la seule case du guet', async () => {
    const { wrapper: w } = await mountSecurity({ access: null })

    expect(http.get).toHaveBeenCalledWith('characters/7/customs-access', expect.anything())
    expect(cards(w)).toEqual(['card-guet'])
    expect(menuLinks(w)).toEqual([])
  })

  it('un titre avec UNE ville lisible : le guet et le registre de douane, pas la table des douanes', async () => {
    const { wrapper: w } = await mountSecurity({ access: { province: { id: 3, name: 'Artois' }, readable_cities: [{ id: 1 }] } })

    expect(cards(w)).toEqual(['card-guet', 'card-customs'])
    expect(w.find('[data-testid="card-table"]').exists()).toBe(false)
    expect(menuLinks(w)).toEqual(['customs-link'])
  })

  it('un titre sans liste de villes lisibles : le guet et le registre de douane, pas la table', async () => {
    const { wrapper: w } = await mountSecurity({ access: { province: { id: 3, name: 'Artois' } } })

    expect(cards(w)).toEqual(['card-guet', 'card-customs'])
    expect(menuLinks(w)).toEqual(['customs-link'])
  })

  it.each([2, 3])('%i villes lisibles : les trois cases', async (count) => {
    const readable_cities = Array.from({ length: count }, (_, i) => ({ id: i + 1 }))
    const { wrapper: w } = await mountSecurity({ access: { province: { id: 3, name: 'Artois' }, readable_cities } })

    expect(cards(w)).toEqual(['card-guet', 'card-customs', 'card-table'])
    expect(menuLinks(w)).toEqual(['customs-link', 'customs-table-link'])
  })

  it('les cases attendent la réponse des droits : aucune case, puis celles du titre d\'un coup', async () => {
    const { wrapper: w, release } = await mountSecurity({ access: { province: { id: 3, name: 'Artois' }, readable_cities: [{ id: 1 }, { id: 2 }] }, hold: true })

    expect(http.get).toHaveBeenCalledTimes(1)
    expect(w.find('[data-testid="security-home-title"]').exists()).toBe(true)
    expect(cards(w)).toEqual([])

    release()
    await flushPromises()
    expect(cards(w)).toEqual(['card-guet', 'card-customs', 'card-table'])
  })
})
