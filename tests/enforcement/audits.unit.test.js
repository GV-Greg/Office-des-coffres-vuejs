// La décision du job « audits » (scripts/audits.mjs), sur des rapports fabriqués : ni réseau, ni date du jour, ni
// liste d'exceptions réelle (une exception expirée ne doit pas arrêter un déploiement).
import { describe, it, expect } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { executer } from '../../scripts/audits.mjs'

function lancer(npm, exceptions = []) {
  const dossier = mkdtempSync(join(tmpdir(), 'odc-audits-'))
  const ecrire = (nom, contenu) => {
    const fichier = join(dossier, nom)
    writeFileSync(fichier, typeof contenu === 'string' ? contenu : JSON.stringify(contenu))
    return fichier
  }
  const resultat = executer({ npm: ecrire('npm.json', npm), exceptions: ecrire('exceptions.json', exceptions), aujourdhui: '2030-01-10' })
  rmSync(dossier, { recursive: true })
  return { code: resultat.code, texte: [...resultat.lignes.map((ligne) => ligne.join(' ')), resultat.resume].join('\n') }
}

const propre = { auditReportVersion: 2, vulnerabilities: {} }
const rapport = (gravite) => ({
  auditReportVersion: 2,
  vulnerabilities: {
    fautif: { severity: gravite, via: [{ source: 1, name: 'fautif', severity: gravite, title: 'Avis d\'essai', url: 'https://github.com/advisories/GHSA-essa-ipak-nppm' }] },
    dependant: { severity: gravite, via: ['fautif'] },
  },
})
const exception = (expiration) => [{ id: 'ghsa-essa-ipak-nppm', motif: 'sans correctif', expiration }]

describe('décision des audits', () => {
  it('aucun avis : rien ne bloque', () => {
    expect(lancer(propre).code).toBe(0)
  })

  it.each(['high', 'critical', undefined, 'inconnue'])('un avis « %s » bloque, compté une seule fois', (gravite) => {
    const { code, texte } = lancer(rapport(gravite))
    expect(code).toBe(1)
    expect(texte).toContain('Audits : 1 avis, 1 bloquant(s)')
  })

  it.each(['info', 'low', 'moderate'])('un avis « %s » ne bloque pas', (gravite) => {
    expect(lancer(rapport(gravite)).code).toBe(0)
  })

  it('une exception vaut jusqu\'à sa date comprise, et prévient sept jours avant', () => {
    const { code, texte } = lancer(rapport('high'), exception('2030-01-10'))
    expect(code).toBe(0)
    expect(texte).toContain('expire dans 0 jour(s)')
  })

  it('une exception lointaine ne prévient pas', () => {
    expect(lancer(rapport('high'), exception('2030-03-01')).texte).not.toContain('warning')
  })

  it('une exception expirée fait échouer, même quand son avis a disparu', () => {
    const { code, texte } = lancer(propre, exception('2030-01-09'))
    expect(code).toBe(1)
    expect(texte).toContain('Exception expirée')
  })

  it.each([
    ['sans date', [{ id: 'x', motif: 'm' }]],
    ['sans motif', [{ id: 'x', expiration: '2030-03-01' }]],
    ['date impossible', [{ id: 'x', motif: 'm', expiration: '2030-02-30' }]],
    ['pas un tableau', {}],
  ])('exception refusée : %s', (_nom, exceptions) => {
    expect(lancer(propre, exceptions).code).toBe(2)
  })

  it.each([
    ['vide', ''],
    ['en erreur', { error: { code: 'ENOTFOUND' } }],
    ['sans avis lisible', { auditReportVersion: 2, vulnerabilities: { p: { severity: 'high', via: ['q'] } } }],
  ])('un rapport %s n\'est jamais « rien à signaler »', (_nom, npm) => {
    expect(lancer(npm).code).toBe(2)
  })
})
