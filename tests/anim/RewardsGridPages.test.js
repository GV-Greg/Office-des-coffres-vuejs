import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { reactive } from 'vue'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { push } from 'notivue'
import RewardsGridPage from '../../src/views/modules/animation/RewardsGridPage.vue'
import RewardsGridNewPage from '../../src/views/modules/animation/RewardsGridNewPage.vue'
import { http } from '../../src/api.js'

// Les deux pages d'une grille AVEC COMPTE : « Gérer une grille » (une seule, désignée par l'adresse) et « Créer une grille » (le formulaire
// seul). La liste, elle, est sur l'entrée : voir RewardsStartPanel.test.js. Aucune règle côté site : le serveur juge.

vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), post: vi.fn() } }))
const auth = reactive({ getToken: 'jeton', isLoggedIn: true, activeCharacter: null })
vi.mock('../../src/stores/authStore', () => ({ useAuthStore: () => auth }))
const route = reactive({ params: {} })
const router = { replace: vi.fn() }
vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => router,
  RouterLink: { props: ['to'], template: '<a :data-to="JSON.stringify(to)"><slot /></a>' },
}))

const localesDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src/locales')
const readLocale = lang => JSON.parse(fs.readFileSync(path.join(localesDir, `${lang}.json`), 'utf8'))
const fr = readLocale('fr')
const en = readLocale('en')

const grid = (over = {}) => ({ id: 4, slug: 'foire', name: 'Foire', status: 'incomplete', mode: 'private', width: 2, height: 2, lots: [], ...over })
const serverWith = grids => http.get.mockImplementation(async () => ({ data: { success: true, grids } }))
const refusal = { response: { status: 500, data: { messages: { fr: 'Panne.', en: 'Outage.' }, message: 'Panne.' } } }

const Card = { props: ['grid', 'gestures'], emits: ['update', 'removed'], template: '<div data-testid="card-stub"><slot name="back" />{{ grid.name }} {{ grid.status }}</div>' }
const Form = {
  props: ['mode', 'errors', 'submitting'],
  emits: ['confirm'],
  template: '<div data-testid="form-stub" :data-mode="mode"><button data-testid="stub-confirm" @click="$emit(\'confirm\', { slug: \'foire\' })">ok</button></div>',
}
const mountPage = async (component, locale = 'fr') => {
  const w = mount(component, {
    global: {
      plugins: [createI18n({ legacy: false, locale, messages: { fr, en } })],
      stubs: { 'v-icon': true, RewardsGridCard: Card, RewardsCreateForm: Form },
    },
  })
  await flushPromises()
  return w
}
const byId = (w, id) => w.find(`[data-testid="${id}"]`)

beforeEach(() => {
  vi.clearAllMocks()
  auth.activeCharacter = { id: 7, pseudo: 'Artifice' }
  route.params = { id: '4' }
  serverWith([])
})

describe('RewardsGridPage — gérer une grille', () => {
  it('montre la seule grille désignée par l\'adresse, et un « Retour » ardoise vers l\'entrée', async () => {
    serverWith([grid({ id: 9, name: 'Autre' }), grid()])
    const w = await mountPage(RewardsGridPage)

    expect(http.get).toHaveBeenCalledWith('characters/7/rewards-grids', { headers: { Authorization: 'Bearer jeton' } })
    expect(w.findAll('[data-testid="card-stub"]')).toHaveLength(1)
    expect(byId(w, 'card-stub').text()).toContain('Foire')
    expect(byId(w, 'grid-back').attributes('data-to')).toContain('animation-rewards')
    expect(byId(w, 'grid-back').classes()).toContain('odc--slate')
  })

  it('après « Clore », on reste sur la page, avec le nouvel état', async () => {
    serverWith([grid()])
    const w = await mountPage(RewardsGridPage)

    w.findComponent(Card).vm.$emit('update', grid({ status: 'closed' }))
    await flushPromises()

    expect(byId(w, 'card-stub').text()).toContain('closed')
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('après une suppression : retour à l\'entrée, sans garder la page dans l\'historique', async () => {
    serverWith([grid()])
    const w = await mountPage(RewardsGridPage)

    w.findComponent(Card).vm.$emit('removed', grid())

    expect(router.replace).toHaveBeenCalledWith({ name: 'animation-rewards' })
  })

  it('une grille qui n\'est pas à ce personnage : le dit, sous un titre', async () => {
    serverWith([grid({ id: 9 })])
    const w = await mountPage(RewardsGridPage)

    expect(byId(w, 'card-stub').exists()).toBe(false)
    expect(byId(w, 'grid-page-title').text()).toBe(fr.Animation.Grid.ManageTitle)
    expect(byId(w, 'grid-page-not-yours').text()).toContain('Artifice')
  })

  it('le compte relu (même personnage, nouvel objet) ne recharge pas la page', async () => {
    serverWith([grid()])
    await mountPage(RewardsGridPage)
    http.get.mockClear()

    auth.activeCharacter = { id: 7, pseudo: 'Artifice' }
    await flushPromises()

    expect(http.get).not.toHaveBeenCalled()
  })

  it('sans personnage actif : le dit, sans appeler l\'API', async () => {
    auth.activeCharacter = null
    const w = await mountPage(RewardsGridPage)

    expect(byId(w, 'grid-page-no-character').exists()).toBe(true)
    expect(http.get).not.toHaveBeenCalled()
  })

  it('une panne de lecture : le message du serveur, dans la langue', async () => {
    http.get.mockRejectedValue(refusal)
    const w = await mountPage(RewardsGridPage, 'en')

    expect(byId(w, 'grid-page-error').text()).toBe('Outage.')
    expect(byId(w, 'grid-back').exists()).toBe(true) // on peut toujours repartir
  })
})

describe('RewardsGridNewPage — créer une grille', () => {
  it('sans grille ouverte : le formulaire « avec un compte », sans phrase sur la précédente', async () => {
    serverWith([grid({ status: 'closed' })])
    const w = await mountPage(RewardsGridNewPage)

    expect(byId(w, 'grid-new-title').text()).toBe(fr.Animation.Grid.CreateTitle)
    expect(byId(w, 'form-stub').attributes('data-mode')).toBe('private')
    expect(byId(w, 'grid-new-already-open').exists()).toBe(false)
  })

  it('avec une grille ouverte : pas de formulaire, un renvoi vers elle', async () => {
    serverWith([grid()])
    const w = await mountPage(RewardsGridNewPage)

    expect(byId(w, 'form-stub').exists()).toBe(false)
    expect(byId(w, 'grid-new-already-open').text()).toContain('clôturez « Foire »')
    expect(byId(w, 'grid-new-open-link').attributes('data-to')).toBe(JSON.stringify({ name: 'animation-rewards-grid', params: { id: 4 } }))
  })

  it('crée, le dit, et ouvre la page de la nouvelle grille', async () => {
    http.post.mockResolvedValue({ data: { success: true, grid: grid({ id: 12 }) } })
    const w = await mountPage(RewardsGridNewPage)

    await byId(w, 'stub-confirm').trigger('click')
    await flushPromises()

    expect(http.post).toHaveBeenCalledWith('characters/7/rewards-grids', { slug: 'foire' }, { headers: { Authorization: 'Bearer jeton' } })
    expect(push.success).toHaveBeenCalledWith(fr.Animation.Grid.Created)
    expect(router.replace).toHaveBeenCalledWith({ name: 'animation-rewards-grid', params: { id: 12 } })
  })

  it('une panne de lecture : pas de formulaire', async () => {
    http.get.mockRejectedValue(refusal)
    const w = await mountPage(RewardsGridNewPage)

    expect(byId(w, 'grid-new-error').text()).toBe('Panne.')
    expect(byId(w, 'form-stub').exists()).toBe(false)
  })
})
