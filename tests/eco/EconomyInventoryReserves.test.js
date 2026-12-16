import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia, setActivePinia } from 'pinia'
import { createTestRouter } from '../helpers/testRouter'
import { readLocale } from '../helpers/readLocale'
import EconomyInventory from '../../src/views/modules/economy/EconomyInventory.vue'
import { useAuthStore } from '../../src/stores/authStore'
import { http } from '../../src/api.js'
import { push } from 'notivue'

/*
  Les réserves du Bilan des stocks, à l'écran : qui les voit, le refus de dépasser le stock affiché (le serveur ne le connaît pas), l'alerte
  après un collage plus bas, l'inscription refusée tant qu'elles ne sont pas couvertes, et les réserves d'une date passée, qui ne vivent que dans la page.
*/
vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }))
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), put: vi.fn(), post: vi.fn() } }))

const messages = { fr: readLocale('fr'), en: readLocale('en') }
const PAIN = 'Miches de pain'
const STOCK = '596Miches de pain2980\n121Morceaux de viande605'
const LOW = '150Miches de pain750\n121Morceaux de viande605'
const army = { id: 1, name: 'Armée', items: [{ name: PAIN, quantity: 200 }], active: true, version: 3 }
const old = { id: 2, name: 'Guerre', items: [{ name: PAIN, quantity: 500 }], active: false, version: 1 }

const ok = data => Promise.resolve({ data })
const refuse = (status, data) => Promise.reject({ response: { status, data } })
const registry = (snapshots = []) => ({
  province: { id: 3, name: 'Artois' }, can_write: true, today: '2026-05-24', backdate_min: '2026-05-06',
  mandate: { in_office_from: '2026-05-20' }, snapshots: [{ id: 9, taken_on: '2026-05-23', raw: STOCK, by_me: true, replaced: null, reserves: null }, ...snapshots],
})

let list
// La page s'ouvre vide (Greg, 16/12/2026) : on colle l'inventaire, sauf si la visite en cours l'a gardé.
const fillStock = async w => {
  const field = w.find('[data-testid="inventory-paste"]')
  if (field.element.value) return
  await field.setValue(STOCK)
  await flushPromises()
}
async function mountPage({ reserves = [army], feature = true, canWrite = true, snapshots, loggedIn = true, level = 'province' } = {}) {
  setActivePinia(createPinia())
  if (loggedIn) useAuthStore().$patch({ user: { characters: [{ id: 7, pseudo: 'Artifice' }] }, token: 'jeton' })
  list = () => ok({ success: true, reserves, can_write: canWrite })
  http.get.mockImplementation(url => {
    if (url.endsWith('inventory-scopes')) {
      return ok({ personal: { id: 7, can_write: true }, city: null, province: { id: 3, name: 'Artois', can_write: canWrite, can_read: true }, ...(feature ? { reserves: true } : {}) })
    }
    if (url.includes('inventory-reserves/')) return list()
    if (url.includes('inventory-settings/')) return ok({ settings: { data: { exportQtyFormat: 'prefix' }, version: 1 } })
    if (url.endsWith('inventory/personal')) return ok({ inventory: { raw: STOCK } })
    if (url.endsWith('inventory/province')) return ok(registry(snapshots))
    return ok({})
  })
  const w = mount(EconomyInventory, {
    global: { plugins: [createI18n({ legacy: false, locale: 'fr', messages }), createTestRouter('/app/eco/inventaire')], stubs: { 'v-icon': true } },
  })
  await flushPromises()
  if (loggedIn && level === 'province') {
    await w.find('[data-testid="inventory-level-province"]').trigger('click')
    await flushPromises()
  }
  if (loggedIn && canWrite) await fillStock(w)
  return w
}

const $ = (w, id) => w.find(`[data-testid="${id}"]`)
const click = async (w, id) => { await $(w, id).trigger('click'); await flushPromises() }
const paste = async (w, text) => { await $(w, 'inventory-paste').setValue(text); await flushPromises() }
const pickDate = async (w, day) => { await $(w, 'registry-date').setValue(`1474-05-${day}`); await flushPromises() }
async function fill(w, name, quantity, item = PAIN) {
  await $(w, 'reserve-name').setValue(name)
  await $(w, 'reserve-item').setValue(item)
  await $(w, 'reserve-quantity').setValue(quantity)
  await $(w, 'reserve-modal').find('form').trigger('submit')
  await flushPromises()
}
const lines = w => w.findAll('[data-testid="item-reserved"]').map(n => n.text())

beforeEach(() => {
  // La page enregistre ses réglages et son collage 800 ms après un geste : sans délai figé, cet envoi tombe dans un test suivant quand la suite est lente.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  vi.clearAllMocks()
  http.put.mockImplementation(() => ok({ settings: { data: {}, version: 2 }, inventory: {} }))
})

afterEach(() => { vi.useRealTimers() })

describe('Réserves — qui voit le bloc', () => {
  it('sans compte : ni bloc, ni appel au serveur', async () => {
    const w = await mountPage({ loggedIn: false })
    expect($(w, 'reserves-block').exists()).toBe(false)
    expect(http.get.mock.calls.some(([url]) => url.includes('reserves'))).toBe(false)
  })

  it('un serveur qui n\'annonce pas les réserves : ni bloc, ni appel, et l\'inscription reste celle d\'avant', async () => {
    const w = await mountPage({ feature: false })
    expect($(w, 'reserves-block').exists()).toBe(false)
    expect(http.get.mock.calls.some(([url]) => url.includes('inventory-reserves'))).toBe(false)
    await pickDate(w, '22')
    http.post.mockReturnValue(ok({ snapshot: { taken_on: '2026-05-22' } }))
    await click(w, 'registry-record')
    expect(http.post.mock.calls[0][1]).toEqual({ raw: STOCK, date: '2026-05-22' })
  })

  it('le dirigeant voit les réserves, actives et désactivées, sans aucun bouton', async () => {
    const w = await mountPage({ canWrite: false, reserves: [army, old] })
    expect($(w, 'reserve').text()).toContain('Armée')
    expect($(w, 'reserves-inactive').text()).toContain('Guerre')
    expect($(w, 'reserves-block').findAll('button')).toHaveLength(0)
  })

  it('un échec du chargement se dit, sans prétendre qu\'il n\'y a aucune réserve', async () => {
    const w = await mountPage({ level: 'personal' })
    list = () => refuse(500, {})
    await click(w, 'inventory-level-province')
    await fillStock(w)
    expect($(w, 'reserves-load-error').text()).toBe('Impossible de charger les réserves.')
    expect($(w, 'reserves-empty').exists()).toBe(false)
    expect($(w, 'reserve-new').exists()).toBe(false)
  })
})

describe('Réserves — le stock affiché', () => {
  it('seul un objet réservé montre ce qui est réservé et ce qui reste', async () => {
    expect(lines(await mountPage({ reserves: [army, old] }))).toEqual(['réservé 200 · disponible 396'])
  })

  it('crée une réserve qui tient, et prend la liste entière que rend le serveur', async () => {
    const w = await mountPage({ reserves: [] })
    expect($(w, 'reserves-empty').exists()).toBe(true)
    http.post.mockReturnValue(ok({ reserves: [army], can_write: true }))
    await click(w, 'reserve-new')
    await fill(w, ' Armée ', 200)
    expect(http.post).toHaveBeenCalledWith('characters/7/inventory-reserves/province', { name: 'Armée', items: [{ name: PAIN, quantity: 200 }] }, expect.anything())
    expect($(w, 'reserve-modal').exists()).toBe(false)
    expect(push.success).toHaveBeenCalledWith('Réserve « Armée » enregistrée.')
    expect(lines(w)).toEqual(['réservé 200 · disponible 396'])
  })

  it('596 pains, 200 réservés, 500 demandés : rien ne part, l\'objet en trop est nommé', async () => {
    const w = await mountPage()
    await click(w, 'reserve-new')
    await fill(w, 'Guerre', 500)
    expect(http.post).not.toHaveBeenCalled()
    expect($(w, 'reserve-error').text()).toBe('Réserve non enregistrée : vos réserves actives dépasseraient le stock affiché pour Miches de pain (réservé : 700, en stock : 596).')
    await fill(w, 'Guerre', 396)
    expect(http.post).toHaveBeenCalledTimes(1)
  })

  it('un objet masqué compte encore dans le stock', async () => {
    const w = await mountPage({ reserves: [] })
    await click(w, 'hide-all-btn')
    http.post.mockReturnValue(ok({ reserves: [army], can_write: true }))
    await click(w, 'reserve-new')
    await fill(w, 'Armée', 596)
    expect(http.post).toHaveBeenCalledTimes(1)
  })

  it('modifier : l\'ancienne quantité ne s\'ajoute pas à la nouvelle, la version lue part avec', async () => {
    const w = await mountPage()
    http.put.mockReturnValue(ok({ reserves: [{ ...army, version: 4 }], can_write: true }))
    await click(w, 'reserve-edit')
    await fill(w, 'Armée', 596)
    expect(http.put).toHaveBeenCalledWith('characters/7/inventory-reserves/province/1', { name: 'Armée', items: [{ name: PAIN, quantity: 596 }], active: true, version: 3 }, expect.anything())
  })

  it('réactiver est refusé si le stock ne couvre pas ; désactiver passe toujours, même quand le stock ne couvre plus', async () => {
    const w = await mountPage({ reserves: [army, old] })
    await click(w, 'reserve-reactivate')
    expect(http.put).not.toHaveBeenCalled()
    expect($(w, 'reserves-message').text()).toContain('Miches de pain (réservé : 700, en stock : 596)')

    await paste(w, LOW)
    http.put.mockReturnValue(ok({ reserves: [{ ...army, active: false }, old], can_write: true }))
    await click(w, 'reserve-deactivate')
    expect(http.put.mock.calls[0][1]).toMatchObject({ active: false, version: 3 })
    expect(push.success).toHaveBeenCalledWith('Réserve « Armée » désactivée.')
  })

  it('une désactivée se modifie au-delà du stock : elle ne compte pas', async () => {
    const w = await mountPage({ reserves: [army, old] })
    http.put.mockReturnValue(ok({ reserves: [army, old], can_write: true }))
    await click(w, 'reserve-off-edit')
    await fill(w, 'Guerre du Nord', 9000)
    expect(http.put.mock.calls[0][1]).toMatchObject({ name: 'Guerre du Nord', active: false })
  })

  it('un collage plus bas : une alerte, rien d\'envoyé', async () => {
    const w = await mountPage()
    await paste(w, LOW)
    expect($(w, 'reserves-alert').text()).toBe('Le stock ne couvre plus vos réserves : Miches de pain (réservé : 200, en stock : 150). Rien n\'a été modifié.')
    expect(http.put.mock.calls.some(([url]) => url.includes('reserves'))).toBe(false)
    expect(lines(w)).toEqual(['réservé 200 · disponible 0'])
  })

  it('409, modifiée ailleurs : le message du serveur, la liste à jour, et un nouvel essai garde l\'ancienne version (rien n\'est écrasé)', async () => {
    const w = await mountPage()
    const theirs = { ...army, items: [{ name: PAIN, quantity: 300 }], version: 4 }
    http.put.mockImplementation(() => refuse(409, { code: 'reserve_version_conflict', messages: { fr: 'Modifiée ailleurs.' }, current: { reserves: [theirs], can_write: true } }))
    await click(w, 'reserve-edit')
    await fill(w, 'Armée', 100)
    expect($(w, 'reserve-error').text()).toBe('Modifiée ailleurs.')
    expect(lines(w)).toEqual(['réservé 300 · disponible 296'])
    await fill(w, 'Armée', 100)
    expect(http.put.mock.calls[1][1].version).toBe(3)
  })
})

describe('Réserves — l\'inscription du jour même', () => {
  it('relit les réserves juste avant : une réserve ajoutée ailleurs et non couverte arrête l\'inscription', async () => {
    const w = await mountPage()
    list = () => ok({ reserves: [army, { ...old, active: true }], can_write: true })
    await click(w, 'registry-record')
    expect(http.post).not.toHaveBeenCalled()
    expect($(w, 'registry-refused').text()).toBe('Cet inventaire ne couvre pas vos réserves : Miches de pain (réservé : 700, en stock : 596). Corrigez-les avant de l\'inscrire au registre.')
  })

  it('relecture impossible : rien n\'est inscrit, et la page le dit', async () => {
    const w = await mountPage()
    list = () => refuse(500, {})
    await click(w, 'registry-record')
    expect(http.post).not.toHaveBeenCalled()
    expect(push.error).toHaveBeenCalledWith('Impossible de charger les réserves.')
  })

  it('couvertes : l\'inscription part sans le champ `reserves`, le serveur les copie lui-même', async () => {
    const w = await mountPage()
    http.post.mockReturnValue(ok({ snapshot: { taken_on: '2026-05-24' } }))
    await click(w, 'registry-record')
    expect(http.post).toHaveBeenCalledWith('characters/7/inventory/province', { raw: STOCK }, expect.anything())
  })
})

describe('Réserves — une date passée', () => {
  it('le bloc devient celui de la date : les réserves actuelles n\'y sont pas et n\'y comptent pas', async () => {
    const w = await mountPage()
    await pickDate(w, '22')
    expect($(w, 'reserves-title').text()).toBe('Réserves du 22/05/1474')
    expect($(w, 'reserves-empty').text()).toBe('Aucune réserve notée pour cette date.')
    expect(lines(w)).toEqual([])
    await click(w, 'reserve-new')
    await fill(w, 'Ce jour-là', 596)
    expect($(w, 'reserve').text()).toContain('Ce jour-là')
    expect(http.post).not.toHaveBeenCalled()
  })

  it('les réserves notées restent à leur date ; inscrites, elles partent, et la date revient au jour même', async () => {
    const w = await mountPage()
    await pickDate(w, '22')
    await click(w, 'reserve-new')
    await fill(w, 'Royaume', 100)
    await pickDate(w, '21')
    expect($(w, 'reserve').exists()).toBe(false)
    await pickDate(w, '22')
    expect($(w, 'reserve').text()).toContain('Royaume')

    http.post.mockReturnValue(ok({ snapshot: { taken_on: '2026-05-22' } }))
    await click(w, 'registry-record')
    expect(http.post.mock.calls[0][1]).toEqual({ raw: STOCK, date: '2026-05-22', reserves: [{ name: 'Royaume', items: [{ name: PAIN, quantity: 100 }] }] })
    expect($(w, 'reserves-title').text()).toBe('Réserves')
    expect($(w, 'reserve').text()).toContain('Armée')
  })

  it('un bloc vide part vide : `reserves: []`', async () => {
    const w = await mountPage()
    await pickDate(w, '22')
    http.post.mockReturnValue(ok({ snapshot: { taken_on: '2026-05-22' } }))
    await click(w, 'registry-record')
    expect(http.post.mock.calls[0][1].reserves).toEqual([])
  })

  it('refus au-delà du stock, puis inscription refusée si un autre collage ne les couvre plus', async () => {
    const w = await mountPage()
    await pickDate(w, '22')
    await click(w, 'reserve-new')
    await fill(w, 'Trop', 597)
    expect($(w, 'reserve-error').text()).toContain('Réserve non notée : les réserves de ce jour-là dépasseraient')
    await fill(w, 'Juste', 596)
    await paste(w, LOW)
    const text = 'Cet inventaire ne couvre pas les réserves notées pour ce jour-là : Miches de pain (réservé : 596, en stock : 150). Corrigez-les avant de l\'inscrire au registre.'
    expect($(w, 'reserves-alert').text()).toBe(text)
    await click(w, 'registry-record')
    expect(http.post).not.toHaveBeenCalled()
    expect($(w, 'registry-refused').text()).toBe(text)
    await click(w, 'reserve-remove')
    expect($(w, 'registry-refused').exists()).toBe(false)
  })

  it('une inscription existe déjà à cette date : ses réserves sont reprises, et se corrigent', async () => {
    const entry = { id: 5, taken_on: '2026-05-21', raw: STOCK, by_me: true, replaced: null, reserves: [{ name: 'Siège', items: [{ name: PAIN, quantity: 40 }] }] }
    const w = await mountPage({ snapshots: [entry] })
    await pickDate(w, '21')
    expect($(w, 'reserves-restored').exists()).toBe(true)
    await click(w, 'reserve-edit')
    await fill(w, 'Siège', 60)
    expect($(w, 'reserves-restored').exists()).toBe(false)
    expect(lines(w)).toEqual(['réservé 60 · disponible 536'])
  })

  it('une inscription d\'avant la prise de fonction : ses réserves se lisent, sans bouton, et rien d\'elles ne part', async () => {
    const entry = { id: 5, taken_on: '2026-05-10', raw: STOCK, by_me: false, replaced: null, reserves: [{ name: 'Siège', items: [{ name: PAIN, quantity: 40 }] }] }
    const w = await mountPage({ snapshots: [entry] })
    await pickDate(w, '10')
    expect($(w, 'reserves-locked').exists()).toBe(true)
    expect($(w, 'reserve').text()).toContain('Siège')
    expect($(w, 'reserves-block').findAll('button')).toHaveLength(0)
    http.post.mockImplementation(() => refuse(409, { code: 'registry_before_mandate_locked', messages: { fr: 'Verrouillée.' } }))
    await click(w, 'registry-record')
    expect(http.post.mock.calls[0][1]).toEqual({ raw: STOCK, date: '2026-05-10' })
  })
})

describe('Réserves — l\'export', () => {
  const copied = async w => {
    const writeText = vi.fn().mockResolvedValue()
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    await click(w, 'export-btn')
    return writeText.mock.calls[0][0]
  }

  it('éteint à chaque ouverture ; allumé, le message dit les réserves actives seulement', async () => {
    const w = await mountPage({ reserves: [army, old] })
    expect($(w, 'export-reserves-toggle').text()).toBe('Sans les réserves')
    expect(await copied(w)).not.toContain('éservé')
    await click(w, 'export-reserves')
    expect($(w, 'export-reserves-toggle').text()).toBe('Avec les réserves')
    const bbcode = await copied(w)
    expect(bbcode).toContain('596 Miches de pain (réservé : 200, disponible : 396)')
    expect(bbcode).toContain('Armée : 200 Miches de pain')
    expect(bbcode).not.toContain('Guerre')
    w.unmount()
    expect($(await mountPage(), 'export-reserves').attributes('aria-checked')).toBe('false')
  })

  it('un objet masqué ne sort pas par les réserves', async () => {
    const w = await mountPage()
    await click(w, 'export-reserves')
    await click(w, 'hide-all-btn')
    expect(await copied(w)).not.toContain('Armée')
  })
})
