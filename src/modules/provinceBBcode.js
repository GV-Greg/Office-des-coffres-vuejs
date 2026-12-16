import { formatFieldDate } from '@/modules/playerDates'
import { signBBcode } from '@/modules/bbcodeSignature'

/*
  Export forum de « Ma province » : le message suit la langue de l'interface (Greg, 15/12/2026 ; textes `DeskExport`, `t` vient de
  l'écran), les titres et les motifs de fin viennent du serveur dans les deux langues, les dates sont en ANNÉE DU JEU (1474), par le
  module unique des champs de date. Logique pure, testée sans DOM. `history` : la réponse de GET characters/{id}/province.
*/
export function provinceHistoryToBBcode(history, { t, locale = 'fr' }) {
  const bbt = (key, params) => t(`DeskExport.${key}`, params ?? {})
  const inLocale = labels => (locale === 'en' ? labels?.en : labels?.fr) ?? ''
  const date = (field, value) => formatFieldDate(field, value, locale)

  const item = text => `[*]${text}`
  const bold = text => `[b]${text}[/b]`

  const line = (holder) => {
    const from = date('history_started_at', holder.started_at)
    if (holder.ongoing) return item(bbt('Ongoing', { pseudo: holder.pseudo, from }))
    const to = date('history_ended_at', holder.ended_at)
    return item(bbt('Ended', { pseudo: holder.pseudo, from, to, reason: inLocale(holder.end_reason_label) })).trimEnd()
  }

  const out = [
    bold(bbt('Title', { province: history.province.name })),
    `[i]${bbt('Warning')}[/i]`,
    '',
    `[u]${bbt('Council')}[/u]`,
  ]
  for (const office of history.offices) {
    if (!office.holders.length) continue
    out.push(`[b]${inLocale(office.label)}[/b]`, `[list]${office.holders.map(line).join('\n')}[/list]`)
  }
  out.push('', `[u]${bbt('Mayors')}[/u]`)
  for (const group of history.mayors) {
    out.push(`[b]${group.city.name}[/b]`, `[list]${group.holders.map(line).join('\n')}[/list]`)
  }
  if (history.cities_without_mandate.length) {
    out.push(bbt('TownsWithout', { towns: history.cities_without_mandate.join(', ') }))
  }
  return signBBcode(out.join('\n'), { locale })
}
