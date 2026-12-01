// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { buildConfig, createTransport, MARK, parseResults, runCurl } from '../../.github/actions/deploy-site/src/transport.mjs'

const ctx = { host: 'hote.exemple.test', port: 21, username: 'compte', password: 'p"a\\ss', pin: 'sha256//CLE=' }
const reply = (...lines) => ({ stdout: lines.map((line) => `${MARK} ${line}\n`).join(''), stderr: '' })

describe('configuration de curl', () => {
  const config = buildConfig(ctx, [
    { kind: 'upload', local: '/tmp/x y.js', remote: 'front/assets/é à.js' },
    { kind: 'replace', local: '/tmp/i.html', remote: 'front/index.html', temp: 'front/index.html.odc-tmp' },
    { kind: 'delete', remote: 'front/old.js' },
    { kind: 'mkdir', remote: 'front/img' },
    { kind: 'rmdir', remote: 'front/vieux' },
    { kind: 'download', local: '/tmp/state.json', remote: 'front/.ftp-deploy-sync-state.json' },
  ])
  const sections = config.trim().split('\nnext\n')

  it('une section par opération, chiffrement obligatoire, clé épinglée et chemins depuis la racine à chacune', () => {
    expect(sections).toHaveLength(6)
    for (const section of sections) {
      expect(section).toContain('ssl-reqd')
      expect(section).toContain('pinnedpubkey = "sha256//CLE="')
      expect(section).toContain('proto = "=ftp"')
      expect(section).toContain('ftp-method = nocwd')
      expect(section).toContain(`write-out = "${MARK} %{exitcode} %{errormsg}\\n"`)
      expect(section).not.toMatch(/write-out = "@/)
    }
  })

  it('échappe le mot de passe et encode les noms de fichiers', () => {
    expect(sections[0]).toContain('user = "compte:p\\"a\\\\ss"')
    expect(sections[0]).toContain('url = "ftp://hote.exemple.test/front/assets/%C3%A9%20%C3%A0.js"')
    expect(sections[0]).toContain('upload-file = "/tmp/x y.js"')
  })

  it('un remplacement s\'envoie sous un nom provisoire puis se renomme par-dessus', () => {
    expect(sections[1]).toContain('url = "ftp://hote.exemple.test/front/index.html.odc-tmp"')
    expect(sections[1]).toContain('quote = "-RNFR front/index.html.odc-tmp"')
    expect(sections[1]).toContain('quote = "-RNTO front/index.html"')
  })

  it('suppressions et dossiers : commandes depuis la racine, sans listage', () => {
    expect(sections[2]).toContain('quote = "DELE front/old.js"')
    expect(sections[3]).toContain('quote = "MKD front/img"')
    expect(sections[4]).toContain('quote = "RMD front/vieux"')
    expect(sections[2]).toMatch(/^head$/m) // sans listage de la racine
    expect(sections[2]).not.toContain('output =')
  })

  it('avec listage (repli), le listage est jeté', () => {
    const config = buildConfig({ ...ctx, listing: true }, [{ kind: 'delete', remote: 'x' }])
    expect(config).toContain('output = "/dev/null"')
    expect(config).not.toMatch(/^head$/m)
  })

  it('un port autre que 21 figure dans l\'adresse', () => {
    expect(buildConfig({ ...ctx, port: 2121 }, [{ kind: 'delete', remote: 'x' }])).toContain('ftp://hote.exemple.test:2121/')
  })

  it('refuse une opération inconnue', () => {
    expect(() => buildConfig(ctx, [{ kind: 'format' }])).toThrow(/inconnue/)
  })
})

describe('résultats de curl', () => {
  it('lit le code et le message de chaque opération', () => {
    expect(parseResults(`bruit\n${MARK} 0 \n${MARK} 21 QUOT command failed with 550\n`)).toEqual([
      { code: 0, message: '' },
      { code: 21, message: 'QUOT command failed with 550' },
    ])
  })
})

describe('transport', () => {
  const wait = vi.fn(async () => {})
  const make = (run) => createTransport(ctx, { run, wait })

  it('une suppression ou un dossier déjà absent n\'est pas une erreur', async () => {
    const results = await make(async () => reply('21 QUOT command failed with 550', '0 ')).run([
      { kind: 'delete', remote: 'a' }, { kind: 'delete', remote: 'b' },
    ])
    expect(results.map((r) => r.absent)).toEqual([true, false])
  })

  it('un état absent (78) ou un dossier absent (9) se lit comme « absent »', async () => {
    for (const code of [78, 9]) {
      const [result] = await make(async () => reply(`${code} The file does not exist`)).run([{ kind: 'download', remote: 'etat' }])
      expect(result.absent).toBe(true)
    }
  })

  it('reprend ce qui échoue, puis s\'arrête', async () => {
    const run = vi.fn(async () => reply('56 Recv failure'))
    await expect(make(run).run([{ kind: 'upload', remote: 'front/a.js', local: 'a' }])).rejects.toThrow(/Échec après 3 essais/)
    expect(run).toHaveBeenCalledTimes(3)
  })

  it('une reprise réussie suffit', async () => {
    const run = vi.fn()
      .mockResolvedValueOnce(reply('0 ', '56 Recv failure'))
      .mockResolvedValueOnce(reply('0 '))
    const results = await make(run).run([{ kind: 'upload', remote: 'a', local: 'a' }, { kind: 'upload', remote: 'b', local: 'b' }])
    expect(results).toHaveLength(2)
    expect(run).toHaveBeenCalledTimes(2)
    expect(run.mock.calls[1][0].match(/upload-file/g)).toHaveLength(1) // seule l'opération en échec est rejouée
  })

  it.each([90, 67, 60])('curl %i (clé refusée, identifiants refusés, certificat refusé) : arrêt immédiat, sans nouvel essai', async (code) => {
    const run = vi.fn(async () => reply(`${code} refusé pour compte et p"a\\ss`))
    await expect(make(run).run([{ kind: 'upload', remote: 'a', local: 'a' }])).rejects.toThrow(/Connexion refusée/)
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('n\'écrit jamais le mot de passe ni l\'identifiant dans ses erreurs', async () => {
    const run = async () => ({ stdout: '', stderr: 'échec avec compte:p"a\\ss' })
    try {
      await make(run).run([{ kind: 'upload', remote: 'a', local: 'a' }])
    } catch (error) {
      expect(error.message).not.toContain('p"a\\ss')
      expect(error.message).not.toContain('compte')
    }
    expect.assertions(2)
  })

  it('une sortie incomplète de curl compte comme un échec', async () => {
    const results = await make(async () => reply('0 ')).run([{ kind: 'delete', remote: 'a' }, { kind: 'delete', remote: 'b' }].slice(0, 1))
    expect(results).toHaveLength(1)
    await expect(make(async () => ({ stdout: '', stderr: '' })).run([{ kind: 'upload', remote: 'a', local: 'a' }])).rejects.toThrow(/curl interrompu/)
  })

  it('traite les opérations par lots de 100', async () => {
    const run = vi.fn(async (config) => reply(...Array(config.split('\nnext\n').length).fill('0 ')))
    await make(run).run(Array.from({ length: 250 }, (_, i) => ({ kind: 'delete', remote: `f${i}` })))
    expect(run).toHaveBeenCalledTimes(3)
  })
})

describe('plusieurs connexions en parallèle', () => {
  const ops = (n) => Array.from({ length: n }, (_, i) => ({ kind: 'delete', remote: `f${i}` }))

  it('ne dépasse jamais le nombre de connexions demandé, et rend les résultats dans l\'ordre', async () => {
    let active = 0
    let peak = 0
    const run = async (config) => {
      active++
      peak = Math.max(peak, active)
      await new Promise((resolve) => setTimeout(resolve, 5))
      active--
      return reply(...Array(config.split('\nnext\n').length).fill('0 '))
    }
    const results = await createTransport(ctx, { run }).run(ops(100), { parallel: 4 })
    expect(peak).toBe(4)
    expect(results.map((r) => r.op.remote)).toEqual(ops(100).map((o) => o.remote))
  })

  it('sans demande, une seule connexion à la fois', async () => {
    let active = 0
    let peak = 0
    const run = async (config) => {
      active++
      peak = Math.max(peak, active)
      await new Promise((resolve) => setTimeout(resolve, 2))
      active--
      return reply(...Array(config.split('\nnext\n').length).fill('0 '))
    }
    await createTransport(ctx, { run }).run(ops(150))
    expect(peak).toBe(1)
  })

  it('un refus de sécurité arrête les autres lots', async () => {
    const run = vi.fn(async () => reply('90 clé refusée'))
    await expect(createTransport(ctx, { run, wait: async () => {} }).run(ops(200), { parallel: 4 })).rejects.toThrow(/Connexion refusée/)
    expect(run.mock.calls.length).toBeLessThanOrEqual(4) // seuls les lots déjà partis ; aucun nouveau
  })

  it('l\'échec définitif d\'un lot est rendu, sans perdre les autres lots', async () => {
    const run = vi.fn(async (config) => (config.includes('f45') ? reply(...Array(config.split('\nnext\n').length).fill('56 coupé')) : reply(...Array(config.split('\nnext\n').length).fill('0 '))))
    await expect(createTransport(ctx, { run, wait: async () => {} }).run(ops(100), { parallel: 3 })).rejects.toThrow(/Échec après 3 essais/)
  })
})

// Le vrai curl, sur une adresse qui ne se résout jamais (aucun accès au réseau) : la configuration
// générée doit être acceptée tout entière et chaque opération rendre un résultat lisible. C'est ce
// que les faux de ces tests ne peuvent pas voir (un « @ » en tête de write-out, par exemple).
describe('configuration lue par le vrai curl', () => {
  it('accepte chaque sorte d\'opération et rend un résultat par opération', async () => {
    const dir = mkdtempSync(`${tmpdir()}/odc-curl-`)
    writeFileSync(`${dir}/envoi`, 'contenu')
    const ops = [
      { kind: 'upload', local: `${dir}/envoi`, remote: 'a/é b.js' },
      { kind: 'replace', local: `${dir}/envoi`, remote: 'a.js', temp: 'a.js.odc-tmp' },
      { kind: 'delete', remote: 'x' }, { kind: 'mkdir', remote: 'd' }, { kind: 'rmdir', remote: 'd' },
      { kind: 'download', local: `${dir}/etat`, remote: 'etat' },
    ]
    try {
      const { stdout } = await runCurl(buildConfig({ ...ctx, host: 'hote.invalid' }, ops))
      const results = parseResults(stdout)
      expect(results).toHaveLength(ops.length)
      // 6 = adresse introuvable : jamais « option mal formée ».
      expect(results.map((r) => r.code)).toEqual(Array(ops.length).fill(6))
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
