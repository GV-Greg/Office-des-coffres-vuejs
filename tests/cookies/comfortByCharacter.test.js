import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useAuthStore } from '../../src/stores/authStore'
import { useCookieStore } from '../../src/stores/cookieStore'

/*
  Les données gardées dans le navigateur sont rangées par personnage (décision de Greg, 14/12/2026).
  Ces tests passent par les stores comme un joueur les utilise (connexion, changement de personnage, déconnexion,
  suppression du compte, retrait du consentement), avec le vrai `localStorage` du test, vidé avant chaque test.
  « Nouveau chargement » = nouvelle instance de Pinia, même `localStorage`.
*/
vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../src/api.js', () => ({
  http: {
    post: vi.fn(),
    get: vi.fn(),
    delete: vi.fn(),
    request: vi.fn(),
    interceptors: { response: { use: vi.fn() } },
  },
}))

import { http } from '../../src/api.js'

const ACCOUNT_1 = {
  id: 1,
  email: 'un@exemple.fr',
  characters: [{ id: 11, pseudo: 'Artifice', city_id: 5 }, { id: 12, pseudo: 'Second', city_id: 5 }],
}
const ACCOUNT_2 = {
  id: 2,
  email: 'deux@exemple.fr',
  characters: [{ id: 21, pseudo: 'Autre', city_id: 6 }, { id: 22, pseudo: 'Autre bis', city_id: 6 }],
}

// Les clés d'outils nommées par le brief (règle 1).
const TOOL_KEYS = [
  'guet_lists',
  'guet_last_visions',
  'guet_last_armies_groups',
  'economy_mines_settings',
  'economy_mines_data_2026-12-07',
  'anim_decode_slug',
  'anim_rewards_slug',
]

const valueOf = (who, key) => ({ owner: who, key, text: `saisie de ${who} pour ${key}` })
const lsKeys = () => Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
const lsDump = () => lsKeys().map((key) => `${key}=${localStorage.getItem(key)}`).join('\n')
const comfortKeys = () => lsKeys().filter((key) => key.startsWith('comfort-'))

/** Un chargement du site : Pinia neuve, même `localStorage`. `accept` : le visiteur accepte les « Préférences » (une fois). */
function boot({ accept = false } = {}) {
  setActivePinia(createPinia())
  const cookies = useCookieStore()
  cookies.initializeCookies()
  const auth = useAuthStore()
  if (accept) cookies.acceptPreferences()
  return { cookies, auth }
}

function signIn(auth, account) {
  auth.setToken(`jeton-${account.id}`)
  auth.setUser(JSON.parse(JSON.stringify(account)))
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.clearAllMocks()
  http.post.mockResolvedValue({ data: {} })
  http.delete.mockResolvedValue({ data: {} })
  http.get.mockResolvedValue({ data: { user: ACCOUNT_1 } })
})

describe('Règle 1 — deux personnages d\'un même compte ne voient pas les saisies l\'un de l\'autre', () => {
  it.each(TOOL_KEYS)('%s : écrite par A, B ne la lit pas, A la relit en revenant', (key) => {
    const { cookies, auth } = boot({ accept: true })
    signIn(auth, ACCOUNT_1)

    auth.setActiveCharacter(11)
    cookies.setComfortData(key, valueOf('A', key))
    expect(cookies.getComfortData(key)).toEqual(valueOf('A', key)) // témoin : A la relit bien

    auth.setActiveCharacter(12)
    expect(cookies.getComfortData(key)).toBeNull()
    expect(cookies.getComfortData(key, 'défaut')).toBe('défaut')

    // B écrit à son tour : A garde la sienne, B la sienne.
    cookies.setComfortData(key, valueOf('B', key))
    expect(cookies.getComfortData(key)).toEqual(valueOf('B', key))
    auth.setActiveCharacter(11)
    expect(cookies.getComfortData(key)).toEqual(valueOf('A', key))
  })

  it.each(TOOL_KEYS)('%s : la séparation tient aussi après un nouveau chargement', (key) => {
    const first = boot({ accept: true })
    signIn(first.auth, ACCOUNT_1)
    first.auth.setActiveCharacter(11)
    first.cookies.setComfortData(key, valueOf('A', key))
    first.auth.setActiveCharacter(12)
    first.cookies.setComfortData(key, valueOf('B', key))

    const { cookies, auth } = boot()
    signIn(auth, ACCOUNT_1)
    auth.setActiveCharacter(11)
    expect(cookies.getComfortData(key)).toEqual(valueOf('A', key))
    auth.setActiveCharacter(12)
    expect(cookies.getComfortData(key)).toEqual(valueOf('B', key))
  })
})

describe('Règle 2 — rien n\'est effacé à la déconnexion', () => {
  it.each(TOOL_KEYS)('%s : toujours dans le navigateur après logout(), non lue pendant ce temps, relue à la reconnexion', async (key) => {
    const { cookies, auth } = boot({ accept: true })
    signIn(auth, ACCOUNT_1)
    auth.setActiveCharacter(12)
    cookies.setComfortData(key, valueOf('B', key))
    expect(cookies.getComfortData(key)).toEqual(valueOf('B', key)) // témoin

    await auth.logout()
    expect(http.post).toHaveBeenCalledWith('auth/logout', {}, expect.anything()) // la déconnexion a bien eu lieu
    expect(auth.isLoggedIn).toBe(false)

    expect(lsDump()).toContain(`saisie de B pour ${key}`) // rien n'est effacé
    expect(cookies.getComfortData(key)).toBeNull() // pas lue pendant qu'on est déconnecté

    signIn(auth, ACCOUNT_1)
    auth.setActiveCharacter(12)
    expect(cookies.getComfortData(key)).toEqual(valueOf('B', key))
  })

  it('même chose avec un nouveau chargement entre la déconnexion et la reconnexion', async () => {
    const first = boot({ accept: true })
    signIn(first.auth, ACCOUNT_1)
    first.auth.setActiveCharacter(11)
    first.cookies.setComfortData('guet_lists', valueOf('A', 'guet_lists'))
    await first.auth.logout()

    const { cookies, auth } = boot()
    expect(cookies.getComfortData('guet_lists')).toBeNull()
    signIn(auth, ACCOUNT_1)
    auth.setActiveCharacter(11)
    expect(cookies.getComfortData('guet_lists')).toEqual(valueOf('A', 'guet_lists'))
  })
})

describe('Règle 3 — sans compte, les outils gardent et reproposent comme avant', () => {
  it.each(TOOL_KEYS)('%s : relue sans compte, aussi après un nouveau chargement', (key) => {
    const first = boot({ accept: true })
    first.cookies.setComfortData(key, valueOf('invité', key))
    expect(first.cookies.getComfortData(key)).toEqual(valueOf('invité', key))

    const { cookies } = boot()
    expect(cookies.getComfortData(key)).toEqual(valueOf('invité', key))
  })

  it.each(TOOL_KEYS)('%s : un personnage qui se connecte ne la lit pas ; déconnecté, on la relit', async (key) => {
    const { cookies, auth } = boot({ accept: true })
    cookies.setComfortData(key, valueOf('invité', key))

    signIn(auth, ACCOUNT_1)
    auth.setActiveCharacter(11)
    expect(auth.isLoggedIn).toBe(true) // témoin : on est bien connecté
    expect(cookies.getComfortData(key)).toBeNull()
    auth.setActiveCharacter(12)
    expect(cookies.getComfortData(key)).toBeNull()

    await auth.logout()
    expect(cookies.getComfortData(key)).toEqual(valueOf('invité', key))
  })

  it('ce qu\'un personnage écrit n\'arrive pas dans l\'espace sans compte', async () => {
    const { cookies, auth } = boot({ accept: true })
    signIn(auth, ACCOUNT_1)
    auth.setActiveCharacter(11)
    cookies.setComfortData('guet_lists', valueOf('A', 'guet_lists'))
    await auth.logout()
    expect(cookies.getComfortData('guet_lists')).toBeNull()
  })
})

describe('Règle 4 — ce qui est commun au navigateur, ce qui est au compte', () => {
  it.each([
    ['theme', 'light', 'dark'],
    ['locale', 'en', 'fr'],
    ['remember_me_preference', true, false],
    ['last_login_email', 'joueur@exemple.fr', 'autre@exemple.fr'],
  ])('%s : la même valeur quel que soit qui est là', (key, first, second) => {
    const { cookies, auth } = boot({ accept: true })
    cookies.setComfortData(key, first)
    expect(cookies.getComfortData(key)).toBe(first) // sans compte

    signIn(auth, ACCOUNT_1)
    auth.setActiveCharacter(11)
    expect(cookies.getComfortData(key)).toBe(first) // personnage A
    auth.setActiveCharacter(12)
    expect(cookies.getComfortData(key)).toBe(first) // personnage B

    // Écrite par B : A, un autre compte et le visiteur sans compte la lisent.
    cookies.setComfortData(key, second)
    auth.setActiveCharacter(11)
    expect(cookies.getComfortData(key)).toBe(second)
    auth.clearSession()
    expect(cookies.getComfortData(key)).toBe(second)
    signIn(auth, ACCOUNT_2)
    expect(cookies.getComfortData(key)).toBe(second)

    // Et après un nouveau chargement.
    const reloaded = boot()
    expect(reloaded.cookies.getComfortData(key)).toBe(second)
    signIn(reloaded.auth, ACCOUNT_1)
    expect(reloaded.cookies.getComfortData(key)).toBe(second)
  })

  it('default_character_id : le choix d\'un compte n\'est pas celui d\'un autre compte, le même compte le retrouve', async () => {
    const { cookies, auth } = boot({ accept: true })
    signIn(auth, ACCOUNT_1)
    auth.setDefaultCharacter(12)
    expect(cookies.getComfortData('default_character_id')).toBe(12) // témoin
    await auth.logout()

    signIn(auth, ACCOUNT_2)
    expect(cookies.getComfortData('default_character_id')).toBeNull()
    expect(auth.activeCharacter.id).toBe(21) // pas le choix du premier compte : le premier personnage
    auth.setDefaultCharacter(22)
    expect(cookies.getComfortData('default_character_id')).toBe(22)
    await auth.logout()

    signIn(auth, ACCOUNT_1)
    expect(cookies.getComfortData('default_character_id')).toBe(12)
    expect(auth.defaultCharacter.id).toBe(12)
    expect(auth.activeCharacter.id).toBe(12)
    await auth.logout()

    signIn(auth, ACCOUNT_2)
    expect(cookies.getComfortData('default_character_id')).toBe(22)
    expect(auth.activeCharacter.id).toBe(22)
  })

  it('default_character_id : retrouvé aussi après un nouveau chargement, et pas lu sans compte', async () => {
    const first = boot({ accept: true })
    signIn(first.auth, ACCOUNT_1)
    first.auth.setDefaultCharacter(12)
    await first.auth.logout()

    const { cookies, auth } = boot()
    expect(cookies.getComfortData('default_character_id')).toBeNull()
    signIn(auth, ACCOUNT_2)
    expect(cookies.getComfortData('default_character_id')).toBeNull()
    await auth.logout()
    signIn(auth, ACCOUNT_1)
    expect(cookies.getComfortData('default_character_id')).toBe(12)
  })
})

describe('Règle 5 — à la mise en ligne, l\'ancien sac commun est nettoyé une fois', () => {
  const LEGACY_TOOLS = [
    'guet_lists',
    'guet_last_list',
    'guet_last_visions',
    'guet_last_armies_groups',
    'economy_mines_settings',
    'economy_mines_data_2026-12-07',
    'inventory_paste',
    'inventory_cat_config',
    'anim_decode_slug',
    'anim_rewards_slug',
  ]

  function seedLegacyBag({ defaultCharacterId } = {}) {
    const bag = { theme: 'light', locale: 'en', remember_me_preference: true, last_login_email: 'ancien@exemple.fr' }
    for (const key of LEGACY_TOOLS) bag[key] = `ANCIEN-${key}`
    if (defaultCharacterId !== undefined) bag.default_character_id = defaultCharacterId
    localStorage.setItem('comfort-cookies', JSON.stringify(bag))
    localStorage.setItem('cookie-consent', JSON.stringify({ preferences: true, choiceMadeAt: Date.now() }))
  }

  it('les anciennes saisies d\'outils quittent le localStorage', () => {
    seedLegacyBag()
    expect(lsDump()).toContain('ANCIEN-guet_lists') // témoin : elles y sont avant

    boot()

    expect(lsDump()).not.toContain('ANCIEN-')
    const bag = JSON.parse(localStorage.getItem('comfort-cookies'))
    for (const key of LEGACY_TOOLS) expect(bag).not.toHaveProperty(key)
  })

  it('elles ne sont lues par personne : ni sans compte, ni avec un compte', () => {
    seedLegacyBag()
    const { cookies, auth } = boot()

    for (const key of LEGACY_TOOLS) expect(cookies.getComfortData(key)).toBeNull()

    signIn(auth, ACCOUNT_1)
    for (const id of [11, 12]) {
      auth.setActiveCharacter(id)
      for (const key of LEGACY_TOOLS) expect(cookies.getComfortData(key)).toBeNull()
    }
    auth.clearSession()
    signIn(auth, ACCOUNT_2)
    for (const key of LEGACY_TOOLS) expect(cookies.getComfortData(key)).toBeNull()

    // Un nouveau chargement ne les ressuscite pas.
    const reloaded = boot()
    for (const key of LEGACY_TOOLS) expect(reloaded.cookies.getComfortData(key)).toBeNull()
    expect(lsDump()).not.toContain('ANCIEN-')
  })

  it('thème, langue, « rester connecté », dernière adresse et consentement sont intacts', () => {
    seedLegacyBag()
    const consentBefore = localStorage.getItem('cookie-consent')

    const { cookies, auth } = boot()

    expect(cookies.getComfortData('theme')).toBe('light')
    expect(cookies.getComfortData('locale')).toBe('en')
    expect(cookies.getComfortData('remember_me_preference')).toBe(true)
    expect(cookies.getComfortData('last_login_email')).toBe('ancien@exemple.fr')
    const bag = JSON.parse(localStorage.getItem('comfort-cookies'))
    expect(bag).toMatchObject({ theme: 'light', locale: 'en', remember_me_preference: true, last_login_email: 'ancien@exemple.fr' })

    expect(localStorage.getItem('cookie-consent')).toBe(consentBefore)
    expect(cookies.hasAcceptedPreferences).toBe(true)

    signIn(auth, ACCOUNT_1)
    expect(cookies.getComfortData('theme')).toBe('light')
    expect(cookies.getComfortData('last_login_email')).toBe('ancien@exemple.fr')
  })

  it('l\'ancien personnage par défaut : le premier compte qui se connecte le reprend s\'il l\'a', async () => {
    seedLegacyBag({ defaultCharacterId: 12 })
    const { cookies, auth } = boot()

    signIn(auth, ACCOUNT_1)
    expect(cookies.getComfortData('default_character_id')).toBe(12)
    expect(auth.defaultCharacter.id).toBe(12)
    expect(auth.activeCharacter.id).toBe(12)
    expect(JSON.parse(localStorage.getItem('comfort-cookies'))).not.toHaveProperty('default_character_id')

    // Il est désormais à ce compte : un autre compte ne le reprend pas.
    await auth.logout()
    signIn(auth, ACCOUNT_2)
    expect(cookies.getComfortData('default_character_id')).toBeNull()

    // Et le premier compte le retrouve après un nouveau chargement.
    const reloaded = boot()
    signIn(reloaded.auth, ACCOUNT_1)
    expect(reloaded.cookies.getComfortData('default_character_id')).toBe(12)
  })

  it('l\'ancien personnage par défaut : effacé si ce n\'est pas un personnage du compte, et un compte suivant ne le reprend plus', async () => {
    seedLegacyBag({ defaultCharacterId: 12 })
    const { cookies, auth } = boot()

    signIn(auth, ACCOUNT_2) // le premier compte à se connecter n'est pas le propriétaire du personnage 12
    expect(cookies.getComfortData('default_character_id')).toBeNull()
    expect(auth.activeCharacter.id).toBe(21)
    expect(JSON.parse(localStorage.getItem('comfort-cookies'))).not.toHaveProperty('default_character_id')
    await auth.logout()

    signIn(auth, ACCOUNT_1) // à qui il appartiendrait : trop tard
    expect(cookies.getComfortData('default_character_id')).toBeNull()
    expect(auth.activeCharacter.id).toBe(11)
  })

  it('session déjà ouverte au moment de la mise en ligne : le même nettoyage, et le personnage par défaut est repris', async () => {
    seedLegacyBag({ defaultCharacterId: 12 })
    localStorage.setItem('auth_token', 'jeton-1')
    localStorage.setItem('auth_user', JSON.stringify(ACCOUNT_1))
    http.get.mockResolvedValue({ data: { user: ACCOUNT_1 } })

    const { cookies, auth } = boot()
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(auth.isLoggedIn).toBe(true) // témoin
    expect(auth.activeCharacter.id).toBe(12)
    for (const key of LEGACY_TOOLS) expect(cookies.getComfortData(key)).toBeNull()
    expect(lsDump()).not.toContain('ANCIEN-')
  })
})

describe('Règle 6 — un personnage qui n\'existe plus perd son espace', () => {
  function twoCharactersWithData() {
    const { cookies, auth } = boot({ accept: true })
    signIn(auth, ACCOUNT_1)
    auth.setActiveCharacter(11)
    cookies.setComfortData('guet_lists', valueOf('A', 'guet_lists'))
    cookies.setComfortData('economy_mines_settings', valueOf('A', 'economy_mines_settings'))
    auth.setActiveCharacter(12)
    cookies.setComfortData('guet_lists', valueOf('B', 'guet_lists'))
    return { cookies, auth }
  }

  it('le serveur ne rend plus A : ses saisies partent, celles de B restent', () => {
    const { cookies, auth } = twoCharactersWithData()
    expect(lsDump()).toContain('saisie de A pour guet_lists') // témoin : elles étaient bien gardées

    auth.setUser({ ...ACCOUNT_1, characters: [ACCOUNT_1.characters[1]] })

    expect(lsDump()).not.toContain('saisie de A pour')
    expect(lsDump()).toContain('saisie de B pour guet_lists')
    expect(cookies.getComfortData('guet_lists')).toEqual(valueOf('B', 'guet_lists'))
  })

  it('le serveur ne rend plus B : ses saisies partent, celles de A restent', () => {
    const { cookies, auth } = twoCharactersWithData()

    auth.setUser({ ...ACCOUNT_1, characters: [ACCOUNT_1.characters[0]] })

    expect(lsDump()).not.toContain('saisie de B pour')
    expect(lsDump()).toContain('saisie de A pour guet_lists')
    expect(auth.activeCharacter.id).toBe(11)
    expect(cookies.getComfortData('guet_lists')).toEqual(valueOf('A', 'guet_lists'))
    expect(cookies.getComfortData('economy_mines_settings')).toEqual(valueOf('A', 'economy_mines_settings'))
  })

  it('un personnage vu lors d\'une visite précédente est aussi effacé après un nouveau chargement', () => {
    twoCharactersWithData()

    const { cookies, auth } = boot()
    signIn(auth, { ...ACCOUNT_1, characters: [ACCOUNT_1.characters[1]] })

    expect(lsDump()).not.toContain('saisie de A pour')
    auth.setActiveCharacter(12)
    expect(cookies.getComfortData('guet_lists')).toEqual(valueOf('B', 'guet_lists'))
  })

  it('une liste identique à la précédente ne supprime rien (témoin)', () => {
    const { cookies, auth } = twoCharactersWithData()

    auth.setUser(JSON.parse(JSON.stringify(ACCOUNT_1)))

    expect(lsDump()).toContain('saisie de A pour guet_lists')
    expect(lsDump()).toContain('saisie de B pour guet_lists')
    expect(cookies.getComfortData('guet_lists')).toEqual(valueOf('B', 'guet_lists'))
  })

  it('les personnages d\'un autre compte ne sont pas touchés', async () => {
    const { cookies, auth } = boot({ accept: true })
    signIn(auth, ACCOUNT_2)
    auth.setActiveCharacter(21)
    cookies.setComfortData('guet_lists', valueOf('autre compte', 'guet_lists'))
    await auth.logout()

    signIn(auth, ACCOUNT_1)
    auth.setUser({ ...ACCOUNT_1, characters: [ACCOUNT_1.characters[1]] })

    expect(lsDump()).toContain('saisie de autre compte pour guet_lists')
  })
})

describe('Règle 7 — la suppression du compte emporte ses espaces', () => {
  // Un visiteur sans compte, un autre compte (personnage 21) et le compte 1 (personnages 11 et 12, défaut 12).
  async function scene() {
    const { cookies, auth } = boot({ accept: true })
    cookies.setComfortData('guet_lists', valueOf('invité', 'guet_lists'))

    signIn(auth, ACCOUNT_2)
    auth.setActiveCharacter(21)
    cookies.setComfortData('guet_lists', valueOf('autre compte', 'guet_lists'))
    auth.setDefaultCharacter(22)
    await auth.logout()

    signIn(auth, ACCOUNT_1)
    auth.setActiveCharacter(11)
    cookies.setComfortData('guet_lists', valueOf('A', 'guet_lists'))
    auth.setActiveCharacter(12)
    cookies.setComfortData('economy_mines_settings', valueOf('B', 'economy_mines_settings'))
    auth.setDefaultCharacter(12)
    return { cookies, auth }
  }

  it('après un deleteAccount() réussi, saisies des personnages et personnage par défaut ont disparu ; les autres restent', async () => {
    const { cookies, auth } = await scene()
    expect(comfortKeys()).toEqual(expect.arrayContaining(['comfort-character-11', 'comfort-character-12', 'comfort-account-1'])) // témoin

    await auth.deleteAccount('secret')

    expect(http.delete).toHaveBeenCalledWith('auth/account', expect.objectContaining({ data: { password: 'secret' } }))
    expect(auth.isLoggedIn).toBe(false)
    expect(lsDump()).not.toContain('saisie de A pour')
    expect(lsDump()).not.toContain('saisie de B pour')
    expect(comfortKeys()).not.toContain('comfort-character-11')
    expect(comfortKeys()).not.toContain('comfort-character-12')
    expect(comfortKeys()).not.toContain('comfort-account-1')

    // Sans compte et autre compte : intacts.
    expect(cookies.getComfortData('guet_lists')).toEqual(valueOf('invité', 'guet_lists'))
    expect(lsDump()).toContain('saisie de autre compte pour guet_lists')
    signIn(auth, ACCOUNT_2)
    auth.setActiveCharacter(21)
    expect(cookies.getComfortData('guet_lists')).toEqual(valueOf('autre compte', 'guet_lists'))
    expect(cookies.getComfortData('default_character_id')).toBe(22)
  })

  it('même après un nouveau chargement : rien du compte supprimé ne revient', async () => {
    const { auth } = await scene()
    await auth.deleteAccount('secret')

    const { cookies, auth: again } = boot()
    expect(cookies.getComfortData('guet_lists')).toEqual(valueOf('invité', 'guet_lists'))
    signIn(again, ACCOUNT_1) // un compte de même id : l'espace est vide
    again.setActiveCharacter(11)
    expect(cookies.getComfortData('guet_lists')).toBeNull()
    again.setActiveCharacter(12)
    expect(cookies.getComfortData('economy_mines_settings')).toBeNull()
    expect(cookies.getComfortData('default_character_id')).toBeNull()
  })

  it('si le serveur refuse la suppression, rien n\'est effacé', async () => {
    const { cookies, auth } = await scene()
    const before = lsDump()
    http.delete.mockRejectedValue({ response: { status: 422, data: {} } })

    await expect(auth.deleteAccount('mauvais')).rejects.toBeTruthy()

    expect(http.delete).toHaveBeenCalledTimes(1) // la demande a bien été faite
    expect(auth.isLoggedIn).toBe(true)
    expect(lsDump()).toBe(before)
    expect(cookies.getComfortData('economy_mines_settings')).toEqual(valueOf('B', 'economy_mines_settings'))
    expect(cookies.getComfortData('default_character_id')).toBe(12)
  })
})

describe('Règle 8 — le retrait du consentement efface tout', () => {
  it('après declinePreferences(), plus aucune clé « comfort- » ; jetons et choix des cookies restent', async () => {
    const { cookies, auth } = boot({ accept: true })
    cookies.setComfortData('guet_lists', valueOf('invité', 'guet_lists'))
    cookies.setTheme('light')
    signIn(auth, ACCOUNT_1)
    auth.setActiveCharacter(11)
    cookies.setComfortData('guet_lists', valueOf('A', 'guet_lists'))
    auth.setActiveCharacter(12)
    cookies.setComfortData('economy_mines_settings', valueOf('B', 'economy_mines_settings'))
    auth.setDefaultCharacter(12)
    await auth.logout()
    signIn(auth, ACCOUNT_2)
    auth.setActiveCharacter(21)
    cookies.setComfortData('anim_decode_slug', valueOf('autre', 'anim_decode_slug'))

    // Témoin : il y a bien des espaces de tous les genres avant le retrait.
    expect(comfortKeys()).toEqual(expect.arrayContaining([
      'comfort-cookies', 'comfort-guest', 'comfort-account-1', 'comfort-character-11', 'comfort-character-12', 'comfort-character-21',
    ]))
    expect(localStorage.getItem('auth_token')).toBe('jeton-2')

    cookies.declinePreferences()

    expect(comfortKeys()).toEqual([])
    expect(localStorage.getItem('auth_token')).toBe('jeton-2')
    expect(JSON.parse(localStorage.getItem('cookie-consent'))).toMatchObject({ preferences: false })
    expect(auth.isLoggedIn).toBe(true)
  })

  it('après le retrait, une nouvelle saisie ne s\'écrit plus dans le navigateur', () => {
    const { cookies, auth } = boot({ accept: true })
    signIn(auth, ACCOUNT_1)
    auth.setActiveCharacter(11)
    cookies.setComfortData('guet_lists', valueOf('A', 'guet_lists'))
    cookies.declinePreferences()

    cookies.setComfortData('guet_lists', valueOf('A', 'nouvelle'))

    expect(comfortKeys()).toEqual([])
  })

  it('l\'acceptation écrit, le retrait efface (le même visiteur, dans cet ordre)', () => {
    const { cookies, auth } = boot()
    signIn(auth, ACCOUNT_1)
    auth.setActiveCharacter(11)
    cookies.setComfortData('guet_lists', valueOf('A', 'guet_lists'))
    expect(comfortKeys()).toEqual([]) // pas encore de consentement : rien n'est écrit

    cookies.acceptPreferences()
    expect(comfortKeys()).toContain('comfort-character-11')

    cookies.declinePreferences()
    expect(comfortKeys()).toEqual([])
  })
})
