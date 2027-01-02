import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { readLocale } from '../helpers/readLocale.js'
import CarrouselOptionsForm from '../../src/components/anim/CarrouselOptionsForm.vue'
import CarrouselRules from '../../src/components/anim/CarrouselRules.vue'
import course from '../../src/modules/carrouselCourse.js'
import {
  MAX_CLIMBED, climbedKeys, disabledReason, errorOf, isAnyModified, isModified, missingForLaunch, shownKeys, startValues,
} from '../../src/modules/carrouselOptions.js'

// Carrousel, lot C2 : le cadre commun des réglages et la course. Calcul et comportement ; les textes au mot près sont ailleurs.

const fr = readLocale('fr')
const en = readLocale('en')
const values = (over = {}) => ({ ...startValues(course), ...over })
const codes = over => course.sentences(values(over)).map(s => s.code)

describe('La course : valeurs de départ, montées, grisés', () => {
  it('les valeurs de départ sont celles du modèle sans nom, et rien n\'est modifié', () => {
    expect(course.models).toHaveLength(1)
    expect(course.models[0].name).toBeNull()
    // Les nombres ont une valeur de départ ; aucune liste n'a de choix par défaut.
    expect(values()).toMatchObject({ length: 30, die: 6, finish: '', arrival: '', overshoot: '', colours: '', resolution: '', turnOrder: '', tie: '', tiebreak: '' })
    expect(isAnyModified(course, values())).toBe(false)
  })

  it('les valeurs de départ sont copiées : les changer ne touche pas le modèle', () => {
    const changed = startValues(course)
    changed.count.min = '4'
    expect(startValues(course).count.min).toBe('')
  })

  it('une valeur retapée à l\'identique ne compte pas comme modifiée', () => {
    expect(isModified(course, 'length', values({ length: '30' }))).toBe(false)
    expect(isModified(course, 'length', values({ length: '31' }))).toBe(true)
  })

  it('le nombre de tours et le sort du dépassement montent sous leur choix, deux au plus', () => {
    expect(climbedKeys(course, values())).toEqual([])
    const both = values({ finish: 'turns', arrival: 'exact' })
    expect(climbedKeys(course, both)).toEqual(['turns', 'overshoot'])
    expect(climbedKeys(course, both).length).toBeLessThanOrEqual(MAX_CLIMBED)
    expect(shownKeys(course, both).slice(0, 4)).toEqual(['length', 'finish', 'turns', 'die'])
  })

  it('un réglage redevenu caché ne garde pas l\'écran « modifié »', () => {
    expect(isAnyModified(course, values({ turns: '12' }))).toBe(false)
  })

  it.each([
    [{}, null, null],
    [{ turnOrder: 'registration' }, null, 'NeverTied'],
    [{ turnOrder: 'drawn' }, null, 'NeverTied'],
    [{ turnOrder: 'leading' }, null, null],
    [{ resolution: 'allFirst' }, 'NoTurnOrder', 'NoTurnOrder'],
  ])('grisés pour %j', (over, order, tie) => {
    expect(disabledReason(course, 'turnOrder', values(over))).toBe(order)
    expect(disabledReason(course, 'tie', values(over))).toBe(tie)
  })

  it('avec un nombre de tours, la longueur et l\'arrivée restent réglables (rien n\'est tranché avant le lot qui joue la course)', () => {
    const turns = values({ finish: 'turns' })
    expect(disabledReason(course, 'length', turns)).toBeNull()
    expect(disabledReason(course, 'arrival', turns)).toBeNull()
  })

  it.each([
    ['length', '4', 'Bounds'], ['length', '5', null], ['length', '500', null], ['length', '501', 'Bounds'], ['length', '', 'Bounds'], ['length', '7.5', 'Bounds'],
    ['die', '1', 'Bounds'], ['die', '2', null], ['die', '101', 'Bounds'],
    ['turns', '0', 'Bounds'], ['turns', '200', null], ['turns', '201', 'Bounds'],
  ])('bornes : %s = « %s » → %s', (key, value, code) => {
    expect(errorOf(course.settings[key], value)?.code ?? null).toBe(code)
  })

  it.each([
    [{ min: '', max: '' }, null], [{ min: '2', max: '' }, null], [{ min: '', max: '200' }, null], [{ min: '4', max: '4' }, null],
    [{ min: '1', max: '' }, 'Bounds'], [{ min: '', max: '201' }, 'Bounds'], [{ min: '9', max: '8' }, 'Order'],
  ])('nombre de concurrents %j → %s', (count, code) => {
    expect(errorOf(course.settings.count, count)?.code ?? null).toBe(code)
  })

  it('avant le lancement : toutes les listes sont à choisir ; le nombre de concurrents a le droit de rester vide', () => {
    expect(missingForLaunch(course, values())).toEqual(['finish', 'arrival', 'tiebreak', 'colours', 'resolution', 'turnOrder', 'tie'])
    const chosen = { finish: 'lastSquare', arrival: 'overshoot', tiebreak: 'die', colours: 'none', resolution: 'oneByOne', turnOrder: 'leading', tie: 'die' }
    expect(missingForLaunch(course, values({ ...chosen, length: '' }))).toEqual(['length'])
    expect(missingForLaunch(course, values(chosen))).toEqual([])
    expect(missingForLaunch(course, values({ ...chosen, arrival: 'exact' }))).toEqual(['overshoot'])
  })
})

describe('La course : quelles phrases au règlement', () => {
  it('au départ : une phrase par réglage qui en a une, avec les deux phrases d\'attente', () => {
    // Une liste restée vide n'écrit aucune phrase.
    expect(codes()).toEqual(['Length', 'Die', 'CountOpen', 'TiebreakOpen'])
    expect(codes({ finish: 'lastSquare', arrival: 'overshoot', resolution: 'oneByOne', turnOrder: 'registration', colours: 'none' }))
      .toEqual(['Length', 'Die', 'LastSquare', 'Overshoot', 'OneByOne', 'OrderRegistration', 'CountOpen', 'ColoursNone', 'TiebreakOpen'])
  })

  it('les choix changent les phrases ; sans ordre de passage, ni ordre ni égalité', () => {
    expect(codes({ finish: 'turns', arrival: 'exact', overshoot: 'bounce' })).toEqual(expect.arrayContaining(['Turns', 'ExactBounce']))
    expect(codes({ turnOrder: 'leading', tie: 'die' })).toEqual(expect.arrayContaining(['OrderLeading', 'TieDie']))
    expect(codes({ resolution: 'allFirst' }).filter(code => /^(Order|Tie(Registration|Die))/.test(code))).toEqual([])
  })

  it('une saisie impossible donne une phrase d\'attente, jamais le nombre faux', () => {
    expect(codes({ length: '3', die: '', count: { min: '9', max: '2' } })).toEqual(expect.arrayContaining(['LengthMissing', 'DieMissing', 'CountMissing']))
  })

  it.each([
    [{ min: '4', max: '' }, 'CountMin'], [{ min: '', max: '12' }, 'CountMax'], [{ min: '4', max: '12' }, 'CountRange'],
  ])('concurrents %j → %s', (count, code) => {
    expect(codes({ count })).toContain(code)
  })

  it('chaque code de phrase a son texte dans les deux langues', () => {
    const all = [
      {}, { finish: 'turns', arrival: 'exact' }, { arrival: 'exact', overshoot: 'bounce' }, { resolution: 'allFirst' },
      { turnOrder: 'leading' }, { turnOrder: 'trailing', tie: 'die' }, { turnOrder: 'drawn' }, { length: '', die: '' },
      { finish: 'turns', turns: '' }, { condition: 'Être de Dole', colours: 'optional', tiebreak: 'shared' },
      { colours: 'required', tiebreak: 'registration', count: { min: '4', max: '' } }, { tiebreak: 'die', count: { min: '', max: '9' } },
      { count: { min: '4', max: '9' } }, { count: { min: '9', max: '4' } },
    ].flatMap(codes)
    for (const code of all) {
      expect(fr.Carrousel.Options.course.Rules[code], code).toBeTruthy()
      expect(en.Carrousel.Options.course.Rules[code], code).toBeTruthy()
    }
  })
})

const mounted = []
afterEach(() => {
  mounted.splice(0).forEach(w => w.unmount())
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
const render = (component, props) => {
  const w = mount(component, {
    props,
    attachTo: document.body,
    global: { plugins: [createI18n({ legacy: false, locale: 'fr', messages: { fr, en } })], stubs: { 'v-icon': true } },
  })
  mounted.push(w)
  return w
}
const byId = (w, id) => w.find(`[data-testid="${id}"]`)

describe('Le formulaire des réglages', () => {
  const form = (over = {}, openTheme = null) => render(CarrouselOptionsForm, { description: course, values: values(over), openTheme })

  it('les thèmes sont repliés, leur contenu caché ; ouvrir en demande un seul', async () => {
    const w = form()
    const toggle = byId(w, 'carrousel-theme-order-toggle')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(byId(w, 'carrousel-setting-resolution').element.closest('[id$="-body"]').style.display).toBe('none')

    await toggle.trigger('click')
    expect(w.emitted('update:openTheme')).toEqual([['order']])
    await w.setProps({ openTheme: 'order' })
    expect(byId(w, 'carrousel-theme-entrants-toggle').attributes('aria-expanded')).toBe('false')
    await byId(w, 'carrousel-theme-entrants-toggle').trigger('click')
    expect(w.emitted('update:openTheme')[1]).toEqual(['entrants'])
  })

  it('un réglage interdit est désactivé, sa raison écrite et liée au champ', () => {
    const w = form({ turnOrder: 'registration' }, 'order')
    const tie = byId(w, 'carrousel-setting-tie')
    const reason = tie.find('[data-testid="carrousel-setting-reason"]')
    expect(reason.text()).toBe(fr.Carrousel.Options.course.Reasons.NeverTied)
    expect(tie.find('select').attributes('disabled')).toBeDefined()
    expect(tie.find('select').attributes('aria-describedby')).toBe(reason.attributes('id'))
  })

  it('« Revenir aux valeurs de départ » est inactif tant que rien n\'est modifié, puis rend les valeurs de départ', async () => {
    const w = form()
    expect(byId(w, 'carrousel-reset').attributes('disabled')).toBeDefined()

    await w.setProps({ values: values({ colours: 'optional' }) })
    expect(byId(w, 'carrousel-theme-entrants').find('[data-testid="carrousel-theme-modified"]').exists()).toBe(true)
    expect(byId(w, 'carrousel-theme-order').find('[data-testid="carrousel-theme-modified"]').exists()).toBe(false)
    await byId(w, 'carrousel-reset').trigger('click')
    expect(w.emitted('update:values').at(-1)).toEqual([startValues(course)])
  })
})

describe('Le règlement en clair : ce qui vient de changer', () => {
  const lines = text => [{ id: 'length', label: 'Longueur', text }, { id: 'die', label: 'Dé', text: 'Un dé.' }]
  const reduced = matches => vi.stubGlobal('matchMedia', vi.fn(() => ({ matches })))

  it('la phrase changée est surlignée 1,5 s, et elle seule est annoncée', async () => {
    vi.useFakeTimers()
    reduced(false)
    const w = render(CarrouselRules, { lines: lines('30 cases.') })
    expect(byId(w, 'carrousel-rules-status').text()).toBe('')

    await w.setProps({ lines: lines('40 cases.') })
    expect(byId(w, 'carrousel-rule-length').classes()).toContain('bg-yellow-200')
    expect(byId(w, 'carrousel-rule-die').classes()).not.toContain('bg-yellow-200')
    expect(byId(w, 'carrousel-rules-status').text()).toContain('Longueur')

    vi.advanceTimersByTime(1500)
    await flushPromises()
    expect(byId(w, 'carrousel-rule-length').classes()).not.toContain('bg-yellow-200')
  })

  it('mouvement réduit : annoncé, pas surligné', async () => {
    reduced(true)
    const w = render(CarrouselRules, { lines: lines('30 cases.') })
    await w.setProps({ lines: lines('40 cases.') })
    expect(byId(w, 'carrousel-rule-length').classes()).not.toContain('bg-yellow-200')
    expect(byId(w, 'carrousel-rules-status').text()).toContain('Longueur')
  })
})
