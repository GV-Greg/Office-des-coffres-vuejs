// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { deploy } from '../../.github/actions/deploy-site/src/deploy.mjs'
import { baseInputs, createFakeServer, makeTree, removeTree, siteOf, writeTree } from './helpers.js'

const V0 = { 'index.html': 'accueil v0', 'assets/app-aaa.js': 'js v0', 'assets/old-111.js': 'ancien', 'robots.txt': 'robots' }
const V1 = { 'index.html': 'accueil v1', 'assets/app-bbb.js': 'js v1', 'assets/lazy-222.js': 'page à la demande', 'robots.txt': 'robots', 'img/logo.png': 'logo' }
const STATE = 'front/.ftp-deploy-sync-state.json'

const trees = []
const tree = (files) => { const dir = makeTree(files); trees.push(dir); return dir }
afterEach(() => { while (trees.length) removeTree(trees.pop()) })

const quiet = () => {}
const run = (server, dir, overrides) => deploy(baseInputs(dir, overrides), { transport: server.transport, log: quiet })
const recorded = (server) => JSON.parse(server.files.get(STATE)).data

describe('premier envoi, envoi sans changement', () => {
  it('sans fichier d\'état : arrêt, rien n\'est écrit', async () => {
    const server = createFakeServer()
    await expect(run(server, tree(V0))).rejects.toThrow(/Fichier d'état absent/)
    expect(server.files.size).toBe(0)
  })

  it('avec allow-missing-state : tout est envoyé, l\'état final suit exactement le dossier', async () => {
    const server = createFakeServer()
    await run(server, tree(V0), { allowMissingState: true })
    expect(siteOf(server)).toEqual(V0)
    expect(recorded(server).map((r) => r.name).sort()).toEqual(['assets', 'assets/app-aaa.js', 'assets/old-111.js', 'index.html', 'robots.txt'])
    expect(server.files.size).toBe(Object.keys(V0).length + 1)
  })

  it('premier envoi : crée le dossier du serveur et ceux qui le portent', async () => {
    const server = createFakeServer()
    await run(server, tree(V0), { allowMissingState: true, serverDir: 'essai/run-1/site/' })
    expect(server.executed.filter((op) => op.kind === 'mkdir').slice(0, 3).map((op) => op.remote)).toEqual(['essai', 'essai/run-1', 'essai/run-1/site'])
  })

  it('un second envoi identique ne fait rien d\'autre que lire l\'état', async () => {
    const server = createFakeServer()
    const dir = tree(V0)
    await run(server, dir, { allowMissingState: true })
    server.executed.length = 0

    const { operations } = await run(server, dir)

    expect(operations).toBe(0)
    expect(server.executed.map((op) => op.kind)).toEqual(['download'])
  })
})

describe('envoi des différences', () => {
  async function deployedV0() {
    const server = createFakeServer()
    const dir = tree(V0)
    await run(server, dir, { allowMissingState: true })
    server.executed.length = 0
    return { server, dir }
  }

  it('remplace, ajoute et retire : le serveur reprend le dossier, sans fichier provisoire', async () => {
    const { server, dir } = await deployedV0()
    writeTree(dir, V1)
    await run(server, dir)
    expect(siteOf(server)).toEqual(V1)
    expect([...server.files.keys()].filter((name) => name.endsWith('.odc-tmp'))).toEqual([])
  })

  it('n\'envoie que ce qui change', async () => {
    const { server, dir } = await deployedV0()
    writeTree(dir, V1)
    await run(server, dir)
    const touched = server.executed.filter((op) => op.kind !== 'download').map((op) => `${op.kind} ${op.remote}`)
    expect(touched).not.toContain('replace front/robots.txt')
    expect(touched).not.toContain('upload front/robots.txt')
  })

  it('un remplacement passe par un nom provisoire, un fichier nouveau est écrit directement', async () => {
    const { server, dir } = await deployedV0()
    writeTree(dir, V1)
    await run(server, dir)
    const ops = server.executed
    expect(ops.find((op) => op.remote === 'front/index.html')).toMatchObject({ kind: 'replace', temp: 'front/index.html.odc-tmp' })
    expect(ops.find((op) => op.remote === 'front/assets/lazy-222.js')).toMatchObject({ kind: 'upload' })
  })

  it('ordre : dossiers, nouveaux, remplacements, fichiers désignés, puis retraits', async () => {
    const { server, dir } = await deployedV0()
    writeTree(dir, V1)
    await run(server, dir, { lastFiles: ['index.html'] })
    const steps = server.executed.filter((op) => op.remote !== STATE && op.kind !== 'download').map((op) => `${op.kind} ${op.remote}`)
    const at = (entry) => steps.indexOf(entry)
    expect(at('mkdir front/img')).toBeLessThan(at('upload front/img/logo.png'))
    expect(at('upload front/assets/lazy-222.js')).toBeLessThan(at('replace front/index.html'))
    expect(at('upload front/assets/app-bbb.js')).toBeLessThan(at('replace front/index.html'))
    // Les anciens fichiers ne partent qu'après la nouvelle page.
    expect(at('replace front/index.html')).toBeLessThan(at('delete front/assets/app-aaa.js'))
    expect(at('replace front/index.html')).toBeLessThan(at('delete front/assets/old-111.js'))
  })

  it('les fichiers courants partent sur plusieurs connexions, les fichiers désignés seuls', async () => {
    const { server, dir } = await deployedV0()
    writeTree(dir, V1)
    const calls = []
    const spy = { run: (ops, options) => { calls.push({ kinds: [...new Set(ops.map((op) => op.remote))], options }); return server.transport.run(ops, options) } }
    await deploy(baseInputs(dir, { lastFiles: ['index.html'] }), { transport: spy, log: quiet })
    const bulk = calls.find((c) => c.kinds.includes('front/assets/lazy-222.js'))
    const last = calls.find((c) => c.kinds.length === 1 && c.kinds[0] === 'front/index.html')
    expect(bulk.options).toEqual({ parallel: 4 })
    expect(last.options).toBeUndefined()
  })

  it('l\'état d\'intention est écrit avant le premier transfert, l\'état final après les retraits', async () => {
    const { server, dir } = await deployedV0()
    writeTree(dir, V1)
    await run(server, dir)
    const kinds = server.executed.map((op) => `${op.kind} ${op.remote}`)
    const states = kinds.map((entry, i) => (entry.endsWith('sync-state.json') ? i : -1)).filter((i) => i >= 0)
    expect(states.length).toBe(3) // lecture, intention, final
    expect(states[1]).toBeLessThan(kinds.findIndex((entry) => entry.startsWith('mkdir')))
    expect(states[2]).toBe(kinds.length - 1)
  })

  it('ne supprime jamais un fichier ajouté à la main, ni un exclu même suivi autrefois', async () => {
    const { server, dir } = await deployedV0()
    server.files.set('front/ajout-manuel.txt', 'à moi')
    // Suivi autrefois, exclu depuis : l'état le connaît encore.
    const state = JSON.parse(server.files.get(STATE))
    state.data.push({ type: 'file', name: 'secret.env', size: 1, hash: 'x' })
    server.files.set(STATE, JSON.stringify(state))
    server.files.set('front/secret.env', 'conservé')

    writeTree(dir, { 'index.html': 'accueil v0' })
    await run(server, dir, { exclude: ['*.env'] })

    expect(server.files.get('front/ajout-manuel.txt')).toBe('à moi')
    expect(server.files.get('front/secret.env')).toBe('conservé')
    expect(server.files.has('front/assets/app-aaa.js')).toBe(false)
  })

  it('un dossier retiré du dépôt n\'est supprimé que vide : un fichier non suivi y reste', async () => {
    const { server, dir } = await deployedV0()
    server.files.set('front/assets/ajout-manuel.txt', 'à moi')
    writeTree(dir, { 'index.html': 'accueil v0', 'robots.txt': 'robots' })

    await run(server, dir)

    expect(server.files.get('front/assets/ajout-manuel.txt')).toBe('à moi')
    expect(server.files.has('front/assets/app-aaa.js')).toBe(false)
    expect(server.folders.has('front/assets')).toBe(true)
  })

  it('un dossier retiré et vide est supprimé', async () => {
    const { server, dir } = await deployedV0()
    writeTree(dir, { 'index.html': 'accueil v0', 'robots.txt': 'robots' })
    await run(server, dir)
    expect(server.folders.has('front/assets')).toBe(false)
  })

  it('essai à blanc : rien n\'est écrit', async () => {
    const { server, dir } = await deployedV0()
    const before = new Map(server.files)
    writeTree(dir, V1)

    const { operations } = await run(server, dir, { dryRun: true })

    expect(operations).toBeGreaterThan(0)
    expect(server.files).toEqual(before)
    expect(server.executed.map((op) => op.kind)).toEqual(['download'])
  })

  it('refuse un dossier local vide', async () => {
    const { server } = await deployedV0()
    await expect(run(server, tree({}))).rejects.toThrow(/Aucun fichier à envoyer/)
  })

  it('refuse un fichier devenu dossier : rien n\'est écrit', async () => {
    const { server, dir } = await deployedV0()
    writeTree(dir, { 'index.html': 'accueil v0', 'robots.txt/ici.txt': 'x' })
    await expect(run(server, dir)).rejects.toThrow(/rien n'est envoyé/)
    expect(server.executed.map((op) => op.kind)).toEqual(['download'])
  })

  it('refuse un état du serveur illisible', async () => {
    const { server, dir } = await deployedV0()
    server.files.set(STATE, '{ pas du json')
    await expect(run(server, dir)).rejects.toThrow(/illisible/)
  })
})

describe('envoi interrompu', () => {
  // Le serveur est à V0, le dépôt passe à V1, la connexion est coupée à la n-ième opération.
  async function interrupted(at) {
    const server = createFakeServer()
    const dir = tree(V0)
    await run(server, dir, { allowMissingState: true })
    server.executed.length = 0
    writeTree(dir, V1)
    server.interruptAt(server.operationCount + at)
    await expect(run(server, dir)).rejects.toThrow(/coupée/)
    server.interruptAt(Infinity)
    return { server, dir }
  }

  async function operationsOfV1() {
    const server = createFakeServer()
    const dir = tree(V0)
    await run(server, dir, { allowMissingState: true })
    const start = server.operationCount
    writeTree(dir, V1)
    await run(server, dir)
    return server.operationCount - start
  }

  it('où que la coupure survienne, annuler le commit ramène le serveur à V0', async () => {
    const total = await operationsOfV1()
    for (let at = 1; at <= total; at++) {
      const { server, dir } = await interrupted(at)
      writeTree(dir, V0) // le commit est annulé
      await run(server, dir)
      expect(siteOf(server), `coupure à l'opération ${at}`).toEqual(V0)
      expect([...server.files.keys()].filter((name) => name.endsWith('.odc-tmp'))).toEqual([])
    }
  })

  it('où que la coupure survienne, renvoyer V1 donne V1', async () => {
    const total = await operationsOfV1()
    for (let at = 1; at <= total; at++) {
      const { server, dir } = await interrupted(at)
      await run(server, dir)
      expect(siteOf(server), `coupure à l'opération ${at}`).toEqual(V1)
    }
  })

  it('un fichier nouveau envoyé avant la coupure, puis retiré du dépôt, est supprimé', async () => {
    const total = await operationsOfV1()
    for (let at = 1; at <= total; at++) {
      const { server, dir } = await interrupted(at)
      writeTree(dir, { 'index.html': 'accueil v2', 'robots.txt': 'robots' }) // ni lazy-222.js ni logo.png
      await run(server, dir)
      expect(siteOf(server), `coupure à l'opération ${at}`).toEqual({ 'index.html': 'accueil v2', 'robots.txt': 'robots' })
    }
  })

  it('l\'état laissé par une coupure avant le premier transfert : tout ce qui est incertain porte une empreinte vide', async () => {
    const { server } = await interrupted(3)
    const state = recorded(server)
    const uncertain = state.filter((r) => r.hash === '').map((r) => r.name).sort()
    expect(uncertain).toEqual(['assets/app-aaa.js', 'assets/app-bbb.js', 'assets/lazy-222.js', 'assets/old-111.js', 'img', 'img/logo.png', 'index.html', 'index.html.odc-tmp'])
    expect(state.find((r) => r.name === 'robots.txt').hash).not.toBe('')
  })

  it('un reste provisoire laissé par une coupure est supprimé au passage suivant', async () => {
    const { server, dir } = await interrupted(3)
    server.files.set('front/index.html.odc-tmp', 'moitié écrit')
    await run(server, dir)
    expect(server.files.has('front/index.html.odc-tmp')).toBe(false)
    expect(siteOf(server)).toEqual(V1)
  })

  it('un dossier supprimé par l\'envoi interrompu est recréé quand le dépôt le reprend', async () => {
    // Coupure juste avant l'écriture de l'état final : retraits et suppression du dossier faits.
    const server = createFakeServer()
    const dir = tree(V0)
    await run(server, dir, { allowMissingState: true })
    writeTree(dir, { 'index.html': 'accueil v1', 'robots.txt': 'robots' })
    const start = server.operationCount
    await run(server, dir)
    const total = server.operationCount - start

    const again = createFakeServer()
    const dir2 = tree(V0)
    await run(again, dir2, { allowMissingState: true })
    writeTree(dir2, { 'index.html': 'accueil v1', 'robots.txt': 'robots' })
    again.interruptAt(again.operationCount + total) // la dernière opération (état final) n'a pas lieu
    await expect(run(again, dir2)).rejects.toThrow(/coupée/)
    again.interruptAt(Infinity)
    expect(again.folders.has('front/assets')).toBe(false)

    writeTree(dir2, V0)
    await run(again, dir2)
    expect(siteOf(again)).toEqual(V0)
    expect(again.folders.has('front/assets')).toBe(true)
  })
})

describe('fichier d\'état : même format que l\'action remplacée', () => {
  it('description, version et enregistrements', async () => {
    const server = createFakeServer()
    await run(server, tree({ 'a/b.txt': 'x' }), { allowMissingState: true })
    const state = JSON.parse(server.files.get(STATE))
    expect(state.version).toBe('1.0.0')
    expect(state.description).toMatch(/^DO NOT DELETE THIS FILE/)
    expect(state.data).toEqual([
      { type: 'folder', name: 'a' },
      { type: 'file', name: 'a/b.txt', size: 1, hash: '2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881' },
    ])
    expect(readFileSync(new URL('../../.github/actions/deploy-site/src/files.mjs', import.meta.url), 'utf8')).toContain("STATE_VERSION = '1.0.0'")
  })
})
