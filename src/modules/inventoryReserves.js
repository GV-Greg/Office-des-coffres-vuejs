// Calculs des réserves du Bilan des stocks : ce qui est mis de côté, ce qui reste disponible, ce que le stock ne couvre pas.
// Logique pure, sans dépendance Vue.
//
// Une réserve : { name, items: [{ name, quantity }] }. Un inventaire : [{ name, quantity }], déjà fusionné (`resolveItems`).
// Un objet est reconnu par son nom, tel que le jeu l'écrit. Des `Map`, jamais des objets : un nom vient d'un texte collé.

/** Somme réservée par objet, toutes réserves confondues : Map nom → quantité. */
export function reservedTotals(reserves) {
  const totals = new Map()
  for (const reserve of reserves ?? []) {
    for (const item of reserve.items) totals.set(item.name, (totals.get(item.name) ?? 0) + item.quantity)
  }
  return totals
}

/** Quantité en stock par objet : Map nom → quantité. Un objet absent vaut 0 pour qui l'interroge. */
export function stockByName(items) {
  return new Map((items ?? []).map(item => [item.name, item.quantity]))
}

/** Ce qui reste disponible, jamais sous zéro : le manque se dit dans l'alerte. */
export const availableOf = (stock, reserved) => Math.max(0, stock - reserved)

/**
 * Les objets dont la somme réservée dépasse le stock : [{ item, reserved, stock }], par nom.
 * `only` limite le contrôle aux objets d'une réserve : celle qu'on enregistre ne répond pas d'un dépassement qui ne la concerne pas.
 */
export function shortages(reserves, items, only = null) {
  const stock = stockByName(items)
  const names = only ? new Set(only.map(item => item.name)) : null
  return [...reservedTotals(reserves)]
    .filter(([name, reserved]) => (!names || names.has(name)) && reserved > (stock.get(name) ?? 0))
    .map(([name, reserved]) => ({ item: name, reserved, stock: stock.get(name) ?? 0 }))
    .sort((a, b) => a.item.localeCompare(b.item, 'fr'))
}

/** Les réserves, `reserve` prenant la place de celle qui porte son `id`, ou ajoutée si elle est neuve. */
export function withReserve(reserves, reserve) {
  return [...reserves.filter(other => other.id !== reserve.id), reserve]
}

/** Une saisie est-elle complète : un nom, au moins un objet, des quantités entières d'au moins 1, aucun objet en double ? */
export function isComplete({ name, items }) {
  return name.trim() !== ''
    && items.length > 0
    && items.every(item => item.name !== '' && Number.isInteger(item.quantity) && item.quantity >= 1)
    && new Set(items.map(item => item.name)).size === items.length
}
