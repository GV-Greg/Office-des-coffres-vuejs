import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia, setActivePinia } from 'pinia'
import EconomyInventoryRegistry from '../../src/views/modules/economy/EconomyInventoryRegistry.vue'
import { useAuthStore } from '../../src/stores/authStore'
import { http } from '../../src/api.js'
import { readLocale } from '../helpers/readLocale'

/*
  Registre des stocks : les textes validés de la section « Réserves de ce jour-là », en français ET en anglais (règle 3 du fichier de
  comportement). « Aucune » est une liste vide ; « n'en dit rien » est `null`.
*/
vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), put: vi.fn(), post: vi.fn() } }))

const messages = { fr: readLocale('fr'), en: readLocale('en') }
const ok = data => Promise.resolve({ data })
const SNAPSHOT = { id: 3, taken_on: '2026-05-24', by_me: true, office_key: 'commissaire_commerce', replaced: null, raw: '700Miches de pain3500' }

async function mountPage(lang, reserves) {
  setActivePinia(createPinia())
  useAuthStore().$patch({ user: { characters: [{ id: 7, pseudo: 'Artifice' }] }, token: 'jeton' })
  http.get.mockImplementation(url => {
    if (url.endsWith('inventory-scopes')) return ok({ success: true, personal: { id: 7, can_write: true, can_read: true }, city: null, province: { id: 3, name: 'Artois', can_write: true, can_read: true } })
    if (url.includes('inventory-settings/')) return ok({ settings: { data: { itemCategories: {} }, version: 1, scope: {} } })
    if (url.endsWith('inventory/province')) return ok({ province: { id: 3, name: 'Artois' }, can_write: true, snapshots: [{ ...SNAPSHOT, reserves }], today: '2026-05-26', mandate: null })
    return ok({})
  })
  const w = mount(EconomyInventoryRegistry, {
    global: { plugins: [createI18n({ legacy: false, locale: lang, messages })], stubs: { RouterLink: { template: '<a><slot /></a>' }, 'v-icon': true } },
  })
  await flushPromises()
  return w
}

const find = (w, id) => w.find(`[data-testid="${id}"]`)

beforeEach(() => vi.clearAllMocks())

const TEXTS = {
  fr: { title: 'Réserves de ce jour-là', none: 'Aucune réserve notée ce jour-là.', unknown: 'Cette inscription n\'indique rien sur les réserves.' },
  en: { title: 'Reserves on that day', none: 'No reserves recorded for that day.', unknown: 'This entry says nothing about reserves.' },
}

describe.each(['fr', 'en'])('Registre des stocks, textes des réserves (%s)', lang => {
  const T = TEXTS[lang]

  it('le titre de la section', async () => {
    const w = await mountPage(lang, [{ name: 'Armée', items: [{ name: 'Miches de pain', quantity: 200 }] }])
    expect(find(w, 'registry-reserves').find('h3').text()).toBe(T.title)
    expect(find(w, 'registry-reserve').exists()).toBe(true)
    expect(find(w, 'registry-reserves-none').exists()).toBe(false)
    expect(find(w, 'registry-reserves-unknown').exists()).toBe(false)
  })

  it('une liste vide : « aucune réserve ce jour-là », et non « n\'en dit rien »', async () => {
    const w = await mountPage(lang, [])
    expect(find(w, 'registry-reserves').find('h3').text()).toBe(T.title)
    expect(find(w, 'registry-reserves-none').text()).toBe(T.none)
    expect(find(w, 'registry-reserves-unknown').exists()).toBe(false)
  })

  it('`null` : « cette inscription n\'indique rien », et non « aucune réserve »', async () => {
    const w = await mountPage(lang, null)
    expect(find(w, 'registry-reserves').find('h3').text()).toBe(T.title)
    expect(find(w, 'registry-reserves-unknown').text()).toBe(T.unknown)
    expect(find(w, 'registry-reserves-none').exists()).toBe(false)
  })
})
