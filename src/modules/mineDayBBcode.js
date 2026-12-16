import { mostRecentDate, parseMinesText, parseMineStates, formatDateLong } from '@/modules/mineParser'
import { toGameDateIso } from '@/modules/gameCalendar'
import { RESOURCE_COLOR } from '@/modules/mineBBcode'
import { signBBcode } from '@/modules/bbcodeSignature'

/*
  Rapport du jour des mines pour le forum : l'état de chaque mine (niveau, rendement, créneaux, seuil de rupture, entretien) et ses
  relevés des 7 derniers jours, tels qu'affichés dans le jeu — pas un bilan calculé, pas de prix. Les boutons du jeu (« Diminuer le
  niveau de la mine ») et ses phrases explicatives sont exclus ; le collage complet part en spoiler, avant la signature.

  Le message suit la langue de l'interface (Greg, 15/12/2026 ; textes `EconomyExport`, `t` vient de l'écran) ; les valeurs recopiées du
  collage restent telles que collées. En anglais, les libellés et les unités sont ceux de l'écran du jeu : même nombre, autre nom,
  jamais une conversion. Logique pure, sans dépendance Vue.
*/
const days = (mine, keep) => Object.entries(mine.days).filter(([, v]) => keep(v)).sort(([a], [b]) => a.localeCompare(b))

/** @returns {string|null} le BBCode, ou `null` si le collage ne décrit aucune mine */
export function mineDayToBBcode(raw, { t, locale = 'fr' }) {
  const states = parseMineStates(raw)
  if (states.length === 0) return null
  const bbt = (key, params) => t(`EconomyExport.Day.${key}`, params ?? {})

  const mines = parseMinesText(raw)
  const minesByNumber = new Map(mines.map(m => [m.number, m]))
  const day = mostRecentDate(mines)
  // Aucun relevé daté dans le collage : le titre ne parle d'aucune journée.
  const title = day ? bbt('TitleWithDate', { date: formatDateLong(toGameDateIso(day), locale) }) : bbt('Title')

  const series = (entries, text) => entries.map(([date, v]) => `[*]${text(toGameDateIso(date), v)}`).join('\n')

  let bb = `[center][size=16][color=darkred][b]- ${title} -[/b][/color][/size][/center]\n\n`
  for (const s of states) {
    const color = RESOURCE_COLOR[s.resource] || 'black'
    // Une mine = un [quote] : sur le forum, chaque bloc est visuellement encadré et
    // détaché du suivant, ce qui remplace les lignes vides qu'on insérait avant.
    const node = s.noeud ? ' - ' + t('EconomyExport.Node', { number: s.noeud }) : ''
    bb += `[quote][color=${color}][b][u]#${s.number} ${s.label}${node}[/u][/b][/color]\n`
    // « [list][*] » et « [*]…[/list] » collés, sans retour à la ligne entre les deux : le forum rend ce
    // retour en ligne vide (Greg, 11/11/2026 — même principe que le bilan hebdomadaire, 06/10/2026).
    const items = [
      ['Level', s.niveau], ['Output', s.rendement], ['TimeSlots', s.creneaux], ['Threshold', s.seuilRupture],
      ['Maintenance', s.entretienNormal], ['Improvement', s.entretienAmelioration],
    ].filter(([, value]) => value).map(([key, value]) => '[*]' + bbt(key, { value }))
    bb += `[list]${items.join('\n')}[/list]\n`

    const mine = minesByNumber.get(s.number)
    if (mine) {
      const hours = series(days(mine, v => v.heures != null), (date, v) => bbt('DayValue', { date, value: v.heures }))
      const production = series(days(mine, v => v.production != null), (date, v) => bbt('DayValue', { date, value: v.production }))
      const consumption = series(days(mine, v => v.pierre != null || v.fer != null), (date, v) => bbt('DayConsumption', { date, stone: v.pierre ?? 0, iron: v.fer ?? 0 }))
      // Pas de saut de ligne avant les intertitres : [list] pose déjà sa propre marge,
      // et le \n qu'on ajoutait en plus doublait l'espace entre les sections d'une même
      // mine. Le gras compense la hiérarchie visuelle perdue.
      if (hours) bb += `[b]${bbt('Hours')}[/b]\n[list]${hours}[/list]\n`
      if (production) bb += `[b]${bbt('Production')}[/b]\n[list]${production}[/list]\n`
      const consumptionTitle = `[b]${bbt('Consumption')}[/b]`
      bb += consumption ? `${consumptionTitle}\n[list]${consumption}[/list]` : bbt('NoConsumption', { title: consumptionTitle })
    }
    bb += '[/quote]\n'
  }
  return signBBcode(bb, { sources: [raw], locale })
}
