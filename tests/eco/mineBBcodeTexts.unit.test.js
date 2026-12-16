// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { bilanToBBcode } from '../../src/modules/mineBBcode.js'
import { translator } from '../helpers/translator.js'

/*
  Bilan hebdomadaire des mines (Greg, 15/12/2026) : en anglais, « Node 228 » et des nombres à l'anglaise (1,234.5) ; en français,
  « Noeud 228 » et « 1 234,5 », l'espace des milliers étant une espace insécable étroite (U+202F).
*/
const bilan = {
  rate: 0.5,
  net: 1234.5,
  total: { valeur: 1234.5, salaire: 617.25, entretien: 100, heures: 1234.5, pierre: 3, fer: 2 },
  lines: [
    { number: 2, noeud: '228', label: 'Mine de fer', resource: 'FER', production: 1234.5, valeur: 1234.5, salaire: 617.25, heures: 1234.5, entretien: 100, pierre: 3, fer: 2, solde: 1234.5 },
  ],
}
const render = lang => bilanToBBcode(bilan, { title: 'Bilan', week: 'Semaine', t: translator(lang), locale: lang })

const NNBSP = ' '

describe('bilan hebdomadaire des mines — le nœud et les nombres suivent la langue', () => {
  it('en anglais : « Node 228 » et « 1,234.5 »', () => {
    const en = render('en')
    expect(en).toContain('(#2 - Node 228)')
    expect(en).not.toContain('Noeud')
    expect(en).toContain('1,234.5')
    expect(en).toContain('617.25')
    expect(en).not.toContain(`1${NNBSP}234,5`)
    expect(en).not.toContain('1 234,5')
    expect(en).toContain('Written with the help of the')
    expect(en).not.toContain("Rédigé avec l'aide")
  })

  it('en français : « Noeud 228 » et « 1 234,5 » avec une espace insécable étroite', () => {
    const fr = render('fr')
    expect(fr).toContain('(#2 - Noeud 228)')
    expect(fr).not.toContain('Node 228')
    expect(fr).toContain(`1${NNBSP}234,5`)
    expect(fr).toContain('617,25')
    expect(fr).not.toContain('1,234.5')
    expect(fr).not.toContain('1 234,5') // l'espace ordinaire ne convient pas
    expect(fr).toContain("Rédigé avec l'aide de l'")
  })

  it('le séparateur des milliers français n\'est ni l\'espace ordinaire ni l\'espace insécable large', () => {
    const fr = render('fr')
    expect(fr).not.toContain('1 234,5')
    expect(fr).not.toContain('1 234,5')
    expect(fr.match(new RegExp(`1${NNBSP}234,5`, 'g')).length).toBeGreaterThan(1)
  })

  it('un bilan sans nœud ne dit pas « Node » ni « Noeud » (témoin)', () => {
    const noNode = { ...bilan, lines: [{ ...bilan.lines[0], noeud: null }] }
    const en = bilanToBBcode(noNode, { title: 'Bilan', week: 'Semaine', t: translator('en'), locale: 'en' })
    expect(en).toContain('(#2)')
    expect(en).not.toContain('Node')
  })
})
