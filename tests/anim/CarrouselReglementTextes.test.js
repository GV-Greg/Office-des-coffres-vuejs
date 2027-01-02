import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { reactive, ref } from 'vue'
import { readLocale } from '../helpers/readLocale.js'
import CarrouselEventNewPage from '../../src/views/modules/animation/CarrouselEventNewPage.vue'
import { http } from '../../src/api.js'

// Carrousel, lot C2 : les textes du règlement en clair de la course, au mot près, en français et en anglais.
// Les phrases attendues sont écrites en dur : elles ne sont jamais relues des fichiers de langue.

vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } }))
const auth = reactive({ getToken: 'jeton', isLoggedIn: true, activeCharacter: null })
vi.mock('../../src/stores/authStore', () => ({ useAuthStore: () => auth }))
const route = reactive({ params: {} })
vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => ({ replace: vi.fn(), resolve: vi.fn() }),
  RouterLink: { props: ['to'], template: '<a><slot /></a>' },
}))

const fr = readLocale('fr')
const en = readLocale('en')

const KINGDOM = { id: 1, name: 'Kingdom of France' }
const competition = (place = { kingdom: KINGDOM, province: null, city: null }) => ({
  id: 4, slug: 'joutes-de-mai', name: 'Joutes de mai', type: 'carrousel', status: 'open', organizer: 'Artifice',
  place, setting: null, created_at: '2026-12-10T11:00:00+00:00', closed_at: null,
})
const serverWith = (list = [competition()]) => http.get.mockImplementation(async url => (url === 'anim/carrousel-event-types'
  ? { data: { success: true, types: ['course'] } }
  : { data: { success: true, competitions: list } }))

let writeText
const mounted = []

const byId = (w, id) => w.find(`[data-testid="${id}"]`)
const click = async (w, id) => {
  await byId(w, id).trigger('click')
  await flushPromises()
}
const mountOptions = async (locale = 'fr') => {
  const w = mount(CarrouselEventNewPage, {
    global: {
      plugins: [createI18n({ legacy: false, locale, messages: { fr, en } })],
      provide: { animationTypes: ref(['carrousel']) },
      stubs: { 'v-icon': true, SelectorMenu: true },
    },
  })
  mounted.push(w)
  await flushPromises()
  await w.find('[data-testid="carrousel-type-course"] input').setValue(true)
  await flushPromises()
  await click(w, 'carrousel-type-confirm')
  return w
}
const set = async (w, key, value) => {
  const field = w.find(`#carrousel-opt-${key}`)
  expect(field.exists()).toBe(true)
  await field.setValue(value)
  await flushPromises()
  expect(field.element.value).toBe(value)
}
const openTheme = (w, theme) => click(w, `carrousel-theme-${theme}-toggle`)
const setCount = async (w, min, max) => {
  await w.find('[data-testid="carrousel-opt-count-min"]').setValue(min)
  await w.find('[data-testid="carrousel-opt-count-max"]').setValue(max)
  await flushPromises()
}
const rules = w => w.findAll('[data-testid="carrousel-rules"] li').map(li => li.text())
const rule = (w, id) => {
  const line = byId(w, `carrousel-rule-${id}`)
  return line.exists() ? line.text() : null
}
const copied = async (w) => {
  await click(w, 'carrousel-review')
  await click(w, 'carrousel-copy')
  // La copie attend le chargement des textes français : `flushPromises` ne suffit pas à la première.
  await vi.waitFor(() => expect(writeText).toHaveBeenCalled(), { timeout: 4000 })
  expect(writeText).toHaveBeenCalledTimes(1)
  return writeText.mock.calls[0][0]
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.isLoggedIn = true
  auth.activeCharacter = { id: 7, pseudo: 'Brunehaut', city_id: 3 }
  route.params = { id: '4' }
  serverWith()
  writeText = vi.fn().mockResolvedValue()
  vi.stubGlobal('navigator', { clipboard: { writeText } })
})
afterEach(() => {
  mounted.splice(0).forEach(w => w.unmount())
  vi.unstubAllGlobals()
})

const TEXTS = {
  fr: {
    start: [
      'Le parcours compte 30 cases.',
      'À chaque tour, chaque concurrent avance d\'un dé à 6 faces.',
      'Le nombre de concurrents sera connu à la clôture des inscriptions.',
      'Le départage en cas d\'égalité reste à choisir.',
    ],
    lastSquare: 'La course s\'arrête dès qu\'un concurrent atteint la dernière case.',
    overshoot: 'Dépasser la dernière case suffit.',
    oneByOne: 'Les concurrents jouent l\'un après l\'autre.',
    registration: 'L\'ordre de passage suit le numéro d\'inscription.',
    noColours: 'Aucune couleur n\'est demandée aux concurrents.',
    turns10: 'La course se joue en 10 tours. Le plus avancé gagne.',
    turns1: 'La course se joue en 1 tour. Le plus avancé gagne.',
    stay: 'Il faut tomber juste sur la dernière case : un concurrent qui la dépasserait reste sur place.',
    bounce: 'Il faut tomber juste sur la dernière case : un concurrent qui la dépasserait rebondit en arrière.',
    countRange: 'De 4 à 12 concurrents.',
    countMax: '12 concurrents au plus.',
    countMin: 'L\'épreuve se joue à partir de 4 concurrents.',
    drawn: 'L\'ordre de passage est tiré par le Carrousel à chaque tour.',
    die: 'En cas d\'égalité, un dé du Carrousel départage.',
    notSaved: 'Rien n\'est encore enregistré : l\'enregistrement arrive avec une prochaine mise à jour. Si vous quittez cette page, ces réglages seront perdus.',
    copy: 'Confier au scribe',
  },
  en: {
    start: [
      'The track has 30 squares.',
      'Each turn, every competitor advances by a 6-sided die.',
      'The number of competitors will be known when registration closes.',
      'The tie-break is still to be chosen.',
    ],
    lastSquare: 'The race stops as soon as a competitor reaches the last square.',
    overshoot: 'Going past the last square is enough.',
    oneByOne: 'Competitors play one after another.',
    registration: 'The turn order follows the registration number.',
    noColours: 'Competitors are not asked for colours.',
    turns10: 'The race lasts 10 turns. The furthest ahead wins.',
    turns1: 'The race lasts 1 turn. The furthest ahead wins.',
    stay: 'The last square must be reached exactly: a competitor who would go past it stays put.',
    bounce: 'The last square must be reached exactly: a competitor who would go past it bounces back.',
    countRange: 'From 4 to 12 competitors.',
    countMax: '12 competitors at most.',
    countMin: 'The event is held from 4 competitors.',
    drawn: 'The turn order is drawn by the Carousel each turn.',
    die: 'In case of a tie, a die rolled by the Carousel decides.',
    copy: 'Entrust to the scribe',
  },
}

describe.each(['fr', 'en'])('Règlement en clair de la course, au mot près (%s)', (locale) => {
  const T = TEXTS[locale]

  it('valeurs de départ : exactement quatre phrases, dans l\'ordre', async () => {
    const w = await mountOptions(locale)
    expect(rules(w)).toEqual(T.start)
  })

  it('dernière case, dépasser suffit', async () => {
    const w = await mountOptions(locale)
    expect(rule(w, 'finish')).toBeNull()
    expect(rule(w, 'arrival')).toBeNull()

    await set(w, 'finish', 'lastSquare')
    await set(w, 'arrival', 'overshoot')

    expect(rule(w, 'finish')).toBe(T.lastSquare)
    expect(rule(w, 'arrival')).toBe(T.overshoot)
  })

  it('l\'un après l\'autre, ordre d\'inscription, sans couleurs', async () => {
    const w = await mountOptions(locale)
    await openTheme(w, 'order')
    await set(w, 'resolution', 'oneByOne')
    await set(w, 'turnOrder', 'registration')
    await openTheme(w, 'entrants')
    await set(w, 'colours', 'none')

    expect(rule(w, 'resolution')).toBe(T.oneByOne)
    expect(rule(w, 'turnOrder')).toBe(T.registration)
    expect(rule(w, 'colours')).toBe(T.noColours)
  })

  it('course en tours : 10 tours, puis 1 tour au singulier', async () => {
    const w = await mountOptions(locale)
    await set(w, 'finish', 'turns')
    expect(rules(w)).toContain(T.turns10)

    await set(w, 'turns', '1')
    expect(rules(w)).toContain(T.turns1)
    expect(rules(w)).not.toContain(T.turns10)
  })

  it('arrivée au compte juste : reste sur place, ou rebondit', async () => {
    const w = await mountOptions(locale)
    await set(w, 'arrival', 'exact')

    await set(w, 'overshoot', 'stay')
    expect(rule(w, 'arrival')).toBe(T.stay)

    await set(w, 'overshoot', 'bounce')
    expect(rule(w, 'arrival')).toBe(T.bounce)
  })

  it.each([
    ['minimum et maximum', '4', '12', 'countRange'],
    ['maximum seul', '', '12', 'countMax'],
    ['minimum seul', '4', '', 'countMin'],
  ])('nombre de concurrents, %s', async (_, min, max, key) => {
    const w = await mountOptions(locale)
    await openTheme(w, 'entrants')
    await setCount(w, min, max)

    expect(rule(w, 'count')).toBe(T[key])
  })

  it('ordre tiré par le Carrousel et dé du Carrousel en cas d\'égalité', async () => {
    const w = await mountOptions(locale)
    await openTheme(w, 'order')
    await set(w, 'turnOrder', 'drawn')
    await set(w, 'tiebreak', 'die')

    expect(rule(w, 'turnOrder')).toBe(T.drawn)
    expect(rule(w, 'tiebreak')).toBe(T.die)
  })

  it('étape « Règlement » : le nom du bouton de copie', async () => {
    const w = await mountOptions(locale)
    expect(byId(w, 'carrousel-copy').exists()).toBe(false)
    await click(w, 'carrousel-review')

    expect(byId(w, 'carrousel-copy').text()).toBe(T.copy)
  })
})

// Le fichier de comportement ne donne que la version française de cette annonce.
describe('Étape « Règlement » : l\'annonce que rien n\'est enregistré', () => {
  it('en français, au mot près', async () => {
    const w = await mountOptions('fr')
    await click(w, 'carrousel-review')

    expect(byId(w, 'carrousel-review-step').findAll('span').map(s => s.text())).toContain(TEXTS.fr.notSaved)
  })
})

const FORUM = {
  fr: { place: '[size=12]Royaume de France · tenu par Brunehaut[/size]', event: '[size=14][b]Épreuve : Le grand galop - Règlement[/b][/size]', noName: '[size=14][b]Épreuve : Course - Règlement[/b][/size]',signature: 'Organisé avec l\'aide de l\'' },
  en: { place: '[size=12]Kingdom of France · hosted by Brunehaut[/size]', event: '[size=14][b]Event: Le grand galop - Rules[/b][/size]', noName: '[size=14][b]Event: Race - Rules[/b][/size]',signature: 'Organised with the help of the ' },
}
const START_EN = { length: 'The track has 30 squares.', die: 'Each turn, every competitor advances by a 6-sided die.', count: 'The number of competitors will be known when registration closes.' }
const START_FR = { length: 'Le parcours compte 30 cases.', die: 'À chaque tour, chaque concurrent avance d\'un dé à 6 faces.', count: 'Le nombre de concurrents sera connu à la clôture des inscriptions.' }

describe.each(['fr', 'en'])('Message copié pour le forum, interface « %s » : dans sa langue', (locale) => {
  it('commence par le titre, le lieu, l\'hôte, l\'épreuve et la liste ; finit par la signature, sans lien de compétition', async () => {
    const w = await mountOptions(locale)
    await w.find('#carrousel-event-name').setValue('Le grand galop')
    await set(w, 'finish', 'lastSquare')
    await set(w, 'arrival', 'overshoot')
    await set(w, 'tiebreak', 'die')
    // Témoin : la page, elle, suit bien la langue de l'interface.
    expect(rule(w, 'finish')).toBe(TEXTS[locale].lastSquare)

    const message = await copied(w)
    const start = [
      '[color=darkcyan][size=18][b]Joutes de mai[/b][/size][/color]',
      FORUM[locale].place,
      '',
      FORUM[locale].event,
      '[list]',
      `[*] ${(locale === 'en' ? START_EN : START_FR).length}`,
      `[*] ${(locale === 'en' ? START_EN : START_FR).die}`,
      `[*] ${TEXTS[locale].lastSquare}`,
      `[*] ${TEXTS[locale].overshoot}`,
      `[*] ${(locale === 'en' ? START_EN : START_FR).count}`,
      `[*] ${TEXTS[locale].die}`,
      '[/list]',
    ]
    const lines = message.split('\n')
    expect(lines.slice(0, start.length)).toEqual(start)
    expect(message).not.toContain('/public/')
    expect(lines.at(-1)).toContain(FORUM[locale].signature)
    expect(lines.at(-1)).toMatch(/Office des Coffres\[\/color\]\[\/b\]\[\/url\]\[\/i\]\[\/size\]$/)
  })

  it.each([['vide', ''], ['fait d\'espaces', '   ']])('nom d\'épreuve %s : « Course »', async (_, name) => {
    const w = await mountOptions(locale)
    await w.find('#carrousel-event-name').setValue(name)

    const lines = (await copied(w)).split('\n')
    expect(lines[3]).toBe(FORUM[locale].noName)
  })
})

describe('Message copié : le lieu le plus précis', () => {
  const province = { id: 2, name: 'Champagne' }
  const city = { id: 3, name: 'Troyes' }

  it.each([
    ['la ville', 'fr', { kingdom: KINGDOM, province, city }, 'Ville de Troyes · tenu par Brunehaut'],
    ['le comté sans ville', 'fr', { kingdom: KINGDOM, province, city: null }, 'Comté de Champagne · tenu par Brunehaut'],
    ['le royaume seul', 'fr', { kingdom: KINGDOM, province: null, city: null }, 'Royaume de France · tenu par Brunehaut'],
    ['la ville, en anglais', 'en', { kingdom: KINGDOM, province, city }, 'City of Troyes · hosted by Brunehaut'],
    ['le comté sans ville, en anglais', 'en', { kingdom: KINGDOM, province, city: null }, 'County of Champagne · hosted by Brunehaut'],
  ])('%s', async (_, locale, place, expected) => {
    serverWith([competition(place)])
    const w = await mountOptions(locale)

    const lines = (await copied(w)).split('\n')
    expect(lines[1]).toBe(`[size=12]${expected}[/size]`)
  })
})
