// Comparaison d'une analyse axe-core à sa référence (`axe.baseline.json`). La référence compte, par page et par
// règle, les éléments en défaut : un élément de plus ou une règle nouvelle est refusé ; un défaut corrigé ne
// l'est pas. On compte plutôt que de retenir les sélecteurs, qui changent dès qu'une page est réarrangée.
export function resumer(violations) {
  return Object.fromEntries(violations.map((v) => [v.id, v.nodes.length]).sort(([a], [b]) => a.localeCompare(b)))
}

export function nouveautes(reference, violations) {
  return violations
    .filter((v) => v.nodes.length > (reference?.[v.id] ?? 0))
    .map((v) => ({
      regle: v.id,
      gravite: v.impact,
      reference: reference?.[v.id] ?? 0,
      releve: v.nodes.length,
      aide: v.helpUrl,
      elements: v.nodes.map((n) => n.target.join(' ')),
    }))
}
