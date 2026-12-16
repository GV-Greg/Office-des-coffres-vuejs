// @vitest-environment node
// Logique pure (ref + setTimeout), aucun DOM à monter — voir README, section Tests.
import { describe, it, expect, vi, afterEach } from 'vitest'
import useNavigationLoading from '../../src/use/useNavigationLoading.js'

describe('useNavigationLoading', () => {
  afterEach(() => {
    const { stopNavigationLoading } = useNavigationLoading()
    stopNavigationLoading({ now: true })
    vi.useRealTimers()
  })

  it('un portique s\'affiche tout de suite, et 150 ms au moins même si la page est déjà prête', () => {
    vi.useFakeTimers()
    const { isNavigationLoading, startNavigationLoading, stopNavigationLoading } = useNavigationLoading()
    startNavigationLoading('room')
    expect(isNavigationLoading.value).toBe(true)
    vi.advanceTimersByTime(30)
    stopNavigationLoading()
    vi.advanceTimersByTime(119)
    expect(isNavigationLoading.value).toBe(true)
    vi.advanceTimersByTime(1)
    expect(isNavigationLoading.value).toBe(false)
  })

  it('page plus longue que 150 ms : le portique se ferme dès qu\'elle est prête', () => {
    vi.useFakeTimers()
    const { isNavigationLoading, startNavigationLoading, stopNavigationLoading } = useNavigationLoading()
    startNavigationLoading('room')
    vi.advanceTimersByTime(600)
    stopNavigationLoading()
    expect(isNavigationLoading.value).toBe(false)
  })

  it('un échec ferme le portique sans attendre sa durée minimale', () => {
    vi.useFakeTimers()
    const { isNavigationLoading, startNavigationLoading, stopNavigationLoading } = useNavigationLoading()
    startNavigationLoading('room')
    stopNavigationLoading({ now: true })
    expect(isNavigationLoading.value).toBe(false)
  })

  it('un envoi à l\'API ne s\'affiche qu\'après 150 ms, et pas du tout s\'il finit avant', () => {
    vi.useFakeTimers()
    const { isNavigationLoading, startNavigationLoading, stopNavigationLoading } = useNavigationLoading()
    startNavigationLoading('api')
    vi.advanceTimersByTime(149)
    expect(isNavigationLoading.value).toBe(false)
    stopNavigationLoading()
    vi.advanceTimersByTime(100)
    expect(isNavigationLoading.value).toBe(false)
  })

  it('page du même module : rien avant 150 ms, puis de quoi relancer ; effacé à l\'arrivée', () => {
    vi.useFakeTimers()
    const { isNavigationLoading, innerRetry, startInnerLoading, stopNavigationLoading } = useNavigationLoading()
    const retry = vi.fn()
    startInnerLoading(retry)
    vi.advanceTimersByTime(149)
    expect(innerRetry.value).toBe(null)
    vi.advanceTimersByTime(1)
    expect(innerRetry.value).toBe(retry)
    expect(isNavigationLoading.value).toBe(false)
    stopNavigationLoading()
    expect(innerRetry.value).toBe(null)
  })

  it('mémorise le contexte passé à startNavigationLoading', () => {
    const { navigationContext, startNavigationLoading } = useNavigationLoading()
    startNavigationLoading('room')
    expect(navigationContext.value).toBe('room')
    startNavigationLoading('entry')
    expect(navigationContext.value).toBe('entry')
  })

  describe('trackApiCall', () => {
    it("ferme l'écran à la réponse quand l'envoi ne mène à aucune navigation", async () => {
      vi.useFakeTimers()
      const { isNavigationLoading, navigationContext, trackApiCall } = useNavigationLoading()
      let resolve
      const call = trackApiCall(new Promise(r => { resolve = r }))
      expect(navigationContext.value).toBe('api')
      vi.advanceTimersByTime(150)
      expect(isNavigationLoading.value).toBe(true)
      resolve('ok')
      await expect(call).resolves.toBe('ok')
      expect(isNavigationLoading.value).toBe(false)
    })

    it("ferme l'écran sur un échec et rend l'erreur à l'appelant", async () => {
      vi.useFakeTimers()
      const { isNavigationLoading, trackApiCall } = useNavigationLoading()
      let reject
      const call = trackApiCall(new Promise((_, r) => { reject = r }), { navigates: true })
      vi.advanceTimersByTime(150)
      reject(new Error('refus'))
      await expect(call).rejects.toThrow('refus')
      expect(isNavigationLoading.value).toBe(false)
    })

    it("navigates : garde l'écran et sa phrase jusqu'à la fin de la navigation qui suit", async () => {
      vi.useFakeTimers()
      const { isNavigationLoading, navigationContext, startNavigationLoading, stopNavigationLoading, trackApiCall } = useNavigationLoading()
      await trackApiCall(Promise.resolve(), { context: 'entry', navigates: true })
      // beforeEach du routeur pour un module « Coffres X » : ne remplace ni la phrase ni le délai.
      startNavigationLoading('room')
      expect(navigationContext.value).toBe('entry')
      vi.advanceTimersByTime(150)
      expect(isNavigationLoading.value).toBe(true)
      // afterEach : l'écran se ferme et le maintien est levé pour la navigation suivante.
      stopNavigationLoading()
      expect(isNavigationLoading.value).toBe(false)
      startNavigationLoading('room')
      expect(navigationContext.value).toBe('room')
    })
  })
})
