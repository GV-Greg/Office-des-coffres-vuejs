import { describe, it, expect } from 'vitest'
import { readLegalLocale, readSecurityLocale } from '../helpers/readLocale.js'

/*
  Textes validés le 14/12/2026 (lot 2 : politique, bandeau et fenêtre du Relevé de guet).
  Comparaison au mot près, en français ET en anglais.
*/
const LANGS = ['fr', 'en']

const HOLDERS_CONTAINS = {
  fr: 'seuls le prévôt et le connétable corrigent le bilan d\'un autre, ou saisissent ou corrigent celui de la veille, jamais plus loin',
  en: 'only the Constable and the Sergeant correct someone else\'s report, or enter or correct the previous day\'s, never further back',
}
const HOLDERS_ABSENT = {
  fr: 'saisissent un jour passé',
  en: 'enter a past day',
}

const NOTICE = {
  fr: {
    visions: 'Ses visions en seront retirées : leur case n\'a rien à inscrire.',
    armies_groups: 'Ses armées et groupes en seront retirés : leur case n\'a rien à inscrire.',
    both: 'Ses visions, ses armées et groupes en seront retirés : leurs cases n\'ont rien à inscrire.',
  },
  en: {
    visions: 'Its visions will be removed: their box has nothing to enter.',
    armies_groups: 'Its armies and groups will be removed: their box has nothing to enter.',
    both: 'Its visions and its armies and groups will be removed: their boxes have nothing to enter.',
  },
}

const TITLE = { fr: 'Retirer une partie du relevé ?', en: 'Remove part of the report?' }

const TEXT = {
  fr: {
    visions: 'Le relevé du {date} pour {city} contient des visions. En l\'inscrivant ainsi, elles en seront retirées. L\'ancienne version reste archivée.',
    armies_groups: 'Le relevé du {date} pour {city} contient des armées et groupes. En l\'inscrivant ainsi, ils en seront retirés. L\'ancienne version reste archivée.',
    both: 'Le relevé du {date} pour {city} contient des visions, des armées et groupes. En l\'inscrivant ainsi, ils en seront retirés. L\'ancienne version reste archivée.',
  },
  en: {
    visions: 'The report for {date} for {city} contains visions. Entering it this way will remove them. The previous version stays archived.',
    armies_groups: 'The report for {date} for {city} contains armies and groups. Entering it this way will remove them. The previous version stays archived.',
    both: 'The report for {date} for {city} contains visions and armies and groups. Entering it this way will remove them. The previous version stays archived.',
  },
}

const CONFIRM = { fr: 'Inscrire et retirer', en: 'Enter and remove' }

describe.each(LANGS)('textes du lot 2 (%s)', (lang) => {
  const holders = () => readLegalLocale(lang).Legal.Privacy.Section6.SecurityHolders
  const removal = () => readSecurityLocale(lang).SecurityWatch.Removal

  it('politique : SecurityHolders contient la nouvelle formule des corrections', () => {
    expect(holders()).toContain(HOLDERS_CONTAINS[lang])
  })

  it('politique : SecurityHolders ne contient plus l\'ancienne formule', () => {
    expect(typeof holders()).toBe('string')
    expect(holders()).not.toContain(HOLDERS_ABSENT[lang])
  })

  it.each(['visions', 'armies_groups', 'both'])('bandeau : Notice.%s est exactement le texte validé', (key) => {
    expect(removal().Notice[key]).toBe(NOTICE[lang][key])
  })

  it('fenêtre : Title est exactement le texte validé', () => {
    expect(removal().Title).toBe(TITLE[lang])
  })

  it.each(['visions', 'armies_groups', 'both'])('fenêtre : Text.%s est exactement le texte validé', (key) => {
    expect(removal().Text[key]).toBe(TEXT[lang][key])
  })

  it('fenêtre : Confirm est exactement le texte validé', () => {
    expect(removal().Confirm).toBe(CONFIRM[lang])
  })
})
