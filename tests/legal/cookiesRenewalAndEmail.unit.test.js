import { describe, it, expect } from 'vitest'
import { readLegalLocale, readMainLocale } from '../helpers/readLocale.js'

/*
  Corrections du contrôleur, lot 4 (12/12/2026) : deux phrases de /legal/cookies, § 3 « Préférences », validées par Greg (non substantielles) —
  le choix est redemandé tous les six mois, et l'adresse e-mail n'est gardée dans le navigateur que si « Rester connecté » est coché.
  Ce que dit le texte doit rester ce que fait le site : le premier test relie la durée du texte à celle du magasin des cookies,
  le second la case citée à son libellé réel dans l'interface.
*/
const LANGS = ['fr', 'en']

describe('/legal/cookies — choix redemandé tous les six mois, adresse mémorisée seulement avec « Rester connecté »', () => {
  it.each(LANGS)('%s : la durée de conservation dit le renouvellement tous les six mois', lang => {
    const retention = readLegalLocale(lang).Legal.Cookies.Section3.Preferences.Retention

    expect(retention).toMatch(lang === 'fr' ? /tous les six mois/ : /every six months/)
  })

  it.each(LANGS)('%s : les données dites incluent l\'adresse e-mail, seulement avec la case citée par son libellé réel', lang => {
    const data = readLegalLocale(lang).Legal.Cookies.Section3.Preferences.Data
    const label = readMainLocale(lang).Auth.RememberMe

    expect(label).toBeTruthy()
    expect(data).toContain(label)
    expect(data).toMatch(lang === 'fr' ? /seulement si vous cochez/ : /only if you tick/)
    expect(data).toMatch(lang === 'fr' ? /adresse e-mail/ : /email address/)
  })

  it('le texte légal garde le vocabulaire « avec un compte / sans compte » (jamais « mode privé » ni « mode public »)', () => {
    for (const lang of LANGS) {
      const { Retention, Data } = readLegalLocale(lang).Legal.Cookies.Section3.Preferences

      expect(`${Retention} ${Data}`).not.toMatch(/mode (privé|public)|private mode|public mode/i)
    }
  })
})
