// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

/*
  Garde-fou — le cookie HTTP d'accès de maintenance dans `/legal/cookies` (lot B des alertes CodeQL, 06/12/2026).
  Règle de Cowork (fil phase-2-controles, réponse 27) : un cookie réservé aux administrateurs se mentionne en section 5, avec un
  renvoi d'une phrase en section 3 ; PAS de carte complète. Tout cookie qu'un visiteur ou un joueur peut recevoir a sa carte en
  section 3. Texte minimal : ni l'adresse de la route, ni la manière d'obtenir l'accès.

  Lecture par fs : un import de fr.json est précompilé par le plugin vue-i18n et rend undefined.
*/

const localesDir = resolve(dirname(fileURLToPath(import.meta.url)), '../../src/locales')
const cookies = lang => JSON.parse(readFileSync(resolve(localesDir, `${lang}.json`), 'utf-8')).Legal.Cookies
// La section 5 : le paragraphe sur le stockage local, puis celui de l'exception (deux paragraphes dans la page).
const section5 = lang => `${cookies(lang).Section5.Content} ${cookies(lang).Section5.Exception}`

describe('Politique cookies — cookie de maintenance', () => {
  it.each(['fr', 'en'])('%s : aucune carte pour un cookie que seul un administrateur reçoit', (lang) => {
    const cards = Object.keys(cookies(lang).Section3).filter(key => key !== 'Title' && key !== 'Intro')

    expect(cards).toEqual(['Preferences', 'Tokens'])
  })

  it.each(['fr', 'en'])('%s : la section 3 renvoie à la section 5', (lang) => {
    expect(cookies(lang).Section3.Intro).toMatch(/section 5/)
  })

  it.each(['fr', 'en'])('%s : la section 5 cite l\'exception, sa nature, sa durée et l\'article 129', (lang) => {
    const content = section5(lang)

    expect(content).toMatch(/HttpOnly/)
    expect(content).toMatch(/12/)
    expect(content).toMatch(/129/)
    expect(content).toMatch(/13 (juin|June) 2005/)
  })

  it.each(['fr', 'en'])('%s : la section 5 ne dit plus « aucun cookie » sans l\'exception, et ne révèle ni la route ni la méthode', (lang) => {
    const content = section5(lang)
    // L'exception est un paragraphe à part, jamais perdue.
    expect(cookies(lang).Section5.Exception).toBeTruthy()

    expect(content).not.toMatch(/n'utilise pas de « cookies » au sens HTTP classique\.|does not use "cookies" in the classic HTTP sense\./)
    // Texte minimal : ni l'adresse de la route, ni le nom du cookie, ni le chemin d'accès.
    expect(content).not.toMatch(/maintenance\/bypass|laravel_maintenance|api\/v1/)
  })

  it('FR et EN disent la même chose : mêmes jetons techniques dans les deux langues', () => {
    for (const token of ['HttpOnly', '12', '129']) {
      expect(section5('fr')).toContain(token)
      expect(section5('en')).toContain(token)
    }
  })
})
