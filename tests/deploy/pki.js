// Autorités et certificats d'essai (OpenSSL, valables quelques jours), partagés par les tests du déploiement.
// Une autorité de confiance (`racine`), une intermédiaire (`inter`), des certificats de serveur, et une fausse autorité fournie par
// un attaquant (`fausse-racine`) dont les certificats ne sont reliés à rien de confiance.
import { execFileSync } from 'node:child_process'
import { X509Certificate } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'

export function createPki() {
  const dir = mkdtempSync(`${tmpdir()}/odc-pki-`)
  const run = (...args) => execFileSync('openssl', args, { cwd: dir, stdio: 'pipe' })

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

  authority('racine')
  authority('inter', { signer: 'racine' })
  server('serveur', 'inter', ['machine.exemple.test', 'www.machine.exemple.test'])
  server('direct', 'inter', ['localhost'])
  authority('fausse-racine')
  server('imposteur', 'fausse-racine', ['machine.exemple.test'])

  return {
    dir,
    server,
    authority,
    der: (file) => new X509Certificate(readFileSync(`${dir}/${file}`)).raw,
    text: (file) => readFileSync(`${dir}/${file}`, 'utf8'),
    buffer: (file) => readFileSync(`${dir}/${file}`),
    roots: () => [readFileSync(`${dir}/racine.pem`, 'utf8')],
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  }
}
