// ESSAI jetable (jamais fusionné) : éprouve, sur le vrai serveur, la vérification du certificat à la négociation puis le
// téléchargement du fichier d'état par curl avec `connect-to` et `cacert` (connexion de données FTP comprise). LECTURE SEULE.
// Journal public : n'écrit que « oui », « non », un nombre ou un code d'erreur de curl. Jamais un nom, une adresse, une clé ni un message.
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import process from 'node:process'
import { establishPin, toPem } from '../.github/actions/deploy-site/src/certificate.mjs'
import { createTransport } from '../.github/actions/deploy-site/src/transport.mjs'

const say = (key, value) => console.log(`essai ${key} = ${value}`)
const raw = (name) => process.env[name] ?? ''
// Les secrets ont-ils un blanc ou un saut de ligne en tête ou en fin ? (oui/non seulement ; l'essai poursuit avec les valeurs rognées)
for (const [key, name] of [['serveur', 'ESSAI_SERVEUR'], ['identifiant', 'ESSAI_UTILISATEUR'], ['mot_de_passe', 'ESSAI_MOT_DE_PASSE'], ['nom_attendu', 'ESSAI_NOM']]) {
  say(`blanc_autour_${key}`, raw(name) !== raw(name).trim() ? 'oui' : 'non')
}
const env = (name) => (name === 'ESSAI_MOT_DE_PASSE' ? raw(name) : raw(name).trim())
const host = env('ESSAI_SERVEUR')
const dir = env('ESSAI_DOSSIER')
const code = (error) => (/^[A-Z0-9_]{3,60}$/.test(error?.cause?.code ?? '') ? error.cause.code : (String(error?.message).match(/curl (\d+)/)?.[1] ?? 'inconnu'))

let verified
try {
  verified = await establishPin({ host, expectedName: env('ESSAI_NOM') })
  say('negociation_verifiee', 'oui')
  say('nom_adresse_de_connexion', verified.viaConnectionName ? 'oui' : 'non')
  say('intermediaires', verified.intermediates.length)
} catch (error) {
  say('negociation_verifiee', `non (${code(error)})`)
  process.exit(0)
}

const work = mkdtempSync(`${tmpdir()}/essai-`)
try {
  writeFileSync(`${work}/chain.pem`, toPem(verified.intermediates))
  const transport = createTransport({
    host, port: 21, username: env('ESSAI_UTILISATEUR'), password: env('ESSAI_MOT_DE_PASSE'),
    pin: verified.pin, name: verified.name, cacert: `${work}/chain.pem`,
  })
  const local = `${work}/etat.json`
  const [result] = await transport.run([{ kind: 'download', remote: `${dir}.ftp-deploy-sync-state.json`, local }])
  say('curl_verifie_chaine_nom_cle_et_telecharge_l_etat', result.absent ? 'non (fichier absent)' : 'oui')
  say('etat_non_vide', !result.absent && statSync(local).size > 0 ? 'oui' : 'non')
} catch (error) {
  say('curl_verifie_chaine_nom_cle_et_telecharge_l_etat', `non (curl ${code(error)})`)
} finally {
  rmSync(work, { recursive: true, force: true })
}
