import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { reactive, watch } from 'vue'

/*
  Les règles du portique (Greg, 15/12/2026), sur les VRAIES routes : le module de chaque page (règle 1), quand un portique se montre et
  de quelle couleur (règle 2), sa durée et sa fermeture (règle 3). La navigation réelle est tenue en suspens par une garde posée par le
  test, derrière celles du routeur : le portique est celui que le routeur a posé, les minuteurs sont ceux du vrai code.
*/
const auth = reactive({ isLoggedIn: false, checkAuth: () => Promise.resolve(true) })
vi.mock('../../src/stores/authStore', () => ({ useAuthStore: () => auth }))
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), post: vi.fn() }, ADMIN_ORIGIN: '' }))

const LONG = 30000
let router
let loading
let portalFor
let START_LOCATION

beforeAll(async () => {
  ;({ default: router } = await import('../../src/router/index.js'))
  ;({ default: loading } = await import('../../src/use/useNavigationLoading.js'))
  ;({ portalFor } = await import('../../src/modules/navigationPortal.js'))
  ;({ START_LOCATION } = await import('vue-router'))
  loading = loading()
}, LONG)

const at = address => router.resolve(address)
const moduleAt = address => at(address).meta.module

// ── Règle 1 — chaque page dit son module ─────────────────────────────────────────────────────────

describe('règle 1 : chaque page dit son module', () => {
  it.each([
    ['/app/eco', 'economy'], ['/app/eco/mines', 'economy'], ['/app/eco/registre', 'economy'], ['/app/eco/registre/prix', 'economy'],
    ['/app/eco/inventaire', 'economy'], ['/app/eco/naissances', 'economy'], ['/app/eco/balance', 'economy'], ['/app/eco/registre-stocks', 'economy'],
    ['/app/secu', 'security'], ['/app/secu/guet', 'security'], ['/app/secu/douane', 'security'], ['/app/secu/customs-table', 'security'],
    ['/app/secu/douaniers', 'desk'],
    ['/app/anim', 'animation'], ['/app/anim/decode', 'animation'], ['/app/anim/decode/ma-salle', 'animation'], ['/app/anim/grille', 'animation'],
    ['/app/anim/grille/mes-grilles/12', 'animation'],
    ['/app/mon-bureau', 'desk'], ['/app/mon-bureau/prix', 'desk'], ['/app/province', 'desk'],
    ['/app/profil', 'profile'], ['/app/character/new', 'profile'],
    ['/app/company', 'company'],
    ['/app/', 'home'],
    ['/', null], ['/login', null], ['/register', null], ['/forgot-password', null], ['/reset-password', null],
    ['/verify-email', null], ['/verify-email-change', null], ['/maintenance/secret', null],
    ['/legal/cookies', null], ['/legal/privacy', null], ['/legal/data', null], ['/legal/mentions', null],
    ['/public/activite/decode/abc', null], ['/public/activite/grille/abc', null],
    ['/une/adresse/inconnue', null],
  ])('%s a le module %s', (address, expected) => {
    expect(moduleAt(address)).toBe(expected)
  })

  // Toutes les routes déclarées, pas seulement celles qu'on a pensé à lister : aucune ne laisse son module absent.
  const concrete = path => path.replace(/:\w+(\([^)]*\))?[?*+]?/g, token => (/[?*]$/.test(token) ? '' : '1'))
  const expectedFor = (address) => {
    if (address.startsWith('/app/secu/douaniers')) return 'desk'
    if (address.startsWith('/app/eco')) return 'economy'
    if (address.startsWith('/app/secu')) return 'security'
    if (address.startsWith('/app/anim')) return 'animation'
    if (address.startsWith('/app/mon-bureau') || address.startsWith('/app/province')) return 'desk'
    if (address.startsWith('/app/profil') || address.startsWith('/app/character/new')) return 'profile'
    if (address.startsWith('/app/company')) return 'company'
    if (address === '/app/') return 'home'
    return null
  }

  it('aucune route n\'a un module absent, et chaque module suit l\'adresse', () => {
    const records = router.getRoutes().filter(record => record.name !== 'not-found')
    expect(records.length).toBeGreaterThan(40)

    const addresses = records.map(record => concrete(record.path))
    const absent = addresses.filter(address => moduleAt(address) === undefined)
    const wrong = addresses.filter(address => moduleAt(address) !== undefined && moduleAt(address) !== expectedFor(address))

    expect(absent).toEqual([])
    expect(wrong).toEqual([])
    // Le témoin : la sonde reconnaît bien une route d'un module et une route publique.
    expect(addresses).toContain('/app/eco/mines')
    expect(addresses).toContain('/legal/mentions')
  })
})

// ── Règle 2 — quand un portique se montre (portalFor) ────────────────────────────────────────────

describe('règle 2 : portalFor', () => {
  it.each([
    ['/app/eco/mines', '/app/eco/balance'],
    ['/app/secu', '/app/secu/guet'],
    ['/app/secu/guet', '/app/secu/customs-table'],
    ['/app/anim', '/app/anim/decode'],
    ['/app/mon-bureau', '/app/mon-bureau/prix'],
  ])('entre deux pages d\'un même module (%s → %s) : aucun portique', (from, to) => {
    expect(portalFor(at(to), at(from), { loggedIn: true })).toBeNull()
    expect(portalFor(at(from), at(to), { loggedIn: false })).toBeNull()
  })

  it.each([
    ['/app/company', '/app/eco/mines', 'yellow'],
    ['/app/company', '/app/secu', 'rose'],
    ['/app/eco/mines', '/app/anim', 'teal'],
    ['/app/eco/mines', '/app/mon-bureau', 'violet'],
    ['/app/eco/mines', '/app/profil', 'slate'],
    ['/app/eco/mines', '/app/company', 'blue'],
    ['/app/', '/app/eco/mines', 'yellow'],
    ['/app/secu/guet', '/app/secu/douaniers', 'violet'], // redirigée : c'est Mon bureau qui s'ouvre
  ])('d\'un module à un autre (%s → %s) : la salle, à la couleur du module d\'arrivée (%s)', (from, to, accent) => {
    expect(portalFor(at(to), at(from), { loggedIn: true })).toEqual({ context: 'room', accent })
  })

  it.each(['/app/eco/mines', '/app/secu/guet', '/app/anim/decode', '/app/mon-bureau', '/app/profil', '/app/company'])(
    'de %s vers l\'Accueil : le hall, orange, jamais l\'entrée',
    (from) => {
      for (const loggedIn of [true, false]) {
        const portal = portalFor(at('/app/'), at(from), { loggedIn })
        expect(portal).toEqual({ context: 'hall', accent: 'orange' })
        expect(portal.context).not.toBe('entry')
      }
    },
  )

  it.each(['/app/eco/mines', '/app/', '/login'])('de %s vers une page hors module (légale, inscription, mot de passe oublié) : aucun portique', (from) => {
    for (const to of ['/legal/mentions', '/legal/privacy', '/register', '/forgot-password']) {
      expect(portalFor(at(to), at(from), { loggedIn: true }), `${from} → ${to}`).toBeNull()
    }
  })

  it.each([
    ['/app/eco/mines', 'yellow'], ['/app/secu', 'rose'], ['/app/anim', 'teal'],
    ['/app/mon-bureau', 'violet'], ['/app/profil', 'slate'], ['/app/company', 'blue'],
  ])('arrivée sur la page d\'un module (%s) : toujours un portique, la salle, à sa couleur (%s)', (to, accent) => {
    expect(portalFor(at(to), START_LOCATION, { loggedIn: false })).toEqual({ context: 'room', accent })
    expect(portalFor(at(to), START_LOCATION, { loggedIn: true })).toEqual({ context: 'room', accent })
  })

  it.each(['/app/', '/legal/mentions', '/legal/cookies', '/'])('arrivée sur %s (Accueil, page légale, portail d\'accueil) : toujours l\'entrée, orange, sans attendre', (to) => {
    for (const loggedIn of [true, false]) {
      expect(portalFor(at(to), START_LOCATION, { loggedIn })).toEqual({ context: 'entry', accent: 'orange' })
    }
  })

  it.each(['/', '/login'])('de %s vers l\'Accueil : l\'entrée, orange, mais seulement si l\'attente dure', (from) => {
    for (const loggedIn of [true, false]) {
      expect(portalFor(at('/app/'), at(from), { loggedIn })).toEqual({ context: 'entry', accent: 'orange', delayed: true })
    }
  })
})

// ── Règles 2 et 3 sur la navigation réelle ───────────────────────────────────────────────────────

describe('navigation réelle', () => {
  let events
  let stopWatching
  let removers

  // L'état du portique : une ligne à chaque fois qu'il apparaît (« contexte/couleur ») ou se ferme.
  const record = () => {
    events = []
    stopWatching?.()
    stopWatching = watch(
      loading.isNavigationLoading,
      shown => events.push(shown ? `${loading.navigationContext.value}/${loading.navigationAccent.value}` : 'closed'),
      { flush: 'sync' },
    )
  }
  // Se placer sur une page sans compter la navigation : le portique est refermé, rien n'est enregistré.
  const go = async (address) => {
    await router.push(address)
    loading.stopNavigationLoading({ now: true })
  }
  // Tient la navigation suivante en suspens, après les gardes du routeur : le portique est déjà posé, la page n'arrive pas.
  const holdNavigation = () => {
    const gate = { release: null }
    removers.push(router.beforeEach(() => new Promise((resolve) => { gate.release = resolve })))
    return gate
  }
  const letPass = (gate) => {
    gate.release()
  }

  beforeEach(() => {
    auth.isLoggedIn = false
    removers = []
    vi.useFakeTimers()
    record()
  })

  afterEach(() => {
    removers.forEach(remove => remove())
    stopWatching?.()
    loading.stopNavigationLoading({ now: true })
    vi.useRealTimers()
  })

  it('d\'une page à l\'autre dans le même module, aucun portique, même après une longue attente', async () => {
    await go('/app/eco/mines')
    record()
    const gate = holdNavigation()
    const navigation = router.push('/app/eco/balance')
    await vi.advanceTimersByTimeAsync(0)
    expect(gate.release, 'la navigation attend bien la garde du test').toBeTypeOf('function')

    await vi.advanceTimersByTimeAsync(2000)
    expect(loading.isNavigationLoading.value).toBe(false)

    letPass(gate)
    await navigation
    expect(router.currentRoute.value.name).toBe('economy-inventory-balance')
    expect(events).toEqual([])
  }, LONG)

  it.each([
    ['/app/secu/guet', '/app/eco/mines', 'room/yellow'],
    ['/app/eco/mines', '/app/secu/guet', 'room/rose'],
    ['/app/eco/mines', '/app/anim', 'room/teal'],
    ['/app/eco/mines', '/app/company', 'room/blue'],
  ])('de %s à %s : le portique est montré tout de suite (%s)', async (from, to, expected) => {
    await go(from)
    record()
    const gate = holdNavigation()
    const navigation = router.push(to)
    await vi.advanceTimersByTimeAsync(0)

    expect(gate.release).toBeTypeOf('function')
    expect(loading.isNavigationLoading.value).toBe(true)
    expect(events).toEqual([expected])

    letPass(gate)
    await navigation
  }, LONG)

  it('d\'une page d\'un module à l\'Accueil : le hall, orange, montré tout de suite', async () => {
    await go('/app/eco/mines')
    record()
    const gate = holdNavigation()
    const navigation = router.push('/app/')
    await vi.advanceTimersByTimeAsync(0)

    expect(loading.isNavigationLoading.value).toBe(true)
    expect(events).toEqual(['hall/orange'])

    letPass(gate)
    await navigation
    expect(events.some(event => event.startsWith('entry'))).toBe(false)
  }, LONG)

  it.each([
    ['/app/', '/legal/mentions'],
    ['/app/eco/mines', '/forgot-password'],
  ])('de %s vers la page hors module %s : aucun portique, même après une longue attente', async (from, to) => {
    await go(from)
    record()
    const gate = holdNavigation()
    const navigation = router.push(to)
    await vi.advanceTimersByTimeAsync(0)
    expect(gate.release).toBeTypeOf('function')

    await vi.advanceTimersByTimeAsync(2000)
    expect(loading.isNavigationLoading.value).toBe(false)

    letPass(gate)
    await navigation
    expect(router.currentRoute.value.path).toBe(to)
    expect(events).toEqual([])
  }, LONG)

  it.each(['/', '/login'])('de %s vers l\'Accueil : rien à 149 ms, l\'entrée montrée à 150 ms', async (from) => {
    await go(from)
    record()
    const gate = holdNavigation()
    const navigation = router.push('/app/')
    await vi.advanceTimersByTimeAsync(0)
    expect(gate.release).toBeTypeOf('function')
    expect(loading.isNavigationLoading.value).toBe(false)

    await vi.advanceTimersByTimeAsync(149)
    expect(loading.isNavigationLoading.value).toBe(false)
    expect(events).toEqual([])

    await vi.advanceTimersByTimeAsync(1)
    expect(loading.isNavigationLoading.value).toBe(true)
    expect(events).toEqual(['entry/orange'])

    letPass(gate)
    await navigation
  }, LONG)

  it.each(['/', '/login'])('de %s vers l\'Accueil, page prête tout de suite : l\'écran ne se montre jamais', async (from) => {
    await go(from)
    record()

    await router.push('/app/')

    expect(router.currentRoute.value.name).toBe('home')
    expect(events).toEqual([])
    expect(loading.isNavigationLoading.value).toBe(false)
    await vi.advanceTimersByTimeAsync(500)
    expect(events).toEqual([])
  }, LONG)

  it('un changement de module reste à l\'écran 150 ms au moins, même si la page est déjà prête', async () => {
    await go('/app/eco/mines')
    record()

    await router.push('/app/secu/guet')
    expect(router.currentRoute.value.name).toBe('security-guet')
    expect(events).toEqual(['room/rose'])
    expect(loading.isNavigationLoading.value).toBe(true)

    await vi.advanceTimersByTimeAsync(149)
    expect(loading.isNavigationLoading.value).toBe(true)
    await vi.advanceTimersByTimeAsync(1)
    expect(loading.isNavigationLoading.value).toBe(false)
    expect(events).toEqual(['room/rose', 'closed'])
  }, LONG)

  it('le module affiché suit la navigation réussie', async () => {
    await go('/app/secu/guet')
    expect(loading.currentModule.value).toBe('security')
    await go('/legal/mentions')
    expect(loading.currentModule.value).toBeNull()
    await go('/app/eco/mines')
    expect(loading.currentModule.value).toBe('economy')
  }, LONG)

  it('une page introuvable : l\'écran se ferme aussitôt, sans attendre sa durée minimale', async () => {
    await go('/app/')
    record()
    removers.push(router.addRoute({
      path: '/app/eco/introuvable',
      name: 'test-page-introuvable',
      meta: { module: 'economy' },
      component: () => Promise.reject(new Error('Failed to fetch dynamically imported module')),
    }))

    await expect(router.push('/app/eco/introuvable')).rejects.toThrow('Failed to fetch dynamically imported module')

    // Montré (c'est un changement de module), puis fermé sans qu'aucun minuteur n'ait avancé.
    expect(events).toEqual(['room/yellow', 'closed'])
    expect(loading.isNavigationLoading.value).toBe(false)
    expect(loading.currentModule.value).toBe('home')
    await vi.advanceTimersByTimeAsync(500)
    expect(events).toEqual(['room/yellow', 'closed'])
  }, LONG)

  it('une erreur dans le routeur : l\'écran se ferme aussitôt', async () => {
    await go('/app/')
    record()
    removers.push(router.beforeEach(() => { throw new Error('panne du routeur') }))

    await expect(router.push('/app/eco/mines')).rejects.toThrow('panne du routeur')

    expect(events).toEqual(['room/yellow', 'closed'])
    expect(loading.isNavigationLoading.value).toBe(false)
    expect(router.currentRoute.value.name).toBe('home')
  }, LONG)

  it('une navigation refusée par une garde : l\'écran se retire, au plus tard à 150 ms', async () => {
    await go('/app/')
    record()
    removers.push(router.beforeEach(() => false))

    await router.push('/app/eco/mines')

    expect(router.currentRoute.value.name).toBe('home')
    expect(events).toEqual(['room/yellow'])
    await vi.advanceTimersByTimeAsync(150)
    expect(loading.isNavigationLoading.value).toBe(false)
    expect(events).toEqual(['room/yellow', 'closed'])
  }, LONG)
})

// ── Règle 2, arrivée : la première navigation de la page, sur un routeur neuf ────────────────────

describe('arrivée sur le site (première navigation)', () => {
  let events
  let stopWatching

  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    stopWatching?.()
    vi.useRealTimers()
  })

  async function arrive(address) {
    vi.resetModules()
    const { default: fresh } = await import('../../src/router/index.js')
    const state = (await import('../../src/use/useNavigationLoading.js')).default()
    events = []
    stopWatching = watch(
      state.isNavigationLoading,
      shown => events.push(shown ? `${state.navigationContext.value}/${state.navigationAccent.value}` : 'closed'),
      { flush: 'sync' },
    )
    await fresh.push(address)
    const shownAtOnce = [...events]
    state.stopNavigationLoading({ now: true })
    return shownAtOnce
  }

  it.each([
    ['/app/eco/mines', 'room/yellow'],
    ['/app/secu/guet', 'room/rose'],
    ['/app/anim', 'room/teal'],
  ])('arriver sur %s : un portique tout de suite, %s', async (address, expected) => {
    expect(await arrive(address)).toEqual([expected])
  }, LONG)

  it.each(['/', '/app/', '/legal/mentions'])('arriver sur %s (portail d\'accueil, Accueil, page légale) : l\'entrée, orange, tout de suite', async (address) => {
    expect(await arrive(address)).toEqual(['entry/orange'])
  }, LONG)
})
