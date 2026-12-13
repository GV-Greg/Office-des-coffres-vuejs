// @vitest-environment node
// Logique pure (aucun accès disque/zlib ici) — voir README, section Tests.
import { describe, it, expect } from 'vitest'
import { evaluateJsBudgets, evaluateCssBudget, budgetMargins, formatMarginsMarkdown, BUNDLE_BUDGETS, CSS_BUDGET } from '../../scripts/checkBundleBudget.mjs'

describe('evaluateJsBudgets', () => {
  it('ne remonte rien pour des fichiers sous les deux budgets', () => {
    const { failures, warnings } = evaluateJsBudgets([
      { fileName: 'assets/index-abc123.js', rawSize: 250 * 1024, brotliSize: 90 * 1024 },
      { fileName: 'assets/vue-vendor-abc123.js', rawSize: 140 * 1024, brotliSize: 45 * 1024 },
      { fileName: 'assets/i18n-vendor-abc123.js', rawSize: 60 * 1024, brotliSize: 18 * 1024 },
    ])
    expect(failures).toEqual([])
    expect(warnings).toEqual([])
  })

  it('bundle principal : REFUSE un poids brut au-dessus de 300 Ko, même si le brotli reste sous budget', () => {
    // L'état d'avant le 13/12/2026 : 330,7 Ko brut, 88,6 Ko brotli, qui ne faisait qu'avertir.
    const { failures, warnings } = evaluateJsBudgets([
      { fileName: 'assets/index-abc123.js', rawSize: Math.round(330.7 * 1024), brotliSize: Math.round(88.6 * 1024) },
    ])
    expect(failures).toHaveLength(1)
    expect(failures[0]).toContain('bundle principal')
    expect(failures[0]).toContain('330.7 Ko brut')
    expect(warnings).toEqual([])
  })

  it('bundle principal : le seuil brut est 300 Ko, bloquant, et la borne elle-même passe', () => {
    const main = BUNDLE_BUDGETS.find((b) => b.id === 'main')
    expect(main.rawMaxBytes).toBe(300 * 1024)
    expect(main.rawBlocks).toBe(true)
    expect(evaluateJsBudgets([{ fileName: 'assets/index-a.js', rawSize: 300 * 1024, brotliSize: 1 }]).failures).toEqual([])
    expect(evaluateJsBudgets([{ fileName: 'assets/index-a.js', rawSize: 300 * 1024 + 1, brotliSize: 1 }]).failures).toHaveLength(1)
  })

  it('les autres fichiers suivis : un poids brut au-dessus du budget avertit sans échouer', () => {
    const { failures, warnings } = evaluateJsBudgets([
      { fileName: 'assets/vue-vendor-abc123.js', rawSize: 160 * 1024, brotliSize: 45 * 1024 },
    ])
    expect(failures).toEqual([])
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain('vue-vendor')
  })

  it('remonte un échec si le poids brotli dépasse le budget, même si le brut passe', () => {
    const { failures } = evaluateJsBudgets([
      { fileName: 'assets/vue-vendor-abc123.js', rawSize: 100 * 1024, brotliSize: 60 * 1024 },
    ])
    expect(failures).toHaveLength(1)
    expect(failures[0]).toContain('vue-vendor')
  })

  it('remonte un échec si le chunk i18n dépasse son budget brotli', () => {
    const { failures } = evaluateJsBudgets([
      { fileName: 'assets/i18n-vendor-abc123.js', rawSize: 80 * 1024, brotliSize: 26 * 1024 },
    ])
    expect(failures).toHaveLength(1)
    expect(failures[0]).toContain('i18n-vendor')
  })

  it('ignore les fichiers qui ne matchent aucun budget suivi', () => {
    const { failures, warnings } = evaluateJsBudgets([
      { fileName: 'assets/EconomyMines-abc123.js', rawSize: 999 * 1024, brotliSize: 999 * 1024 },
    ])
    expect(failures).toEqual([])
    expect(warnings).toEqual([])
  })

  it('les budgets couvrent bien main, vue-vendor et i18n-vendor', () => {
    expect(BUNDLE_BUDGETS.map((b) => b.id)).toEqual(['main', 'vue-vendor', 'i18n-vendor'])
  })
})

describe('budgetMargins (marge affichée au build et dans le résumé de la CI)', () => {
  const files = [
    { fileName: 'assets/index-abc123.js', rawSize: 250 * 1024, brotliSize: 60 * 1024 },
    { fileName: 'assets/vue-vendor-abc123.js', rawSize: 110 * 1024, brotliSize: 40 * 1024 },
    { fileName: 'assets/EconomyMines-abc123.js', rawSize: 999 * 1024, brotliSize: 999 * 1024 },
  ]

  it('donne la marge brute et brotli de chaque fichier suivi présent, et rien pour les autres', () => {
    const margins = budgetMargins(files)
    expect(margins.map((m) => m.id)).toEqual(['main', 'vue-vendor'])
    expect(margins[0]).toMatchObject({ rawMargin: 50 * 1024, brotliMargin: 40 * 1024, rawBlocks: true })
    expect(margins[1]).toMatchObject({ rawMargin: 40 * 1024, brotliMargin: 10 * 1024, rawBlocks: false })
  })

  it('une marge négative reste lisible (le résumé dit de combien on dépasse)', () => {
    const [main] = budgetMargins([{ fileName: 'assets/index-a.js', rawSize: 310 * 1024, brotliSize: 60 * 1024 }])
    expect(main.rawMargin).toBe(-10 * 1024)
    expect(formatMarginsMarkdown([main])).toContain('**-10.0 Ko** (bloque)')
  })

  it('le tableau du résumé nomme le fichier, sa marge, et ce que fait un dépassement du brut', () => {
    const markdown = formatMarginsMarkdown(budgetMargins(files))
    expect(markdown).toContain('### Budget du bundle')
    expect(markdown).toContain('| bundle principal | 250.0 Ko / 300.0 Ko | **50.0 Ko** (bloque) | 60.0 Ko / 100.0 Ko | **40.0 Ko** (bloque) |')
    expect(markdown).toContain('| vue-vendor | 110.0 Ko / 150.0 Ko | **40.0 Ko** (avertit)')
  })
})

describe('evaluateCssBudget', () => {
  it('aucun échec ni avertissement sous les deux budgets', () => {
    const { failures, warnings } = evaluateCssBudget({ rawSize: 60 * 1024, brotliSize: 9 * 1024 })
    expect(failures).toEqual([])
    expect(warnings).toEqual([])
  })

  it('avertit (sans échouer) si le brut dépasse mais le brotli reste sous budget', () => {
    const { failures, warnings } = evaluateCssBudget({ rawSize: 200 * 1024, brotliSize: 20 * 1024 })
    expect(failures).toEqual([])
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain('dette connue')
  })

  it('échoue si le brotli dépasse le budget, quel que soit le brut', () => {
    const { failures } = evaluateCssBudget({ rawSize: 100 * 1024, brotliSize: 30 * 1024 })
    expect(failures).toHaveLength(1)
    expect(failures[0]).toContain('CSS total')
  })

  // Garde-fou de non-régression du nettoyage Tailwind (Performance #4) : un safelist générique
  // qui reviendrait ferait repasser le CSS bien au-dessus de ces seuils.
  it('attrape un retour du safelist générique (ordre de grandeur pré-#4)', () => {
    const { failures } = evaluateCssBudget({ rawSize: 770 * 1024, brotliSize: 49 * 1024 })
    expect(failures).toHaveLength(1)
    expect(failures[0]).toContain('CSS total')
  })

  it('reflète les seuils documentés de la stratégie de performance', () => {
    expect(CSS_BUDGET.rawMaxBytes).toBe(150 * 1024)
    expect(CSS_BUDGET.brotliMaxBytes).toBe(25 * 1024)
  })
})
