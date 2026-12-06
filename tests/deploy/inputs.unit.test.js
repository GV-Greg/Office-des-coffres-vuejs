// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { normalizeDir, readInputs } from '../../.github/actions/deploy-site/src/inputs.mjs'

const env = (extra = {}) => ({
  INPUT_SERVER: 'hote.exemple.test',
  INPUT_USERNAME: 'compte',
  INPUT_PASSWORD: 'se cret',
  'INPUT_EXPECTED-NAME': 'machine.exemple.test',
  'INPUT_SERVER-DIR': '/front/',
  'INPUT_LOCAL-DIR': './dist/',
  ...extra,
})

describe('entrées de l\'action', () => {
  it('refuse un blanc ou un saut de ligne autour du serveur, de l\'identifiant et du nom attendu : rien n\'est rogné (secret du frontend, 29/11/2026)', () => {
    // GitHub masque les secrets tels qu'ils sont : une valeur rognée, imprimée dans un message, pourrait lui échapper.
    for (const input of ['INPUT_SERVER', 'INPUT_USERNAME', 'INPUT_EXPECTED-NAME'.replace('INPUT_', 'INPUT_')]) {
      for (const value of [' valeur', 'valeur ', 'valeur\n', '\tvaleur']) {
        expect(() => readInputs(env({ [input]: value }))).toThrow(/commence ou finit par un blanc/)
      }
    }
  })

  it('le message du refus ne reprend jamais la valeur du secret', () => {
    expect(() => readInputs(env({ INPUT_SERVER: ' hote-secret.exemple.test ' }))).toThrow(/^(?!.*hote-secret)/s)
  })

  it('garde le mot de passe tel quel, blancs compris (il n\'est jamais imprimé)', () => {
    expect(readInputs(env({ INPUT_PASSWORD: ' mot de passe ' })).password).toBe(' mot de passe ')
  })

  it('un nom attendu vide est permis (le certificat peut porter l\'adresse de connexion)', () => {
    expect(readInputs(env({ 'INPUT_EXPECTED-NAME': '' })).expectedName).toBe('')
  })

  it('normalise les dossiers', () => {
    const inputs = readInputs(env())
    expect(inputs).toMatchObject({ serverDir: 'front/', localDir: './dist', command: 'deploy', port: 21 })
  })

  it.each(['/', './', '', '../back/', 'front/../..', '/..'])('refuse le dossier du serveur « %s » (jamais la racine du compte)', (dir) => {
    expect(() => normalizeDir(dir, 'Le dossier')).toThrow(/invalide/)
  })

  it('lit les listes, une entrée par ligne', () => {
    const inputs = readInputs(env({ INPUT_EXCLUDE: '  vendor/**\n\n.env\n', 'INPUT_LAST-FILES': 'index.html\n' }))
    expect(inputs.exclude).toEqual(['vendor/**', '.env'])
    expect(inputs.lastFiles).toEqual(['index.html'])
  })

  it('les booléens ne valent vrai que pour « true »', () => {
    expect(readInputs(env({ 'INPUT_DRY-RUN': 'true' })).dryRun).toBe(true)
    expect(readInputs(env({ 'INPUT_DRY-RUN': 'oui' })).dryRun).toBe(false)
    expect(readInputs(env()).allowMissingState).toBe(false)
  })

  it('connexions : 4 par défaut, de 1 à 8', () => {
    expect(readInputs(env()).connections).toBe(4)
    expect(readInputs(env({ INPUT_CONNECTIONS: '2' })).connections).toBe(2)
    for (const bad of ['0', '9', 'x', '1.5']) expect(() => readInputs(env({ INPUT_CONNECTIONS: bad }))).toThrow(/connexions/)
  })

  it('exige serveur, identifiant et mot de passe', () => {
    expect(() => readInputs(env({ INPUT_PASSWORD: '' }))).toThrow(/exigés/)
    expect(() => readInputs(env({ INPUT_SERVER: '   ' }))).toThrow(/exigés/)
  })

  it('refuse un saut de ligne dans un secret (il casserait la configuration de curl)', () => {
    expect(() => readInputs(env({ INPUT_PASSWORD: 'a\nb' }))).toThrow(/saut de ligne/)
  })

  it('la commande pin n\'exige ni dossier ni liste', () => {
    const inputs = readInputs({ INPUT_COMMAND: 'pin', INPUT_SERVER: 'h', INPUT_USERNAME: 'u', INPUT_PASSWORD: 'p', 'INPUT_EXPECTED-NAME': 'n' })
    expect(inputs.command).toBe('pin')
    expect(inputs.serverDir).toBeUndefined()
  })

  it('refuse une commande inconnue et un port invalide', () => {
    expect(() => readInputs(env({ INPUT_COMMAND: 'clean' }))).toThrow(/inconnue/)
    expect(() => readInputs(env({ INPUT_PORT: 'abc' }))).toThrow(/Port/)
  })
})
