import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia, setActivePinia } from 'pinia'
import SecurityCustomsTable from '../../src/views/modules/security/SecurityCustomsTable.vue'
import { useAuthStore } from '../../src/stores/authStore'
import { http } from '../../src/api.js'
import { readLocale } from '../helpers/readLocale.js'
import { translator } from '../helpers/translator.js'

/*
  La liste rouge dans la Table des douanes (Greg, 16/12/2026) : aucun groupe n'est signalé (le serveur envoie encore `alert: true`), les groupes qui
  contiennent un pseudo rouge passent en tête, la plaque d'une ville compte ses personnages rouges (chacun une fois), les totaux de la province les
  additionnent ville par ville.
*/
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn() } }))

const messages = { fr: readLocale('fr'), en: readLocale('en') }
const ok = data => Promise.resolve({ data })

const CITIES = [{ id: 1, name: 'Arras' }, { id: 2, name: 'Béthune' }, { id: 3, name: 'Lens' }, { id: 4, name: 'Hénin' }]
const ACCESS = { province: { id: 3, name: 'Artois' }, role: 'prevot_des_marechaux', has_security_trio: true, today: '2026-05-26', readable_cities: CITIES }
const nothing = { guet_day: null, inhabitants: null, groups: null, villagers: null, arrivals: null, departures: null, compared_to: null }
const arras = { id: 1, name: 'Arras' }
const bethune = { id: 2, name: 'Béthune' }
const p = (pseudo, colour = null) => ({ pseudo, colour })
const mark = (pseudo, colour, as, city, day = '2026-05-26') => ({ pseudo, colour, as, city, day })
const grp = (type, members, city = arras, alert = false) => ({ type, alert, members, city, day: '2026-05-26' })

const PROVINCE = (over = {}) => ({
  success: true,
  province: { id: 3, name: 'Artois' },
  today: '2026-05-26',
  as_of: '2026-05-26',
  days: ['2026-05-25'],
  cities: [
    { id: 1, name: 'Arras', last_report_day: '2026-05-26', guet_day: '2026-05-26', inhabitants: 3, groups: 5, villagers: [], arrivals: [], departures: [], compared_to: '2026-05-25' },
    { id: 2, name: 'Béthune', last_report_day: '2026-05-26', ...nothing },
    { id: 3, name: 'Lens', last_report_day: '2026-05-25', ...nothing }, // pas de bilan ce jour-là : pas de bloc, donc rien dans les totaux
    { id: 4, name: 'Hénin', last_report_day: '2026-05-26', ...nothing },
  ],
  marks: [],
  groups: [],
  armies: [],
  ...over,
})

async function mountPage({ province = PROVINCE(), locale = 'fr' } = {}) {
  setActivePinia(createPinia())
  useAuthStore().$patch({ user: { characters: [{ id: 7, pseudo: 'Artifice' }] }, token: 'jeton' })
  http.get.mockImplementation((url) => {
    if (url.endsWith('customs-access')) return ok({ success: true, access: ACCESS })
    if (url.endsWith('customs-province')) return ok(province)
    return ok({})
  })
  const wrapper = mount(SecurityCustomsTable, {
    global: {
      plugins: [createI18n({ legacy: false, locale, messages })],
      stubs: { RouterLink: { template: '<a><slot /></a>' }, 'v-icon': true },
    },
  })
  await flushPromises()
  return wrapper
}

const find = (w, id) => w.find(`[data-testid="${id}"]`)
const block = (w, id) => find(w, `table-city-${id}`)
const plate = (w, id) => block(w, id).find('[data-testid="table-red"]')
const groupRows = (w, id) => find(block(w, id), 'table-groups').findAll('[data-testid="table-group"]')
const total = (w, tone) => find(w, 'table-totals').find(`[data-tone="${tone}"]`)

beforeEach(() => vi.clearAllMocks())

describe('Table des douanes — règle 1 : aucun groupe n\'est signalé', () => {
  const groups = alert => [grp('groupe', [p('Sefrian')], arras, alert), grp('lance', [p('Damonkael')]), grp('milice', [])]

  it('un groupe « alert: true » s\'affiche exactement comme s\'il ne l\'était pas', async () => {
    const withAlert = await mountPage({ province: PROVINCE({ groups: groups(true) }) })
    const withoutAlert = await mountPage({ province: PROVINCE({ groups: groups(false) }) })

    expect(groupRows(withAlert, 1)).toHaveLength(3) // le témoin : les groupes sont rendus
    expect(withAlert.html()).toBe(withoutAlert.html())
  })

  it.each([['fr', 'surveiller'], ['en', 'to watch']])('« à surveiller » n\'apparaît pas autour des groupes (%s)', async (locale, words) => {
    const w = await mountPage({ locale, province: PROVINCE({ groups: groups(true) }) })

    expect(find(block(w, 1), 'table-groups').text()).toContain('Sefrian')
    // « Aucune personne à surveiller » (rubrique des habitants, sans pseudo listé) n'est pas autour des groupes : on regarde les rubriques de groupes
    for (const section of w.findAll('[data-testid="table-groups"]')) expect(section.text()).not.toContain(words)
    for (const row of groupRows(w, 1)) expect(row.html()).not.toContain('red')
  })

  it('un groupe « alert: true » sans pseudo rouge ne passe pas en tête : les autres gardent leur ordre', async () => {
    const w = await mountPage({ province: PROVINCE({ groups: [grp('groupe', [p('Alerte')], arras, true), grp('lance', [p('Rouge', 'red')])] }) })

    expect(groupRows(w, 1).map(r => r.text())[0]).toContain('Rouge')
    expect(groupRows(w, 1).map(r => r.text())[1]).toContain('Alerte')
  })
})

describe('Table des douanes — règle 2 : un personnage rouge est en gras et en rouge', () => {
  it('dans les marques, les départs, les arrivées, les groupes et les chefs d\'armée', async () => {
    const province = PROVINCE({
      cities: PROVINCE().cities.map(c => (c.id === 1 ? { ...c, arrivals: [p('ArriveeRouge', 'red'), p('ArriveeNeutre')], departures: [p('DepartRouge', 'red')] } : c)),
      marks: [mark('MarqueRouge', 'red', 'villager', arras), mark('MarqueVerte', 'green', 'villager', arras)],
      groups: [grp('lance', [p('GroupeRouge', 'red'), p('GroupeNeutre')])],
      armies: [{ name: 'Legio', commander: p('ChefRouge', 'red'), city: arras, day: '2026-05-26' }, { name: 'Ost', commander: p('ChefNeutre'), city: arras, day: '2026-05-26' }],
    })
    const w = await mountPage({ province })
    const inBlock = name => block(w, 1).findAll('[data-testid="customs-pseudo"]').filter(el => el.text().includes(name))

    for (const name of ['MarqueRouge', 'ArriveeRouge', 'DepartRouge', 'GroupeRouge', 'ChefRouge']) {
      expect(inBlock(name), name).toHaveLength(1)
      expect(inBlock(name)[0].classes(), name).toContain('font-bold')
      expect(inBlock(name)[0].classes().some(c => c.startsWith('text-red-')), name).toBe(true)
    }
    for (const name of ['ArriveeNeutre', 'GroupeNeutre', 'ChefNeutre']) {
      expect(inBlock(name), name).toHaveLength(1)
      expect(inBlock(name)[0].classes(), name).not.toContain('font-bold')
      expect(inBlock(name)[0].classes().some(c => c.startsWith('text-red-')), name).toBe(false)
    }
  })
})

describe('Table des douanes — règle 5 : les groupes, la plaque et les totaux', () => {
  it('les groupes qui contiennent un pseudo rouge passent en tête, les autres gardent leur ordre', async () => {
    const province = PROVINCE({
      groups: [
        grp('groupe', [p('PlainA')], arras, true),
        grp('lance', [p('GreenB', 'green')]),
        grp('corps_armes', [p('RedC', 'red')]),
        grp('milice', []),
        grp('marechaux', [p('PlainE'), p('RedE', 'red')]),
        grp('groupe', [p('AutreVille', 'red')], bethune), // une autre ville : n'entre pas dans l'ordre d'Arras
      ],
    })
    const w = await mountPage({ province })
    const order = groupRows(w, 1).map(r => ['PlainA', 'GreenB', 'RedC', 'PlainE', 'AutreVille'].find(n => r.text().includes(n)) ?? 'vide')

    expect(order).toEqual(['RedC', 'PlainE', 'PlainA', 'GreenB', 'vide'])
    expect(groupRows(w, 2).map(r => r.text())).toHaveLength(1)
    expect(groupRows(w, 2)[0].text()).toContain('AutreVille')
  })

  describe('la plaque et les totaux', () => {
    const MARKS = [
      mark('Gregor.', 'red', 'villager', arras),
      mark('gregor.', 'red', 'group_member', arras), // le même, vu à un autre titre, d'une autre casse
      mark('Sefrian', 'red', 'army_commander', arras),
      mark('Artifice', 'green', 'villager', arras),
      mark('ARTIFICE', 'green', 'group_member', arras),
      mark('Gregor.', 'red', 'vision', bethune), // le même dans une autre ville : il compte à nouveau
      mark('Cache', 'red', 'villager', { id: 3, name: 'Lens' }, '2026-05-25'), // une ville sans bloc : ni plaque ni total
      mark('VertSeul', 'green', 'villager', { id: 4, name: 'Hénin' }),
    ]

    it('chaque personnage rouge compte une fois par ville, même vu à deux titres ; la pastille est rouge ; le tableau garde toutes ses lignes', async () => {
      const w = await mountPage({ province: PROVINCE({ marks: MARKS }) })

      expect(plate(w, 1).text()).toBe('2 liste rouge') // Gregor. (deux fois) et Sefrian
      expect(plate(w, 1).classes()).toEqual(expect.arrayContaining(['bg-red-100', 'text-red-900']))
      expect(plate(w, 2).text()).toBe('1 liste rouge')
      expect(find(block(w, 1), 'table-marks').findAll('[data-testid="table-mark"]')).toHaveLength(5)
      expect(find(block(w, 2), 'table-marks').findAll('[data-testid="table-mark"]')).toHaveLength(1)
    })

    it('la pastille n\'existe pas à zéro : une ville qui n\'a que des pseudos verts, ou aucun, n\'en porte pas', async () => {
      const w = await mountPage({ province: PROVINCE({ marks: MARKS }) })

      expect(block(w, 4).exists()).toBe(true) // le témoin : le bloc est bien là
      expect(find(block(w, 4), 'table-marks').findAll('[data-testid="table-mark"]')).toHaveLength(1)
      expect(plate(w, 4).exists()).toBe(false)
      expect(block(w, 3).element.closest('details')).toBeNull() // Lens : sans bilan, en bas, pas de plaque
    })

    it('les totaux additionnent les villes affichées, chaque personnage une fois par ville : vu dans deux villes, il compte deux fois', async () => {
      const w = await mountPage({ province: PROVINCE({ marks: MARKS }) })

      // rouges : Arras 2 + Béthune 1 (Gregor. y compte à nouveau) ; Lens n'est pas affichée ; verts : Artifice une fois + VertSeul
      expect(total(w, 'red').text()).toBe('3 sur liste rouge')
      expect(total(w, 'green').text()).toBe('2 sur liste verte')
    })

    it('en anglais', async () => {
      const w = await mountPage({ locale: 'en', province: PROVINCE({ marks: MARKS }) })

      expect(plate(w, 1).text()).toBe('2 red list')
      expect(total(w, 'red').text()).toBe('3 on the red list')
    })

    it('sans aucun pseudo rouge : ni pastille ni total rouge', async () => {
      const w = await mountPage({ province: PROVINCE({ marks: [mark('Artifice', 'green', 'villager', arras)] }) })

      expect(block(w, 1).exists()).toBe(true)
      expect(plate(w, 1).exists()).toBe(false)
      expect(total(w, 'red').exists()).toBe(false)
      expect(total(w, 'green').text()).toBe('1 sur liste verte')
    })
  })
})

describe('Les textes validés de la règle 6 (Table des douanes)', () => {
  it('SecurityCustomsTable.HelpStep1, en français et en anglais', () => {
    expect(translator('fr')('SecurityCustomsTable.HelpStep1')).toBe('Un bloc par ville : sa plaque dit ce que contient le bilan (habitants, groupes, arrivées, départs) et, en rouge, le nombre de personnages de la liste rouge.')
    expect(translator('en')('SecurityCustomsTable.HelpStep1')).toBe('One block per town: its plate says what the report contains (inhabitants, groups, arrivals, departures) and, in red, the number of characters on the red list.')
  })

  it('SecurityCustomsTable.HelpStep3, en français et en anglais', () => {
    expect(translator('fr')('SecurityCustomsTable.HelpStep3')).toBe('« Tout déplier » et « Tout replier » ouvrent ou ferment tous les blocs. Les villes sans bilan sont en bas, grisées.')
    expect(translator('en')('SecurityCustomsTable.HelpStep3')).toBe('"Expand all" and "Collapse all" open or close every block. Towns without a report are at the bottom, greyed.')
  })
})
