// @vitest-environment node
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { X509Certificate } from 'node:crypto'
import { readFileSync } from 'node:fs'
import net from 'node:net'
import tls from 'node:tls'
import { establishPin, firstMatchingName, readVerifiedChain, spkiPin, toPem } from '../../.github/actions/deploy-site/src/certificate.mjs'
import { createPki } from './pki.js'

// Les autorités d'essai viennent de tests/deploy/pki.js. Les serveurs sont de vrais serveurs TLS locaux : la
// vérification testée est celle de Node, pendant la négociation.
let pki
let dir
const der = (file) => pki.der(file)
const roots = () => pki.roots()

beforeAll(() => {
  pki = createPki()
  dir = pki.dir
})
afterAll(() => pki.cleanup())

// Un serveur TLS local qui présente `sent` (le certificat d'abord) et note tout ce que le client lui envoie.
const open = []
afterEach(() => { for (const s of open.splice(0)) s.close() })
async function tlsServer(leaf, sent) {
  const received = []
  const serveur = tls.createServer({ key: readFileSync(`${dir}/${leaf}.key`), cert: Buffer.concat(sent.map((f) => readFileSync(`${dir}/${f}.pem`))) }, (socket) => {
    socket.on('data', (data) => received.push(data.toString()))
    socket.on('error', () => {})
  })
  serveur.on('tlsClientError', () => {})
  await new Promise((resolve) => serveur.listen(0, '127.0.0.1', resolve))
  open.push(serveur)
  return { port: serveur.address().port, received }
}

describe('noms', () => {
  it('liste le premier nom que le certificat porte, dans l\'ordre demandé', () => {
    // La forme d'un certificat de pair TLS (celle que `checkServerIdentity` reçoit en production).
    const x509 = new X509Certificate(readFileSync(`${dir}/serveur.pem`))
    const cert = { subject: { CN: 'machine.exemple.test' }, subjectaltname: x509.subjectAltName }
    expect(firstMatchingName(cert, ['hote.autre.test', 'www.machine.exemple.test', 'machine.exemple.test'])).toBe('www.machine.exemple.test')
    expect(firstMatchingName(cert, ['hote.autre.test'])).toBeUndefined()
  })

  it('la clé est l\'empreinte SHA-256 de la clé publique, comme l\'attend curl', () => {
    const expected = execFileSync('sh', ['-c', 'openssl x509 -in serveur.pem -pubkey -noout | openssl pkey -pubin -outform DER | openssl dgst -sha256 -binary | base64'], { cwd: dir }).toString().trim()
    expect(spkiPin(der('serveur.pem'))).toBe(`sha256//${expected}`)
  })

  it('les certificats s\'écrivent en PEM, relisibles', () => {
    const [back] = toPem([der('inter.pem')]).match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g)
    expect(new X509Certificate(back).raw.equals(der('inter.pem'))).toBe(true)
  })
})

describe('négociation vérifiée', () => {
  it('accepte la chaîne complète reliée à l\'autorité de confiance, et rend le certificat d\'abord', async () => {
    const { port, received } = await tlsServer('serveur', ['serveur', 'inter'])
    const result = await readVerifiedChain({ host: '127.0.0.1', port, names: ['127.0.0.1', 'machine.exemple.test'], roots: roots() })
    expect(result.name).toBe('machine.exemple.test')
    expect(result.chain[0].equals(der('serveur.pem'))).toBe(true)
    expect(result.chain.some((c) => c.equals(der('inter.pem')))).toBe(true)
    expect(received).toEqual([]) // rien n'a été envoyé au serveur
  })

  it('refuse une chaîne incomplète : le serveur n\'envoie que son certificat (le cas du port 21)', async () => {
    const { port } = await tlsServer('serveur', ['serveur'])
    await expect(readVerifiedChain({ host: '127.0.0.1', port, names: ['machine.exemple.test'], roots: roots() }))
      .rejects.toMatchObject({ code: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' })
  })

  it('refuse un nom que le certificat ne porte pas', async () => {
    const { port } = await tlsServer('serveur', ['serveur', 'inter'])
    await expect(readVerifiedChain({ host: '127.0.0.1', port, names: ['hote.autre.test'], roots: roots() }))
      .rejects.toMatchObject({ code: 'ERR_TLS_CERT_ALTNAME_INVALID' })
  })

  it('une autorité fournie par le serveur lui-même ne devient JAMAIS de confiance', async () => {
    // L'imposteur présente sa fausse autorité avec son certificat, et porte le bon nom : refus quand même.
    const { port } = await tlsServer('imposteur', ['imposteur', 'fausse-racine'])
    await expect(readVerifiedChain({ host: '127.0.0.1', port, names: ['machine.exemple.test'], roots: roots() }))
      .rejects.toMatchObject({ code: expect.stringMatching(/^[A-Z_]+$/) })
  })

  it('un serveur qui ne parle pas TLS : refus, jamais d\'acceptation', async () => {
    const brut = net.createServer((socket) => { socket.end('220 Prêt\r\n') })
    await new Promise((resolve) => brut.listen(0, '127.0.0.1', resolve))
    open.push(brut)
    await expect(readVerifiedChain({ host: '127.0.0.1', port: brut.address().port, names: ['machine.exemple.test'], roots: roots(), timeoutMs: 3000 })).rejects.toBeInstanceOf(Error)
  })

  it('un serveur muet : délai dépassé', async () => {
    const muet = net.createServer(() => {})
    await new Promise((resolve) => muet.listen(0, '127.0.0.1', resolve))
    open.push(muet)
    await expect(readVerifiedChain({ host: '127.0.0.1', port: muet.address().port, names: ['machine.exemple.test'], roots: roots(), timeoutMs: 300 })).rejects.toMatchObject({ code: 'ETIMEDOUT' })
  })
})

describe('établissement de la clé', () => {
  const options = (port, overrides = {}) => ({ host: '127.0.0.1', port, expectedName: 'machine.exemple.test', roots: roots(), ...overrides })

  it('nom attendu : épingle la clé du certificat vérifié et rend les intermédiaires de sa chaîne', async () => {
    const { port } = await tlsServer('serveur', ['serveur', 'inter'])
    const result = await establishPin(options(port))
    expect(result.pin).toBe(spkiPin(der('serveur.pem')))
    expect(result.name).toBe('machine.exemple.test')
    expect(result.viaConnectionName).toBe(false)
    expect(result.intermediates.some((c) => c.equals(der('inter.pem')))).toBe(true)
    expect(result.intermediates.some((c) => c.equals(der('serveur.pem')))).toBe(false) // le certificat du serveur n'est pas une « intermédiaire »
  })

  it('un certificat portant l\'adresse de connexion : c\'est elle qui sert, avec un avis', async () => {
    const { port } = await tlsServer('direct', ['direct', 'inter'])
    const messages = []
    const result = await establishPin(options(port, { host: 'localhost', log: (m) => messages.push(m) }))
    expect(result.name).toBe('localhost')
    expect(result.viaConnectionName).toBe(true)
    expect(messages.join(' ')).toMatch(/porte l'adresse de connexion/)
    expect(messages.join(' ')).not.toContain('localhost') // pas d'adresse dans un journal public
  })

  it('refus : le message ne donne que le code, jamais un nom ni une adresse', async () => {
    const { port } = await tlsServer('serveur', ['serveur', 'inter'])
    const error = await establishPin(options(port, { expectedName: 'autre.test' })).catch((e) => e)
    expect(error.message).toMatch(/Certificat du serveur refusé \(ERR_TLS_CERT_ALTNAME_INVALID\).*Rien n'est envoyé/)
    for (const forbidden of ['autre.test', 'machine.exemple.test', '127.0.0.1']) expect(error.message).not.toContain(forbidden)
  })

  it('refus d\'un imposteur, même s\'il porte le bon nom', async () => {
    const { port } = await tlsServer('imposteur', ['imposteur', 'fausse-racine'])
    await expect(establishPin(options(port))).rejects.toThrow(/refusé/)
  })

  it('un serveur injoignable : refus avec le code, rien n\'est envoyé', async () => {
    const read = async () => { throw Object.assign(new Error('ECONNREFUSED 10.0.0.1:443'), { code: 'ECONNREFUSED' }) }
    const error = await establishPin({ host: 'hote.client.test', expectedName: 'x.test', read }).catch((e) => e)
    expect(error.message).toMatch(/\(ECONNREFUSED\)/)
    expect(error.message).not.toContain('10.0.0.1')
  })

  it('un serveur sans aucun certificat : refus', async () => {
    const read = async () => ({ chain: [], name: 'x' })
    await expect(establishPin({ host: 'h', expectedName: 'x', read })).rejects.toThrow(/aucun certificat/)
  })
})
