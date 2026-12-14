import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import { http } from '@/api.js'
import { useCookieStore } from '@/stores/cookieStore'
import i18n from '@/i18n/index'
import { push } from 'notivue'

const { t } = i18n.global

// Dédie une seule requête de refresh en vol à la fois : évite que plusieurs 401 simultanés
// (plusieurs appels API en parallèle après expiration de l'access token) ne déclenchent chacun
// leur propre appel à auth/refresh, ce qui ferait tourner Passport (rotation du refresh token à
// chaque appel) et invaliderait les tentatives concurrentes. Au niveau du module, pas du store :
// un seul intercepteur est enregistré (voir plus bas), donc une seule promesse à partager.
let refreshPromise = null

// Le serveur a répondu et refuse la session (refresh token révoqué ou expiré, compte supprimé) :
// elle est réellement morte, on la purge. À distinguer d'une requête restée sans réponse (délai
// d'attente de `api.js` dépassé, réseau coupé) ou d'une erreur serveur, qui ne disent rien de la
// session : la purger transformerait un incident passager en déconnexion. Avant le délai
// d'attente, un refresh qui traînait pendait indéfiniment — réversible ; purger sur ce délai
// aurait été une régression (29/09/2026).
const isSessionRejected = (error) => [400, 401].includes(error?.response?.status)

export const useAuthStore = defineStore('auth', () => {
  const cookieStore = useCookieStore()

  // State
  // auth_user/auth_token (localStorage) et auth_refresh_token/auth_remember_me
  // (localStorage si "Rester connecté", sessionStorage sinon) : strictement nécessaire au
  // service demandé (rester connecté), exempté du consentement cookies .
  // Le couple access+refresh token vient de Passport
  // (migration Sanctum → Passport du 09/08/2026, voir backend/docs/DECISIONS.md) : l'access
  // token est court (15 min), le refresh token long (30 j si "Rester connecté", 12h sinon) —
  // stockage choisi en cohérence (sessionStorage s'efface à la fermeture de l'onglet).
  // Whitelisté explicitement dans tests/enforcement/storage-usage.unit.test.js.
  const user  = ref(JSON.parse(localStorage.getItem('auth_user') || 'null'))
  const token = ref(localStorage.getItem('auth_token') || null)
  const initialRememberMe = localStorage.getItem('auth_remember_me') === 'true'
  const rememberMe   = ref(initialRememberMe)
  const refreshToken = ref(
    (initialRememberMe ? localStorage.getItem('auth_refresh_token') : sessionStorage.getItem('auth_refresh_token')) || null
  )
  // Personnage par défaut : choix persistant (Profil), utilisé pour initialiser le
  // personnage actif à chaque connexion. Rangé PAR COMPTE (14/12/2026) : relu quand le compte change (plus bas).
  const defaultCharacterId = ref(null)
  // Personnage actif : contexte en cours (Douane, Économie privée...), modifiable librement
  // en session via le sélecteur de la barre de nav sans toucher au choix par défaut.
  const activeCharacterId = ref(null)

  // Getters
  const isLoggedIn  = computed(() => !!token.value)
  const getUser     = computed(() => user.value)
  const getToken    = computed(() => token.value)
  const getCharacters = computed(() => user.value?.characters ?? [])
  const hasCharacters = computed(() => getCharacters.value.length > 0)
  const isAdmin = computed(() => user.value?.is_admin ?? false)
  // Se rabat sur le premier personnage si aucune sélection n'est mémorisée ou si elle ne
  // correspond plus à un personnage existant (ex. sélection faite sur un autre compte).
  const findCharacterOrFirst = (characterId) => {
    const characters = getCharacters.value
    if (!characters.length) return null
    return characters.find(c => c.id === characterId) ?? characters[0]
  }
  const activeCharacter  = computed(() => findCharacterOrFirst(activeCharacterId.value))
  const defaultCharacter = computed(() => findCharacterOrFirst(defaultCharacterId.value))

  // ── Rangement des données de confort (14/12/2026) : le cookieStore range par compte et par personnage, ce store lui dit
  // qui est là. Rien n'est effacé à la déconnexion ni au changement de personnage : chacun retrouve ses saisies en revenant.
  // Observateurs synchrones : une lecture faite juste après un changement de personnage lit déjà le bon espace.
  const accountId = computed(() => (token.value && user.value ? user.value.id ?? null : null))
  const characterIds = () => getCharacters.value.map(c => c.id)
  const applyOwner = () => cookieStore.setOwner({
    accountId: accountId.value,
    characterId: accountId.value === null ? null : activeCharacter.value?.id ?? null,
  })
  // La liste des personnages vient du serveur : l'espace d'un personnage qui n'y est plus est effacé (cookieStore).
  const reconcileAccount = () => {
    if (accountId.value !== null) cookieStore.reconcileAccount(accountId.value, characterIds())
  }
  const enterAccount = () => {
    cookieStore.setOwner({ accountId: accountId.value, characterId: null })
    reconcileAccount()
    defaultCharacterId.value = cookieStore.getComfortData('default_character_id', null)
    activeCharacterId.value = defaultCharacterId.value
    applyOwner()
  }
  enterAccount()
  watch(accountId, enterAccount, { flush: 'sync' })
  watch(() => activeCharacter.value?.id ?? null, applyOwner, { flush: 'sync' })

  // Persistance locale
  const setToken = (newToken) => {
    token.value = newToken
    if (newToken) {
      localStorage.setItem('auth_token', newToken)
    } else {
      localStorage.removeItem('auth_token')
    }
  }

  const setUser = (userData) => {
    user.value = userData
    if (userData) {
      localStorage.setItem('auth_user', JSON.stringify(userData))
    } else {
      localStorage.removeItem('auth_user')
    }
    reconcileAccount()
  }

  // localStorage si "Rester connecté" (persiste 30j), sessionStorage sinon (effacé à la
  // fermeture de l'onglet, cohérent avec l'expiration courte de 12h) — toujours nettoyer les
  // deux pour éviter qu'un refresh token périmé traîne dans l'autre storage.
  const setRefreshToken = (newRefreshToken, remember) => {
    localStorage.removeItem('auth_refresh_token')
    sessionStorage.removeItem('auth_refresh_token')

    refreshToken.value = newRefreshToken
    rememberMe.value = remember

    if (newRefreshToken) {
      const storage = remember ? localStorage : sessionStorage
      storage.setItem('auth_refresh_token', newRefreshToken)
      localStorage.setItem('auth_remember_me', remember ? 'true' : 'false')
    } else {
      localStorage.removeItem('auth_remember_me')
    }
  }

  // Point d'entrée commun à login() et refreshAccessToken() pour stocker le couple de tokens —
  // remember_me omis (refresh) reconduit le choix fait à la connexion.
  const setSession = ({ access_token, refresh_token, remember_me }) => {
    setToken(access_token)
    setRefreshToken(refresh_token, remember_me ?? rememberMe.value)
  }

  // Bascule en session en cours (sélecteur barre de nav) — ne modifie pas le choix "à la connexion".
  const setActiveCharacter = (characterId) => {
    activeCharacterId.value = characterId
  }

  // Choix persistant utilisé automatiquement à chaque connexion — uniquement depuis le Profil.
  const setDefaultCharacter = (characterId) => {
    defaultCharacterId.value = characterId
    cookieStore.setComfortData('default_character_id', characterId)
    activeCharacterId.value = characterId
  }

  // Actions
  const register = async (userData) => {
    const response = await http.post('auth/register', {
      email:        userData.email,
      password:     userData.password,
      confirmation: userData.confirmation,
    })
    return response.data
  }

  const resendVerification = async (email) => {
    const response = await http.post('auth/resend-verification', { email })
    return response.data
  }

  // « Mot de passe oublié » (24/11/2026) : la demande répond TOUJOURS pareil, que l'adresse ait un compte ou non ; la confirmation (jeton + adresse du lien
  // reçu, nouveau mot de passe) lève l'erreur axios si le lien est invalide, expiré ou déjà utilisé (`code: 'invalid_token'`, une seule réponse). Sans jeton d'accès.
  const forgotPassword = async (email) => {
    const response = await http.post('auth/forgot-password', { email })
    return response.data
  }

  const resetPassword = async (payload) => {
    const response = await http.post('auth/reset-password', payload)
    return response.data
  }

  // Lien de confirmation reçu par email (05/10/2026) : il pointe vers ce site — jamais vers l'API,
  // dont le domaine « admin » ferait passer l'email pour de l'hameçonnage — et la page rappelle
  // l'API avec les paramètres signés, tels quels. Renvoie le jeton d'accès ; lève l'erreur axios
  // si le lien est refusé (signature, hash ou délai).
  const confirmEmail = async ({ id, hash, expires, signature }) => {
    const response = await http.get(`auth/verify-email/${encodeURIComponent(id)}/${encodeURIComponent(hash)}`, {
      params: { expires, signature },
      headers: { Accept: 'application/json' },
    })
    return response.data.access_token
  }

  const login = async (credentials) => {
    const rememberMeChoice = !!credentials.remember_me
    const response = await http.post('auth/login', {
      email:        credentials.email,
      password:     credentials.password,
      remember_me:  rememberMeChoice,
    })
    setSession({ ...response.data, remember_me: rememberMeChoice })
    setUser(response.data.user)
    // Mémorise la préférence "Rester connecté" ; l'email, lui, SEULEMENT si la case est cochée, pour pré-remplir
    // LoginView à la prochaine visite (décision de Greg, 12/12/2026, Q15 : sans la case, l'adresse n'est pas gardée,
    // et une adresse déjà mémorisée sans elle est effacée ici). Comfort data générique : persistance conditionnée au
    // consentement Préférences, dégradation gracieuse sinon — voir cookieStore.setComfortData. Avec la case cochée,
    // l'adresse survit à la déconnexion (logout() n'y touche pas) ; elle s'efface au retrait du consentement
    // (_syncComfortPersistence).
    cookieStore.setComfortData('remember_me_preference', rememberMeChoice)
    if (rememberMeChoice) {
      cookieStore.setComfortData('last_login_email', credentials.email)
    } else {
      cookieStore.removeComfortData('last_login_email')
    }
    // À chaque connexion, le personnage actif repart du choix par défaut défini en Profil.
    activeCharacterId.value = defaultCharacterId.value
    return response.data
  }

  const refreshAccessToken = async () => {
    const response = await http.post('auth/refresh', {
      refresh_token: refreshToken.value,
      remember_me:   rememberMe.value,
    })
    setSession(response.data)
    return response.data.access_token
  }

  const logout = async () => {
    try {
      await http.post('auth/logout', {}, {
        headers: { Authorization: `Bearer ${token.value}` },
      })
    } finally {
      setToken(null)
      setUser(null)
      setRefreshToken(null, false)
      activeCharacterId.value = defaultCharacterId.value
      // Une adresse mémorisée sans « Rester connecté » (reliquat d'avant le 12/12/2026) s'efface ici ; avec la case, elle reste.
      if (!cookieStore.getComfortData('remember_me_preference', false)) {
        cookieStore.removeComfortData('last_login_email')
      }
    }
  }

  // Suppression self-service (art. 17 RGPD, DELETE auth/account). Le backend efface le compte
  // et révoque les jetons dans la même transaction : il n'y a plus rien à rafraîchir côté
  // serveur, on purge donc la session locale comme un logout. S'y ajoutent les comfort data
  // liées au compte — `default_character_id` désignerait un personnage qui n'existe plus, et
  // `last_login_email` est une donnée personnelle qui n'a pas à survivre à un effacement.
  // Le consentement cookies lui-même n'est pas touché : le visiteur reste sur le site, le
  // resolliciter sans raison irait contre la stratégie cookies du projet.
  const deleteAccount = async (password) => {
    await http.delete('auth/account', {
      headers: { Authorization: `Bearer ${token.value}` },
      data: { password },
    })

    // L'espace du compte (personnage par défaut) et ceux de ses personnages partent avec lui, avant que la session ne se vide.
    const deletedAccountId = accountId.value
    const deletedCharacterIds = characterIds()

    setToken(null)
    setUser(null)
    setRefreshToken(null, false)

    cookieStore.forgetAccount(deletedAccountId, deletedCharacterIds)
    cookieStore.setComfortData('last_login_email', null)
    cookieStore.setComfortData('remember_me_preference', null)
    defaultCharacterId.value = null
    activeCharacterId.value = null
  }

  const requestEmailChange = async (currentPassword, newEmail) => {
    await http.patch('auth/account/email', {
      current_password: currentPassword,
      email: newEmail,
    }, {
      headers: { Authorization: `Bearer ${token.value}` },
    })
  }

  const confirmEmailChange = async ({ id, hash, expires, signature }) => {
    await http.get(
      `auth/account/email/verify/${encodeURIComponent(id)}/${encodeURIComponent(hash)}`,
      {
        params: { expires, signature },
        headers: { Accept: 'application/json' },
      }
    )
  }

  const changePassword = async (currentPassword, newPassword, passwordConfirmation) => {
    await http.patch('auth/account/password', {
      current_password: currentPassword,
      password: newPassword,
      password_confirmation: passwordConfirmation,
    }, {
      headers: { Authorization: `Bearer ${token.value}` },
    })
  }

  const clearSession = () => {
    setToken(null)
    setUser(null)
    setRefreshToken(null, false)
  }

  // Une seule vérification en vol par token : le premier garde de route qui crée ce store
  // (ex. Welcome → /login → /app/) déclenche l'hydratation ci-dessous PUIS appelle lui-même
  // checkAuth() — deux auth/me et deux préflights pour une navigation. Les appels concurrents
  // reçoivent la même promesse. Liée au token : un token remplacé entre-temps (VerifyEmailView)
  // relance une vérification plutôt que d'hériter du verdict de l'ancien.
  let pendingCheck = null
  let pendingCheckToken = null

  const checkAuth = () => {
    if (!token.value) return Promise.resolve(false)
    if (pendingCheck && pendingCheckToken === token.value) return pendingCheck

    pendingCheckToken = token.value
    const check = fetchAuthenticatedUser().finally(() => {
      if (pendingCheck === check) pendingCheck = null
    })
    pendingCheck = check
    return check
  }

  const fetchAuthenticatedUser = async () => {
    try {
      const response = await http.get('auth/me', {
        headers: { Authorization: `Bearer ${token.value}` },
      })
      setUser(response.data.user)
      return true
    } catch (error) {
      // false dans les deux cas (rien n'a été vérifié), mais seul un refus explicite purge : sans
      // réponse, le jeton local reste, la vérification suivante retentera.
      if (isSessionRejected(error)) {
        setToken(null)
        setUser(null)
        setRefreshToken(null, false)
      }
      return false
    }
  }

  const createCharacter = async ({ pseudo, city_id }) => {
    const response = await http.post('characters', { pseudo, city_id }, {
      headers: { Authorization: `Bearer ${token.value}` },
    })
    await checkAuth() // resynchronise user.characters avec le nouveau personnage
    return response.data
  }

  const updateCharacterCity = async (characterId, city_id) => {
    const response = await http.patch(`characters/${characterId}`, { city_id }, {
      headers: { Authorization: `Bearer ${token.value}` },
    })
    await checkAuth() // resynchronise user.characters avec la nouvelle résidence
    return response.data
  }

  // Intercepteur 401 avec mutex : un access token expiré déclenche un unique appel à
  // auth/refresh même si plusieurs requêtes échouent en parallèle (voir refreshPromise,
  // partagée au niveau module). auth/login et auth/refresh sont exclus pour ne pas boucler —
  // un 401 sur ces deux routes est une vraie erreur d'identifiants/de session, pas un access
  // token à renouveler. Enregistré une seule fois : le corps de ce store ne s'exécute qu'à la
  // première création (store Pinia singleton), comme l'hydratation ci-dessous.
  // `http.interceptors` peut être absent dans les tests qui mockent `api.js` sans répliquer la
  // forme complète d'axios (mocks ciblés sur post/get) — rien à enregistrer dans ce cas.
  http.interceptors?.response?.use(
    (response) => response,
    async (error) => {
      const originalRequest = error.config
      const isAuthEndpoint = originalRequest?.url === 'auth/login' || originalRequest?.url === 'auth/refresh'

      if (error.response?.status !== 401 || isAuthEndpoint || !refreshToken.value || originalRequest._retried) {
        return Promise.reject(error)
      }

      originalRequest._retried = true

      try {
        if (!refreshPromise) {
          refreshPromise = refreshAccessToken().finally(() => { refreshPromise = null })
        }
        const newAccessToken = await refreshPromise

        originalRequest.headers = { ...originalRequest.headers, Authorization: `Bearer ${newAccessToken}` }
        return http.request(originalRequest)
      } catch (refreshError) {
        // Sans réponse du serveur, la session est gardée : l'appelant affiche déjà son erreur
        // réseau (`Auth.Errors.NetworkError`), et la requête suivante retentera le refresh.
        if (isSessionRejected(refreshError)) {
          setToken(null)
          setUser(null)
          setRefreshToken(null, false)
          push.error(t('Auth.Errors.SessionExpired'))
        }
        return Promise.reject(refreshError)
      }
    }
  )

  // Hydratation au démarrage
  if (token.value) {
    checkAuth()
  }

  return {
    user,
    token,
    rememberMe,
    isLoggedIn,
    getUser,
    getToken,
    getCharacters,
    hasCharacters,
    isAdmin,
    activeCharacter,
    setActiveCharacter,
    defaultCharacter,
    setDefaultCharacter,
    login,
    register,
    resendVerification,
    forgotPassword,
    resetPassword,
    confirmEmail,
    logout,
    deleteAccount,
    checkAuth,
    refreshAccessToken,
    createCharacter,
    updateCharacterCity,
    setToken,
    setUser,
    requestEmailChange,
    confirmEmailChange,
    changePassword,
    clearSession,
  }
})
