import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia, setActivePinia } from 'pinia'
import EconomyFinanceRegistry from '../../src/views/modules/economy/EconomyFinanceRegistry.vue'
import { useAuthStore } from '../../src/stores/authStore'
import { http } from '../../src/api.js'
import { readLocale } from '../helpers/readLocale'
import { formatGameDay } from '../../src/modules/financeCompare'
import { SIGNATURES } from '../../src/modules/bbcodeSignature'

/*
  Registre financier, lot 2 : les règles de la page (lien vers le Bilan financier, lecture seule, refus, jamais d'auteur, navigation,
  bilans et export de période). Exemples inventés, montants en centimes. On teste des nombres, des dates et la présence d'un
  élément, jamais une phrase d'écran.
*/
vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }))
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), post: vi.fn() } }))

const ok = data => Promise.resolve({ data })
// Le début du libellé des ventes d'animaux, lu dans le fichier de textes (aucune phrase recopiée ici).
const SALES_LABEL = readLocale('fr').EconomyFinanceRegistry.BilanSales.split('{')[0].trim()
const AUTHOR = 'Zorglub'
const PSEUDO = 'Artifice'

const bilan = (treasury, { products = 100000, sales = 5000, author = true } = {}) => ({
  lang: 'fr',
  sections: {
    products: {
      accounts: [{ number: '701', label: 'Ventes sur le marché', cents: products }, ...(sales === null ? [] : [{ number: '702', label: 'Ventes de bêtes', cents: sales }])],
      total: products + (sales ?? 0),
    },
    expenses: { accounts: [{ number: '601', label: 'Achats sur le marché', cents: 40000 }], total: 40000 },
    fluctuations: { accounts: [{ number: '53', label: 'Caisse', cents: 70000 }], total: 70000 },
  },
  treasury,
  livestock: null,
  ...(author ? { author: AUTHOR, recorded_by: { pseudo: AUTHOR } } : {}),
})

const RIGHTS = { success: true, province: { id: 3, name: 'Artois' }, can_record: true, today: '2026-05-10', first_day: '2026-05-03', read: { id: 3, name: 'Artois' }, past_mandates: [] }
const MANDATE = { id: 11, in_office_from: '2026-05-03', mid_at: '2026-06-02', end_at: '2026-07-02', ended_at: null }
const REGISTRY = {
  success: true,
  province: { id: 3, name: 'Artois' },
  today: '2026-05-10',
  read_only: false,
  detail_from: '2026-05-02',
  mandate: MANDATE,
  days: [
    { day: '2026-05-08', treasury: 900000, totals: {}, author: AUTHOR },
    { day: '2026-05-07', treasury: 850000, totals: {}, author: AUTHOR },
    { day: '2026-04-01', treasury: 100000, totals: {}, author: AUTHOR },
  ],
  reports: [{ day: '2026-05-08', report: bilan(900000, { products: 120000 }) }, { day: '2026-05-07', report: bilan(850000) }],
  births: [],
  prices: [{ id: 1, effective_from: '2026-05-01', prices: { maize: 2 }, editable: false }],
}
// Les bilans ont passé la mi-mandat : celui du 02/06 (la date) n'entre pas dans la somme.
const AFTER_MID = {
  ...REGISTRY,
  today: '2026-06-05',
  days: [
    { day: '2026-06-02', treasury: 1000000, totals: {} },
    { day: '2026-05-08', treasury: 900000, totals: {} },
    { day: '2026-05-07', treasury: 850000, totals: {} },
  ],
  reports: [
    { day: '2026-06-02', report: bilan(1000000, { products: 999000 }) },
    { day: '2026-05-08', report: bilan(900000, { products: 120000 }) },
    { day: '2026-05-07', report: bilan(850000) },
  ],
  births: [
    { id: 1, born_on: '2026-05-02', species: 'cow', ingredient: 'maize', quantity: 1, taken: 9, wasted: 0 },
    { id: 2, born_on: '2026-05-20', species: 'cow', ingredient: 'maize', quantity: 2, taken: 9, wasted: 0 },
    { id: 3, born_on: '2026-06-02', species: 'cow', ingredient: 'maize', quantity: 1, taken: 9, wasted: 0 },
  ],
}
const PAST_RIGHTS = {
  ...RIGHTS, province: null, read: null,
  past_mandates: [{ id: 11, province: { id: 3, name: 'Artois' }, office_key: 'leader', office_label: { fr: 'Comte', en: 'Count' }, in_office_from: '2026-05-03', holds_until: '2026-05-11' }],
}
const pastOf = (extra = {}) => ({
  ...REGISTRY, read_only: true, today: '2026-12-01', detail_from: '2026-05-03', mandate: { ...MANDATE, ended_at: '2026-05-11' },
  days: REGISTRY.days.slice(0, 2), ...extra,
})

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
  useAuthStore().$patch({ user: { characters: [{ id: 7, pseudo: PSEUDO }] }, token: 'jeton' })
  serve(server)
  const i18n = createI18n({ legacy: false, locale, messages: { fr: readLocale('fr'), en: readLocale('en') } })
  const w = mount(EconomyFinanceRegistry, { global: { plugins: [i18n], stubs: { 'v-icon': true, RouterLink: { template: '<a><slot /></a>' } } } })
  await flushPromises()
  return w
}

const find = (w, id) => w.find(`[data-testid="${id}"]`)
// Les milliers français sont séparés par une espace fine insécable : on compare avec des espaces simples.
const plain = text => text.replace(/\s/g, ' ')
const copied = () => navigator.clipboard.writeText.mock.calls.at(-1)[0].replace(/[^\S\n]/g, ' ')

async function exportMid(w) {
  await find(w, 'finance-bilan-export-mid').trigger('click')
  await flushPromises()
  return copied()
}

beforeEach(() => {
  vi.clearAllMocks()
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue() } })
})

describe('Règle 4 — la page s\'ouvre et navigue', () => {
  it('s\'ouvre sur le dernier jour inscrit', async () => {
    const w = await mountPage()
    expect(find(w, 'finance-day-label').text()).toContain(formatGameDay('2026-05-08', 'fr'))
  })

  // Revu par Claude Code : la proposition validée (échange 45) dit « Aucun bilan inscrit » quand le registre est vide, pas le jour d'aujourd'hui.
  it('un registre vide ne montre aucun jour ni d\'export', async () => {
    const w = await mountPage({ registry: { ...REGISTRY, days: [], reports: [] } })
    expect(find(w, 'finance-day-label').text()).not.toContain(formatGameDay('2026-05-10', 'fr'))
    expect(find(w, 'finance-day-export').exists()).toBe(false)
  })

  it('▶ avance jour par jour, jours vides compris, et s\'arrête à aujourd\'hui ; ◀ revient par les mêmes jours', async () => {
    const w = await mountPage()
    const label = () => find(w, 'finance-day-label').text()
    const next = find(w, 'finance-day-next')
    expect(next.element.disabled).toBe(false)
    await next.trigger('click')
    expect(label()).toContain(formatGameDay('2026-05-09', 'fr'))
    expect(next.element.disabled).toBe(false)
    await next.trigger('click')
    expect(label()).toContain(formatGameDay('2026-05-10', 'fr'))
    expect(next.element.disabled).toBe(true)

    const previous = find(w, 'finance-day-previous')
    await previous.trigger('click')
    await previous.trigger('click')
    await previous.trigger('click')
    expect(label()).toContain(formatGameDay('2026-05-07', 'fr'))
    await previous.trigger('click')
    expect(label()).toContain(formatGameDay('2026-05-06', 'fr'))
  })

  it('un mandat passé ne dépasse pas son dernier jour (la veille de la fin)', async () => {
    const w = await mountPage({ rights: PAST_RIGHTS, past: pastOf() })
    const label = () => find(w, 'finance-day-label').text()
    const next = find(w, 'finance-day-next')
    await next.trigger('click')
    expect(label()).toContain(formatGameDay('2026-05-09', 'fr'))
    expect(next.element.disabled).toBe(false)
    await next.trigger('click')
    expect(label()).toContain(formatGameDay('2026-05-10', 'fr'))
    expect(next.element.disabled).toBe(true)
  })

  it('avant le mandat, ◀ saute d\'un jour inscrit au précédent', async () => {
    const day = { success: true, day: '2026-04-01', report: bilan(100000), previous: null, births: [], prices: [] }
    const w = await mountPage({ registry: { ...REGISTRY, days: [...REGISTRY.days, { day: '2026-02-10', treasury: 5, totals: {} }] }, day })
    const previous = find(w, 'finance-day-previous')
    // 08/05 → 03/05 (cinq jours du mandat), puis directement le dernier jour inscrit d'avant (01/04), puis 10/02.
    for (let i = 0; i < 5; i += 1) await previous.trigger('click')
    expect(find(w, 'finance-day-label').text()).toContain(formatGameDay('2026-05-03', 'fr'))
    await previous.trigger('click')
    expect(find(w, 'finance-day-label').text()).toContain(formatGameDay('2026-04-01', 'fr'))
    await previous.trigger('click')
    expect(find(w, 'finance-day-label').text()).toContain(formatGameDay('2026-02-10', 'fr'))
    expect(previous.element.disabled).toBe(true)
  })
})

describe('Règle 1 et 3 — jours sans inscription et courbe, à l\'écran', () => {
  it('les jours sans bilan vont de l\'entrée en fonction à hier : leur nombre est celui des trous', async () => {
    const w = await mountPage()
    // 03/05 à 09/05 = 7 jours, dont les 7 et 8 inscrits.
    const text = find(w, 'finance-registry-gaps').text()
    expect(text).toMatch(/(?<!\d)5(?!\d)/)
    expect(text).toContain('03/05')
    expect(text).not.toContain('10/05')
    expect(text).not.toContain('08/05')
  })

  it('un point de courbe par jour inscrit qui a une trésorerie, jamais un jour sans trésorerie', async () => {
    const days = [{ day: '2026-05-08', treasury: 900000, totals: {} }, { day: '2026-05-07', treasury: null, totals: {} }, { day: '2026-05-06', treasury: 0, totals: {} }]
    const w = await mountPage({ registry: { ...REGISTRY, days, reports: [] } })
    const points = w.findAll('[data-testid^="treasury-point-"]').map(p => p.attributes('data-testid'))
    expect(points).toEqual(['treasury-point-2026-05-06', 'treasury-point-2026-05-08'])
  })
})

describe('Règle 5 — la page', () => {
  it('un mandat passé est en lecture seule : sa date de fin est dite, l\'âge de la dernière inscription n\'est pas montré', async () => {
    const live = await mountPage()
    expect(find(live, 'finance-registry-age').exists()).toBe(true)
    expect(find(live, 'finance-registry-readonly').exists()).toBe(false)

    const w = await mountPage({ rights: { ...PAST_RIGHTS, can_record: true }, past: pastOf() })
    expect(http.get).toHaveBeenCalledWith('characters/7/finance/mandates/11', expect.anything())
    expect(find(w, 'finance-registry-readonly').text()).toContain('11/05/1474')
    expect(find(w, 'finance-registry-age').exists()).toBe(false)
  })

  it('un refus du serveur (403) : la page de refus, sans registre', async () => {
    const w = await mountPage({ registry: 'refus' })
    expect(find(w, 'finance-registry-denied').exists()).toBe(true)
    for (const id of ['finance-registry-day', 'finance-registry-bilans', 'finance-registry-gaps', 'finance-registry-treasury']) {
      expect(find(w, id).exists()).toBe(false)
    }
    // Témoin : sans refus, le registre est là.
    expect(find(await mountPage(), 'finance-registry-day').exists()).toBe(true)
  })

  it('jamais un nom d\'auteur à l\'écran, ni dans l\'export d\'un jour ni dans celui d\'un bilan', async () => {
    const w = await mountPage({ registry: AFTER_MID })
    for (const name of [AUTHOR, PSEUDO]) {
      expect(w.text()).not.toContain(name)
      expect(w.html()).not.toContain(name)
    }
    await find(w, 'finance-day-export').trigger('click')
    await flushPromises()
    const day = copied()
    expect(await exportMid(w)).not.toContain(AUTHOR)
    expect(day).not.toContain(AUTHOR)
    expect(day).not.toContain(PSEUDO)
    expect(copied()).not.toContain(PSEUDO)
    expect(navigator.clipboard.writeText).toHaveBeenCalledTimes(2)
  })
})

describe('Règle 2 — bilans à l\'écran', () => {
  it('avant la date : en attente avec les jours qui restent, sans export ; la veille : 1 jour ; le jour même : prêt', async () => {
    const w = await mountPage()
    expect(find(w, 'finance-bilan-mid').text()).toMatch(/\b23\b/)
    expect(find(w, 'finance-bilan-export-mid').exists()).toBe(false)
    expect(find(w, 'finance-bilan-export-end').exists()).toBe(false)

    const eve = await mountPage({ registry: { ...AFTER_MID, today: '2026-06-01' } })
    expect(find(eve, 'finance-bilan-mid').text()).not.toMatch(/\b23\b/)
    expect(find(eve, 'finance-bilan-export-mid').exists()).toBe(false)

    const same = await mountPage({ registry: { ...AFTER_MID, today: '2026-06-02' } })
    expect(find(same, 'finance-bilan-export-mid').exists()).toBe(true)
    expect(find(same, 'finance-bilan-export-end').exists()).toBe(false)
  })

  it('après la date : la somme des jours inscrits, la date exclue, et la couverture', async () => {
    const w = await mountPage({ registry: AFTER_MID })
    const text = plain(find(w, 'finance-bilan-mid').text())
    // Produits : 1 050,00 + 1 250,00 = 2 300,00 ; charges 800,00 ; résultat 1 500,00. Le 02/06 (9 990,00 + 50,00) n'y est pas.
    expect(text).toContain('2 300,00')
    expect(text).toContain('800,00')
    expect(text).toContain('1 500,00')
    expect(text).not.toContain('10 040,00')
    expect(text).toMatch(/\b2\b.*\b30\b/)
    // Ventes d'animaux : 2 x 50,00.
    expect(text).toContain('100,00')
  })

  // Revu par Claude Code : décision de Greg (19/12), sans compte 702 la ligne de ventes reste, à 0,00 écus.
  it('sans compte 702 dans la période, le bilan montre les ventes d\'animaux à 0,00', async () => {
    const reports = AFTER_MID.reports.map(r => ({ ...r, report: bilan(r.report.treasury, { sales: null }) }))
    const w = await mountPage({ registry: { ...AFTER_MID, reports } })
    expect(find(w, 'finance-bilan-mid').text()).toContain(`${SALES_LABEL} 0,00`)
    // Témoin : avec le compte 702, la ligne porte le montant (2 x 50,00).
    expect(find(await mountPage({ registry: AFTER_MID }), 'finance-bilan-mid').text()).toContain(`${SALES_LABEL} 100,00`)
  })

  it('les naissances de la période : celles dont le jour est dans la période', async () => {
    const w = await mountPage({ registry: AFTER_MID })
    const text = find(w, 'finance-bilan-births-mid').text()
    // Une seule naissance (deux bêtes, le 20/05) : ni celle d'avant l'entrée, ni celle de la date.
    expect(text).toMatch(/\b2\b/)
    expect(text).not.toMatch(/\b3\b/)
    const none = await mountPage({ registry: { ...AFTER_MID, births: [AFTER_MID.births[0], AFTER_MID.births[2]] } })
    expect(find(none, 'finance-bilan-births-mid').text()).not.toMatch(/\b[1-9]\b/)
  })
})

describe('Règle 5 — export d\'un bilan de période', () => {
  it('porte la période, la couverture, le résultat, la trésorerie, les trois sections, les ventes d\'animaux et les naissances de la période', async () => {
    const w = await mountPage({ registry: AFTER_MID })
    const text = await exportMid(w)
    // La période : du premier jour à la veille de la date.
    expect(text).toContain(formatGameDay('2026-05-03', 'fr'))
    expect(text).toContain(formatGameDay('2026-06-01', 'fr'))
    // La couverture : 2 jours sur 30.
    expect(text).toMatch(/\b2\b[^\n]*\b30\b/)
    // Le résultat, la trésorerie de début et de fin.
    expect(text).toContain('1 500,00')
    expect(text).toContain('8 500,00')
    expect(text).toContain('9 000,00')
    expect(text).not.toContain('10 000,00')
    // Les trois sections, avec leurs comptes et leurs totaux.
    for (const label of ['Ventes sur le marché', 'Achats sur le marché', 'Caisse']) expect(text).toContain(label)
    for (const total of ['2 300,00', '800,00', '1 400,00']) expect(text).toContain(total)
    // Les ventes d'animaux (2 x 50,00) et les naissances de la période (le 20/05 seulement).
    expect(text).toContain('100,00')
    expect(text).toContain('20/05')
    expect(text).not.toContain('02/05')
    expect(text).not.toContain('02/06')
  })

  it('est dans la langue de l\'interface et signé comme les autres exports', async () => {
    const fr = await exportMid(await mountPage({ registry: AFTER_MID }))
    expect(fr.endsWith(plain(SIGNATURES.fr))).toBe(true)
    expect(fr).toContain('1 500,00')

    const en = await exportMid(await mountPage({ registry: AFTER_MID, locale: 'en' }))
    expect(en.endsWith(plain(SIGNATURES.en))).toBe(true)
    expect(en).toContain('1,500.00')
    expect(en).toContain(formatGameDay('2026-05-03', 'en'))
    expect(en).not.toContain(formatGameDay('2026-05-03', 'fr'))
  })

  it('sans compte 702, l\'export porte la ligne des ventes d\'animaux à 0,00 (Greg, 19/12)', async () => {
    const reports = AFTER_MID.reports.map(r => ({ ...r, report: bilan(r.report.treasury, { sales: null }) }))
    const w = await mountPage({ registry: { ...AFTER_MID, reports } })
    expect(await exportMid(w)).toContain(`${SALES_LABEL} 0,00`)
  })

  // Revu par Claude Code : la proposition validée (échange 45, l. 57) met la ligne de couverture « quand la période est incomplète ».
  it('ne porte pas de ligne de couverture quand tous les jours de la période sont inscrits', async () => {
    const days = ['2026-05-03', '2026-05-04', '2026-05-05'].map(day => ({ day, treasury: 1000, totals: {} }))
    const past = pastOf({
      mandate: { ...MANDATE, ended_at: '2026-05-06' },
      days,
      reports: days.map(d => ({ day: d.day, report: bilan(d.treasury) })),
    })
    const w = await mountPage({ rights: PAST_RIGHTS, past })
    const text = await exportMid(w)
    // 3 jours inscrits sur 3 : pas de ligne de couverture (en italique dans l'export).
    expect(text).not.toMatch(/\[i\][^\n]*\b3\b[^\n]*\b3\b/)
  })

  it('un mandat terminé : l\'export s\'arrête à la fin du mandat, exclue', async () => {
    const w = await mountPage({ rights: PAST_RIGHTS, past: pastOf() })
    const text = await exportMid(w)
    expect(text).toContain(formatGameDay('2026-05-03', 'fr'))
    expect(text).toContain(formatGameDay('2026-05-10', 'fr'))
    expect(text).not.toContain(formatGameDay('2026-05-11', 'fr'))
    expect(text).toMatch(/\b2\b[^\n]*\b8\b/)
  })
})
