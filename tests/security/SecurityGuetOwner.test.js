import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia, setActivePinia } from 'pinia'
import SecurityGuet from '../../src/views/modules/security/SecurityGuet.vue'
import { useCookieStore } from '../../src/stores/cookieStore'
import { useAuthStore } from '../../src/stores/authStore'
import { http } from '../../src/api.js'

/*
  Le Relevé de guet repart quand le personnage change (14/12/2026) : les saisies gardées sont rangées par personnage ; passer de A à B SANS remonter
  la page vide les cases, efface ce que A avait tapé sans le garder, et reprend ce que garde B. Préférences acceptées, compte à deux personnages.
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
// Le jour du jeu de ce test : 14/12/2026 à 13 h à Paris (la bascule est à 4 h), sa veille le 13.
const TODAY = '2026-12-14'
const YESTERDAY = '2026-12-13'

const i18n = () => createI18n({ legacy: false, locale: 'fr', messages: { fr: {}, en: {} }, missingWarn: false, fallbackWarn: false })
const find = (w, id) => w.find(`[data-testid="${id}"]`)
const value = (w, id) => find(w, id).element.value

let pinia
let cookies
let auth

/** Écrit, pour le personnage `characterId`, ce que le Relevé garde ; revient ensuite sur `thenActive`. */
function keepFor(characterId, entries, thenActive) {
  auth.setActiveCharacter(characterId)
  for (const [key, val] of Object.entries(entries)) cookies.setComfortData(key, val)
  auth.setActiveCharacter(thenActive)
}

async function mountGuet() {
  const wrapper = mount(SecurityGuet, {
    global: { plugins: [pinia, i18n()], stubs: { 'v-icon': true } },
    attachTo: document.body,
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
  document.body.innerHTML = ''
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-14T12:00:00Z'))
  http.get.mockImplementation(() => ok({ success: true, access: null }))
  http.post.mockImplementation(() => ok({ success: true }))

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

describe('Règle 10 — le Relevé de guet repart quand le personnage change', () => {
  it('la liste du jour gardée par A est dans la case ; passé à B, la case est vide ; revenu sur A, elle revient', async () => {
    keepFor(11, { guet_lists: { [TODAY]: 'LISTE-DU-JOUR-DE-A' } }, 11)
    const w = await mountGuet()
    expect(value(w, 'paste-today')).toBe('LISTE-DU-JOUR-DE-A') // témoin : A retrouve bien sa liste

    await switchTo(12)
    expect(auth.activeCharacter.id).toBe(12) // le changement a bien eu lieu
    expect(value(w, 'paste-today')).toBe('')

    await switchTo(11)
    expect(value(w, 'paste-today')).toBe('LISTE-DU-JOUR-DE-A')
  })

  it('si B a sa propre liste gardée, c\'est elle qui est dans la case', async () => {
    keepFor(11, { guet_lists: { [TODAY]: 'LISTE-DU-JOUR-DE-A' } }, 11)
    keepFor(12, { guet_lists: { [TODAY]: 'LISTE-DU-JOUR-DE-B' } }, 11)
    const w = await mountGuet()
    expect(value(w, 'paste-today')).toBe('LISTE-DU-JOUR-DE-A')

    await switchTo(12)
    expect(value(w, 'paste-today')).toBe('LISTE-DU-JOUR-DE-B')
    expect(w.html()).not.toContain('LISTE-DU-JOUR-DE-A')

    await switchTo(11)
    expect(value(w, 'paste-today')).toBe('LISTE-DU-JOUR-DE-A')
  })

  it('la liste d\'hier, les visions du jour et les armées gardées de A ne suivent pas non plus', async () => {
    keepFor(11, {
      guet_lists: { [YESTERDAY]: 'LISTE-D-HIER-DE-A' },
      guet_last_visions: { day: TODAY, text: 'VISIONS-DE-A' },
      guet_last_armies_groups: { day: TODAY, text: 'ARMEES-DE-A' },
    }, 11)
    const w = await mountGuet()
    expect(value(w, 'paste-yesterday')).toBe('LISTE-D-HIER-DE-A')
    expect(value(w, 'paste-visions')).toBe('VISIONS-DE-A')
    expect(value(w, 'paste-armies-groups')).toBe('ARMEES-DE-A')

    await switchTo(12)
    expect(value(w, 'paste-yesterday')).toBe('')
    expect(value(w, 'paste-visions')).toBe('')
    expect(value(w, 'paste-armies-groups')).toBe('')

    await switchTo(11)
    expect(value(w, 'paste-yesterday')).toBe('LISTE-D-HIER-DE-A')
    expect(value(w, 'paste-visions')).toBe('VISIONS-DE-A')
    expect(value(w, 'paste-armies-groups')).toBe('ARMEES-DE-A')
  })

  it('un texte tapé par A dans une case et non gardé ne reste pas à l\'écran après le passage à B', async () => {
    const w = await mountGuet()
    await find(w, 'paste-yesterday').setValue('TAPE-PAR-A-HIER')
    await find(w, 'paste-today').setValue('TAPE-PAR-A-AUJOURDHUI')
    await find(w, 'paste-visions').setValue('TAPE-PAR-A-VISIONS')
    await find(w, 'paste-armies-groups').setValue('TAPE-PAR-A-ARMEES')
    expect(value(w, 'paste-today')).toBe('TAPE-PAR-A-AUJOURDHUI') // témoin : la saisie est bien à l'écran

    await switchTo(12)

    for (const id of ['paste-yesterday', 'paste-today', 'paste-visions', 'paste-armies-groups']) expect(value(w, id)).toBe('')
    expect(w.html()).not.toContain('TAPE-PAR-A')
    const stored = Array.from({ length: localStorage.length }, (_, i) => localStorage.getItem(localStorage.key(i))).join('\n')
    expect(stored).not.toContain('TAPE-PAR-A') // rien n'avait été gardé : rien ne revient
  })

  it('un texte tapé par A efface celui que A avait gardé à l\'écran, sans toucher à ce qui est gardé : revenu sur A, la liste gardée revient', async () => {
    keepFor(11, { guet_lists: { [TODAY]: 'LISTE-GARDEE-DE-A' } }, 11)
    const w = await mountGuet()
    await find(w, 'paste-today').setValue('MODIFIEE-NON-GARDEE')

    await switchTo(12)
    expect(value(w, 'paste-today')).toBe('')

    await switchTo(11)
    expect(value(w, 'paste-today')).toBe('LISTE-GARDEE-DE-A')
  })

  it('ce que B colle après le passage est gardé pour B, pas pour A', async () => {
    keepFor(11, { guet_lists: { [TODAY]: 'LISTE-DU-JOUR-DE-A' } }, 11)
    const w = await mountGuet()
    await switchTo(12)

    await find(w, 'paste-today').setValue('LISTE-COLLEE-PAR-B')
    await find(w, 'guet-generate').trigger('click')
    await flushPromises()
    expect(cookies.getComfortData('guet_lists')).toEqual({ [TODAY]: 'LISTE-COLLEE-PAR-B' }) // gardée, chez B

    await switchTo(11)
    expect(value(w, 'paste-today')).toBe('LISTE-DU-JOUR-DE-A')
    expect(cookies.getComfortData('guet_lists')).toEqual({ [TODAY]: 'LISTE-DU-JOUR-DE-A' })

    await switchTo(12)
    expect(value(w, 'paste-today')).toBe('LISTE-COLLEE-PAR-B')
  })
})
