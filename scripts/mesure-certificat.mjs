// MESURE TEMPORAIRE, JAMAIS FUSIONNÉE (essai du 06/12/2026, alerte CodeQL « désactivation de la vérification des certificats »).
//
// Question posée : que présente réellement le serveur d'hébergement, et peut-on vérifier son certificat PENDANT la négociation
// (Node, puis OpenSSL comme le fait `curl`) au lieu de lire d'abord un certificat non vérifié ?
//
// 🔴 Les journaux d'un dépôt public sont publics : ce script n'écrit QUE des oui/non, des nombres et des codes d'erreur génériques.
// Jamais une adresse, un nom, une clé, un certificat ni un message d'erreur (qui pourrait citer un nom).
// Seules lectures non vérifiées : celles de la mesure elle-même (le certificat présenté, public, sans rien envoyer).
import { createHash, X509Certificate } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import net from 'node:net'
import tls from 'node:tls'

const host = (process.env.MESURE_SERVEUR ?? '').trim()
const expected = (process.env.MESURE_NOM ?? '').trim()
if (!host || !expected) {
  console.log('mesure : entrées absentes')
  process.exit(1)
}

const TIMEOUT_MS = 15000
const say = (key, value) => console.log(`mesure ${key} = ${value}`)
const yn = (value) => (value ? 'oui' : 'non')
const keyOf = (der) => createHash('sha256').update(new X509Certificate(der).publicKey.export({ type: 'spki', format: 'der' })).digest('hex')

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
    socket.once('close', () => reject(new Error('fermée')))
  })
}

/** Négociation TLS (après `AUTH TLS` sur le port 21). `verify` : vérification par défaut de Node, nom = l'adresse OU le nom attendu. */
async function negotiate({ port, startTls, verify }) {
  const socket = net.connect({ host, port })
  socket.setTimeout(TIMEOUT_MS, () => socket.destroy(new Error('délai')))
  try {
    await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('error', reject) })
    if (startTls) {
      await readReply(socket)
      socket.write('AUTH TLS\r\n')
      const reply = await readReply(socket)
      if (!reply.startsWith('234')) return { ok: false, code: `AUTH_TLS_${reply.slice(0, 3)}` }
    }
    const options = { socket, servername: host }
    if (verify) {
      options.checkServerIdentity = (_name, cert) => tls.checkServerIdentity(host, cert) && tls.checkServerIdentity(expected, cert)
    } else {
      options.rejectUnauthorized = false
    }
    const secure = tls.connect(options)
    secure.on('error', () => {})
    await new Promise((resolve, reject) => { secure.once('secureConnect', resolve); secure.once('error', reject) })
    const leaf = secure.getPeerCertificate(true)
    const names = { host: tls.checkServerIdentity(host, leaf) === undefined, expected: tls.checkServerIdentity(expected, leaf) === undefined }
    const key = keyOf(leaf.raw)
    secure.destroy()
    return { ok: true, key, names }
  } catch (error) {
    return { ok: false, code: /^[A-Z0-9_]{3,60}$/.test(error.code ?? '') ? error.code : 'ERREUR' }
  } finally {
    socket.destroy()
  }
}

/** OpenSSL, comme `curl` : certificats ENVOYÉS par le serveur, et vérification (chaîne + nom) avec les autorités du système. */
function openssl({ port, startTls, name }) {
  const args = ['s_client', '-connect', `${host}:${port}`, '-servername', name, '-CAfile', '/etc/ssl/certs/ca-certificates.crt', '-showcerts']
  args.push(net.isIP(name) ? '-verify_ip' : '-verify_hostname', name)
  if (startTls) args.push('-starttls', 'ftp')
  const result = spawnSync('openssl', args, { input: '', encoding: 'utf-8', timeout: 30000 })
  const text = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
  return { sent: (text.match(/-----BEGIN CERTIFICATE-----/g) ?? []).length, verified: /^Verification: OK$/m.test(text) }
}

const out21 = { verified: await negotiate({ port: 21, startTls: true, verify: true }), read: await negotiate({ port: 21, startTls: true, verify: false }) }
const out443 = { verified: await negotiate({ port: 443, startTls: false, verify: true }), read: await negotiate({ port: 443, startTls: false, verify: false }) }

for (const [label, out] of [['21', out21], ['443', out443]]) {
  say(`port ${label} : lecture possible`, yn(out.read.ok))
  say(`port ${label} : négociation vérifiée par Node (adresse ou nom attendu)`, yn(out.verified.ok))
  if (!out.verified.ok) say(`port ${label} : code de refus Node`, out.verified.code)
  if (out.read.ok) {
    say(`port ${label} : le certificat porte l'adresse de connexion`, yn(out.read.names.host))
    say(`port ${label} : le certificat porte le nom attendu`, yn(out.read.names.expected))
  }
}
say('même clé publique sur 21 et sur 443', out21.read.ok && out443.read.ok ? yn(out21.read.key === out443.read.key) : 'inconnu')

for (const [port, startTls] of [[21, true], [443, false]]) {
  for (const [label, name] of [['adresse de connexion', host], ['nom attendu', expected]]) {
    const result = openssl({ port, startTls, name })
    say(`port ${port} : certificats envoyés (OpenSSL, nom = ${label})`, result.sent)
    say(`port ${port} : vérifié par OpenSSL, chaîne et nom = ${label}`, yn(result.verified))
  }
}
