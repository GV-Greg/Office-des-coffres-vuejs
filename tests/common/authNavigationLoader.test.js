import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

/*
  Pas d'écran de chargement entre les pages d'authentification, ni vers le portail (Greg, 25/11/2026 et 15/12/2026) : « Vous entrez dans la salle… » entre la connexion et « mot de passe oublié »
  n'avait pas de sens. Le routeur n'appelle pas `startNavigationLoading` quand on va d'une page d'authentification à une autre ; un portique ne vient qu'en changeant de module.
*/
const startNavigationLoading = vi.fn()
vi.mock('../../src/use/useNavigationLoading', () => ({
  default: () => ({ startNavigationLoading, stopNavigationLoading: vi.fn(), skipNavigationLoading: vi.fn(), startInnerLoading: vi.fn(), currentModule: { value: null }, innerRetry: { value: null }, trackApiCall: vi.fn(), isNavigationLoading: { value: false }, navigationContext: { value: 'entry' }, navigationAccent: { value: 'orange' } }),
}))
vi.mock('../../src/api.js', () => ({ http: { post: vi.fn(), get: vi.fn() } }))

const { default: router } = await import('../../src/router/index.js')

beforeEach(async () => {
  setActivePinia(createPinia())
  await router.push('/login')
  await router.isReady()
  startNavigationLoading.mockClear()
})

describe('routeur — le loader de navigation entre les pages d\'authentification', () => {
  it('connexion → mot de passe oublié → connexion : aucun écran de chargement', async () => {
    await router.push('/forgot-password')
    await router.push('/login')

    expect(router.currentRoute.value.name).toBe('login')
    expect(startNavigationLoading).not.toHaveBeenCalled()
  })

  it('connexion ↔ inscription et vers la page du nouveau mot de passe : aucun écran non plus', async () => {
    await router.push('/register')
    await router.push({ name: 'reset-password', query: { token: 't', email: 'a@b.c' } })

    expect(router.currentRoute.value.name).toBe('reset-password')
    expect(startNavigationLoading).not.toHaveBeenCalled()
  })

  it('en quittant les pages d\'authentification pour un module, le portique revient, à la couleur du module', async () => {
    await router.push('/forgot-password')
    await router.push({ name: 'legal-mentions' })
    expect(startNavigationLoading).not.toHaveBeenCalled() // une page légale n'est pas un module

    await router.push({ name: 'security-guet' })

    expect(startNavigationLoading).toHaveBeenCalledTimes(1)
    expect(startNavigationLoading).toHaveBeenCalledWith('room', { accent: 'rose' })
  }, 20000)
})
