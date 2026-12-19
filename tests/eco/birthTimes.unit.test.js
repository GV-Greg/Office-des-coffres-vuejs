// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { createI18n } from 'vue-i18n'
import { MAX_TIMES, TIMES } from '../../src/modules/birthCosts'
import { birthTotals, birthLabel, birthValue, summarizeBirths } from '../../src/modules/livestock'
import { readLocale } from '../helpers/readLocale'

/* Le multiplicateur du Livre des naissances : quantity, taken et wasted valent pour UNE opération, `times` dit combien de fois. Exemples inventés. */
const SETS = [{ effective_from: '2026-11-01', prices: { maize: 3, wheat: 10, marjoram: null, elderberry: null } }]
const birth = (species, ingredient, quantity, taken, wasted, times, extra = {}) => {
  const row = { born_on: '2026-11-20', species, ingredient, quantity, taken, wasted, ...extra }
  if (times !== undefined) row.times = times
  return row
}
const translator = locale => createI18n({ legacy: false, locale, messages: { fr: readLocale('fr'), en: readLocale('en') } }).global.t

describe('le multiplicateur : bornes', () => {
  it('va de × 1 à × 10', () => {
    expect(MAX_TIMES).toBe(10)
    expect(TIMES).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  })
})

describe('birthTotals', () => {
  it('4 vaches au maïs, 45 sacs, × 3 : 12 naissances, 135 sacs, rien de perdu', () => {
    expect(birthTotals(birth('cow', 'maize', 4, 45, 0, 3))).toEqual({ animals: 12, taken: 135, wasted: 0 })
  })

  it('3 chèvres au maïs, 34 sacs, 0,25 perdu, × 4 : 12 naissances, 136 sacs, perte 1', () => {
    expect(birthTotals(birth('goat', 'maize', 3, 34, 0.25, 4))).toEqual({ animals: 12, taken: 136, wasted: 1 })
  })

  it('arrondit la perte au centième', () => {
    // 0,33 × 3 = 0,99 ; 0,1 × 3 = 0,30000000000000004 sans arrondi
    expect(birthTotals(birth('pig', 'maize', 1, 7, 0.1, 3)).wasted).toBe(0.3)
    expect(birthTotals(birth('cow', 'maize', 1, 12, 0.333, 3)).wasted).toBe(1)
    expect(birthTotals(birth('cow', 'maize', 1, 12, 0.337, 3)).wasted).toBe(1.01)
  })

  it('une ancienne ligne sans `times` vaut × 1 ; × 1 explicite donne la même chose', () => {
    const old = birthTotals(birth('cow', 'maize', 4, 45, 0))
    expect(old).toEqual({ animals: 4, taken: 45, wasted: 0 })
    expect(birthTotals(birth('cow', 'maize', 4, 45, 0, 1))).toEqual(old)
    expect(birthTotals(birth('cow', 'maize', 4, 45, 0, 2)).animals).toBe(8) // témoin : `times` compte bien
  })

  it('× 10 : la limite haute', () => {
    expect(birthTotals(birth('sheep', 'wheat', 4, 10, 0.5, 10))).toEqual({ animals: 40, taken: 100, wasted: 5 })
  })
})

describe('birthValue', () => {
  it('le coût est la nourriture prise AU TOTAL × le prix du jour', () => {
    expect(birthValue(birth('cow', 'maize', 4, 45, 0, 3), SETS)).toBe(405) // 135 × 3
    expect(birthValue(birth('cow', 'maize', 4, 45, 0), SETS)).toBe(135) // ancienne ligne : 45 × 3
  })

  it('arrondit au centième', () => {
    const sets = [{ effective_from: '2026-11-01', prices: { maize: 0.333, wheat: null, marjoram: null, elderberry: null } }]
    expect(birthValue(birth('cow', 'maize', 1, 3, 0, 3), sets)).toBe(3) // 9 × 0,333 = 2,997
    expect(birthValue(birth('cow', 'maize', 1, 1, 0, 1), sets)).toBe(0.33)
  })

  it('sans prix ce jour-là : null', () => {
    expect(birthValue(birth('cow', 'maize', 4, 45, 0, 3, { born_on: '2026-10-31' }), SETS)).toBeNull()
    expect(birthValue(birth('bees', 'marjoram', 1, 69, 0, 3), SETS)).toBeNull()
  })
})

describe('summarizeBirths', () => {
  it('compte naissances, nourriture et coût au total, anciennes lignes comprises', () => {
    const summary = summarizeBirths([
      birth('cow', 'maize', 4, 45, 0, 3), // 12 naissances, 135 sacs, 405 écus
      birth('cow', 'maize', 4, 45, 0), // ancienne : 4, 45 sacs, 135 écus
      birth('pig', 'wheat', 3, 5, 0, 2), // 6, 10 sacs, 100 écus
    ], SETS)

    expect(summary.rows.map(r => r.species)).toEqual(['cow', 'pig'])
    expect(summary.rows[0]).toMatchObject({ animals: 16, feeds: { maize: 180 }, cost: 540, unpriced: 0 })
    expect(summary.rows[1]).toMatchObject({ animals: 6, feeds: { wheat: 10 }, cost: 100, unpriced: 0 })
    expect(summary).toMatchObject({ animals: 22, cost: 640, unpriced: 0 })
  })

  it('une ligne multipliée sans prix reste comptée en naissances mais signalée sans prix', () => {
    const summary = summarizeBirths([birth('cow', 'maize', 4, 45, 0, 3, { born_on: '2026-10-01' })], SETS)
    expect(summary).toMatchObject({ animals: 12, cost: 0, unpriced: 1 })
  })
})

describe('birthLabel : le total puis le nom accordé', () => {
  const fr = translator('fr')
  const en = translator('en')

  it('français, lignes multipliées', () => {
    expect(birthLabel(birth('cow', 'maize', 4, 45, 0, 3), fr)).toBe('12 vaches')
    expect(birthLabel(birth('sheep', 'wheat', 1, 3, 0, 3), fr)).toBe('3 moutons')
    expect(birthLabel(birth('goat', 'maize', 1, 12, 0, 1), fr)).toBe('1 chèvre')
    expect(birthLabel(birth('pig', 'wheat', 1, 2, 0, 2), fr)).toBe('2 cochons')
    expect(birthLabel(birth('bees', 'marjoram', 1, 69, 0, 10), fr)).toBe('10 ruches')
    expect(birthLabel(birth('ewe', 'wheat', 2, 5, 0, 2), fr)).toBe('4 brebis')
  })

  it('français, anciennes lignes (sans `times`) accordées elles aussi', () => {
    expect(birthLabel(birth('cow', 'maize', 1, 12, 0), fr)).toBe('1 vache')
    expect(birthLabel(birth('cow', 'maize', 4, 45, 0), fr)).toBe('4 vaches')
    expect(birthLabel(birth('bees', 'marjoram', 1, 69, 0), fr)).toBe('1 ruche')
  })

  it('anglais', () => {
    expect(birthLabel(birth('cow', 'maize', 4, 45, 0, 3), en)).toBe('12 cows')
    expect(birthLabel(birth('cow', 'maize', 1, 12, 0), en)).toBe('1 cow')
    expect(birthLabel(birth('sheep', 'wheat', 1, 3, 0, 3), en)).toBe('3 sheep')
    expect(birthLabel(birth('ewe', 'wheat', 2, 5, 0, 2), en)).toBe('4 ewes')
    expect(birthLabel(birth('bees', 'marjoram', 1, 69, 0), en)).toBe('1 beehive')
    expect(birthLabel(birth('bees', 'marjoram', 1, 69, 0, 10), en)).toBe('10 beehives')
  })

  it('jamais le détail « 4 × 3 »', () => {
    expect(birthLabel(birth('cow', 'maize', 4, 45, 0, 3), fr)).not.toMatch(/×/)
    expect(birthLabel(birth('cow', 'maize', 4, 45, 0, 3), en)).not.toMatch(/×/)
  })
})
