import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia, setActivePinia } from 'pinia'
import { push } from 'notivue'
import EconomyFinanceReport from '../../src/views/modules/economy/EconomyFinanceReport.vue'
import { useAuthStore } from '../../src/stores/authStore'
import { http } from '../../src/api.js'
import { readLocale } from '../helpers/readLocale'
import { DAY_FR, DAY_EN, WEEK_FR, CUT_FR, SHIFTED_FR, LIVESTOCK_FR, PREVIOUS } from './financeFixtures'

/*
  Le Bilan financier (Salle des comptes, partie Finances, 17/12/2026) : collage lu dans le navigateur, confié au scribe ; avec un
  compte, le BAILLI seul inscrit le jour au Registre financier. 🔴 Seule l'analyse part au serveur, jamais le texte ni les événements.
  Collages inventés (financeFixtures.js).
*/
vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }))
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), post: vi.fn() } }))
// Le registre est fermé au lot 1 (Greg, 18/12/2026) : ses règles s'éprouvent interrupteur ouvert (état fermé : financeRegistryClosed.test.js).
vi.mock('../../src/modules/financeRegistry.js', () => ({ REGISTRY_OPEN: true }))

const ok = data => Promise.resolve({ data })
const RIGHTS = { province: { id: 3, name: 'Artois' }, can_record: true, today: '2026-03-05', first_day: '2026-03-01' }
const DAY = (extra = {}) => ({ day: '2026-03-03', recorded: null, previous: null, births: [], prices: [], ...extra })

function serve({ rights = RIGHTS, day = DAY() } = {}) {
  http.get.mockImplementation(url => {
    if (url.endsWith('/finance')) return rights === 'panne' ? Promise.reject(new Error('panne')) : ok(rights)
    if (url.includes('/finance/days/')) return ok(day)
    return ok({})
  })
}

async function mountPage({ loggedIn = true, locale = 'fr', ...server } = {}) {
  setActivePinia(createPinia())
  if (loggedIn) useAuthStore().$patch({ user: { characters: [{ id: 7, pseudo: 'Artifice' }] }, token: 'jeton' })
  serve(server)
  const i18n = createI18n({ legacy: false, locale, messages: { fr: readLocale('fr'), en: readLocale('en') } })
  const w = mount(EconomyFinanceReport, { global: { plugins: [i18n], stubs: { 'v-icon': true } } })
  await flushPromises()
  return w
}

const find = (w, id) => w.find(`[data-testid="${id}"]`)
const exported = async w => {
  navigator.clipboard.writeText.mockClear()
  await find(w, 'finance-export').trigger('click')
  await flushPromises()
  return navigator.clipboard.writeText.mock.calls[0][0]
}
const paste = async (w, day, livestock = null) => {
  await find(w, 'finance-day').setValue(day)
  if (livestock !== null) await find(w, 'finance-livestock').setValue(livestock)
  await flushPromises()
}

beforeEach(() => {
  vi.clearAllMocks()
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue() } })
})

describe('Bilan financier — sans compte', () => {
  it('comme le Bilan des mines, la page ne montre pas le bilan : « Confier au scribe » le met en forme ; rien n\'est envoyé', async () => {
    const w = await mountPage({ loggedIn: false })
    expect(find(w, 'finance-export').exists()).toBe(false)
    await paste(w, DAY_FR, LIVESTOCK_FR)
    expect(w.text()).not.toContain('Résultat du jour')
    expect(w.text()).not.toContain('Bourg-Fictif')
    const bb = (await exported(w)).split('[spoiler]')[0]
    expect(bb).toContain('Résultat du jour : 149,50 écus')
    expect(bb).toContain('12\u202f345,67')
    expect(bb).toContain('Vache')
    expect(bb).toContain('Bourg-Fictif')
    expect(find(w, 'finance-registry').exists()).toBe(false)
    expect(find(w, 'finance-with-account').exists()).toBe(true)
    expect(http.get).not.toHaveBeenCalled()
    expect(http.post).not.toHaveBeenCalled()
  })

  it('« Confier au scribe » copie le bilan, collages repliés compris', async () => {
    const w = await mountPage({ loggedIn: false })
    await paste(w, DAY_FR)
    await find(w, 'finance-export').trigger('click')
    await flushPromises()
    const bb = navigator.clipboard.writeText.mock.calls[0][0]
    expect(bb).toContain('[b]Bilan financier du mardi 3 mars 1474[/b]')
    expect(bb).toContain('Résultat du jour : 149,50 écus')
    expect(push.success).toHaveBeenCalled()
  })

  it('plusieurs jours, texte inconnu, section coupée, résultat décalé : le message qui convient', async () => {
    const w = await mountPage({ loggedIn: false })
    await paste(w, WEEK_FR)
    expect(find(w, 'finance-several-days').text()).toContain('du 03/03/1474 au 05/03/1474')
    expect(find(w, 'finance-export').exists()).toBe(false)
    await paste(w, 'Rien de tout cela')
    expect(find(w, 'finance-not-recognised').exists()).toBe(true)
    await paste(w, CUT_FR)
    expect(find(w, 'finance-section-mismatch').text()).toContain('« Charges »')
    await paste(w, SHIFTED_FR)
    expect(find(w, 'finance-section-mismatch').exists()).toBe(false)
    expect(find(w, 'finance-result-alert').exists()).toBe(true)
  })

  it('« Vider les cases » efface les deux collages', async () => {
    const w = await mountPage({ loggedIn: false })
    await paste(w, DAY_FR, LIVESTOCK_FR)
    await find(w, 'finance-clear').trigger('click')
    await flushPromises()
    expect(find(w, 'finance-day').element.value).toBe('')
    expect(find(w, 'finance-livestock').element.value).toBe('')
    expect(find(w, 'finance-export').exists()).toBe(false)
  })

  it('l\'interface en anglais, un collage français : intitulés tels que collés, et le dire', async () => {
    const w = await mountPage({ loggedIn: false, locale: 'en' })
    await paste(w, DAY_FR)
    expect(find(w, 'finance-labels-as-pasted').exists()).toBe(true)
    expect((await exported(w)).split('[spoiler]')[0]).toContain('Ventes au marché')
  })
})

describe('Bilan financier — le bailli et le registre', () => {
  it('inscrit l\'analyse seule : ni texte collé, ni événements', async () => {
    http.post.mockResolvedValue({ data: { status: 'created', report: { reported_on: '2026-03-03', province: 'Artois' } } })
    const w = await mountPage()
    await paste(w, DAY_FR, LIVESTOCK_FR)
    expect(find(w, 'finance-target').text()).toBe('Ce bilan sera inscrit au registre : Artois, le 03/03/1474.')
    await find(w, 'finance-record').trigger('click')
    await flushPromises()
    const [url, body] = http.post.mock.calls[0]
    expect(url).toBe('characters/7/finance/reports')
    expect(body.reported_on).toBe('2026-03-03')
    expect(body.confirm_replace).toBeUndefined()
    expect(body.report.livestock).toEqual({ cow: 4, sheep: 0, pig: 2, bees: 1 })
    expect(JSON.stringify(body)).not.toContain('Bourg-Fictif')
    expect(JSON.stringify(body)).not.toContain('Statistiques')
    expect(push.success).toHaveBeenCalledWith('Bilan du 03/03/1474 inscrit au registre (Artois).')
  })

  it('un jour déjà inscrit : la fenêtre de remplacement, puis confirm_replace', async () => {
    http.post
      .mockRejectedValueOnce({ response: { status: 409, data: { existing: { at: '2026-03-03T17:30:00+00:00', by_me: false } } } })
      .mockResolvedValueOnce({ data: { status: 'replaced', report: { reported_on: '2026-03-03', province: 'Artois' } } })
    const w = await mountPage()
    await paste(w, DAY_FR)
    await find(w, 'finance-record').trigger('click')
    await flushPromises()
    const text = find(w, 'finance-replace-text').text()
    expect(text).toContain('18:30')
    expect(text).not.toContain('Vous avez')
    await find(w, 'finance-replace-confirm').trigger('click')
    await flushPromises()
    expect(http.post.mock.calls[1][1].confirm_replace).toBe(true)
    expect(find(w, 'finance-replace-modal').exists()).toBe(false)
    expect(push.success.mock.calls[0][0]).toContain('reste conservé')
  })

  it('le jour déjà inscrit est dit, avec « par vous » quand c\'est le sien', async () => {
    const w = await mountPage({ day: DAY({ recorded: { at: '2026-03-03T08:05:00+00:00', by_me: true } }) })
    await paste(w, DAY_FR)
    expect(find(w, 'finance-already').text()).toContain('par vous')
  })

  it('la plaque du registre n\'apparaît qu\'une fois un bilan lu, comme celle des mines, et son titre se lit au niveau 2', async () => {
    const w = await mountPage()
    expect(find(w, 'finance-registry').exists()).toBe(false)
    await paste(w, DAY_FR)
    const heading = find(w, 'finance-registry').find('#finance-registry-title')
    expect(heading.attributes('aria-level')).toBe('2')
    expect(heading.text()).toContain('Registre financier')
    expect(heading.text()).toContain('Artois')
  })

  it('la veille inscrite : l\'export porte la veille et l\'écart de chaque compte, et la ligne de la veille', async () => {
    const w = await mountPage({ day: DAY({ previous: PREVIOUS }) })
    await paste(w, DAY_FR)
    const bb = (await exported(w)).split('[spoiler]')[0]
    expect(bb).toContain('(veille : ')
    expect(bb).toMatch(/Veille : .* écart : \+199,50 écus/)
  })

  it('sans veille inscrite : pas d\'écart dans l\'export', async () => {
    const w = await mountPage()
    await paste(w, DAY_FR)
    expect((await exported(w)).split('[spoiler]')[0]).not.toMatch(/veille/i)
  })

  it('une section coupée : l\'inscription est impossible', async () => {
    const w = await mountPage()
    await paste(w, CUT_FR)
    expect(find(w, 'finance-blocked').exists()).toBe(true)
    expect(find(w, 'finance-record').attributes('disabled')).toBeDefined()
  })

  it('un jour hors du mandat : pas de bouton, la période permise est dite', async () => {
    const w = await mountPage({ rights: { ...RIGHTS, first_day: '2026-03-04' } })
    await paste(w, DAY_FR)
    expect(find(w, 'finance-out-of-term').text()).toContain('04/03/1474')
    expect(find(w, 'finance-record').exists()).toBe(false)
    expect(http.get.mock.calls.some(([url]) => url.includes('/days/'))).toBe(false)
  })

  it('un compte sans poste de bailli : ni plaque ni écart, mais « Confier au scribe »', async () => {
    const w = await mountPage({ rights: { ...RIGHTS, can_record: false } })
    await paste(w, DAY_EN)
    expect(find(w, 'finance-registry').exists()).toBe(false)
    expect(find(w, 'finance-export').exists()).toBe(true)
    expect((await exported(w)).split('[spoiler]')[0]).not.toMatch(/veille|naissances/i)
  })

  it('le registre ne répond pas : le bilan se confie toujours au scribe, et la page le dit', async () => {
    const w = await mountPage({ rights: 'panne' })
    await paste(w, DAY_FR)
    expect(find(w, 'finance-unavailable').exists()).toBe(true)
    expect(find(w, 'finance-registry').exists()).toBe(false)
    expect(find(w, 'finance-export').exists()).toBe(true)
  })
})
