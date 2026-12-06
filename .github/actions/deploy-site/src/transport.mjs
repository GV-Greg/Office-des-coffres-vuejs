// Transferts par `curl`, chiffrement obligatoire, certificat VÉRIFIÉ par `curl` lui-même et clé du serveur épinglée.
//
// - `curl` vérifie la chaîne et le nom du certificat (jamais `insecure`). Le certificat du serveur de fichiers porte le nom de la
//   machine d'hébergement, pas l'adresse de connexion : l'adresse du fichier de configuration est ce nom (`ctx.name`) et `connect-to`
//   renvoie la connexion vers l'adresse réelle. Le port 21 n'envoie pas les certificats intermédiaires : `ctx.cacert` (un fichier
//   PEM) porte ceux de la chaîne vérifiée par certificate.mjs, dont `curl` complète la chaîne.
// - Les identifiants passent par l'entrée standard (`--config -`), jamais par la ligne de commande.
// - Une seule exécution de `curl` enchaîne plusieurs opérations (sections séparées par `next`) ; le
//   code de sortie et le message de chacune sont lus dans `write-out`.
// - Tous les chemins partent de la racine du compte.
// - La clé épinglée est contrôlée à CHAQUE connexion, celles des données comprises, et un refus
//   survient avant tout identifiant (essai du 01/12/2026 sur le serveur de production).
import { spawn } from 'node:child_process'

// ⚠️ Jamais de « @ » en tête : `write-out` y lirait le format dans un fichier.
export const MARK = 'ODC-RESULT'
const BATCH = 100
const PARALLEL_BATCH = 20 // en parallèle, des lots plus courts : la connexion ouverte pour un lot est amortie, le travail mieux réparti
const ATTEMPTS = 3

/** Sorties de curl qui ne se rejouent pas : clé refusée, identifiants refusés, certificat refusé. */
const FATAL = new Set([90, 67, 60, 51, 58, 59])

const quoteValue = (value) => `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/')

/** Ce qu'une opération peut renvoyer sans être une erreur. */
const TOLERATED = {
  mkdir: (r) => r.code === 21, // existe déjà
  delete: (r) => r.code === 21, // déjà absent (550)
  rmdir: (r) => r.code === 21, // absent, ou non vide : on n'efface jamais ce qui n'est pas suivi
  download: (r) => r.code === 78 || r.code === 9, // fichier ou dossier absent
}

export function buildConfig(ctx, ops) {
  const name = ctx.name || ctx.host // le nom que le certificat porte
  const base = `ftp://${name}${ctx.port === 21 ? '' : `:${ctx.port}`}/`
  const common = [
    `user = ${quoteValue(`${ctx.username}:${ctx.password}`)}`,
    'ssl-reqd',
    ...(ctx.cacert ? [`cacert = ${quoteValue(ctx.cacert)}`] : []),
    ...(name !== ctx.host ? [`connect-to = ${quoteValue(`${name}:${ctx.port}:${ctx.host}:${ctx.port}`)}`] : []),
    `pinnedpubkey = ${quoteValue(ctx.pin)}`,
    'proto = "=ftp"',
    'ftp-method = nocwd',
    'silent',
    'connect-timeout = 20',
    'max-time = 600',
    `write-out = "${MARK} %{exitcode} %{errormsg}\\n"`,
  ]
  const sections = ops.map((op) => {
    const lines = [...common]
    switch (op.kind) {
      case 'upload': // fichier nouveau : jamais lu avant d'être entièrement écrit
        lines.push(`url = ${quoteValue(base + encodePath(op.remote))}`, `upload-file = ${quoteValue(op.local)}`)
        break
      case 'replace': // sous un nom provisoire, puis renommé par-dessus : jamais servi à moitié écrit
        lines.push(`url = ${quoteValue(base + encodePath(op.temp))}`, `upload-file = ${quoteValue(op.local)}`,
          `quote = ${quoteValue(`-RNFR ${op.temp}`)}`, `quote = ${quoteValue(`-RNTO ${op.remote}`)}`)
        break
      case 'mkdir':
      case 'delete':
      case 'rmdir': {
        const command = { mkdir: 'MKD', delete: 'DELE', rmdir: 'RMD' }[op.kind]
        // Une commande seule : `head` évite le listage de la racine du compte (une connexion de données
        // et une poignée de main TLS de plus pour chaque opération).
        lines.push(`url = ${quoteValue(base)}`, ctx.listing ? 'output = "/dev/null"' : 'head', `quote = ${quoteValue(`${command} ${op.remote}`)}`)
        break
      }
      case 'download':
        lines.push(`url = ${quoteValue(base + encodePath(op.remote))}`, `output = ${quoteValue(op.local)}`)
        break
      default:
        throw new Error(`opération inconnue : ${op.kind}`)
    }
    return lines.join('\n')
  })
  return sections.join('\nnext\n') + '\n'
}

export function parseResults(stdout) {
  return stdout.split('\n').filter((line) => line.startsWith(`${MARK} `)).map((line) => {
    const [, code, ...message] = line.split(' ')
    return { code: Number(code), message: message.join(' ').trim() }
  })
}

/** Exécute `curl` ; remplaçable par un faux dans les tests. */
export function runCurl(config, { timeoutMs = 1_800_000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn('curl', ['--config', '-'], { stdio: ['pipe', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs)
    child.stdout.on('data', (data) => { stdout += data })
    child.stderr.on('data', (data) => { stderr += data })
    child.once('error', (error) => { clearTimeout(timer); reject(error) })
    child.once('close', () => { clearTimeout(timer); resolve({ stdout, stderr }) })
    child.stdin.end(config)
  })
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * @param {{host: string, port: number, username: string, password: string, pin: string, name?: string, cacert?: string}} ctx
 * @returns {{ run(ops): Promise<Array<{op, code: number, message: string, absent: boolean}>> }}
 */
export function createTransport(ctx, { run = runCurl, wait = sleep, log = () => {} } = {}) {
  // Plus de `::add-mask::` : GitHub masque les secrets, mais un message de curl peut aussi citer l'adresse réelle (une IP, que rien ne masque).
  const secrets = [ctx.password, ctx.username, ctx.host, ctx.name].filter(Boolean)
  const redact = (text) => secrets.reduce((out, secret) => out.split(secret).join('***'), text)

  async function batch(ops) {
    const { stdout, stderr } = await run(buildConfig(ctx, ops))
    const results = parseResults(stdout)
    return ops.map((op, i) => {
      const result = results[i] ?? { code: -1, message: `curl interrompu${stderr ? ` : ${redact(stderr).trim().slice(0, 200)}` : ''}` }
      return { op, ...result, absent: result.code !== 0 && Boolean(TOLERATED[op.kind]?.(result)) }
    })
  }

  /** Un lot : une exécution de curl, reprise des opérations en échec, arrêt immédiat sur un refus de sécurité. */
  async function runBatch(batchOps) {
    const done = []
    let pending = batchOps
    for (let attempt = 1; pending.length; attempt++) {
      const results = await batch(pending)
      const failed = results.filter((r) => r.code !== 0 && !r.absent)
      const fatal = failed.find((r) => FATAL.has(r.code))
      if (fatal) {
        const hint = fatal.code === 90 ? " La clé du serveur de fichiers n'est pas celle de son serveur web, sur laquelle l'épinglage est établi (certificate.mjs)." : ''
        throw new Error(`Connexion refusée (curl ${fatal.code} : ${redact(fatal.message)}).${hint} Rien de plus n'est envoyé.`)
      }
      done.push(...results.filter((r) => r.code === 0 || r.absent))
      if (!failed.length) break
      if (attempt >= ATTEMPTS) {
        throw new Error(`Échec après ${ATTEMPTS} essais : ${failed.slice(0, 3).map((r) => `${r.op.remote} (curl ${r.code} : ${redact(r.message)})`).join(' ; ')}`)
      }
      log(`${failed.length} opération(s) en échec, nouvel essai (${attempt}/${ATTEMPTS - 1}).`)
      await wait(2000 * attempt)
      pending = failed.map((r) => r.op)
    }
    return done
  }

  return {
    /**
     * Exécute les opérations par lots. `parallel` > 1 : plusieurs connexions à la fois, pour les
     * opérations qui ne dépendent pas les unes des autres ; le premier échec arrête les autres lots.
     */
    async run(ops, { parallel = 1 } = {}) {
      const size = parallel > 1 ? PARALLEL_BATCH : BATCH
      const batches = []
      for (let start = 0; start < ops.length; start += size) batches.push(ops.slice(start, start + size))

      const outcomes = new Array(batches.length)
      let next = 0
      let failure = null
      const worker = async () => {
        while (!failure && next < batches.length) {
          const index = next++
          try {
            outcomes[index] = await runBatch(batches[index])
          } catch (error) {
            failure ??= error
          }
        }
      }
      await Promise.all(Array.from({ length: Math.max(1, Math.min(parallel, batches.length)) }, worker))
      if (failure) throw failure
      return outcomes.flat()
    },
  }
}
