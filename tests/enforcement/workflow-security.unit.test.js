// Garde-fous des workflows : aucune action désignée par une étiquette déplaçable, un jeton GitHub en
// lecture seule, et jamais d'envoi FTP en clair vers la production.
import { describe, it, expect } from 'vitest'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const dir = resolve(__dirname, '../../.github/workflows')
const files = readdirSync(dir).filter((name) => name.endsWith('.yml'))
const read = (name) => readFileSync(resolve(dir, name), 'utf-8').replace(/\r\n/g, '\n')

describe('workflows', () => {
  it('sont lus', () => {
    expect(files).toEqual(expect.arrayContaining(['announce.yml', 'deploy.yml', 'tests.yml']))
  })

  it.each(files)('%s : chaque action est désignée par son commit complet, version en commentaire', (name) => {
    const uses = [...read(name).matchAll(/^\s*(?:- )?uses:\s*(.+?)\s*$/gm)].map((match) => match[1])
    const loose = uses.filter((value) => !value.startsWith('./') && !/^[\w.-]+\/[\w./-]+@[0-9a-f]{40} # v?\d+\.\d+\.\d+$/.test(value))
    expect(loose).toEqual([])
  })

  it.each(files)('%s : le jeton GitHub est en lecture seule', (name) => {
    const content = read(name)
    expect(content).toContain('\npermissions:\n  contents: read\n')
    expect(content.match(/permissions:/g)).toHaveLength(1)
  })

  it('l\'envoi du déploiement exige le chiffrement', () => {
    const deploy = read('deploy.yml')
    expect(deploy.match(/uses: SamKirkland\/FTP-Deploy-Action@/g)).toHaveLength(1)
    expect(deploy).toMatch(/^\s+protocol: ftps$/m)
  })
})

describe('construction et envoi séparés', () => {
  const deploy = read('deploy.yml')
  const jobs = deploy.slice(deploy.indexOf('\njobs:\n'))
  const build = jobs.slice(jobs.indexOf('\n  build:\n'), jobs.indexOf('\n  deploy:\n'))
  const send = jobs.slice(jobs.indexOf('\n  deploy:\n'))
  // Les commandes seules, sans les commentaires qui les décrivent.
  const code = (text) => text.replace(/^\s*#.*$/gm, '')

  it('la construction ne reçoit que l\'adresse publique de l\'API', () => {
    expect(build.length).toBeGreaterThan(100)
    const secrets = [...build.matchAll(/secrets\.(\w+)/g)].map((match) => match[1])
    expect(secrets).toEqual(['VITE_API_ENDPOINT_PROD'])
    expect(build).not.toContain('secrets: inherit')
  })

  it('le job qui détient les secrets n\'installe ni ne construit aucun paquet', () => {
    expect(send).toContain('needs: build')
    expect(code(send)).not.toMatch(/\b(npm|npx|yarn|pnpm|composer)\s/)
  })

  it('le site passe en archive, seul dist/ est extrait, et .htaccess est exigé avant l\'envoi', () => {
    expect(build).toContain('tar -cf site.tar dist')
    expect(send).toContain('path: ${{ runner.temp }}/construction')
    expect(send).toContain('site.tar" dist')
    expect(send).toContain('dist/.htaccess')
    expect(send.indexOf('Déballer et contrôler le site')).toBeLessThan(send.indexOf('uses: SamKirkland/FTP-Deploy-Action@'))
  })
})

describe('suivi des actions épinglées', () => {
  const config = readFileSync(resolve(dir, '../dependabot.yml'), 'utf-8').replace(/\r\n/g, '\n')

  it('les propose chaque mois en un seul groupe, sauf l\'action d\'envoi', () => {
    expect(config).toMatch(/package-ecosystem: "github-actions"\n\s+directory: "\/"\n\s+schedule:\n\s+interval: "monthly"/)
    expect(config.match(/^\s+patterns:$/gm)).toHaveLength(1)
    expect(config).toMatch(/ignore:\n(\s+#.*\n)*\s+- dependency-name: "SamKirkland\/FTP-Deploy-Action"/)
  })
})

describe('un seul chemin d\'envoi', () => {
  // L'ancien script affichait le mot de passe FTP et désactivait SSL.
  it('deploy.yml : aucun script de déploiement à la main', () => {
    expect(existsSync(resolve(__dirname, '../../deploy.sh'))).toBe(false)
  })
})
