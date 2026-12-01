// Envoi des seuls fichiers modifiés, dans un ordre qui ne sert jamais un site à moitié mis à jour.
//
// Ordre : état d'intention → dossiers → fichiers nouveaux → remplacements → fichiers désignés
// (au frontend, index.html) → retraits → état final. Les anciens fichiers ne sont donc jamais
// retirés avant que la nouvelle page soit en place.
//
// Règle de suppression (identique à celle de l'action remplacée, en plus stricte pour les dossiers) :
// seul est supprimé ce qui figure dans l'état, n'est pas exclu et n'existe plus localement. Jamais
// un fichier exclu, jamais un fichier ajouté à la main, et un dossier n'est retiré que vide.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { computePlan, hasChanges, intentionState, parseState, scanLocal, serializeState, tempName } from './files.mjs'
import { createExcluder, DEFAULT_EXCLUDES } from './glob.mjs'

/**
 * @param {object} inputs  voir inputs.mjs
 * @param {{transport: {run: Function}, log?: Function, now?: () => number}} deps
 */
export async function deploy(inputs, { transport, log = console.log, now = Date.now }) {
  const started = now()
  const excluded = createExcluder(inputs.exclude.length ? inputs.exclude : DEFAULT_EXCLUDES)
  const remote = (name) => inputs.serverDir + name

  const local = scanLocal(inputs.localDir, excluded, log)
  if (!local.some((r) => r.type === 'file')) throw new Error(`Aucun fichier à envoyer dans « ${inputs.localDir} » : rien n'est envoyé.`)

  const work = mkdtempSync(`${tmpdir()}/odc-deploy-`)
  try {
    // État du serveur
    const statePath = `${work}/server-state.json`
    const [downloaded] = await transport.run([{ kind: 'download', remote: remote(inputs.stateName), local: statePath }])
    let server
    const firstPublish = downloaded.absent
    if (downloaded.absent) {
      if (!inputs.allowMissingState) {
        throw new Error(`Fichier d'état absent sur le serveur (« ${remote(inputs.stateName)} ») : rien n'est envoyé. Un premier envoi se demande explicitement (allow-missing-state).`)
      }
      log("Fichier d'état absent : premier envoi, tout sera envoyé.")
      server = []
    } else {
      server = parseState(readFileSync(statePath, 'utf8'))
    }

    // Ce qui est exclu n'existe pas pour nous, côté serveur non plus : jamais supprimé.
    const tracked = server.filter((r) => !excluded(r.name, r.type === 'folder'))
    const plan = computePlan(local, tracked, { lastFiles: inputs.lastFiles })

    log('----------------------------------------------------------------')
    log(`Fichiers locaux : ${local.length} · suivis sur le serveur : ${tracked.length} · inchangés : ${plan.same}`)
    const sent = [...plan.created, ...plan.lastCreated]
    const replaced = [...plan.replaced, ...plan.lastReplaced]
    for (const r of plan.mkdirs) log(`creating folder "${r.name}/"`)
    for (const r of sent) log(`uploading "${r.name}"`)
    for (const r of replaced) log(`replacing "${r.name}"`)
    for (const r of plan.deletedFiles) log(`removing "${r.name}"`)
    for (const r of plan.deletedFolders) log(`removing folder "${r.name}/"`)
    const operations = plan.mkdirs.length + sent.length + replaced.length + plan.deletedFiles.length + plan.deletedFolders.length
    log(`Opérations : ${operations}`)

    if (inputs.dryRun) {
      log('Essai à blanc : rien n\'a été écrit sur le serveur.')
      return { operations, plan }
    }
    if (!hasChanges(plan)) {
      log('Rien à envoyer : le serveur est à jour.')
      return { operations: 0, plan }
    }

    const putState = async (records) => {
      const file = `${work}/state-to-send.json`
      writeFileSync(file, serializeState(records, now()))
      const name = remote(inputs.stateName)
      await transport.run([{ kind: 'replace', local: file, remote: name, temp: tempName(name) }])
    }
    const upload = (r) => ({ kind: 'upload', local: `${inputs.localDir}/${r.name}`, remote: remote(r.name) })
    const replace = (r) => ({ kind: 'replace', local: `${inputs.localDir}/${r.name}`, remote: remote(r.name), temp: remote(tempName(r.name)) })

    // Premier envoi : le dossier du serveur (et ceux qui le portent) peut ne pas exister encore.
    if (firstPublish) {
      const parts = inputs.serverDir.split('/').filter(Boolean)
      await transport.run(parts.map((_, i) => ({ kind: 'mkdir', remote: parts.slice(0, i + 1).join('/') })))
    }

    await putState(intentionState(local, plan))
    // Les dossiers d'abord ; puis fichiers nouveaux et remplacés, qui ne dépendent pas les uns des autres,
    // sur plusieurs connexions ; puis les fichiers désignés (index.html), seuls ; puis les retraits.
    const parallel = inputs.connections
    const timed = async (label, ops, options) => {
      if (!ops.length) return []
      const began = now()
      const results = await transport.run(ops, options)
      log(`${label} : ${ops.length} opération(s) en ${((now() - began) / 1000).toFixed(1)} s`)
      return results
    }
    await timed('Dossiers', plan.mkdirs.map((r) => ({ kind: 'mkdir', remote: remote(r.name) })))
    await timed('Fichiers', [...plan.created.map(upload), ...plan.replaced.map(replace)], { parallel })
    await timed('Fichiers désignés', [...plan.lastCreated.map(upload), ...plan.lastReplaced.map(replace)])
    await timed('Retraits', plan.deletedFiles.map((r) => ({ kind: 'delete', remote: remote(r.name) })), { parallel })
    const kept = (await timed('Dossiers retirés', plan.deletedFolders.map((r) => ({ kind: 'rmdir', remote: remote(r.name) })))).filter((r) => r.absent)
    if (kept.length) log(`${kept.length} dossier(s) conservé(s) (non vides ou déjà absents) : on n'efface jamais ce qui n'est pas suivi.`)

    await putState(local)
    log('----------------------------------------------------------------')
    log(`Envoi terminé : ${sent.length} nouveau(x), ${replaced.length} remplacé(s), ${plan.deletedFiles.length} retiré(s), en ${((now() - started) / 1000).toFixed(1)} s.`)
    return { operations, plan }
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}
