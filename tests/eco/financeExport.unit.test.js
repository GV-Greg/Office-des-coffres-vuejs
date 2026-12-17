// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { parseFinanceReport } from '../../src/modules/financeParser'
import { compareWithPrevious, formatCents, formatDifference, formatGameDay } from '../../src/modules/financeCompare'
import { financeToBBcode } from '../../src/modules/financeBBcode'
import { translator } from '../helpers/translator'
import { DAY_FR, DAY_EN, PREVIOUS } from './financeFixtures'

/*
  Le Bilan financier : écart avec la veille inscrite (bailli) et export BBCode (« Confier au scribe »), dans la langue de l'interface.
*/
describe('Bilan financier — mise en forme', () => {
  it('montants et écarts, avec le moins typographique', () => {
    expect(formatCents(123456, 'fr')).toBe('1\u202f234,56')
    expect(formatCents(123456, 'en')).toBe('1,234.56')
    expect(formatCents(-35050, 'en')).toBe('\u2212350.50')
    expect(formatDifference(96000, 'en')).toBe('+960.00')
    expect(formatDifference(0, 'en')).toBe('0.00')
  })

  it('un jour du bilan en toutes lettres, en année du jeu', () => {
    expect(formatGameDay('2026-03-03', 'fr')).toBe('mardi 3 mars 1474')
    expect(formatGameDay('2026-03-03', 'en')).toBe('Tuesday 3 March 1474')
  })
})

describe('Bilan financier — écart avec la veille', () => {
  const report = parseFinanceReport(DAY_FR)

  it('sans veille inscrite : rien à comparer', () => {
    expect(compareWithPrevious(report, null)).toBeNull()
  })

  it('compte par compte ; un compte absent d\'un des deux jours compte pour 0', () => {
    const { sections, result, treasury } = compareWithPrevious(report, PREVIOUS.report)
    expect(sections.products.rows).toEqual([
      { number: '701', label: 'Ventes au marché', cents: 100000, previous: 80000, difference: 20000 },
      { number: '74', label: 'Subventions reçues', cents: 25000, previous: 0, difference: 25000 },
      { number: '708', label: 'Péages', cents: 0, previous: 5000, difference: -5000 },
    ])
    expect(sections.products.total).toEqual({ cents: 125000, previous: 85000, difference: 40000 })
    expect(result).toEqual({ cents: 14950, previous: -5000, difference: 19950 })
    expect(treasury).toEqual({ cents: 1234567, previous: 1200000, difference: 34567 })
  })
})

describe('Bilan financier — confié au scribe', () => {
  it('français : titre, résultat, trésorerie, sections, cheptel, événements, collages repliés', () => {
    const bb = financeToBBcode(parseFinanceReport(DAY_FR), { t: translator('fr'), locale: 'fr', livestock: { cow: 4, pig: 2 }, sources: [DAY_FR, ''] })
    expect(bb).toContain('[b]Bilan financier du mardi 3 mars 1474[/b]')
    expect(bb).toContain('Résultat du jour : 149,50 écus')
    expect(bb).toContain('Trésorerie : 12\u202f345,67 écus')
    expect(bb).toContain('[b]Variation des comptes financiers[/b]')
    expect(bb).toContain('53 Caisse : \u2212350,50')
    expect(bb).toContain('Total : 1\u202f100,50')
    expect(bb).toContain('Vache : 4, Cochon : 2')
    expect(bb).toContain('[i]Impôts[/i]')
    expect(bb).toContain('Le village de Bourg-Fictif a versé 50 écus.')
    expect(bb).not.toContain('Veille')
  })

  it('l\'interface en anglais : export en anglais, intitulés tels que collés', () => {
    const bb = financeToBBcode(parseFinanceReport(DAY_FR), { t: translator('en'), locale: 'en', sources: [DAY_FR] })
    expect(bb).toContain('[b]Financial report for Tuesday 3 March 1474[/b]')
    expect(bb).toContain("Day's result: 149.50 écus")
    expect(bb).toContain('701 Ventes au marché: 1,000.00')
  })

  it('bailli : l\'écart avec la veille et les naissances du jour', () => {
    const report = parseFinanceReport(DAY_EN)
    const bb = financeToBBcode(report, {
      t: translator('en'),
      locale: 'en',
      comparison: compareWithPrevious(report, PREVIOUS.report),
      births: { rows: [{ label: 'Cow × 2', cost: '12 écus' }], total: '12 écus' },
      sources: [DAY_EN],
    })
    expect(bb).toContain('701 Market sales: 1,000.00 (day before: 800.00, difference: +200.00)')
    expect(bb).toContain('Day before: \u221250.00 écus · difference: +199.50 écus')
    expect(bb).toContain('Cow × 2: 12 écus')
    expect(bb).toContain('No events.')
  })

  it('bailli, jour sans naissance : le titre est suivi de la phrase de l\'écran, jamais seul', () => {
    const report = parseFinanceReport(DAY_FR)
    const t = translator('fr')
    const bb = financeToBBcode(report, { t, locale: 'fr', births: { rows: [], total: '0 écus' }, sources: [DAY_FR] })
    const lines = bb.split('\n')
    const title = lines.indexOf(`[b]${t('EconomyBirths.History.ListTitle')}[/b]`)
    expect(title).toBeGreaterThan(-1)
    expect(lines[title + 1]).toBe(t('EconomyBirths.History.Empty'))
    expect(bb).not.toContain(`${t('EconomyBirths.History.Total')} : 0 écus`)
  })
})
