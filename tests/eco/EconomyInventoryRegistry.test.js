import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia, setActivePinia } from 'pinia'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import EconomyInventoryRegistry from '../../src/views/modules/economy/EconomyInventoryRegistry.vue'
import { useAuthStore } from '../../src/stores/authStore'
import { http } from '../../src/api.js'
import { readEconomyLocale } from '../helpers/readLocale'

/*
  Le Registre des stocks (PR 3a) : lecture de l'historique d'une ville ou d'une province, navigation
  dans le temps, comparaison de deux inscriptions. Aucune règle côté site : le serveur dit les niveaux ouverts. L'auteur d'une inscription
  en vigueur n'est jamais nommé ; seul le rédacteur d'une inscription REMPLACÉE l'est.
*/
vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), put: vi.fn(), post: vi.fn() } }))

const localesDir = resolve(dirname(fileURLToPath(import.meta.url)), '../../src/locales')
const fr = { ...JSON.parse(readFileSync(resolve(localesDir, 'fr.json'), 'utf-8')), ...readEconomyLocale('fr') }
const en = { ...JSON.parse(readFileSync(resolve(localesDir, 'en.json'), 'utf-8')), ...readEconomyLocale('en') }

const ok = data => Promise.resolve({ data })
const SCOPES = (over = {}) => ({
  success: true,
  personal: { id: 7, name: 'Artifice', can_write: true, can_read: true },
  city: { id: 1, name: 'Arras', can_write: true, can_read: true },
  province: { id: 3, name: 'Artois', can_write: true, can_read: true },
  ...over,
})
// Du plus récent au plus ancien, comme le serveur.
const PROVINCE_SNAPSHOTS = [
  { id: 3, taken_on: '2026-05-24', by_me: true, office_key: 'commissaire_commerce', replaced: { id: 9, pseudo: 'Marchand', office_key: 'commissaire_commerce', office_label: { fr: 'Commissaire au commerce', en: 'Trade Minister' }, replaced_at: '2026-05-24T10:00:00+02:00' }, raw: '#NomEnc.Actions possibles3500,00 écus\n700Miches de pain3500\n2Cailloux0' },
  { id: 2, taken_on: '2026-05-17', by_me: false, office_key: 'commissaire_commerce', replaced: null, raw: '#NomEnc.Actions possibles3000,00 écus\n500Miches de pain2500\n8Pommes0' },
  { id: 1, taken_on: '2026-05-10', by_me: false, office_key: 'commissaire_commerce', replaced: null, raw: '#NomEnc.Actions possibles3000,00 écus\n500Miches de pain2500' },
]
const CITY_SNAPSHOTS = [{ id: 20, taken_on: '2026-05-20', by_me: true, office_key: 'mayor', replaced: null, raw: '30Poissons900' }]

// `today` : le jour du jeu en cours, dit par le serveur (bascule à 04:00).
function serve({ scopes = SCOPES(), province = PROVINCE_SNAPSHOTS, city = CITY_SNAPSHOTS, canWrite = true, today = '2026-05-26', mandate = null } = {}) {
  http.get.mockImplementation(url => {
    if (url.endsWith('inventory-scopes')) return ok(scopes)
    if (url.includes('inventory-settings/')) return ok({ settings: { data: { itemCategories: {} }, version: 1, scope: {} } })
    if (url.endsWith('inventory/province')) return ok({ province: { id: 3, name: 'Artois' }, can_write: canWrite, snapshots: province, today, mandate })
    if (url.endsWith('inventory/city/registry')) return ok({ city: { id: 1, name: 'Arras' }, can_write: true, snapshots: city, today, mandate })
    return ok({})
  })
}

async function mountPage({ locale = 'fr', ...options } = {}) {
  setActivePinia(createPinia())
  useAuthStore().$patch({ user: { characters: [{ id: 7, pseudo: 'Artifice' }] }, token: 'jeton' })
  serve(options)
  const i18n = createI18n({ legacy: false, locale, messages: { fr, en } })
  const wrapper = mount(EconomyInventoryRegistry, {
    global: { plugins: [i18n], stubs: { RouterLink: { template: '<a><slot /></a>' }, 'v-icon': true } },
  })
  await flushPromises()
  return wrapper
}

const find = (w, id) => w.find(`[data-testid="${id}"]`)
const plain = text => text.replace(/\s+/g, ' ').trim() // espaces insécables des milliers compris

beforeEach(() => vi.clearAllMocks())

describe('Registre des stocks — les réserves de l\'inscription ouverte', () => {
  const withReserves = reserves => ({ scopes: SCOPES({ city: null }), province: [{ ...PROVINCE_SNAPSHOTS[0], ...(reserves === undefined ? {} : { reserves }) }] })

  it('des réserves : leur nom, leurs objets et leurs quantités, en lecture', async () => {
    const w = await mountPage(withReserves([{ name: 'Armée', items: [{ name: 'Miches de pain', quantity: 200 }, { name: 'Pommes', quantity: 5 }] }]))
    expect(find(w, 'registry-reserves').find('h3').text()).toBe('Réserves de ce jour-là')
    expect(plain(find(w, 'registry-reserve').text())).toBe('ArméeMiches de pain 200 · Pommes 5')
    expect(find(w, 'registry-reserves').findAll('button')).toHaveLength(0)
  })

  it('aucune réserve ce jour-là n\'est pas la même chose qu\'une inscription qui n\'en dit rien', async () => {
    expect(find(await mountPage(withReserves([])), 'registry-reserves-none').text()).toBe('Aucune réserve notée ce jour-là.')
    expect(find(await mountPage(withReserves(null)), 'registry-reserves-unknown').text()).toBe('Cette inscription n\'indique rien sur les réserves.')
  })

  it('un serveur qui n\'en parle pas encore : pas de section', async () => {
    expect(find(await mountPage(withReserves(undefined)), 'registry-reserves').exists()).toBe(false)
  })
})

describe('Registre des stocks — accès', () => {
  it('sans ville ni province : le registre le dit, aucun appel au registre', async () => {
    const w = await mountPage({ scopes: SCOPES({ city: null, province: null }) })
    expect(find(w, 'registry-no-access').text()).toBe(fr.EconomyInventoryRegistry.NoAccess)
    expect(w.find('h1').text()).toBe(fr.Economy.RegistryStocksLink)
    expect(find(w, 'registry-no-access').attributes('role')).toBe('alert') // le cadenas fermé et le message (AccessDenied), pas un simple texte
    expect(find(w, 'registry-no-access').find('v-icon-stub').attributes('name')).toBe('gi-padlock')
    expect(http.get.mock.calls.some(c => c[0].includes('registry') || c[0].endsWith('inventory/province'))).toBe(false)
  })

  it('un seul niveau : pas de sélecteur, le lieu est nommé ; deux niveaux : un bouton chacun, la ville d\'abord', async () => {
    const solo = await mountPage({ scopes: SCOPES({ city: null }) })
    expect(find(solo, 'registry-levels').exists()).toBe(false)
    expect(solo.find('h1').text()).toBe('Registre des stocks : Artois') // le lieu est dans le titre

    const both = await mountPage()
    expect(['city', 'province'].map(l => find(both, `registry-level-${l}`).text())).toEqual(['Ville : Arras', 'Province : Artois'])
    expect(find(both, 'registry-level-city').attributes('aria-pressed')).toBe('true')
  })

  it('changer de niveau ouvre le registre de ce niveau', async () => {
    const w = await mountPage()
    expect(http.get).toHaveBeenCalledWith('characters/7/inventory/city/registry', expect.anything())
    await find(w, 'registry-level-province').trigger('click')
    await flushPromises()
    expect(http.get).toHaveBeenCalledWith('characters/7/inventory/province', expect.anything())
    expect(find(w, 'registry-detail-title').text()).toContain('1474') // 24/05/2026 → année du jeu
  })

  it('le dirigeant (lecture seule) le sait', async () => {
    const w = await mountPage({ scopes: SCOPES({ city: null, province: { id: 3, name: 'Artois', can_write: false, can_read: true } }), canWrite: false })
    expect(find(w, 'registry-readonly').text()).toBe(fr.EconomyInventory.ReadOnlyScope)
  })

  it('une seule inscription : les chevrons restent avant et après les dates, grisés ; le chiffre n\'est dit qu\'une fois (« 1 article »)', async () => {
    const w = await mountPage({ scopes: SCOPES({ city: null }), province: [PROVINCE_SNAPSHOTS[2]] })
    expect(find(w, 'registry-older').attributes('disabled')).toBeDefined()
    expect(find(w, 'registry-newer').attributes('disabled')).toBeDefined()
    // « Comparer avec » reste là, grisée, et dit pourquoi (une seule inscription : rien à comparer)
    expect(find(w, 'registry-compare').attributes('disabled')).toBeDefined()
    expect(find(w, 'registry-compare-unavailable').text()).toBe('Il faut au moins deux inscriptions pour comparer.')
    const order = w.findAll('[data-testid="registry-older"], [data-testid^="registry-entry-"], [data-testid="registry-newer"]').map(n => n.attributes('data-testid'))
    expect(order).toEqual(['registry-older', 'registry-entry-1', 'registry-newer'])
    expect(plain(find(w, 'registry-summary').text())).toContain('1 article')
    expect(plain(find(w, 'registry-summary').text())).not.toContain('1 articles')
  })

  it('« Dernière inscription » au format du Registre des mines : « il y a 2 jours, le 24/05. », « hier », « aujourd\'hui » ; orange gras dès deux jours', async () => {
    const w = await mountPage({ scopes: SCOPES({ city: null }) }) // dernière inscription le 24/05, le serveur dit le 26/05
    expect(find(w, 'registry-last').text()).toBe('Dernière inscription : il y a 2 jours, le 24/05.')
    // Deux jours ou plus : orange et gras, comme « Dernier relevé » du Registre des mines
    expect(find(w, 'registry-last').classes()).toEqual(expect.arrayContaining(['italic', 'text-sm', 'font-bold', 'text-orange-800']))
    const yesterday = find(await mountPage({ scopes: SCOPES({ city: null }), today: '2026-05-25' }), 'registry-last')
    expect(yesterday.text()).toBe('Dernière inscription : hier, le 24/05.')
    expect(yesterday.classes()).toContain('text-slate-700') // moins de deux jours : texte normal
    expect(yesterday.classes()).not.toContain('font-bold')
    expect(find(await mountPage({ scopes: SCOPES({ city: null }), today: '2026-05-24' }), 'registry-last').text()).toBe('Dernière inscription : aujourd\'hui, le 24/05.')
    expect(find(await mountPage({ locale: 'en', scopes: SCOPES({ city: null }) }), 'registry-last').text()).toBe('Last entry: 2 days ago, on 24/05.')
  })

  it('aucune ligne séparatrice entre le titre de l\'inscription et sa liste d\'articles', async () => {
    const w = await mountPage({ scopes: SCOPES({ city: null }) })
    expect(find(w, 'registry-contents').classes()).not.toContain('registry-section')
  })

  it('un registre vide le dit et renvoie au Bilan des stocks', async () => {
    const w = await mountPage({ scopes: SCOPES({ city: null }), province: [] })
    expect(find(w, 'registry-empty').text()).toContain(fr.EconomyInventoryRegistry.Empty)
  })
})

describe('Registre des stocks — historique navigable', () => {
  it('liste du plus récent au plus ancien ; la plus récente est ouverte d\'office, avec son contenu', async () => {
    const w = await mountPage({ scopes: SCOPES({ city: null }) })
    const entries = w.findAll('[data-testid^="registry-entry-"]')
    expect(entries).toHaveLength(3)
    expect(entries[0].attributes('aria-current')).toBe('true')
    expect(w.findAll('[data-testid="registry-content-row"]').map(r => r.text())).toEqual(['2Cailloux', '700Miches de pain']) // par nom
    // Des centaines d'articles possibles : des colonnes compactes, ni tableau ni titre « Contenu ».
    expect(find(w, 'registry-contents').find('table').exists()).toBe(false)
    expect(find(w, 'registry-contents').find('h3').exists()).toBe(false)
    expect(find(w, 'registry-contents').find('ul').classes()).toContain('tablet:columns-2')
    expect(find(w, 'registry-count').text()).toBe('2')
    expect(plain(find(w, 'registry-ecus').text())).toBe('3 500')
    expect(plain(find(w, 'registry-summary').text())).toContain('2 articles')
    expect(plain(find(w, 'registry-summary').text())).toContain('3 500 écus au trésor')
    expect(plain(find(w, 'registry-summary').text())).toContain('écus au trésor')
  })

  it('les chevrons « inscription plus ancienne / plus récente » parcourent le temps, et se désactivent aux extrémités', async () => {
    const w = await mountPage({ scopes: SCOPES({ city: null }) })
    expect(find(w, 'registry-newer').attributes('disabled')).toBeDefined()
    await find(w, 'registry-older').trigger('click')
    expect(find(w, 'registry-entry-2').attributes('aria-current')).toBe('true')
    await find(w, 'registry-older').trigger('click')
    expect(find(w, 'registry-older').attributes('disabled')).toBeDefined()
    expect(find(w, 'registry-entry-1').attributes('aria-current')).toBe('true')
    await find(w, 'registry-newer').trigger('click')
    expect(find(w, 'registry-entry-2').attributes('aria-current')).toBe('true')
  })

  it('mise en page : les dates en onglets au-dessus ; à gauche l\'inscription puis ses réserves, à droite les bilans puis la comparaison', async () => {
    const w = await mountPage({ scopes: SCOPES({ city: null }), mandate: MANDATE })
    await find(w, 'registry-compare').setValue('2')
    const side = find(w, 'registry-side').element
    const detail = find(w, 'registry-detail').element
    const list = find(w, 'registry-list').element
    const before = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    for (const id of ['registry-older', 'registry-entry-3', 'registry-last', 'registry-newer']) expect(list.contains(find(w, id).element), id).toBe(true)
    expect(before(list, detail)).toBe(true)
    expect([...detail.parentElement.children]).toEqual([detail, side])
    for (const id of ['registry-bilans', 'registry-compare', 'registry-compare-result']) expect(side.contains(find(w, id).element), id).toBe(true)
    expect(before(find(w, 'registry-bilans').element, find(w, 'registry-compare').element)).toBe(true)
    expect(detail.contains(find(w, 'registry-contents').element)).toBe(true)
  })

  it('« Confier au scribe » reste à droite du titre : les infos de l\'inscription sont sous le titre, jamais entre les deux', async () => {
    const w = await mountPage({ scopes: SCOPES({ city: null }) })
    const button = find(w, 'registry-export').element
    const info = find(w, 'registry-info').element
    expect(button.previousElementSibling.contains(info)).toBe(true)
    expect(button.previousElementSibling.contains(find(w, 'registry-detail-title').element)).toBe(true)
    for (const id of ['registry-summary', 'registry-by-me', 'registry-replaced-note']) expect(info.contains(find(w, id).element), id).toBe(true)
  })

  it('l\'auteur d\'une inscription en vigueur n\'est jamais nommé : « inscrit par vous » seulement ; le rédacteur REMPLACÉ l\'est', async () => {
    const w = await mountPage({ scopes: SCOPES({ city: null }) })
    expect(find(w, 'registry-by-me').text()).toBe('Inscrit par vous')
    expect(find(w, 'registry-replaced-note').text()).toBe('Remplace l\'inscription de Marchand (Commissaire au commerce)')
    await find(w, 'registry-entry-2').trigger('click')
    expect(find(w, 'registry-by-me').exists()).toBe(false)
    expect(find(w, 'registry-replaced-note').exists()).toBe(false)
    expect(w.text()).not.toContain('Artifice') // pas de pseudo d'auteur courant
  })

  it('un rédacteur remplacé dont le personnage a disparu se dit', async () => {
    const snaps = [{ ...PROVINCE_SNAPSHOTS[0], replaced: { ...PROVINCE_SNAPSHOTS[0].replaced, pseudo: null } }]
    const w = await mountPage({ scopes: SCOPES({ city: null }), province: snaps })
    expect(find(w, 'registry-replaced-note').text()).toContain('un personnage disparu')
  })

  it('en anglais', async () => {
    const w = await mountPage({ locale: 'en', scopes: SCOPES({ city: null }) })
    expect(find(w, 'registry-replaced-note').text()).toBe('Replaces the entry by Marchand (Trade Minister)')
    expect(find(w, 'registry-older').attributes('aria-label')).toBe('Older entry') // les chevrons portent un libellé accessible
  })
})

describe('Registre des stocks — comparaison de deux inscriptions', () => {
  it('compare l\'inscription ouverte à une autre : hausse, baisse, nouveau, disparu, trésor — l\'ancienne est « avant », peu importe l\'ordre', async () => {
    const w = await mountPage({ scopes: SCOPES({ city: null }) })
    await find(w, 'registry-compare').setValue('2') // 24/05 (ouverte) contre 17/05
    const result = find(w, 'registry-compare-result')
    expect(result.exists()).toBe(true)
    expect(find(w, 'registry-compare-summary').text()).toBe('En hausse : 1 · En baisse : 0 · Nouveaux : 1 · Disparus : 1')
    const rows = w.findAll('[data-testid="registry-compare-row"]').map(r => r.text().replace(/\s+/g, ' '))
    expect(rows.find(r => r.includes('Miches de pain'))).toContain('+200')
    expect(rows.find(r => r.includes('Cailloux'))).toContain('Nouveau')
    expect(find(w, 'registry-compare-gone').text()).toContain('Pommes')
    expect(plain(find(w, 'registry-compare-ecus').text())).toContain('3 500')
    expect(find(w, 'registry-contents').exists()).toBe(true) // le contenu reste à gauche : la comparaison vit à droite

    // Ouvrir l'ancienne et la comparer à la récente donne le même sens (avant = la plus ancienne) : « Disparus » devient « Nouveaux ».
    await find(w, 'registry-entry-2').trigger('click')
    expect(find(w, 'registry-compare-result').exists()).toBe(false) // changer d'inscription réinitialise la comparaison
    await find(w, 'registry-compare').setValue('3')
    expect(find(w, 'registry-compare-summary').text()).toBe('En hausse : 1 · En baisse : 0 · Nouveaux : 1 · Disparus : 1')
  })

  it('deux inscriptions identiques : « Aucun changement »', async () => {
    const same = [{ ...PROVINCE_SNAPSHOTS[2], id: 5, taken_on: '2026-05-12' }, PROVINCE_SNAPSHOTS[2]]
    const w = await mountPage({ scopes: SCOPES({ city: null }), province: same })
    await find(w, 'registry-compare').setValue('1')
    expect(find(w, 'registry-compare-nochange').text()).toBe(fr.EconomyBalance.NoChange)
  })

  it('« Aucune comparaison » revient au contenu', async () => {
    const w = await mountPage({ scopes: SCOPES({ city: null }) })
    await find(w, 'registry-compare').setValue('2')
    await find(w, 'registry-compare').setValue('')
    expect(find(w, 'registry-compare-result').exists()).toBe(false)
    expect(find(w, 'registry-contents').exists()).toBe(true)
  })
})

describe('Registre des stocks — ne stocke rien', () => {
  it('lecture seule : aucune écriture (post/put), rien dans le stockage du navigateur', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const w = await mountPage({ scopes: SCOPES({ city: null }) })
    await find(w, 'registry-older').trigger('click')
    await find(w, 'registry-compare').setValue('1')
    expect(http.post).not.toHaveBeenCalled()
    expect(http.put).not.toHaveBeenCalled()
    expect(setItem.mock.calls.filter(([key]) => /inventory|registry/i.test(String(key)))).toEqual([])
    setItem.mockRestore()
  })
})

// ─── PR 3b : bilans de mandat, exports BBCode (réponses de Cowork 12) ───────────────────────────────
// Entré en fonction le 10/05 ; mi-mandat le 20/05, fin le 09/06 ; fenêtre « prédécesseurs » dès le 10/04 ; le serveur dit aujourd'hui : le 26/05.
const MANDATE = { in_office_from: '2026-05-10', mid_at: '2026-05-20', end_at: '2026-06-09', predecessor_from: '2026-04-10' }
const READ_SNAPSHOTS = [
  { id: 4, taken_on: '2026-05-24', by_me: true, office_key: 'commissaire_commerce', replaced: null, raw: '#NomEnc.Actions possibles2000,00 écus\n20Miches de pain100' },
  { id: 3, taken_on: '2026-05-17', by_me: true, office_key: 'commissaire_commerce', replaced: null, raw: '#NomEnc.Actions possibles1500,00 écus\n16Miches de pain80\n2Sel6' },
  { id: 2, taken_on: '2026-05-08', by_me: false, office_key: 'commissaire_commerce', replaced: null, raw: '#NomEnc.Actions possibles1000,00 écus\n10Miches de pain50' },
  { id: 1, taken_on: '2026-04-28', by_me: false, office_key: 'commissaire_commerce', replaced: null, raw: '#NomEnc.Actions possibles900,00 écus\n8Miches de pain40' },
]
const mountRead = (options = {}) => mountPage({ scopes: SCOPES({ city: null }), mandate: MANDATE, province: READ_SNAPSHOTS, ...options })
const clipboard = () => {
  const writeText = vi.fn().mockResolvedValue()
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  return writeText
}

describe('Registre des stocks — bilans de mandat (PR 3b)', () => {
  it('mi-mandat PRÊT : de l\'inventaire hérité à la dernière inscription AVANT le 20/05 (le 17/05) — hausses, nouveautés, trésor', async () => {
    const w = await mountRead()
    const mid = find(w, 'registry-bilan-mid')
    expect(plain(mid.text())).toContain('Bilan de mi-mandat, du 08/05 au 17/05')
    expect(find(w, 'registry-bilan-mid-summary').text()).toBe('En hausse : 1 · En baisse : 0 · Nouveaux : 1 · Disparus : 0')
    expect(plain(mid.text())).toContain('Trésor : 1 500 écus')
    expect(plain(mid.text())).toContain('+500,00')
  })

  it('fin de mandat : « disponible le 09/06, dans 14 jours » — jamais un bilan partiel', async () => {
    const w = await mountRead()
    const end = find(w, 'registry-bilan-end')
    expect(plain(end.text())).toBe('Bilan de fin de mandat : disponible le 09/06, dans 14 jours.')
    expect(find(w, 'registry-bilan-end-summary').exists()).toBe(false)
    expect(find(w, 'registry-bilan-end-export').exists()).toBe(false)
  })

  it('le détail s\'ouvre et se referme : le tableau Article / Avant / Après / Écart, rien que ce qui a bougé', async () => {
    const w = await mountRead()
    expect(find(w, 'registry-bilan-mid-table').exists()).toBe(false)
    await find(w, 'registry-bilan-mid-toggle').trigger('click')
    const rows = w.findAll('[data-testid="registry-bilan-mid-row"]').map(r => r.findAll('td').map(td => plain(td.text())))
    expect(rows).toHaveLength(2) // rien que ce qui a bougé
    expect(rows[0].slice(0, 3)).toEqual(['Miches de pain', '10', '16'])
    expect(rows[0][3]).toContain('+6')
    expect(rows[1][0]).toContain('Sel')
    expect(rows[1].slice(1, 3)).toEqual(['—', '2']) // nouveauté : pas d'« avant »
    expect(rows[1][3]).toContain('+2')
    await find(w, 'registry-bilan-mid-toggle').trigger('click')
    expect(find(w, 'registry-bilan-mid-table').exists()).toBe(false)
  })

  it('sans repères de mandat : ni bilan, ni « Prise de poste », ni « Jours sans inscription » (retirés par Greg, 16/12/2026)', async () => {
    expect(find(await mountPage({ scopes: SCOPES({ city: null }) }), 'registry-bilans').exists()).toBe(false)
    const w = await mountRead()
    expect(find(w, 'registry-bilans').exists()).toBe(true) // témoin
    expect(w.text()).not.toMatch(/Prise de poste|Jours sans inscription/)
  })

  it('chaque ligne d\'un bilan porte sa couleur : sans elle, le thème sombre l\'éclaircit sur un cadre clair', async () => {
    const w = await mountRead()
    const lines = find(w, 'registry-bilans').findAll('p')
    expect(lines.length).toBeGreaterThan(2)
    for (const line of lines) expect(line.classes(), line.text()).toContain('dark:text-slate-800')
  })

  it('pas assez d\'inscriptions : le bilan dit laquelle manque', async () => {
    // une seule inscription, après la mi-mandat : départ = elle-même, aucune arrivée
    const w = await mountRead({ province: [READ_SNAPSHOTS[0]] })
    expect(plain(find(w, 'registry-bilan-mid').text())).toBe('Bilan de mi-mandat : pas assez d\'inscriptions pour l\'établir — il manque l\'inscription d\'arrivée.')
  })

  it('en anglais', async () => {
    const w = await mountRead({ locale: 'en' })
    expect(plain(find(w, 'registry-bilan-end').text())).toBe('End-of-term report: available on 09/06, in 14 days.')
  })
})

describe('Registre des stocks — exports BBCode (PR 3b)', () => {
  it('une inscription : le BBCode du Bilan des stocks, sous un titre « Inventaire du {date} — {lieu} » (français fixe, année du jeu)', async () => {
    const writeText = clipboard()
    const w = await mountRead()
    await find(w, 'registry-export').trigger('click')
    await flushPromises()
    const text = writeText.mock.calls[0][0]
    expect(text.startsWith('[b][size=20]Inventaire du 24/05/1474 — Province : Artois[/size][/b]\n\n')).toBe(true)
    expect(text).toContain('Miches de pain')
    expect(text).toMatch(/Trésor : 2\s000,00 écus/)
  })

  it('un bilan de mandat : le BBCode annoté de la Balance (▲ ▼), titre « Bilan de mi-mandat, du … au … »', async () => {
    const writeText = clipboard()
    const w = await mountRead()
    await find(w, 'registry-bilan-mid-export').trigger('click')
    await flushPromises()
    const text = writeText.mock.calls[0][0]
    expect(text.startsWith('[b][size=20]Bilan de mi-mandat, du 08/05/1474 au 17/05/1474[/size][/b]\n\n')).toBe(true)
    expect(text).toContain('▲')
    expect(text).toContain('Sel')
  })

  it('la comparaison libre : même export annoté, titre « Comparaison des inventaires du … au … », l\'ancienne est « avant »', async () => {
    const writeText = clipboard()
    const w = await mountRead()
    await find(w, 'registry-compare').setValue('3') // 24/05 (ouverte) contre 17/05
    await find(w, 'registry-compare-export').trigger('click')
    await flushPromises()
    const text = writeText.mock.calls[0][0]
    expect(text.startsWith('[b][size=20]Comparaison des inventaires du 17/05/1474 au 24/05/1474[/size][/b]\n\n')).toBe(true)
    expect(text).toContain('▲')
  })

  it('l\'export n\'écrit rien au serveur et ne garde rien dans le navigateur', async () => {
    clipboard()
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const w = await mountRead()
    await find(w, 'registry-export').trigger('click')
    await flushPromises()
    expect(http.post).not.toHaveBeenCalled()
    expect(http.put).not.toHaveBeenCalled()
    expect(setItem.mock.calls.filter(([key]) => /inventory|registry/i.test(String(key)))).toEqual([])
    setItem.mockRestore()
  })
})
