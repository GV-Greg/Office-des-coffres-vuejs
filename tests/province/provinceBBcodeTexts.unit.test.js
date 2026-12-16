// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { provinceHistoryToBBcode } from '../../src/modules/provinceBBcode.js'
import { translator } from '../helpers/translator.js'

/*
  Historique des postes d'une province (Greg, 15/12/2026) : le message suit la langue de l'interface ; les titres de poste et les motifs de
  fin viennent du serveur, chacun avec `fr` et `en`, et sont pris dans la langue. Les textes attendus sont recopiés ici, jamais lus dans
  les fichiers de textes du site.
*/
const label = (fr, en) => ({ fr, en })
const HISTORY = {
  province: { id: 10, name: 'Franche-Comté' },
  offices: [
    { key: 'bailli', label: label('Bailli', 'Sheriff'), holders: [
      { pseudo: 'Artifice', started_at: '2026-10-04T10:00:00+00:00', ended_at: null, ongoing: true, end_reason: null, end_reason_label: null },
    ] },
    { key: 'marechaux', label: label('Prévôt des maréchaux', 'Constable'), holders: [
      { pseudo: 'Lucas_', started_at: '2026-09-28T10:00:00+00:00', ended_at: '2026-10-30T10:00:00+00:00', ongoing: false,
        end_reason: 'fin', end_reason_label: label('Fin de mandat.', 'End of term.') },
    ] },
    { key: 'capitaine', label: label('Capitaine', 'Captain'), holders: [] },
  ],
  mayors: [{ city: { id: 100, name: 'Dole' }, holders: [
    { pseudo: 'Céleste', started_at: '2026-04-01T22:00:00+00:00', ended_at: '2026-05-01T22:00:00+00:00', ongoing: false,
      end_reason: 'retranchement', end_reason_label: label('Retranchement.', 'Withdrawal.') },
  ] }],
  cities_without_mandate: ['Gray', 'Vesoul'],
}

const render = lang => provinceHistoryToBBcode(HISTORY, { t: translator(lang), locale: lang })
// Le texte lu sur le forum : balises retirées, une ligne par entrée non vide, signature écartée.
const lines = bb => bb.split('\n\n[img]')[0].replace(/\[\/?(?:[a-z]+(?:=[^\]]*)?|\*)\]/gi, '').split('\n').map(l => l.trim()).filter(Boolean)

describe('historique des postes — le message suit la langue, en entier', () => {
  it('en français, le message est exactement celui du tableau', () => {
    expect(lines(render('fr'))).toEqual([
      'Office des coffres — Historique des postes : Franche-Comté',
      "L'Office n'enregistre que ce que les joueurs déclarent : un poste absent ici n'est pas forcément vacant dans le jeu.",
      'Conseil comtal',
      'Bailli',
      'Artifice : depuis le 04/10/1474 (en cours)',
      'Prévôt des maréchaux',
      'Lucas_ : du 28/09/1474 au 30/10/1474 — Fin de mandat.',
      'Maires',
      'Dole',
      'Céleste : du 02/04/1474 au 02/05/1474 — Retranchement.',
      'Villes sans mandat déclaré : Gray, Vesoul.',
    ])
  })

  it('en anglais, le message est exactement celui du tableau, titres et motifs du serveur dans la langue', () => {
    expect(lines(render('en'))).toEqual([
      'Office des Coffres — History of offices: Franche-Comté',
      'The Office only records what players declare: an office missing here is not necessarily vacant in the game.',
      'County council',
      'Sheriff',
      'Artifice: since 04/10/1474 (ongoing)',
      'Constable',
      'Lucas_: from 28/09/1474 to 30/10/1474 — End of term.',
      'Mayors',
      'Dole',
      'Céleste: from 02/04/1474 to 02/05/1474 — Withdrawal.',
      'Towns without a declared term: Gray, Vesoul.',
    ])
  })

  it('le titre est en gras, l\'avertissement en italique, les rubriques soulignées', () => {
    const en = render('en')
    expect(en).toContain('[b]Office des Coffres — History of offices: Franche-Comté[/b]')
    expect(en).toContain('[i]The Office only records what players declare: an office missing here is not necessarily vacant in the game.[/i]')
    expect(en).toContain('[u]County council[/u]')
    expect(en).toContain('[u]Mayors[/u]')
    expect(en).toContain('[b]Sheriff[/b]')
    const fr = render('fr')
    expect(fr).toContain('[b]Office des coffres — Historique des postes : Franche-Comté[/b]')
    expect(fr).toContain('[u]Conseil comtal[/u]')
    expect(fr).toContain('[u]Maires[/u]')
  })

  it('en anglais, aucun libellé français ne reste, ni titre de poste, ni motif, ni signature', () => {
    const en = render('en')
    for (const word of ['Historique', 'Conseil comtal', 'Maires', 'Bailli', 'Prévôt', 'Fin de mandat', 'Retranchement', 'en cours', 'depuis le', 'Villes sans', "n'enregistre", 'Rédigé']) {
      expect(en, word).not.toContain(word)
    }
    expect(en).toContain('Written with the help of the')
  })

  it('en français, aucun libellé anglais du serveur ne s\'y glisse, et la signature est française', () => {
    const fr = render('fr')
    for (const word of ['Sheriff', 'Constable', 'End of term', 'Withdrawal', 'ongoing', 'since', 'Written with']) {
      expect(fr, word).not.toContain(word)
    }
    expect(fr).toContain("Rédigé avec l'aide de l'")
  })

  it('un titre de poste sans détenteur n\'est pas publié (témoin : les autres le sont)', () => {
    expect(render('en')).not.toContain('Captain')
    expect(render('fr')).not.toContain('Capitaine')
    expect(render('en')).toContain('Constable')
  })

  it('sans ville sans mandat, la phrase disparaît', () => {
    const complete = { ...HISTORY, cities_without_mandate: [] }
    expect(provinceHistoryToBBcode(complete, { t: translator('en'), locale: 'en' })).not.toContain('Towns without')
    expect(provinceHistoryToBBcode(complete, { t: translator('fr'), locale: 'fr' })).not.toContain('Villes sans mandat')
  })
})
