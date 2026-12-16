import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia, setActivePinia } from 'pinia'
import { createTestRouter } from '../helpers/testRouter'
import { readLocale } from '../helpers/readLocale'
import EconomyInventory from '../../src/views/modules/economy/EconomyInventory.vue'
import { useAuthStore } from '../../src/stores/authStore'
import { useCookieStore } from '../../src/stores/cookieStore'
import { SAVE_DELAY } from '../../src/stores/inventoryStore'
import { http } from '../../src/api.js'
import { push } from 'notivue'

/*
  Les règles des Réserves du Bilan des stocks (jour même) : pas plus que le stock affiché (1), sans inventaire (2), un collage plus bas (3),
  « Inscrire au registre » (4), deux appareils (6), qui voit quoi (7), l'export (8). La date passée (5) est dans inventoryReservesPastDate.test.js.
  Le serveur est simulé ; le contrôle du stock se fait dans la page, le serveur ne le connaît pas.
*/
vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }))
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), put: vi.fn(), post: vi.fn() } }))

const messages = { fr: readLocale('fr'), en: readLocale('en') }
const TEXT = messages.fr.EconomyReserves
const PAIN = 'Miches de pain'
const VIANDE = 'Morceaux de viande'
const STOCK = '596Miches de pain2980\n121Morceaux de viande605'
const LOW = '150Miches de pain750\n121Morceaux de viande605'
const army = { id: 1, name: 'Armée', items: [{ name: PAIN, quantity: 200 }], active: true, version: 3 }
const second = { id: 5, name: 'Second', items: [{ name: PAIN, quantity: 100 }], active: true, version: 1 }
const old = { id: 2, name: 'Guerre', items: [{ name: PAIN, quantity: 500 }], active: false, version: 1 }

const ok = data => Promise.resolve({ data })
const refuse = (status, data) => Promise.reject({ response: { status, data } })
const registry = () => ({
  province: { id: 3, name: 'Artois' }, can_write: true, today: '2026-05-24', backdate_min: '2026-05-06',
  mandate: { in_office_from: '2026-05-20' }, snapshots: [{ id: 9, taken_on: '2026-05-23', raw: STOCK, by_me: true, replaced: null, reserves: null }],
})

let list
let pinia
const mounted = []
// La page s'ouvre vide (Greg, 16/12/2026) : on colle l'inventaire, sauf si la visite en cours l'a gardé.
const fillStock = async w => {
  const field = w.find('[data-testid="inventory-paste"]')
  if (field.element.value) return
  await field.setValue(STOCK)
  await flushPromises()
}
async function mountPage({ reserves = [army], flag = true, canWrite = true, listCanWrite = canWrite, loggedIn = true, scopesFail = false, fresh = true } = {}) {
  if (fresh) {
    pinia = createPinia()
    setActivePinia(pinia)
    const cookies = useCookieStore()
    cookies.initializeCookies()
    cookies.acceptPreferences() // le navigateur accepte d'écrire : un enregistrement en `localStorage` serait donc visible
    if (loggedIn) useAuthStore().$patch({ user: { characters: [{ id: 7, pseudo: 'Artifice' }] }, token: 'jeton' })
  } else {
    setActivePinia(pinia)
  }
  list = () => ok({ success: true, reserves, can_write: listCanWrite })
  http.get.mockImplementation(url => {
    if (url.endsWith('inventory-scopes')) {
      if (scopesFail) return refuse(500, {})
      return ok({ personal: { id: 7, can_write: true }, city: null, province: { id: 3, name: 'Artois', can_write: canWrite, can_read: true }, ...(flag === 'absent' ? {} : { reserves: flag }) })
    }
    if (url.includes('inventory-reserves/')) return list()
    if (url.includes('inventory-settings/')) return ok({ settings: { data: { exportQtyFormat: 'prefix' }, version: 1 } })
    if (url.endsWith('inventory/personal')) return ok({ inventory: { raw: STOCK } })
    if (url.endsWith('inventory/province')) return ok(registry())
    return ok({})
  })
  const w = mount(EconomyInventory, {
    global: { plugins: [createI18n({ legacy: false, locale: 'fr', messages }), createTestRouter('/app/eco/inventaire')], stubs: { 'v-icon': true } },
  })
  mounted.push(w)
  await flushPromises()
  if (loggedIn) {
    const button = w.find('[data-testid="inventory-level-province"]')
    if (button.exists()) {
      await button.trigger('click')
      await flushPromises()
    }
    if (canWrite) await fillStock(w)
  }
  return w
}

const $ = (w, id) => w.find(`[data-testid="${id}"]`)
const click = async (w, id) => { await $(w, id).trigger('click'); await flushPromises() }
const clickNth = async (w, id, n) => { await w.findAll(`[data-testid="${id}"]`)[n].trigger('click'); await flushPromises() }
const paste = async (w, text) => { await $(w, 'inventory-paste').setValue(text); await flushPromises() }
const submit = async w => { await $(w, 'reserve-modal').find('form').trigger('submit'); await flushPromises() }
async function fill(w, name, quantity, item = PAIN) {
  await $(w, 'reserve-name').setValue(name)
  await $(w, 'reserve-item').setValue(item)
  await $(w, 'reserve-quantity').setValue(quantity)
  await submit(w)
}
async function fillRows(w, name, rows) {
  await $(w, 'reserve-name').setValue(name)
  for (let i = 1; i < rows.length; i++) await click(w, 'reserve-add-item')
  const items = w.findAll('[data-testid="reserve-item"]')
  const quantities = w.findAll('[data-testid="reserve-quantity"]')
  for (const [i, [item, quantity]] of rows.entries()) {
    await items[i].setValue(item)
    await quantities[i].setValue(quantity)
  }
  await submit(w)
}
async function hideItem(w, name) {
  const label = messages.fr.EconomyInventory.HideItem
  const row = w.findAll('li').find(li => li.text().includes(name) && li.find(`button[aria-label="${label}"]`).exists())
  await row.find(`button[aria-label="${label}"]`).trigger('click')
  await flushPromises()
}
const lines = w => w.findAll('[data-testid="item-reserved"]').map(n => n.text())
const reserveWrites = () => [...http.post.mock.calls, ...http.put.mock.calls].filter(([url]) => url.includes('inventory-reserves'))
const reserveReads = () => http.get.mock.calls.filter(([url]) => url.includes('inventory-reserves'))
const storages = () => [localStorage, sessionStorage].map(s => Array.from({ length: s.length }, (_, i) => `${s.key(i)}=${s.getItem(s.key(i))}`).join('\n')).join('\n--\n')
const copied = async w => {
  const writeText = vi.fn().mockResolvedValue()
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  await click(w, 'export-btn')
  expect(writeText).toHaveBeenCalledTimes(1)
  return writeText.mock.calls[0][0]
}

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

describe('Règle 1 — pas plus que le stock affiché', () => {
  it('création : la somme de toutes les réserves actives, la nouvelle comprise, doit tenir ; égal au stock passe, un de plus est refusé ; une désactivée ne compte pas', async () => {
    const w = await mountPage({ reserves: [army, old] }) // 200 actif ; 500 désactivé (compté, il ferait 1096)
    await click(w, 'reserve-new')
    await fill(w, 'Neuve', 397)
    expect(http.post).not.toHaveBeenCalled()
    expect($(w, 'reserve-error').text()).toContain('Miches de pain (réservé : 597, en stock : 596)')
    expect($(w, 'reserve-modal').exists()).toBe(true)

    http.post.mockReturnValue(ok({ reserves: [army, { ...second, name: 'Neuve', items: [{ name: PAIN, quantity: 396 }] }], can_write: true }))
    await fill(w, 'Neuve', 396)
    expect(http.post).toHaveBeenCalledTimes(1)
    expect(http.post.mock.calls[0][1]).toEqual({ name: 'Neuve', items: [{ name: PAIN, quantity: 396 }] })
  })

  it('chaque objet en trop est nommé, et rien ne part ; au stock exact pour chacun, tout passe', async () => {
    const w = await mountPage({ reserves: [] })
    await click(w, 'reserve-new')
    await fillRows(w, 'Double', [[PAIN, 600], [VIANDE, 130]])
    expect(http.post).not.toHaveBeenCalled()
    const error = $(w, 'reserve-error').text()
    expect(error).toContain('Miches de pain (réservé : 600, en stock : 596)')
    expect(error).toContain('Morceaux de viande (réservé : 130, en stock : 121)')

    http.post.mockReturnValue(ok({ reserves: [], can_write: true }))
    await fillRows(w, 'Double', [[PAIN, 596], [VIANDE, 121]])
    expect(http.post).toHaveBeenCalledTimes(1)
    expect(http.post.mock.calls[0][1]).toEqual({ name: 'Double', items: [{ name: PAIN, quantity: 596 }, { name: VIANDE, quantity: 121 }] })
  })

  it('seuls les objets de cette réserve sont contrôlés : un dépassement ailleurs ne la bloque pas', async () => {
    const w = await mountPage({ reserves: [army] })
    await paste(w, LOW) // le pain (200 réservés) dépasse déjà : 150 en stock
    expect($(w, 'reserves-alert').exists()).toBe(true)
    await click(w, 'reserve-new')
    await fill(w, 'Pain en plus', 1)
    expect(http.post).not.toHaveBeenCalled() // témoin : une réserve qui touche le pain est refusée

    http.post.mockReturnValue(ok({ reserves: [army], can_write: true }))
    await fill(w, 'Viande', 50, VIANDE)
    expect(http.post).toHaveBeenCalledTimes(1)
  })

  it('un objet absent de l\'inventaire vaut 0 : modifier une active ou réactiver une désactivée qui le porte est refusé', async () => {
    const meat = { id: 4, name: 'Cuisine', items: [{ name: VIANDE, quantity: 100 }], active: true, version: 2 }
    const w = await mountPage({ reserves: [army, meat] })
    await paste(w, '596Miches de pain2980') // plus de viande
    await clickNth(w, 'reserve-edit', 1)
    await fill(w, 'Cuisine', 10, VIANDE)
    expect(http.put).not.toHaveBeenCalled()
    expect($(w, 'reserve-error').text()).toContain('Morceaux de viande (réservé : 10, en stock : 0)')
    w.unmount()
    mounted.pop()

    const asleep = { ...meat, active: false, items: [{ name: VIANDE, quantity: 50 }] }
    const again = await mountPage({ reserves: [army, asleep] })
    await paste(again, '596Miches de pain2980')
    await click(again, 'reserve-reactivate')
    expect(http.put).not.toHaveBeenCalled()
    expect($(again, 'reserves-message').text()).toContain('Morceaux de viande (réservé : 50, en stock : 0)')
  })

  it('modifier une active : les autres actives comptent, son ancienne quantité non ; la version lue part avec', async () => {
    const w = await mountPage({ reserves: [army, second] }) // 200 + 100
    await clickNth(w, 'reserve-edit', 1)
    await fill(w, 'Second', 397) // 200 + 397 = 597
    expect(http.put).not.toHaveBeenCalled()
    expect($(w, 'reserve-error').text()).toContain('Miches de pain (réservé : 597, en stock : 596)')

    http.put.mockReturnValue(ok({ reserves: [army, { ...second, items: [{ name: PAIN, quantity: 396 }], version: 2 }], can_write: true }))
    await fill(w, 'Second', 396) // 200 + 396 = 596, et non 200 + 100 + 396
    expect(http.put).toHaveBeenCalledTimes(1)
    expect(http.put).toHaveBeenCalledWith('characters/7/inventory-reserves/province/5', { name: 'Second', items: [{ name: PAIN, quantity: 396 }], active: true, version: 1 }, expect.anything())
  })

  it('réactiver : refusé d\'une unité au-dessus, accepté au stock exact, avec active: true et la version lue', async () => {
    const tooMuch = await mountPage({ reserves: [army, { ...old, items: [{ name: PAIN, quantity: 397 }] }] })
    await click(tooMuch, 'reserve-reactivate')
    expect(http.put).not.toHaveBeenCalled()
    expect($(tooMuch, 'reserves-message').text()).toContain('Miches de pain (réservé : 597, en stock : 596)')

    const fits = await mountPage({ reserves: [army, { ...old, items: [{ name: PAIN, quantity: 396 }] }] })
    http.put.mockReturnValue(ok({ reserves: [army, { ...old, active: true }], can_write: true }))
    await click(fits, 'reserve-reactivate')
    expect(http.put).toHaveBeenCalledTimes(1)
    expect(http.put.mock.calls[0][1]).toEqual({ name: 'Guerre', items: [{ name: PAIN, quantity: 396 }], active: true, version: 1 })
  })

  it('un objet masqué à l\'écran compte dans le stock', async () => {
    const w = await mountPage({ reserves: [] })
    await hideItem(w, PAIN)
    http.post.mockReturnValue(ok({ reserves: [army], can_write: true }))
    await click(w, 'reserve-new')
    await fill(w, 'Tout', 596)
    expect(http.post).toHaveBeenCalledTimes(1)
    expect(http.post.mock.calls[0][1].items).toEqual([{ name: PAIN, quantity: 596 }])
  })
})

describe('Règle 2 — sans inventaire', () => {
  it.each([[''], ['   '], ['du texte sans aucun objet reconnu']])('champ « %s » : le bloc des réserves est caché, rien n\'est envoyé, et il revient avec l\'inventaire', async text => {
    const w = await mountPage({ reserves: [army, old] })
    expect($(w, 'reserve-new').exists()).toBe(true) // témoin : avec un inventaire, le bloc est là
    await paste(w, text)
    if (text.trim()) expect($(w, 'no-items-msg').exists()).toBe(true) // témoin : le texte est bien lu et ne donne aucun objet
    expect($(w, 'reserves-block').exists()).toBe(false)
    expect($(w, 'reserves-alert').exists()).toBe(false)
    expect(reserveWrites()).toHaveLength(0)

    await paste(w, STOCK)
    expect($(w, 'reserve').text()).toContain('Armée')
    expect($(w, 'reserves-inactive').text()).toContain('Guerre')
  })
})

describe('Règle 3 — un collage plus bas', () => {
  it('une alerte, rien n\'est envoyé ni modifié, « disponible 0 » et jamais un nombre négatif, et l\'alerte part quand le stock remonte', async () => {
    const w = await mountPage({ reserves: [army, second] }) // 300 réservés
    expect($(w, 'reserves-alert').exists()).toBe(false)
    const before = reserveWrites().length
    await paste(w, '250Miches de pain1250\n121Morceaux de viande605')
    expect($(w, 'reserves-alert').text()).toBe('Le stock ne couvre plus vos réserves : Miches de pain (réservé : 300, en stock : 250). Rien n\'a été modifié.')
    expect(lines(w)).toEqual(['réservé 300 · disponible 0'])
    expect(w.text()).not.toMatch(/disponible\s*-/)
    expect(w.text()).not.toMatch(/-\d+\s*$/m)
    expect(reserveWrites()).toHaveLength(before)
    expect(http.post).not.toHaveBeenCalled()
    expect($(w, 'reserves-active').text()).toContain('Miches de pain 200')
    expect($(w, 'reserves-active').text()).toContain('Miches de pain 100')

    await paste(w, STOCK)
    expect($(w, 'reserves-alert').exists()).toBe(false)
    expect(lines(w)).toEqual(['réservé 300 · disponible 296'])
  })
})

describe('Règle 4 — « Inscrire au registre », le jour même', () => {
  it('relit les réserves juste avant d\'inscrire, puis le POST part sans champ `reserves` ni `date`', async () => {
    const w = await mountPage({ reserves: [army, old] })
    const reads = reserveReads().length
    http.post.mockReturnValue(ok({ snapshot: { taken_on: '2026-05-24' } }))
    await click(w, 'registry-record')
    expect(reserveReads()).toHaveLength(reads + 1)
    expect(http.post).toHaveBeenCalledTimes(1)
    const lastRead = http.get.mock.calls.map(([url], i) => (url.includes('inventory-reserves/province') ? http.get.mock.invocationCallOrder[i] : 0)).reduce((a, b) => Math.max(a, b), 0)
    expect(lastRead).toBeLessThan(http.post.mock.invocationCallOrder[0])
    const [url, body] = http.post.mock.calls[0]
    expect(url).toBe('characters/7/inventory/province')
    expect(body).toEqual({ raw: STOCK })
    expect(body).not.toHaveProperty('reserves')
    expect(body).not.toHaveProperty('date')
  })

  it('une relecture qui échoue : aucun POST, et la page le dit', async () => {
    const w = await mountPage()
    const reads = reserveReads().length
    list = () => refuse(500, {})
    await click(w, 'registry-record')
    expect(reserveReads()).toHaveLength(reads + 1) // témoin : la relecture a bien été tentée
    expect(http.post).not.toHaveBeenCalled()
    expect(push.error).toHaveBeenCalledWith(TEXT.LoadError)
  })

  it('les réserves relues dépassent l\'inventaire : aucun POST, les objets sont nommés ; le refus disparaît quand les réserves sont corrigées', async () => {
    const w = await mountPage({ reserves: [army] })
    list = () => ok({ reserves: [army, { ...old, active: true }], can_write: true }) // ajoutée depuis un autre appareil
    await click(w, 'registry-record')
    expect(http.post).not.toHaveBeenCalled()
    expect($(w, 'registry-refused').text()).toContain('Miches de pain (réservé : 700, en stock : 596)')

    http.put.mockReturnValue(ok({ reserves: [army, old], can_write: true }))
    await clickNth(w, 'reserve-deactivate', 1) // la corriger : la désactiver
    expect(http.put).toHaveBeenCalledTimes(1)
    expect($(w, 'registry-refused').exists()).toBe(false)
  })

  it('l\'inventaire est trop bas : aucun POST ; le refus disparaît quand l\'inventaire est corrigé, et l\'inscription part alors', async () => {
    const w = await mountPage({ reserves: [army] })
    await paste(w, LOW)
    await click(w, 'registry-record')
    expect(http.post).not.toHaveBeenCalled()
    expect($(w, 'registry-refused').text()).toContain('Miches de pain (réservé : 200, en stock : 150)')

    await paste(w, STOCK)
    expect($(w, 'registry-refused').exists()).toBe(false)
    http.post.mockReturnValue(ok({ snapshot: { taken_on: '2026-05-24' } }))
    await click(w, 'registry-record')
    expect(http.post).toHaveBeenCalledTimes(1)
    expect(http.post.mock.calls[0][1]).toEqual({ raw: STOCK })
  })

  it('une réserve désactivée ne bloque pas l\'inscription, même au-delà du stock', async () => {
    const w = await mountPage({ reserves: [army, old] })
    http.post.mockReturnValue(ok({ snapshot: { taken_on: '2026-05-24' } }))
    await click(w, 'registry-record')
    expect($(w, 'registry-refused').exists()).toBe(false)
    expect(http.post).toHaveBeenCalledTimes(1)
  })
})

describe('Règle 6 — deux appareils', () => {
  it('un 409 avec `current` : la liste devient celle de `current`, la fenêtre reste ouverte, le nouvel envoi porte la version lue à l\'ouverture', async () => {
    const w = await mountPage()
    const theirs = { ...army, items: [{ name: PAIN, quantity: 300 }], version: 4 }
    http.put.mockImplementationOnce(() => refuse(409, { code: 'reserve_version_conflict', messages: { fr: 'Modifiée ailleurs.' }, current: { reserves: [theirs], can_write: true } }))
    await click(w, 'reserve-edit')
    await fill(w, 'Armée', 100)
    expect(http.put).toHaveBeenCalledTimes(1)
    expect($(w, 'reserve-modal').exists()).toBe(true)
    expect($(w, 'reserve-error').text()).toBe('Modifiée ailleurs.')
    expect(lines(w)).toEqual(['réservé 300 · disponible 296'])
    expect($(w, 'reserves-active').text()).toContain('Miches de pain 300')

    http.put.mockImplementationOnce(() => ok({ reserves: [{ ...theirs, items: [{ name: PAIN, quantity: 100 }], version: 5 }], can_write: true }))
    await fill(w, 'Armée', 100)
    expect(http.put).toHaveBeenCalledTimes(2)
    expect(http.put.mock.calls[1][1]).toEqual({ name: 'Armée', items: [{ name: PAIN, quantity: 100 }], active: true, version: 3 })
    expect($(w, 'reserve-modal').exists()).toBe(false)

    http.put.mockImplementationOnce(() => ok({ reserves: [{ ...theirs, version: 6 }], can_write: true }))
    await click(w, 'reserve-edit') // rouverte : la version lue est maintenant celle de la liste affichée
    await fill(w, 'Armée', 50)
    expect(http.put.mock.calls[2][1].version).toBe(5)
  })
})

describe('Règle 7 — qui voit quoi', () => {
  it.each([
    ['sans compte', { loggedIn: false }],
    ['un serveur sans le drapeau', { flag: 'absent' }],
    ['un serveur qui dit reserves: false', { flag: false }],
    ['une lecture des niveaux qui échoue', { scopesFail: true }],
  ])('%s : ni bloc, ni appel à inventory-reserves, ni option d\'export', async (_name, options) => {
    const w = await mountPage({ reserves: [army], ...options })
    await paste(w, STOCK)
    expect($(w, 'export-btn').exists()).toBe(true) // témoin : l'inventaire est lu et l'export offert
    expect($(w, 'reserves-block').exists()).toBe(false)
    expect($(w, 'export-reserves-toggle').exists()).toBe(false)
    expect(w.text()).not.toContain('Armée')
    expect(http.get.mock.calls.some(([url]) => url.includes('inventory-reserves'))).toBe(false)
    expect(reserveWrites()).toHaveLength(0)
  })

  it('témoin : avec un compte et le drapeau, le bloc, l\'appel et l\'option d\'export existent', async () => {
    const w = await mountPage()
    expect($(w, 'reserves-block').exists()).toBe(true)
    expect(reserveReads().length).toBeGreaterThan(0)
    expect($(w, 'export-reserves-toggle').exists()).toBe(true)
    expect($(w, 'reserve-new').exists()).toBe(true)
    expect($(w, 'reserve-edit').exists()).toBe(true)
    expect($(w, 'reserve-deactivate').exists()).toBe(true)
  })

  it.each([
    ['le dirigeant, le serveur le dit partout', { canWrite: false, listCanWrite: false }],
    ['le dirigeant, mais le serveur lui laisse écrire dans les réserves', { canWrite: false, listCanWrite: true }],
    ['un droit sur le niveau mais pas sur les réserves', { canWrite: true, listCanWrite: false }],
  ])('%s : réserves actives et désactivées visibles, aucun bouton dans le bloc', async (_name, options) => {
    const w = await mountPage({ reserves: [army, old], ...options })
    expect($(w, 'reserve').text()).toContain('Armée')
    expect($(w, 'reserves-inactive').text()).toContain('Guerre')
    expect($(w, 'reserves-block').findAll('button')).toHaveLength(0)
    expect($(w, 'reserve-new').exists()).toBe(false)
    expect($(w, 'reserve-edit').exists()).toBe(false)
    expect($(w, 'reserve-deactivate').exists()).toBe(false)
    expect($(w, 'reserve-off-edit').exists()).toBe(false)
    expect($(w, 'reserve-reactivate').exists()).toBe(false)
  })
})

describe('Règle 8 — l\'export', () => {
  it('éteint à chaque ouverture : allumé, puis la page quittée et rouverte (même session), il est éteint ; un changement de niveau l\'éteint aussi', async () => {
    const w = await mountPage({ reserves: [army] })
    expect($(w, 'export-reserves').attributes('aria-checked')).toBe('false')
    await click(w, 'export-reserves')
    expect($(w, 'export-reserves').attributes('aria-checked')).toBe('true')
    expect($(w, 'export-reserves-toggle').text()).toBe(TEXT.ExportWith)

    w.unmount()
    mounted.pop()
    const back = await mountPage({ reserves: [army], fresh: false })
    expect($(back, 'export-reserves').attributes('aria-checked')).toBe('false')
    expect($(back, 'export-reserves-toggle').text()).toBe(TEXT.ExportWithout)

    await click(back, 'export-reserves')
    expect($(back, 'export-reserves').attributes('aria-checked')).toBe('true')
    await click(back, 'inventory-level-personal')
    await click(back, 'inventory-level-province')
    expect($(back, 'export-reserves').attributes('aria-checked')).toBe('false')
  })

  it('l\'option n\'est enregistrée nulle part : ni requête au serveur, ni navigateur', async () => {
    const w = await mountPage({ reserves: [army] })
    useCookieStore().setComfortData('temoin_ecriture', 'oui')
    const withWitness = storages()
    expect(withWitness).toContain('temoin_ecriture') // témoin : une écriture dans le navigateur se verrait

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const writes = http.put.mock.calls.length + http.post.mock.calls.length
    await $(w, 'export-reserves').trigger('click')
    await vi.advanceTimersByTimeAsync(SAVE_DELAY + 500)
    expect($(w, 'export-reserves').attributes('aria-checked')).toBe('true')
    expect(http.put.mock.calls.length + http.post.mock.calls.length).toBe(writes)
    expect(storages()).toBe(withWitness)
  })

  it('éteinte : le message ne dit rien des réserves ; allumée : les réserves actives affichées seulement', async () => {
    const w = await mountPage({ reserves: [army, old] })
    const off = await copied(w)
    expect(off).toContain('596 Miches de pain') // témoin : l'inventaire est bien exporté
    expect(off).not.toMatch(/réserv/i)
    expect(off).not.toContain('Armée')
    expect(off).not.toContain('Guerre')

    await click(w, 'export-reserves')
    const on = await copied(w)
    expect(on).toContain('596 Miches de pain (réservé : 200, disponible : 396)')
    expect(on).toContain('Armée : 200 Miches de pain')
    expect(on).not.toContain('Guerre')
    expect(on).not.toContain('500 Miches de pain')
  })

  it('jamais un objet que le joueur a masqué, ni dans la réserve ni ailleurs', async () => {
    const mixed = { id: 8, name: 'Mixte', items: [{ name: PAIN, quantity: 100 }, { name: VIANDE, quantity: 50 }], active: true, version: 1 }
    const w = await mountPage({ reserves: [mixed] })
    await click(w, 'export-reserves')
    const all = await copied(w)
    expect(all).toContain('Mixte : 100 Miches de pain, 50 Morceaux de viande') // témoin : rien de masqué, tout sort

    await hideItem(w, VIANDE)
    const some = await copied(w)
    expect(some).toContain('Mixte : 100 Miches de pain')
    const message = some.split('[spoiler]')[0] // le collage d'origine, joint en spoiler, n'est pas ce que l'export montre
    expect(message).not.toContain('Morceaux de viande')
    expect(message).not.toContain('50 ')
  })
})
