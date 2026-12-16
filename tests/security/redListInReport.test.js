import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia, setActivePinia } from 'pinia'
import SecurityCustoms from '../../src/views/modules/security/SecurityCustoms.vue'
import { useAuthStore } from '../../src/stores/authStore'
import { http } from '../../src/api.js'
import { customsReportToBBCode } from '../../src/modules/customsBBcode.js'
import { readLocale } from '../helpers/readLocale.js'
import { translator } from '../helpers/translator.js'

/*
  La liste rouge dans un bilan de défense (Greg, 16/12/2026) : seuls les personnages des listes sont marqués, jamais un groupe ; un personnage de la
  liste rouge est en gras et en rouge partout (Registre et export) ; au-delà de trois groupes, seuls ceux qui contiennent un pseudo rouge restent
  visibles ; les compteurs comptent chaque personnage une fois.
*/
vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn() } }))

const messages = { fr: readLocale('fr'), en: readLocale('en') }
const ok = data => Promise.resolve({ data })

const CITIES = [{ id: 1, name: 'Arras' }, { id: 2, name: 'Béthune' }]
const ACCESS = {
  province: { id: 3, name: 'Artois' }, role: 'prevot_des_marechaux', has_security_trio: true, today: '2026-05-26', earliest_day: '2026-05-19',
  read_reports: true, write_reports: true, correct_reports: true, read_lists: true, write_lists: true, add_red_only: false,
  writable_cities: CITIES, readable_cities: CITIES, min_parser_version: 1,
}
const p = (pseudo, colour = null) => ({ pseudo, colour })
const group = (type, members, alert = false) => ({ type, alert, members, status: '' })
const villagers = list => list.map(([pseudo, colour]) => ({ pseudo, noblesse: '', reputation: 1, colour }))

/** Un bilan tel que l'API le sert ; `sections` remplace ce qu'on veut, le reste est neutre. */
const REPORT = (sections = {}) => ({
  id: 5, city_id: 1, reported_on: '2026-05-26', by_me: false, can_complete: false, can_correct: true, sections_present: ['guet', 'visions', 'armies_groups'],
  sections: {
    guet: { villagers: villagers([['Neutre', null]]), declared_total: 1, read_total: 1, total_matches: true, diff: { compared_to: '2026-05-25', arrivals: [], departures: [] } },
    visions: { entries: [], other_days: 0 },
    armies_groups: { armies: [], groups: [], zone: '' },
    ...sections,
  },
})
const withGroups = (groups, extra = {}) => REPORT({ armies_groups: { armies: [], groups, zone: '', ...extra } })

async function mountPage({ locale = 'fr', report = REPORT() } = {}) {
  setActivePinia(createPinia())
  useAuthStore().$patch({ user: { characters: [{ id: 7, pseudo: 'Artifice', city_id: null }] }, token: 'jeton' })
  http.get.mockImplementation((url) => {
    if (url.endsWith('customs-access')) return ok({ success: true, access: ACCESS })
    if (url.endsWith('customs-reports')) return ok({ success: true, days: ['2026-05-26', '2026-05-25'], report })
    if (url.endsWith('customs-lists')) return ok({ success: true, entries: [] })
    return ok({})
  })
  const wrapper = mount(SecurityCustoms, {
    global: { plugins: [createI18n({ legacy: false, locale, messages })], stubs: { RouterLink: { template: '<a><slot /></a>' }, 'v-icon': true } },
  })
  await flushPromises()
  return wrapper
}

const find = (w, id) => w.find(`[data-testid="${id}"]`)
const pseudosIn = w => w.findAll('[data-testid="customs-pseudo"]')
const named = (container, name) => pseudosIn(container).filter(el => el.text().includes(name))
const isBoldRed = el => el.classes().includes('font-bold') && el.classes().includes('text-red-900')
const chip = (w, tone) => find(w, 'report-summary').find(`[data-tone="${tone}"]`)
/** Les groupes du bilan visibles sans rien déplier. */
const visibleGroups = w => find(w, 'report-armies-groups').findAll('[data-testid="report-group"]').filter(g => g.element.closest('details') === null)
const allGroups = w => find(w, 'report-armies-groups').find('details').findAll('[data-testid="report-group"]')

beforeEach(() => vi.clearAllMocks())

describe('Registre de douane — règle 1 : aucun groupe n\'est signalé', () => {
  const plainGroups = alert => [group('groupe', [p('Sefrian')], alert), group('lance', [p('Damonkael')]), group('milice', [])]

  it('un groupe « alert: true » du serveur s\'affiche exactement comme s\'il ne l\'était pas', async () => {
    const withAlert = await mountPage({ report: withGroups(plainGroups(true)) })
    const withoutAlert = await mountPage({ report: withGroups(plainGroups(false)) })

    expect(visibleGroups(withAlert)).toHaveLength(3) // le témoin : les groupes sont bien rendus
    expect(find(withAlert, 'report-armies-groups').html()).toBe(find(withoutAlert, 'report-armies-groups').html())
    expect(withAlert.html()).toBe(withoutAlert.html())
  })

  it.each([['fr', 'surveiller'], ['en', 'to watch']])('les mots « à surveiller » n\'apparaissent pas autour des groupes (%s)', async (locale, words) => {
    const w = await mountPage({ locale, report: withGroups(plainGroups(true)) })

    expect(find(w, 'report-armies-groups').text()).toContain('Sefrian')
    expect(w.text()).not.toContain(words)
    for (const el of visibleGroups(w)) expect(el.html()).not.toContain('red')
  })

  it('un groupe « alert: true » sans pseudo rouge reste dans le dépliant quand il y a quatre groupes ou plus', async () => {
    const groups = [group('groupe', [p('Alerte')], true), group('lance', [p('B')]), group('milice', [p('C')]), group('marechaux', [p('D')])]
    const w = await mountPage({ report: withGroups(groups) })

    expect(visibleGroups(w)).toHaveLength(0)
    expect(allGroups(w)).toHaveLength(4)
  })
})

describe('Registre de douane — règle 2 : un personnage de la liste rouge est en gras et en rouge', () => {
  const SECTIONS = () => ({
    guet: {
      villagers: villagers([['RedVillager', 'red'], ['GreenVillager', 'green'], ['PlainVillager', null]]),
      declared_total: 3, read_total: 3, total_matches: true,
      diff: { compared_to: '2026-05-25', arrivals: [p('ArrivedPlain')], departures: [p('DepartedRed', 'red'), p('DepartedGreen', 'green')] },
    },
    visions: { entries: [{ singles: [p('RedSeen', 'red'), p('GreenSeen', 'green'), p('PlainSeen')], groups: [[p('RedTeam', 'red'), p('PlainTeam')]] }], other_days: 0 },
    armies_groups: {
      armies: [{ name: 'Legio', commander: p('RedChief', 'red'), status: '' }, { name: 'Ost', commander: p('GreenChief', 'green'), status: '' }],
      groups: [group('groupe', [p('RedInGroupe', 'red')], true), group('lance', [p('RedInLance', 'red'), p('GreenInLance', 'green')]), group('milice', [p('PlainInMilice')])],
      zone: '',
    },
  })

  it('habitants, visions (seul et en groupe), groupes et chefs d\'armée : gras et rouge', async () => {
    const w = await mountPage({ report: REPORT(SECTIONS()) })

    const spots = [
      ['coloured-villagers', 'RedVillager'], ['report-guet', 'RedVillager'], ['report-visions', 'RedSeen'], ['report-visions', 'RedTeam'],
      ['report-armies-groups', 'RedInGroupe'], ['report-armies-groups', 'RedInLance'], ['report-armies', 'RedChief'], ['guet-diff', 'DepartedRed'],
    ]
    for (const [container, name] of spots) {
      const found = named(find(w, container), name)
      expect(found.length, `${name} dans ${container}`).toBeGreaterThan(0)
      for (const el of found) expect(isBoldRed(el), `${name} dans ${container}`).toBe(true)
    }
  })

  it('la liste verte et les autres pseudos ne sont pas en gras ; seuls les pseudos rouges le sont', async () => {
    const w = await mountPage({ report: REPORT(SECTIONS()) })
    const all = pseudosIn(w)

    for (const name of ['GreenVillager', 'GreenSeen', 'GreenInLance', 'GreenChief', 'DepartedGreen', 'PlainVillager', 'PlainSeen', 'PlainTeam', 'PlainInMilice', 'ArrivedPlain']) {
      const found = named(w, name)
      expect(found.length, name).toBeGreaterThan(0)
      for (const el of found) expect(el.classes(), name).not.toContain('font-bold')
    }
    expect(all.filter(el => el.classes().includes('font-bold')).every(el => el.attributes('data-colour') === 'red')).toBe(true)
    expect(all.filter(el => el.attributes('data-colour') === 'red').every(isBoldRed)).toBe(true)
  })

  it.each(['lance', 'corps_armes', 'marechaux', 'groupe', 'milice'])('un groupe de type « %s » : son pseudo rouge est en gras et en rouge, son pseudo vert ne l\'est pas', async (type) => {
    const w = await mountPage({ report: withGroups([group(type, [p('RougeDuGroupe', 'red'), p('VertDuGroupe', 'green')], type === 'groupe')]) })
    const list = find(w, 'report-armies-groups')

    expect(isBoldRed(named(list, 'RougeDuGroupe')[0])).toBe(true)
    expect(named(list, 'VertDuGroupe')[0].classes()).not.toContain('font-bold')
  })
})

describe('Registre de douane — règle 3 : quels groupes restent visibles', () => {
  it('trois groupes ou moins : tous visibles, sans dépliant, même sans pseudo rouge', async () => {
    const w = await mountPage({ report: withGroups([group('groupe', [p('SansMarque')]), group('lance', [p('Vert', 'green')]), group('milice', [])]) })

    expect(visibleGroups(w)).toHaveLength(3)
    expect(find(w, 'report-armies-groups').find('details').exists()).toBe(false)
  })

  it('quatre groupes : seuls ceux qui contiennent un pseudo rouge restent visibles, quel que soit leur type, dans l\'ordre du bilan', async () => {
    const w = await mountPage({
      report: withGroups([
        group('groupe', [p('PlainUn')]), // pas de rouge : dans le dépliant
        group('corps_armes', [p('RougeA', 'red')]), // visible
        group('groupe', [p('VertSeul', 'green')]), // un pseudo vert seulement : dans le dépliant
        group('groupe', [p('PlainDeux'), p('RougeB', 'red')]), // un « groupe » avec un pseudo rouge : visible
        group('milice', []), // sans personne : dans le dépliant
      ]),
    })
    const visible = visibleGroups(w)

    expect(visible).toHaveLength(2)
    expect(visible[0].text()).toContain('RougeA')
    expect(visible[1].text()).toContain('RougeB')
    for (const hidden of ['PlainUn', 'VertSeul']) expect(visible.some(g => g.text().includes(hidden)), hidden).toBe(false)
    expect(find(w, 'report-armies-groups').find('details summary').text()).toBe('Voir tous les groupes (5)')
  })

  it('quatre groupes : le dépliant contient tous les groupes, dans l\'ordre du bilan', async () => {
    const w = await mountPage({
      report: withGroups([group('groupe', [p('PlainUn')]), group('corps_armes', [p('RougeA', 'red')]), group('groupe', [p('VertSeul', 'green')]), group('milice', [p('PlainQuatre')])]),
    })
    const all = allGroups(w)

    expect(all).toHaveLength(4)
    expect(all.map(g => ['PlainUn', 'RougeA', 'VertSeul', 'PlainQuatre'].find(n => g.text().includes(n)))).toEqual(['PlainUn', 'RougeA', 'VertSeul', 'PlainQuatre'])
    expect(visibleGroups(w)).toHaveLength(1)
  })

  it('quatre groupes et aucun pseudo rouge : rien hors du dépliant, qui garde les quatre', async () => {
    const w = await mountPage({
      report: withGroups([group('groupe', [p('A')], true), group('lance', [p('B', 'green')]), group('marechaux', [p('C')]), group('milice', [p('D')])]),
    })

    expect(visibleGroups(w)).toHaveLength(0)
    expect(allGroups(w)).toHaveLength(4)
  })
})

describe('Registre de douane — règle 4 : les compteurs « sur liste rouge » et « sur liste verte »', () => {
  const COUNTED = () => REPORT({
    guet: {
      villagers: villagers([['Gregor.', 'red'], ['Artifice', 'green'], ['Neutre', null]]), declared_total: 3, read_total: 3, total_matches: true,
      diff: { compared_to: '2026-05-25', arrivals: [p('ArriveeRouge', 'red'), p('ArriveeVerte', 'green')], departures: [p('DepartRouge', 'red'), p('DepartVert', 'green')] },
    },
    visions: { entries: [{ singles: [p('GREGOR.', 'red')], groups: [[p('artifice', 'green'), p('VisionRouge', 'red')]] }], other_days: 0 },
    armies_groups: {
      armies: [{ name: 'Legio', commander: p('Gregor.', 'red'), status: '' }, { name: 'Ost', commander: p('ChefVert', 'green'), status: '' }],
      groups: [group('lance', [p('Sefrian', 'red'), p('Artifice', 'green')])],
      zone: '',
    },
  })

  it('chaque personnage compte une fois, sans tenir compte des majuscules ; les arrivées et les départs ne comptent pas', async () => {
    const w = await mountPage({ report: COUNTED() })

    // rouges : Gregor. (habitant, vision, chef d'armée), Sefrian, VisionRouge ; verts : Artifice (habitant, vision, groupe), ChefVert
    expect(chip(w, 'red').text()).toBe('3 sur liste rouge')
    expect(chip(w, 'green').text()).toBe('2 sur liste verte')
  })

  it('en anglais, mêmes comptes', async () => {
    const w = await mountPage({ locale: 'en', report: COUNTED() })

    expect(chip(w, 'red').text()).toBe('3 on the red list')
    expect(chip(w, 'green').text()).toBe('2 on the green list')
  })

  it('à zéro, le compteur n\'est pas affiché : des marques seulement dans les arrivées et les départs ne comptent pas', async () => {
    const onlyMoves = REPORT({
      guet: {
        villagers: villagers([['Neutre', null]]), declared_total: 1, read_total: 1, total_matches: true,
        diff: { compared_to: '2026-05-25', arrivals: [p('ArriveeRouge', 'red')], departures: [p('DepartVert', 'green')] },
      },
    })
    const w = await mountPage({ report: onlyMoves })

    expect(find(w, 'report-summary').exists()).toBe(true) // le témoin : la synthèse est là, avec les habitants
    expect(chip(w, 'red').exists()).toBe(false)
    expect(chip(w, 'green').exists()).toBe(false)
    expect(w.text()).not.toContain('sur liste rouge')
    expect(w.text()).not.toContain('sur liste verte')
  })

  it('même règle pour les deux couleurs : l\'une peut être affichée sans l\'autre', async () => {
    const redOnly = await mountPage({ report: REPORT({ guet: { villagers: villagers([['Rouge', 'red'], ['rouge', 'red']]), declared_total: 2, read_total: 2, total_matches: true, diff: null } }) })
    expect(chip(redOnly, 'red').text()).toBe('1 sur liste rouge')
    expect(chip(redOnly, 'green').exists()).toBe(false)

    const greenOnly = await mountPage({ report: REPORT({ guet: { villagers: villagers([['Vert', 'green'], ['Autre', 'green']]), declared_total: 2, read_total: 2, total_matches: true, diff: null } }) })
    expect(chip(greenOnly, 'green').text()).toBe('2 sur liste verte')
    expect(chip(greenOnly, 'red').exists()).toBe(false)
  })
})

describe('Export BBCode — règle 2 : liste rouge en gras et en rouge, liste verte inchangée', () => {
  const EXPORTED = alert => ({
    sections: {
      guet: {
        villagers: villagers([['VillagerRed', 'red'], ['VillagerGreen', 'green'], ['VillagerPlain', null]]), declared_total: 3, read_total: 3, total_matches: true,
        diff: { compared_to: '2026-05-25', comparedLabel: '25/05/1474', arrivals: [p('ArrivalRed', 'red')], departures: [p('DepartureRed', 'red'), p('DepartureGreen', 'green')] },
      },
      visions: { entries: [{ singles: [p('SeenRed', 'red')], groups: [[p('TeamRed', 'red'), p('TeamPlain')]] }], other_days: 0 },
      armies_groups: {
        armies: [{ name: 'Legio', commander: p('ChiefRed', 'red'), status: '' }],
        groups: [group('groupe', [p('MemberRed', 'red'), p('MemberGreen', 'green')], alert), group('lance', [p('Solo')], alert)],
        zone: '',
      },
    },
  })
  const REDS = ['VillagerRed', 'ArrivalRed', 'DepartureRed', 'SeenRed', 'TeamRed', 'ChiefRed', 'MemberRed']
  const exportOf = (lang, options = {}, alert = false) => customsReportToBBCode(EXPORTED(alert), {
    t: translator(lang), locale: lang, cityName: 'Arras', dayLabel: '26/05/1474', nightFromLabel: '25/05/1474', options: { villagers: true, ...options },
  })

  it.each(['fr', 'en'])('chaque pseudo rouge est écrit [color=#dc2626][b]⚠ [char]Pseudo[/char][/b][/color] (%s)', (lang) => {
    const text = exportOf(lang)

    for (const name of REDS) expect(text, name).toContain(`[color=#dc2626][b]⚠ [char]${name}[/char][/b][/color]`)
    expect(text.split('⚠')).toHaveLength(REDS.length + 1) // aucun autre ⚠ : ni sur un groupe, ni sur un pseudo non rouge
  })

  it.each(['fr', 'en'])('la liste verte garde [color=#16a34a]✔ [char]Pseudo[/char][/color], sans gras (%s)', (lang) => {
    const text = exportOf(lang)

    for (const name of ['VillagerGreen', 'DepartureGreen', 'MemberGreen']) expect(text, name).toContain(`[color=#16a34a]✔ [char]${name}[/char][/color]`)
    expect(text).not.toContain('[b]✔')
    expect(text.split('✔')).toHaveLength(4)
  })

  it.each(['fr', 'en'])('avec colours: false, aucune marque sur aucun pseudo : ni couleur, ni gras, ni ⚠ (%s)', (lang) => {
    const text = exportOf(lang, { colours: false })

    for (const name of [...REDS, 'VillagerGreen', 'VillagerPlain']) expect(text, name).toContain(`[char]${name}[/char]`) // le témoin : les pseudos sont bien exportés
    expect(text).not.toContain('⚠')
    expect(text).not.toContain('✔')
    expect(text).not.toContain('#dc2626')
    expect(text).not.toContain('#16a34a')
    expect(text).not.toContain('[b][char]')
    for (const name of REDS) expect(text, name).not.toContain(`[b]${name}`)
  })

  it.each([['fr', 'surveiller'], ['en', 'to watch']])('un groupe « alert: true » n\'est pas signalé : même export qu\'avec alert: false, sans « à surveiller » (%s)', (lang, words) => {
    const withAlert = exportOf(lang, {}, true)

    expect(withAlert).toContain('[char]Solo[/char]') // le témoin : le groupe est exporté
    expect(withAlert).toBe(exportOf(lang, {}, false))
    expect(withAlert).not.toContain(words)
  })
})

describe('Les textes validés de la règle 6 (Registre)', () => {
  it('SecurityCustoms.HelpStep3, en français et en anglais', () => {
    expect(translator('fr')('SecurityCustoms.HelpStep3')).toBe('Un personnage inscrit sur la liste rouge est écrit en gras et en rouge, où qu\'il apparaisse : habitants, visions, groupes, armées.')
    expect(translator('en')('SecurityCustoms.HelpStep3')).toBe('A character on the red list is written in bold red wherever they appear: inhabitants, visions, groups, armies.')
  })
})
