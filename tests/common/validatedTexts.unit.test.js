// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { translator } from '../helpers/translator.js'
import { readLocale } from '../helpers/readLocale.js'

/*
  Textes validés par Greg (15/12/2026) : le hall de chargement, l'aide de la Sécurité (titres de sécurité anglais), l'adresse légale, l'aide
  du bouton « Confier au scribe », la finalité des préférences et la page « Vos données ». Les textes attendus sont recopiés ici, jamais
  lus dans les fichiers de textes du site.
*/
const t = { fr: translator('fr'), en: translator('en') }

const strings = (node, path = '') => {
  if (typeof node === 'string') return [[path, node]]
  if (node && typeof node === 'object') return Object.entries(node).flatMap(([key, value]) => strings(value, path ? `${path}.${key}` : key))
  return []
}

describe('le hall de chargement', () => {
  it('Common.LoadingHall, dans les deux langues', () => {
    expect(t.fr('Common.LoadingHall')).toBe("Vous regagnez le hall de l'Office…")
    expect(t.en('Common.LoadingHall')).toBe('You step back into the hall of the Office…')
  })
})

describe('les titres de sécurité en anglais', () => {
  it('Security.HelpStep4 et SecurityCustoms.Registry.HelpOverview parlent du Constable et du Sergeant', () => {
    expect(t.en('Security.HelpStep4')).toContain('the Constable and the Sergeant')
    expect(t.en('SecurityCustoms.Registry.HelpOverview')).toContain('the Constable and the Sergeant')
  })

  it('aucun texte anglais du site ne contient « Provost »', () => {
    const all = strings(readLocale('en'))
    expect(all.length).toBeGreaterThan(1000) // témoin : on a bien parcouru tous les textes
    expect(all.filter(([, text]) => /provost/i.test(text)).map(([path]) => path)).toEqual([])
  })
})

describe('les coordonnées légales', () => {
  it('l\'adresse anglaise se termine par « (Belgium) »', () => {
    expect(t.en('Legal.Common.Contact.Address').endsWith('(Belgium)')).toBe(true)
  })
})

describe('Security.HelpStep3 : le relevé est copié, il ne s\'affiche plus (Greg, 16/12/2026)', () => {
  it('dans les deux langues, en entier', () => {
    expect(t.fr('Security.HelpStep3')).toBe('Cliquez sur « Confier au scribe » : le relevé est copié, avec les entrées et les sorties de la ville. Il ne reste qu\'à le coller dans le forum du jeu.')
    expect(t.en('Security.HelpStep3')).toBe('Click "Entrust to the scribe": the report is copied, with the town\'s arrivals and departures. All that remains is to paste it into the game forum.')
  })
})

describe('la liste rouge dans les aides du Registre et de la Table des douanes (Greg, 16/12/2026)', () => {
  it.each([
    ['SecurityCustoms.HelpStep3', 'Un personnage inscrit sur la liste rouge est écrit en gras et en rouge, où qu\'il apparaisse : habitants, visions, groupes, armées.', 'A character on the red list is written in bold red wherever they appear: inhabitants, visions, groups, armies.'],
    ['SecurityCustomsTable.HelpStep1', 'Un bloc par ville : sa plaque dit ce que contient le bilan (habitants, groupes, arrivées, départs) et, en rouge, le nombre de personnages de la liste rouge.', 'One block per town: its plate says what the report contains (inhabitants, groups, arrivals, departures) and, in red, the number of characters on the red list.'],
    ['SecurityCustomsTable.HelpStep3', '« Tout déplier » et « Tout replier » ouvrent ou ferment tous les blocs. Les villes sans bilan sont en bas, grisées.', '"Expand all" and "Collapse all" open or close every block. Towns without a report are at the bottom, greyed.'],
  ])('%s, en entier, dans les deux langues', (key, frText, enText) => {
    expect(t.fr(key)).toBe(frText)
    expect(t.en(key)).toBe(enText)
  })

  it('« groupe à surveiller » n\'existe plus nulle part', () => {
    for (const lang of ['fr', 'en']) {
      const all = strings(readLocale(lang))
      expect(all.length).toBeGreaterThan(1000)
      expect(all.filter(([, text]) => /groupes? à surveiller|groups? to watch/i.test(text))).toEqual([])
    }
  })
})

describe('Security.HelpStep6 : « Confier au scribe »', () => {
  it('en français, en entier', () => {
    expect(t.fr('Security.HelpStep6')).toBe(
      '« Confier au scribe » copie le message pour le forum du jeu ; il n\'inscrit rien au registre. Si vous avez accepté les cookies de préférences, vos collages restent dans votre navigateur pour votre prochaine visite (les visions, pour le jour du jeu même seulement). Le message emporte, replié, tout ce que vous avez collé, habitants et détail des groupes compris, pour qu\'il puisse être repris.',
    )
  })

  it('en anglais, en entier', () => {
    expect(t.en('Security.HelpStep6')).toBe(
      '"Entrust to the scribe" copies the message for the game forum; it records nothing in the register. If you have accepted preference cookies, your pastes stay in your browser for your next visit (visions, for the same game day only). The message carries, folded away, everything you pasted, villagers and group details included, so that it can be reused.',
    )
  })
})

describe('la finalité des préférences (politique des cookies)', () => {
  const FR = "mémoriser vos choix d'interface (thème sombre/clair, langue française/anglaise), votre personnage par défaut et vos dernières saisies : avec ou sans compte, dans le Relevé de guet et le Bilan des mines ; sans compte seulement, dans le Bilan des stocks et l'Animation (Décode le code, Grille des lots)."
  const EN = 'remember your interface choices (dark/light theme, French/English language), your default character, and your last inputs: with or without an account, in the Watch Report and the Mines Report; only without an account, in the Stock Report and the Animation tools (Crack the Code, Prize Grid).'

  it('Legal.Cookies.Section3.Preferences.Purpose, en entier, dans les deux langues', () => {
    expect(t.fr('Legal.Cookies.Section3.Preferences.Purpose')).toBe(FR)
    expect(t.en('Legal.Cookies.Section3.Preferences.Purpose')).toBe(EN)
  })

  it('c\'est le seul texte qui commence ainsi, dans chaque langue (la finalité n\'est pas ailleurs, périmée)', () => {
    const frStarts = strings(readLocale('fr')).filter(([, text]) => text.startsWith('mémoriser vos choix d\'interface'))
    const enStarts = strings(readLocale('en')).filter(([, text]) => text.startsWith('remember your interface choices'))
    expect(frStarts.map(([path]) => path)).toEqual(['Legal.Cookies.Section3.Preferences.Purpose'])
    expect(enStarts.map(([path]) => path)).toEqual(['Legal.Cookies.Section3.Preferences.Purpose'])
  })
})

describe('la page « Vos données », outil Relevé de guet', () => {
  it('le texte dit que les visions ne sont reproposées que le jour du jeu où elles ont été collées', () => {
    expect(t.fr('Legal.Data.Watch.Stored')).toContain(
      'Les visions font exception : elles ne vous sont reproposées que le jour du jeu où vous les avez collées, et sont effacées de votre navigateur si vous revenez un autre jour.',
    )
    expect(t.en('Legal.Data.Watch.Stored')).toContain(
      'Visions are an exception: they are only offered again on the game day you pasted them, and are erased from your browser if you come back on another day.',
    )
  })
})
