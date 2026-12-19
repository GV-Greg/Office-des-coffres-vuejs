import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia, setActivePinia } from 'pinia'
import EconomyFinanceRegistry from '../../src/views/modules/economy/EconomyFinanceRegistry.vue'
import EconomyFinanceReport from '../../src/views/modules/economy/EconomyFinanceReport.vue'
import { useAuthStore } from '../../src/stores/authStore'
import { http } from '../../src/api.js'
import { readLocale } from '../helpers/readLocale'
import { DAY_FR } from './financeFixtures'

/*
  Le multiplicateur des naissances dans les finances : les libellés des naissances du jour et de la période, et le total d'animaux de
  l'export, sont en totaux (« 12 vaches »), anciennes lignes comprises. Données inventées.
*/
vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }))
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), post: vi.fn() } }))

const ok = data => Promise.resolve({ data })
const find = (w, id) => w.find(`[data-testid="${id}"]`)
const plain = text => text.replace(/\s/g, ' ')

// Une ancienne ligne (1 vache, 9 sacs, sans `times`) et une ligne × 3 (4 vaches, 45 sacs : 12 vaches, 135 sacs), au prix de 2 écus le sac.
const OLD = { id: 1, born_on: '2026-05-08', species: 'cow', ingredient: 'maize', quantity: 1, taken: 9, wasted: 0 }
const MULTIPLIED = { id: 2, born_on: '2026-05-08', species: 'cow', ingredient: 'maize', quantity: 4, taken: 45, wasted: 0, times: 3 }
const PRICES = [{ id: 1, effective_from: '2026-05-01', prices: { maize: 2 }, editable: false }]

const report = (treasury, products = 100000) => ({
  lang: 'fr',
  sections: {
    products: { accounts: [{ number: '701', label: 'Ventes sur le marché', cents: products }, { number: '702', label: "Ventes d'animaux", cents: 5000 }], total: products + 5000 },
    expenses: { accounts: [{ number: '601', label: 'Achats sur le marché', cents: 40000 }], total: 40000 },
    fluctuations: { accounts: [{ number: '53', label: 'Caisse', cents: products - 35000 }], total: products - 35000 },
  },
  treasury,
  livestock: null,
})
const REGISTRY_RIGHTS = { success: true, province: { id: 3, name: 'Artois' }, can_record: true, today: '2026-05-10', first_day: '2026-05-03', read: { id: 3, name: 'Artois' }, past_mandates: [] }
const REGISTRY = {
  success: true,
  province: { id: 3, name: 'Artois' },
  today: '2026-05-10',
  read_only: false,
  detail_from: '2026-05-02',
  mandate: { id: 11, in_office_from: '2026-05-03', mid_at: '2026-06-02', end_at: '2026-07-02', ended_at: null },
  days: [
    { day: '2026-05-08', treasury: 900000, totals: {} },
    { day: '2026-05-07', treasury: 850000, totals: {} },
  ],
  reports: [{ day: '2026-05-08', report: report(900000, 120000) }, { day: '2026-05-07', report: report(850000) }],
  births: [OLD, MULTIPLIED],
  prices: PRICES,
}

async function mountRegistry({ locale = 'fr', rights = REGISTRY_RIGHTS, registry = REGISTRY } = {}) {
  setActivePinia(createPinia())
  useAuthStore().$patch({ user: { characters: [{ id: 7, pseudo: 'Artifice' }] }, token: 'jeton' })
  http.get.mockImplementation((url) => {
    if (url.endsWith('/finance')) return ok(rights)
    if (url.endsWith('/finance/registry')) return ok(registry)
    if (url.includes('/finance/mandates/')) return ok(registry)
    return ok({})
  })
  const i18n = createI18n({ legacy: false, locale, messages: { fr: readLocale('fr'), en: readLocale('en') } })
  const w = mount(EconomyFinanceRegistry, { global: { plugins: [i18n], stubs: { 'v-icon': true, RouterLink: { template: '<a><slot /></a>' } } } })
  await flushPromises()
  return w
}

beforeEach(() => {
  vi.clearAllMocks()
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue() } })
})

describe('Registre financier — les naissances en totaux', () => {
  it('les naissances du jour : « 12 vaches · 270 écus », l\'ancienne ligne « 1 vache · 18 écus »', async () => {
    const w = await mountRegistry()
    const items = find(w, 'finance-day-births').findAll('li').map(li => plain(li.text()))

    expect(items).toEqual(['1 vache · 18 écus', '12 vaches · 270 écus'])
    expect(find(w, 'finance-day-births').text()).not.toContain('×')
  })

  it('en anglais', async () => {
    const w = await mountRegistry({ locale: 'en' })
    expect(plain(find(w, 'finance-day-births').text())).toContain('12 cows')
    expect(plain(find(w, 'finance-day-births').text())).toContain('1 cow ')
  })

  it('l\'export du jour porte les libellés en totaux', async () => {
    const w = await mountRegistry()
    await find(w, 'finance-day-export').trigger('click')
    await flushPromises()
    const text = plain(navigator.clipboard.writeText.mock.calls[0][0])

    expect(text).toContain('12 vaches')
    expect(text).toContain('1 vache')
    expect(text).not.toContain('Vache × 3')
    expect(text).not.toContain('4 × 3')
  })

  it('l\'export de la période : les libellés et le total d\'animaux sont en totaux (1 + 12 = 13 animaux)', async () => {
    const past = { ...REGISTRY, read_only: true, today: '2026-12-01', detail_from: '2026-05-03', mandate: { ...REGISTRY.mandate, ended_at: '2026-07-04' } }
    const w = await mountRegistry({
      rights: { ...REGISTRY_RIGHTS, can_record: false, province: null, read: null, past_mandates: [{ id: 11, province: { id: 3, name: 'Artois' }, office_key: 'leader', office_label: { fr: 'Comte', en: 'Count' }, in_office_from: '2026-05-03', holds_until: '2026-07-04' }] },
      registry: past,
    })
    await find(w, 'finance-bilan-export-mid').trigger('click')
    await flushPromises()
    const text = plain(navigator.clipboard.writeText.mock.calls[0][0])

    expect(text).toContain('Les naissances de la période')
    expect(text).toContain('08/05 · 12 vaches')
    expect(text).toContain('08/05 · 1 vache')
    expect(text).toContain('Total : 13 animaux, 288 écus')
  })
})

describe('Bilan financier — l\'export du bailli', () => {
  it('les naissances du jour sont en totaux dans l\'export', async () => {
    setActivePinia(createPinia())
    useAuthStore().$patch({ user: { characters: [{ id: 7, pseudo: 'Artifice' }] }, token: 'jeton' })
    http.get.mockImplementation(url => {
      if (url.endsWith('/finance')) return ok({ province: { id: 3, name: 'Artois' }, can_record: true, today: '2026-03-05', first_day: '2026-03-01' })
      if (url.includes('/finance/days/')) {
        return ok({
          day: '2026-03-03', recorded: null, previous: null,
          births: [{ ...OLD, born_on: '2026-03-03', quantity: 4, taken: 45 }, { ...MULTIPLIED, born_on: '2026-03-03' }],
          prices: [{ id: 1, effective_from: '2026-03-01', prices: { maize: 2 }, editable: false }],
        })
      }
      return ok({})
    })
    const i18n = createI18n({ legacy: false, locale: 'fr', messages: { fr: readLocale('fr'), en: readLocale('en') } })
    const w = mount(EconomyFinanceReport, { global: { plugins: [i18n], stubs: { 'v-icon': true } } })
    await flushPromises()
    await find(w, 'finance-day').setValue(DAY_FR)
    await flushPromises()
    await find(w, 'finance-export').trigger('click')
    await flushPromises()
    const text = plain(navigator.clipboard.writeText.mock.calls[0][0])

    expect(text).toContain('4 vaches')
    expect(text).toContain('12 vaches')
    expect(text).not.toContain('4 × 3')
  })
})
