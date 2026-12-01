// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { X509Certificate } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import net from 'node:net'
import { tmpdir } from 'node:os'
import tls from 'node:tls'
import { certificateNames, establishPin, readPeerChain, spkiPin, verifyChain } from '../../.github/actions/deploy-site/src/certificate.mjs'

// Une autorité d'essai (la seule de confiance), une intermédiaire, un certificat de serveur, et une
// fausse autorité fournie par un attaquant.
let dir
const run = (...args) => execFileSync('openssl', args, { cwd: dir, stdio: 'pipe' })
const der = (file) => new X509Certificate(readFileSync(`${dir}/${file}`)).raw

function authority(name, { signer, days = 5 } = {}) {
  run('req', '-new', '-newkey', 'rsa:2048', '-nodes', '-keyout', `${name}.key`, '-out', `${name}.csr`, '-subj', `/CN=${name}`)
  writeFileSync(`${dir}/${name}.ext`, 'basicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign\n')
  if (signer) run('x509', '-req', '-in', `${name}.csr`, '-CA', `${signer}.pem`, '-CAkey', `${signer}.key`, '-CAcreateserial', '-out', `${name}.pem`, '-days', String(days), '-extfile', `${name}.ext`)
  else run('x509', '-req', '-in', `${name}.csr`, '-signkey', `${name}.key`, '-out', `${name}.pem`, '-days', String(days), '-extfile', `${name}.ext`)
}

function server(name, signer, names) {
  run('req', '-new', '-newkey', 'rsa:2048', '-nodes', '-keyout', `${name}.key`, '-out', `${name}.csr`, '-subj', `/CN=${names[0]}`)
  writeFileSync(`${dir}/${name}.ext`, `subjectAltName=${names.map((n) => `DNS:${n}`).join(',')}\nextendedKeyUsage=serverAuth\n`)
  run('x509', '-req', '-in', `${name}.csr`, '-CA', `${signer}.pem`, '-CAkey', `${signer}.key`, '-CAcreateserial', '-out', `${name}.pem`, '-days', '5', '-extfile', `${name}.ext`)
}

beforeAll(() => {
  dir = mkdtempSync(`${tmpdir()}/odc-pki-`)
  authority('racine')
  authority('inter', { signer: 'racine' })
  server('serveur', 'inter', ['machine.exemple.test', 'www.machine.exemple.test'])
  authority('fausse-racine') // l'attaquant : sa propre autorité, absente de la confiance
  server('imposteur', 'fausse-racine', ['machine.exemple.test'])
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const trust = () => `${dir}/racine.pem`

describe('vérification de la chaîne et du nom', () => {
  it('accepte le certificat relié à l\'autorité de confiance par une intermédiaire', () => {
    expect(verifyChain({ leaf: der('serveur.pem'), intermediates: [der('inter.pem')], name: 'machine.exemple.test', caFile: trust() })).toBe(true)
  })

  it('refuse sans l\'intermédiaire : la chaîne est incomplète', () => {
    expect(verifyChain({ leaf: der('serveur.pem'), intermediates: [], name: 'machine.exemple.test', caFile: trust() })).toBe(false)
  })

  it('refuse un nom que le certificat ne porte pas', () => {
    expect(verifyChain({ leaf: der('serveur.pem'), intermediates: [der('inter.pem')], name: 'hote.autre.test', caFile: trust() })).toBe(false)
  })

  it('une autorité fournie par le serveur lui-même ne devient JAMAIS de confiance', () => {
    // L'imposteur présente sa fausse autorité comme « intermédiaire » : sans elle dans la confiance, refus.
    expect(verifyChain({ leaf: der('imposteur.pem'), intermediates: [der('fausse-racine.pem')], name: 'machine.exemple.test', caFile: trust() })).toBe(false)
  })

  it('refuse un certificat qui n\'est pas fait pour un serveur', () => {
    expect(verifyChain({ leaf: der('inter.pem'), intermediates: [der('racine.pem')], name: 'inter', caFile: trust() })).toBe(false)
  })
})

describe('clé à épingler et noms', () => {
  it('la clé est l\'empreinte SHA-256 de la clé publique, comme l\'attend curl', () => {
    const expected = execFileSync('sh', ['-c', 'openssl x509 -in serveur.pem -pubkey -noout | openssl pkey -pubin -outform DER | openssl dgst -sha256 -binary | base64'], { cwd: dir }).toString().trim()
    expect(spkiPin(der('serveur.pem'))).toBe(`sha256//${expected}`)
  })

  it('liste les noms portés par le certificat', () => {
    expect(certificateNames(der('serveur.pem'))).toEqual(['machine.exemple.test', 'www.machine.exemple.test'])
  })
})

describe('établissement de la clé', () => {
  const reader = ({ control, extra = [] }) => async ({ port }) => (port === 443 ? extra : control)
  const options = (read, overrides = {}) => ({ host: 'hote.client.test', expectedName: 'machine.exemple.test', caFile: trust(), read, ...overrides })

  it('nom attendu : relie la chaîne avec les intermédiaires lus sur le port 443, puis épingle', async () => {
    const result = await establishPin(options(reader({ control: [der('serveur.pem')], extra: [der('inter.pem')] })))
    expect(result).toEqual({ pin: spkiPin(der('serveur.pem')), name: 'machine.exemple.test', viaConnectionName: false })
  })

  it('un certificat portant l\'adresse de connexion : c\'est elle qui sert, avec un avis', async () => {
    server('direct', 'inter', ['hote.client.test'])
    const messages = []
    const result = await establishPin(options(reader({ control: [der('direct.pem'), der('inter.pem')] }), { log: (m) => messages.push(m) }))
    expect(result.name).toBe('hote.client.test')
    expect(result.viaConnectionName).toBe(true)
    expect(messages.join(' ')).toMatch(/porte l'adresse de connexion/)
  })

  it('un certificat qui porte les deux noms : l\'adresse de connexion passe d\'abord', async () => {
    server('deux', 'inter', ['machine.exemple.test', 'hote.client.test'])
    const result = await establishPin(options(reader({ control: [der('deux.pem'), der('inter.pem')] })))
    expect(result.viaConnectionName).toBe(true)
  })

  it('refus : le message dit ce qui était attendu et les noms reçus, sans rien envoyer', async () => {
    await expect(establishPin(options(reader({ control: [der('serveur.pem'), der('inter.pem')] }), { expectedName: 'autre.test' })))
      .rejects.toThrow(/Attendu : « hote\.client\.test » ou « autre\.test ».*machine\.exemple\.test, www\.machine\.exemple\.test.*Rien n'est envoyé/)
  })

  it('refus d\'un imposteur, même s\'il porte le bon nom', async () => {
    await expect(establishPin(options(reader({ control: [der('imposteur.pem')], extra: [der('fausse-racine.pem')] })))).rejects.toThrow(/refusé/)
  })

  it('le port 443 injoignable n\'est pas fatal quand le port 21 suffit', async () => {
    const read = async ({ port }) => { if (port === 443) throw new Error('refusé'); return [der('serveur.pem'), der('inter.pem')] }
    expect((await establishPin(options(read))).name).toBe('machine.exemple.test')
  })
})

describe('lecture du certificat après la négociation du chiffrement', () => {
  it('lit le certificat présenté après la demande de chiffrement, sans jamais envoyer d\'identifiant', async () => {
    const received = []
    const serveur = net.createServer((socket) => {
      socket.write('220-Bienvenue\r\n220 Prêt\r\n')
      socket.once('data', (data) => {
        received.push(data.toString())
        socket.write('234 AUTH TLS successful\r\n')
        const secure = new tls.TLSSocket(socket, { isServer: true, key: readFileSync(`${dir}/serveur.key`), cert: readFileSync(`${dir}/serveur.pem`) })
        secure.on('data', (more) => received.push(more.toString()))
        secure.on('error', () => {})
      })
    })
    await new Promise((resolve) => serveur.listen(0, '127.0.0.1', resolve))
    try {
      const chain = await readPeerChain({ host: 'localhost', port: serveur.address().port, startTls: true })
      expect(chain[0].equals(der('serveur.pem'))).toBe(true)
      expect(received).toEqual(['AUTH TLS\r\n'])
    } finally {
      serveur.close()
    }
  })

  it('un serveur qui refuse le chiffrement : erreur, aucun certificat', async () => {
    const serveur = net.createServer((socket) => {
      socket.write('220 Prêt\r\n')
      socket.once('data', () => socket.write('504 Non\r\n'))
    })
    await new Promise((resolve) => serveur.listen(0, '127.0.0.1', resolve))
    try {
      await expect(readPeerChain({ host: 'localhost', port: serveur.address().port, startTls: true })).rejects.toThrow(/refuse AUTH TLS/)
    } finally {
      serveur.close()
    }
  })
})
