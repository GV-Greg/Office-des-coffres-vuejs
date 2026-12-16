import { describe, it, expect, vi } from 'vitest'
import { watch, reactive } from 'vue'

// Du portail d'accueil vers l'Accueil, un connecté passe par /login qui le redirige vers `home` (après la vérification du jeton).
// Le loader ne doit dire qu'UNE phrase : « Vous entrez dans l'Office » (contexte `entry`), jamais « la salle » (`room`) ni « le hall » avant.

const auth = reactive({ isLoggedIn: true, checkAuth: () => new Promise(r => setTimeout(() => r(true), 400)) })
vi.mock('../../src/stores/authStore', () => ({ useAuthStore: () => auth }))
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), post: vi.fn() }, ADMIN_ORIGIN: '' }))

describe('loader du portail d\'accueil vers l\'Accueil', () => {
  it('connecté : une seule phrase (« entry ») pendant toute la redirection /login → home', async () => {
    const { default: router } = await import('../../src/router/index.js')
    const { default: useNavigationLoading } = await import('../../src/use/useNavigationLoading.js')
    const { isNavigationLoading, navigationContext } = useNavigationLoading()
    await router.push('/')
    await router.isReady()
    await new Promise(r => setTimeout(r, 200)) // le portique de l'arrivée s'est retiré
    expect(isNavigationLoading.value).toBe(false)

    const shown = new Set()
    watch([isNavigationLoading, navigationContext], ([visible, context]) => { if (visible) shown.add(context) }, { flush: 'sync' })
    await router.push('/login')

    expect(router.currentRoute.value.name).toBe('home')
    expect([...shown]).toEqual(['entry'])
  }, 20000)

  // On est déjà dans l'Office : on en regagne le hall (Greg, 15/12/2026).
  it('vers l\'Accueil depuis une page du site : « le hall », jamais « la salle » ni « vous entrez »', async () => {
    const { default: router } = await import('../../src/router/index.js')
    const { default: useNavigationLoading } = await import('../../src/use/useNavigationLoading.js')
    const { navigationContext } = useNavigationLoading()
    await router.push({ name: 'legal-mentions' })

    await router.push({ name: 'home' })

    expect(router.currentRoute.value.name).toBe('home')
    expect(navigationContext.value).toBe('hall')
  }, 20000)

  // `/app/eco` redirige vers `economy-home` : le portique prend la couleur du module de la page d'arrivée.
  it('entrer dans l\'Économie par /app/eco : « la salle », au jaune du menu', async () => {
    const { default: router } = await import('../../src/router/index.js')
    const { default: useNavigationLoading } = await import('../../src/use/useNavigationLoading.js')
    const { navigationContext, navigationAccent } = useNavigationLoading()

    await router.push('/app/eco')

    expect(router.currentRoute.value.name).toBe('economy-home')
    expect(navigationContext.value).toBe('room')
    expect(navigationAccent.value).toBe('yellow')
  }, 20000)
})
