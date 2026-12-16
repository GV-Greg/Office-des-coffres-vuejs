// Export BBCode d'un bilan de défense (Registre de douane, module Sécurité ; : « BBCode comme les autres modules, avec possibilité de personnalisation du format de bilan »). Logique pure, sans dépendance Vue : `t` vient de
// l'écran. Le message suit la langue de l'interface (Greg, 15/12/2026 ; textes `SecurityExport`) ; les dates sont en année du JEU (1474).
//
// Comme La Balance : le SIGNE porte l'information, la couleur n'est qu'un repère.
//   liste rouge  [color=#dc2626][b]⚠ [char]Pseudo[/char][/b][/color]   (en gras : Greg, 16/12/2026)
//   liste verte  [color=#16a34a]✔ [char]Pseudo[/char][/color]
//   un groupe n'est jamais signalé lui-même, seulement ses membres inscrits sur une liste (Greg, 16/12/2026)
// Un bilan n'est jamais public (politique §6) : l'exporter sur un forum le rend public — c'est le geste de celui qui exporte.
// L'auteur d'un bilan n'est jamais nommé. Rien n'est gardé : le texte part au presse-papiers.

import { signBBcode } from '@/modules/bbcodeSignature'

export const CUSTOMS_COLORS = Object.freeze({ red: '#dc2626', green: '#16a34a' })

/** Options de l'export : ce que le joueur choisit d'inclure. Rien n'est enregistré. */
export const CUSTOMS_EXPORT_DEFAULTS = Object.freeze({
  villagers: false, // la liste complète des habitants (longue) ; le total figure toujours
  colours: true,    // marqueurs rouge / vert des listes de la province
  visions: true,
  armiesGroups: true,
})

const GROUP_TYPES = ['lance', 'corps_armes', 'marechaux', 'groupe', 'milice']

// Aucun crochet d'un texte libre ne doit pouvoir ouvrir une balise du forum.
const safe = text => String(text ?? '').replace(/\[/g, '(').replace(/\]/g, ')')
const oneLine = text => safe(text).split(/\r?\n/).map(part => part.trim()).filter(Boolean).join(' — ').replace(/\t+/g, ' · ')

const italic = text => `[i]${text}[/i]`
const heading = text => `[size=15][color=blue][i]${text}[/i][/color][/size]`

function name(entry, colours) {
  const tag = `[char]${safe(entry.pseudo)}[/char]`
  if (colours && entry.colour === 'red') return `[color=${CUSTOMS_COLORS.red}][b]⚠ ${tag}[/b][/color]`
  if (colours && entry.colour === 'green') return `[color=${CUSTOMS_COLORS.green}]✔ ${tag}[/color]`
  return tag
}

const names = (entries, colours) => entries.map(entry => name(entry, colours))

/**
 * @param {object} report un bilan tel que l'API le sert (`sections.guet|visions|armies_groups`, pseudos `{ pseudo, colour }`)
 * @param {{ t: Function, locale?: string, cityName: string, dayLabel: string, nightFromLabel?: string, options?: object, sources?: string[] }} context `dayLabel` : le jour du bilan en année du jeu, déjà formaté (jj/mm/1474) ;
 *   `sources` : les collages reconnus, joints en spoiler avant la signature
 * @returns {string} le BBCode
 */
export function customsReportToBBCode(report, { t, locale = 'fr', cityName, dayLabel, nightFromLabel = '', options = {}, sources = [] }) {
  const bbt = (key, params) => t(`SecurityExport.${key}`, params ?? {})
  const o = { ...CUSTOMS_EXPORT_DEFAULTS, ...options }
  const sections = report?.sections ?? {}
  const blocks = []

  // Sans ville (Relevé de guet sans titre de sécurité) : pas de « Ville : … ».
  // Le bilan du jour J couvre la NUIT J-1 → J (l'en-tête des visions) : « Relevé de défense de la nuit du J-1 au J » (Greg, 23/11/2026).
  const title = nightFromLabel ? bbt('Title.Night', { from: nightFromLabel, day: dayLabel }) : bbt('Title.Day', { day: dayLabel })
  const fullTitle = cityName ? bbt('Title.Town', { title, city: safe(cityName) }) : title
  blocks.push(`[b][size=20]${fullTitle}[/size][/b]`)

  const guet = sections.guet
  if (guet) {
    const lines = [heading(bbt('Inhabitants', { count: guet.read_total }))]
    if (guet.total_matches === false) lines.push(italic(bbt('Truncated', { declared: guet.declared_total, read: guet.read_total })))
    if (o.villagers) lines.push(`[quote]${names(guet.villagers ?? [], o.colours).join('\n')}[/quote]`)

    const diff = guet.diff
    if (diff) {
      lines.push(diff.comparedLabel || diff.compared_to ? italic(bbt('ComparedTo', { date: diff.comparedLabel ?? diff.compared_to })) : italic(bbt('ComparedToYesterday')))
      lines.push(heading(bbt('Arrivals', { count: diff.arrivals.length })))
      lines.push(diff.arrivals.length ? `[quote]${names(diff.arrivals, o.colours).join('\n')}[/quote]` : bbt('NoArrival'))
      lines.push(heading(bbt('Departures', { count: diff.departures.length })))
      lines.push(diff.departures.length ? `[quote]${names(diff.departures, o.colours).join('\n')}[/quote]` : bbt('NoDeparture'))
    } else {
      lines.push(`[i]${bbt('NoPrevious')}[/i]`)
    }
    blocks.push(lines.join('\n'))
  }

  const visions = sections.visions
  if (visions && o.visions && (visions.entries ?? []).length) {
    const lines = [heading(bbt('Visions'))]
    for (const entry of visions.entries) {
      const parts = [...names(entry.singles ?? [], o.colours), ...(entry.groups ?? []).map(group => bbt('VisionGroup', { names: names(group, o.colours).join(', ') }))]
      lines.push(parts.join(', '))
    }
    blocks.push(lines.join('\n'))
  }

  const block = sections.armies_groups
  if (block && o.armiesGroups) {
    if ((block.armies ?? []).length) {
      const lines = [heading(bbt('Armies'))]
      for (const army of block.armies) {
        const status = oneLine(army.status)
        const leader = bbt('ArmyLeader', { name: name(army.commander, o.colours) })
        lines.push(`[b]${safe(army.name)}[/b] — ${leader}${status ? ` — ${status}` : ''}`)
      }
      blocks.push(lines.join('\n'))
    }
    if ((block.groups ?? []).length) {
      const lines = [heading(bbt('Groups'))]
      for (const group of block.groups) {
        const label = `[b]${GROUP_TYPES.includes(group.type) ? bbt(`GroupTypes.${group.type}`) : group.type}[/b]`
        // Le détail d'un groupe (« Fermé », « Admission libre · Adhérer »…) n'est pas exporté (Greg, 23/11/2026), même sur un ancien bilan qui le porte.
        const members = names(group.members ?? [], o.colours).join(', ')
        lines.push(members ? bbt('GroupMembers', { type: label, names: members }) : label)
      }
      blocks.push(lines.join('\n'))
    }
    if (block.zone) blocks.push(`${heading(bbt('Zone'))}\n${oneLine(block.zone)}`)
  }

  return signBBcode(blocks.join('\n\n'), { sources, locale })
}
