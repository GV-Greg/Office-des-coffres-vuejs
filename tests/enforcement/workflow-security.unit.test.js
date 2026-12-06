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

  it('l\'envoi du déploiement passe par l\'action locale, qui exige le chiffrement et la clé épinglée', () => {
    const deploy = read('deploy.yml')
    expect(deploy.match(/uses: \.\/\.github\/actions\/deploy-site$/gm)).toHaveLength(1)
    expect(deploy).not.toMatch(/uses: SamKirkland/) // citée en commentaire, plus utilisée
    expect(deploy).toMatch(/expected-name: \$\{\{ secrets\.FTP_CERT_NAME \}\}/)
    expect(deploy).toMatch(/server-dir: \/front\/$/m)
    expect(deploy).toMatch(/last-files: index\.html$/m)
  })

  it('chaque appel de l\'action passe adresse, identifiant, mot de passe et nom attendu par secrets.*, jamais en clair', () => {
    for (const name of files) {
      const content = read(name)
      const calls = content.split(/uses: \.\/\.github\/actions\/deploy-site/).slice(1)
      for (const call of calls) {
        const block = call.split(/\n\s*- (?:name|uses):/)[0]
        for (const key of ['server', 'username', 'password', 'expected-name']) {
          expect(block, `${name} ${key}`).toMatch(new RegExp(`^\\s+${key}: \\$\\{\\{ secrets\\.[A-Z_]+ \\}\\}\\s*$`, 'm'))
        }
      }
    }
  })

  it('le déploiement s\'arrête, sans rien envoyer, quand le secret du nom attendu manque', () => {
    const deploy = read('deploy.yml')
    expect(deploy.indexOf('FTP_CERT_NAME absent')).toBeGreaterThan(0)
    expect(deploy.indexOf('FTP_CERT_NAME absent')).toBeLessThan(deploy.indexOf('uses: ./.github/actions/deploy-site'))
  })
})

describe('action d\'envoi', () => {
  const action = resolve(__dirname, '../../.github/actions/deploy-site')
  const source = (name) => readFileSync(resolve(action, 'src', name), 'utf-8')

  it('chiffrement obligatoire, clé épinglée à chaque connexion, un seul protocole autorisé', () => {
    const transport = source('transport.mjs')
    expect(transport).toContain("'ssl-reqd'")
    expect(transport).toContain('pinnedpubkey')
    expect(transport).toContain('proto = "=ftp"')
    expect(transport.match(/spawn\(/g)).toHaveLength(1)
    // Identifiants par l'entrée standard, jamais sur la ligne de commande.
    expect(transport).toContain("['--config', '-']")
  })

  it('le certificat est vérifié PENDANT la négociation : aucune option qui affaiblit la vérification, nulle part', () => {
    for (const name of readdirSync(resolve(action, 'src'))) {
      const code = source(name).split('\n').filter((line) => !line.trim().startsWith('//') && !line.trim().startsWith('*')).join('\n')
      expect(code, name).not.toMatch(/rejectUnauthorized/)
      expect(code, name).not.toMatch(/\binsecure\b/)
      expect(code, name).not.toMatch(/NODE_TLS_REJECT_UNAUTHORIZED/)
      expect(code, name).not.toContain('-untrusted')
    }
  })

  it('les autorités de confiance de la vérification ne viennent jamais du serveur : `roots` (essais) est la seule entrée, jamais alimentée par la production', () => {
    const certificate = source('certificate.mjs')
    expect(certificate.match(/options\.ca = roots/g)).toHaveLength(1)
    expect(source('main.mjs')).not.toMatch(/roots/)
    // Les certificats lus sur le serveur ne vont qu'à `cacert` de curl, après la négociation vérifiée.
    expect(source('main.mjs')).toMatch(/establishPin\(\{ host: inputs\.server, expectedName: inputs\.expectedName, log/)
  })

  it('curl vérifie lui-même la chaîne et le nom : jamais `insecure`, adresse du certificat et connect-to', () => {
    const transport = source('transport.mjs')
    expect(transport).not.toMatch(/'insecure'/)
    expect(transport).toContain('connect-to')
    expect(transport).toContain('cacert')
  })

  it('aucun ::add-mask:: : les entrées viennent de secrets.*, que GitHub masque, et les blancs sont refusés plutôt que rognés', () => {
    for (const name of readdirSync(resolve(action, 'src'))) {
      const code = source(name).split('\n').filter((line) => !line.trim().startsWith('//') && !line.trim().startsWith('*')).join('\n')
      expect(code, name).not.toContain('add-mask')
    }
    // Les secrets (adresse, identifiant, nom attendu) ne sont jamais rognés en silence.
    expect(source('inputs.mjs')).not.toMatch(/get\('(server|username|expected-name)'\)\.trim\(\)/)
  })

  it('JavaScript sans dépendance : aucun paquet à installer dans le job qui détient les secrets', () => {
    const manifest = readFileSync(resolve(action, 'action.yml'), 'utf-8')
    expect(manifest).toMatch(/using: node24$/m)
    expect(existsSync(resolve(action, 'package.json'))).toBe(false)
    expect(existsSync(resolve(action, 'node_modules'))).toBe(false)
    const imports = readdirSync(resolve(action, 'src')).flatMap((name) => [...source(name).matchAll(/^import .* from '([^']+)'/gm)].map((m) => m[1]))
    expect(imports.filter((from) => !from.startsWith('node:') && !from.startsWith('./'))).toEqual([])
  })
})

describe('file d\'attente et délais', () => {
  const deploy = read('deploy.yml')

  it('un seul envoi à la fois, dans l\'ordre, sans jamais en annuler un', () => {
    expect(deploy).toContain('\nconcurrency:\n  group: deploy-production\n  queue: max\n')
    expect(deploy).not.toContain('cancel-in-progress: true')
  })

  it('une exécution bloquée ne fige pas la file : un délai sur la construction et sur l\'envoi', () => {
    expect(deploy.match(/^ {4}timeout-minutes: \d+$/gm)).toHaveLength(2)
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
    expect(send.indexOf('Déballer et contrôler le site')).toBeLessThan(send.indexOf('uses: ./.github/actions/deploy-site'))
  })
})

describe('suivi des actions épinglées', () => {
  const config = readFileSync(resolve(dir, '../dependabot.yml'), 'utf-8').replace(/\r\n/g, '\n')

  it('les propose chaque mois en un seul groupe', () => {
    expect(config).toMatch(/package-ecosystem: "github-actions"\n\s+directory: "\/"\n\s+schedule:\n\s+interval: "monthly"/)
    expect(config.match(/^\s+patterns:$/gm)).toHaveLength(1)
    // L'action d'envoi est locale : plus d'action tierce à garder dans une version essayée.
    expect(config).not.toContain('ignore:')
    expect(config).not.toContain('SamKirkland')
  })
})

describe('un seul chemin d\'envoi', () => {
  // L'ancien script affichait le mot de passe FTP et désactivait SSL.
  it('deploy.yml : aucun script de déploiement à la main', () => {
    expect(existsSync(resolve(__dirname, '../../deploy.sh'))).toBe(false)
  })
})
