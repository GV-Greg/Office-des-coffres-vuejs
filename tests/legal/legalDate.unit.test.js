// @vitest-environment node
import { describe, it, expect, afterEach } from 'vitest'
import { formatLegalDate } from '../../src/modules/legalDate.js'

/*
  Date de mise à jour d'une page légale (14/12/2026) : la même pour tous les visiteurs. Écrite « 2026-12-14 », elle était lue à minuit
  UTC puis affichée dans le fuseau du visiteur : à l'ouest de Greenwich, la page disait le 13.
*/
const initial = process.env.TZ
afterEach(() => {
  if (initial === undefined) delete process.env.TZ
  else process.env.TZ = initial
})

describe('formatLegalDate', () => {
  it.each(['America/Montreal', 'America/Los_Angeles', 'Pacific/Pago_Pago', 'UTC', 'Europe/Paris', 'Pacific/Kiritimati'])('fuseau %s : le jour écrit est le jour affiché', (zone) => {
    process.env.TZ = zone
    expect(formatLegalDate('2026-12-14', 'fr')).toBe('14 décembre 2026')
    expect(formatLegalDate('2026-12-14', 'en')).toBe('14 December 2026')
  })

  it('témoin : dans ce test, le fuseau change bien l\'heure locale (sinon les cas ci-dessus ne prouvent rien)', () => {
    process.env.TZ = 'America/Los_Angeles'
    expect(new Date('2026-12-14T00:00:00Z').getDate()).toBe(13)
  })

  it('un premier du mois ne recule pas au mois précédent', () => {
    process.env.TZ = 'America/Los_Angeles'
    expect(formatLegalDate('2026-09-01', 'fr')).toBe('1 septembre 2026')
  })
})
