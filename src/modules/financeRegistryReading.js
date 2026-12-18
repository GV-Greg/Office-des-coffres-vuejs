/*
  Lectures du Registre financier (lot 2, échange module-finances `45` et `46`). Logique pure, sans dépendance Vue.
  Le serveur sert les FAITS (GET characters/{id}/finance/registry, ou …/mandates/{id}) : `days` (tous les jours inscrits, en résumé),
  `reports` (le détail des comptes à partir de `detail_from`), le mandat du lecteur, les naissances et les prix. Ici, seulement des
  lectures de ces faits, sur le modèle du Registre des mines (modules/mineRegistry.js) :
  - les jours du mandat sans inscription, de l'entrée en fonction à hier (le jour même peut encore s'inscrire) ;
  - les bilans de mi-mandat et de fin de mandat, de l'entrée en fonction à la date (exclue), jamais avant la date ;
  - la série de la trésorerie, jour après jour.
  Montants en CENTIMES entiers. Jours au format AAAA-MM-JJ, comptés en UTC (aucun décalage d'heure ne s'y glisse).
*/
import { SECTIONS } from './financeParser'

const DAY = 86400000

/** Le jour décalé de `n` jours. */
export const shiftDay = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10)

/** Nombre de jours de `from` à `to` (négatif si `to` est avant). */
export const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY)

/** Les jours de `from` (inclus) à `to` (exclu). */
export function dayRange(from, to) {
  const out = []
  for (let day = from; day < to; day = shiftDay(day, 1)) out.push(day)
  return out
}

/**
 * Le registre lu « à la date » de ce qu'on regarde : un mandat TERMINÉ se lit au jour où il a pris fin (comme les mines).
 * @param {object|null} registry la réponse du serveur
 */
export function viewOf(registry) {
  if (!registry?.read_only || !registry.mandate?.ended_at) return registry
  return { ...registry, today: registry.mandate.ended_at }
}

/** Jours du mandat SANS inscription, de l'entrée en fonction à hier (ou au dernier jour d'un mandat terminé). null sans mandat. */
export function daysWithoutInscription(registry) {
  const view = viewOf(registry)
  const start = view?.mandate?.in_office_from
  if (!start) return null
  const recorded = new Set((view.days ?? []).map(d => d.day))
  return dayRange(start, view.today).filter(day => !recorded.has(day))
}

/** Le dernier jour inscrit (le plus récent), ou null. */
export const latestDay = registry => [...(registry?.days ?? [])].map(d => d.day).sort().pop() ?? null

/** Le bilan complet d'un jour quand le serveur l'a servi (`reports`), ou null. */
export function reportOf(registry, day) {
  return (registry?.reports ?? []).find(r => r.day === day)?.report ?? null
}

/**
 * Additionne les bilans de plusieurs jours : chaque compte par son numéro (intitulé du jour le plus récent), les totaux, la trésorerie
 * du premier et du dernier jour qui en portent une.
 * @param {Array<{ day: string, report: object }>} entries
 */
export function sumReports(entries) {
  const ascending = [...entries].sort((a, b) => (a.day < b.day ? -1 : 1))
  const sections = Object.fromEntries(SECTIONS.map((name) => {
    const accounts = new Map()
    let total = 0
    for (const { report } of ascending) {
      const section = report.sections?.[name]
      if (!section) continue
      total += section.total ?? 0
      for (const a of section.accounts ?? []) {
        const row = accounts.get(a.number) ?? { number: a.number, label: a.label, cents: 0 }
        row.label = a.label
        row.cents += a.cents
        accounts.set(a.number, row)
      }
    }
    const rows = [...accounts.values()].sort((a, b) => (a.number < b.number ? -1 : a.number > b.number ? 1 : 0))
    return [name, { accounts: rows, total }]
  }))
  const withTreasury = ascending.filter(e => e.report.treasury !== null && e.report.treasury !== undefined)
  return {
    sections,
    result: sections.products.total - sections.expenses.total,
    treasuryFirst: withTreasury[0] ? { day: withTreasury[0].day, cents: withTreasury[0].report.treasury } : null,
    treasuryLast: withTreasury.length ? { day: withTreasury[withTreasury.length - 1].day, cents: withTreasury[withTreasury.length - 1].report.treasury } : null,
  }
}

/** Compte des ventes d'animaux (`702`, échange `20`) d'un bilan additionné, ou 0 s'il n'y figure pas (la ligne reste, Greg, 19/12). */
export const ANIMAL_SALES = '702'
export const animalSales = summed => summed.sections.products.accounts.find(a => a.number === ANIMAL_SALES)?.cents ?? 0

/**
 * Bilans de mi-mandat et de fin de mandat (dates du serveur, comme les mines) : avant la date, `pending` et « dans N jours », jamais un
 * bilan partiel ; après, la somme des jours inscrits de l'entrée en fonction à la date exclue, avec sa couverture et ses naissances.
 * Un mandat terminé se lit au plus tard de sa fin et de la fin prévue : il n'attend plus rien.
 */
export function mandateBilans(registry) {
  const mandate = registry?.mandate
  if (!mandate?.in_office_from) return []
  const { end_at: end, ended_at: ended } = mandate
  const today = registry.read_only ? (ended && ended > end ? ended : end) : registry.today
  return [['mid', mandate.mid_at], ['end', mandate.end_at]].map(([kind, at]) => {
    const from = mandate.in_office_from
    if (today < at) return { kind, status: 'pending', from, at, inDays: daysBetween(today, at) }
    // Un mandat terminé avant la date prévue : sa période s'arrête à sa fin.
    const to = registry.read_only && ended && ended < at ? ended : at
    const entries = (registry.reports ?? []).filter(r => r.day >= from && r.day < to)
    const births = (registry.births ?? []).filter(b => b.born_on >= from && b.born_on < to)
    return {
      kind, status: 'ready', from, at, to,
      days: daysBetween(from, to),
      covered: entries.length,
      summed: entries.length ? sumReports(entries) : null,
      births,
    }
  })
}

/** La série de la trésorerie, du plus ancien au plus récent : un point par jour inscrit qui en porte une. */
export function treasurySeries(registry) {
  return [...(registry?.days ?? [])]
    .filter(d => d.treasury !== null && d.treasury !== undefined)
    .sort((a, b) => (a.day < b.day ? -1 : 1))
    .map(d => ({ day: d.day, cents: d.treasury }))
}

/**
 * Le jour voisin dans la navigation : d'un jour du mandat au suivant, jours vides compris (le trou se voit), et, avant le mandat,
 * d'un jour inscrit au précédent (l'historique ancien n'a pas de jours vides à montrer).
 * @param {object} registry
 * @param {string} day le jour montré
 * @param {-1|1} step
 * @returns {string|null} null : rien au-delà
 */
export function neighbourDay(registry, day, step) {
  const view = viewOf(registry)
  const start = view?.mandate?.in_office_from ?? null
  const last = view.read_only ? shiftDay(view.today, -1) : view.today
  const recorded = (view.days ?? []).map(d => d.day).sort()
  if (step > 0) {
    if (start && day >= shiftDay(start, -1)) return day < last ? shiftDay(day, 1) : null
    const next = recorded.find(d => d > day) ?? null
    const entry = start && start <= last ? start : null
    return next && (!entry || next < entry) ? next : entry
  }
  if (start && day > start) return shiftDay(day, -1)
  const before = recorded.filter(d => d < day)
  return before.length ? before[before.length - 1] : null
}
