import { readFileSync, existsSync, statSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

/*
  Les fichiers de `src/` qui partent dans le BUNDLE D'ENTRÉE : tout ce que `main.js` importe de façon statique, de proche en proche.
  Un `import()` (page ou bloc chargé à la demande) n'est pas suivi : c'est justement la frontière.

  Lecture du texte, sans build : ne voit que les imports écrits en clair (`import … from '…'`, `export … from '…'`), ce qui est le
  cas de tout le dépôt. Les paquets (`vue`, `notivue`…) ne sont pas suivis.
*/
export const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../../src')

const STATIC_IMPORT = /^[ \t]*(?:import|export)\s+(?:[^'"()]*?\sfrom\s+)?['"]([^'"]+)['"]/gm

const isFile = (path) => existsSync(path) && statSync(path).isFile()

function resolveImport(from, spec) {
  let base
  if (spec.startsWith('@/')) base = resolve(SRC, spec.slice(2))
  else if (spec.startsWith('.')) base = resolve(dirname(from), spec)
  else return null
  return [base, `${base}.js`, `${base}.vue`, resolve(base, 'index.js')].find(isFile) ?? null
}

export function entryFiles(start = resolve(SRC, 'main.js')) {
  const seen = new Set()
  const queue = [start]
  while (queue.length > 0) {
    const file = queue.pop()
    if (seen.has(file)) continue
    seen.add(file)
    if (!/\.(js|vue)$/.test(file)) continue
    for (const [, spec] of readFileSync(file, 'utf-8').matchAll(STATIC_IMPORT)) {
      const target = resolveImport(file, spec)
      if (target) queue.push(target)
    }
  }
  return [...seen].filter((file) => /\.(js|vue)$/.test(file)).sort()
}

// Tout nom d'icône écrit dans un fichier, quelle que soit la forme (`name="…"`, `:name="cond ? '…' : '…'"`, `icon: '…'`).
export const iconNamesIn = (file) =>
  [...new Set([...readFileSync(file, 'utf-8').matchAll(/['"]((?:bi|fa|gi|ri|si)-[a-z0-9-]+)['"]/g)].map(([, name]) => name))]
