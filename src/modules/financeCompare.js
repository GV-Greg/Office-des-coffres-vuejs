/*
  Le Bilan financier : écart avec la veille, et mise en forme des montants. Logique pure, sans dépendance Vue.
  La veille vient du Registre financier (servie au bailli seul, lot 1) ; sans veille inscrite, aucune colonne d'écart.
  Un compte absent d'un des deux jours y compte pour 0. Montants en CENTIMES entiers.
*/
import { SECTIONS, dayResult } from './financeParser'
import { gameYear } from './gameCalendar'

const minus = '\u2212'

/** Un jour du bilan en toutes lettres, en année du JEU : « lundi 2 novembre 1474 » / « Monday 2 November 1474 ». */
export function formatGameDay(dayIso, locale) {
  const format = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  // Les séparateurs varient d'une version d'ICU à l'autre (« Tuesday, 3 March » ou « Tuesday 3 March ») : une espace, partout.
  return format.formatToParts(new Date(`${dayIso}T12:00:00Z`))
    .map(part => (part.type === 'year' ? String(gameYear(Number(part.value))) : part.type === 'literal' ? ' ' : part.value))
    .join('')
}

/** « 2 872,00 » (français) ou « 2,872.00 » (anglais) ; le moins typographique. */
export function formatCents(cents, locale) {
  const text = (Math.abs(cents) / 100).toLocaleString(locale === 'en' ? 'en-GB' : 'fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return cents < 0 ? `${minus}${text}` : text
}

/** Un écart, toujours signé : « +960,00 », « −112,00 », « 0,00 ». */
export const formatDifference = (cents, locale) => (cents > 0 ? `+${formatCents(cents, locale)}` : formatCents(cents, locale))

const pair = (cents, previous) => ({ cents, previous, difference: (cents ?? 0) - (previous ?? 0) })

/**
 * Les comptes du jour à côté de ceux de la veille.
 * @param {object} report le bilan lu (`parseFinanceReport`)
 * @param {object|null} previous le bilan de la veille tel que le registre le sert (`sections`, `treasury`), ou null
 * @returns {null|{ sections: Record<string, { rows: Array<object>, total: object }>, result: object, treasury: object|null }}
 */
export function compareWithPrevious(report, previous) {
  if (!previous) return null
  const sections = Object.fromEntries(SECTIONS.map(name => {
    const today = report.sections[name]
    const before = previous.sections?.[name] ?? { accounts: [], total: 0 }
    const seen = new Set(today.accounts.map(a => a.number))
    const rows = [
      ...today.accounts.map(a => ({ number: a.number, label: a.label, ...pair(a.cents, before.accounts.find(b => b.number === a.number)?.cents ?? 0) })),
      ...before.accounts.filter(b => !seen.has(b.number)).map(b => ({ number: b.number, label: b.label, ...pair(0, b.cents) })),
    ]
    return [name, { rows, total: pair(today.total ?? 0, before.total ?? 0) }]
  }))
  const before = (previous.sections?.products?.total ?? 0) - (previous.sections?.expenses?.total ?? 0)
  return {
    sections,
    result: pair(dayResult(report) ?? 0, before),
    treasury: report.treasury !== null && previous.treasury !== null && previous.treasury !== undefined
      ? pair(report.treasury, previous.treasury)
      : null,
  }
}
