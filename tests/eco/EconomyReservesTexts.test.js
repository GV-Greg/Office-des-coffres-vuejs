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
  Les textes validés des Réserves, tels que le joueur les lit à l'écran du Bilan des stocks, en français ET en anglais (règles 1, 2 et 4 du
  fichier de comportement). Les phrases ci-dessous sont recopiées du texte validé : aucune n'est prise dans les fichiers du site.
*/
vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }))
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), put: vi.fn(), post: vi.fn() } }))

const messages = { fr: readLocale('fr'), en: readLocale('en') }
const PAIN = 'Miches de pain'
const VIANDE = 'Morceaux de viande'
const STOCK = '596Miches de pain2980\n121Morceaux de viande605'
const LOW = '150Miches de pain750\n121Morceaux de viande605'
const army = { id: 1, name: 'Armée', items: [{ name: PAIN, quantity: 200 }, { name: VIANDE, quantity: 50 }], active: true, version: 3 }
const armyPain = { id: 1, name: 'Armée', items: [{ name: PAIN, quantity: 200 }], active: true, version: 3 }
const old = { id: 2, name: 'Guerre', items: [{ name: PAIN, quantity: 500 }], active: false, version: 1 }
const oldSmall = { id: 2, name: 'Guerre', items: [{ name: PAIN, quantity: 100 }], active: false, version: 1 }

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
async function mountPage({ lang, reserves = [armyPain], snapshots, failing = false } = {}) {
  setActivePinia(createPinia())
  useAuthStore().$patch({ user: { characters: [{ id: 7, pseudo: 'Artifice' }] }, token: 'jeton' })
  list = () => (failing ? refuse(500, {}) : ok({ success: true, reserves, can_write: true }))
  http.get.mockImplementation(url => {
    if (url.endsWith('inventory-scopes')) {
      return ok({ personal: { id: 7, can_write: true }, city: null, province: { id: 3, name: 'Artois', can_write: true, can_read: true }, reserves: true })
    }
    if (url.includes('inventory-reserves/')) return list()
    if (url.includes('inventory-settings/')) return ok({ settings: { data: { exportQtyFormat: 'prefix' }, version: 1 } })
    if (url.endsWith('inventory/personal')) return ok({ inventory: { raw: STOCK } })
    if (url.endsWith('inventory/province')) return ok(registry(snapshots))
    return ok({})
  })
  const w = mount(EconomyInventory, {
    global: { plugins: [createI18n({ legacy: false, locale: lang, messages }), createTestRouter('/app/eco/inventaire')], stubs: { 'v-icon': true } },
  })
  await flushPromises()
  await w.find('[data-testid="inventory-level-province"]').trigger('click')
  await flushPromises()
  await fillStock(w)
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

// Les textes validés. `{…}` des textes d'origine est déjà rempli ici : les nombres et les objets sont ceux de chaque scénario.
const TEXTS = {
  fr: {
    title: 'Réserves',
    newButton: 'Nouvelle réserve',
    empty: 'Aucune réserve. Mettez des quantités de côté pour voir ce qui reste disponible.',
    newTitle: 'Nouvelle réserve',
    editTitle: 'Modifier la réserve',
    labels: ['Nom de la réserve', 'Article', 'Quantité'],
    addItem: 'Ajouter un article',
    removeItem: 'Retirer « Miches de pain »',
    save: 'Enregistrer',
    edit: 'Modifier',
    deactivate: 'Désactiver',
    reactivate: 'Réactiver',
    inactive: 'Réserves désactivées (1)',
    line: 'réservé 200 · disponible 396',
    alert: 'Le stock ne couvre plus vos réserves : Miches de pain (réservé : 200, en stock : 150). Rien n\'a été modifié.',
    refused: 'Réserve non enregistrée : vos réserves actives dépasseraient le stock affiché pour Miches de pain (réservé : 700, en stock : 596).',
    saved: 'Réserve « Armée » enregistrée.',
    deactivated: 'Réserve « Armée » désactivée.',
    reactivated: 'Réserve « Armée » réactivée.',
    loadError: 'Impossible de charger les réserves.',
    exportWith: 'Avec les réserves',
    exportWithout: 'Sans les réserves',
    recordRefused: 'Cet inventaire ne couvre pas vos réserves : Miches de pain (réservé : 700, en stock : 596). Corrigez-les avant de l\'inscrire au registre.',
    dated: {
      title: 'Réserves du 22/05/1474',
      hint: 'Notez les réserves de ce jour-là, ou laissez vide. Elles ne seront enregistrées qu\'avec l\'inscription au registre. Vos réserves actuelles ne changent pas.',
      empty: 'Aucune réserve notée pour cette date.',
      restored: 'Ces réserves viennent de l\'inscription déjà faite à cette date.',
      locked: 'Une inscription antérieure à votre prise de fonction existe déjà à cette date : ses réserves ne peuvent pas être modifiées.',
      newButton: 'Nouvelle réserve',
      edit: 'Modifier',
      remove: 'Retirer',
      confirm: 'Valider',
      cancel: 'Annuler',
      refused: 'Réserve non notée : les réserves de ce jour-là dépasseraient le stock affiché pour Miches de pain (réservé : 597, en stock : 596).',
      notCovered: 'Cet inventaire ne couvre pas les réserves notées pour ce jour-là : Miches de pain (réservé : 596, en stock : 150). Corrigez-les avant de l\'inscrire au registre.',
    },
    forum: ['596 Miches de pain (réservé : 200, disponible : 396)', 'Armée : 200 Miches de pain, 50 Morceaux de viande'],
  },
  en: {
    title: 'Reserves',
    newButton: 'New reserve',
    empty: 'No reserves. Set quantities aside to see what remains available.',
    newTitle: 'New reserve',
    editTitle: 'Edit reserve',
    labels: ['Reserve name', 'Item', 'Quantity'],
    addItem: 'Add an item',
    removeItem: 'Remove "Miches de pain"',
    save: 'Save',
    edit: 'Edit',
    deactivate: 'Deactivate',
    reactivate: 'Reactivate',
    inactive: 'Deactivated reserves (1)',
    line: 'reserved 200 · available 396',
    alert: 'The stock no longer covers your reserves: Miches de pain (reserved: 200, in stock: 150). Nothing has been changed.',
    refused: 'Reserve not saved: your active reserves would exceed the stock shown for Miches de pain (reserved: 700, in stock: 596).',
    saved: 'Reserve "Armée" saved.',
    deactivated: 'Reserve "Armée" deactivated.',
    reactivated: 'Reserve "Armée" reactivated.',
    loadError: 'Unable to load the reserves.',
    exportWith: 'With reserves',
    exportWithout: 'Without reserves',
    recordRefused: 'This inventory does not cover your reserves: Miches de pain (reserved: 700, in stock: 596). Correct them before saving it to the registry.',
    dated: {
      title: 'Reserves on 22/05/1474',
      hint: 'Enter the reserves of that day, or leave this empty. They will only be saved with the registry entry. Your current reserves do not change.',
      empty: 'No reserves entered for this date.',
      restored: 'These reserves come from the entry already made for this date.',
      locked: 'An entry from before you took office already exists for this date: its reserves cannot be changed.',
      newButton: 'New reserve',
      edit: 'Edit',
      remove: 'Remove',
      confirm: 'Confirm',
      cancel: 'Cancel',
      refused: 'Reserve not added: the reserves of that day would exceed the stock shown for Miches de pain (reserved: 597, in stock: 596).',
      notCovered: 'This inventory does not cover the reserves entered for that day: Miches de pain (reserved: 596, in stock: 150). Correct them before saving it to the registry.',
    },
    forum: ['596 Miches de pain (réservé : 200, disponible : 396)', 'Armée : 200 Miches de pain, 50 Morceaux de viande'],
  },
}

describe.each(['fr', 'en'])('Réserves, textes du Bilan des stocks (%s)', lang => {
  const T = TEXTS[lang]

  it('le bloc : titre, bouton, actions, ligne d\'un objet, liste repliée', async () => {
    const w = await mountPage({ lang, reserves: [armyPain, old] })
    expect($(w, 'reserves-title').text()).toBe(T.title)
    expect($(w, 'reserve-new').text()).toBe(T.newButton)
    expect($(w, 'reserve-edit').text()).toBe(T.edit)
    expect($(w, 'reserve-deactivate').text()).toBe(T.deactivate)
    expect($(w, 'reserves-inactive').find('summary').text()).toBe(T.inactive)
    expect($(w, 'reserve-off-edit').text()).toBe(T.edit)
    expect($(w, 'reserve-reactivate').text()).toBe(T.reactivate)
    expect(lines(w)).toEqual([T.line])
  })

  it('aucune réserve : la phrase d\'invitation, sans ligne ni liste', async () => {
    const w = await mountPage({ lang, reserves: [] })
    expect($(w, 'reserves-empty').text()).toBe(T.empty)
    expect($(w, 'reserve').exists()).toBe(false)
    expect(lines(w)).toEqual([])
  })

  it('la fenêtre : titres, champs, boutons, bouton « Retirer » d\'un article', async () => {
    const w = await mountPage({ lang, reserves: [armyPain] })
    await click(w, 'reserve-new')
    expect($(w, 'reserve-modal').find('h3').text()).toBe(T.newTitle)
    const labels = $(w, 'reserve-modal').findAll('label').map(label => label.text())
    expect(labels).toHaveLength(3)
    T.labels.forEach((text, index) => expect(labels[index].startsWith(text), text).toBe(true))
    expect($(w, 'reserve-add-item').text()).toBe(T.addItem)
    expect($(w, 'reserve-submit').text()).toBe(T.save)
    expect($(w, 'reserve-cancel').exists()).toBe(false) // la croix suffit (charte § 6.7)

    await $(w, 'reserve-item').setValue(PAIN)
    await click(w, 'reserve-add-item')
    const removes = w.findAll('[data-testid="reserve-remove-item"]')
    expect(removes).toHaveLength(2)
    expect(removes[0].attributes('aria-label')).toBe(T.removeItem)
    expect(removes[0].attributes('title')).toBe(T.removeItem)

    await click(w, 'modal-close')
    expect($(w, 'reserve-modal').exists()).toBe(false)
    await click(w, 'reserve-edit')
    expect($(w, 'reserve-modal').find('h3').text()).toBe(T.editTitle)
  })

  it('les confirmations brèves : enregistrée, désactivée, réactivée', async () => {
    const w = await mountPage({ lang, reserves: [armyPain, oldSmall] })
    http.post.mockReturnValue(ok({ reserves: [armyPain, oldSmall], can_write: true }))
    await click(w, 'reserve-new')
    await fill(w, 'Armée', 100)
    expect(http.post).toHaveBeenCalledTimes(1)
    expect(push.success).toHaveBeenLastCalledWith(T.saved)

    http.put.mockReturnValue(ok({ reserves: [{ ...armyPain, active: false }, oldSmall], can_write: true }))
    await click(w, 'reserve-deactivate')
    expect(http.put).toHaveBeenCalledTimes(1)
    expect(push.success).toHaveBeenLastCalledWith(T.deactivated)

    http.put.mockReturnValue(ok({ reserves: [armyPain, oldSmall], can_write: true }))
    await click(w, 'reserve-reactivate') // la première désactivée de la liste : « Armée », qui vient d'être désactivée
    expect(http.put).toHaveBeenCalledTimes(2)
    expect(push.success).toHaveBeenLastCalledWith(T.reactivated)
    expect(push.success).toHaveBeenCalledTimes(3)
  })

  it('le refus d\'un dépassement dit l\'objet, ce qui serait réservé et le stock', async () => {
    const w = await mountPage({ lang, reserves: [armyPain] })
    await click(w, 'reserve-new')
    await fill(w, 'Guerre', 500)
    expect(http.post).not.toHaveBeenCalled()
    expect($(w, 'reserve-error').text()).toBe(T.refused)

    await fill(w, 'Guerre', 396) // témoin : 200 + 396 = 596, le stock exact passe
    expect(http.post).toHaveBeenCalledTimes(1)
  })

  it('un collage plus bas : l\'alerte, avec le détail de l\'objet', async () => {
    const w = await mountPage({ lang, reserves: [armyPain] })
    expect($(w, 'reserves-alert').exists()).toBe(false)
    await paste(w, LOW)
    expect($(w, 'reserves-alert').text()).toBe(T.alert)
  })

  it('l\'échec du chargement', async () => {
    const w = await mountPage({ lang, failing: true })
    expect($(w, 'reserves-load-error').text()).toBe(T.loadError)
    expect($(w, 'reserves-empty').exists()).toBe(false)
  })

  it('l\'inscription du jour même est refusée avec la phrase validée, puis part quand les réserves sont couvertes', async () => {
    const w = await mountPage({ lang, reserves: [armyPain] })
    list = () => ok({ reserves: [armyPain, { ...old, active: true }], can_write: true })
    await click(w, 'registry-record')
    expect(http.post).not.toHaveBeenCalled()
    expect($(w, 'registry-refused').text()).toBe(T.recordRefused)

    list = () => ok({ reserves: [armyPain], can_write: true })
    http.post.mockReturnValue(ok({ snapshot: { taken_on: '2026-05-24' } }))
    await click(w, 'registry-record')
    expect(http.post).toHaveBeenCalledTimes(1)
  })

  it('l\'export : « Sans les réserves » à l\'ouverture, « Avec les réserves » une fois allumé', async () => {
    const w = await mountPage({ lang, reserves: [armyPain] })
    expect($(w, 'export-reserves-toggle').text()).toBe(T.exportWithout)
    await click(w, 'export-reserves')
    expect($(w, 'export-reserves-toggle').text()).toBe(T.exportWith)
  })

  it('le message du forum reste en français, même quand l\'interface ne l\'est pas : l\'objet réservé, puis le titre « Réserves » et une ligne par réserve', async () => {
    const w = await mountPage({ lang, reserves: [army] })
    const writeText = vi.fn().mockResolvedValue()
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    await click(w, 'export-reserves')
    await click(w, 'export-btn')
    expect(writeText).toHaveBeenCalledTimes(1)
    const bbcode = writeText.mock.calls[0][0]
    expect(bbcode).toContain(`[*][b]${T.forum[0]}[/b]`)
    expect(bbcode).toContain('[b]Réserves[/b]')
    expect(bbcode).toContain(`[*][b]${T.forum[1]}[/b]`)
    expect(bbcode.indexOf('[b]Réserves[/b]')).toBeGreaterThan(bbcode.indexOf(T.forum[0]))
    expect(bbcode.indexOf(T.forum[1])).toBeGreaterThan(bbcode.indexOf('[b]Réserves[/b]'))
    expect(bbcode).not.toContain('Reserves')
    expect(bbcode).not.toContain('reserved')
  })

  it('le message du forum, réserves éteintes : ni mention ni titre', async () => {
    const w = await mountPage({ lang, reserves: [army] })
    const writeText = vi.fn().mockResolvedValue()
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    await click(w, 'export-btn')
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(writeText.mock.calls[0][0]).not.toContain('éservé')
    expect(writeText.mock.calls[0][0]).not.toContain('[b]Réserves[/b]')
  })

  describe('une date passée', () => {
    it('le bloc : titre daté, explication, bloc vide', async () => {
      const w = await mountPage({ lang, reserves: [armyPain] })
      await pickDate(w, '22')
      expect($(w, 'reserves-title').text()).toBe(T.dated.title)
      expect($(w, 'reserves-dated-hint').text()).toBe(T.dated.hint)
      expect($(w, 'reserves-empty').text()).toBe(T.dated.empty)
      expect($(w, 'reserve-new').text()).toBe(T.dated.newButton)
    })

    it('les boutons du bloc et du formulaire', async () => {
      const w = await mountPage({ lang, reserves: [armyPain] })
      await pickDate(w, '22')
      await click(w, 'reserve-new')
      expect($(w, 'reserve-modal').find('h3').text()).toBe(T.newTitle)
      expect($(w, 'reserve-submit').text()).toBe(T.dated.confirm)
      await fill(w, 'Royaume', 100)
      expect($(w, 'reserve').exists()).toBe(true)
      expect($(w, 'reserve-edit').text()).toBe(T.dated.edit)
      expect($(w, 'reserve-remove').text()).toBe(T.dated.remove)
    })

    it('le refus dans le formulaire, puis l\'alerte et le refus de l\'inscription après un collage plus bas', async () => {
      const w = await mountPage({ lang, reserves: [armyPain] })
      await pickDate(w, '22')
      await click(w, 'reserve-new')
      await fill(w, 'Trop', 597)
      expect($(w, 'reserve-error').text()).toBe(T.dated.refused)
      await fill(w, 'Juste', 596)
      expect($(w, 'reserve-modal').exists()).toBe(false)
      expect($(w, 'reserves-alert').exists()).toBe(false)
      await paste(w, LOW)
      expect($(w, 'reserves-alert').text()).toBe(T.dated.notCovered)
      await click(w, 'registry-record')
      expect(http.post).not.toHaveBeenCalled()
      expect($(w, 'registry-refused').text()).toBe(T.dated.notCovered)
    })

    it('une inscription déjà faite à cette date : la phrase de reprise', async () => {
      const entry = { id: 5, taken_on: '2026-05-21', raw: STOCK, by_me: true, replaced: null, reserves: [{ name: 'Siège', items: [{ name: PAIN, quantity: 40 }] }] }
      const w = await mountPage({ lang, snapshots: [entry] })
      await pickDate(w, '21')
      expect($(w, 'reserves-restored').text()).toBe(T.dated.restored)
      expect($(w, 'reserves-locked').exists()).toBe(false)
    })

    it('une inscription d\'avant la prise de fonction : la phrase du verrou, et plus d\'explication', async () => {
      const entry = { id: 5, taken_on: '2026-05-10', raw: STOCK, by_me: false, replaced: null, reserves: [{ name: 'Siège', items: [{ name: PAIN, quantity: 40 }] }] }
      const w = await mountPage({ lang, snapshots: [entry] })
      await pickDate(w, '10')
      expect($(w, 'reserves-locked').text()).toBe(T.dated.locked)
      expect($(w, 'reserves-restored').exists()).toBe(false)
      expect($(w, 'reserves-dated-hint').exists()).toBe(false)
    })
  })
})
