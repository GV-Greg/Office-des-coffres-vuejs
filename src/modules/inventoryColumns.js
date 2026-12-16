/*
  La liste du Bilan des stocks sur deux colonnes : elle remplit d'abord la gauche, sous l'inventaire, et ne déborde à droite, sous les encarts, que si la
  gauche descend au moins aussi bas (Greg, 16/12/2026). L'ordre du joueur est gardé : on lit la colonne de gauche, puis celle de droite.

  Les hauteurs (en pixels) sont estimées, pas mesurées : elles ne servent qu'à équilibrer, et une mesure ferait bouger la liste à chaque message affiché.
*/
const TITLE = 60 // le titre d'une catégorie et l'espace qui la sépare de la suivante
const ITEM = 36
const RESERVED_LINE = 16 // « réservé · disponible » sous l'objet
const MIN_PART = 3 // une catégorie ne se partage pas pour un ou deux articles
const SPLIT_COST = 150 // ni pour gagner moins que cette hauteur

const itemHeight = (item, isReserved) => ITEM + (isReserved(item) ? RESERVED_LINE : 0)

/**
 * @param {Array<[string, Array]>} groups  catégories dans l'ordre du joueur
 * @param {{ left: number, right: number, isReserved?: Function }} top  hauteur déjà prise dans chaque colonne
 * @returns {{ left: Array, right: Array }}  parties `{ key, items, count, continued }` ; `continued` : la suite d'une catégorie commencée à gauche
 */
export function splitInventory(groups, { left, right, isReserved = () => false }) {
  const heights = groups.map(([, items]) => TITLE + items.reduce((sum, item) => sum + itemHeight(item, isReserved), 0))
  let rest = heights.reduce((sum, height) => sum + height, 0)
  let used = left
  // Au départ, tout à gauche : toujours possible. Une coupure ne compte que si la gauche reste la plus longue ; la page la plus courte gagne.
  let best = { cost: left + rest, group: groups.length, item: 0 }
  const consider = (leftEnd, rightEnd, extra, group, item) => {
    if (leftEnd >= rightEnd && leftEnd + extra < best.cost) best = { cost: leftEnd + extra, group, item }
  }

  groups.forEach(([, items], group) => {
    consider(used, right + rest, 0, group, 0)
    let part = TITLE
    items.forEach((item, index) => {
      part += itemHeight(item, isReserved)
      const kept = index + 1
      if (kept < MIN_PART || items.length - kept < MIN_PART) return
      consider(used + part, right + rest - part + TITLE, SPLIT_COST, group, kept)
    })
    used += heights[group]
    rest -= heights[group]
  })

  const whole = ([key, items]) => ({ key, items, count: items.length, continued: false })
  const before = groups.slice(0, best.group).map(whole)
  const after = groups.slice(best.group).map(whole)
  if (best.item > 0) {
    const { key, items, count } = after.shift()
    before.push({ key, items: items.slice(0, best.item), count, continued: false })
    after.unshift({ key, items: items.slice(best.item), count, continued: true })
  }
  return { left: before, right: after }
}
