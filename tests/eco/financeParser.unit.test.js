// @vitest-environment node
import { describe, it, expect } from 'vitest'
import {
  toCents, toRealDay, parseFinanceReport, sectionMismatches, dayResult, resultMismatch, parseLivestock, toRegisterReport, PARSER_VERSION,
} from '../../src/modules/financeParser'
import { DAY_FR, DAY_EN, WEEK_FR, CUT_FR, SHIFTED_FR, LIVESTOCK_FR, LIVESTOCK_EN } from './financeFixtures'

/*
  Le lecteur du Bilan financier : un jour des statistiques financières (FR ou EN), lu dans le navigateur. Montants en centimes.
  Collages inventés (financeFixtures.js).
*/
describe('Bilan financier — montants et dates', () => {
  it.each([
    ['2872,00', 287200], ['39543.99', 3954399], ['-112,00', -11200], ['+960,00', 96000],
    ['2,872', 287200], ['8,553.5', 855350], ['1 234,56', 123456], ['abc', null], ['', null],
  ])('%s → %s centimes', (raw, cents) => expect(toCents(raw)).toBe(cents))

  it('lit un jour du jeu en français ou en anglais, et rend la date réelle', () => {
    expect(toRealDay('Mardi 3 Mars 1474')).toBe('2026-03-03')
    expect(toRealDay('Tuesday 3 March 1474')).toBe('2026-03-03')
    expect(toRealDay('Lundi 1 Août 1474')).toBe('2026-08-01')
    expect(toRealDay('pas une date')).toBeNull()
  })
})

describe('Bilan financier — lecture d\'un jour', () => {
  it.each([['fr', DAY_FR], ['en', DAY_EN]])('%s : les trois sections, leurs comptes numérotés et leurs totaux ; la trésorerie', (lang, text) => {
    const report = parseFinanceReport(text)
    expect(report).toMatchObject({ status: 'ok', lang, day: '2026-03-03', treasury: 1234567 })
    expect(report.sections.products.accounts.map(a => a.number)).toEqual(['701', '74'])
    expect(report.sections.products.total).toBe(125000)
    expect(report.sections.expenses.accounts.map(a => a.cents)).toEqual([90000, 20050])
    expect(report.sections.fluctuations.accounts.map(a => a.cents)).toEqual([-35050, 50000])
    expect(report.sections.fluctuations.total).toBe(14950)
    expect(sectionMismatches(report)).toEqual([])
    expect(dayResult(report)).toBe(14950)
    expect(resultMismatch(report)).toBe(false)
  })

  it('les lignes de synthèse sans numéro sont laissées de côté', () => {
    const labels = parseFinanceReport(DAY_FR).sections.products.accounts.map(a => a.label)
    expect(labels).toEqual(['Ventes au marché', 'Subventions reçues'])
  })

  it('les derniers événements : par rubrique, tels que collés', () => {
    expect(parseFinanceReport(DAY_FR).events).toEqual([
      { title: 'Impôts', lines: ['2026-03-03 10:00 Le village de Bourg-Fictif a versé 50 écus.'] },
      { title: 'Ventes', lines: ['2026-03-03 11:00 Un marchand imaginaire a vendu trois sacs.'] },
    ])
    expect(parseFinanceReport(DAY_EN).events).toEqual([{ title: '', lines: ['No events.'] }])
  })

  it('un collage cité depuis le forum ([quote]) se lit de même', () => {
    expect(parseFinanceReport(`[quote="Quelqu'un"]${DAY_FR}[/quote]`)).toMatchObject({ status: 'ok', day: '2026-03-03' })
  })

  it('plusieurs jours : refusé, avec la période', () => {
    expect(parseFinanceReport(WEEK_FR)).toEqual({ status: 'several_days', from: '2026-03-03', to: '2026-03-05' })
    expect(parseFinanceReport(`${DAY_FR}\n${DAY_EN.replace(/3 March/g, '4 March')}`)).toMatchObject({ status: 'several_days', to: '2026-03-04' })
  })

  it('vide ou autre chose', () => {
    expect(parseFinanceReport('   \n ')).toEqual({ status: 'empty' })
    expect(parseFinanceReport('Bonjour, voici mon inventaire.')).toEqual({ status: 'not_recognised' })
    expect(parseFinanceReport('Statistiques financières\ndu\nhier')).toEqual({ status: 'not_recognised' })
  })

  it('une section coupée est signalée (tolérance d\'un centime)', () => {
    expect(sectionMismatches(parseFinanceReport(CUT_FR))).toEqual(['expenses'])
    const rounded = parseFinanceReport(DAY_FR.replace('6\tTOTAL\t1 100,50', '6\tTOTAL\t1 100,51'))
    expect(sectionMismatches(rounded)).toEqual([])
  })

  it('produits moins charges différents de la variation : une alerte, pas un refus de lecture', () => {
    const report = parseFinanceReport(SHIFTED_FR)
    expect(report.status).toBe('ok')
    expect(sectionMismatches(report)).toEqual([])
    expect(resultMismatch(report)).toBe(true)
  })
})

describe('Bilan financier — cheptel', () => {
  it.each([
    ['fr', LIVESTOCK_FR, { cow: 4, sheep: 0, pig: 2, bees: 1 }],
    ['en', LIVESTOCK_EN, { cow: 3, sheep: 5, pig: 0, bees: 2 }],
  ])('%s : la première ligne donne les têtes par espèce', (_, text, heads) => {
    expect(parseLivestock(text)).toEqual({ status: 'ok', heads })
  })

  it('vide ou autre chose', () => {
    expect(parseLivestock('')).toEqual({ status: 'empty' })
    expect(parseLivestock('Rien à voir')).toEqual({ status: 'not_recognised' })
  })
})

describe('Bilan financier — ce qui part au registre', () => {
  it('l\'analyse seule : ni le texte collé, ni les événements', () => {
    const body = toRegisterReport(parseFinanceReport(DAY_FR), { cow: 4 })
    expect(Object.keys(body).sort()).toEqual(['lang', 'livestock', 'parser', 'sections', 'treasury'])
    expect(body.parser).toBe(PARSER_VERSION)
    expect(body.livestock).toEqual({ cow: 4 })
    expect(JSON.stringify(body)).not.toContain('Bourg-Fictif')
    expect(toRegisterReport(parseFinanceReport(DAY_FR), null).livestock).toBeNull()
  })
})
