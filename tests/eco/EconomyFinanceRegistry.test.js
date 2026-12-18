import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia, setActivePinia } from 'pinia'
import EconomyFinanceRegistry from '../../src/views/modules/economy/EconomyFinanceRegistry.vue'
import { useAuthStore } from '../../src/stores/authStore'
import { http } from '../../src/api.js'
import { readLocale } from '../helpers/readLocale'
import { formatGameDay } from '../../src/modules/financeCompare'

/*
  Le Registre financier (lot 2) : le bailli et le dirigeant relisent les jours inscrits ; un ancien titulaire, son mandat en lecture
  seule. Jamais un auteur. Données inventées, montants en centimes.
*/
vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }))
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), post: vi.fn() } }))

const ok = data => Promise.resolve({ data })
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
const RIGHTS = { success: true, province: { id: 3, name: 'Artois' }, can_record: true, today: '2026-05-10', first_day: '2026-05-03', read: { id: 3, name: 'Artois' }, past_mandates: [] }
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
    { day: '2026-04-01', treasury: 100000, totals: {} },
  ],
  reports: [{ day: '2026-05-08', report: report(900000, 120000) }, { day: '2026-05-07', report: report(850000) }],
  births: [{ id: 1, born_on: '2026-05-08', species: 'cow', ingredient: 'maize', quantity: 1, taken: 9, wasted: 0 }],
  prices: [{ id: 1, effective_from: '2026-05-01', prices: { maize: 2 }, editable: false }],
}

function serve({ rights = RIGHTS, registry = REGISTRY, day = null, past = null } = {}) {
  http.get.mockImplementation((url) => {
    if (url.endsWith('/finance')) return ok(rights)
    if (url.endsWith('/finance/registry')) return registry === 'refus' ? Promise.reject({ response: { status: 403, data: { messages: { fr: 'Refusé.', en: 'Refused.' } } } }) : ok(registry)
    if (url.includes('/finance/registry/days/')) return ok(day)
    if (url.includes('/finance/mandates/')) return ok(past)
    return ok({})
  })
}

async function mountPage({ locale = 'fr', ...server } = {}) {
  setActivePinia(createPinia())
  useAuthStore().$patch({ user: { characters: [{ id: 7, pseudo: 'Artifice' }] }, token: 'jeton' })
  serve(server)
  const i18n = createI18n({ legacy: false, locale, messages: { fr: readLocale('fr'), en: readLocale('en') } })
  const w = mount(EconomyFinanceRegistry, { global: { plugins: [i18n], stubs: { 'v-icon': true, RouterLink: { template: '<a><slot /></a>' } } } })
  await flushPromises()
  return w
}

const find = (w, id) => w.find(`[data-testid="${id}"]`)
// Les milliers français sont séparés par une espace fine insécable : on compare avec des espaces simples.
const plain = text => text.replace(/\s/g, ' ')

beforeEach(() => {
  vi.clearAllMocks()
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue() } })
})

describe('Registre financier — le jour', () => {
  it('s\'ouvre sur le dernier jour inscrit, avec ses comptes, l\'écart avec la veille et ses naissances', async () => {
    const w = await mountPage()
    expect(find(w, 'finance-day-label').text()).toContain('mai 1474')
    expect(find(w, 'finance-registry-age').text()).toBe('Dernière inscription : il y a 2 jours, le 08/05.')
    expect(find(w, 'finance-day-figures').text()).toContain('+850,00')
    expect(w.findAll('[data-testid="finance-section-products-row"]')).toHaveLength(2)
    expect(find(w, 'finance-section-products').text()).toContain('+200,00')
    expect(find(w, 'finance-day-births').text()).toContain('18')
    expect(w.text()).not.toContain('Artifice')
  })

  it('un jour du mandat sans inscription le dit ; la veille absente aussi', async () => {
    const w = await mountPage()
    await find(w, 'finance-day-next').trigger('click')
    expect(find(w, 'finance-day-empty').text()).toBe('Aucun bilan inscrit ce jour-là.')
    await find(w, 'finance-day-previous').trigger('click')
    await find(w, 'finance-day-previous').trigger('click')
    expect(find(w, 'finance-day-no-previous').exists()).toBe(true)
  })

  it('un jour d\'avant le mandat se lit à la demande', async () => {
    const day = { success: true, day: '2026-04-01', report: report(100000), previous: null, births: [], prices: [] }
    const w = await mountPage({ day })
    for (let i = 0; i < 7; i += 1) await find(w, 'finance-day-previous').trigger('click')
    await flushPromises()
    expect(http.get).toHaveBeenCalledWith('characters/7/finance/registry/days/2026-04-01', expect.anything())
    expect(plain(find(w, 'finance-day-figures').text())).toContain('Trésorerie : 1 000,00')
  })

  it('« Confier au scribe » copie le jour, écart avec la veille compris', async () => {
    const w = await mountPage()
    await find(w, 'finance-day-export').trigger('click')
    await flushPromises()
    const text = plain(navigator.clipboard.writeText.mock.calls[0][0])
    expect(text).toContain('1 200,00 (veille : 1 000,00, écart : +200,00)')
    expect(text).toContain('Les naissances du jour')
  })
})

describe('Registre financier — le mandat', () => {
  it('jours sans inscription, bilans en attente, courbe de la trésorerie', async () => {
    const w = await mountPage()
    expect(find(w, 'finance-registry-gaps').text()).toContain('5 jours sans bilan depuis le 03/05')
    expect(find(w, 'finance-bilan-mid').text()).toContain('dans 23 jours')
    expect(w.findAll('[data-testid^="treasury-point-"]')).toHaveLength(3)
  })

  it('pas de lien vers le Bilan financier sur la page (le menu de gauche y mène, décision de Greg du 18/12)', async () => {
    const w = await mountPage()
    expect(find(w, 'finance-registry-age').exists()).toBe(true)
    expect(find(w, 'finance-registry-to-report').exists()).toBe(false)
  })

  it('un refus du serveur affiche le cadenas, sans registre', async () => {
    const w = await mountPage({ registry: 'refus' })
    expect(find(w, 'finance-registry-denied').exists()).toBe(true)
  })

  it('un ancien titulaire relit son mandat en lecture seule, bilans prêts et exportables', async () => {
    const past = {
      ...REGISTRY,
      read_only: true,
      today: '2026-12-01',
      detail_from: '2026-05-03',
      mandate: { ...REGISTRY.mandate, ended_at: '2026-07-04' },
      days: REGISTRY.days.slice(0, 2),
    }
    const w = await mountPage({
      rights: { ...RIGHTS, can_record: false, province: null, read: null, past_mandates: [{ id: 11, province: { id: 3, name: 'Artois' }, office_key: 'leader', office_label: { fr: 'Comte', en: 'Count' }, in_office_from: '2026-05-03', holds_until: '2026-07-04' }] },
      past,
    })
    expect(http.get).toHaveBeenCalledWith('characters/7/finance/mandates/11', expect.anything())
    expect(find(w, 'finance-registry-readonly').text()).toContain('04/07/1474')
    expect(find(w, 'finance-registry-age').exists()).toBe(false)
    expect(find(w, 'finance-bilan-mid').text()).toContain('2 jours inscrits sur 30')

    await find(w, 'finance-bilan-export-mid').trigger('click')
    await flushPromises()
    const text = navigator.clipboard.writeText.mock.calls[0][0]
    expect(text).toContain('Bilan de mi-mandat du')
    expect(text).toContain('Jours inscrits : 2 sur 30.')
    expect(text).toContain("Ventes d'animaux : 100,00 écus")
    expect(text).toContain('Les naissances de la période')
    // Le total des naissances dit le nombre et le coût (brief : « nombre et coût ») : une vache le 08/05.
    expect(text).toContain('Total : 1 animal, 18 écus')
  })

  it('en anglais', async () => {
    const w = await mountPage({ locale: 'en' })
    expect(find(w, 'finance-registry-gaps').text()).toContain('5 days without a report')
    expect(w.text()).toContain('Financial Register')
  })
})

describe('Registre financier — la courbe (Greg, 18/12)', () => {
  it('au clavier : flèche gauche puis Entrée ouvre le jour inscrit précédent', async () => {
    const w = await mountPage()
    const hit = find(w, 'treasury-hit')
    await hit.trigger('keydown', { key: 'ArrowLeft' })
    expect(find(w, 'treasury-tip').text()).toContain('07/05')
    await hit.trigger('keydown', { key: 'Enter' })
    expect(find(w, 'finance-day-label').text()).toContain(formatGameDay('2026-05-07', 'fr'))
  })

  it('un trait gris au-dessus des jours sans inscription, une bulle à chaque bout ; aucun entre deux jours qui se suivent', async () => {
    const days = [5, 6, 8, 9, 12].map(d => ({ day: `2026-05-${String(d).padStart(2, '0')}`, treasury: 100000 * d, totals: {} }))
    const many = Array.from({ length: 22 }, (_, i) => ({ day: `2026-04-${String(i + 1).padStart(2, '0')}`, treasury: 1000 * i, totals: {} }))
    const sparse = await mountPage({ registry: { ...REGISTRY, days } })
    // 06 → 08 et 09 → 12 : deux trous, deux traits gris ; 05 → 06 et 08 → 09 se suivent.
    expect(sparse.findAll('line[stroke="#94a3b8"]')).toHaveLength(2)
    // Série dense (21 jours, plus de 20) avec un trou : les deux bulles de ses bouts.
    const dense = await mountPage({ registry: { ...REGISTRY, days: [...many.filter(d => d.day !== '2026-04-10')] } })
    expect(dense.findAll('line[stroke="#94a3b8"]')).toHaveLength(1)
    expect(dense.findAll('circle.dot--end')).toHaveLength(2)
  })

  it('« Agrandir » ouvre la fenêtre ; les périodes filtrent ; un jour cliqué s\'ouvre et la fenêtre se ferme', async () => {
    const w = await mountPage()
    expect(find(w, 'treasury-modal').exists()).toBe(false)
    await find(w, 'treasury-expand').trigger('click')
    const modal = find(w, 'treasury-modal')
    expect(modal.exists()).toBe(true)
    // À l'ouverture : le mandat (dès le 03/05) ; le 01/04 n'y est pas. « Tout le registre » le montre.
    expect(modal.find('[data-testid="treasury-period-mandate"]').attributes('aria-pressed')).toBe('true')
    expect(modal.findAll('[data-testid^="treasury-point-"]')).toHaveLength(2)
    await modal.find('[data-testid="treasury-period-all"]').trigger('click')
    expect(find(w, 'treasury-modal').findAll('[data-testid^="treasury-point-"]')).toHaveLength(3)

    await find(w, 'treasury-modal').find('[data-testid="treasury-hit"]').trigger('keydown', { key: 'ArrowLeft' })
    await find(w, 'treasury-modal').find('[data-testid="treasury-hit"]').trigger('keydown', { key: 'Enter' })
    expect(find(w, 'treasury-modal').exists()).toBe(false)
    expect(find(w, 'finance-day-label').text()).toContain(formatGameDay('2026-05-07', 'fr'))
  })
})
