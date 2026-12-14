import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia, setActivePinia } from 'pinia'
import { readLocale } from '../helpers/readLocale.js'
import SecurityGuet from '../../src/views/modules/security/SecurityGuet.vue'
import { useCookieStore } from '../../src/stores/cookieStore'
import { useAuthStore } from '../../src/stores/authStore'
import { http } from '../../src/api.js'

/*
  Relevé de guet : l'avertissement avant un retrait de section (fenêtre, bandeau, collage illisible) et la garde des collages
  par « Inscrire au registre ». Les comportements se vérifient par les repères `data-testid`, les appels à `http` et le
  `localStorage` ; les textes viennent des fichiers de langue (jamais recopiés ici).
*/
vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const LANGS = { fr: readLocale('fr'), en: readLocale('en') }
const read = path => readFileSync(resolve(process.cwd(), path), 'utf8')
const real = name => read(`tests/fixtures/customs/collage-${name}.txt`)

const fixture = read('tests/fixtures/Bug_ExportSorties.txt')
function extractBlock(text, startTag, endTag) {
  const start = text.indexOf(startTag) + startTag.length
  const end = text.indexOf(endTag)
  return text.slice(start, end).replace(/^\n/, '').replace(/\n$/, '')
}
const hier = extractBlock(fixture, '--- HIER_DEBUT ---', '--- HIER_FIN ---')
const aujourdhui = extractBlock(fixture, '--- AUJOURDHUI_DEBUT ---', '--- AUJOURDHUI_FIN ---')

// Un collage de visions lu pour le jour du relevé (sans ligne de date : compté pour le jour du relevé).
const VISIONS = "Aujourd'hui, en chemin, vous avez croisé Elyas."
// Une phrase quelconque : le parseur n'y reconnaît aucune vision.
const UNREADABLE = "Une phrase quelconque qui n'a rien d'une vision du journal."
const ARMIES = real('armees-fr')

const ok = data => Promise.resolve({ data })
const refuse = (status, messages) => Promise.reject({ response: { status, data: { success: false, message: messages.fr, errors: { x: [messages.fr] }, messages: { x: messages } } } })

const CITIES = [{ id: 1, name: 'Arras' }, { id: 2, name: 'Béthune' }]
const ACCESS = (over = {}) => ({
  province: { id: 3, name: 'Artois' }, role: 'prevot_des_marechaux', has_security_trio: true, today: '2026-10-27', earliest_day: '2026-10-26',
  read_reports: true, write_reports: true, correct_reports: true, read_lists: true, write_lists: true, add_red_only: false,
  writable_cities: CITIES, readable_cities: CITIES, min_parser_version: 1, ...over,
})

let pinia
const wrappers = []
function serve({ access = null, existing = null } = {}) {
  http.get.mockImplementation((url) => {
    if (url.endsWith('customs-access')) return ok({ success: true, access })
    if (url.endsWith('customs-reports')) return ok({ success: true, days: [], report: existing ? { sections_present: existing } : null })
    return ok({})
  })
  http.post.mockImplementation((url) => {
    if (url.endsWith('customs-preview')) return ok({ success: true, today: '2026-10-27', colours: [], previous: null })
    return ok({ success: true, mode: 'created' })
  })
}

// `again` : une SECONDE visite, avec le même magasin (consentement, stockage de confort) et un nouvel écran.
async function mountGuet({ locale = 'fr', again = false, access = ACCESS(), existing = null } = {}) {
  if (!again) pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().$patch({ user: { characters: [{ id: 7, pseudo: 'Artifice', city_id: null }] }, token: 'jeton' })
  serve({ access, existing })
  const wrapper = mount(SecurityGuet, {
    global: { plugins: [pinia, createI18n({ legacy: false, locale, messages: LANGS })], stubs: { 'v-icon': true } },
    attachTo: document.body,
  })
  wrappers.push(wrapper)
  await flushPromises()
  return wrapper
}
const unmountAll = () => { while (wrappers.length) wrappers.pop().unmount() }

const find = (w, id) => w.find(`[data-testid="${id}"]`)
const saveCalls = () => http.post.mock.calls.filter(([url]) => url.endsWith('customs-reports'))
const modal = w => find(w, 'guet-removal-modal')

async function fill(w, { yesterday, today, visions, armies } = {}) {
  if (yesterday !== undefined) await find(w, 'paste-yesterday').setValue(yesterday)
  if (today !== undefined) await find(w, 'paste-today').setValue(today)
  if (visions !== undefined) await find(w, 'paste-visions').setValue(visions)
  if (armies !== undefined) await find(w, 'paste-armies-groups').setValue(armies)
}
async function click(w, id) {
  await find(w, id).trigger('click')
  await flushPromises()
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  document.body.innerHTML = ''
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockResolvedValue(undefined) }, configurable: true })
})
afterEach(() => {
  unmountAll()
  vi.useRealTimers()
})

describe('Relevé de guet : la fenêtre de confirmation ne s\'ouvre que si une section va être retirée (règle 1)', () => {
  it('relevé existant avec des visions et une case des visions vide : le clic n\'envoie rien et ouvre la fenêtre', async () => {
    const w = await mountGuet({ existing: ['guet', 'visions'] })
    expect(find(w, 'guet-existing').exists()).toBe(true) // témoin : le relevé existant est bien chargé
    expect(modal(w).exists()).toBe(false)

    await fill(w, { today: aujourdhui })
    await click(w, 'guet-save')

    expect(saveCalls()).toHaveLength(0)
    expect(modal(w).exists()).toBe(true)
  })

  it('même chose sans rien coller du tout : retirer est une raison suffisante d\'ouvrir la fenêtre', async () => {
    const w = await mountGuet({ existing: ['guet', 'visions'] })
    await click(w, 'guet-save')

    expect(saveCalls()).toHaveLength(0)
    expect(modal(w).exists()).toBe(true)
  })

  it('relevé existant avec des armées et groupes et une case vide : le clic n\'envoie rien et ouvre la fenêtre', async () => {
    const w = await mountGuet({ existing: ['guet', 'armies_groups'] })
    await fill(w, { today: aujourdhui })
    await click(w, 'guet-save')

    expect(saveCalls()).toHaveLength(0)
    expect(modal(w).exists()).toBe(true)
  })

  it('relevé existant avec visions, armées et groupes, les deux cases vides : fenêtre aussi', async () => {
    const w = await mountGuet({ existing: ['guet', 'visions', 'armies_groups'] })
    await fill(w, { today: aujourdhui })
    await click(w, 'guet-save')

    expect(saveCalls()).toHaveLength(0)
    expect(modal(w).exists()).toBe(true)
  })

  it('relevé existant avec visions : la case des visions a de quoi inscrire, le clic envoie tout de suite sans fenêtre ni remove_sections', async () => {
    const w = await mountGuet({ existing: ['guet', 'visions'] })
    await fill(w, { today: aujourdhui, visions: VISIONS })
    await click(w, 'guet-save')

    expect(saveCalls()).toHaveLength(1)
    const [url, body] = saveCalls()[0]
    expect(url).toContain('customs-reports')
    expect(body.sections.visions).toBeDefined()
    expect(body).not.toHaveProperty('remove_sections')
    expect(modal(w).exists()).toBe(false)
  })

  it('relevé existant avec visions, armées et groupes, les deux cases remplies : envoi direct', async () => {
    const w = await mountGuet({ existing: ['guet', 'visions', 'armies_groups'] })
    await fill(w, { today: aujourdhui, visions: VISIONS, armies: ARMIES })
    await click(w, 'guet-save')

    expect(saveCalls()).toHaveLength(1)
    expect(saveCalls()[0][1]).not.toHaveProperty('remove_sections')
    expect(modal(w).exists()).toBe(false)
  })

  it('relevé existant avec le seul guet : envoi direct même avec les autres cases vides', async () => {
    const w = await mountGuet({ existing: ['guet'] })
    expect(find(w, 'guet-existing').exists()).toBe(true)
    await fill(w, { today: aujourdhui })
    await click(w, 'guet-save')

    expect(saveCalls()).toHaveLength(1)
    expect(saveCalls()[0][1]).not.toHaveProperty('remove_sections')
    expect(modal(w).exists()).toBe(false)
  })

  it('sans relevé existant : jamais de fenêtre, l\'envoi est direct (cases vides ou non)', async () => {
    const w = await mountGuet({ existing: null })
    expect(find(w, 'guet-existing').exists()).toBe(false)
    await fill(w, { today: aujourdhui })
    await click(w, 'guet-save')

    expect(saveCalls()).toHaveLength(1)
    expect(saveCalls()[0][1]).not.toHaveProperty('remove_sections')
    expect(modal(w).exists()).toBe(false)
  })
})

describe('Relevé de guet : « Inscrire et retirer » envoie le retrait, fermer n\'envoie rien (règle 2)', () => {
  it.each([
    ['visions', ['guet', 'visions'], { today: aujourdhui, armies: ARMIES }, ['visions']],
    ['armies_groups', ['guet', 'armies_groups'], { today: aujourdhui, visions: VISIONS }, ['armies_groups']],
    ['les deux, dans cet ordre', ['guet', 'visions', 'armies_groups'], { today: aujourdhui }, ['visions', 'armies_groups']],
  ])('confirmer (%s) appelle customs-reports une fois avec remove_sections, et ferme la fenêtre', async (_nom, existing, pastes, removed) => {
    const w = await mountGuet({ existing })
    await fill(w, pastes)
    await click(w, 'guet-save')
    expect(modal(w).exists()).toBe(true)
    expect(saveCalls()).toHaveLength(0)

    await click(w, 'guet-removal-confirm')

    expect(saveCalls()).toHaveLength(1)
    expect(saveCalls()[0][1].remove_sections).toEqual(removed)
    expect(saveCalls()[0][1].city_id).toBe(1)
    expect(modal(w).exists()).toBe(false)
  })

  const closers = {
    'la croix': w => modal(w).find('[data-testid="modal-close"]').trigger('click'),
    'le fond': w => find(w, 'guet-removal-backdrop').trigger('click'),
    'la touche Échap': () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
  }
  it.each(Object.keys(closers))('fermer par %s n\'envoie rien, la fenêtre disparaît et le texte collé reste', async (how) => {
    const w = await mountGuet({ existing: ['guet', 'visions'] })
    await fill(w, { today: aujourdhui, armies: ARMIES })
    await click(w, 'guet-save')
    expect(modal(w).exists()).toBe(true) // témoin : elle était ouverte

    await closers[how](w)
    await flushPromises()

    expect(saveCalls()).toHaveLength(0)
    expect(modal(w).exists()).toBe(false)
    expect(find(w, 'paste-today').element.value).toBe(aujourdhui)
    expect(find(w, 'paste-armies-groups').element.value).toBe(ARMIES)
    expect(find(w, 'paste-visions').element.value).toBe('')
  })

  it('après avoir fermé, on peut rouvrir la fenêtre puis confirmer : seul le dernier clic envoie', async () => {
    const w = await mountGuet({ existing: ['guet', 'visions'] })
    await fill(w, { today: aujourdhui })
    await click(w, 'guet-save')
    await modal(w).find('[data-testid="modal-close"]').trigger('click')
    await flushPromises()
    expect(saveCalls()).toHaveLength(0)

    await click(w, 'guet-save')
    expect(modal(w).exists()).toBe(true)
    await click(w, 'guet-removal-confirm')

    expect(saveCalls()).toHaveLength(1)
    expect(saveCalls()[0][1].remove_sections).toEqual(['visions'])
  })

  it('la fenêtre n\'a pas de bouton « Annuler » : seulement la croix et « Inscrire et retirer »', async () => {
    const w = await mountGuet({ existing: ['guet', 'visions'] })
    await click(w, 'guet-save')

    const buttons = modal(w).findAll('button')
    expect(buttons.map(b => b.attributes('data-testid')).sort()).toEqual(['guet-removal-confirm', 'modal-close'])
  })
})

describe('Relevé de guet : le bandeau nomme les sections qui seront retirées (règle 3)', () => {
  const KEYS = ['visions', 'armies_groups', 'both']
  const noticeOf = (locale, key) => LANGS[locale].SecurityWatch.Removal.Notice[key]
  function expectNotice(w, locale, expected) {
    const text = find(w, 'guet-existing').text()
    for (const key of KEYS) {
      expect(noticeOf(locale, key)).toBeTruthy()
      if (key === expected) expect(text).toContain(noticeOf(locale, key))
      else expect(text).not.toContain(noticeOf(locale, key))
    }
  }

  it.each(['fr', 'en'])('seules les visions seront retirées (%s)', async (locale) => {
    const w = await mountGuet({ locale, existing: ['guet', 'visions'] })
    await fill(w, { armies: ARMIES })
    expectNotice(w, locale, 'visions')
  })

  it.each(['fr', 'en'])('seuls les armées et groupes seront retirés (%s)', async (locale) => {
    const w = await mountGuet({ locale, existing: ['guet', 'armies_groups'] })
    await fill(w, { visions: VISIONS })
    expectNotice(w, locale, 'armies_groups')
  })

  it.each(['fr', 'en'])('les deux seront retirés (%s)', async (locale) => {
    const w = await mountGuet({ locale, existing: ['guet', 'visions', 'armies_groups'] })
    expectNotice(w, locale, 'both')
  })

  it.each(['fr', 'en'])('rien ne sera retiré : aucune des trois phrases (%s)', async (locale) => {
    const w = await mountGuet({ locale, existing: ['guet'] })
    expect(find(w, 'guet-existing').exists()).toBe(true)
    expectNotice(w, locale, null)

    const full = await mountGuet({ locale, existing: ['guet', 'visions', 'armies_groups'] })
    await fill(full, { visions: VISIONS, armies: ARMIES })
    expectNotice(full, locale, null)
  })

  it('la phrase suit les cases : coller de quoi inscrire dans une case retire sa section de la phrase', async () => {
    const w = await mountGuet({ existing: ['guet', 'visions', 'armies_groups'] })
    expectNotice(w, 'fr', 'both')

    await fill(w, { armies: ARMIES })
    expectNotice(w, 'fr', 'visions')

    await fill(w, { armies: '', visions: VISIONS })
    expectNotice(w, 'fr', 'armies_groups')

    await fill(w, { armies: ARMIES })
    expectNotice(w, 'fr', null)

    await fill(w, { visions: '' })
    expectNotice(w, 'fr', 'visions')
  })
})

describe('Relevé de guet : un collage dont rien n\'est lu pour ce jour compte comme une case vide (règle 4)', () => {
  it('le bandeau nomme les visions, la fenêtre s\'ouvre, et le retrait part sans section visions', async () => {
    const w = await mountGuet({ existing: ['guet', 'visions'] })
    await fill(w, { today: aujourdhui, visions: UNREADABLE })

    const text = find(w, 'guet-existing').text()
    expect(text).toContain(LANGS.fr.SecurityWatch.Removal.Notice.visions)

    await click(w, 'guet-save')
    expect(saveCalls()).toHaveLength(0)
    expect(modal(w).exists()).toBe(true)

    await click(w, 'guet-removal-confirm')
    expect(saveCalls()).toHaveLength(1)
    const body = saveCalls()[0][1]
    expect(body.remove_sections).toEqual(['visions'])
    expect(body.sections.visions).toBeUndefined()
    expect(body.sections.guet).toBeDefined() // témoin : le reste du relevé part bien
  })

  it('témoin : une vision lue pour ce jour, à la place de la phrase quelconque, n\'ouvre pas la fenêtre', async () => {
    const w = await mountGuet({ existing: ['guet', 'visions'] })
    await fill(w, { today: aujourdhui, visions: UNREADABLE })
    expect(find(w, 'guet-existing').text()).toContain(LANGS.fr.SecurityWatch.Removal.Notice.visions)

    await fill(w, { visions: VISIONS })
    expect(find(w, 'guet-existing').text()).not.toContain(LANGS.fr.SecurityWatch.Removal.Notice.visions)
    await click(w, 'guet-save')
    expect(saveCalls()).toHaveLength(1)
    expect(modal(w).exists()).toBe(false)
  })
})

describe('Relevé de guet : « Inscrire au registre » garde les collages dans le navigateur (règle 5)', () => {
  const DAY = '2026-10-27'
  const NEXT = ACCESS({ today: '2026-10-28', earliest_day: DAY })
  const comfortKeys = () => Object.keys(localStorage).filter(k => k.startsWith('comfort-'))
  const kept = () => {
    const store = useCookieStore()
    return { lists: store.getComfortData('guet_lists'), visions: store.getComfortData('guet_last_visions'), armies: store.getComfortData('guet_last_armies_groups') }
  }
  const setClock = iso => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(iso)) }
  async function mountAccepting(options = {}) {
    const w = await mountGuet(options)
    useCookieStore().consent.preferences = true
    return w
  }

  beforeEach(() => setClock(`${DAY}T12:00:00Z`))

  it('la liste du jour est gardée au jour du jeu, et proposée le lendemain dans la case « liste d\'hier »', async () => {
    const w = await mountAccepting()
    await fill(w, { today: aujourdhui })
    await click(w, 'guet-save')

    expect(saveCalls()).toHaveLength(1) // l'inscription a eu lieu, sans « Confier au scribe »
    expect(http.post.mock.calls.filter(([url]) => url.endsWith('customs-preview'))).toHaveLength(0)
    expect(kept().lists).toEqual({ [DAY]: aujourdhui })
    expect(localStorage.getItem('comfort-guest')).toContain('guet_lists')
    w.unmount()

    setClock('2026-10-28T12:00:00Z')
    const next = await mountGuet({ again: true, access: NEXT })
    expect(find(next, 'paste-yesterday').element.value).toBe(aujourdhui)
  })

  it('le lendemain sans inscription préalable, rien n\'est proposé (témoin)', async () => {
    const w = await mountAccepting()
    await fill(w, { today: aujourdhui })
    w.unmount()

    setClock('2026-10-28T12:00:00Z')
    const next = await mountGuet({ again: true, access: NEXT })
    expect(find(next, 'paste-yesterday').element.value).toBe('')
  })

  it('les visions et les armées et groupes du jour sont gardées et reviennent dans leur case, la page remontée le même jour', async () => {
    const w = await mountAccepting()
    await fill(w, { today: aujourdhui, visions: VISIONS, armies: ARMIES })
    await click(w, 'guet-save')

    expect(saveCalls()).toHaveLength(1)
    expect(kept().visions).toEqual({ day: DAY, text: VISIONS })
    expect(kept().armies).toEqual({ day: DAY, text: ARMIES })
    w.unmount()

    const again = await mountGuet({ again: true })
    expect(find(again, 'paste-visions').element.value).toBe(VISIONS)
    expect(find(again, 'paste-armies-groups').element.value).toBe(ARMIES)
  })

  it('mêmes clés et mêmes valeurs que par « Confier au scribe », pour les mêmes collages', async () => {
    const pastes = { yesterday: hier, today: aujourdhui, visions: VISIONS, armies: ARMIES }

    const inscrire = await mountAccepting()
    await fill(inscrire, pastes)
    await click(inscrire, 'guet-save')
    expect(saveCalls()).toHaveLength(1)
    const byRegistry = kept()
    unmountAll()

    localStorage.clear()
    vi.clearAllMocks()
    const confier = await mountAccepting()
    await fill(confier, pastes)
    await click(confier, 'guet-generate')
    expect(saveCalls()).toHaveLength(0) // seul « Confier au scribe » a servi cette fois
    const byScribe = kept()

    expect(byRegistry.lists).toBeTruthy()
    expect(byRegistry.visions).toBeTruthy()
    expect(byRegistry.armies).toBeTruthy()
    expect(byRegistry).toEqual(byScribe)
  })

  it('sans les « Préférences » : rien n\'est écrit sous une clé « comfort- »', async () => {
    const w = await mountGuet()
    expect(useCookieStore().hasAcceptedPreferences).toBe(false)
    await fill(w, { yesterday: hier, today: aujourdhui, visions: VISIONS, armies: ARMIES })
    await click(w, 'guet-save')

    expect(saveCalls()).toHaveLength(1)
    expect(comfortKeys()).toEqual([])
  })

  it('avec les « Préférences » la même inscription écrit bien sous « comfort- » (témoin du cas précédent)', async () => {
    const w = await mountAccepting()
    await fill(w, { yesterday: hier, today: aujourdhui, visions: VISIONS, armies: ARMIES })
    await click(w, 'guet-save')

    expect(saveCalls()).toHaveLength(1)
    expect(comfortKeys().length).toBeGreaterThan(0)
  })

  it('si le serveur refuse l\'inscription : rien n\'est gardé', async () => {
    const w = await mountAccepting()
    http.post.mockImplementation(url => (url.endsWith('customs-reports') ? refuse(403, { fr: 'Refusé', en: 'Refused' }) : ok({})))
    await fill(w, { today: aujourdhui, visions: VISIONS, armies: ARMIES })
    await click(w, 'guet-save')

    expect(saveCalls()).toHaveLength(1) // la tentative a bien eu lieu
    expect(kept()).toEqual({ lists: null, visions: null, armies: null })
    expect(comfortKeys()).toEqual([])
  })
})
