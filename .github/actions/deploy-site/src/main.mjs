// Point d'entrée de l'action : vérifie le certificat du serveur, puis envoie (ou renvoie la clé).
import { appendFileSync } from 'node:fs'
import process from 'node:process'
import { establishPin } from './certificate.mjs'
import { deploy } from './deploy.mjs'
import { readInputs } from './inputs.mjs'
import { createTransport } from './transport.mjs'

const fail = (message) => {
  console.log(`::error::${message.replace(/\r?\n/g, ' ')}`)
  process.exitCode = 1
}

async function main() {
  const inputs = readInputs(process.env)
  // Les journaux d'un dépôt public sont publics : ni l'adresse, ni les identifiants, ni le nom attendu n'y apparaissent.
  for (const secret of [inputs.server, inputs.username, inputs.password, inputs.expectedName].filter(Boolean)) console.log(`::add-mask::${secret}`)

  const { pin } = await establishPin({ host: inputs.server, port: inputs.port, expectedName: inputs.expectedName, log: (m) => console.log(`::notice::${m}`) })

  if (inputs.command === 'pin') {
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `pinned-pubkey=${pin}\n`)
    console.log('Certificat du serveur vérifié, clé publique relevée.')
    return
  }

  const transport = createTransport({ host: inputs.server, port: inputs.port, username: inputs.username, password: inputs.password, pin }, { log: (m) => console.log(m) })
  await deploy(inputs, { transport })
}

main().catch((error) => fail(error.message))
