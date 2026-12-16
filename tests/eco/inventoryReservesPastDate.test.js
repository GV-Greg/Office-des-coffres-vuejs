import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia, setActivePinia } from 'pinia'
import { createTestRouter } from '../helpers/testRouter'
import { readLocale } from '../helpers/readLocale'
import EconomyInventory from '../../src/views/modules/economy/EconomyInventory.vue'
import { useAuthStore } from '../../src/stores/authStore'
import { useCookieStore } from '../../src/stores/cookieStore'
import { http } from '../../src/api.js'

/*
  Règle 5 — les réserves d'une date passée, à la ville comme à la province : celles de CE jour-là, notées dans la page seulement, attachées à
  leur date et à leur niveau, envoyées avec l'inscription, jamais les réserves actuelles. Le serveur est simulé.
*/
vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }))
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), put: vi.fn(), post: vi.fn() } }))

const messages = { fr: readLocale('fr'), en: readLocale('en') }
const PAIN = 'Miches de pain'
const STOCK = '596Miches de pain2980\n121Morceaux de viande605'
const LOW = '150Miches de pain750\n121Morceaux de viande605'
const army = { id: 1, name: 'Armée', items: [{ name: PAIN, quantity: 200 }], active: true, version: 3 }
const siege = { name: 'Siège', items: [{ name: PAIN, quantity: 40 }] }
const OTHER = { city: 'province', province: 'city' }
const POST_URL = { city: 'characters/7/inventory/city/registry', province: 'characters/7/inventory/province' }

const ok = data => Promise.resolve({ data })
const snapshot = (takenOn, reserves = null, id = 20) => ({ id, taken_on: takenOn, raw: STOCK, by_me: true, replaced: null, reserves })
const registry = (level, snapshots) => ({
  [level]: { id: 3, name: level === 'city' ? 'Arras' : 'Artois' }, can_write: true, today: '2026-05-24', backdate_min: '2026-05-06',
  mandate: { in_office_from: '2026-05-20' }, snapshots: [snapshot('2026-05-23', null, 9), ...snapshots],
})

const mounted = []
// La page s'ouvre vide (Greg, 16/12/2026) : on colle l'inventaire, sauf si la visite en cours l'a gardé.
const fillStock = async w => {
  const field = w.find('[data-testid="inventory-paste"]')
  if (field.element.value) return
  await field.setValue(STOCK)
  await flushPromises()
}
async function mountPage(level, { snapshots = [] } = {}) {
  setActivePinia(createPinia())
  const cookies = useCookieStore()
  cookies.initializeCookies()
  cookies.acceptPreferences() // le navigateur accepte d'écrire : un enregistrement en `localStorage` serait donc visible
  useAuthStore().$patch({ user: { characters: [{ id: 7, pseudo: 'Artifice' }] }, token: 'jeton' })
  http.get.mockImplementation(url => {
    if (url.endsWith('inventory-scopes')) {
      return ok({
        personal: { id: 7, can_write: true }, reserves: true,
        city: { id: 1, name: 'Arras', can_write: true, can_read: true }, province: { id: 3, name: 'Artois', can_write: true, can_read: true },
      })
    }
    if (url.includes('inventory-reserves/')) return ok({ success: true, reserves: [army], can_write: true })
    if (url.includes('inventory-settings/')) return ok({ settings: { data: { exportQtyFormat: 'prefix' }, version: 1 } })
    if (url.endsWith('inventory/personal') || url.endsWith('inventory/city')) return ok({ inventory: { raw: STOCK } })
    if (url.endsWith('inventory/city/registry')) return ok(registry('city', snapshots))
    if (url.endsWith('inventory/province')) return ok(registry('province', snapshots))
    return ok({})
  })
  http.post.mockImplementation((url, body) => ok({ snapshot: { taken_on: body.date ?? '2026-05-24' } }))
  const w = mount(EconomyInventory, {
    global: { plugins: [createI18n({ legacy: false, locale: 'fr', messages }), createTestRouter('/app/eco/inventaire')], stubs: { 'v-icon': true } },
  })
  mounted.push(w)
  await flushPromises()
  await goTo(w, level)
  return w
}

const $ = (w, id) => w.find(`[data-testid="${id}"]`)
const click = async (w, id) => { await $(w, id).trigger('click'); await flushPromises() }
const goTo = async (w, level) => { await click(w, `inventory-level-${level}`); await fillStock(w) }
const paste = async (w, text) => { await $(w, 'inventory-paste').setValue(text); await flushPromises() }
const pickDate = async (w, day) => { await $(w, 'registry-date').setValue(`1474-05-${day}`); await flushPromises() }
const submit = async w => { await $(w, 'reserve-modal').find('form').trigger('submit'); await flushPromises() }
async function fill(w, name, quantity, item = PAIN) {
  await $(w, 'reserve-name').setValue(name)
  await $(w, 'reserve-item').setValue(item)
  await $(w, 'reserve-quantity').setValue(quantity)
  await submit(w)
}
const note = async (w, name, quantity) => { await click(w, 'reserve-new'); await fill(w, name, quantity) }
const lines = w => w.findAll('[data-testid="item-reserved"]').map(n => n.text())
const block = w => $(w, 'reserves-block').text()
const reserveCalls = () => ['get', 'post', 'put'].flatMap(method => http[method].mock.calls).filter(([url]) => url.includes('inventory-reserves'))
const storages = () => [localStorage, sessionStorage].map(s => Array.from({ length: s.length }, (_, i) => `${s.key(i)}=${s.getItem(s.key(i))}`).join('\n')).join('\n--\n')
const sentToServer = () => JSON.stringify([...http.post.mock.calls, ...http.put.mock.calls])

beforeEach(() => {
  // La page enregistre ses réglages et son collage 800 ms après un geste : sans délai figé, cet envoi tombe dans un test suivant quand la suite est lente.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  vi.clearAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  http.put.mockImplementation(() => ok({ settings: { data: {}, version: 2 }, inventory: {} }))
})
afterEach(() => {
  vi.useRealTimers()
  while (mounted.length) mounted.pop().unmount()
})

describe.each(['city', 'province'])('Règle 5 — une date passée, niveau %s', level => {
  it('le bloc montre les réserves de cette date, jamais les actuelles, qui ne comptent pas, ne changent pas, et aucun appel à inventory-reserves n\'a lieu', async () => {
    const w = await mountPage(level)
    expect($(w, 'reserves-title').text()).toBe('Réserves')
    expect($(w, 'reserve').text()).toContain('Armée') // témoin : le jour même, les réserves actuelles sont là
    const calls = reserveCalls().length
    expect(calls).toBeGreaterThan(0)

    await pickDate(w, '22')
    expect($(w, 'reserves-title').text()).toBe('Réserves du 22/05/1474')
    expect(block(w)).not.toContain('Armée')
    expect($(w, 'reserves-empty').text()).toBe('Aucune réserve notée pour cette date.')
    expect(lines(w)).toEqual([])

    await note(w, 'Ce jour-là', 596) // les 200 pains de l'armée compteraient : 796 > 596
    expect($(w, 'reserve-modal').exists()).toBe(false)
    expect($(w, 'reserve').text()).toContain('Ce jour-là')
    expect(lines(w)).toEqual(['réservé 596 · disponible 0'])

    await click(w, 'reserve-edit')
    await fill(w, 'Ce jour-là', 100)
    expect($(w, 'reserve').text()).toContain('Miches de pain 100')
    expect(lines(w)).toEqual(['réservé 100 · disponible 496'])

    await click(w, 'reserve-remove')
    expect($(w, 'reserve').exists()).toBe(false)
    expect($(w, 'reserves-empty').exists()).toBe(true)
    expect(reserveCalls()).toHaveLength(calls)

    await click(w, 'registry-date-today')
    expect($(w, 'reserves-title').text()).toBe('Réserves')
    expect($(w, 'reserve').text()).toContain('Armée')
    expect(lines(w)).toEqual(['réservé 200 · disponible 396'])
    await pickDate(w, '24') // le jour en cours, choisi à la main : ce n'est pas une date passée
    expect($(w, 'reserves-title').text()).toBe('Réserves')
    expect($(w, 'reserve').text()).toContain('Armée')
    expect(reserveCalls()).toHaveLength(calls)
    expect(reserveCalls().filter(([url]) => !url.includes('inventory-reserves/'))).toHaveLength(0)
    expect(http.post).not.toHaveBeenCalled()
  })

  it('les réserves notées restent attachées à leur date et à leur niveau, se retrouvent en revenant, et ne sont écrites ni sur le serveur ni dans le navigateur', async () => {
    const w = await mountPage(level)
    useCookieStore().setComfortData('temoin_ecriture', 'oui')
    const before = storages()
    expect(before).toContain('temoin_ecriture') // témoin : une écriture dans le navigateur se verrait

    await pickDate(w, '22')
    await note(w, 'Royaume', 100)
    expect($(w, 'reserve').text()).toContain('Royaume')

    await pickDate(w, '21')
    expect($(w, 'reserve').exists()).toBe(false)
    await pickDate(w, '22')
    expect($(w, 'reserve').text()).toContain('Royaume')
    await click(w, 'registry-date-today')
    expect(block(w)).not.toContain('Royaume')
    await pickDate(w, '22')
    expect($(w, 'reserve').text()).toContain('Royaume')

    await goTo(w, OTHER[level])
    await pickDate(w, '22')
    expect($(w, 'reserves-title').text()).toBe('Réserves du 22/05/1474')
    expect(block(w)).not.toContain('Royaume')
    expect($(w, 'reserve').exists()).toBe(false)

    await goTo(w, level)
    await pickDate(w, '22')
    expect($(w, 'reserve').text()).toContain('Royaume')

    expect(http.post).not.toHaveBeenCalled()
    expect(sentToServer()).not.toContain('Royaume')
    expect(reserveCalls().filter(([url]) => !url.includes('inventory-reserves/'))).toHaveLength(0)
    expect(http.get.mock.calls.every(([url]) => !url.includes('Royaume'))).toBe(true)
    expect(storages()).toBe(before)
    expect(storages()).not.toContain('Royaume')
  })

  it('l\'inscription envoie `date` et `reserves` : celles de cette date, jamais les actuelles ; `[]` si le bloc est vide', async () => {
    const w = await mountPage(level)
    await pickDate(w, '22')
    await click(w, 'registry-record')
    expect(http.post).toHaveBeenCalledTimes(1)
    expect(http.post.mock.calls[0][0]).toBe(POST_URL[level])
    expect(http.post.mock.calls[0][1]).toEqual({ raw: STOCK, date: '2026-05-22', reserves: [] })
    await flushPromises()
    expect($(w, 'reserves-title').text()).toBe('Réserves') // la date revient au jour même

    await pickDate(w, '22')
    await note(w, 'Royaume', 100)
    await click(w, 'registry-record')
    expect(http.post).toHaveBeenCalledTimes(2)
    expect(http.post.mock.calls[1][0]).toBe(POST_URL[level])
    expect(http.post.mock.calls[1][1]).toEqual({ raw: STOCK, date: '2026-05-22', reserves: [{ name: 'Royaume', items: [{ name: PAIN, quantity: 100 }] }] })
    expect(JSON.stringify(http.post.mock.calls)).not.toContain('Armée')
    expect(reserveCalls().filter(([url]) => !url.includes('inventory-reserves/'))).toHaveLength(0)
  })

  it('même refus que pour le jour même, entre les réserves de cette date : la somme compte, égal au stock passe, un de plus est refusé', async () => {
    const w = await mountPage(level)
    await pickDate(w, '22')
    await note(w, 'A', 300)
    await note(w, 'B', 297) // 300 + 297 = 597 (l'armée de 200 ne compte pas)
    expect($(w, 'reserve-error').text()).toContain('Réserve non notée : les réserves de ce jour-là dépasseraient le stock affiché pour Miches de pain (réservé : 597, en stock : 596)')
    expect(w.findAll('[data-testid="reserve"]')).toHaveLength(1)
    await fill(w, 'B', 296)
    expect(w.findAll('[data-testid="reserve"]')).toHaveLength(2)
    expect(lines(w)).toEqual(['réservé 596 · disponible 0'])

    await click(w, 'reserve-edit') // A (300) monte à 301 : 301 + 296 = 597
    await fill(w, 'A', 301)
    expect($(w, 'reserve-error').text()).toContain('(réservé : 597, en stock : 596)')
    await fill(w, 'A', 300)
    expect($(w, 'reserve-modal').exists()).toBe(false)
    expect(reserveCalls().filter(([url]) => !url.includes('inventory-reserves/'))).toHaveLength(0)
  })

  it('l\'inscription est refusée si l\'inventaire affiché ne couvre plus les réserves de cette date, et part quand il les couvre', async () => {
    const w = await mountPage(level)
    await pickDate(w, '22')
    await note(w, 'Juste', 596)
    await paste(w, LOW)
    const text = 'Cet inventaire ne couvre pas les réserves notées pour ce jour-là : Miches de pain (réservé : 596, en stock : 150). Corrigez-les avant de l\'inscrire au registre.'
    expect($(w, 'reserves-alert').text()).toBe(text)
    await click(w, 'registry-record')
    expect(http.post).not.toHaveBeenCalled()
    expect($(w, 'registry-refused').text()).toBe(text)

    await paste(w, STOCK)
    expect($(w, 'registry-refused').exists()).toBe(false)
    await click(w, 'registry-record')
    expect(http.post).toHaveBeenCalledTimes(1)
    expect(http.post.mock.calls[0][1].reserves).toEqual([{ name: 'Juste', items: [{ name: PAIN, quantity: 596 }] }])
  })

  it('une inscription existe déjà à cette date : ses réserves sont reprises dans le bloc, et repartent avec l\'inscription si on n\'y touche pas', async () => {
    const w = await mountPage(level, { snapshots: [snapshot('2026-05-21', [siege])] })
    await pickDate(w, '22') // une autre date : rien de repris
    expect($(w, 'reserves-restored').exists()).toBe(false)
    expect(block(w)).not.toContain('Siège')

    await pickDate(w, '21')
    expect($(w, 'reserves-restored').exists()).toBe(true)
    expect($(w, 'reserve').text()).toContain('Siège')
    expect(block(w)).not.toContain('Armée')
    expect(lines(w)).toEqual(['réservé 40 · disponible 556'])
    await click(w, 'registry-record')
    expect(http.post).toHaveBeenCalledTimes(1)
    expect(http.post.mock.calls[0][1]).toEqual({ raw: STOCK, date: '2026-05-21', reserves: [siege] })
  })

  it('une inscription reprise qu\'on corrige part corrigée', async () => {
    const w = await mountPage(level, { snapshots: [snapshot('2026-05-21', [siege])] })
    await pickDate(w, '21')
    await click(w, 'reserve-edit')
    await fill(w, 'Siège', 60)
    expect($(w, 'reserves-restored').exists()).toBe(false)
    await click(w, 'registry-record')
    expect(http.post.mock.calls[0][1]).toEqual({ raw: STOCK, date: '2026-05-21', reserves: [{ name: 'Siège', items: [{ name: PAIN, quantity: 60 }] }] })
  })

  it('une inscription d\'avant la prise de fonction : lecture seule, aucun bouton, et le champ `reserves` n\'est pas envoyé', async () => {
    const w = await mountPage(level, { snapshots: [snapshot('2026-05-19', [siege])] }) // la prise de fonction est le 2026-05-20
    await pickDate(w, '19')
    expect($(w, 'reserves-locked').exists()).toBe(true)
    expect($(w, 'reserve').text()).toContain('Siège')
    expect($(w, 'reserves-block').findAll('button')).toHaveLength(0)
    expect($(w, 'reserve-new').exists()).toBe(false)

    await click(w, 'registry-record')
    expect(http.post).toHaveBeenCalledTimes(1)
    const body = http.post.mock.calls[0][1]
    expect(body).toEqual({ raw: STOCK, date: '2026-05-19' })
    expect(body).not.toHaveProperty('reserves')
  })

  it('une inscription du jour même de la prise de fonction n\'est pas verrouillée : boutons présents, `reserves` envoyé', async () => {
    const w = await mountPage(level, { snapshots: [snapshot('2026-05-20', [siege])] })
    await pickDate(w, '20')
    expect($(w, 'reserves-locked').exists()).toBe(false)
    expect($(w, 'reserve-new').exists()).toBe(true)
    expect($(w, 'reserve-edit').exists()).toBe(true)
    expect($(w, 'reserve-remove').exists()).toBe(true)
    await click(w, 'registry-record')
    expect(http.post.mock.calls[0][1]).toEqual({ raw: STOCK, date: '2026-05-20', reserves: [siege] })
  })
})
