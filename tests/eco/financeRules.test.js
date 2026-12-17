// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { toCents, parseFinanceReport, sectionMismatches, dayResult, resultMismatch, toRegisterReport, SECTIONS } from '../../src/modules/financeParser'
import { compareWithPrevious } from '../../src/modules/financeCompare'
import { financeToBBcode } from '../../src/modules/financeBBcode'
import { translator } from '../helpers/translator'

/*
  Le Bilan financier : les règles de lecture, de comparaison et d'export, sur des collages INVENTÉS (aucun collage réel).
  Jour lu : mercredi 4 mars 1474 (2026-03-04). Produits 3 000,00 − charges 2 000,00 = variation 1 000,00.
*/
const DAYS = { fr: ['Mercredi 4 Mars 1474', 'Jeudi 5 Mars 1474', 'Vendredi 6 Mars 1474'], en: ['Wednesday 4 March 1474', 'Thursday 5 March 1474', 'Friday 6 March 1474'] }
const WORDS = {
  fr: { header: 'Statistiques financières', from: 'du', to: 'au', products: 'Produits', expenses: 'Charges', fluctuations: 'Variation des comptes financiers', treasury: 'Trésorerie', money: 'écus', events: 'Derniers événements' },
  en: { header: 'Financial statistics', from: 'From', to: 'to', products: 'Products', expenses: 'Expenses', fluctuations: 'Fluctuations in financial accounts', treasury: 'Treasury', money: 'pounds', events: 'Recent events' },
}
const CLASS_NUMBER = { products: '7', expenses: '6', fluctuations: '5' }
const ACCOUNTS = {
  fr: {
    products: [['701', 'Vente de blé', 234560], ['702', 'Taxe des quais', 65440]],
    expenses: [['611', 'Entretien des digues', 120025], ['645', 'Soldes de la garde', 79975]],
    fluctuations: [['51', 'Coffre ducal', 70000], ['52', 'Compte du port', 30000]],
  },
  en: {
    products: [['701', 'Wheat sales', 234560], ['702', 'Quay duties', 65440]],
    expenses: [['611', 'Dike upkeep', 120025], ['645', 'Guard wages', 79975]],
    fluctuations: [['51', 'Ducal chest', 70000], ['52', 'Harbour account', 30000]],
  },
}
const EVENTS = {
  fr: ['Derniers événements', 'Taxes', '', '2026-03-04 09:00 Le hameau de Val-Imaginé a payé 40 écus.', 'Marché', '', '2026-03-04 10:30 Une négociante fictive a acheté deux balles.'],
  en: ['Recent events', 'Taxes', '', '2026-03-04 09:00 The hamlet of Val-Imaginé paid 40 écus.', 'Market', '', '2026-03-04 10:30 A fictitious dealer bought two bales.'],
}

// Un montant en centimes écrit comme le jeu : « 2 345,60 » (français) ou « 2,345.60 » (anglais). Une chaîne passe telle quelle.
function show(value, lang) {
  if (typeof value === 'string') return value
  const abs = Math.abs(value)
  const whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'fr' ? ' ' : ',')
  return `${value < 0 ? '-' : ''}${whole}${lang === 'fr' ? ',' : '.'}${String(abs % 100).padStart(2, '0')}`
}

function sheet({ lang = 'fr', days = [DAYS[lang][0], DAYS[lang][0]], accounts = ACCOUNTS[lang], totals = {}, treasury = 876543, events = EVENTS[lang], synthesis = true, header = true } = {}) {
  const w = WORDS[lang]
  const row = (...cols) => cols.join(lang === 'fr' ? '\t' : '    ')
  const out = []
  if (header) out.push(w.header, w.from, days[0], w.to, days[1])
  out.push('', `${w.treasury} : ${show(treasury, lang)} ${w.money}`, '')
  for (const name of SECTIONS) {
    out.push(w[name])
    if (synthesis) out.push(row('Synthèse', show(100000, lang), '50 %'), row('Autres', show(50000, lang), '25 %'))
    for (const [number, label, cents] of accounts[name]) out.push(row(number, label, show(cents, lang)))
    const sum = accounts[name].reduce((total, [, , cents]) => total + (typeof cents === 'number' ? cents : 0), 0)
    out.push(row(CLASS_NUMBER[name], 'TOTAL', show(totals[name] ?? sum, lang)), '')
  }
  out.push(...events)
  return out.join('\n')
}

describe('Règle 1 — un seul jour', () => {
  it('un jour, un en-tête : lu (le témoin des cas refusés)', () => {
    expect(parseFinanceReport(sheet())).toMatchObject({ status: 'ok', day: '2026-03-04', from: '2026-03-04', to: '2026-03-04' })
    expect(parseFinanceReport(sheet({ lang: 'en' }))).toMatchObject({ status: 'ok', day: '2026-03-04' })
  })

  it.each(['fr', 'en'])('%s : une période de plusieurs jours n\'est pas lue ; la période est dite, sans bilan', lang => {
    const result = parseFinanceReport(sheet({ lang, days: [DAYS[lang][0], DAYS[lang][2]] }))
    expect(result).toEqual({ status: 'several_days', from: '2026-03-04', to: '2026-03-06' })
  })

  it('deux jours consécutifs : déjà trop', () => {
    expect(parseFinanceReport(sheet({ days: [DAYS.fr[0], DAYS.fr[1]] }))).toEqual({ status: 'several_days', from: '2026-03-04', to: '2026-03-05' })
  })

  it('plusieurs en-têtes : refusé, du premier jour du premier au dernier jour du dernier', () => {
    const two = `${sheet()}\n${sheet({ days: [DAYS.fr[2], DAYS.fr[2]] })}`
    expect(parseFinanceReport(two)).toEqual({ status: 'several_days', from: '2026-03-04', to: '2026-03-06' })
  })

  it('deux en-têtes du même jour : refusé aussi', () => {
    expect(parseFinanceReport(`${sheet()}\n${sheet()}`)).toMatchObject({ status: 'several_days', from: '2026-03-04', to: '2026-03-04' })
  })

  it('un en-tête français et un en-tête anglais : refusé', () => {
    expect(parseFinanceReport(`${sheet()}\n${sheet({ lang: 'en' })}`).status).toBe('several_days')
  })

  it('un texte sans en-tête n\'est pas reconnu, même avec des comptes et des totaux', () => {
    expect(parseFinanceReport(sheet({ header: false }))).toEqual({ status: 'not_recognised' })
    expect(parseFinanceReport(sheet({ lang: 'en', header: false }))).toEqual({ status: 'not_recognised' })
    expect(parseFinanceReport('Bonjour, voici mes notes de la semaine.')).toEqual({ status: 'not_recognised' })
  })
})

describe('Règle 2 — montants en centimes entiers', () => {
  it.each([
    ['1 234,56', 123456], ['1,234.56', 123456], ['-350,50', -35050], ['+500,00', 50000],
    ['1.234,56', 123456], ['1 234 567,89', 123456789], ['1,234,567.8', 123456780],
    ['12,5', 1250], ['0,05', 5], ['0,29', 29], ['1,15', 115], ['4,35', 435], ['19,99', 1999],
    ['1,234', 123400], ['1.234', 123400], ['1,234,567', 123456700], ['7', 700],
    ['1\u202f234,56', 123456], ['1\u00a0234,56', 123456],
  ])('« %s » donne %s centimes', (raw, cents) => {
    expect(toCents(raw)).toBe(cents)
  })

  it('le séparateur suivi d\'un ou deux chiffres en fin de nombre est la virgule ; suivi de trois, il groupe', () => {
    expect(toCents('5,5')).toBe(550)
    expect(toCents('5,55')).toBe(555)
    expect(toCents('5,555')).toBe(555500)
  })

  it('dans un collage : tous les montants lus sont des entiers, quel que soit le style (français ou anglais)', () => {
    const accounts = {
      products: [['701', 'Vente de blé', '2 345,60'], ['702', 'Taxe des quais', '1,15']],
      expenses: [['611', 'Entretien', '0,29']],
      fluctuations: [['51', 'Coffre', '-350,50'], ['52', 'Port', '+500,00']],
    }
    const report = parseFinanceReport(sheet({ accounts, totals: { products: '2 346,75', expenses: '0,29', fluctuations: '149,50' } }))
    expect(report.sections.products.accounts.map(a => a.cents)).toEqual([234560, 115])
    expect(report.sections.fluctuations.accounts.map(a => a.cents)).toEqual([-35050, 50000])
    expect(report.sections.products.total).toBe(234675)
    const english = parseFinanceReport(sheet({
      lang: 'en',
      accounts: { ...accounts, products: [['701', 'Wheat sales', '1,234.56'], ['702', 'Quay duties', '0.05']] },
      totals: { products: '1,234.61', expenses: '0.29', fluctuations: '149.50' },
      treasury: '12,345.67',
    }))
    expect(english.sections.products.accounts.map(a => a.cents)).toEqual([123456, 5])
    expect(english.treasury).toBe(1234567)
    for (const r of [report, english]) {
      for (const name of SECTIONS) {
        for (const a of r.sections[name].accounts) expect(Number.isInteger(a.cents)).toBe(true)
        expect(Number.isInteger(r.sections[name].total)).toBe(true)
      }
      expect(Number.isInteger(r.treasury)).toBe(true)
    }
  })
})

describe('Règle 3 — sections et totaux', () => {
  it('seuls les comptes numérotés comptent ; la ligne TOTAL à un chiffre est le total, pas un compte', () => {
    const report = parseFinanceReport(sheet())
    expect(report.sections.products.accounts.map(a => a.label)).toEqual(['Vente de blé', 'Taxe des quais'])
    expect(report.sections.expenses.accounts.map(a => a.number)).toEqual(['611', '645'])
    expect(report.sections.fluctuations.accounts.map(a => a.number)).toEqual(['51', '52'])
    expect(report.sections.products.total).toBe(300000)
    expect(report.sections.expenses.total).toBe(200000)
    expect(report.sections.fluctuations.total).toBe(100000)
    // Sans lignes de synthèse : exactement la même lecture.
    expect(parseFinanceReport(sheet({ synthesis: false })).sections).toEqual(report.sections)
    // En anglais aussi.
    expect(parseFinanceReport(sheet({ lang: 'en' })).sections.products.accounts.map(a => a.number)).toEqual(['701', '702'])
  })

  it.each([
    [0, false], [1, false], [-1, false], [2, true], [-2, true], [50, true],
  ])('écart de %s centime(s) entre la somme des comptes et le total d\'une section : écart signalé = %s', (delta, flagged) => {
    const report = parseFinanceReport(sheet({ totals: { expenses: 200000 + delta } }))
    expect(report.status).toBe('ok')
    expect(sectionMismatches(report)).toEqual(flagged ? ['expenses'] : [])
  })

  it('chaque section est nommée, selon la sienne', () => {
    expect(sectionMismatches(parseFinanceReport(sheet({ totals: { products: 300002 } })))).toEqual(['products'])
    expect(sectionMismatches(parseFinanceReport(sheet({ totals: { fluctuations: 99998 } })))).toEqual(['fluctuations'])
    expect(sectionMismatches(parseFinanceReport(sheet({ totals: { products: 300002, expenses: 199998 } })))).toEqual(['products', 'expenses'])
  })

  it.each([
    [0, false], [1, false], [-1, false], [2, true], [-2, true],
  ])('produits − charges et variation écartés de %s centime(s) : alerte = %s ; le bilan reste lu et sans écart de section', (delta, alert) => {
    const accounts = { ...ACCOUNTS.fr, fluctuations: [['51', 'Coffre ducal', 70000 + delta], ['52', 'Compte du port', 30000]] }
    const report = parseFinanceReport(sheet({ accounts }))
    expect(report.status).toBe('ok')
    expect(sectionMismatches(report)).toEqual([])
    expect(dayResult(report)).toBe(100000)
    expect(resultMismatch(report)).toBe(alert)
  })
})

describe('Règle 4 — ce que le lecteur prépare pour le serveur', () => {
  const report = parseFinanceReport(sheet())

  it('l\'analyse seule : jamais le texte collé, jamais les derniers événements ni leurs lignes', () => {
    expect(report.events).toHaveLength(2) // le lecteur les a bien lus : le témoin
    const body = toRegisterReport(report, null)
    expect(Object.keys(body).sort()).toEqual(['lang', 'livestock', 'parser', 'sections', 'treasury'])
    const json = JSON.stringify(body)
    for (const leaked of ['Val-Imaginé', 'négociante', 'Taxes', 'Marché', 'Derniers', 'Statistiques', 'Synthèse', 'TOTAL']) expect(json).not.toContain(leaked)
    expect(Object.keys(body.sections.products.accounts[0]).sort()).toEqual(['cents', 'label', 'number'])
    expect(body.sections.products.accounts[0]).toEqual({ number: '701', label: 'Vente de blé', cents: 234560 })
  })

  it('le cheptel : envoyé s\'il a été reconnu, sinon null', () => {
    expect(toRegisterReport(report, { cow: 4, pig: 2 }).livestock).toEqual({ cow: 4, pig: 2 })
    expect(toRegisterReport(report, null).livestock).toBeNull()
    expect(toRegisterReport(report, undefined).livestock).toBeNull()
  })
})

describe('Règle 7 — la veille', () => {
  const small = {
    products: [['701', 'Vente de blé', 60000], ['702', 'Taxe des quais', 25000]],
    expenses: [['611', 'Entretien des digues', 30000], ['645', 'Soldes de la garde', 15000]],
    fluctuations: [['51', 'Coffre ducal', 50000], ['52', 'Compte du port', -10000]],
  }
  const report = parseFinanceReport(sheet({ accounts: small }))
  const account = (number, label, cents) => ({ number, label, cents })
  const previous = {
    lang: 'fr',
    sections: {
      products: { accounts: [account('701', 'Vente de blé', 50000), account('703', 'Péages anciens', 10000)], total: 60000 },
      expenses: { accounts: [account('611', 'Entretien des digues', 30000)], total: 30000 },
      fluctuations: { accounts: [account('51', 'Coffre ducal', 35000)], total: 35000 },
    },
    treasury: 800000,
    livestock: null,
  }

  it('sans veille inscrite : rien à comparer', () => {
    expect(compareWithPrevious(report, null)).toBeNull()
    expect(compareWithPrevious(report, undefined)).toBeNull()
  })

  it('chaque compte du jour montre la veille et l\'écart ; compte nouveau : veille à 0 ; compte de la veille seulement : paraît, à 0 pour le jour', () => {
    const { sections } = compareWithPrevious(report, previous)
    const row = (section, number) => sections[section].rows.find(r => r.number === number)
    expect(row('products', '701')).toEqual({ number: '701', label: 'Vente de blé', cents: 60000, previous: 50000, difference: 10000 })
    expect(row('products', '702')).toEqual({ number: '702', label: 'Taxe des quais', cents: 25000, previous: 0, difference: 25000 })
    expect(row('products', '703')).toEqual({ number: '703', label: 'Péages anciens', cents: 0, previous: 10000, difference: -10000 })
    expect(sections.products.rows).toHaveLength(3)
    expect(row('expenses', '611')).toMatchObject({ cents: 30000, previous: 30000, difference: 0 })
    expect(row('expenses', '645')).toMatchObject({ cents: 15000, previous: 0, difference: 15000 })
    expect(row('fluctuations', '51')).toMatchObject({ cents: 50000, previous: 35000, difference: 15000 })
    expect(row('fluctuations', '52')).toMatchObject({ cents: -10000, previous: 0, difference: -10000 })
    expect(sections.products.total).toEqual({ cents: 85000, previous: 60000, difference: 25000 })
  })

  it('le résultat de la veille est produits − charges de la veille (pas sa variation), avec son écart avec le jour', () => {
    const { result } = compareWithPrevious(report, previous)
    expect(result).toEqual({ cents: 40000, previous: 30000, difference: 10000 })
    expect(result.previous).not.toBe(previous.sections.fluctuations.total)
  })

  it('un jour sans aucun compte en commun : tout vient de la veille seule, ou du jour seul', () => {
    const other = { ...previous, sections: { ...previous.sections, products: { accounts: [account('799', 'Autre', 7000)], total: 7000 } } }
    const rows = compareWithPrevious(report, other).sections.products.rows
    expect(rows.map(r => [r.number, r.cents, r.previous])).toEqual([['701', 60000, 0], ['702', 25000, 0], ['799', 0, 7000]])
  })
})

describe('Règle 8 — l\'export « Confier au scribe »', () => {
  // Le message sans les collages repliés, qui répètent le texte d'origine dans sa langue.
  const message = bb => bb.split('[spoiler]')[0]
  const frText = sheet()
  const enText = sheet({ lang: 'en' })
  const exportOf = (text, lang, extra = {}) => financeToBBcode(parseFinanceReport(text), { t: translator(lang), locale: lang, sources: [text], ...extra })

  it('interface française, collage anglais : l\'export est en français, les intitulés restent en anglais', () => {
    const body = message(exportOf(enText, 'fr'))
    expect(body).toContain('[b]Bilan financier du mercredi 4 mars 1474[/b]')
    expect(body).toContain('Résultat du jour : 1\u202f000,00 écus')
    expect(body).toContain('Trésorerie : 8\u202f765,43 écus')
    expect(body).toContain('[b]Charges[/b]')
    expect(body).toContain('701 Wheat sales : 2\u202f345,60')
    expect(body).toContain('Total : 3\u202f000,00')
    expect(body).not.toContain('Financial report')
    expect(body).not.toContain("Day's result")
    expect(body).not.toContain('[b]Expenses[/b]')
  })

  it('interface anglaise, collage français : l\'export est en anglais, les intitulés restent en français', () => {
    const body = message(exportOf(frText, 'en'))
    expect(body).toContain('[b]Financial report for Wednesday 4 March 1474[/b]')
    expect(body).toContain("Day's result: 1,000.00 écus")
    expect(body).toContain('Treasury: 8,765.43 écus')
    expect(body).toContain('[b]Expenses[/b]')
    expect(body).toContain('701 Vente de blé: 2,345.60')
    expect(body).toContain('Total: 3,000.00')
    expect(body).not.toContain('Bilan financier')
    expect(body).not.toContain('Résultat du jour')
    expect(body).not.toContain('[b]Charges[/b]')
  })

  it('les derniers événements sont tels que collés', () => {
    const body = message(exportOf(frText, 'fr'))
    expect(body).toContain('[b]Derniers événements[/b]')
    expect(body).toContain('[i]Taxes[/i]\n2026-03-04 09:00 Le hameau de Val-Imaginé a payé 40 écus.')
    expect(body).toContain('[i]Marché[/i]\n2026-03-04 10:30 Une négociante fictive a acheté deux balles.')
    expect(message(exportOf(enText, 'fr'))).toContain('2026-03-04 09:00 The hamlet of Val-Imaginé paid 40 écus.')
  })

  const previous = {
    lang: 'fr',
    sections: {
      products: { accounts: [{ number: '701', label: 'Vente de blé', cents: 200000 }], total: 200000 },
      expenses: { accounts: [{ number: '611', label: 'Entretien des digues', cents: 150000 }], total: 150000 },
      fluctuations: { accounts: [{ number: '51', label: 'Coffre ducal', cents: 50000 }], total: 50000 },
    },
    treasury: 800000,
    livestock: null,
  }
  const births = { rows: [{ label: 'Vache × 2', cost: '30 écus' }], total: '30 écus' }

  it('sans veille ni naissances montrées : ni l\'une ni les autres', () => {
    const body = message(exportOf(frText, 'fr'))
    expect(body).not.toMatch(/veille/i)
    expect(body).not.toContain('naissances')
    expect(body).not.toContain('Vache')
    // la page ne les montre pas : un comparatif null, des naissances null
    expect(message(exportOf(frText, 'fr', { comparison: null, births: null }))).toBe(body)
  })

  it('avec la veille et les naissances montrées : elles sont dans l\'export, avec l\'écart', () => {
    const report = parseFinanceReport(frText)
    const body = message(exportOf(frText, 'fr', { comparison: compareWithPrevious(report, previous), births }))
    expect(body).toContain('Veille : 500,00 écus · écart : +500,00 écus')
    expect(body).toContain('701 Vente de blé : 2\u202f345,60 (veille : 2\u202f000,00, écart : +345,60)')
    expect(body).toContain('[b]Les naissances du jour[/b]')
    expect(body).toContain('Vache × 2 : 30 écus')
  })

  it('l\'export est de la mise en forme pure : aucun appel, le texte revient tel quel d\'un appel à l\'autre', () => {
    expect(exportOf(frText, 'fr')).toBe(exportOf(frText, 'fr'))
  })
})
