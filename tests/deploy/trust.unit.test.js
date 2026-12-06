// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writeTrustFiles } from '../../.github/actions/deploy-site/src/trust.mjs'
import { createPki } from './pki.js'

// Ce que la commande `pin` dépose pour `curl` : le nom, et les intermédiaires seulement quand la chaîne en compte.
let pki
let base
beforeAll(() => {
  pki = createPki()
  base = mkdtempSync(join(tmpdir(), 'odc-trust-test-'))
})
afterAll(() => {
  pki.cleanup()
  rmSync(base, { recursive: true, force: true })
})

describe('writeTrustFiles', () => {
  it('écrit le nom et la chaîne des intermédiaires en PEM', () => {
    const der = pki.der('serveur.pem')
    const { nameFile, chainFile } = writeTrustFiles({ name: 'machine.exemple.test', intermediates: [der], base })

    expect(readFileSync(nameFile, 'utf-8')).toBe('machine.exemple.test\n')
    const pem = readFileSync(chainFile, 'utf-8')
    expect(pem.startsWith('-----BEGIN CERTIFICATE-----\n')).toBe(true)
    expect(pem.trimEnd().endsWith('-----END CERTIFICATE-----')).toBe(true)
  })

  it('sans intermédiaire, aucun fichier de chaîne (curl garde les autorités du système)', () => {
    const { nameFile, chainFile } = writeTrustFiles({ name: 'machine.exemple.test', intermediates: [], base })

    expect(chainFile).toBeNull()
    expect(readFileSync(nameFile, 'utf-8')).toBe('machine.exemple.test\n')
  })

  it('les fichiers ne sont lisibles que par leur propriétaire, dans un dossier à part', () => {
    const a = writeTrustFiles({ name: 'x', intermediates: [pki.der('serveur.pem')], base })
    const b = writeTrustFiles({ name: 'x', intermediates: [], base })

    expect(statSync(a.nameFile).mode & 0o077).toBe(0)
    expect(statSync(a.chainFile).mode & 0o077).toBe(0)
    expect(a.dir).not.toBe(b.dir)
  })
})
