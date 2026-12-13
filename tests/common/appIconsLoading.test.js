import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

/*
  Icônes de l'application chargées à la demande — src/icons/loadAppIcons.js et les gardes du routeur (src/router/index.js). 13/12/2026.

  Ce que ces tests tiennent :
  - les trois pages du bundle d'entrée (portail, connexion, inscription) et les deux pages « mot de passe oublié » n'attendent pas
    ces icônes ; toute autre page les attend ;
  - les pages embarquées sont exactement ces trois-là : une quatrième page importée d'office ferait regrossir le bundle d'entrée, et une
    page à la demande oubliée de la règle s'afficherait sans icônes ;
  - si le fichier d'icônes ne se charge pas, la navigation échoue avec l'erreur d'ORIGINE (celle que `chunkReload.js` reconnaît) ;
  - le fichier n'est chargé et enregistré qu'une fois.

  tests/setup.js bouchonne `loadAppIcons` pour tous les tests ; chaque test pose ici le sien.
*/

const LOADER = '../../src/icons/loadAppIcons.js'
const APP_ICONS = '../../src/icons/app.js'

const auth = { isLoggedIn: false, checkAuth: () => Promise.resolve(false) }

beforeEach(() => {
  vi.resetModules()
  vi.doMock('../../src/stores/authStore', () => ({ useAuthStore: () => auth }))
  vi.doMock('../../src/api.js', () => ({ http: { get: vi.fn(), post: vi.fn() }, ADMIN_ORIGIN: '' }))
  vi.doMock('notivue', () => ({ push: { error: vi.fn() } }))
})

afterEach(() => {
  vi.doUnmock(LOADER)
  vi.doUnmock(APP_ICONS)
  vi.doUnmock('oh-vue-icons')
  vi.restoreAllMocks()
})

const routerWith = async (loadAppIcons) => {
  vi.doMock(LOADER, () => ({ loadAppIcons }))
  const { default: router, SHELL_ROUTE_NAMES } = await import('../../src/router/index.js')
  return { router, SHELL_ROUTE_NAMES }
}

describe('routeur — icônes de l\'application', () => {
  it.each(['/', '/login', '/register'])('%s (bundle d\'entrée) : les icônes de l\'application ne sont pas demandées', async (path) => {
    const loadAppIcons = vi.fn(() => Promise.resolve())
    const { router } = await routerWith(loadAppIcons)

    await router.push(path)

    expect(router.currentRoute.value.path).toBe(path)
    expect(loadAppIcons).not.toHaveBeenCalled()
  }, 20000)

  it('une page chargée à la demande ne s\'affiche qu\'une fois les icônes arrivées', async () => {
    // Comme le vrai chargeur, le bouchon rend TOUJOURS la même promesse : le routeur l'appelle deux fois (au début de la navigation,
    // puis avant l'affichage), et le second appel peut arriver après `arrived()` si la page est longue à charger.
    let arrived
    const pending = new Promise((resolve) => { arrived = resolve })
    const loadAppIcons = vi.fn(() => pending)
    const { router } = await routerWith(loadAppIcons)
    await router.push('/')

    const navigation = router.push('/verify-email')
    await vi.waitFor(() => expect(loadAppIcons).toHaveBeenCalled())
    // La page est peut-être déjà téléchargée, mais on reste sur le portail tant que les icônes ne sont pas là.
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(router.currentRoute.value.name).toBe('welcome')

    arrived()
    await navigation
    expect(router.currentRoute.value.name).toBe('verify-email')
  }, 20000)

  it.each(['/forgot-password', '/reset-password'])('%s : chargée à la demande, mais n\'attend pas les icônes de l\'application', async (path) => {
    // On y passe depuis la connexion sans écran de chargement, et elle n'emploie que des icônes d'entrée.
    const loadAppIcons = vi.fn(() => new Promise(() => {}))
    const { router } = await routerWith(loadAppIcons)

    await router.push(path)

    expect(router.currentRoute.value.path).toBe(path)
    expect(loadAppIcons).not.toHaveBeenCalled()
  }, 20000)

  it('le téléchargement des icônes part au DÉBUT de la navigation, en même temps que celui de la page', async () => {
    const order = []
    const loadAppIcons = vi.fn(() => { order.push('icônes'); return Promise.resolve() })
    const { router } = await routerWith(loadAppIcons)
    const route = router.getRoutes().find((r) => r.name === 'verify-email')
    const page = route.components.default
    route.components.default = () => { order.push('page'); return page() }

    await router.push('/verify-email')

    expect(order[0]).toBe('icônes')
    expect(order).toContain('page')
  }, 20000)

  it('si les icônes ne se chargent pas, la navigation échoue avec l\'erreur d\'origine', async () => {
    const failure = new Error('Failed to fetch dynamically imported module')
    const { router } = await routerWith(() => Promise.reject(failure))
    const seen = []
    router.onError((error) => seen.push(error))
    await router.push('/')

    await expect(router.push('/verify-email')).rejects.toBe(failure)

    expect(seen).toEqual([failure])
    expect(router.currentRoute.value.name).toBe('welcome')
  }, 20000)

  it('les pages embarquées dans le bundle d\'entrée sont exactement le portail, la connexion et l\'inscription', async () => {
    const { router, SHELL_ROUTE_NAMES } = await routerWith(() => Promise.resolve())
    // Une page chargée à la demande est une fonction `() => import(…)` ; une page embarquée est le composant lui-même.
    const embarquees = router.getRoutes()
      .filter((route) => route.components?.default && typeof route.components.default !== 'function')
      // `maintenance-bypass` n'affiche rien : elle redirige vers l'accueil avant tout rendu.
      .filter((route) => route.name !== 'maintenance-bypass')
      .map((route) => route.name)

    expect(embarquees.sort()).toEqual([...SHELL_ROUTE_NAMES].sort())
    expect([...SHELL_ROUTE_NAMES].sort()).toEqual(['login', 'register', 'welcome'])
  })
})

describe('loadAppIcons', () => {
  const realLoader = async ({ icons, addIcons }) => {
    vi.doUnmock(LOADER)
    vi.doMock('oh-vue-icons', () => ({ addIcons }))
    vi.doMock(APP_ICONS, icons)
    return (await vi.importActual(LOADER)).loadAppIcons
  }

  it('enregistre la liste de app.js, une seule fois même appelé plusieurs fois', async () => {
    const addIcons = vi.fn()
    const factory = vi.fn(() => ({ default: [{ name: 'fa-test-a' }, { name: 'fa-test-b' }] }))
    const loadAppIcons = await realLoader({ icons: factory, addIcons })

    await Promise.all([loadAppIcons(), loadAppIcons()])
    await loadAppIcons()

    expect(factory).toHaveBeenCalledTimes(1)
    expect(addIcons).toHaveBeenCalledTimes(1)
    expect(addIcons).toHaveBeenCalledWith({ name: 'fa-test-a' }, { name: 'fa-test-b' })
  })

  it('un échec de chargement est rendu tel quel, et le reste aux appels suivants', async () => {
    const addIcons = vi.fn()
    const loadAppIcons = await realLoader({ icons: () => { throw new Error('Failed to fetch dynamically imported module') }, addIcons })

    await expect(loadAppIcons()).rejects.toThrow()
    await expect(loadAppIcons()).rejects.toThrow()

    expect(addIcons).not.toHaveBeenCalled()
  })
})
