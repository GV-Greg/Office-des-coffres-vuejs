// Ce que la commande `pin` laisse au runner pour `curl` (scripts/maintenance.sh du backend), sans rien écrire dans un journal.
//
// `curl` vérifie lui-même la chaîne et le nom sur le port 21, comme pour l'envoi : il lui faut les intermédiaires de la chaîne vérifiée
// (le port 21 n'envoie que la feuille) et le nom que le certificat porte (adresse de connexion, ou nom de la machine d'hébergement).
// Deux fichiers dans un dossier créé pour l'occasion, lisibles par le seul compte du runner ; leurs chemins sont les seules sorties de
// l'action : le nom, lui, ne passe jamais par une sortie (une sortie dérivée d'un secret est écartée par GitHub, et se lirait au journal).
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { toPem } from './certificate.mjs'

/**
 * @param {{ name: string, intermediates: Buffer[], base?: string }} trust
 * @returns {{ dir: string, chainFile: string | null, nameFile: string }}
 */
export function writeTrustFiles({ name, intermediates, base = process.env.RUNNER_TEMP || tmpdir() }) {
  const dir = mkdtempSync(join(base, 'odc-trust-'))
  const nameFile = join(dir, 'name')
  writeFileSync(nameFile, `${name}\n`, { mode: 0o600 })
  let chainFile = null
  if (intermediates.length) {
    chainFile = join(dir, 'chain.pem')
    writeFileSync(chainFile, toPem(intermediates), { mode: 0o600 })
  }
  return { dir, chainFile, nameFile }
}
