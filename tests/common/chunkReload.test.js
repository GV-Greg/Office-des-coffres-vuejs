import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { createRouter, createMemoryHistory } from 'vue-router'
import { setActivePinia, createPinia } from 'pinia'
import { push } from 'notivue'
import i18n from '@/i18n/index'
import { recoverFromChunkFailure, closedDoor, SITE_CHECK_TIMEOUT_MS } from '@/modules/chunkReload'

vi.mock('notivue', () => ({ push: { error: vi.fn() } }))

// Ce que fait l'assistant de Vite quand un fichier manque : l'événement, puis la même erreur.
const missingChunk = () => {
  const error = new TypeError('Failed to fetch dynamically imported module')
  const event = new Event('vite:preloadError', { cancelable: true })
  event.payload = error
  window.dispatchEvent(event)
  return Promise.reject(error)
}

const Page = { render: () => null }

function setup() {
  const assign = vi.fn()
  const handled = []
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: Page },
      { path: '/autre', component: Page },
      { path: '/manquante', component: missingChunk },
      { path: '/en-panne', component: () => Promise.reject(new Error('autre panne')) },
    ],
  })
  router.onError((error, to, from) => {
    handled.push(recoverFromChunkFailure(router, error, to, from, assign))
  })
  // Rend la main une fois la navigation ratée ET la reprise terminée.
  const go = async (path) => {
    await router.push(path).catch(() => {})
    await Promise.all(handled)
  }
  return { router, assign, handled, go }
}

const online = () => vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }))
const message = () => i18n.global.t('Common.PageLoadFailed')

describe('page à la demande dont le fichier manque', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    push.error.mockClear()
    closedDoor.value = false
    i18n.global.locale.value = 'fr'
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('en cours de navigation, site joignable : charge la destination demandée, sans message', async () => {
    online()
    const { assign, go } = setup()
    await go('/')

    await go('/manquante?ville=3')

    expect(assign).toHaveBeenCalledExactlyOnceWith('/manquante?ville=3')
    expect(fetch).toHaveBeenCalledWith('/', expect.objectContaining({ method: 'HEAD', cache: 'no-store' }))
    expect(push.error).not.toHaveBeenCalled()
  })

  it('navigation initiale (donc après le rechargement) : jamais de second rechargement', async () => {
    online()
    const { assign, go } = setup()

    await go('/manquante')

    expect(assign).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
    // Rien d'autre à l'écran : la page « porte close » plutôt qu'un message.
    expect(closedDoor.value).toBe(true)
    expect(push.error).not.toHaveBeenCalled()
  })

  it.each([
    ['réseau coupé', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['site en erreur', () => Promise.resolve({ ok: false })],
  ])('%s : pas de rechargement, un message qui demande de recharger', async (_, answer) => {
    vi.stubGlobal('fetch', vi.fn(answer))
    const { assign, go } = setup()
    await go('/')

    await go('/manquante')

    expect(assign).not.toHaveBeenCalled()
    expect(push.error).toHaveBeenCalledExactlyOnceWith(message())
    expect(message()).toContain('rechargez la page')
  })

  it('site qui ne répond pas : la vérification est abandonnée après le délai', async () => {
    vi.stubGlobal('fetch', vi.fn((_, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('abandon')))
    })))
    const { router, assign, handled, go } = setup()
    await go('/')
    vi.useFakeTimers()

    await router.push('/manquante').catch(() => {})
    await vi.advanceTimersByTimeAsync(SITE_CHECK_TIMEOUT_MS)
    await Promise.all(handled)

    expect(assign).not.toHaveBeenCalled()
    expect(push.error).toHaveBeenCalledOnce()
  })

  it('parti ailleurs pendant la vérification : pas de retour forcé', async () => {
    let answer
    vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => { answer = resolve })))
    const { router, assign, handled, go } = setup()
    await go('/')

    await router.push('/manquante').catch(() => {})
    await router.push('/autre')
    answer({ ok: true })
    await Promise.all(handled)

    expect(assign).not.toHaveBeenCalled()
    expect(push.error).not.toHaveBeenCalled()
  })

  it('une autre erreur de navigation n\'est pas touchée', async () => {
    online()
    const { assign, go } = setup()
    await go('/')

    await go('/en-panne')

    expect(assign).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
    expect(push.error).not.toHaveBeenCalled()
  })

  // La vérification vise le site lui-même : la politique de sécurité doit continuer à l'autoriser.
  it('la CSP autorise les requêtes vers le site', () => {
    expect(readFileSync('index.html', 'utf8')).toMatch(/connect-src 'self'/)
  })
})
