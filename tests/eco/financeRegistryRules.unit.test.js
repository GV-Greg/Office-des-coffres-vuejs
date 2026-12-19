import { describe, it, expect } from 'vitest'
import {
  daysWithoutInscription, latestDay, sumReports, animalSales, mandateBilans, treasurySeries, neighbourDay,
} from '../../src/modules/financeRegistryReading'
import { financePeriodToBBcode } from '../../src/modules/financeBBcode'
import { SIGNATURES } from '../../src/modules/bbcodeSignature'
import { formatCents } from '../../src/modules/financeCompare'

/*
  Registre financier, lot 2 : les règles de lecture (jours sans inscription, bilans de mi-mandat et de fin de mandat, courbe,
  navigation, export de période). Exemples inventés, montants en centimes entiers, jours AAAA-MM-JJ du jeu. Aucun texte d'écran.
*/

const section = (accounts, total = accounts.reduce((sum, a) => sum + a.cents, 0)) => ({ accounts, total })
const bilan = ({ products = [], expenses = [], fluctuations = [], totals = {}, treasury = null } = {}) => ({
  lang: 'fr',
  sections: {
    products: section(products, totals.products),
    expenses: section(expenses, totals.expenses),
    fluctuations: section(fluctuations, totals.fluctuations),
  },
  treasury,
  livestock: null,
})
const simple = (treasury, products = 1000) => bilan({ products: [{ number: '701', label: 'Ventes', cents: products }], expenses: [{ number: '601', label: 'Achats', cents: 400 }], treasury })

const MANDATE = { id: 1, in_office_from: '2026-05-03', mid_at: '2026-06-02', end_at: '2026-07-02', ended_at: null }
const registry = (days, extra = {}) => ({
  today: '2026-05-10',
  read_only: false,
  detail_from: '2026-05-02',
  mandate: MANDATE,
  days: days.map(([day, treasury]) => ({ day, treasury, totals: {} })),
  reports: days.map(([day, treasury]) => ({ day, report: simple(treasury) })),
  births: [],
  prices: [],
  ...extra,
})
const ended = (endedAt, extra = {}) => registry([], { read_only: true, today: '2026-12-01', mandate: { ...MANDATE, ended_at: endedAt }, ...extra })

describe('Règle 1 — jours sans inscription', () => {
  it('va de l\'entrée en fonction à hier : ni avant l\'entrée, ni aujourd\'hui, ni un jour inscrit', () => {
    const r = registry([['2026-04-20', 1], ['2026-05-03', 1], ['2026-05-05', 2], ['2026-05-10', 3]])
    expect(daysWithoutInscription(r)).toEqual(['2026-05-04', '2026-05-06', '2026-05-07', '2026-05-08', '2026-05-09'])
  })

  it('limites : entré hier, un seul jour ; entré aujourd\'hui, aucun ; hier inscrit, il disparaît', () => {
    const mandate = day => ({ ...MANDATE, in_office_from: day })
    expect(daysWithoutInscription(registry([], { mandate: mandate('2026-05-09') }))).toEqual(['2026-05-09'])
    expect(daysWithoutInscription(registry([['2026-05-09', 1]], { mandate: mandate('2026-05-09') }))).toEqual([])
    expect(daysWithoutInscription(registry([], { mandate: mandate('2026-05-10') }))).toEqual([])
  })

  it('un mandat terminé va jusqu\'à son dernier jour, la veille de la fin, et pas jusqu\'à aujourd\'hui', () => {
    const r = ended('2026-05-06', { days: [{ day: '2026-05-04', treasury: 1, totals: {} }] })
    expect(daysWithoutInscription(r)).toEqual(['2026-05-03', '2026-05-05'])
    // Témoin : le même mandat encore en cours montre bien les jours suivants.
    expect(daysWithoutInscription({ ...r, read_only: false, today: '2026-05-08', mandate: MANDATE })).toContain('2026-05-06')
  })
})

describe('Règle 2 — bilans de mi-mandat et de fin de mandat', () => {
  it('avant la date : en attente avec les jours qui restent ; le jour même : prêt', () => {
    const veille = mandateBilans(registry([['2026-05-03', 1]], { today: '2026-06-01' }))
    expect(veille[0]).toMatchObject({ kind: 'mid', status: 'pending', inDays: 1 })
    expect(veille[1]).toMatchObject({ kind: 'end', status: 'pending', inDays: 31 })

    const jourMeme = mandateBilans(registry([['2026-05-03', 1]], { today: '2026-06-02' }))
    expect(jourMeme[0]).toMatchObject({ kind: 'mid', status: 'ready', from: '2026-05-03', to: '2026-06-02' })
    expect(jourMeme[1]).toMatchObject({ kind: 'end', status: 'pending', inDays: 30 })

    const finVeille = mandateBilans(registry([['2026-05-03', 1]], { today: '2026-07-01' }))
    expect(finVeille[1]).toMatchObject({ status: 'pending', inDays: 1 })
    expect(mandateBilans(registry([['2026-05-03', 1]], { today: '2026-07-02' }))[1]).toMatchObject({ status: 'ready', to: '2026-07-02', days: 60 })
  })

  it('la somme couvre l\'entrée en fonction à la date, la date exclue ; la couverture compte les jours inscrits', () => {
    const r = registry([['2026-05-01', 5], ['2026-05-03', 10], ['2026-06-01', 20], ['2026-06-02', 30], ['2026-06-03', 40]], { today: '2026-06-10' })
    const [mid] = mandateBilans(r)
    expect(mid).toMatchObject({ days: 30, covered: 2 })
    expect(mid.summed.treasuryFirst).toEqual({ day: '2026-05-03', cents: 10 })
    expect(mid.summed.treasuryLast).toEqual({ day: '2026-06-01', cents: 20 })
    // 2 jours à 1000 de produits : ni le jour d'avant l'entrée, ni la date, ni le lendemain n'y sont.
    expect(mid.summed.sections.products.total).toBe(2000)
  })

  it('un mandat terminé avant la date s\'arrête à sa fin, exclue, et rien n\'attend plus', () => {
    const r = ended('2026-05-15', { days: [], reports: [
      { day: '2026-05-14', report: simple(1) }, { day: '2026-05-15', report: simple(2) }, { day: '2026-05-20', report: simple(3) },
    ] })
    const [mid, end] = mandateBilans(r)
    for (const b of [mid, end]) expect(b).toMatchObject({ status: 'ready', to: '2026-05-15', days: 12, covered: 1 })
    expect(mid.summed.treasuryLast).toEqual({ day: '2026-05-14', cents: 1 })
  })

  it('un mandat terminé entre les deux dates : la mi-mandat à sa date, la fin à la fin du mandat', () => {
    const [mid, end] = mandateBilans(ended('2026-06-20'))
    expect(mid).toMatchObject({ status: 'ready', to: '2026-06-02' })
    expect(end).toMatchObject({ status: 'ready', to: '2026-06-20', days: 48 })
  })

  it('somme compte par compte, par numéro : un compte absent certains jours compte pour ce qu\'il a, intitulé le plus récent, rangé par numéro', () => {
    const summed = sumReports([
      { day: '2026-05-05', report: bilan({ products: [{ number: '702', label: 'Ventes animaux', cents: 70 }, { number: '701', label: 'Ventes récentes', cents: 300 }], treasury: 900 }) },
      { day: '2026-05-03', report: bilan({ products: [{ number: '701', label: 'Ventes anciennes', cents: 200 }, { number: '650', label: 'Autre', cents: 5 }], treasury: 500 }) },
      { day: '2026-05-04', report: bilan({ products: [{ number: '701', label: 'Ventes milieu', cents: 100 }], treasury: 700 }) },
    ])
    expect(summed.sections.products.accounts).toEqual([
      { number: '650', label: 'Autre', cents: 5 },
      { number: '701', label: 'Ventes récentes', cents: 600 },
      { number: '702', label: 'Ventes animaux', cents: 70 },
    ])
  })

  it('les totaux des sections sont la somme des totaux du jour ; résultat = produits - charges ; trésorerie du premier et du dernier jour', () => {
    const summed = sumReports([
      { day: '2026-05-04', report: bilan({ products: [{ number: '701', label: 'V', cents: 100 }], totals: { products: 150, expenses: 30, fluctuations: 7 }, treasury: 900 }) },
      { day: '2026-05-03', report: bilan({ products: [{ number: '701', label: 'V', cents: 200 }], totals: { products: 250, expenses: 90, fluctuations: 3 }, treasury: 500 }) },
    ])
    expect(summed.sections.products.total).toBe(400)
    expect(summed.sections.expenses.total).toBe(120)
    expect(summed.sections.fluctuations.total).toBe(10)
    expect(summed.result).toBe(280)
    expect(summed.treasuryFirst).toEqual({ day: '2026-05-03', cents: 500 })
    expect(summed.treasuryLast).toEqual({ day: '2026-05-04', cents: 900 })
  })

  it('un résultat négatif reste négatif', () => {
    const summed = sumReports([{ day: '2026-05-03', report: bilan({ totals: { products: 100, expenses: 350 } }) }])
    expect(summed.result).toBe(-250)
  })

  it('les ventes d\'animaux sont le compte 702 de la période (pas un autre compte)', () => {
    const avec = sumReports([
      { day: '2026-05-03', report: bilan({ products: [{ number: '702', label: 'Ventes d\'animaux', cents: 25 }] }) },
      { day: '2026-05-04', report: bilan({ products: [{ number: '702', label: 'Ventes d\'animaux', cents: 50 }, { number: '7021', label: 'Autre', cents: 9 }] }) },
    ])
    expect(animalSales(avec)).toBe(75)
  })

  // Revu par Claude Code : décision de Greg (19/12), la ligne des ventes reste, à 0, quand le compte 702 manque.
  it('sans compte 702 dans la période, les ventes d\'animaux valent 0 (la ligne reste)', () => {
    const sans = sumReports([{ day: '2026-05-03', report: simple(1) }])
    expect(animalSales(sans)).toBe(0)
  })

  it('les naissances de la période sont celles dont le jour est dans la période (premier jour inclus, date exclue)', () => {
    const r = registry([['2026-05-03', 1]], {
      today: '2026-06-10',
      births: [
        { id: 1, born_on: '2026-05-02', species: 'cow' },
        { id: 2, born_on: '2026-05-03', species: 'pig' },
        { id: 3, born_on: '2026-06-01', species: 'sheep' },
        { id: 4, born_on: '2026-06-02', species: 'goat' },
      ],
    })
    expect(mandateBilans(r)[0].births.map(b => b.id)).toEqual([2, 3])
  })
})

describe('Règle 3 — courbe de la trésorerie', () => {
  it('un point par jour inscrit qui a une trésorerie, du plus ancien au plus récent ; un zéro est un point, un jour sans trésorerie non', () => {
    const r = registry([['2026-05-05', 7], ['2026-05-03', 0], ['2026-05-04', null], ['2026-04-10', 4]])
    expect(treasurySeries(r)).toEqual([
      { day: '2026-04-10', cents: 4 }, { day: '2026-05-03', cents: 0 }, { day: '2026-05-05', cents: 7 },
    ])
  })

  it('un jour du mandat sans inscription n\'a pas de point', () => {
    expect(treasurySeries(registry([])).length).toBe(0)
    expect(treasurySeries(registry([['2026-05-05', 7]])).map(p => p.day)).toEqual(['2026-05-05'])
  })
})

describe('Règle 4 — navigation entre les jours', () => {
  const r = registry([['2025-11-02', 1], ['2026-01-10', 2], ['2026-02-01', 3], ['2026-05-05', 4]])

  it('dans le mandat, jour par jour, jours vides compris, jamais au-delà d\'aujourd\'hui', () => {
    expect(neighbourDay(r, '2026-05-05', 1)).toBe('2026-05-06')
    expect(neighbourDay(r, '2026-05-06', 1)).toBe('2026-05-07')
    expect(neighbourDay(r, '2026-05-09', 1)).toBe('2026-05-10')
    expect(neighbourDay(r, '2026-05-10', 1)).toBeNull()
    expect(neighbourDay(r, '2026-05-08', -1)).toBe('2026-05-07')
    expect(neighbourDay(r, '2026-05-04', -1)).toBe('2026-05-03')
  })

  it('un mandat terminé : jusqu\'à son dernier jour, la veille de la fin', () => {
    const t = ended('2026-05-06', { days: [{ day: '2026-05-04', treasury: 1, totals: {} }] })
    expect(neighbourDay(t, '2026-05-04', 1)).toBe('2026-05-05')
    expect(neighbourDay(t, '2026-05-05', 1)).toBeNull()
    expect(neighbourDay(t, '2026-05-05', -1)).toBe('2026-05-04')
  })

  it('avant le mandat : d\'un jour inscrit au précédent ou au suivant, sans passer par les jours vides', () => {
    expect(neighbourDay(r, '2026-02-01', -1)).toBe('2026-01-10')
    expect(neighbourDay(r, '2026-01-10', -1)).toBe('2025-11-02')
    expect(neighbourDay(r, '2025-11-02', -1)).toBeNull()
    expect(neighbourDay(r, '2025-11-02', 1)).toBe('2026-01-10')
    expect(neighbourDay(r, '2026-01-10', 1)).toBe('2026-02-01')
  })

  it('du dernier jour inscrit d\'avant le mandat, ▶ va à l\'entrée en fonction ; de l\'entrée en fonction, ◀ revient à ce jour inscrit', () => {
    expect(neighbourDay(r, '2026-02-01', 1)).toBe('2026-05-03')
    expect(neighbourDay(r, '2026-05-03', -1)).toBe('2026-02-01')
  })

  it('le jour d\'avant l\'entrée en fonction inscrit mène à l\'entrée en fonction, jamais plus loin', () => {
    const veille = registry([['2026-05-02', 1]])
    expect(neighbourDay(veille, '2026-05-02', 1)).toBe('2026-05-03')
    expect(neighbourDay(veille, '2026-05-03', -1)).toBe('2026-05-02')
  })

  it('sans rien d\'inscrit avant le mandat, ◀ s\'arrête à l\'entrée en fonction', () => {
    const seul = registry([['2026-05-05', 1]])
    expect(neighbourDay(seul, '2026-05-03', -1)).toBeNull()
  })

  it('la page s\'ouvre sur le dernier jour inscrit', () => {
    expect(latestDay(r)).toBe('2026-05-05')
    expect(latestDay(registry([['2026-05-03', 1], ['2026-05-09', 2], ['2025-01-01', 3]]))).toBe('2026-05-09')
    expect(latestDay(registry([]))).toBeNull()
  })
})

describe('Règle 5 — export d\'un bilan de période (BBcode)', () => {
  // `t` rend la clé et ses paramètres : on vérifie ce qui est porté, pas la phrase.
  const t = (key, params = {}) => `<${key}${Object.keys(params).length ? ` ${JSON.stringify(params)}` : ''}>`
  const summed = sumReports([
    { day: '2026-05-03', report: bilan({ products: [{ number: '701', label: 'Ventes', cents: 120000 }], expenses: [{ number: '601', label: 'Achats', cents: 20000 }], fluctuations: [{ number: '53', label: 'Caisse', cents: 5000 }], treasury: 800000 }) },
  ])
  const options = {
    t, title: 'TITRE-PERIODE', coverage: 'COUVERTURE-2-SUR-30', treasury: 'TRESO-DEBUT-FIN', sales: 'VENTES-ANIMAUX',
    births: { rows: [{ label: '20/05 · NAISSANCE', cost: '4 écus' }], total: '4 écus' },
  }

  it('porte la période, la couverture, le résultat, la trésorerie, les trois sections, les ventes d\'animaux et les naissances', () => {
    const text = financePeriodToBBcode(summed, { ...options, locale: 'fr' })
    expect(text.startsWith('[b]TITRE-PERIODE[/b]')).toBe(true)
    expect(text).toContain('COUVERTURE-2-SUR-30')
    // Résultat = produits - charges = 1 200,00 - 200,00.
    expect(text).toContain(`<EconomyFinance.Result {"amount":"${formatCents(100000, 'fr')}"}>`)
    expect(text).toContain('TRESO-DEBUT-FIN')
    for (const label of ['Ventes', 'Achats', 'Caisse']) expect(text).toContain(label)
    expect(text.match(/ExportTotal/g)).toHaveLength(3)
    expect(text).toContain('VENTES-ANIMAUX')
    expect(text).toContain('20/05 · NAISSANCE')
    // Les ventes d'animaux sont dans la partie des naissances, après son titre.
    expect(text.indexOf('VENTES-ANIMAUX')).toBeGreaterThan(text.indexOf('ExportBirthsTitle'))
  })

  it('sans élément fourni, il ne porte pas la ligne correspondante (témoin)', () => {
    const text = financePeriodToBBcode(summed, { t, title: 'T', locale: 'fr', coverage: null, treasury: null, sales: null, births: null })
    expect(text).not.toContain('COUVERTURE')
    expect(text).not.toContain('ExportBirthsTitle')
  })

  it('est signé comme les autres exports, dans la langue de l\'interface', () => {
    const fr = financePeriodToBBcode(summed, { ...options, locale: 'fr' })
    const en = financePeriodToBBcode(summed, { ...options, locale: 'en' })
    expect(fr.endsWith(SIGNATURES.fr)).toBe(true)
    expect(en.endsWith(SIGNATURES.en)).toBe(true)
    expect(en).not.toContain(SIGNATURES.fr)
    expect(en).toContain('1,000.00')
    expect(fr).not.toContain('1,000.00')
  })
})
