// Vérification du serveur : le certificat est lu, sa chaîne et son nom sont contrôlés, puis sa
// clé publique est épinglée pour `curl`. La clé change à chaque renouvellement du certificat : on la
// relit donc à chaque passage plutôt que de la noter une fois pour toutes.
//
// ⚠️ Les certificats intermédiaires lus sur le port 443 ne sont JAMAIS des autorités de confiance :
// ils ne servent qu'à relier le certificat du serveur aux autorités du système (`-untrusted`). Les
// donner à Node par l'option `ca` en ferait des autorités : un attaquant qui fournirait les siennes
// serait accepté.
import { execFileSync } from 'node:child_process'
import { createHash, X509Certificate } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import net from 'node:net'
import { tmpdir } from 'node:os'
import tls from 'node:tls'

const TIMEOUT_MS = 15000

const pem = (der) => `-----BEGIN CERTIFICATE-----\n${der.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`

export const spkiPin = (der) => 'sha256//' + createHash('sha256')
  .update(new X509Certificate(der).publicKey.export({ type: 'spki', format: 'der' })).digest('base64')

/** Noms portés par un certificat : alternatives DNS, à défaut le nom commun. */
export function certificateNames(der) {
  const x509 = new X509Certificate(der)
  const dns = (x509.subjectAltName ?? '').split(',').map((part) => part.trim()).filter((part) => part.startsWith('DNS:')).map((part) => part.slice(4))
  if (dns.length) return dns
  const common = /CN=([^\n,]+)/.exec(x509.subject)
  return common ? [common[1]] : []
}

function readReply(socket) {
  return new Promise((resolve, reject) => {
    let buffer = ''
    const onData = (data) => {
      buffer += data.toString()
      const lines = buffer.split('\r\n').filter(Boolean)
      if (/^\d{3} /.test(lines[lines.length - 1] ?? '')) {
        socket.off('data', onData)
        resolve(lines[lines.length - 1])
      }
    }
    socket.on('data', onData)
    socket.once('error', reject)
    socket.once('close', () => reject(new Error('connexion fermée par le serveur')))
  })
}

function peerChain(secureSocket) {
  const chain = []
  for (let cert = secureSocket.getPeerCertificate(true); cert?.raw && !chain.some((der) => der.equals(cert.raw)); cert = cert.issuerCertificate) {
    chain.push(cert.raw)
  }
  return chain
}

/** Certificats présentés par le serveur, le sien en premier. `startTls` : le chiffrement est négocié sur la connexion en clair avant tout échange. */
export async function readPeerChain({ host, port, startTls }) {
  const socket = net.connect({ host, port })
  socket.setTimeout(TIMEOUT_MS, () => socket.destroy(new Error(`délai dépassé en lisant le certificat (port ${port})`)))
  try {
    await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('error', reject) })
    if (startTls) {
      await readReply(socket)
      socket.write('AUTH TLS\r\n')
      const reply = await readReply(socket)
      if (!reply.startsWith('234')) throw new Error(`le serveur refuse AUTH TLS (${reply.slice(0, 3)})`)
    }
    const secure = tls.connect({ socket, servername: host, rejectUnauthorized: false })
    await new Promise((resolve, reject) => { secure.once('secureConnect', resolve); secure.once('error', reject) })
    const chain = peerChain(secure)
    secure.destroy()
    return chain
  } finally {
    socket.destroy()
  }
}

/** Chaîne et nom : `true` seulement si OpenSSL relie le certificat à une autorité du système et au nom donné. */
export function verifyChain({ leaf, intermediates = [], name, caFile }) {
  const dir = mkdtempSync(`${tmpdir()}/odc-cert-`)
  try {
    writeFileSync(`${dir}/leaf.pem`, pem(leaf))
    writeFileSync(`${dir}/untrusted.pem`, intermediates.map(pem).join('') || pem(leaf))
    const args = ['verify', '-purpose', 'sslserver', '-verify_hostname', name, '-untrusted', `${dir}/untrusted.pem`]
    if (caFile) args.push('-no-CApath', '-no-CAstore', '-CAfile', caFile)
    args.push(`${dir}/leaf.pem`)
    execFileSync('openssl', args, { stdio: 'pipe', timeout: TIMEOUT_MS })
    return true
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error("OpenSSL est introuvable : le certificat ne peut pas être vérifié, rien n'est envoyé.", { cause: error })
    return false
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/**
 * Lit et vérifie le certificat du serveur, renvoie la clé à épingler.
 * Noms essayés dans l'ordre : l'adresse de connexion, puis `expectedName` (le nom que le certificat
 * porte aujourd'hui). Dès qu'un certificat porte l'adresse de connexion, c'est elle qui sert.
 */
export async function establishPin({ host, port = 21, expectedName, caFile, log = () => {}, read = readPeerChain }) {
  const control = await read({ host, port, startTls: true })
  const leaf = control[0]
  if (!leaf) throw new Error('le serveur ne présente aucun certificat')

  const names = [...new Set([host, expectedName].filter(Boolean))]
  const attempt = (intermediates) => names.find((name) => verifyChain({ leaf, intermediates, name, caFile }))

  let matched = attempt(control.slice(1))
  if (!matched) {
    // Le port 21 n'envoie pas toujours les certificats intermédiaires : on les cherche sur le 443.
    let extra = []
    try {
      extra = await read({ host, port: 443, startTls: false })
    } catch (error) {
      log(`Certificats intermédiaires introuvables sur le port 443 (${error.message}).`)
    }
    matched = attempt([...control.slice(1), ...extra])
  }

  if (!matched) {
    throw new Error(`Certificat du serveur refusé : chaîne non reconnue ou nom inattendu. Attendu : « ${names.join(' » ou « ')} ». Noms portés par le certificat reçu : ${certificateNames(leaf).join(', ') || '(aucun)'}. Rien n'est envoyé.`)
  }
  if (matched === host) log(`Le certificat porte l'adresse de connexion (${host}) : elle sert de nom attendu. La variable du nom attendu peut être retirée.`)
  return { pin: spkiPin(leaf), name: matched, viaConnectionName: matched === host }
}
