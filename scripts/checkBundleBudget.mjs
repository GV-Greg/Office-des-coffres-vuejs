// Logique pure (aucun accès disque/réseau) — voir vite-bundle-budget.mjs pour le plugin Vite qui
// calcule les tailles réelles et appelle ces fonctions. Séparé pour rester testable sans build.

// `rawBlocks` (13/12/2026) : pour le bundle principal, le poids BRUT bloque aussi. Tant qu'il ne faisait qu'avertir, il est
// monté à 330,7 Ko PR après PR sans que rien ne s'arrête : les textes se compressent si bien que le seuil brotli ne les voit
// pas venir, alors que le navigateur doit quand même lire et exécuter chaque octet brut. Le seuil ne se relève pas : on sort
// un bloc du bundle d'entrée (voir docs/ARCHITECTURE.md, « Bundle d'entrée »).
export const BUNDLE_BUDGETS = [
  { id: 'main', pattern: /^assets\/index-.*\.js$/, label: 'bundle principal', rawMaxBytes: 300 * 1024, brotliMaxBytes: 100 * 1024, rawBlocks: true },
  { id: 'vue-vendor', pattern: /^assets\/vue-vendor-.*\.js$/, label: 'vue-vendor', rawMaxBytes: 150 * 1024, brotliMaxBytes: 50 * 1024 },
  { id: 'i18n-vendor', pattern: /^assets\/i18n-vendor-.*\.js$/, label: 'i18n-vendor', rawMaxBytes: 100 * 1024, brotliMaxBytes: 25 * 1024 },
]

// CSS : seuils resserrés après Performance #4 (nettoyage du safelist Tailwind) — le CSS est passé
// de 771,9 Ko brut / 48,8 Ko brotli à 57,8 / 8,5. Les anciens seuils (500 Ko brut / 80 Ko brotli)
// ne protégeaient plus rien : le safelist massif pouvait revenir sans déclencher la moindre
// alerte. Les nouveaux laissent environ 2,5× la taille actuelle pour la croissance normale
// (nouvelles vues, nouveaux composants), tout en attrapant immédiatement un retour du safelist
// générique, qui ferait bondir le fichier d'un ordre de grandeur.
// Régime inchangé pour le CSS : le brotli — ce qui est réellement transféré, LiteSpeed compressant
// nativement, voir Performance #1/#3 — bloque le build ; le brut avertit seulement.
export const CSS_BUDGET = { label: 'CSS total', rawMaxBytes: 150 * 1024, brotliMaxBytes: 25 * 1024 }

export function formatKo(bytes) {
  return `${(bytes / 1024).toFixed(1)} Ko`
}

// Le brotli est ce que LiteSpeed sert réellement (Performance #1/#3) : il bloque toujours le build. Le brut bloque pour un
// budget marqué `rawBlocks` (le bundle principal) et avertit seulement pour les autres.
export function evaluateJsBudgets(files) {
  const failures = []
  const warnings = []
  for (const file of files) {
    const budget = BUNDLE_BUDGETS.find((b) => b.pattern.test(file.fileName))
    if (!budget) continue

    if (file.brotliSize > budget.brotliMaxBytes) {
      failures.push(
        `${budget.label} (${file.fileName}) : ${formatKo(file.brotliSize)} brotli — budget ${formatKo(budget.brotliMaxBytes)}`
        + ` (transfert réel, ce que sert LiteSpeed)`
      )
    }
    if (file.rawSize > budget.rawMaxBytes) {
      const message = `${budget.label} (${file.fileName}) : ${formatKo(file.rawSize)} brut — budget ${formatKo(budget.rawMaxBytes)}`
      if (budget.rawBlocks) {
        failures.push(`${message} (bloquant : sortir un bloc du bundle d'entrée, le seuil ne se relève pas)`)
      } else {
        warnings.push(`${message} (pas bloquant tant que le brotli reste sous budget)`)
      }
    }
  }
  return { failures, warnings }
}

// Marge restante de chaque fichier suivi, pour le journal du build et le résumé de la CI : une marge qui fond se voit à
// chaque PR, avant le refus. Une ligne par fichier suivi présent dans le build.
export function budgetMargins(files) {
  const margins = []
  for (const budget of BUNDLE_BUDGETS) {
    const file = files.find((f) => budget.pattern.test(f.fileName))
    if (!file) continue
    margins.push({
      id: budget.id,
      label: budget.label,
      rawSize: file.rawSize,
      rawMaxBytes: budget.rawMaxBytes,
      rawMargin: budget.rawMaxBytes - file.rawSize,
      rawBlocks: Boolean(budget.rawBlocks),
      brotliSize: file.brotliSize,
      brotliMaxBytes: budget.brotliMaxBytes,
      brotliMargin: budget.brotliMaxBytes - file.brotliSize,
    })
  }
  return margins
}

// Tableau Markdown des marges (résumé de la CI). « bloque » ou « avertit » dit ce que fait un dépassement du brut.
export function formatMarginsMarkdown(margins) {
  const rows = margins.map((m) =>
    `| ${m.label} | ${formatKo(m.rawSize)} / ${formatKo(m.rawMaxBytes)} | **${formatKo(m.rawMargin)}** (${m.rawBlocks ? 'bloque' : 'avertit'})`
    + ` | ${formatKo(m.brotliSize)} / ${formatKo(m.brotliMaxBytes)} | **${formatKo(m.brotliMargin)}** (bloque) |`)
  return [
    '### Budget du bundle',
    '',
    '| Fichier | Brut / seuil | Marge brut | Brotli / seuil | Marge brotli |',
    '|---|---|---|---|---|',
    ...rows,
    '',
  ].join('\n')
}

export function evaluateCssBudget({ rawSize, brotliSize }) {
  const failures = []
  const warnings = []

  if (brotliSize > CSS_BUDGET.brotliMaxBytes) {
    failures.push(
      `${CSS_BUDGET.label} : ${formatKo(brotliSize)} brotli — budget ${formatKo(CSS_BUDGET.brotliMaxBytes)}`
      + ` (transfert réel, ce que sert LiteSpeed)`
    )
  }
  if (rawSize > CSS_BUDGET.rawMaxBytes) {
    warnings.push(
      `${CSS_BUDGET.label} : ${formatKo(rawSize)} brut — budget ${formatKo(CSS_BUDGET.rawMaxBytes)}`
      + ` (dette connue — pas bloquant tant que le brotli reste sous budget)`
    )
  }

  return { failures, warnings }
}
