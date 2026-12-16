// Lectures du Registre des stocks (PR 3b, 12). Logique PURE, sans dépendance Vue :
// l'écran lui passe la réponse du serveur ; aucune règle du jeu n'est recodée ici — les repères du mandat (`mandate` : entrée en fonction,
// mi-mandat, fin) viennent TOUS du serveur, ce module ne fait que des comparaisons de dates et le
// calcul d'évolution avec le moteur de La Balance (`inventoryCompare.js`).
//
// Un inventaire est un INSTANTANÉ, pas un flux : le seul calcul qui a du sens est l'évolution entre deux photos.
//   - DÉPART  = la dernière inscription datée AU PLUS TARD le jour d'entrée en fonction (l'inventaire HÉRITÉ du prédécesseur) ;
//               à défaut, la première inscription du mandat ;
//   - ARRIVÉE = la dernière inscription datée STRICTEMENT AVANT la date du bilan (comme `reported_at < at` des mines), et après le départ ;
//   - BILAN   = compareInventories(départ, arrivée). Avant la date du bilan : « disponible le JJ/MM, dans N jours », JAMAIS un bilan partiel.
// Aucun score, aucun jugement : des faits.

import { parseInventoryText, resolveItems } from '@/modules/inventoryParser'
import { compareInventories } from '@/modules/inventoryCompare'

const DAY_MS = 86400000

const toTime = iso => Date.parse(`${iso}T00:00:00Z`)

/** Nombre de jours entiers de `from` à `to` (AAAA-MM-JJ) : positif si `to` est après `from`. */
export const daysBetween = (from, to) => Math.round((toTime(to) - toTime(from)) / DAY_MS)

/** Un inventaire lu et fusionné par nom : { totalEcus, items }. */
export function inventoryOf(raw) {
  const { totalEcus, items } = parseInventoryText(raw ?? '')
  return { totalEcus, items: resolveItems(items) }
}

/** Les inscriptions du plus ancien au plus récent (la réponse du serveur va du plus récent au plus ancien). */
export const ascending = snapshots => [...(snapshots ?? [])].sort((a, b) => (a.taken_on < b.taken_on ? -1 : a.taken_on > b.taken_on ? 1 : a.id - b.id))

/** L'inscription de DÉPART d'un mandat (voir l'en-tête), ou null. */
export function departure(snapshots, mandate) {
  if (!mandate?.in_office_from) return null
  const list = ascending(snapshots)
  const inherited = list.filter(s => s.taken_on <= mandate.in_office_from).pop()
  return inherited ?? list.find(s => s.taken_on > mandate.in_office_from) ?? null
}

/**
 * Les deux bilans du mandat DU LECTEUR (mi-mandat, fin), dans cet ordre. Chacun : { kind, at, status, ... } avec `status` :
 *   'pending'      la date n'est pas arrivée : { inDays } — jamais un bilan partiel ;
 *   'insufficient' il manque une inscription : { missing: ['start'|'end', …] } ;
 *   'ready'        { start, end, result } — `result` = compareInventories(départ, arrivée).
 * @returns {Array<object>} vide sans repères de mandat
 */
export function mandateBilans(snapshots, mandate, today) {
  if (!mandate?.in_office_from || !today) return []
  const start = departure(snapshots, mandate)
  return [['mid', mandate.mid_at], ['end', mandate.end_at]].filter(([, at]) => at).map(([kind, at]) => {
    if (today < at) return { kind, at, status: 'pending', inDays: daysBetween(today, at) }
    const end = ascending(snapshots).filter(s => s.taken_on < at && (!start || s.taken_on > start.taken_on)).pop() ?? null
    if (!start || !end) return { kind, at, status: 'insufficient', missing: [...(!start ? ['start'] : []), ...(!end ? ['end'] : [])], start, end }
    return { kind, at, status: 'ready', start, end, result: compareInventories(inventoryOf(start.raw), inventoryOf(end.raw)) }
  })
}
