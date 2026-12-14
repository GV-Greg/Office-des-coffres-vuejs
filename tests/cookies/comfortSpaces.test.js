import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useCookieStore, BROWSER_KEYS, ACCOUNT_KEYS } from '../../src/stores/cookieStore'

/*
  Rangement des données de confort (14/12/2026) : communes au navigateur, par compte, par personnage, ou « sans compte ».
  Le rangement se décide dans les fonctions centrales, d'après la clé ; rien n'est effacé à la déconnexion.
*/
const read = key => JSON.parse(localStorage.getItem(key) ?? 'null')

function fresh({ consent = true } = {}) {
  setActivePinia(createPinia())
  const store = useCookieStore()
  store.initializeCookies()
  if (consent) store.acceptPreferences()
  return store
}

beforeEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('une clé, un emplacement', () => {
  it('thème, langue, « Rester connecté » et adresse restent communs au navigateur, quel que soit qui est là', () => {
    const store = fresh()
    store.setOwner({ accountId: 1, characterId: 7 })
    store.setComfortData('theme', 'light')
    store.setComfortData('last_login_email', 'a@example.com')
    store.setOwner({})

    expect(store.getComfortData('theme')).toBe('light')
    expect(store.getComfortData('last_login_email')).toBe('a@example.com')
    expect(read('comfort-cookies')).toMatchObject({ theme: 'light', last_login_email: 'a@example.com' })
    expect(BROWSER_KEYS).toEqual(['theme', 'locale', 'remember_me_preference', 'last_login_email'])
  })

  it('le personnage par défaut est rangé par compte, pas par personnage', () => {
    const store = fresh()
    store.setOwner({ accountId: 1, characterId: 7 })
    store.setComfortData('default_character_id', 8)
    store.setOwner({ accountId: 1, characterId: 8 })

    expect(store.getComfortData('default_character_id')).toBe(8)
    expect(read('comfort-account-1')).toMatchObject({ default_character_id: 8 })
    expect(ACCOUNT_KEYS).toEqual(['default_character_id'])
  })

  it('une clé inconnue va à l\'espace du personnage : jamais mélangée par oubli', () => {
    const store = fresh()
    store.setOwner({ accountId: 1, characterId: 7 })
    store.setComfortData('une_cle_future', 'x')

    expect(read('comfort-character-7')).toEqual({ une_cle_future: 'x' })
    expect(read('comfort-cookies').une_cle_future).toBeUndefined()
  })
})

describe('deux personnages, et sans compte', () => {
  it('chacun ne voit que ses saisies, et les retrouve après déconnexion et reconnexion', () => {
    const store = fresh()
    store.setOwner({ accountId: 1, characterId: 7 })
    store.setComfortData('guet_lists', { j: 'liste de 7' })
    store.setOwner({ accountId: 1, characterId: 8 })
    expect(store.getComfortData('guet_lists')).toBeNull()
    store.setComfortData('guet_lists', { j: 'liste de 8' })

    store.setOwner({}) // déconnexion : rien n'est effacé
    expect(store.getComfortData('guet_lists')).toBeNull()
    expect(read('comfort-character-7')).toEqual({ guet_lists: { j: 'liste de 7' } })
    expect(read('comfort-character-8')).toEqual({ guet_lists: { j: 'liste de 8' } })

    store.setOwner({ accountId: 1, characterId: 7 })
    expect(store.getComfortData('guet_lists')).toEqual({ j: 'liste de 7' })
  })

  it('sans compte, les saisies vont dans l\'espace « sans compte » et y restent', () => {
    const store = fresh()
    store.setComfortData('economy_mines_settings', 'réglages')
    store.setOwner({ accountId: 1, characterId: 7 })
    expect(store.getComfortData('economy_mines_settings')).toBeNull()
    store.setOwner({})

    expect(store.getComfortData('economy_mines_settings')).toBe('réglages')
    expect(read('comfort-guest')).toEqual({ economy_mines_settings: 'réglages' })
  })

  it('un nouveau chargement de la page relit l\'espace du personnage', () => {
    fresh().setOwner({ accountId: 1, characterId: 7 })
    useCookieStore().setComfortData('guet_last_visions', { day: 'j', text: 'v' })

    const reloaded = fresh({ consent: false })
    reloaded.setOwner({ accountId: 1, characterId: 7 })
    expect(reloaded.getComfortData('guet_last_visions')).toEqual({ day: 'j', text: 'v' })
  })

  it('sans consentement rien n\'est écrit, mais les espaces restent séparés le temps de la visite', () => {
    const store = fresh({ consent: false })
    store.setOwner({ accountId: 1, characterId: 7 })
    store.setComfortData('guet_lists', { j: 'liste de 7' })
    store.setOwner({ accountId: 1, characterId: 8 })

    expect(store.getComfortData('guet_lists')).toBeNull()
    expect(localStorage.getItem('comfort-character-7')).toBeNull()
    store.setOwner({ accountId: 1, characterId: 7 })
    expect(store.getComfortData('guet_lists')).toEqual({ j: 'liste de 7' })
  })

  it('`ownerKey` change avec le propriétaire, et seulement avec lui', () => {
    const store = fresh()
    const guest = store.ownerKey
    store.setOwner({ accountId: 1, characterId: 7 })
    const seven = store.ownerKey
    store.setOwner({ accountId: 1, characterId: 7 })
    expect(store.ownerKey).toBe(seven)
    store.setOwner({ accountId: 1, characterId: 8 })
    expect(new Set([guest, seven, store.ownerKey]).size).toBe(3)
  })
})

describe('mise en ligne : l\'ancien sac commun', () => {
  const OLD = {
    theme: 'light', locale: 'en', remember_me_preference: true, last_login_email: 'a@example.com', default_character_id: 7,
    guet_lists: { j: 'x' }, guet_last_list: 'x', guet_last_visions: 'x', guet_last_armies_groups: 'x',
    'economy_mines_data_2026-12-07': 'x', economy_mines_settings: 'x',
    inventory_paste: 'x', inventory_cat_config: {}, anim_decode_slug: 'x', anim_rewards_slug: 'x',
  }

  it('les saisies liées à un personnage sont effacées une fois ; thème, langue, case et adresse restent', () => {
    localStorage.setItem('cookie-consent', JSON.stringify({ preferences: true, choiceMadeAt: Date.now() }))
    localStorage.setItem('comfort-cookies', JSON.stringify(OLD))
    const store = fresh({ consent: false })

    expect(read('comfort-cookies')).toEqual({ theme: 'light', locale: 'en', remember_me_preference: true, last_login_email: 'a@example.com', default_character_id: 7 })
    for (const key of ['guet_lists', 'guet_last_list', 'economy_mines_settings', 'inventory_paste', 'anim_decode_slug']) {
      expect(store.getComfortData(key)).toBeNull()
    }
    expect(store.getComfortData('theme')).toBe('light')
    expect(store.hasAcceptedPreferences).toBe(true)
  })

  it('l\'ancien personnage par défaut va au compte à qui ce personnage appartient', () => {
    localStorage.setItem('cookie-consent', JSON.stringify({ preferences: true, choiceMadeAt: Date.now() }))
    localStorage.setItem('comfort-cookies', JSON.stringify(OLD))
    const store = fresh({ consent: false })
    store.setOwner({ accountId: 1, characterId: null })
    store.reconcileAccount(1, [7, 8])

    expect(store.getComfortData('default_character_id')).toBe(7)
    expect(read('comfort-cookies').default_character_id).toBeUndefined()
  })

  it('il est effacé si le premier compte qui se connecte n\'a pas ce personnage', () => {
    localStorage.setItem('cookie-consent', JSON.stringify({ preferences: true, choiceMadeAt: Date.now() }))
    localStorage.setItem('comfort-cookies', JSON.stringify(OLD))
    const store = fresh({ consent: false })
    store.setOwner({ accountId: 2, characterId: null })
    store.reconcileAccount(2, [20])

    expect(store.getComfortData('default_character_id')).toBeNull()
    expect(read('comfort-cookies').default_character_id).toBeUndefined()
  })
})

describe('effacements', () => {
  it('un personnage qui n\'est plus dans la liste du serveur perd son espace ; les autres gardent le leur', () => {
    const store = fresh()
    store.reconcileAccount(1, [7, 8])
    store.setOwner({ accountId: 1, characterId: 7 })
    store.setComfortData('guet_lists', { j: '7' })
    store.setOwner({ accountId: 1, characterId: 8 })
    store.setComfortData('guet_lists', { j: '8' })

    store.reconcileAccount(1, [8])

    expect(localStorage.getItem('comfort-character-7')).toBeNull()
    expect(read('comfort-character-8')).toEqual({ guet_lists: { j: '8' } })
    store.setOwner({ accountId: 1, characterId: 7 })
    expect(store.getComfortData('guet_lists')).toBeNull()
  })

  it('la suppression du compte emporte son espace et ceux de ses personnages, pas ceux d\'un autre compte ni le « sans compte »', () => {
    const store = fresh()
    store.setComfortData('guet_lists', { j: 'sans compte' })
    store.reconcileAccount(2, [20])
    store.setOwner({ accountId: 2, characterId: 20 })
    store.setComfortData('guet_lists', { j: '20' })
    store.reconcileAccount(1, [7])
    store.setOwner({ accountId: 1, characterId: 7 })
    store.setComfortData('guet_lists', { j: '7' })
    store.setComfortData('default_character_id', 7)

    store.setOwner({})
    store.forgetAccount(1, [7])

    expect(localStorage.getItem('comfort-account-1')).toBeNull()
    expect(localStorage.getItem('comfort-character-7')).toBeNull()
    expect(read('comfort-character-20')).toEqual({ guet_lists: { j: '20' } })
    expect(read('comfort-guest')).toEqual({ guet_lists: { j: 'sans compte' } })
  })

  it('le retrait du consentement efface TOUS les espaces, pas le consentement ni les jetons', () => {
    const store = fresh()
    localStorage.setItem('auth_token', 'jeton')
    store.setComfortData('guet_lists', { j: 'sans compte' })
    store.reconcileAccount(1, [7])
    store.setOwner({ accountId: 1, characterId: 7 })
    store.setComfortData('guet_lists', { j: '7' })

    store.declinePreferences()

    const left = Object.keys(localStorage).filter(key => key.startsWith('comfort-'))
    expect(left).toEqual([])
    expect(localStorage.getItem('auth_token')).toBe('jeton')
    expect(read('cookie-consent').preferences).toBe(false)
  })
})

describe('navigateur plein', () => {
  it('une écriture qui échoue lève le drapeau, la saisie reste en mémoire', () => {
    const store = fresh()
    store.setOwner({ accountId: 1, characterId: 7 })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError') })

    store.setComfortData('guet_lists', { j: 'trop gros' })

    expect(store.storageFull).toBe(true)
    expect(store.getComfortData('guet_lists')).toEqual({ j: 'trop gros' })
  })
})
