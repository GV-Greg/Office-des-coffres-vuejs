// Point d'entrée de l'action : vérifie le certificat du serveur, puis envoie (ou renvoie la clé).
//
// Aucune commande `::add-mask::` : les entrées arrivent de `secrets.*` (gardé par tests/enforcement/workflow-security.unit.test.js),
// que GitHub masque lui-même dans les journaux publics ; inputs.mjs refuse les blancs autour des secrets plutôt que de les rogner,
// pour que la valeur utilisée soit exactement celle qui est masquée.
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import process from 'node:process'
import { establishPin, toPem } from './certificate.mjs'
import { deploy } from './deploy.mjs'
import { readInputs } from './inputs.mjs'
import { writeTrustFiles } from './trust.mjs'
import { createTransport } from './transport.mjs'

const fail = (message) => {
  console.log(`::error::${message.replace(/\r?\n/g, ' ')}`)
  process.exitCode = 1
}

async function main() {
  const inputs = readInputs(process.env)

  const { pin, name, intermediates } = await establishPin({ host: inputs.server, expectedName: inputs.expectedName, log: (m) => console.log(`::notice::${m}`) })

  if (inputs.command === 'pin') {
    if (process.env.GITHUB_OUTPUT) {
      // Les chemins (jamais le nom ni la chaîne elle-même) : de quoi vérifier chaîne et nom avec `curl`, sans `--insecure`.
      const { chainFile, nameFile } = writeTrustFiles({ name, intermediates })
      appendFileSync(process.env.GITHUB_OUTPUT, `pinned-pubkey=${pin}\ncert-name-file=${nameFile}\n${chainFile ? `cert-chain-file=${chainFile}\n` : ''}`)
    }
    console.log('Certificat du serveur vérifié, clé publique relevée.')
    return
  }

  // Les intermédiaires de la chaîne vérifiée complètent celle du port 21 pour `curl`, qui vérifie lui-même la chaîne et le nom.
  const work = mkdtempSync(`${tmpdir()}/odc-trust-`)
  try {
    let cacert
    if (intermediates.length) {
      cacert = `${work}/chain.pem`
      writeFileSync(cacert, toPem(intermediates))
    }
    const transport = createTransport({ host: inputs.server, port: inputs.port, username: inputs.username, password: inputs.password, pin, name, cacert }, { log: (m) => console.log(m) })
    await deploy(inputs, { transport })
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

main().catch((error) => fail(error.message))
