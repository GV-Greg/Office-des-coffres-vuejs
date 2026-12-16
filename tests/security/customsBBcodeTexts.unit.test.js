// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { customsReportToBBCode } from '../../src/modules/customsBBcode.js'
import { translator } from '../helpers/translator.js'

/*
  Relevé de guet (Greg, 15/12/2026) : le message suit la langue de l'interface, en entier ; ce sont les mots que le Registre de douane
  emploie déjà en anglais. Les textes attendus sont recopiés ici, jamais lus dans les fichiers de textes du site.
*/
const tFr = translator('fr')
const tEn = translator('en')

const p = pseudo => ({ pseudo, colour: null })
const REPORT = {
  sections: {
    guet: {
      villagers: [p('Aaron'), p('Berthe')],
      declared_total: 45, read_total: 42, total_matches: false,
      diff: { compared_to: '2026-11-22', comparedLabel: '22/11/1474', arrivals: [p('Nouveau'), p('Cyrus'), p('Dora')], departures: [p('Parti'), p('Elan')] },
    },
    visions: { entries: [{ singles: [p('Elyas')], groups: [[p('A'), p('B')]] }], other_days: 0 },
    armies_groups: {
      armies: [{ name: 'Furor', commander: p('Leonin'), status: 'En marche' }],
      groups: [
        { type: 'lance', alert: false, members: [p('Lanceur')] },
        { type: 'corps_armes', alert: false, members: [p('Corpsard')] },
        { type: 'marechaux', alert: false, members: [p('Marechal')] },
        { type: 'groupe', alert: true, members: [p('Surveille')] },
        { type: 'groupe', alert: false, members: [p('Tranquille')] },
        { type: 'milice', alert: false, members: [] },
      ],
      zone: 'La mairie tient la zone.',
    },
  },
}

const ctx = (lang, extra = {}) => ({ t: lang === 'en' ? tEn : tFr, locale: lang, cityName: 'Dole', dayLabel: '23/11/1474', nightFromLabel: '22/11/1474', options: {}, ...extra })
const render = (lang, report = REPORT, extra = {}) => customsReportToBBCode(report, ctx(lang, extra))
// Le texte lu sur le forum, une ligne par entrée non vide, signature écartée.
const lines = bb => bb.split('\n\n[img]')[0].replace(/\[\/?(?:[a-z]+(?:=[^\]]*)?|\*)\]/gi, '').split('\n').map(l => l.trim()).filter(Boolean)
const heading = text => `[size=15][color=blue][i]${text}[/i][/color][/size]`
const clone = value => JSON.parse(JSON.stringify(value))

describe('relevé de guet — le titre', () => {
  it('de la nuit, avec la ville', () => {
    expect(render('fr').split('\n')[0]).toBe('[b][size=20]Relevé de défense de la nuit du 22/11/1474 au 23/11/1474 - Ville : Dole[/size][/b]')
    expect(render('en').split('\n')[0]).toBe('[b][size=20]Defence report for the night of 22/11/1474 to 23/11/1474 - Town: Dole[/size][/b]')
  })

  it('du jour seul, sans nuit ni ville', () => {
    const extra = { nightFromLabel: '', cityName: '' }
    expect(render('fr', { sections: {} }, extra).split('\n')[0]).toBe('[b][size=20]Relevé de défense du 23/11/1474[/size][/b]')
    expect(render('en', { sections: {} }, extra).split('\n')[0]).toBe('[b][size=20]Defence report for 23/11/1474[/size][/b]')
  })
})

describe('relevé de guet — les habitants et la comparaison', () => {
  it('les habitants, le collage tronqué et le bilan comparé', () => {
    const fr = render('fr')
    const en = render('en')
    expect(fr).toContain(heading('Habitants (42)'))
    expect(en).toContain(heading('Inhabitants (42)'))
    expect(fr).toContain('[i]Le collage annonçait 45 villageois, 42 ont été lus : il était peut-être tronqué.[/i]')
    expect(en).toContain('[i]The paste announced 45 villagers, 42 were read: it may have been truncated.[/i]')
    expect(fr).toContain('[i]Comparé au bilan du 22/11/1474.[/i]')
    expect(en).toContain('[i]Compared with the report of 22/11/1474.[/i]')
  })

  it('un collage complet ne dit pas qu\'il était tronqué (témoin)', () => {
    const complete = clone(REPORT)
    complete.sections.guet.declared_total = 42
    complete.sections.guet.total_matches = true
    expect(render('en', complete)).not.toContain('truncated')
    expect(render('fr', complete)).not.toContain('tronqué')
  })

  it('comparé à la liste d\'hier collée, sans date', () => {
    const local = clone(REPORT)
    delete local.sections.guet.diff.comparedLabel
    local.sections.guet.diff.compared_to = null
    expect(render('fr', local)).toContain('[i]Comparé à la liste d\'hier.[/i]')
    expect(render('en', local)).toContain("[i]Compared with yesterday's list.[/i]")
    expect(render('en', local)).not.toContain('Compared with the report of')
  })

  it('sans bilan antérieur, pas de comparaison', () => {
    const first = clone(REPORT)
    first.sections.guet.diff = null
    expect(render('fr', first)).toContain('[i]Aucun bilan antérieur : pas de comparaison.[/i]')
    expect(render('en', first)).toContain('[i]No earlier report: no comparison.[/i]')
  })

  it('arrivées et départs, avec leur nombre', () => {
    expect(render('fr')).toContain(heading('Arrivées (3)'))
    expect(render('fr')).toContain(heading('Départs (2)'))
    expect(render('en')).toContain(heading('Arrivals (3)'))
    expect(render('en')).toContain(heading('Departures (2)'))
  })

  it('sans arrivée ni départ : « Aucune » / « Aucun », « None »', () => {
    const none = clone(REPORT)
    none.sections.guet.diff.arrivals = []
    none.sections.guet.diff.departures = []
    expect(lines(render('fr', none))).toEqual(expect.arrayContaining(['Arrivées (0)', 'Aucune', 'Départs (0)', 'Aucun']))
    const en = lines(render('en', none))
    expect(en).toEqual(expect.arrayContaining(['Arrivals (0)', 'None', 'Departures (0)', 'None']))
    expect(en).not.toContain('Aucune')
    expect(en).not.toContain('Aucun')
    // Témoin : avec des arrivées, aucune mention « None » après le titre.
    expect(lines(render('en'))).not.toContain('None')
  })
})

describe('relevé de guet — visions, armées, groupes et zone', () => {
  it('les visions : le titre et « un groupe : A, B » / « a group: A, B »', () => {
    expect(render('fr')).toContain(heading('Visions en chemin (la nuit précédente)'))
    expect(render('en')).toContain(heading('Visions on the road (the previous night)'))
    expect(lines(render('fr'))).toContain('Elyas, un groupe : A, B')
    expect(lines(render('en'))).toContain('Elyas, a group: A, B')
  })

  it('les armées : le nom en gras puis « chef d\'armée » / « army leader »', () => {
    expect(render('fr')).toContain(heading('Armées'))
    expect(render('fr')).toContain("[b]Furor[/b] — chef d'armée : [char]Leonin[/char] — En marche")
    expect(render('en')).toContain(heading('Armies'))
    expect(render('en')).toContain('[b]Furor[/b] — army leader: [char]Leonin[/char] — En marche')
  })

  it('les types de groupe, dans la langue', () => {
    const fr = render('fr')
    const en = render('en')
    expect(fr).toContain(heading('Groupes'))
    expect(en).toContain(heading('Groups'))
    for (const [frType, enType] of [['Lance', 'Armed Retinue'], ['Corps d\'armes', 'Armed Mob'], ['Groupe de maréchaux', 'Marshal group'], ['Groupe', 'Group'], ['Milice', 'Militia']]) {
      expect(fr, frType).toContain(`[b]${frType}[/b]`)
      expect(en, enType).toContain(`[b]${enType}[/b]`)
    }
    // Le type français ne subsiste pas dans le message anglais.
    for (const frType of ['Lance[/b]', 'Corps d\'armes', 'Groupe de maréchaux', 'Milice']) expect(en).not.toContain(frType)
  })

  it('aucun groupe n\'est signalé lui-même, même quand le serveur envoie encore son indicateur (Greg, 16/12/2026)', () => {
    expect(REPORT.sections.armies_groups.groups.some(group => group.alert)).toBe(true)
    expect(lines(render('fr'))).toContain('Groupe : Surveille')
    expect(lines(render('en'))).toContain('Group: Surveille')
    for (const lang of ['fr', 'en']) expect(render(lang)).not.toMatch(/surveiller|to watch/i)
  })

  it('un membre de la liste rouge est en gras et en rouge dans son groupe, dans les deux langues ; sans les marques, rien', () => {
    const marked = clone(REPORT)
    marked.sections.armies_groups.groups[0].members[0].colour = 'red'
    const bold = '[color=#dc2626][b]⚠ [char]Lanceur[/char][/b][/color]'
    expect(render('fr', marked)).toContain(`[b]Lance[/b] : ${bold}`)
    expect(render('en', marked)).toContain(`[b]Armed Retinue[/b]: ${bold}`)
    expect(render('fr')).not.toContain('⚠')
  })

  it('le contrôle de la zone', () => {
    expect(render('fr')).toContain(`${heading('Contrôle de la zone')}\nLa mairie tient la zone.`)
    expect(render('en')).toContain(`${heading('Control of the area')}\nLa mairie tient la zone.`)
  })
})

describe('relevé de guet — le message anglais, en entier', () => {
  it('aucun libellé français ne reste, signature comprise', () => {
    const bb = render('en')
    for (const word of ['Relevé', 'Habitants', 'Arrivées', 'Départs', 'Aucun', 'Visions en chemin', 'Armées', 'Groupes', "chef d'armée", 'Contrôle', 'Comparé', 'annonçait', 'villageois', 'Ville :', 'Rédigé']) {
      expect(bb, word).not.toContain(word)
    }
    expect(bb).toContain('Written with the help of the')
  })

  it('le message français garde sa signature française', () => {
    const bb = render('fr')
    expect(bb).toContain("Rédigé avec l'aide de l'")
    expect(bb).not.toContain('Written with the help of')
  })

  it('les deux langues disent la même chose : mêmes pseudos, même nombre de lignes', () => {
    expect(lines(render('en')).length).toBe(lines(render('fr')).length)
  })
})
