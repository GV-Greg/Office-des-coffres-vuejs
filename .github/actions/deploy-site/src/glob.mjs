// Motifs d'exclusion : reproduit `multimatch(chemin, motifs, { matchBase: true, dot: true })`, ce
// qu'utilise l'action d'envoi remplacée, sans aucune dépendance.
//
// Les dossiers se présentent avec une barre finale (« assets/ »), comme dans la bibliothèque.
// Seuls `*`, `?` et `**` sont gérés ; tout autre caractère spécial est refusé plutôt que mal
// interprété en silence.

const GLOBSTAR = Symbol('globstar')
const UNSUPPORTED = /[{}[\]()!+@\\]/

function compileSegment(segment) {
  if (segment === '**') return GLOBSTAR
  if (!/[*?]/.test(segment)) return segment
  const source = [...segment].map((char) => (char === '*' ? '[^/]*' : char === '?' ? '[^/]' : char.replace(/[.+^${}()|[\]\\]/g, '\\$&'))).join('')
  return new RegExp(`^${source}$`)
}

export function compilePattern(pattern) {
  if (!pattern || UNSUPPORTED.test(pattern)) {
    throw new Error(`Motif d'exclusion non géré : « ${pattern} » (seuls *, ? et ** sont reconnus).`)
  }
  return pattern.split('/').map(compileSegment)
}

// Port de `matchOne` de minimatch, option `dot` active.
function matchOne(file, pattern) {
  let fi = 0
  let pi = 0
  const fl = file.length
  const pl = pattern.length

  for (; fi < fl && pi < pl; fi++, pi++) {
    const p = pattern[pi]
    const f = file[fi]

    if (p === GLOBSTAR) {
      let fr = fi
      const pr = pi + 1
      if (pr === pl) {
        for (; fi < fl; fi++) {
          if (file[fi] === '.' || file[fi] === '..') return false
        }
        return true
      }
      while (fr < fl) {
        const swallowed = file[fr]
        if (matchOne(file.slice(fr), pattern.slice(pr))) return true
        if (swallowed === '.' || swallowed === '..') break
        fr++
      }
      return false
    }

    const hit = typeof p === 'string' ? f === p : p.test(f)
    if (!hit) return false
  }

  if (fi === fl && pi === pl) return true
  if (fi === fl) return false
  // Motif épuisé, il reste le dernier segment vide d'un dossier (« a/* » doit reconnaître « a/b/ »).
  return fi === fl - 1 && file[fi] === ''
}

/** @param {string[]} patterns @returns {(path: string, isDirectory: boolean) => boolean} */
export function createExcluder(patterns) {
  const compiled = patterns.map(compilePattern)
  return (path, isDirectory) => {
    const segments = (path + (isDirectory ? '/' : '')).split('/')
    // matchBase : un motif d'un seul segment vise le nom du fichier ou du dossier, où qu'il soit.
    let base = segments[segments.length - 1]
    for (let i = segments.length - 2; !base && i >= 0; i--) base = segments[i]
    return compiled.some((pattern) => matchOne(pattern.length === 1 ? [base] : segments, pattern))
  }
}

export const DEFAULT_EXCLUDES = ['**/.git*', '**/.git*/**', '**/node_modules/**']
