import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia, setActivePinia } from 'pinia'
import { push } from 'notivue'
import EconomyFinanceReport from '../../src/views/modules/economy/EconomyFinanceReport.vue'
import { useAuthStore } from '../../src/stores/authStore'
import { http } from '../../src/api.js'
import { readLocale } from '../helpers/readLocale'

/*
  L'écran du Bilan financier, règle par règle (décisions de Greg). Comme le Bilan des mines (Greg, 18/12/2026), la page ne montre
  pas le bilan : ce qu'il contient se lit dans l'export (« Confier au scribe »). Collages INVENTÉS : jour lu = mercredi 4 mars 1474 (2026-03-04),
  produits 3 000,00 − charges 2 000,00 = variation 1 000,00. Le serveur est simulé.
*/
vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }))
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), post: vi.fn() } }))
// Le registre est fermé au lot 1 (Greg, 18/12/2026) : ses règles s'éprouvent interrupteur ouvert (état fermé : financeRegistryClosed.test.js).
vi.mock('../../src/modules/financeRegistry.js', () => ({ REGISTRY_OPEN: true }))

// ─── Collages inventés ───────────────────────────────────────────────────────
const DAYS = { fr: ['Mercredi 4 Mars 1474', 'Vendredi 6 Mars 1474'], en: ['Wednesday 4 March 1474', 'Friday 6 March 1474'] }
const WORDS = {
  fr: { header: 'Statistiques financières', from: 'du', to: 'au', products: 'Produits', expenses: 'Charges', fluctuations: 'Variation des comptes financiers', treasury: 'Trésorerie', money: 'écus' },
  en: { header: 'Financial statistics', from: 'From', to: 'to', products: 'Products', expenses: 'Expenses', fluctuations: 'Fluctuations in financial accounts', treasury: 'Treasury', money: 'pounds' },
}
const SECTION_NAMES = ['products', 'expenses', 'fluctuations']
const CLASS_NUMBER = { products: '7', expenses: '6', fluctuations: '5' }
const ACCOUNTS = {
  fr: {
    products: [['701', 'Vente de blé', 234560], ['702', 'Taxe des quais', 65440]],
    expenses: [['611', 'Entretien des digues', 120025], ['645', 'Soldes de la garde', 79975]],
    fluctuations: [['51', 'Coffre ducal', 70000], ['52', 'Compte du port', 30000]],
  },
  en: {
    products: [['701', 'Wheat sales', 234560], ['702', 'Quay duties', 65440]],
    expenses: [['611', 'Dike upkeep', 120025], ['645', 'Guard wages', 79975]],
    fluctuations: [['51', 'Ducal chest', 70000], ['52', 'Harbour account', 30000]],
  },
}
const EVENTS = {
  fr: ['Derniers événements', 'Taxes', '', '2026-03-04 09:00 Le hameau de Val-Imaginé a payé 40 écus.', 'Marché', '', '2026-03-04 10:30 Une négociante fictive a acheté deux balles.'],
  en: ['Recent events', 'Taxes', '', '2026-03-04 09:00 The hamlet of Val-Imaginé paid 40 écus.', 'Market', '', '2026-03-04 10:30 A fictitious dealer bought two bales.'],
}
// Des comptes modestes (moins de 1 000) : les cellules du comparatif se lisent sans séparateur de milliers.
const SMALL = {
  products: [['701', 'Vente de blé', 60000], ['702', 'Taxe des quais', 25000]],
  expenses: [['611', 'Entretien des digues', 30000], ['645', 'Soldes de la garde', 15000]],
  fluctuations: [['51', 'Coffre ducal', 50000], ['52', 'Compte du port', -10000]],
}

function show(value, lang) {
  if (typeof value === 'string') return value
  const abs = Math.abs(value)
  const whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'fr' ? ' ' : ',')
  return `${value < 0 ? '-' : ''}${whole}${lang === 'fr' ? ',' : '.'}${String(abs % 100).padStart(2, '0')}`
}

function sheet({ lang = 'fr', days = [DAYS[lang][0], DAYS[lang][0]], accounts = ACCOUNTS[lang], totals = {}, treasury = 876543, header = true } = {}) {
  const w = WORDS[lang]
  const row = (...cols) => cols.join(lang === 'fr' ? '\t' : '    ')
  const out = []
  if (header) out.push(w.header, w.from, days[0], w.to, days[1])
  out.push('', `${w.treasury} : ${show(treasury, lang)} ${w.money}`, '')
  for (const name of SECTION_NAMES) {
    out.push(w[name], row('Synthèse', show(100000, lang), '50 %'))
    for (const [number, label, cents] of accounts[name]) out.push(row(number, label, show(cents, lang)))
    const sum = accounts[name].reduce((total, [, , cents]) => total + cents, 0)
    out.push(row(CLASS_NUMBER[name], 'TOTAL', show(totals[name] ?? sum, lang)), '')
  }
  out.push(...EVENTS[lang])
  return out.join('\n')
}

const LIVESTOCK = 'Actuellement, le Comté est prêt à fournir : 5 vache, 3 mouton, 0 cochon, 2 ruche.'

// ─── Montage et serveur simulé ───────────────────────────────────────────────
const ok = data => Promise.resolve({ data })
const RIGHTS = { province: { id: 3, name: 'Artois' }, can_record: true, today: '2026-03-05', first_day: '2026-03-01' }
const DAY = (extra = {}) => ({ day: '2026-03-04', recorded: null, previous: null, births: [], prices: [], ...extra })
const CREATED = { data: { status: 'created', report: { reported_on: '2026-03-04', province: 'Artois' } } }
const CONFLICT = (existing = { at: '2026-03-04T08:05:00+00:00', by_me: false }) => ({ response: { status: 409, data: { existing } } })

function serve({ rights = RIGHTS, day = DAY() } = {}) {
  http.get.mockImplementation(url => {
    if (url.endsWith('/finance')) return rights === 'panne' ? Promise.reject(new Error('panne')) : ok(rights)
    if (url.includes('/finance/days/')) return day === 'panne' ? Promise.reject(new Error('panne')) : ok(day)
    return ok({})
  })
}

const mounted = []
async function mountPage({ loggedIn = true, locale = 'fr', ...server } = {}) {
  setActivePinia(createPinia())
  if (loggedIn) useAuthStore().$patch({ user: { characters: [{ id: 7, pseudo: 'Artifice' }] }, token: 'jeton' })
  serve(server)
  const i18n = createI18n({ legacy: false, locale, messages: { fr: readLocale('fr'), en: readLocale('en') } })
  const w = mount(EconomyFinanceReport, { global: { plugins: [i18n], stubs: { 'v-icon': true } } })
  mounted.push(w)
  await flushPromises()
  return w
}

const find = (w, id) => w.find(`[data-testid="${id}"]`)
const paste = async (w, day, livestock = null) => {
  await find(w, 'finance-day').setValue(day)
  if (livestock !== null) await find(w, 'finance-livestock').setValue(livestock)
  await flushPromises()
}
const click = async (w, id) => {
  await find(w, id).trigger('click')
  await flushPromises()
}
const daysReads = () => http.get.mock.calls.filter(([url]) => url.includes('/finance/days/'))
const copied = async w => {
  const writeText = vi.fn().mockResolvedValue()
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  await click(w, 'finance-export')
  expect(writeText).toHaveBeenCalledTimes(1)
  return writeText.mock.calls[0][0]
}
const message = bb => bb.split('[spoiler]')[0]
const escape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  sessionStorage.clear()
})
afterEach(() => {
  while (mounted.length) mounted.pop().unmount()
})

describe('Règle 1 — un seul jour', () => {
  it('une période de plusieurs jours : la page dit le premier et le dernier jour, et n\'offre rien à confier au scribe', async () => {
    const w = await mountPage({ loggedIn: false })
    await paste(w, sheet())
    expect(find(w, 'finance-export').exists()).toBe(true) // le témoin : un jour, un bilan à confier
    expect(find(w, 'finance-several-days').exists()).toBe(false)
    await paste(w, sheet({ days: DAYS.fr }))
    expect(find(w, 'finance-several-days').text()).toContain('du 04/03/1474 au 06/03/1474')
    expect(find(w, 'finance-export').exists()).toBe(false)
  })

  it('plusieurs en-têtes « Statistiques financières » / « Financial statistics » : de même', async () => {
    const w = await mountPage({ loggedIn: false })
    await paste(w, `${sheet()}\n${sheet({ days: [DAYS.fr[1], DAYS.fr[1]] })}`)
    expect(find(w, 'finance-several-days').text()).toContain('du 04/03/1474 au 06/03/1474')
    expect(find(w, 'finance-export').exists()).toBe(false)
    await paste(w, `${sheet({ lang: 'en' })}\n${sheet({ lang: 'en' })}`)
    expect(find(w, 'finance-several-days').exists()).toBe(true)
    expect(find(w, 'finance-export').exists()).toBe(false)
  })

  it('un texte sans en-tête n\'est pas reconnu', async () => {
    const w = await mountPage({ loggedIn: false })
    await paste(w, sheet({ header: false }))
    expect(find(w, 'finance-not-recognised').exists()).toBe(true)
    expect(find(w, 'finance-export').exists()).toBe(false)
    expect(find(w, 'finance-several-days').exists()).toBe(false)
  })

  it('bailli : un collage de plusieurs jours n\'ouvre aucun bouton d\'inscription et ne lit aucun jour', async () => {
    const w = await mountPage()
    await paste(w, sheet({ days: DAYS.fr }))
    expect(find(w, 'finance-record').exists()).toBe(false)
    expect(daysReads()).toHaveLength(0)
    expect(http.post).not.toHaveBeenCalled()
  })
})

describe('Règle 2 — montants en centimes entiers (ce qui part au serveur)', () => {
  it('« 1,234.56 », « -350.50 », « +500.00 » (anglais) : des centimes entiers dans l\'inscription', async () => {
    http.post.mockResolvedValue(CREATED)
    const accounts = {
      ...ACCOUNTS.en,
      products: [['701', 'Wheat sales', '1,234.56'], ['702', 'Quay duties', '0.29']],
      fluctuations: [['51', 'Ducal chest', '-350.50'], ['52', 'Harbour account', '+500.00']],
    }
    const w = await mountPage()
    await paste(w, sheet({ lang: 'en', accounts, totals: { products: '1,234.85', fluctuations: '149.50' }, treasury: '12,345.67' }))
    await click(w, 'finance-record')
    expect(http.post).toHaveBeenCalledTimes(1)
    const { sections, treasury } = http.post.mock.calls[0][1].report
    expect(sections.products.accounts.map(a => a.cents)).toEqual([123456, 29])
    expect(sections.products.total).toBe(123485)
    expect(sections.fluctuations.accounts.map(a => a.cents)).toEqual([-35050, 50000])
    expect(treasury).toBe(1234567)
  })
})

describe('Règle 3 — sections et totaux', () => {
  it('une section dont la somme s\'écarte du total de plus d\'un centime : nommée, et l\'inscription est impossible (aucun POST)', async () => {
    const w = await mountPage()
    await paste(w, sheet({ totals: { expenses: 200002 } }))
    expect(find(w, 'finance-section-mismatch').text()).toContain('« Charges »')
    expect(find(w, 'finance-blocked').exists()).toBe(true)
    expect(find(w, 'finance-record').attributes('disabled')).toBeDefined()
    await click(w, 'finance-record')
    expect(http.post).not.toHaveBeenCalled()
  })

  it('l\'écart est dans l\'autre sens, ou dans une autre section : de même, la section est nommée', async () => {
    const w = await mountPage()
    await paste(w, sheet({ totals: { products: 299998 } }))
    expect(find(w, 'finance-section-mismatch').text()).toContain('« Produits »')
    await click(w, 'finance-record')
    await paste(w, sheet({ totals: { fluctuations: 100002 } }))
    expect(find(w, 'finance-section-mismatch').text()).toContain('« Variation des comptes financiers »')
    await click(w, 'finance-record')
    expect(http.post).not.toHaveBeenCalled()
  })

  it('un écart d\'un centime est accepté : pas de message, et « Inscrire au registre » envoie', async () => {
    http.post.mockResolvedValue(CREATED)
    const w = await mountPage()
    await paste(w, sheet({ totals: { expenses: 200001 } }))
    expect(find(w, 'finance-section-mismatch').exists()).toBe(false)
    expect(find(w, 'finance-blocked').exists()).toBe(false)
    expect(find(w, 'finance-record').attributes('disabled')).toBeUndefined()
    await click(w, 'finance-record')
    expect(http.post).toHaveBeenCalledTimes(1)
  })

  it('un bilan coupé, une fois corrigé, redevient inscriptible', async () => {
    http.post.mockResolvedValue(CREATED)
    const w = await mountPage()
    await paste(w, sheet({ totals: { expenses: 200002 } }))
    expect(find(w, 'finance-record').attributes('disabled')).toBeDefined()
    await paste(w, sheet())
    expect(find(w, 'finance-record').attributes('disabled')).toBeUndefined()
    await click(w, 'finance-record')
    expect(http.post).toHaveBeenCalledTimes(1)
  })

  it('produits − charges écarté de la variation de plus d\'un centime : une alerte, mais le bilan se confie et s\'inscrit', async () => {
    http.post.mockResolvedValue(CREATED)
    const shifted = delta => ({ ...ACCOUNTS.fr, fluctuations: [['51', 'Coffre ducal', 70000 + delta], ['52', 'Compte du port', 30000]] })
    const w = await mountPage()
    await paste(w, sheet({ accounts: shifted(1) })) // un centime : toléré
    expect(find(w, 'finance-result-alert').exists()).toBe(false)
    await paste(w, sheet({ accounts: shifted(2) }))
    expect(find(w, 'finance-result-alert').exists()).toBe(true)
    expect(find(w, 'finance-section-mismatch').exists()).toBe(false)
    expect(message(await copied(w))).toContain('Résultat du jour : 1\u202f000,00 écus')
    expect(find(w, 'finance-record').attributes('disabled')).toBeUndefined()
    await click(w, 'finance-record')
    expect(http.post).toHaveBeenCalledTimes(1)
  })
})

describe('Règle 4 — ce qui part au serveur', () => {
  it('sans compte : aucun appel, ni lecture ni écriture (collage, cheptel, export, vider)', async () => {
    const w = await mountPage({ loggedIn: false })
    await paste(w, sheet(), LIVESTOCK)
    expect(find(w, 'finance-export').exists()).toBe(true)
    await copied(w)
    await click(w, 'finance-clear')
    expect(find(w, 'finance-export').exists()).toBe(false)
    expect(http.get).not.toHaveBeenCalled()
    expect(http.post).not.toHaveBeenCalled()
  })

  it('l\'inscription envoie l\'analyse seule : jamais le texte collé, jamais les derniers événements ni leurs lignes', async () => {
    http.post.mockResolvedValue(CREATED)
    const w = await mountPage()
    const text = sheet()
    await paste(w, text, LIVESTOCK)
    expect(message(await copied(w))).toContain('Val-Imaginé') // l'export les porte : le témoin
    await click(w, 'finance-record')
    expect(http.post).toHaveBeenCalledTimes(1)
    const [url, body] = http.post.mock.calls[0]
    expect(url).toBe('characters/7/finance/reports')
    expect(Object.keys(body).sort()).toEqual(['report', 'reported_on'])
    expect(body.reported_on).toBe('2026-03-04')
    expect(Object.keys(body.report).sort()).toEqual(['lang', 'livestock', 'parser', 'sections', 'treasury'])
    const json = JSON.stringify(body)
    for (const leaked of ['Val-Imaginé', 'négociante', 'Taxes', 'Marché', 'Derniers', 'Statistiques', 'Synthèse', 'TOTAL', 'Actuellement', 'Comté']) expect(json).not.toContain(leaked)
    expect(body.report.sections.products.accounts[0]).toEqual({ number: '701', label: 'Vente de blé', cents: 234560 })
  })

  it('le cheptel n\'est envoyé que collé et reconnu ; sinon livestock vaut null', async () => {
    const recordWith = async livestock => {
      http.post.mockReset()
      http.post.mockResolvedValue(CREATED)
      const w = await mountPage()
      await paste(w, sheet(), livestock)
      await click(w, 'finance-record')
      expect(http.post).toHaveBeenCalledTimes(1)
      return http.post.mock.calls[0][1].report.livestock
    }
    expect(await recordWith(LIVESTOCK)).toEqual({ cow: 5, sheep: 3, pig: 0, bees: 2 })
    expect(await recordWith(null)).toBeNull()
    expect(await recordWith('Un texte qui n\'a rien du cheptel.')).toBeNull()
    expect(await recordWith('   ')).toBeNull()
  })

  it('confirm_replace n\'est envoyé qu\'après la confirmation dans la fenêtre de remplacement', async () => {
    http.post.mockRejectedValueOnce(CONFLICT()).mockResolvedValueOnce({ data: { status: 'replaced', report: { reported_on: '2026-03-04', province: 'Artois' } } })
    const w = await mountPage()
    await paste(w, sheet(), LIVESTOCK)
    await click(w, 'finance-record')
    expect(http.post).toHaveBeenCalledTimes(1)
    expect('confirm_replace' in http.post.mock.calls[0][1]).toBe(false)
    expect(find(w, 'finance-replace-modal').exists()).toBe(true)
    await flushPromises()
    expect(http.post).toHaveBeenCalledTimes(1) // la fenêtre attend : rien ne repart seul
    await click(w, 'finance-replace-confirm')
    expect(http.post).toHaveBeenCalledTimes(2)
    expect(http.post.mock.calls[1][1]).toEqual({ ...http.post.mock.calls[0][1], confirm_replace: true })
    expect(find(w, 'finance-replace-modal').exists()).toBe(false)
  })

  const storages = () => [localStorage, sessionStorage].map(s => Array.from({ length: s.length }, (_, i) => `${s.key(i)}=${s.getItem(s.key(i))}`).join('\n')).join('\n--\n')

  it.each([['avec un compte', true], ['sans compte', false]])('rien n\'est écrit dans le navigateur (%s)', async (_, loggedIn) => {
    http.post.mockResolvedValue(CREATED)
    const w = await mountPage({ loggedIn })
    const before = { storages: storages(), cookie: document.cookie }
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    try {
      await paste(w, sheet(), LIVESTOCK)
      expect(find(w, 'finance-export').exists()).toBe(true)
      if (loggedIn) await click(w, 'finance-record')
      await copied(w)
      await click(w, 'finance-clear')
      if (loggedIn) expect(http.post).toHaveBeenCalledTimes(1) // l'inscription a bien eu lieu
      expect(setItem).not.toHaveBeenCalled()
      expect({ storages: storages(), cookie: document.cookie }).toEqual(before)
    } finally {
      setItem.mockRestore()
    }
  })

  it('la page s\'ouvre vide : un collage d\'une visite n\'est pas retrouvé à la suivante', async () => {
    const first = await mountPage({ loggedIn: false })
    await paste(first, sheet(), LIVESTOCK)
    first.unmount()
    mounted.pop()
    const second = await mountPage({ loggedIn: false })
    expect(find(second, 'finance-day').element.value).toBe('')
    expect(find(second, 'finance-livestock').element.value).toBe('')
    expect(find(second, 'finance-export').exists()).toBe(false)
  })
})

describe('Règle 5 — qui inscrit, et quels jours', () => {
  it('la plaque d\'inscription n\'existe que si le serveur dit can_record: true', async () => {
    const yes = await mountPage()
    await paste(yes, sheet())
    expect(find(yes, 'finance-registry').exists()).toBe(true)
    expect(find(yes, 'finance-record').exists()).toBe(true)
    const no = await mountPage({ rights: { ...RIGHTS, can_record: false } })
    await paste(no, sheet())
    expect(find(no, 'finance-registry').exists()).toBe(false)
    expect(find(no, 'finance-record').exists()).toBe(false)
    expect(find(no, 'finance-export').exists()).toBe(true)
    expect(find(no, 'finance-unavailable').exists()).toBe(false)
  })

  it('un compte sans droit d\'inscrire : aucune lecture du jour (ni écart, ni naissances)', async () => {
    const w = await mountPage({ rights: { ...RIGHTS, can_record: false } })
    await paste(w, sheet())
    expect(daysReads()).toHaveLength(0)
  })

  it('le premier jour permis et le dernier (« aujourd\'hui ») sont permis : bouton, et lecture du jour', async () => {
    for (const rights of [{ ...RIGHTS, first_day: '2026-03-04' }, { ...RIGHTS, today: '2026-03-04' }]) {
      http.get.mockReset()
      const w = await mountPage({ rights })
      await paste(w, sheet())
      expect(find(w, 'finance-out-of-term').exists()).toBe(false)
      expect(find(w, 'finance-record').exists()).toBe(true)
      expect(daysReads().map(([url]) => url)).toEqual(['characters/7/finance/days/2026-03-04'])
    }
  })

  it('la veille du premier jour permis : pas de bouton, le premier jour permis est dit, aucune lecture du jour', async () => {
    const w = await mountPage({ rights: { ...RIGHTS, first_day: '2026-03-05', today: '2026-03-10' } })
    await paste(w, sheet())
    expect(find(w, 'finance-out-of-term').text()).toContain('05/03/1474')
    expect(find(w, 'finance-record').exists()).toBe(false)
    expect(find(w, 'finance-export').exists()).toBe(true)
    expect(daysReads()).toHaveLength(0)
    expect(http.post).not.toHaveBeenCalled()
  })

  it('le lendemain d\'« aujourd\'hui » : pas de bouton, le premier jour permis est dit, aucune lecture du jour', async () => {
    const w = await mountPage({ rights: { ...RIGHTS, first_day: '2026-03-01', today: '2026-03-03' } })
    await paste(w, sheet())
    expect(find(w, 'finance-out-of-term').text()).toContain('01/03/1474')
    expect(find(w, 'finance-record').exists()).toBe(false)
    expect(daysReads()).toHaveLength(0)
    expect(http.post).not.toHaveBeenCalled()
  })

  it('le serveur ne répond pas à GET …/finance : le bilan se confie toujours au scribe, sans plaque, et la page le dit', async () => {
    const w = await mountPage({ rights: 'panne' })
    await paste(w, sheet())
    expect(find(w, 'finance-unavailable').text()).toContain('Le registre est indisponible')
    expect(find(w, 'finance-registry').exists()).toBe(false)
    expect(find(w, 'finance-record').exists()).toBe(false)
    expect(message(await copied(w))).toContain('Résultat du jour : 1\u202f000,00 écus')
    expect(daysReads()).toHaveLength(0)
    expect(http.post).not.toHaveBeenCalled()
  })
})

describe('Règle 6 — un jour déjà inscrit', () => {
  it('la page dit la date et l\'heure de l\'inscription en place, jamais un nom ; « par vous » seulement si by_me', async () => {
    const recorded = { at: '2026-03-04T08:05:00+00:00', by_me: false, by: 'Gaspard Inventé', character: { pseudo: 'Gaspard Inventé' } }
    const other = await mountPage({ day: DAY({ recorded }) })
    await paste(other, sheet())
    const line = find(other, 'finance-already').text()
    expect(line).toBe('Ce jour est déjà inscrit au registre, le 04/03/2026 à 09:05.')
    expect(line).not.toContain('par vous')
    expect(line).not.toContain('Gaspard')

    const mine = await mountPage({ day: DAY({ recorded: { ...recorded, by_me: true } }) })
    await paste(mine, sheet())
    expect(find(mine, 'finance-already').text()).toBe('Ce jour est déjà inscrit au registre, par vous, le 04/03/2026 à 09:05.')
    expect(find(mine, 'finance-already').text()).not.toContain('Gaspard')
  })

  it('l\'heure est celle de Paris et la date aussi : 23 h 30 UTC passe au lendemain', async () => {
    const w = await mountPage({ day: DAY({ recorded: { at: '2026-03-04T23:30:00+00:00', by_me: false } }) })
    await paste(w, sheet())
    expect(find(w, 'finance-already').text()).toContain('le 05/03/2026 à 00:30')
  })

  it('en anglais aussi, et rien n\'est dit sans inscription en place', async () => {
    const w = await mountPage({ locale: 'en', day: DAY({ recorded: { at: '2026-03-04T08:05:00+00:00', by_me: true } }) })
    await paste(w, sheet({ lang: 'en' }))
    expect(find(w, 'finance-already').text()).toBe('This day is already recorded in the register, by you, on 04/03/2026 at 09:05.')
    const empty = await mountPage()
    await paste(empty, sheet())
    expect(find(empty, 'finance-already').exists()).toBe(false)
  })

  it('un 409 ouvre la fenêtre de remplacement, qui dit la date et l\'heure, jamais un nom', async () => {
    http.post.mockRejectedValueOnce(CONFLICT({ at: '2026-03-04T08:05:00+00:00', by_me: false, by: 'Gaspard Inventé' }))
    const w = await mountPage()
    await paste(w, sheet())
    expect(find(w, 'finance-replace-modal').exists()).toBe(false)
    await click(w, 'finance-record')
    expect(find(w, 'finance-replace-modal').exists()).toBe(true)
    const text = find(w, 'finance-replace-text').text()
    expect(text).toContain('Le bilan du 04/03/1474 est déjà inscrit')
    expect(text).toContain('le 04/03/2026 à 09:05')
    expect(text).not.toContain('Vous avez')
    expect(text).not.toContain('Gaspard')
  })

  it('un 409 sur sa propre inscription : « Vous avez déjà inscrit… »', async () => {
    http.post.mockRejectedValueOnce(CONFLICT({ at: '2026-03-04T08:05:00+00:00', by_me: true }))
    const w = await mountPage()
    await paste(w, sheet())
    await click(w, 'finance-record')
    expect(find(w, 'finance-replace-text').text()).toBe('Vous avez déjà inscrit le bilan du 04/03/1474, le 04/03/2026 à 09:05. Le nouveau le remplacera ; l\'ancien reste conservé, mais n\'est plus montré.')
  })

  it.each([
    ['la croix', w => find(w, 'finance-replace-modal').find('[data-testid="modal-close"]').trigger('click')],
    ['Échap', async () => escape()],
    ['le fond', w => find(w, 'finance-replace-backdrop').trigger('click')],
  ])('fermer la fenêtre par %s n\'envoie rien', async (_, close) => {
    http.post.mockRejectedValueOnce(CONFLICT())
    const w = await mountPage()
    await paste(w, sheet())
    await click(w, 'finance-record')
    expect(find(w, 'finance-replace-modal').exists()).toBe(true)
    expect(http.post).toHaveBeenCalledTimes(1)
    await close(w)
    await flushPromises()
    expect(find(w, 'finance-replace-modal').exists()).toBe(false)
    expect(http.post).toHaveBeenCalledTimes(1)
    expect(push.success).not.toHaveBeenCalled()
  })

  it('« Remplacer » renvoie le même bilan avec confirm_replace: true', async () => {
    http.post.mockRejectedValueOnce(CONFLICT()).mockResolvedValueOnce({ data: { status: 'replaced', report: { reported_on: '2026-03-04', province: 'Artois' } } })
    const w = await mountPage()
    await paste(w, sheet(), LIVESTOCK)
    await click(w, 'finance-record')
    await click(w, 'finance-replace-confirm')
    expect(http.post).toHaveBeenCalledTimes(2)
    const [first, second] = http.post.mock.calls.map(call => call[1])
    expect(second.confirm_replace).toBe(true)
    expect(second).toEqual({ ...first, confirm_replace: true })
    expect(push.success).toHaveBeenCalledTimes(1)
  })
})

describe('Règle 7 — la veille (bailli)', () => {
  const account = (number, label, cents) => ({ number, label, cents })
  const PREVIOUS = {
    day: '2026-03-03',
    report: {
      lang: 'fr',
      sections: {
        products: { accounts: [account('701', 'Vente de blé', 50000), account('703', 'Péages anciens', 10000)], total: 60000 },
        expenses: { accounts: [account('611', 'Entretien des digues', 30000)], total: 30000 },
        fluctuations: { accounts: [account('51', 'Coffre ducal', 35000)], total: 35000 },
      },
      treasury: 800000,
      livestock: null,
    },
  }
  const MINUS = '\u2212'

  // Comme le Bilan des mines (Greg, 18/12/2026), la page ne montre pas le bilan : la veille se lit dans l'export.
  it('sans veille inscrite : aucun écart dans l\'export', async () => {
    const w = await mountPage({ day: DAY({ previous: null }) })
    await paste(w, sheet({ accounts: SMALL }))
    const body = message(await copied(w))
    expect(body).toContain('701 Vente de blé : 600,00\n') // le témoin : la ligne est là, sans veille
    expect(body).not.toMatch(/veille/i)
    expect(body).not.toContain('écart')
  })

  it('avec la veille : la veille et l\'écart de chaque compte, un compte de la veille seulement à 0 pour le jour, un compte nouveau à veille 0', async () => {
    const w = await mountPage({ day: DAY({ previous: PREVIOUS }) })
    await paste(w, sheet({ accounts: SMALL }))
    const body = message(await copied(w))
    expect(body).toContain('701 Vente de blé : 600,00 (veille : 500,00, écart : +100,00)')
    expect(body).toContain('702 Taxe des quais : 250,00 (veille : 0,00, écart : +250,00)')
    expect(body).toContain(`703 Péages anciens : 0,00 (veille : 100,00, écart : ${MINUS}100,00)`)
    expect(body.split('\n').filter(line => /^70\d /.test(line))).toHaveLength(3)
    expect(body).toContain('611 Entretien des digues : 300,00 (veille : 300,00, écart : 0,00)')
    expect(body).toContain('645 Soldes de la garde : 150,00 (veille : 0,00, écart : +150,00)')
    expect(body).toContain('51 Coffre ducal : 500,00 (veille : 350,00, écart : +150,00)')
    expect(body).toContain(`52 Compte du port : ${MINUS}100,00 (veille : 0,00, écart : ${MINUS}100,00)`)
  })

  it('le résultat de la veille (produits − charges de la veille, pas sa variation) et son écart avec le jour', async () => {
    const w = await mountPage({ day: DAY({ previous: PREVIOUS }) })
    await paste(w, sheet({ accounts: SMALL }))
    const body = message(await copied(w))
    expect(body).toContain('Résultat du jour : 400,00 écus')
    expect(body).toContain('Veille : 300,00 écus · écart : +100,00 écus')
  })

  it('un compte sans droit d\'inscrire n\'a pas la veille', async () => {
    const w = await mountPage({ rights: { ...RIGHTS, can_record: false }, day: DAY({ previous: PREVIOUS }) })
    await paste(w, sheet({ accounts: SMALL }))
    expect(message(await copied(w))).not.toMatch(/veille/i)
  })

  it('le bailli : « Confier au scribe » attend le contexte du jour, pour ne pas partir sans la veille', async () => {
    let answer
    http.get.mockImplementation(url => {
      if (url.endsWith('/finance')) return ok(RIGHTS)
      if (url.includes('/finance/days/')) return new Promise(resolve => { answer = resolve })
      return ok({})
    })
    setActivePinia(createPinia())
    useAuthStore().$patch({ user: { characters: [{ id: 7, pseudo: 'Artifice' }] }, token: 'jeton' })
    const i18n = createI18n({ legacy: false, locale: 'fr', messages: { fr: readLocale('fr'), en: readLocale('en') } })
    const w = mount(EconomyFinanceReport, { global: { plugins: [i18n], stubs: { 'v-icon': true } } })
    mounted.push(w)
    await flushPromises()
    await paste(w, sheet({ accounts: SMALL }))
    expect(find(w, 'finance-export').attributes('disabled')).toBeDefined()
    answer({ data: DAY({ previous: PREVIOUS }) })
    await flushPromises()
    expect(find(w, 'finance-export').attributes('disabled')).toBeUndefined()
    expect(message(await copied(w))).toContain('Veille : 300,00 écus')
  })
})

describe('Règle 8 — l\'export (« Confier au scribe »)', () => {
  it('il ne fait que copier : aucun appel au serveur', async () => {
    http.post.mockResolvedValue(CREATED)
    const w = await mountPage({ day: DAY() })
    await paste(w, sheet(), LIVESTOCK)
    http.get.mockClear()
    const bb = await copied(w)
    expect(bb).toContain('[b]Bilan financier du mercredi 4 mars 1474[/b]')
    expect(http.get).not.toHaveBeenCalled()
    expect(http.post).not.toHaveBeenCalled()
    expect(push.success).toHaveBeenCalledTimes(1)
  })

  it('sans compte aussi : aucun appel', async () => {
    const w = await mountPage({ loggedIn: false })
    await paste(w, sheet())
    expect(await copied(w)).toContain('Bilan financier')
    expect(http.get).not.toHaveBeenCalled()
    expect(http.post).not.toHaveBeenCalled()
  })

  it('l\'interface anglaise, un collage français : export en anglais, intitulés tels que collés', async () => {
    const w = await mountPage({ loggedIn: false, locale: 'en' })
    await paste(w, sheet())
    const body = message(await copied(w))
    expect(body).toContain('[b]Financial report for Wednesday 4 March 1474[/b]')
    expect(body).toContain("Day's result: 1,000.00 écus")
    expect(body).toContain('[b]Expenses[/b]')
    expect(body).toContain('701 Vente de blé: 2,345.60')
    expect(body).not.toContain('Bilan financier')
    expect(body).not.toContain('Résultat du jour')
    expect(body).not.toContain('[b]Charges[/b]')
  })

  it('l\'interface française, un collage anglais : export en français, intitulés tels que collés', async () => {
    const w = await mountPage({ loggedIn: false, locale: 'fr' })
    await paste(w, sheet({ lang: 'en' }))
    const body = message(await copied(w))
    expect(body).toContain('[b]Bilan financier du mercredi 4 mars 1474[/b]')
    expect(body).toContain('Résultat du jour : 1\u202f000,00 écus')
    expect(body).toContain('[b]Charges[/b]')
    expect(body).toContain('701 Wheat sales : 2\u202f345,60')
    expect(body).not.toContain('Financial report')
    expect(body).not.toContain("Day's result")
  })

  it('il contient les derniers événements tels que collés', async () => {
    const w = await mountPage({ loggedIn: false })
    await paste(w, sheet())
    const body = message(await copied(w))
    expect(body).toContain('[i]Taxes[/i]\n2026-03-04 09:00 Le hameau de Val-Imaginé a payé 40 écus.')
    expect(body).toContain('[i]Marché[/i]\n2026-03-04 10:30 Une négociante fictive a acheté deux balles.')
  })

  it('sans bailli (ni compte, ni droit) : ni la veille ni les naissances', async () => {
    const withBirths = DAY({
      previous: { day: '2026-03-03', report: { lang: 'fr', sections: { products: { accounts: [], total: 0 }, expenses: { accounts: [], total: 0 }, fluctuations: { accounts: [], total: 0 } }, treasury: 0, livestock: null } },
      births: [{ id: 1, species: 'cow', quantity: 2, born_on: '2026-03-04', ingredient: 'wheat', taken: 3 }],
      prices: [{ effective_from: '2026-03-01', prices: { maize: null, wheat: 10, marjoram: null, elderberry: null } }],
    })
    for (const server of [{ loggedIn: false }, { rights: { ...RIGHTS, can_record: false }, day: withBirths }]) {
      const w = await mountPage(server)
      await paste(w, sheet({ accounts: SMALL }))
      const body = message(await copied(w))
      expect(body).not.toMatch(/veille/i)
      expect(body).not.toContain('naissances')
      expect(body).not.toContain('Vache')
    }
  })

  it('bailli, veille non inscrite : pas de veille dans l\'export', async () => {
    const w = await mountPage({ day: DAY({ previous: null }) })
    await paste(w, sheet({ accounts: SMALL }))
    expect(daysReads()).toHaveLength(1) // le témoin : le jour a bien été lu
    expect(message(await copied(w))).not.toMatch(/veille/i)
  })

  it('bailli, veille inscrite et naissances du jour : l\'export les contient', async () => {
    const day = DAY({
      previous: {
        day: '2026-03-03',
        report: {
          lang: 'fr',
          sections: {
            products: { accounts: [{ number: '701', label: 'Vente de blé', cents: 50000 }], total: 50000 },
            expenses: { accounts: [{ number: '611', label: 'Entretien des digues', cents: 30000 }], total: 30000 },
            fluctuations: { accounts: [{ number: '51', label: 'Coffre ducal', cents: 20000 }], total: 20000 },
          },
          treasury: 800000,
          livestock: null,
        },
      },
      births: [{ id: 1, species: 'cow', quantity: 2, born_on: '2026-03-04', ingredient: 'wheat', taken: 3 }],
      prices: [{ effective_from: '2026-03-01', prices: { maize: null, wheat: 10, marjoram: null, elderberry: null } }],
    })
    const w = await mountPage({ day })
    await paste(w, sheet({ accounts: SMALL }))
    const body = message(await copied(w))
    expect(body).toContain('Veille : 200,00 écus · écart : +200,00 écus')
    expect(body).toContain('701 Vente de blé : 600,00 (veille : 500,00, écart : +100,00)')
    expect(body).toContain('[b]Les naissances du jour[/b]')
    expect(body).toContain('Vache × 2 : 30 écus')
  })

  it('bailli, mais la lecture du jour échoue : l\'export part sans veille ni naissances', async () => {
    const w = await mountPage({ day: 'panne' })
    await paste(w, sheet({ accounts: SMALL }))
    expect(daysReads()).toHaveLength(1) // la lecture a bien été tentée
    const body = message(await copied(w))
    expect(body).not.toMatch(/veille/i)
    expect(body).not.toContain('naissances')
  })
})
