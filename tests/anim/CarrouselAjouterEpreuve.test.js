import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { reactive, ref } from 'vue'
import { readLocale } from '../helpers/readLocale.js'
import CarrouselCompetitionPage from '../../src/views/modules/animation/CarrouselCompetitionPage.vue'
import CarrouselEventNewPage from '../../src/views/modules/animation/CarrouselEventNewPage.vue'
import { http } from '../../src/api.js'
import { push } from 'notivue'

// Carrousel, lot C1 : « Ajouter une épreuve ». Les types ouverts viennent du serveur ; rien n'est encore enregistré.

vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } }))
const auth = reactive({ getToken: 'jeton', isLoggedIn: true, activeCharacter: null })
vi.mock('../../src/stores/authStore', () => ({ useAuthStore: () => auth }))
const route = reactive({ params: {} })
const router = { replace: vi.fn(), resolve: vi.fn(to => ({ href: `/public/activite/carrousel/${to.params.slug}` })) }
vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => router,
  RouterLink: { props: ['to'], template: '<a :data-to="JSON.stringify(to)"><slot /></a>' },
}))

const fr = readLocale('fr')
const en = readLocale('en')
const bearer = { headers: { Authorization: 'Bearer jeton' } }
const ALL = ['course', 'duel', 'prouesse', 'melee']

const competition = (over = {}) => ({
  id: 4, slug: 'joutes-de-mai', name: 'Joutes de mai', type: 'carrousel', status: 'open', organizer: 'Artifice',
  place: { kingdom: { id: 1, name: 'Kingdom of France' }, province: null, city: null },
  setting: null, created_at: '2026-12-10T11:00:00+00:00', closed_at: null, ...over,
})
const closed = () => competition({ status: 'closed', closed_at: '2026-12-12T11:00:00+00:00' })
const serverWith = ({ competitions = [competition()], types = ALL } = {}) => http.get.mockImplementation(async (url) => {
  if (url === 'anim/carrousel-event-types') return { data: { success: true, types } }
  return { data: { success: true, competitions } }
})

const mounted = []
const mountPage = async (component) => {
  const w = mount(component, {
    global: {
      plugins: [createI18n({ legacy: false, locale: 'fr', messages: { fr, en } })],
      provide: { animationTypes: ref(['carrousel']) },
      stubs: { 'v-icon': true, CarrouselCompetitionForm: true, SelectorMenu: true },
    },
  })
  mounted.push(w)
  await flushPromises()
  return w
}
const byId = (w, id) => w.find(`[data-testid="${id}"]`)
const radios = w => w.findAll('input[name="carrousel-event-type"]')
const radio = (w, key) => w.find(`[data-testid="carrousel-type-${key}"] input`)
const choose = async (w, key) => {
  await radio(w, key).setValue(true)
  await flushPromises()
}
const confirm = async (w) => {
  await byId(w, 'carrousel-type-confirm').trigger('click')
  await flushPromises()
}

afterEach(() => { mounted.splice(0).forEach(w => w.unmount()) })
beforeEach(() => {
  vi.clearAllMocks()
  auth.isLoggedIn = true
  auth.activeCharacter = { id: 7, pseudo: 'Artifice', city_id: 3 }
  route.params = { id: '4' }
  serverWith()
})

describe('Page de la compétition : le bouton « Ajouter une épreuve »', () => {
  it('compétition ouverte et un seul type ouvert : le bouton mène à la page d\'ajout, les types lus avec le jeton', async () => {
    serverWith({ types: ['duel'] })
    const w = await mountPage(CarrouselCompetitionPage)

    expect(http.get).toHaveBeenCalledWith('anim/carrousel-event-types', bearer)
    expect(byId(w, 'carrousel-add-event').exists()).toBe(true)
    expect(JSON.parse(byId(w, 'carrousel-add-event').attributes('data-to'))).toEqual({ name: 'animation-carrousel-event-new', params: { id: 4 } })
  })

  it('compétition ouverte sans type ouvert : pas de bouton', async () => {
    serverWith({ types: [] })
    const w = await mountPage(CarrouselCompetitionPage)

    expect(http.get).toHaveBeenCalledWith('anim/carrousel-event-types', bearer)
    expect(byId(w, 'carrousel-events').exists()).toBe(true)
    expect(byId(w, 'carrousel-add-event').exists()).toBe(false)
  })

  it('compétition close avec des types ouverts : pas de bouton', async () => {
    serverWith({ competitions: [closed()] })
    const w = await mountPage(CarrouselCompetitionPage)

    expect(byId(w, 'carrousel-events').exists()).toBe(true)
    expect(byId(w, 'carrousel-add-event').exists()).toBe(false)
  })
})

describe('Page « Ajouter une épreuve » : les cartes et les refus', () => {
  it.each([[['duel']], [['course', 'melee']], [ALL]])('une carte par type rendu par le serveur, et eux seuls : %j', async (types) => {
    serverWith({ types })
    const w = await mountPage(CarrouselEventNewPage)

    expect(http.get).toHaveBeenCalledWith('anim/carrousel-event-types', bearer)
    expect(radios(w).map(r => r.element.value)).toEqual(types)
    ALL.forEach(key => expect(byId(w, `carrousel-type-${key}`).exists()).toBe(types.includes(key)))
  })

  it.each([
    ['sans type ouvert', { types: [] }, 'carrousel-event-none'],
    ['compétition close', { competitions: [closed()] }, 'carrousel-event-closed'],
    ['compétition d\'un autre', { competitions: [competition({ id: 9 })] }, 'carrousel-event-not-yours'],
  ])('%s : le dit, sans carte', async (_, server, message) => {
    serverWith(server)
    const w = await mountPage(CarrouselEventNewPage)

    expect(byId(w, message).exists()).toBe(true)
    expect(radios(w)).toHaveLength(0)
    ALL.forEach(key => expect(byId(w, `carrousel-type-${key}`).exists()).toBe(false))
    expect(byId(w, 'carrousel-type-confirm').exists()).toBe(false)
    const others = ['carrousel-event-none', 'carrousel-event-closed', 'carrousel-event-not-yours'].filter(id => id !== message)
    others.forEach(id => expect(byId(w, id).exists()).toBe(false))
  })
})

describe('Page « Ajouter une épreuve » : le choix et les étapes', () => {
  it('avant un choix ni fiche ni « Confirmer » ; après, la fiche du type choisi et le bouton', async () => {
    const w = await mountPage(CarrouselEventNewPage)

    expect(radios(w)).toHaveLength(4)
    expect(byId(w, 'carrousel-type-sheet').exists()).toBe(false)
    expect(byId(w, 'carrousel-type-confirm').exists()).toBe(false)

    await choose(w, 'duel')
    expect(byId(w, 'carrousel-type-sheet').find('h2').text()).toBe(fr.Carrousel.Event.Types.duel.Name)
    expect(byId(w, 'carrousel-type-confirm').exists()).toBe(true)

    await choose(w, 'melee')
    expect(w.findAll('[data-testid="carrousel-type-sheet"]')).toHaveLength(1)
    expect(byId(w, 'carrousel-type-sheet').find('h2').text()).toBe(fr.Carrousel.Event.Types.melee.Name)
  })

  it('« Confirmer » ouvre les options sans les cartes ; l\'étape « Type » de la frise y revient, le choix gardé', async () => {
    const w = await mountPage(CarrouselEventNewPage)
    const typeStep = () => byId(w, 'carrousel-step-Type').find('button')

    await choose(w, 'prouesse')
    // Le choix ne suffit pas : l'étape ne change qu'à la confirmation, et l'étape en cours ne se clique pas.
    expect(byId(w, 'carrousel-options').exists()).toBe(false)
    expect(typeStep().exists()).toBe(false)

    await confirm(w)
    expect(byId(w, 'carrousel-options').exists()).toBe(true)
    expect(radios(w)).toHaveLength(0)
    expect(typeStep().exists()).toBe(true)

    await typeStep().trigger('click')
    await flushPromises()
    expect(byId(w, 'carrousel-options').exists()).toBe(false)
    expect(radios(w)).toHaveLength(4)
    expect(radios(w).filter(r => r.element.checked).map(r => r.element.value)).toEqual(['prouesse'])
    expect(byId(w, 'carrousel-type-sheet').find('h2').text()).toBe(fr.Carrousel.Event.Types.prouesse.Name)
    expect(byId(w, 'carrousel-type-confirm').exists()).toBe(true)
  })

  it('course : options, relecture, réglage manquant qui ramène au champ, copie ; les réglages sont gardés', async () => {
    const writeText = vi.fn().mockResolvedValue()
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const w = await mountPage(CarrouselEventNewPage)

    await choose(w, 'course')
    await confirm(w)
    expect(byId(w, 'carrousel-rules-panel').exists()).toBe(true)
    await w.find('#carrousel-opt-length').setValue('40')
    await byId(w, 'carrousel-review').trigger('click')
    await flushPromises()

    expect(byId(w, 'carrousel-review-step').exists()).toBe(true)
    expect(byId(w, 'carrousel-rule-length').text()).toContain('40')
    expect(byId(w, 'carrousel-missing-tiebreak').exists()).toBe(true)

    await byId(w, 'carrousel-copy').trigger('click')
    // Les textes français se chargent avant la copie : on attend l'écriture elle-même.
    await vi.waitFor(() => expect(writeText).toHaveBeenCalled())
    await flushPromises()
    // Le message du forum : chaque phrase à l'écran y est une ligne de la liste.
    const copied = writeText.mock.calls[0][0].split('\n')
    expect(copied.filter(line => line.startsWith('[*] '))).toEqual(w.findAll('[data-testid="carrousel-rules"] li').map(li => `[*] ${li.text()}`))
    expect(copied).toContain(`[size=14][b]Épreuve : ${fr.Carrousel.Event.Types.course.Name} - Règlement[/b][/size]`)
    expect(push.success).toHaveBeenCalledWith(fr.Carrousel.Options.Copied)
    expect(byId(w, 'carrousel-copy-status').text()).toBe('')

    await byId(w, 'carrousel-missing-tiebreak').trigger('click')
    await flushPromises()
    expect(byId(w, 'carrousel-options').exists()).toBe(true)
    expect(w.find('#carrousel-opt-length').element.value).toBe('40')
    vi.unstubAllGlobals()
  })

  it('un type sans réglages garde l\'annonce, sans règlement', async () => {
    const w = await mountPage(CarrouselEventNewPage)
    await choose(w, 'duel')
    await confirm(w)

    expect(byId(w, 'carrousel-options').text()).toContain(fr.Carrousel.Event.SettingsSoon)
    expect(byId(w, 'carrousel-rules-panel').exists()).toBe(false)
    expect(byId(w, 'carrousel-review').exists()).toBe(false)
  })

  it('tout le parcours n\'écrit rien au serveur', async () => {
    const w = await mountPage(CarrouselEventNewPage)

    await choose(w, 'course')
    await confirm(w)
    expect(byId(w, 'carrousel-options').exists()).toBe(true)
    await byId(w, 'carrousel-step-Type').find('button').trigger('click')
    await choose(w, 'duel')
    await confirm(w)
    expect(byId(w, 'carrousel-options').exists()).toBe(true)

    expect(http.post).not.toHaveBeenCalled()
    expect(http.patch).not.toHaveBeenCalled()
    expect(http.delete).not.toHaveBeenCalled()
  })
})
