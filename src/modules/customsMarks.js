/*
  Les marques des listes rouge et verte dans un bilan de défense (Registre et Table des douanes). Un personnage compte UNE fois, même s'il
  est à la fois habitant, croisé en chemin, membre d'un groupe ou chef d'armée (Greg, 16/12/2026) ; comme côté serveur, deux pseudos qui ne
  diffèrent que par la casse sont le même. La couleur vient du serveur : rien n'est comparé aux listes ici. Logique pure.
*/

/** Combien de personnages DIFFÉRENTS portent cette couleur. */
export const countMarked = (entries, colour) => new Set(entries.filter(e => e.colour === colour).map(e => e.pseudo.toLowerCase())).size

/** Tous les personnages vus dans un bilan : habitants, visions, groupes, chefs d'armée. Les arrivées sont déjà des habitants, les départs ne sont plus là. */
export function seenInReport(sections) {
  const { guet, visions, armies_groups: block } = sections ?? {}
  return [
    ...(guet?.villagers ?? []),
    ...(visions?.entries ?? []).flatMap(entry => [...(entry.singles ?? []), ...(entry.groups ?? []).flat()]),
    ...(block?.groups ?? []).flatMap(group => group.members ?? []),
    ...(block?.armies ?? []).map(army => army.commander),
  ]
}

/** Un groupe qui contient un personnage de la liste rouge : il reste visible, quel que soit son type. */
export const hasRedMember = group => (group.members ?? []).some(member => member.colour === 'red')
