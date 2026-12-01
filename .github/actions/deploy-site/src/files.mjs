// Fichiers locaux, fichier d'état et différences. Même format et mêmes règles que l'action d'envoi
// remplacée, pour qu'un retour à elle reste possible sans rien reprendre.
import { createHash } from 'node:crypto'
import { lstatSync, readdirSync, readFileSync } from 'node:fs'

export const STATE_VERSION = '1.0.0'
export const STATE_DESCRIPTION = 'DO NOT DELETE THIS FILE. This file is used to keep track of which files have been synced in the most recent deployment. If you delete this file a resync will need to be done (which can take a while)'

/** Suffixe des fichiers provisoires : un remplacement s'écrit sous ce nom puis se renomme. */
export const TEMP_SUFFIX = '.odc-tmp'

export const tempName = (name) => name + TEMP_SUFFIX

const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')

/**
 * Parcourt le dossier local. Les chemins sont relatifs, séparés par « / », sans barre finale ; les
 * dossiers figurent aussi, comme dans l'état de l'action remplacée. Un dossier exclu n'est pas parcouru.
 * @returns {Array<{type: 'file'|'folder', name: string, size?: number, hash?: string}>}
 */
export function scanLocal(dir, isExcluded, warn = () => {}) {
  const records = []
  const walk = (relative) => {
    for (const entry of readdirSync(relative ? `${dir}/${relative}` : dir, { withFileTypes: true })) {
      const name = relative ? `${relative}/${entry.name}` : entry.name
      const full = `${dir}/${name}`
      if (entry.isSymbolicLink()) {
        warn(`Lien symbolique ignoré : « ${name} ».`)
        continue
      }
      if (entry.isDirectory()) {
        if (isExcluded(name, true)) continue
        records.push({ type: 'folder', name })
        walk(name)
      } else if (entry.isFile()) {
        if (isExcluded(name, false)) continue
        records.push({ type: 'file', name, size: lstatSync(full).size, hash: sha256(full) })
      }
    }
  }
  walk('')
  return records
}

export function serializeState(records, now = Date.now()) {
  return JSON.stringify({ description: STATE_DESCRIPTION, version: STATE_VERSION, generatedTime: now, data: records }, undefined, 4)
}

export function parseState(text) {
  let state
  try {
    state = JSON.parse(text)
  } catch {
    throw new Error("Le fichier d'état du serveur est illisible : rien n'est envoyé.")
  }
  const valid = state && state.version === STATE_VERSION && Array.isArray(state.data)
    && state.data.every((r) => r && typeof r.name === 'string' && (r.type === 'folder' || (r.type === 'file' && typeof r.hash === 'string')))
  if (!valid) throw new Error("Le fichier d'état du serveur n'a pas la forme attendue : rien n'est envoyé.")
  return state.data
}

const depth = (name) => name.split('/').length
const byPath = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)

/**
 * Différences entre le dossier local et l'état du serveur (déjà débarrassé de ce qui est exclu).
 * Un fichier n'est supprimé que s'il figure dans l'état : jamais un fichier ajouté à la main.
 */
export function computePlan(local, server, { lastFiles = [] } = {}) {
  const serverByName = new Map(server.map((r) => [r.name, r]))
  const localByName = new Map(local.map((r) => [r.name, r]))
  const plan = { mkdirs: [], created: [], replaced: [], deletedFiles: [], deletedFolders: [], same: 0 }

  for (const record of local) {
    const known = serverByName.get(record.name)
    if (!known) {
      ;(record.type === 'folder' ? plan.mkdirs : plan.created).push(record)
    } else if (known.type === 'folder' && record.type === 'folder' && known.hash === '') {
      plan.mkdirs.push(record) // dossier peut-être retiré par un envoi interrompu : on le recrée (sans effet s'il existe)
    } else if (known.type !== record.type) {
      throw new Error(`« ${record.name} » est un ${record.type === 'file' ? 'fichier' : 'dossier'} ici et un ${known.type === 'file' ? 'fichier' : 'dossier'} sur le serveur : rien n'est envoyé.`)
    } else if (record.type === 'file' && known.hash !== record.hash) {
      plan.replaced.push(record)
    } else {
      plan.same++
    }
  }
  for (const record of server) {
    if (localByName.has(record.name)) continue
    ;(record.type === 'folder' ? plan.deletedFolders : plan.deletedFiles).push(record)
  }

  plan.mkdirs.sort((a, b) => depth(a.name) - depth(b.name) || byPath(a, b))
  plan.deletedFolders.sort((a, b) => depth(b.name) - depth(a.name) || byPath(a, b))
  for (const key of ['created', 'replaced', 'deletedFiles']) plan[key].sort(byPath)

  // Les fichiers désignés partent en dernier : tant qu'ils ne sont pas remplacés, le site sert
  // l'ancienne version complète (au frontend, index.html).
  const last = new Set(lastFiles)
  plan.lastCreated = plan.created.filter((r) => last.has(r.name))
  plan.lastReplaced = plan.replaced.filter((r) => last.has(r.name))
  plan.created = plan.created.filter((r) => !last.has(r.name))
  plan.replaced = plan.replaced.filter((r) => !last.has(r.name))
  return plan
}

export const hasChanges = (plan) => plan.mkdirs.length + plan.created.length + plan.replaced.length + plan.lastCreated.length
  + plan.lastReplaced.length + plan.deletedFiles.length + plan.deletedFolders.length > 0

/**
 * L'état écrit AVANT le premier transfert. Un envoi interrompu laisse ainsi un état honnête : tout
 * ce que l'envoi allait toucher porte une empreinte vide (« incertain »).
 *  - fichier nouveau ou remplacé : sera renvoyé même si le dépôt est revenu entre-temps à son contenu
 *    d'avant (annulation d'un commit) ;
 *  - fichier ou dossier à supprimer : peut déjà l'être, il sera renvoyé si le dépôt le reprend ;
 *  - dossier nouveau : sera recréé ; un fichier nouveau envoyé puis retiré du dépôt reste suivi, donc supprimé ;
 *  - noms provisoires : un reste d'envoi interrompu sera supprimé.
 * Même format que l'action remplacée : pour elle, une empreinte vide est une différence.
 */
export function intentionState(local, plan) {
  const uncertain = new Set([...plan.mkdirs, ...plan.created, ...plan.replaced, ...plan.lastCreated, ...plan.lastReplaced].map((r) => r.name))
  const records = local.map((r) => (uncertain.has(r.name) ? { ...r, hash: '' } : r))
  for (const r of [...plan.replaced, ...plan.lastReplaced]) records.push({ type: 'file', name: tempName(r.name), size: 0, hash: '' })
  records.push(...[...plan.deletedFiles, ...plan.deletedFolders].map((r) => ({ ...r, hash: '' })))
  return records
}
