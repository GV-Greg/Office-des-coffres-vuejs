/*
  Le Bilan financier confié au scribe : un message BBCode pour le forum du jeu, dans la langue de l'interface. Logique pure, sans
  dépendance Vue (les textes arrivent par `t`). 🔴 Rien n'est enregistré : l'export ne fait que copier.
  Ordre (échange module-finances `30` § 8) : titre, résultat, trésorerie (et la veille pour le bailli), les trois sections, le
  cheptel, les naissances du jour (bailli), les derniers événements tels que collés, puis les collages en spoiler et la signature.
*/
import { signBBcode } from './bbcodeSignature'
import { SECTIONS, dayResult } from './financeParser'
import { formatCents, formatDifference, formatGameDay } from './financeCompare'

const SECTION_KEYS = { products: 'Products', expenses: 'Expenses', fluctuations: 'Fluctuations' }

/**
 * @param {object} report le bilan lu (`parseFinanceReport`, statut ok)
 * @param {{
 *   t: Function, locale?: string, comparison?: object|null, livestock?: Record<string, number>|null,
 *   births?: { rows: Array<{ label: string, cost: string }>, total: string }|null, sources?: string[],
 * }} options `births` : déjà mis en forme par l'écran (le coût vient du Livre des naissances)
 * @returns {string}
 */
export function financeToBBcode(report, { t, locale = 'fr', comparison = null, livestock = null, births = null, sources = [] }) {
  const tf = (key, params) => t(`EconomyFinance.${key}`, params ?? {})
  const money = cents => formatCents(cents, locale)
  // Espace avant les deux-points en français seulement.
  const sep = locale === 'fr' ? ' : ' : ': '
  const out = []

  // Titre calculé à part : un objet dans `${…}` d'un gabarit fait croire à Semgrep à un `$` oublié.
  const title = tf('ExportTitle', { date: formatGameDay(report.day, locale) })
  out.push(`[b]${title}[/b]`)
  const result = dayResult(report)
  if (result !== null) out.push(tf('Result', { amount: money(result) }))
  if (report.treasury !== null) out.push(tf('Treasury', { amount: money(report.treasury) }))
  if (comparison) out.push(tf('PreviousResult', { amount: money(comparison.result.previous), difference: formatDifference(comparison.result.difference, locale) }))

  for (const name of SECTIONS) {
    const section = report.sections[name]
    const lines = comparison
      ? comparison.sections[name].rows.map(row => tf('ExportLineCompared', {
        number: row.number, label: row.label, amount: money(row.cents), previous: money(row.previous), difference: formatDifference(row.difference, locale),
      }))
      : section.accounts.map(a => tf('ExportLine', { number: a.number, label: a.label, amount: money(a.cents) }))
    out.push('', `[b]${tf(SECTION_KEYS[name])}[/b]`, ...lines)
    if (section.total !== null) out.push(tf('ExportTotal', { amount: money(section.total) }))
  }

  if (livestock && Object.keys(livestock).length) {
    out.push('', `[b]${tf('LivestockTitle')}[/b]`,
      Object.entries(livestock).map(([species, heads]) => `${t(`EconomyBirths.Species.${species}`)}${sep}${heads}`).join(', '))
  }

  if (births) {
    out.push('', `[b]${t('EconomyBirths.History.ListTitle')}[/b]`, ...births.rows.map(row => `${row.label}${sep}${row.cost}`))
    out.push(births.rows.length ? `${t('EconomyBirths.History.Total')}${sep}${births.total}` : t('EconomyBirths.History.Empty'))
  }

  if (report.events?.length) {
    out.push('', `[b]${tf('EventsTitle')}[/b]`)
    for (const rubric of report.events) {
      if (rubric.title) out.push(`[i]${rubric.title}[/i]`)
      out.push(...rubric.lines)
    }
  }

  return signBBcode(out.join('\n'), { sources, locale })
}

/**
 * Un bilan de mi-mandat ou de fin de mandat du Registre financier (lot 2), pour le forum : même gabarit qu'un jour. Ces bilans sont
 * souvent PARTIELS : la ligne de couverture le dit, comme les bilans des mines, jamais un total qui a l'air complet.
 * @param {object} summed `sumReports` de modules/financeRegistryReading.js
 * @param {{ t: Function, locale?: string, title: string, coverage?: string|null, treasury?: string|null, sales?: string|null,
 *   births?: { rows: Array<{ label: string, cost: string }>, total: string }|null }} options déjà mis en forme par l'écran
 * @returns {string}
 */
export function financePeriodToBBcode(summed, { t, locale = 'fr', title, coverage = null, treasury = null, sales = null, births = null }) {
  const tf = (key, params) => t(`EconomyFinance.${key}`, params ?? {})
  const money = cents => formatCents(cents, locale)
  const sep = locale === 'fr' ? ' : ' : ': '
  const out = [`[b]${title}[/b]`]
  if (coverage) out.push(`[i]${coverage}[/i]`)
  out.push(tf('Result', { amount: money(summed.result) }))
  if (treasury) out.push(treasury)

  for (const name of SECTIONS) {
    const section = summed.sections[name]
    out.push('', `[b]${tf(SECTION_KEYS[name])}[/b]`, ...section.accounts.map(a => tf('ExportLine', { number: a.number, label: a.label, amount: money(a.cents) })))
    out.push(tf('ExportTotal', { amount: money(section.total) }))
  }

  if (births) {
    out.push('', `[b]${t('EconomyFinanceRegistry.ExportBirthsTitle')}[/b]`)
    if (sales) out.push(sales)
    out.push(...births.rows.map(row => `${row.label}${sep}${row.cost}`))
    // Le total dit le nombre d'animaux et le coût (brief : « nombre et coût ») quand la page fournit sa ligne.
    out.push(births.rows.length ? (births.totalLine ?? `${t('EconomyBirths.History.Total')}${sep}${births.total}`) : t('EconomyFinanceRegistry.BilanBirthsNone'))
  }

  return signBBcode(out.join('\n'), { sources: [], locale })
}
