import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { createI18n } from 'vue-i18n'
import { push } from 'notivue'
import EconomyBirths from '../../src/views/modules/economy/EconomyBirths.vue'
import ReportCard from '../../src/components/customs/ReportCard.vue'
import { useAuthStore } from '../../src/stores/authStore'
import { http } from '../../src/api.js'
import { createTestRouter } from '../helpers/testRouter'
import { readLocale } from '../helpers/readLocale'

/*
  Le multiplicateur du Livre des naissances, côté page : le calculateur (avec et sans compte), la barre d'inscription, le registre
  et ses totaux, l'animation de la ligne neuve, les titres des cartes. Données inventées.
*/
vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const PRICE = { id: 4, effective_from: '2026-11-01', prices: { maize: 3, wheat: 10, marjoram: null, elderberry: null }, editable: true }
// Une ancienne ligne (sans `times`), une ligne × 3 et une ligne d'aujourd'hui.
const OLD = { id: 1, born_on: '2026-11-20', species: 'cow', ingredient: 'maize', quantity: 4, taken: 45, wasted: 0, can_withdraw: true }
const MULTIPLIED = { id: 2, born_on: '2026-11-20', species: 'cow', ingredient: 'maize', quantity: 4, taken: 45, wasted: 0, times: 3, can_withdraw: true }
const TODAY_ROW = { id: 5, born_on: '2026-11-27', species: 'pig', ingredient: 'wheat', quantity: 1, taken: 2, wasted: 0, times: 1, can_withdraw: true }
const FRESH = { id: 20, born_on: '2026-11-27', species: 'cow', ingredient: 'maize', quantity: 4, taken: 45, wasted: 0, times: 3, can_withdraw: true }
const BOOK = {
  success: true, province: { id: 3, name: 'Artois' }, can_record: true, can_configure: true, can_price: true,
  today: '2026-11-27', first_day: '2026-11-03', species: ['cow', 'goat', 'pig', 'bees'], births: [OLD, MULTIPLIED, TODAY_ROW], prices: [PRICE], past_mandates: [],
}

let served
beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  served = { ...BOOK, births: [...BOOK.births] }
  http.get.mockImplementation(async () => ({ data: served }))
  http.post.mockImplementation(async (url) => {
    if (url.endsWith('/births')) {
      served = { ...served, births: [...served.births, FRESH] }
      return { data: { success: true, birth: FRESH } }
    }
    const withdrawn = Number(url.match(/births\/(\d+)\/withdraw/)?.[1])
    served = { ...served, births: served.births.filter(b => b.id !== withdrawn) }
    return { data: { success: true } }
  })
})

async function mountPage({ book = BOOK, loggedIn = true, locale = 'fr' } = {}) {
  served = { ...book, births: [...book.births] }
  const pinia = createTestingPinia({ createSpy: vi.fn, stubActions: false })
  if (loggedIn) useAuthStore(pinia).$patch({ user: { characters: [{ id: 7, pseudo: 'Intendant' }] }, token: 'jeton' })
  const wrapper = mount(EconomyBirths, {
    global: {
      plugins: [createI18n({ legacy: false, locale, messages: { fr: readLocale('fr'), en: readLocale('en') } }), createTestRouter('/app/eco/naissances'), pinia],
      stubs: { 'v-icon': true },
    },
  })
  await flushPromises()
  return wrapper
}
const find = (w, id) => w.find(`[data-testid="${id}"]`)
const plain = text => text.replace(/\s+/g, ' ')
const setTimes = (w, n) => find(w, 'births-times').setValue(n)

describe('le calculateur : la liste « Nombre de fois »', () => {
  it('propose × 1 à × 10, × 1 au départ, avec ou sans compte', async () => {
    for (const loggedIn of [true, false]) {
      const w = await mountPage({ loggedIn })
      const options = find(w, 'births-times').findAll('option')
      expect(options.map(o => o.text())).toEqual(['× 1', '× 2', '× 3', '× 4', '× 5', '× 6', '× 7', '× 8', '× 9', '× 10'])
      expect(find(w, 'births-times').element.value).toBe('1')
    }
  })

  it('à × 1, la page est celle d\'avant : pas de ligne de total, mêmes textes de prix, de coût et de perte', async () => {
    const w = await mountPage()

    expect(find(w, 'births-times-total').exists()).toBe(false)
    expect(find(w, 'births-waste').text()).toBe('Attention, vous allez gaspiller 0,75 sac de maïs pour 1 naissance.')
    expect(find(w, 'births-price').text()).toBe('Payé par l\'éleveur : 45 écus')
    expect(plain(find(w, 'births-cost').text())).toBe('Coût : 12 sacs à 3 écus l\'unité, soit 36 écus')

    await find(w, 'births-quantity-4').trigger('click')
    expect(find(w, 'births-times-total').exists()).toBe(false)
    expect(find(w, 'births-price').text()).toBe('Payé par l\'éleveur : 180 écus (4 × 45)')
    expect(plain(find(w, 'births-cost').text())).toBe('Coût : 45 sacs à 3 écus l\'unité, soit 135 écus')
  })

  it('la ligne de total apparaît dès × 2 et disparaît au retour à × 1', async () => {
    const w = await mountPage()
    await setTimes(w, 2)
    expect(find(w, 'births-times-total').exists()).toBe(true)
    await setTimes(w, 1)
    expect(find(w, 'births-times-total').exists()).toBe(false)
  })

  it('vache, maïs, lot de 4, × 3 : le total, le prix payé, le coût sur 135 sacs ; les cases restent par opération', async () => {
    const w = await mountPage()
    await find(w, 'births-quantity-4').trigger('click')
    await setTimes(w, 3)

    expect(plain(find(w, 'births-times-total').text())).toBe('Au total : 12 naissances, 135 sacs de maïs')
    expect(find(w, 'births-price').text()).toBe('Payé par l\'éleveur : 540 écus (12 × 45)')
    expect(plain(find(w, 'births-cost').text())).toBe('Coût : 135 sacs à 3 écus l\'unité, soit 405 écus')
    expect(find(w, 'births-quantity-4').text()).toContain('45')
    expect(find(w, 'births-quantity-4').text()).not.toContain('135')
    expect(find(w, 'births-quantity-4').text()).toContain('4 naissances')
  })

  it('chaque opération garde son arrondi : 1 vache × 3 prend 36 sacs, non 34', async () => {
    const w = await mountPage()
    await setTimes(w, 3)

    expect(plain(find(w, 'births-times-total').text())).toBe('Au total : 3 naissances, 36 sacs de maïs')
    expect(find(w, 'births-waste').text()).toBe('Attention, vous allez gaspiller 2,25 sacs de maïs pour 3 naissances.')
    expect(plain(find(w, 'births-cost').text())).toBe('Coût : 36 sacs à 3 écus l\'unité, soit 108 écus')
  })

  it('chèvre, maïs, lot de 3, × 4 : « 1 sac de maïs pour 12 naissances »', async () => {
    const w = await mountPage()
    await find(w, 'births-species-goat').trigger('click')
    await find(w, 'births-quantity-3').trigger('click')
    await setTimes(w, 4)

    expect(find(w, 'births-waste').text()).toBe('Attention, vous allez gaspiller 1 sac de maïs pour 12 naissances.')
    expect(plain(find(w, 'births-times-total').text())).toBe('Au total : 12 naissances, 136 sacs de maïs')
  })

  it('en anglais, la ligne de total et le prix suivent', async () => {
    const w = await mountPage({ locale: 'en' })
    await find(w, 'births-quantity-4').trigger('click')
    await setTimes(w, 3)

    expect(plain(find(w, 'births-times-total').text())).toBe('In all: 12 births, 135 sacks of maize')
    expect(find(w, 'births-price').text()).toBe('Paid by the breeder: 540 écus (12 × 45)')
  })
})

describe('sans compte', () => {
  it('la liste est là, pas de barre d\'inscription, les totaux se calculent, rien n\'est envoyé', async () => {
    const w = await mountPage({ loggedIn: false })
    await find(w, 'births-quantity-4').trigger('click')
    await setTimes(w, 3)

    expect(find(w, 'births-times').exists()).toBe(true)
    expect(find(w, 'births-record').exists()).toBe(false)
    expect(plain(find(w, 'births-times-total').text())).toBe('Au total : 12 naissances, 135 sacs de maïs')
    expect(find(w, 'births-price').text()).toBe('Payé par l\'éleveur : 540 écus (12 × 45)')
    expect(http.get).not.toHaveBeenCalled()
    expect(http.post).not.toHaveBeenCalled()
  })

  it('un poste sans droit d\'inscrire (dirigeant) garde la liste, sans la barre d\'inscription', async () => {
    const w = await mountPage({ book: { ...BOOK, can_record: false } })
    expect(find(w, 'births-record').exists()).toBe(false)
    expect(find(w, 'births-times').exists()).toBe(true)
  })
})

describe('le bailli inscrit', () => {
  it('la liste est dans la barre d\'inscription, à côté de la date et du bouton « Enregistrer la naissance »', async () => {
    const w = await mountPage()
    const bar = find(w, 'births-record')

    expect(bar.find('[data-testid="births-record-day"]').exists()).toBe(true)
    expect(bar.find('[data-testid="births-times"]').exists()).toBe(true)
    expect(bar.find('[data-testid="births-record-save"]').text()).toBe('Enregistrer la naissance')
  })

  it('envoie les valeurs d\'UNE opération et le nombre de fois ; aucun texte « Inscrite » à côté du bouton', async () => {
    const w = await mountPage()
    await find(w, 'births-quantity-4').trigger('click')
    await setTimes(w, 3)
    await find(w, 'births-record').trigger('submit')
    await flushPromises()

    expect(http.post).toHaveBeenCalledTimes(1)
    expect(http.post).toHaveBeenCalledWith('characters/7/livestock/births',
      { born_on: '2026-11-27', species: 'cow', ingredient: 'maize', quantity: 4, taken: 45, wasted: 0, times: 3 }, expect.anything())
    // Le témoin : l'envoi a eu lieu et l'alerte (en haut à droite) le dit ; à côté du bouton, rien.
    expect(push.success).toHaveBeenCalledWith('Naissance inscrite au Livre.')
    expect(find(w, 'births-record').text()).not.toContain('Inscrite')
    expect(find(w, 'births-record').text()).not.toContain('inscrite')
    expect(find(w, 'births-record-done').exists()).toBe(false)
  })

  it('à × 1, l\'inscription envoie `times: 1`', async () => {
    const w = await mountPage()
    await find(w, 'births-record').trigger('submit')
    await flushPromises()

    expect(http.post.mock.calls[0][1]).toMatchObject({ quantity: 1, taken: 12, wasted: 0.75, times: 1 })
  })
})

describe('le registre : une ligne par inscription, en totaux', () => {
  const openOldDay = async w => {
    await find(w, 'births-older').trigger('click')
    expect(find(w, 'births-day').text()).toBe('20/11/1474')
  }
  const rows = w => w.findAll('[data-testid="births-row"]')

  it('« 12 vaches | 135 sacs de maïs | coût » ; l\'ancienne ligne se lit « 4 vaches | 45 sacs de maïs »', async () => {
    const w = await mountPage()
    await openOldDay(w)

    expect(rows(w)).toHaveLength(2)
    const cells = row => row.findAll('td').map(td => plain(td.text()))
    expect(cells(rows(w)[0]).slice(0, 3)).toEqual(['4 vaches', '45 sacs de maïs', '135 écus'])
    expect(cells(rows(w)[1]).slice(0, 3)).toEqual(['12 vaches', '135 sacs de maïs', '405 écus'])
    expect(w.text()).not.toContain('4 × 3')
  })

  it('la ligne Total compte les naissances au total : 4 + (4 × 3) = 16 animaux nés', async () => {
    const w = await mountPage()
    await openOldDay(w)

    expect(find(w, 'births-total-animals').text()).toBe('16 animaux nés')
    expect(find(w, 'births-total').text()).toBe('540 écus')
  })

  it('retirer une ligne multipliée la retire en entier', async () => {
    const w = await mountPage()
    await openOldDay(w)
    await rows(w)[1].find('[data-testid="births-withdraw"]').trigger('click')
    await find(w, 'births-withdraw-confirm').trigger('click')
    await flushPromises()

    expect(http.post).toHaveBeenCalledWith('characters/7/livestock/births/2/withdraw', {}, expect.anything())
    expect(rows(w)).toHaveLength(1)
    expect(plain(rows(w)[0].text())).toContain('4 vaches')
    expect(find(w, 'births-total-animals').text()).toBe('4 animaux nés')
  })

  it('en anglais, le libellé est le total accordé', async () => {
    const w = await mountPage({ locale: 'en' })
    await openOldDay(w)

    expect(plain(rows(w)[0].text())).toContain('4 cows')
    expect(plain(rows(w)[1].text())).toContain('12 cows')
    expect(find(w, 'births-total-animals').text()).toBe('16 animals born')
  })
})

describe('l\'animation de la ligne neuve', () => {
  const animated = w => w.findAll('[class*="animate-birth"]')
  const rows = w => w.findAll('[data-testid="births-row"]')

  it('aucune ligne ne porte l\'animation à l\'ouverture de la page', async () => {
    const w = await mountPage()

    expect(rows(w)).toHaveLength(1) // la ligne d'aujourd'hui est bien là
    expect(animated(w)).toHaveLength(0)
  })

  it('la ligne qu\'on vient d\'inscrire porte l\'ouverture et l\'éclat, une fois', async () => {
    const w = await mountPage()
    await find(w, 'births-quantity-4').trigger('click')
    await setTimes(w, 3)
    await find(w, 'births-record').trigger('submit')
    await flushPromises()

    expect(rows(w)).toHaveLength(2)
    const fresh = rows(w).find(r => plain(r.text()).includes('12 vaches'))
    const other = rows(w).find(r => plain(r.text()).includes('1 cochon'))
    expect(fresh.classes()).toContain('motion-safe:animate-birth-glow')
    expect(fresh.findAll('.ledger-cell').length).toBeGreaterThan(0)
    expect(fresh.findAll('.ledger-cell').every(cell => cell.classes().includes('motion-safe:animate-birth-open'))).toBe(true)
    // Le témoin : l'autre ligne du jour ne bouge pas.
    expect(other.classes()).not.toContain('motion-safe:animate-birth-glow')
    expect(other.findAll('.ledger-cell').some(cell => cell.classes().includes('motion-safe:animate-birth-open'))).toBe(false)

    // Jour précédent puis retour : plus aucune ligne ne les porte.
    await find(w, 'births-older').trigger('click')
    expect(find(w, 'births-day').text()).toBe('20/11/1474')
    await find(w, 'births-newer').trigger('click')
    expect(find(w, 'births-day').text()).toBe('27/11/1474')
    expect(rows(w)).toHaveLength(2)
    expect(animated(w)).toHaveLength(0)
  })

  // Ajouté après le contrôleur (remarque sur `inert` et le mouvement réduit), hors du testeur.
  it('pendant l\'ouverture, la ligne neuve est inerte ; la fin de chaque animation retire ce qu\'elle posait', async () => {
    const w = await mountPage()
    await find(w, 'births-quantity-4').trigger('click')
    await setTimes(w, 3)
    await find(w, 'births-record').trigger('submit')
    await flushPromises()

    const fresh = () => rows(w).find(r => plain(r.text()).includes('12 vaches'))
    const other = rows(w).find(r => plain(r.text()).includes('1 cochon'))
    expect(fresh().attributes('inert')).toBeDefined()
    expect(other.attributes('inert')).toBeUndefined()

    await fresh().trigger('animationend', { animationName: 'birth-open' })
    expect(fresh().attributes('inert')).toBeUndefined()
    expect(fresh().findAll('.ledger-cell').some(cell => cell.classes().includes('motion-safe:animate-birth-open'))).toBe(false)
    expect(fresh().classes()).toContain('motion-safe:animate-birth-glow')

    await fresh().trigger('animationend', { animationName: 'birth-glow' })
    expect(animated(w)).toHaveLength(0)
  })

  it('mouvement réduit demandé par le système : rien n\'est joué ni rendu inerte', async () => {
    const original = window.matchMedia
    window.matchMedia = vi.fn(query => ({ matches: query === '(prefers-reduced-motion: reduce)', media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    try {
      const w = await mountPage()
      await find(w, 'births-quantity-4').trigger('click')
      await setTimes(w, 3)
      await find(w, 'births-record').trigger('submit')
      await flushPromises()

      const fresh = rows(w).find(r => plain(r.text()).includes('12 vaches'))
      expect(fresh.exists()).toBe(true) // le témoin : la ligne est bien là, au bon jour
      expect(fresh.attributes('inert')).toBeUndefined()
      expect(animated(w)).toHaveLength(0)
    } finally {
      window.matchMedia = original
    }
  })
})

describe('les titres des cartes', () => {
  it('« Préparer une naissance » et « Registre des naissances » sont des h2, jamais des h3', async () => {
    const w = await mountPage()

    expect(w.findAll('h2').map(h => h.text())).toEqual(expect.arrayContaining(['Préparer une naissance', 'Registre des naissances']))
    expect(w.findAll('h3').map(h => h.text())).not.toContain('Préparer une naissance')
    expect(w.findAll('h3').map(h => h.text())).not.toContain('Registre des naissances')
  })

  it('ailleurs (Registre de douane), ReportCard garde un h3 ; avec `level` 2, un h2', () => {
    const plainCard = mount(ReportCard, { props: { title: 'Rubrique' } })
    expect(plainCard.find('h3').text()).toBe('Rubrique')
    expect(plainCard.find('h2').exists()).toBe(false)

    const second = mount(ReportCard, { props: { title: 'Rubrique', level: 2 } })
    expect(second.find('h2').text()).toBe('Rubrique')
    expect(second.find('h3').exists()).toBe(false)
  })
})
