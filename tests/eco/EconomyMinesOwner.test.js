import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia, setActivePinia } from 'pinia'
import EconomyMines from '../../src/views/modules/economy/EconomyMines.vue'
import { useCookieStore } from '../../src/stores/cookieStore'
import { useAuthStore } from '../../src/stores/authStore'
import { http } from '../../src/api.js'

/*
  Le Bilan des mines repart quand le personnage change (14/12/2026) : les derniers prix et le taux gardés sont rangés par personnage ; passer de A à B
  SANS remonter la page affiche ce que garde B, à défaut les valeurs par défaut. Compte à deux personnages, « Préférences » acceptées.
*/
vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../src/api.js', () => ({
  http: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), interceptors: { response: { use: vi.fn() } } },
}))

const ok = (data) => Promise.resolve({ data })
const ACCOUNT = {
  id: 1,
  email: 'un@exemple.fr',
  characters: [{ id: 11, pseudo: 'Artifice', city_id: null }, { id: 12, pseudo: 'Second', city_id: null }],
}

// Lundi 03/08/2026 : la page s'ouvre sur la semaine achevée du 27/07 au 02/08.
const MONDAY = '2026-07-27'
const DEFAULTS = { PIERRE: '14.5', FER: '19.5', ARGILE: '4.5', SEL: '4.5', rate: '0.7' }

const settingsOf = (prices, rate) => JSON.stringify({ prices, rate })
const A_SETTINGS = settingsOf({ PIERRE: 20, FER: 25, ARGILE: 6, SEL: 7 }, 0.9)
const B_SETTINGS = settingsOf({ PIERRE: 30, FER: 35, ARGILE: 8, SEL: 9 }, 1.1)

const shown = (w) => ({
  PIERRE: w.find('#price-PIERRE').element.value,
  FER: w.find('#price-FER').element.value,
  ARGILE: w.find('#price-ARGILE').element.value,
  SEL: w.find('#price-SEL').element.value,
  rate: w.find('#mines-rate').element.value,
})
const A_SHOWN = { PIERRE: '20', FER: '25', ARGILE: '6', SEL: '7', rate: '0.9' }
const B_SHOWN = { PIERRE: '30', FER: '35', ARGILE: '8', SEL: '9', rate: '1.1' }

let pinia
let cookies
let auth

function keepFor(characterId, entries, thenActive) {
  auth.setActiveCharacter(characterId)
  for (const [key, val] of Object.entries(entries)) cookies.setComfortData(key, val)
  auth.setActiveCharacter(thenActive)
}

async function mountMines() {
  const wrapper = mount(EconomyMines, {
    global: {
      plugins: [pinia, createI18n({ legacy: false, locale: 'fr', messages: { fr: {}, en: {} }, missingWarn: false, fallbackWarn: false })],
      stubs: { 'v-icon': true, RouterLink: true },
    },
  })
  await flushPromises()
  return wrapper
}

async function switchTo(characterId) {
  auth.setActiveCharacter(characterId)
  await flushPromises()
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-08-03T12:00:00Z'))
  // Aucun titre aux mines : le formulaire de saisie des prix est celui qui s'affiche.
  http.get.mockImplementation(() => ok({ write: null, read: null, prices: null }))

  pinia = createPinia()
  setActivePinia(pinia)
  cookies = useCookieStore()
  cookies.initializeCookies()
  auth = useAuthStore()
  cookies.acceptPreferences()
  auth.setToken('jeton')
  auth.setUser(JSON.parse(JSON.stringify(ACCOUNT)))
})

afterEach(() => {
  vi.useRealTimers()
})

describe('Règle 11 — le Bilan des mines repart quand le personnage change', () => {
  it('les derniers prix et le taux gardés par A s\'affichent pour A ; passé à B, ce sont les valeurs par défaut', async () => {
    keepFor(11, { economy_mines_settings: A_SETTINGS }, 11)
    const w = await mountMines()
    expect(shown(w)).toEqual(A_SHOWN) // témoin : A retrouve bien ses valeurs

    await switchTo(12)
    expect(auth.activeCharacter.id).toBe(12) // le changement a bien eu lieu
    expect(shown(w)).toEqual(DEFAULTS)

    await switchTo(11)
    expect(shown(w)).toEqual(A_SHOWN)
  })

  it('si B a ses propres valeurs gardées, ce sont les siennes', async () => {
    keepFor(11, { economy_mines_settings: A_SETTINGS }, 11)
    keepFor(12, { economy_mines_settings: B_SETTINGS }, 11)
    const w = await mountMines()
    expect(shown(w)).toEqual(A_SHOWN)

    await switchTo(12)
    expect(shown(w)).toEqual(B_SHOWN)

    await switchTo(11)
    expect(shown(w)).toEqual(A_SHOWN)
  })

  it('une valeur modifiée à la main par A et non gardée ne suit pas B', async () => {
    keepFor(11, { economy_mines_settings: A_SETTINGS }, 11)
    const w = await mountMines()
    await w.find('#mines-rate').setValue('2.5')
    expect(shown(w).rate).toBe('2.5') // témoin : la saisie est à l'écran

    await switchTo(12)
    expect(shown(w)).toEqual(DEFAULTS)

    await switchTo(11)
    expect(shown(w)).toEqual(A_SHOWN) // revenu sur A : ce qui est gardé, pas la saisie perdue
  })

  it('la semaine gardée par A n\'est pas rouverte pour B (ni sa mention « mémorisé »), et A la retrouve', async () => {
    const week = JSON.stringify({ mines: [], prices: { PIERRE: 21, FER: 26, ARGILE: 5, SEL: 5.5 }, rate: 0.8 })
    keepFor(11, { [`economy_mines_data_${MONDAY}`]: week, economy_mines_settings: A_SETTINGS }, 11)
    const w = await mountMines()
    expect(shown(w)).toEqual({ PIERRE: '21', FER: '26', ARGILE: '5', SEL: '5.5', rate: '0.8' })
    expect(w.text()).toContain('EconomyMines.PastePrefilled')

    await switchTo(12)
    expect(shown(w)).toEqual(DEFAULTS)
    expect(w.text()).not.toContain('EconomyMines.PastePrefilled')

    await switchTo(11)
    expect(shown(w)).toEqual({ PIERRE: '21', FER: '26', ARGILE: '5', SEL: '5.5', rate: '0.8' })
    expect(w.text()).toContain('EconomyMines.PastePrefilled')
  })

  it('le texte collé par A n\'est pas conservé à l\'écran pour B', async () => {
    const w = await mountMines()
    await w.find('textarea').setValue('COLLAGE-TAPE-PAR-A')
    expect(w.find('textarea').element.value).toBe('COLLAGE-TAPE-PAR-A') // témoin

    await switchTo(12)

    expect(w.find('textarea').element.value).toBe('')
  })
})
