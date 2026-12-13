import { appendFileSync } from 'node:fs'
import { brotliCompressSync } from 'node:zlib'
import { evaluateJsBudgets, evaluateCssBudget, budgetMargins, formatMarginsMarkdown, formatKo } from './checkBundleBudget.mjs'

// Performance #8 : échoue le build si un chunk JS suivi dépasse son budget brotli, ou si le bundle principal dépasse son
// budget brut ; avertit (sans bloquer) sur le poids brut des autres fichiers et du CSS. Lit directement le contenu en mémoire
// depuis `bundle` (writeBundle) plutôt que de relire dist/ sur disque — pas de course possible
// avec l'écriture des fichiers.
export function bundleBudgetPlugin() {
  return {
    name: 'bundle-budget-check',
    apply: 'build',
    writeBundle(_options, bundle) {
      const jsFiles = []
      let cssRawSize = 0
      let cssBrotliSize = 0

      for (const [fileName, output] of Object.entries(bundle)) {
        const content = output.type === 'chunk' ? output.code : output.source
        if (content == null) continue

        const buffer = Buffer.isBuffer(content) ? content : Buffer.from(content)
        const rawSize = buffer.length
        const brotliSize = brotliCompressSync(buffer).length

        if (fileName.endsWith('.css')) {
          cssRawSize += rawSize
          cssBrotliSize += brotliSize
        } else if (fileName.endsWith('.js')) {
          jsFiles.push({ fileName, rawSize, brotliSize })
        }
      }

      const { failures: jsFailures, warnings: jsWarnings } = evaluateJsBudgets(jsFiles)
      const { failures: cssFailures, warnings: cssWarnings } = evaluateCssBudget({
        rawSize: cssRawSize,
        brotliSize: cssBrotliSize,
      })

      // Marge restante : toujours affichée, et écrite dans le résumé de la CI quand GitHub en fournit un (avant un refus
      // éventuel, pour que le résumé dise de combien on dépasse).
      const margins = budgetMargins(jsFiles)
      for (const m of margins) {
        console.log(`Budget bundle — ${m.label} : marge ${formatKo(m.rawMargin)} brut, ${formatKo(m.brotliMargin)} brotli`)
      }
      if (process.env.GITHUB_STEP_SUMMARY && margins.length > 0) {
        appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${formatMarginsMarkdown(margins)}\n`)
      }

      for (const warning of [...jsWarnings, ...cssWarnings]) {
        console.warn(`⚠️  Budget bundle (avertissement) : ${warning}`)
      }

      const failures = [...jsFailures, ...cssFailures]
      if (failures.length > 0) {
        throw new Error(
          `Budget bundle dépassé :\n${failures.map((f) => `  - ${f}`).join('\n')}`
        )
      }
    },
  }
}
