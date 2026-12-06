// Vérification du serveur PENDANT la négociation TLS, jamais après : aucune connexion n'est faite sans vérifier le certificat.
//
// Le serveur de fichiers (port 21) ne présente que son propre certificat, sans les certificats intermédiaires : sa chaîne ne
// peut donc pas être vérifiée seule (mesure du 06/12/2026 sur les deux hébergements, journaux publics : un seul certificat envoyé sur
// le port 21, cinq sur le port 443). Le serveur web du même hébergement (port 443) présente la chaîne complète, et le MÊME
// certificat (même clé publique). On le vérifie donc à la poignée de main, avec les autorités de confiance de Node — chaîne ET nom —,
// et on en tire :
//   - la clé publique, que `curl` contrôle sur le port 21 avant d'envoyer le moindre identifiant (un serveur de fichiers qui
//     porterait une autre clé est refusé : l'envoi s'arrête, rien n'est envoyé) ;
//   - les certificats intermédiaires de la chaîne vérifiée, que `curl` reçoit pour compléter la chaîne du port 21.
//
// ⚠️ Les certificats lus ici ne deviennent des autorités pour `curl` qu'APRÈS avoir été présentés dans une négociation vérifiée
// jusqu'aux autorités du système : jamais un certificat fourni par une connexion non vérifiée.
// ⚠️ Aucune option qui affaiblit la vérification (`rejectUnauthorized`, `ca` en production) : gardé par
// tests/enforcement/workflow-security.unit.test.js. `roots` n'existe que pour les tests.
import { createHash, X509Certificate } from 'node:crypto'
import net from 'node:net'
import tls from 'node:tls'

const TIMEOUT_MS = 15000
export const WEB_PORT = 443

const pem = (der) => `-----BEGIN CERTIFICATE-----\n${der.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`

/** Certificats (DER) au format PEM, pour l'option `cacert` de `curl`. */
export const toPem = (ders) => ders.map(pem).join('')

export const spkiPin = (der) => 'sha256//' + createHash('sha256')
  .update(new X509Certificate(der).publicKey.export({ type: 'spki', format: 'der' })).digest('base64')

/** Premier des noms que le certificat porte (alternatives DNS, à défaut le nom commun), ou `undefined`. */
export const firstMatchingName = (cert, names) => names.find((name) => tls.checkServerIdentity(name, cert) === undefined)

/** Le certificat du serveur, puis ceux de sa chaîne dans l'ordre où chacun est l'émetteur du précédent. */
function peerPath(socket) {
  const chain = []
  for (let cert = socket.getPeerCertificate(true); cert?.raw && !chain.some((der) => der.equals(cert.raw)); cert = cert.issuerCertificate) {
    chain.push(cert.raw)
  }
  return chain
}

/**
 * Négociation TLS dont la chaîne et le nom sont vérifiés par Node (vérification par défaut, jamais assouplie). Le nom accepté est
 * l'un de `names`, dans l'ordre. Rien n'est envoyé : la connexion est fermée une fois la poignée de main faite.
 * @param {{host: string, port?: number, names: string[], roots?: string[]}} options `roots` : autorités d'essai (tests seulement)
 * @returns {Promise<{chain: Buffer[], name: string}>} le certificat du serveur d'abord ; `name` : le nom accepté
 */
export function readVerifiedChain({ host, port = WEB_PORT, names, roots, timeoutMs = TIMEOUT_MS }) {
  let matched
  const options = {
    host,
    port,
    servername: net.isIP(host) ? undefined : host,
    checkServerIdentity: (_name, cert) => {
      matched = firstMatchingName(cert, names)
      return matched ? undefined : tls.checkServerIdentity(names[0], cert)
    },
  }
  if (roots) options.ca = roots

  return new Promise((resolve, reject) => {
    const socket = tls.connect(options)
    const fail = (error) => { socket.destroy(); reject(error) }
    socket.setTimeout(timeoutMs, () => fail(Object.assign(new Error('délai dépassé'), { code: 'ETIMEDOUT' })))
    socket.once('error', fail)
    socket.once('secureConnect', () => {
      if (!socket.authorized || !matched) return fail(Object.assign(new Error('certificat non vérifié'), { code: 'CERT_NOT_VERIFIED' }))
      try {
        const chain = peerPath(socket)
        socket.destroy()
        resolve({ chain, name: matched })
      } catch (error) {
        fail(error)
      }
    })
  })
}

/**
 * Vérifie le certificat du serveur et renvoie ce qu'il faut à `curl`.
 * Noms essayés dans l'ordre : l'adresse de connexion, puis `expectedName` (le nom que le certificat porte aujourd'hui, celui de la
 * MACHINE d'hébergement). Dès qu'un certificat porte l'adresse de connexion, c'est elle qui sert.
 * Le message d'un refus ne contient que le code de l'erreur : un nom ou une adresse n'ont rien à faire dans un journal public.
 */
export async function establishPin({ host, port = WEB_PORT, expectedName, roots, log = () => {}, read = readVerifiedChain }) {
  const names = [...new Set([host, expectedName].filter(Boolean))]
  let verified
  try {
    verified = await read({ host, port, names, roots })
  } catch (error) {
    const code = /^[A-Z0-9_]{3,60}$/.test(error?.code ?? '') ? error.code : 'ERREUR'
    throw new Error(`Certificat du serveur refusé (${code}) : chaîne non reconnue, nom inattendu ou serveur injoignable. Rien n'est envoyé.`, { cause: error })
  }

  const [leaf, ...intermediates] = verified.chain
  if (!leaf) throw new Error('Le serveur ne présente aucun certificat. Rien n\'est envoyé.')
  const viaConnectionName = verified.name === host
  if (viaConnectionName) log("Le certificat porte l'adresse de connexion : elle sert de nom attendu. La variable du nom attendu peut être retirée.")
  return { pin: spkiPin(leaf), name: verified.name, viaConnectionName, intermediates }
}
