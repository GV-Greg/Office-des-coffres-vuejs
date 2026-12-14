import { describe, it, expect, afterEach } from 'vitest'
import { formatLegalDate } from '../../src/modules/legalDate.js'

// La date d'une page légale est un JOUR : elle ne dépend pas du fuseau de la machine du visiteur.
const initialTz = process.env.TZ
afterEach(() => {
  if (initialTz === undefined) delete process.env.TZ
  else process.env.TZ = initialTz
})

// Témoin : sans lui, un changement de fuseau sans effet ferait passer le test pour de mauvaises raisons.
// Minuit UTC du 14 décembre se lit le 13 à l'ouest de Greenwich : c'est le piège que la fonction doit éviter.
const localDayOfMidnightUtc = () => new Date('2026-12-14T00:00:00Z').getDate()

describe('formatLegalDate : indépendante du fuseau', () => {
  it.each([
    ['America/Los_Angeles', 13],
    ['Pacific/Honolulu', 13],
    ['UTC', 14],
    ['Asia/Tokyo', 14],
  ])('14 décembre 2026 en %s', (zone, localDay) => {
    process.env.TZ = zone
    expect(localDayOfMidnightUtc()).toBe(localDay) // le fuseau a bien changé pour ce test

    expect(formatLegalDate('2026-12-14', 'fr')).toBe('14 décembre 2026')
    expect(formatLegalDate('2026-12-14', 'en')).toBe('14 December 2026')
  })

  it('une autre date, à l\'ouest de Greenwich : le premier janvier ne recule pas sur l\'année précédente', () => {
    process.env.TZ = 'America/Los_Angeles'
    expect(new Date('2027-01-01T00:00:00Z').getFullYear()).toBe(2026) // témoin

    expect(formatLegalDate('2027-01-01', 'fr')).toBe('1 janvier 2027')
    expect(formatLegalDate('2027-01-01', 'en')).toBe('1 January 2027')
  })
})
