// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { mineDayToBBcode } from '../../src/modules/mineDayBBcode.js'
import { translator } from '../helpers/translator.js'

/*
  Rapport du jour des mines (Greg, 15/12/2026) : le message suit la langue de l'interface, en entier. Les libellés anglais sont ceux de
  l'écran du jeu. Les textes attendus sont recopiés ici, jamais lus dans les fichiers de textes du site.
*/
const tFr = translator('fr')
const tEn = translator('en')
const render = (raw, lang) => mineDayToBBcode(raw, { t: lang === 'en' ? tEn : tFr, locale: lang })

// La partie visible du message : le collage, replié en spoiler, et la signature sont écartés.
const visible = bb => bb.split('[spoiler]')[0]
// Le texte lu sur le forum : balises retirées, une ligne par entrée non vide.
const plain = bb => visible(bb).replace(/\[\/?(?:[a-z]+(?:=[^\]]*)?|\*)\]/gi, '').split('\n').map(l => l.trim()).filter(Boolean)

const FR_CONFIG = `Mine 1 : Mine d'or - Noeud 236
Niveau : 10
Rendement : 50.4 écus/22 heures
Créneaux horaires : 130/1100
Seuil de rupture : 20 qtx de pierre et 16 kg de fer

Entretien normal
(6 qtx de pierre et 5 kg de fer)
Entretien et amélioration
(46 qtx de pierre et 35 kg de fer)

Diminuer le niveau de la mine
Fermer la mine
`
const FR_TABLES = `
Mine 1 : Mine d'or - Noeud 236
Nombre d'heures travaillées ces 7 derniers jours
Date\tHeures
1474-11-22\t98
1474-11-23\t112
Production des 7 derniers jours
Date\tRendement
1474-11-22\t300
1474-11-23\t310
Ressources consommées par la mine ces 7 derniers jours
Date\tQx de pierre\tKg de fer
1474-11-23\t18\t14
`
const EN_CONFIG = `Mine 1 : Gold mine - Node 236
Level: 10
Output : 50.4 pounds/22 hours
Time slots : 130/1100
Deterioration threshold: 20 tons of stone and 16 ounces of iron

Normal maintenance
(6 tons of stone and 5 ounces of iron)
Maintenance and improvement
(46 tons of stone and 35 ounces of iron)

Reduce the level of the mine
Close the mine
`
const EN_TABLES = `
Mine 1 : Gold mine - Node 236
Number of hours worked in the past 7 days
The values for each day were measured from midnight to midnight (Paris time).

Date\tHours\t
1474-11-22\t98
1474-11-23\t112

Output of the past seven days
The values for each day were measured from midnight to midnight (Paris time).

Date\tOutput
1474-11-22\t300
1474-11-23\t310

Resources consumed by the mine in the past seven days
The values for each day were measured from midnight to midnight (Paris time).

Date\tTons of stone\tOunces of iron
1474-11-23\t18\t14
`
const FR_PASTE = FR_CONFIG + FR_TABLES
const EN_PASTE = EN_CONFIG + EN_TABLES

const FR_LINES = [
  '- Rapport sur les Mines - Journée du 23 novembre 1474 -',
  "#1 Mine d'or - Noeud 236",
  'Niveau : 10',
  'Rendement : 50.4 écus/22 heures',
  'Créneaux horaires : 130/1100',
  'Seuil de rupture : 20 qtx de pierre et 16 kg de fer',
  'Entretien normal : 6 qtx de pierre et 5 kg de fer',
  'Entretien et amélioration : 46 qtx de pierre et 35 kg de fer',
  "Nombre d'heures travaillées ces 7 derniers jours",
  '1474-11-22 : 98',
  '1474-11-23 : 112',
  'Production des 7 derniers jours',
  '1474-11-22 : 300',
  '1474-11-23 : 310',
  'Ressources consommées par la mine ces 7 derniers jours',
  '1474-11-23 : 18 qtx de pierre, 14 kg de fer',
]
const EN_LINES = [
  '- Mines Report - Day of 23 November 1474 -',
  '#1 Gold mine - Node 236',
  'Level: 10',
  'Output: 50.4 pounds/22 hours',
  'Time slots: 130/1100',
  'Deterioration threshold: 20 tons of stone and 16 ounces of iron',
  'Normal maintenance: 6 tons of stone and 5 ounces of iron',
  'Maintenance and improvement: 46 tons of stone and 35 ounces of iron',
  'Number of hours worked in the past 7 days',
  '1474-11-22: 98',
  '1474-11-23: 112',
  'Output of the past seven days',
  '1474-11-22: 300',
  '1474-11-23: 310',
  'Resources consumed by the mine in the past seven days',
  '1474-11-23: 18 tons of stone, 14 ounces of iron',
]

describe('rapport du jour des mines — le message suit la langue', () => {
  it('en français, le message est exactement celui du tableau (espace avant les deux-points compris)', () => {
    expect(plain(render(FR_PASTE, 'fr'))).toEqual(FR_LINES)
  })

  it('en anglais, chaque libellé est celui de l\'écran du jeu, sans deux-points précédé d\'une espace', () => {
    expect(plain(render(EN_PASTE, 'en'))).toEqual(EN_LINES)
  })

  it('les intertitres et le titre de la mine sont en gras ; le titre du rapport est entre balises', () => {
    const en = visible(render(EN_PASTE, 'en'))
    expect(en).toContain('[b]- Mines Report - Day of 23 November 1474 -[/b]')
    expect(en).toContain('[b][u]#1 Gold mine - Node 236[/u][/b]')
    expect(en).toContain('[b]Number of hours worked in the past 7 days[/b]')
    expect(en).toContain('[b]Output of the past seven days[/b]')
    expect(en).toContain('[b]Resources consumed by the mine in the past seven days[/b]')
    const fr = visible(render(FR_PASTE, 'fr'))
    expect(fr).toContain('[b]- Rapport sur les Mines - Journée du 23 novembre 1474 -[/b]')
    expect(fr).toContain("[b]Nombre d'heures travaillées ces 7 derniers jours[/b]")
  })

  it('en anglais, aucun libellé français ne reste dans le message, signature comprise', () => {
    const bb = render(EN_PASTE, 'en')
    const text = plain(bb).join('\n')
    for (const word of ['Rapport', 'Journée', 'Niveau', 'Rendement', 'Créneaux', 'Seuil', 'Entretien', "Nombre d'heures", 'Production des', 'Ressources', 'Noeud', 'qtx', 'kg de fer', 'Mine d']) {
      expect(text, word).not.toContain(word)
    }
    expect(bb).toContain('Written with the help of the')
    expect(bb).not.toContain("Rédigé avec l'aide")
  })

  it('en français, la signature est française', () => {
    const bb = render(FR_PASTE, 'fr')
    expect(bb).toContain("Rédigé avec l'aide de l'")
    expect(bb).not.toContain('Written with the help of')
  })

  it('un collage français lu en interface anglaise : libellés anglais, valeurs du collage inchangées', () => {
    const lines = plain(render(FR_PASTE, 'en'))
    expect(lines).toContain('- Mines Report - Day of 23 November 1474 -')
    expect(lines).toContain("#1 Mine d'or - Node 236") // le nom de la mine vient du collage
    expect(lines).toContain('Level: 10')
    expect(lines).toContain('Output: 50.4 écus/22 heures')
    expect(lines).toContain('Normal maintenance: 6 qtx de pierre et 5 kg de fer')
    expect(lines).toContain('Number of hours worked in the past 7 days')
    expect(lines).not.toContain('Niveau : 10')
  })

  it('un collage anglais lu en interface française : libellés français, nom de mine du collage', () => {
    const lines = plain(render(EN_PASTE, 'fr'))
    expect(lines).toContain('- Rapport sur les Mines - Journée du 23 novembre 1474 -')
    expect(lines).toContain('#1 Gold mine - Noeud 236')
    expect(lines).toContain('Niveau : 10')
    expect(lines).toContain('1474-11-23 : 112')
  })
})

describe('rapport du jour des mines — dates et unités', () => {
  it('la date du titre est dans la langue, quel que soit le mois', () => {
    const paste = day => FR_CONFIG + `
Mine 1 : Mine d'or - Noeud 236
Nombre d'heures travaillées ces 7 derniers jours
Date\tHeures
${day}\t112
`
    expect(plain(render(paste('1474-01-05'), 'fr'))[0]).toBe('- Rapport sur les Mines - Journée du 5 janvier 1474 -')
    expect(plain(render(paste('1474-01-05'), 'en'))[0]).toBe('- Mines Report - Day of 5 January 1474 -')
    expect(plain(render(paste('1474-08-31'), 'fr'))[0]).toBe('- Rapport sur les Mines - Journée du 31 août 1474 -')
    expect(plain(render(paste('1474-08-31'), 'en'))[0]).toBe('- Mines Report - Day of 31 August 1474 -')
  })

  it('en anglais la consommation se dit « tons of stone » et « ounces of iron », avec les mêmes nombres qu\'en français', () => {
    const fr = plain(render(FR_PASTE, 'fr')).find(l => l.startsWith('1474-11-23 : 18'))
    const en = plain(render(EN_PASTE, 'en')).find(l => l.startsWith('1474-11-23: 18'))
    expect(fr).toBe('1474-11-23 : 18 qtx de pierre, 14 kg de fer')
    expect(en).toBe('1474-11-23: 18 tons of stone, 14 ounces of iron')
    // Aucune conversion : 18 reste 18 et 14 reste 14, même depuis un collage français.
    expect(plain(render(FR_PASTE, 'en'))).toContain('1474-11-23: 18 tons of stone, 14 ounces of iron')
  })

  it('une mine sans consommation relevée garde sa section, dite en anglais', () => {
    const noConsumption = EN_PASTE.replace('Date\tTons of stone\tOunces of iron\n1474-11-23\t18\t14\n', 'Date\tTons of stone\tOunces of iron\n')
    expect(noConsumption).not.toBe(EN_PASTE) // le collage a bien été modifié
    const text = visible(render(noConsumption, 'en'))
    expect(text).toContain('[b]Resources consumed by the mine in the past seven days[/b]')
    expect(text).not.toContain('tons of stone, ')
  })

  it('sans aucun relevé daté, le titre ne dit ni « Journée du » ni « Day of »', () => {
    const fr = plain(render(FR_CONFIG, 'fr'))
    const en = plain(render(FR_CONFIG, 'en'))
    expect(fr[0]).toBe('- Rapport sur les Mines -')
    expect(en[0]).toBe('- Mines Report -')
    expect(fr.join('\n')).not.toContain('Journée du')
    expect(en.join('\n')).not.toContain('Day of')
    expect(plain(render(EN_CONFIG, 'en'))[0]).toBe('- Mines Report -')
    expect(plain(render(EN_CONFIG, 'fr'))[0]).toBe('- Rapport sur les Mines -')
    // Témoin : avec un relevé daté, le titre dit bien le jour.
    expect(plain(render(FR_PASTE, 'fr'))[0]).toContain('Journée du')
    expect(plain(render(EN_PASTE, 'en'))[0]).toContain('Day of')
  })
})
