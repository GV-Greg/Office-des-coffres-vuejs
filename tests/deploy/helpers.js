// Aides des tests de l'action d'envoi : un dossier local jetable et un faux serveur en mémoire.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname } from 'node:path'

export function makeTree(files) {
  const dir = mkdtempSync(`${tmpdir()}/odc-tree-`)
  writeTree(dir, files)
  return dir
}

/** Remplace le contenu du dossier par `files` (chemin → texte). */
export function writeTree(dir, files) {
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(`${dir}/${name}`), { recursive: true })
    writeFileSync(`${dir}/${name}`, content)
  }
}

export const removeTree = (dir) => rmSync(dir, { recursive: true, force: true })

/**
 * Faux serveur : mêmes règles que le vrai serveur sur ce qui compte ici (renommage par-dessus un fichier
 * existant accepté, suppression d'un absent ou d'un dossier non vide refusée en « 550 »).
 * `interruptAt` : la n-ième opération n'est pas exécutée et l'envoi s'arrête (coupure).
 */
export function createFakeServer(initial = {}, { interruptAt = Infinity } = {}) {
  const files = new Map(Object.entries(initial))
  const folders = new Set()
  const executed = []
  let count = 0

  const result = (op, code = 0) => ({ op, code, message: '', absent: code !== 0 })

  return {
    files,
    folders,
    executed,
    get operationCount() { return count },
    interruptAt(n) { interruptAt = n },
    transport: {
      async run(ops) {
        const out = []
        for (const op of ops) {
          if (++count >= interruptAt) throw new Error('connexion coupée')
          executed.push(op)
          switch (op.kind) {
            case 'download':
              if (!files.has(op.remote)) { out.push(result(op, 78)); break }
              writeFileSync(op.local, files.get(op.remote))
              out.push(result(op))
              break
            case 'upload':
              files.set(op.remote, readFileSync(op.local, 'utf8'))
              out.push(result(op))
              break
            case 'replace':
              files.set(op.temp, readFileSync(op.local, 'utf8'))
              files.set(op.remote, files.get(op.temp))
              files.delete(op.temp)
              out.push(result(op))
              break
            case 'mkdir':
              folders.add(op.remote)
              out.push(result(op))
              break
            case 'delete':
              if (files.delete(op.remote)) out.push(result(op))
              else out.push(result(op, 21))
              break
            case 'rmdir': {
              const occupied = [...files.keys()].some((name) => name.startsWith(`${op.remote}/`))
              if (occupied || !folders.delete(op.remote)) out.push(result(op, 21))
              else out.push(result(op))
              break
            }
            default:
              throw new Error(`opération inconnue : ${op.kind}`)
          }
        }
        return out
      },
    },
  }
}

export const baseInputs = (localDir, overrides = {}) => ({
  localDir,
  serverDir: 'front/',
  stateName: '.ftp-deploy-sync-state.json',
  exclude: [],
  lastFiles: [],
  connections: 4,
  dryRun: false,
  allowMissingState: false,
  ...overrides,
})

/** Contenus du serveur sans le fichier d'état, pour les comparer à un dossier local. */
export function siteOf(server, serverDir = 'front/') {
  return Object.fromEntries([...server.files].filter(([name]) => !name.endsWith('.ftp-deploy-sync-state.json'))
    .map(([name, content]) => [name.slice(serverDir.length), content]))
}
