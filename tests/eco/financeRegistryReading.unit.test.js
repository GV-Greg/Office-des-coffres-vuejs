import { describe, it, expect } from 'vitest'
import {
  shiftDay, dayRange, daysWithoutInscription, latestDay, sumReports, animalSales, mandateBilans, treasurySeries, neighbourDay,
} from '../../src/modules/financeRegistryReading'

// Registre financier, lot 2 : lectures pures. Montants en centimes et jours inventés.

const report = (treasury, { products = 1000, expenses = 400, sales = null, label = 'Ventes' } = {}) => ({
  lang: 'fr',
  sections: {
    products: { accounts: [{ number: '701', label, cents: products }, ...(sales === null ? [] : [{ number: '702', label: "Ventes d'animaux", cents: sales }])], total: products + (sales ?? 0) },
    expenses: { accounts: [{ number: '601', label: 'Achats', cents: expenses }], total: expenses },
    fluctuations: { accounts: [{ number: '53', label: 'Caisse', cents: products - expenses }], total: products - expenses },
  },
  treasury,
  livestock: null,
})

const registry = (days, extra = {}) => ({
  today: '2026-05-10',
  read_only: false,
  detail_from: '2026-05-02',
  mandate: { id: 1, in_office_from: '2026-05-03', mid_at: '2026-06-02', end_at: '2026-07-02', ended_at: null },
  days: days.map(([day, treasury]) => ({ day, treasury, totals: {} })),
  reports: days.map(([day, treasury]) => ({ day, report: report(treasury) })),
  births: [],
  prices: [],
  ...extra,
})

describe('jours', () => {
  it('décale et énumère sans dépendre de l\'heure', () => {
    expect(shiftDay('2026-03-01', -1)).toBe('2026-02-28')
    expect(dayRange('2026-05-03', '2026-05-06')).toEqual(['2026-05-03', '2026-05-04', '2026-05-05'])
  })

  it('les jours sans inscription vont de l\'entrée en fonction à hier', () => {
    const r = registry([['2026-05-03', 1], ['2026-05-05', 2], ['2026-05-10', 3]])
    expect(daysWithoutInscription(r)).toEqual(['2026-05-04', '2026-05-06', '2026-05-07', '2026-05-08', '2026-05-09'])
  })

  it('un mandat terminé se lit jusqu\'à son dernier jour, pas jusqu\'à aujourd\'hui', () => {
    const r = registry([['2026-05-03', 1]], { read_only: true, today: '2026-09-01', mandate: { id: 1, in_office_from: '2026-05-03', mid_at: '2026-06-02', end_at: '2026-07-02', ended_at: '2026-05-06' } })
    expect(daysWithoutInscription(r)).toEqual(['2026-05-04', '2026-05-05'])
  })

  it('sans mandat : null ; le dernier jour inscrit est le plus récent', () => {
    expect(daysWithoutInscription({ days: [] })).toBeNull()
    expect(latestDay(registry([['2026-05-03', 1], ['2026-05-09', 2], ['2025-01-01', 3]]))).toBe('2026-05-09')
    expect(latestDay(registry([]))).toBeNull()
  })
})

describe('somme de plusieurs jours', () => {
  it('additionne chaque compte par son numéro, garde l\'intitulé le plus récent, et la trésorerie du premier et du dernier jour', () => {
    const summed = sumReports([
      { day: '2026-05-04', report: report(900, { products: 300, label: 'Ventes récentes', sales: 50 }) },
      { day: '2026-05-03', report: report(500, { products: 200, sales: 25 }) },
    ])
    expect(summed.sections.products.accounts).toEqual([
      { number: '701', label: 'Ventes récentes', cents: 500 },
      { number: '702', label: "Ventes d'animaux", cents: 75 },
    ])
    expect(summed.sections.products.total).toBe(575)
    expect(summed.sections.expenses.total).toBe(800)
    expect(summed.result).toBe(-225)
    expect(summed.treasuryFirst).toEqual({ day: '2026-05-03', cents: 500 })
    expect(summed.treasuryLast).toEqual({ day: '2026-05-04', cents: 900 })
    expect(animalSales(summed)).toBe(75)
    expect(animalSales(sumReports([{ day: '2026-05-03', report: report(1) }]))).toBe(0)
  })
})

describe('bilans du mandat', () => {
  it('avant la date : en attente, jamais un bilan partiel', () => {
    const [mid, end] = mandateBilans(registry([['2026-05-03', 1]]))
    expect(mid).toMatchObject({ kind: 'mid', status: 'pending', inDays: 23 })
    expect(end).toMatchObject({ kind: 'end', status: 'pending' })
  })

  it('après la date : les jours inscrits de l\'entrée en fonction à la date exclue, la couverture et les naissances de la période', () => {
    const r = registry([['2026-05-03', 1], ['2026-06-01', 2], ['2026-06-02', 3]], {
      today: '2026-06-05',
      births: [{ born_on: '2026-05-10', species: 'cow' }, { born_on: '2026-06-02', species: 'pig' }],
    })
    const [mid] = mandateBilans(r)
    expect(mid).toMatchObject({ status: 'ready', from: '2026-05-03', to: '2026-06-02', days: 30, covered: 2 })
    expect(mid.births.map(b => b.species)).toEqual(['cow'])
    expect(mid.summed.treasuryLast.cents).toBe(2)
  })

  it('un mandat terminé avant sa fin prévue : sa période s\'arrête à sa fin, et rien n\'est « en attente »', () => {
    const r = registry([['2026-05-03', 1], ['2026-05-20', 2]], {
      read_only: true, today: '2026-12-01',
      mandate: { id: 1, in_office_from: '2026-05-03', mid_at: '2026-06-02', end_at: '2026-07-02', ended_at: '2026-05-15' },
    })
    const bilans = mandateBilans(r)
    expect(bilans.every(b => b.status === 'ready')).toBe(true)
    expect(bilans[0]).toMatchObject({ to: '2026-05-15', days: 12, covered: 1 })
  })
})

describe('trésorerie et navigation', () => {
  it('la série de la trésorerie va du plus ancien au plus récent et saute les jours sans trésorerie', () => {
    const r = registry([['2026-05-05', 7], ['2026-05-03', 3], ['2026-05-04', null]])
    expect(treasurySeries(r)).toEqual([{ day: '2026-05-03', cents: 3 }, { day: '2026-05-05', cents: 7 }])
  })

  it('dans le mandat, d\'un jour au suivant, jours vides compris ; avant, d\'un jour inscrit au précédent', () => {
    const r = registry([['2025-11-02', 1], ['2026-01-10', 2], ['2026-05-05', 3]])
    expect(neighbourDay(r, '2026-05-05', -1)).toBe('2026-05-04')
    expect(neighbourDay(r, '2026-05-05', 1)).toBe('2026-05-06')
    expect(neighbourDay(r, '2026-05-10', 1)).toBeNull()
    expect(neighbourDay(r, '2026-05-03', -1)).toBe('2026-01-10')
    expect(neighbourDay(r, '2026-01-10', -1)).toBe('2025-11-02')
    expect(neighbourDay(r, '2025-11-02', -1)).toBeNull()
    expect(neighbourDay(r, '2025-11-02', 1)).toBe('2026-01-10')
    expect(neighbourDay(r, '2026-01-10', 1)).toBe('2026-05-03')
  })

  it('un mandat terminé ne sort pas de sa fenêtre', () => {
    const r = registry([['2026-05-03', 1]], { read_only: true, mandate: { id: 1, in_office_from: '2026-05-03', mid_at: '2026-06-02', end_at: '2026-07-02', ended_at: '2026-05-06' } })
    expect(neighbourDay(r, '2026-05-05', 1)).toBeNull()
    expect(neighbourDay(r, '2026-05-03', -1)).toBeNull()
  })
})
