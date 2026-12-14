import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useAuthStore } from '../../src/stores/authStore'
import { useCookieStore } from '../../src/stores/cookieStore'

// Mock api.js — interceptors/request inclus pour pouvoir tester l'intercepteur 401 enregistré
// par authStore.js (voir describe("intercepteur 401") plus bas).
vi.mock('../../src/api.js', () => ({
  http: {
    post: vi.fn(),
    get:  vi.fn(),
    delete: vi.fn(),
    request: vi.fn(),
    interceptors: {
      response: { use: vi.fn() },
    },
  }
}))

import { http } from '../../src/api.js'

// Mock localStorage / sessionStorage
const makeStorageMock = () => {
  let store = {}
  return {
    getItem:    vi.fn(key => store[key] ?? null),
    setItem:    vi.fn((key, value) => { store[key] = value.toString() }),
    removeItem: vi.fn(key => { delete store[key] }),
    clear:      vi.fn(() => { store = {} }),
  }
}
const localStorageMock = makeStorageMock()
const sessionStorageMock = makeStorageMock()
Object.defineProperty(window, 'localStorage', { value: localStorageMock })
Object.defineProperty(window, 'sessionStorage', { value: sessionStorageMock })

const mockUser = {
  id: 1,
  email: 'test@test.com',
  characters: [{ id: 1, pseudo: 'Artifice', city_id: 5, is_validated: false }],
}

describe('Auth Store', () => {
  let store

  beforeEach(() => {
    localStorageMock.clear()
    sessionStorageMock.clear()
    vi.clearAllMocks()
    setActivePinia(createPinia())
    store = useAuthStore()
  })

  describe('État initial', () => {
    it('token est null par défaut', () => {
      expect(store.token).toBeNull()
    })

    it('user est null par défaut', () => {
      expect(store.user).toBeNull()
    })

    it('isLoggedIn est false par défaut', () => {
      expect(store.isLoggedIn).toBe(false)
    })
  })

  describe('confirmEmail()', () => {
    it("rappelle l'API avec les paramètres signés du lien, en JSON, et rend le jeton", async () => {
      http.get.mockResolvedValueOnce({ data: { success: true, access_token: 'tok-api' } })

      const token = await store.confirmEmail({ id: '42', hash: 'abc', expires: '1791676800', signature: 'sig' })

      expect(token).toBe('tok-api')
      expect(http.get).toHaveBeenCalledWith('auth/verify-email/42/abc', {
        params: { expires: '1791676800', signature: 'sig' },
        headers: { Accept: 'application/json' },
      })
    })

    it("propage le refus de l'API", async () => {
      http.get.mockRejectedValueOnce({ response: { status: 403 } })

      await expect(store.confirmEmail({ id: '1', hash: 'x', expires: '1', signature: 'y' })).rejects.toBeDefined()
    })
  })

  describe('register()', () => {
    it("n'authentifie pas l'utilisateur — le compte doit d'abord être vérifié par email", async () => {
      http.post.mockResolvedValueOnce({ data: { success: true, message: 'Compte créé.' } })

      const result = await store.register({
        email: 'test@test.com', password: 'pass1234', confirmation: 'pass1234'
      })

      expect(result.success).toBe(true)
      expect(http.post).toHaveBeenCalledWith('auth/register', {
        email: 'test@test.com', password: 'pass1234', confirmation: 'pass1234'
      })
      expect(store.token).toBeNull()
      expect(store.isLoggedIn).toBe(false)
    })

    it('propage l\'erreur en cas d\'échec', async () => {
      http.post.mockRejectedValueOnce({ response: { data: { message: 'Email déjà utilisé.' } } })

      await expect(store.register({
        email: 'x@x.com', password: 'pass1234', confirmation: 'pass1234'
      })).rejects.toBeDefined()
    })
  })

  describe('login()', () => {
    it('stocke access_token/refresh_token et user (avec ses personnages) après connexion réussie', async () => {
      http.post.mockResolvedValueOnce({
        data: { success: true, access_token: 'tok456', refresh_token: 'refresh456', expires_in: 900, user: mockUser },
      })

      const result = await store.login({ email: 'test@test.com', password: 'pass1234' })

      expect(result.success).toBe(true)
      expect(store.token).toBe('tok456')
      expect(store.user).toEqual(mockUser)
      expect(store.isLoggedIn).toBe(true)
      expect(http.post).toHaveBeenCalledWith('auth/login', {
        email: 'test@test.com', password: 'pass1234', remember_me: false,
      })
    })

    it('propage l\'erreur en cas de mauvais identifiants', async () => {
      http.post.mockRejectedValueOnce({ response: { data: { message: 'Identifiants incorrects.' } } })

      await expect(store.login({ email: 'test@test.com', password: 'mauvais' })).rejects.toBeDefined()
    })

    it('stocke le refresh_token en localStorage quand remember_me est coché', async () => {
      http.post.mockResolvedValueOnce({
        data: { success: true, access_token: 'tok456', refresh_token: 'refresh456', expires_in: 900, user: mockUser },
      })

      await store.login({ email: 'test@test.com', password: 'pass1234', remember_me: true })

      expect(localStorageMock.setItem).toHaveBeenCalledWith('auth_refresh_token', 'refresh456')
      expect(localStorageMock.setItem).toHaveBeenCalledWith('auth_remember_me', 'true')
      expect(store.rememberMe).toBe(true)
    })

    it('stocke le refresh_token en sessionStorage quand remember_me n\'est pas coché', async () => {
      http.post.mockResolvedValueOnce({
        data: { success: true, access_token: 'tok456', refresh_token: 'refresh456', expires_in: 900, user: mockUser },
      })

      await store.login({ email: 'test@test.com', password: 'pass1234', remember_me: false })

      expect(sessionStorageMock.setItem).toHaveBeenCalledWith('auth_refresh_token', 'refresh456')
      expect(localStorageMock.setItem).not.toHaveBeenCalledWith('auth_refresh_token', expect.anything())
      expect(store.rememberMe).toBe(false)
    })
  })

  describe('login() — mémorisation "Rester connecté" (Refinement Option B)', () => {
    // Simule un vrai rechargement de page : nouvelle instance de store lisant le
    // localStorage réel, plutôt que de relire l'état en mémoire du store courant (qui,
    // lui, resterait peuplé même sans consentement — dégradation gracieuse pour la
    // session en cours, mais ce n'est pas ce que "pré-rempli au reload" doit prouver).
    const readAfterReload = () => {
      setActivePinia(createPinia())
      const reloaded = useCookieStore()
      reloaded.initializeCookies()
      return reloaded
    }

    it('persiste remember_me_preference et last_login_email si le consentement Préférences est accepté', async () => {
      const cookieStore = useCookieStore()
      cookieStore.acceptPreferences()

      http.post.mockResolvedValueOnce({
        data: { success: true, access_token: 'tok456', refresh_token: 'refresh456', expires_in: 900, user: mockUser },
      })
      await store.login({ email: 'buldo@test.com', password: 'pass1234', remember_me: true })

      const afterReload = readAfterReload()
      expect(afterReload.getComfortData('remember_me_preference', false)).toBe(true)
      expect(afterReload.getComfortData('last_login_email', '')).toBe('buldo@test.com')
    })

    it('ne persiste rien sans consentement Préférences accepté (dégradation gracieuse — vide après reload)', async () => {
      useCookieStore() // consentement non répondu par défaut (NO_CONSENT)

      http.post.mockResolvedValueOnce({
        data: { success: true, access_token: 'tok456', refresh_token: 'refresh456', expires_in: 900, user: mockUser },
      })
      await store.login({ email: 'buldo@test.com', password: 'pass1234', remember_me: true })

      const afterReload = readAfterReload()
      expect(afterReload.getComfortData('remember_me_preference', false)).toBe(false)
      expect(afterReload.getComfortData('last_login_email', '')).toBe('')
    })

    it('logout() ne réinitialise pas la préférence mémorisée — elle survit à la déconnexion', async () => {
      const cookieStore = useCookieStore()
      cookieStore.acceptPreferences()

      http.post.mockResolvedValueOnce({
        data: { success: true, access_token: 'tok456', refresh_token: 'refresh456', expires_in: 900, user: mockUser },
      })
      await store.login({ email: 'buldo@test.com', password: 'pass1234', remember_me: true })

      http.post.mockResolvedValueOnce({ data: { success: true } })
      await store.logout()

      const afterReload = readAfterReload()
      expect(afterReload.getComfortData('remember_me_preference', false)).toBe(true)
      expect(afterReload.getComfortData('last_login_email', '')).toBe('buldo@test.com')
    })

    // Q15 (Greg, 12/12/2026) : l'adresse n'est mémorisée dans le navigateur que si « Rester connecté » est coché.
    it("ne mémorise PAS l'adresse sans « Rester connecté » (la préférence, elle, est mémorisée : décochée)", async () => {
      const cookieStore = useCookieStore()
      cookieStore.acceptPreferences()

      http.post.mockResolvedValueOnce({
        data: { success: true, access_token: 'tok456', refresh_token: 'refresh456', expires_in: 900, user: mockUser },
      })
      await store.login({ email: 'buldo@test.com', password: 'pass1234', remember_me: false })

      const afterReload = readAfterReload()
      expect(afterReload.getComfortData('remember_me_preference', true)).toBe(false)
      expect(afterReload.getComfortData('last_login_email', '')).toBe('')
    })

    it("une adresse déjà mémorisée est effacée à la prochaine connexion faite sans « Rester connecté »", async () => {
      const cookieStore = useCookieStore()
      cookieStore.acceptPreferences()
      cookieStore.setComfortData('last_login_email', 'ancienne@test.com')

      http.post.mockResolvedValueOnce({
        data: { success: true, access_token: 'tok456', refresh_token: 'refresh456', expires_in: 900, user: mockUser },
      })
      await store.login({ email: 'buldo@test.com', password: 'pass1234', remember_me: false })

      expect(readAfterReload().getComfortData('last_login_email', '')).toBe('')
    })

    it("une adresse mémorisée sans « Rester connecté » (reliquat) est effacée à la déconnexion", async () => {
      const cookieStore = useCookieStore()
      cookieStore.acceptPreferences()
      cookieStore.setComfortData('remember_me_preference', false)
      cookieStore.setComfortData('last_login_email', 'reliquat@test.com')

      http.post.mockResolvedValueOnce({ data: { success: true } })
      await store.logout()

      expect(readAfterReload().getComfortData('last_login_email', '')).toBe('')
    })

    it("avec « Rester connecté », l'adresse survit à la déconnexion et une seconde connexion la remplace", async () => {
      const cookieStore = useCookieStore()
      cookieStore.acceptPreferences()
      http.post.mockResolvedValue({
        data: { success: true, access_token: 'tok456', refresh_token: 'refresh456', expires_in: 900, user: mockUser },
      })

      await store.login({ email: 'premiere@test.com', password: 'pass1234', remember_me: true })
      await store.logout()
      expect(readAfterReload().getComfortData('last_login_email', '')).toBe('premiere@test.com')

      await store.login({ email: 'seconde@test.com', password: 'pass1234', remember_me: true })
      expect(readAfterReload().getComfortData('last_login_email', '')).toBe('seconde@test.com')
    })

    it('le retrait du consentement Préférences efface la préférence mémorisée (via la modale cookies)', async () => {
      const cookieStore = useCookieStore()
      cookieStore.acceptPreferences()

      http.post.mockResolvedValueOnce({
        data: { success: true, access_token: 'tok456', refresh_token: 'refresh456', expires_in: 900, user: mockUser },
      })
      await store.login({ email: 'buldo@test.com', password: 'pass1234', remember_me: true })

      cookieStore.declinePreferences() // _syncComfortPersistence purge le localStorage

      const afterReload = readAfterReload()
      expect(afterReload.getComfortData('remember_me_preference', false)).toBe(false)
      expect(afterReload.getComfortData('last_login_email', '')).toBe('')
    })
  })

  describe('refreshAccessToken()', () => {
    it('remplace access_token et refresh_token en gardant le choix remember_me courant', async () => {
      http.post.mockResolvedValueOnce({
        data: { success: true, access_token: 'tok456', refresh_token: 'refresh456', expires_in: 900, user: mockUser },
      })
      await store.login({ email: 'test@test.com', password: 'pass1234', remember_me: true })

      http.post.mockResolvedValueOnce({
        data: { success: true, access_token: 'tok789', refresh_token: 'refresh789', expires_in: 900 },
      })
      const newAccessToken = await store.refreshAccessToken()

      expect(newAccessToken).toBe('tok789')
      expect(store.token).toBe('tok789')
      expect(http.post).toHaveBeenCalledWith('auth/refresh', { refresh_token: 'refresh456', remember_me: true })
      expect(localStorageMock.setItem).toHaveBeenCalledWith('auth_refresh_token', 'refresh789')
    })
  })

  describe('logout()', () => {
    it('efface token et user après déconnexion', async () => {
      store.setToken('tok789')
      store.setUser(mockUser)
      http.post.mockResolvedValueOnce({ data: { success: true } })

      await store.logout()

      expect(store.token).toBeNull()
      expect(store.user).toBeNull()
      expect(store.isLoggedIn).toBe(false)
      expect(localStorageMock.removeItem).toHaveBeenCalledWith('auth_token')
    })

    it('efface le state même si l\'API échoue', async () => {
      store.setToken('tok789')
      store.setUser(mockUser)
      http.post.mockRejectedValueOnce(new Error('Network error'))

      await expect(store.logout()).rejects.toThrow('Network error')

      // Le finally garantit que le state local est nettoyé même en cas d'erreur API
      expect(store.token).toBeNull()
      expect(store.user).toBeNull()
    })
  })

  describe('deleteAccount()', () => {
    it('envoie le mot de passe à DELETE auth/account avec le jeton courant', async () => {
      store.setToken('tok789')
      http.delete.mockResolvedValueOnce({})

      await store.deleteAccount('password123')

      expect(http.delete).toHaveBeenCalledWith('auth/account', {
        headers: { Authorization: 'Bearer tok789' },
        data: { password: 'password123' },
      })
    })

    it('purge la session locale — le compte n\'existe plus côté serveur', async () => {
      store.setToken('tok789')
      store.setUser(mockUser)
      http.delete.mockResolvedValueOnce({})

      await store.deleteAccount('password123')

      expect(store.token).toBeNull()
      expect(store.user).toBeNull()
      expect(store.isLoggedIn).toBe(false)
      expect(localStorageMock.removeItem).toHaveBeenCalledWith('auth_token')
      expect(localStorageMock.removeItem).toHaveBeenCalledWith('auth_refresh_token')
      expect(sessionStorageMock.removeItem).toHaveBeenCalledWith('auth_refresh_token')
    })

    it('purge les préférences liées au compte, sans toucher au consentement cookies', async () => {
      const cookieStore = useCookieStore()
      // Le personnage par défaut est rangé par compte, les saisies par personnage (14/12/2026) : le compte est là quand elles s'écrivent.
      store.setToken('tok789')
      store.setUser(mockUser)
      store.setDefaultCharacter(mockUser.characters[0].id)
      cookieStore.setComfortData('guet_lists', { '2026-12-14': 'une liste' })
      cookieStore.setComfortData('last_login_email', 'test@test.com')
      cookieStore.setComfortData('theme', 'dark')
      http.delete.mockResolvedValueOnce({})

      await store.deleteAccount('password123')

      // L'espace du compte et celui de son personnage sont partis : un même compte recréé avec le même identifiant ne retrouverait rien.
      store.setToken('tok790')
      store.setUser(mockUser)
      expect(cookieStore.getComfortData('guet_lists')).toBeNull()
      expect(cookieStore.getComfortData('default_character_id')).toBeNull()
      store.setToken(null)
      store.setUser(null)

      // Référence morte (le personnage n'existe plus) et donnée personnelle (email) : les deux
      // n'ont pas à survivre à un effacement art. 17.
      expect(cookieStore.getComfortData('default_character_id')).toBeNull()
      expect(cookieStore.getComfortData('last_login_email')).toBeNull()
      // Le visiteur reste sur le site : son choix de thème et son consentement n'ont aucune
      // raison d'être remis à zéro.
      expect(cookieStore.getComfortData('theme')).toBe('dark')
    })

    it('ne purge rien si l\'API refuse (mot de passe incorrect)', async () => {
      store.setToken('tok789')
      store.setUser(mockUser)
      http.delete.mockRejectedValueOnce({ response: { status: 403, data: { message: 'Mot de passe incorrect.' } } })

      await expect(store.deleteAccount('mauvais')).rejects.toBeTruthy()

      // Contrairement à logout(), pas de `finally` : un refus n'est pas une déconnexion, la
      // session doit rester utilisable pour réessayer.
      expect(store.token).toBe('tok789')
      expect(store.user).toEqual(mockUser)
    })
  })

  describe('checkAuth()', () => {
    it('retourne false si pas de token', async () => {
      const result = await store.checkAuth()
      expect(result).toBe(false)
    })

    it('hydrate user si token valide', async () => {
      store.setToken('tok_valide')
      http.get.mockResolvedValueOnce({ data: { success: true, user: mockUser } })

      const result = await store.checkAuth()

      expect(result).toBe(true)
      expect(store.user).toEqual(mockUser)
    })

    it('efface le token si la réponse est 401', async () => {
      store.setToken('tok_expire')
      http.get.mockRejectedValueOnce({ response: { status: 401 } })

      const result = await store.checkAuth()

      expect(result).toBe(false)
      expect(store.token).toBeNull()
    })

    // Délai d'attente d'api.js dépassé ou réseau coupé : axios rejette sans `response`. Rien ne
    // dit que la session est morte, la purger déconnecterait sur un simple incident réseau.
    it('garde le token si aucune réponse n\'arrive (délai dépassé)', async () => {
      store.setToken('tok_valide')
      http.get.mockRejectedValueOnce({ code: 'ECONNABORTED', message: 'timeout of 20000ms exceeded' })

      const result = await store.checkAuth()

      expect(result).toBe(false)
      expect(store.token).toBe('tok_valide')
    })
  })

  // Garde-fou perf : invisible en revue comme en test d'interface, le doublon ne se voit qu'en
  // réseau (Welcome → /login → /app/ : 2 auth/me + 2 préflights, mesure du 28/09/2026).
  describe('checkAuth() — une seule requête en vol', () => {
    it('deux appels concurrents ne déclenchent qu\'une requête auth/me', async () => {
      store.setToken('tok_valide')
      http.get.mockResolvedValue({ data: { success: true, user: mockUser } })

      const [first, second] = await Promise.all([store.checkAuth(), store.checkAuth()])

      expect(http.get).toHaveBeenCalledTimes(1)
      expect(first).toBe(true)
      expect(second).toBe(true)
    })

    it('l\'hydratation au démarrage et le garde de route partagent la même requête', async () => {
      localStorageMock.setItem('auth_token', 'tok_stocke')
      http.get.mockResolvedValue({ data: { success: true, user: mockUser } })
      setActivePinia(createPinia())

      const freshStore = useAuthStore() // hydratation : premier checkAuth()
      await freshStore.checkAuth()      // garde : ne doit pas relancer

      expect(http.get).toHaveBeenCalledTimes(1)
    })

    it('une vérification terminée n\'est pas réutilisée : l\'appel suivant repart au serveur', async () => {
      store.setToken('tok_valide')
      http.get.mockResolvedValue({ data: { success: true, user: mockUser } })

      await store.checkAuth()
      await store.checkAuth()

      expect(http.get).toHaveBeenCalledTimes(2)
    })

    it('un token remplacé pendant la vérification relance une requête avec le nouveau', async () => {
      store.setToken('tok_ancien')
      http.get.mockResolvedValue({ data: { success: true, user: mockUser } })

      const first = store.checkAuth()
      store.setToken('tok_nouveau')
      await Promise.all([first, store.checkAuth()])

      expect(http.get).toHaveBeenCalledTimes(2)
      expect(http.get).toHaveBeenLastCalledWith('auth/me', {
        headers: { Authorization: 'Bearer tok_nouveau' },
      })
    })
  })

  describe('createCharacter()', () => {
    it('crée un personnage et resynchronise la liste via checkAuth', async () => {
      store.setToken('tok123')
      http.post.mockResolvedValueOnce({ data: { success: true, character: { id: 2, pseudo: 'Buldo', city_id: 3, is_validated: false } } })
      http.get.mockResolvedValueOnce({ data: { success: true, user: { ...mockUser, characters: [...mockUser.characters, { id: 2, pseudo: 'Buldo' }] } } })

      await store.createCharacter({ pseudo: 'Buldo', city_id: 3 })

      expect(http.post).toHaveBeenCalledWith('characters', { pseudo: 'Buldo', city_id: 3 }, expect.anything())
      expect(store.getCharacters).toHaveLength(2)
    })
  })

  describe('Getters', () => {
    it('getCharacters retourne la liste des personnages du user', () => {
      store.setUser(mockUser)
      expect(store.getCharacters).toEqual(mockUser.characters)
    })

    it('getCharacters retourne un tableau vide si pas de user', () => {
      expect(store.getCharacters).toEqual([])
    })

    it('hasCharacters reflète si le compte a au moins un personnage', () => {
      expect(store.hasCharacters).toBe(false)
      store.setUser(mockUser)
      expect(store.hasCharacters).toBe(true)
    })

    it('isAdmin reflète user.is_admin', () => {
      expect(store.isAdmin).toBe(false)
      store.setUser({ ...mockUser, is_admin: true })
      expect(store.isAdmin).toBe(true)
    })

    it('isAdmin vaut false si is_admin est absent de la réponse', () => {
      store.setUser(mockUser)
      expect(store.isAdmin).toBe(false)
    })
  })

  describe('Personnage actif', () => {
    const twoCharactersUser = {
      ...mockUser,
      characters: [
        { id: 1, pseudo: 'Artifice', city_id: 5, is_validated: false },
        { id: 2, pseudo: 'Buldo', city_id: 3, is_validated: true },
      ],
    }

    it('est null si le compte n\'a aucun personnage', () => {
      expect(store.activeCharacter).toBeNull()
    })

    it('se rabat sur le premier personnage tant qu\'aucun n\'est explicitement choisi', () => {
      store.setUser(twoCharactersUser)
      expect(store.activeCharacter.id).toBe(1)
    })

    it('setActiveCharacter change le personnage actif', () => {
      store.setUser(twoCharactersUser)
      store.setActiveCharacter(2)
      expect(store.activeCharacter.id).toBe(2)
    })

    it('se rabat sur le premier personnage si la sélection ne correspond plus à un personnage existant', () => {
      store.setUser(twoCharactersUser)
      store.setActiveCharacter(999)
      expect(store.activeCharacter.id).toBe(1)
    })

    it('logout() réinitialise la sélection du personnage actif', async () => {
      store.setUser(twoCharactersUser)
      store.setToken('tok789')
      store.setActiveCharacter(2)
      http.post.mockResolvedValueOnce({ data: { success: true } })

      await store.logout()
      store.setUser(twoCharactersUser)

      expect(store.activeCharacter.id).toBe(1)
    })
  })

  describe('intercepteur 401 (mutex sur le refresh)', () => {
    it('un seul appel à auth/refresh même si deux 401 arrivent en parallèle', async () => {
      http.post.mockResolvedValueOnce({
        data: { success: true, access_token: 'tok456', refresh_token: 'refresh456', expires_in: 900, user: mockUser },
      })
      await store.login({ email: 'test@test.com', password: 'pass1234' })

      // Capture le handler d'erreur enregistré par authStore.js à la création du store.
      const onRejected = http.interceptors.response.use.mock.calls[0][1]

      http.post.mockResolvedValueOnce({
        data: { success: true, access_token: 'tokNew', refresh_token: 'refreshNew', expires_in: 900 },
      })
      http.request.mockResolvedValue({ data: {} })

      const error1 = { response: { status: 401 }, config: { url: 'characters', headers: {} } }
      const error2 = { response: { status: 401 }, config: { url: 'auth/me', headers: {} } }

      await Promise.all([onRejected(error1), onRejected(error2)])

      const refreshCalls = http.post.mock.calls.filter(call => call[0] === 'auth/refresh')
      expect(refreshCalls).toHaveLength(1)
      expect(store.token).toBe('tokNew')
      expect(http.request).toHaveBeenCalledTimes(2)
    })

    it('ne tente pas de refresh sur un 401 de auth/login (évite la boucle)', async () => {
      const onRejected = http.interceptors.response.use.mock.calls[0][1]
      const error = { response: { status: 401 }, config: { url: 'auth/login', headers: {} } }

      await expect(onRejected(error)).rejects.toBe(error)
      expect(http.post).not.toHaveBeenCalledWith('auth/refresh', expect.anything())
    })

    it('déconnecte et notifie si le refresh échoue', async () => {
      http.post.mockResolvedValueOnce({
        data: { success: true, access_token: 'tok456', refresh_token: 'refresh456', expires_in: 900, user: mockUser },
      })
      await store.login({ email: 'test@test.com', password: 'pass1234' })

      const onRejected = http.interceptors.response.use.mock.calls[0][1]
      // Refresh token révoqué : AuthController@refresh répond 401.
      http.post.mockRejectedValueOnce({ response: { status: 401 } })

      const error = { response: { status: 401 }, config: { url: 'characters', headers: {} } }
      await expect(onRejected(error)).rejects.toBeDefined()

      expect(store.token).toBeNull()
      expect(store.isLoggedIn).toBe(false)
    })

    it('garde la session si le refresh reste sans réponse (délai dépassé)', async () => {
      http.post.mockResolvedValueOnce({
        data: { success: true, access_token: 'tok456', refresh_token: 'refresh456', expires_in: 900, user: mockUser },
      })
      await store.login({ email: 'test@test.com', password: 'pass1234' })

      const onRejected = http.interceptors.response.use.mock.calls[0][1]
      const timeout = { code: 'ECONNABORTED', message: 'timeout of 20000ms exceeded' }
      http.post.mockRejectedValueOnce(timeout)

      const error = { response: { status: 401 }, config: { url: 'characters', headers: {} } }
      // L'appelant reçoit l'erreur sans réponse et affiche son message réseau.
      await expect(onRejected(error)).rejects.toBe(timeout)

      expect(store.token).toBe('tok456')
      expect(store.isLoggedIn).toBe(true)
    })

    it('retente le refresh à la requête suivante après un délai dépassé', async () => {
      http.post.mockResolvedValueOnce({
        data: { success: true, access_token: 'tok456', refresh_token: 'refresh456', expires_in: 900, user: mockUser },
      })
      await store.login({ email: 'test@test.com', password: 'pass1234' })

      const onRejected = http.interceptors.response.use.mock.calls[0][1]
      http.post.mockRejectedValueOnce({ code: 'ECONNABORTED' })
      await expect(onRejected({ response: { status: 401 }, config: { url: 'characters', headers: {} } })).rejects.toBeDefined()

      http.post.mockResolvedValueOnce({
        data: { success: true, access_token: 'tokNew', refresh_token: 'refreshNew', expires_in: 900 },
      })
      http.request.mockResolvedValueOnce({ data: {} })
      await onRejected({ response: { status: 401 }, config: { url: 'characters', headers: {} } })

      expect(http.post.mock.calls.filter(call => call[0] === 'auth/refresh')).toHaveLength(2)
      expect(store.token).toBe('tokNew')
    })
  })
})
