import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useCookieStore } from '../../src/stores/cookieStore'

// Mock localStorage
const localStorageMock = (() => {
  let store = {}
  return {
    getItem: vi.fn(key => store[key] ?? null),
    setItem: vi.fn((key, value) => {
      store[key] = value.toString()
    }),
    removeItem: vi.fn(key => {
      delete store[key]
    }),
    clear: vi.fn(() => {
      store = {}
    }),
    // API standard, utilisée par clearConsentedStorage() pour balayer les clés.
    key: vi.fn(index => Object.keys(store)[index] ?? null),
    get length() {
      return Object.keys(store).length
    },
    get _raw() {
      return store
    }
  }
})()

Object.defineProperty(window, 'localStorage', {
  value: localStorageMock
})

describe('Cookie Store', () => {
  let store

  beforeEach(() => {
    setActivePinia(createPinia())
    store = useCookieStore()
    localStorageMock.clear()
    vi.clearAllMocks()
  })

  describe('État initial', () => {
    it('un accord enregistré sans date ne vaut pas un accord', () => {
      localStorageMock.setItem('cookie-consent', JSON.stringify({ preferences: true }))
      store.initializeCookies()

      expect(store.hasAcceptedPreferences).toBe(false)
    })

    it("part d'un consentement vierge", () => {
      expect(store.consent).toEqual({ preferences: false, choiceMadeAt: null })
    })

    it('part des données de confort par défaut', () => {
      expect(store.comfortData).toEqual({ theme: 'dark', locale: 'fr' })
    })
  })

  describe('Getters', () => {
    it("distingue « pas encore répondu » d'un refus explicite", () => {
      expect(store.hasUserChoice).toBe(false)
      expect(store.hasAcceptedPreferences).toBe(false)

      store.declinePreferences()
      // Refus : l'utilisateur a bien répondu, la bannière ne doit plus revenir.
      expect(store.hasUserChoice).toBe(true)
      expect(store.hasAcceptedPreferences).toBe(false)
    })

    it('reconnaît un consentement accepté', () => {
      store.acceptPreferences()
      expect(store.hasUserChoice).toBe(true)
      expect(store.hasAcceptedPreferences).toBe(true)
    })

    describe('needsRenewal (rappel à 6 mois, recommandation CNIL)', () => {
      afterEach(() => {
        vi.useRealTimers()
      })

      it('est faux tant que personne n\'a répondu', () => {
        expect(store.needsRenewal()).toBe(false)
      })

      it('est faux pour un choix récent, vrai passé six mois', () => {
        vi.useFakeTimers()
        vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
        store.acceptPreferences()
        expect(store.needsRenewal()).toBe(false)

        vi.setSystemTime(new Date('2026-04-01T00:00:00Z')) // 3 mois
        expect(store.needsRenewal()).toBe(false)

        vi.setSystemTime(new Date('2026-09-01T00:00:00Z')) // 8 mois
        expect(store.needsRenewal()).toBe(true)
      })
    })
  })

  describe('Consentement', () => {
    it('enregistre une acceptation avec sa date', () => {
      store.acceptPreferences()

      expect(store.consent.preferences).toBe(true)
      expect(store.consent.choiceMadeAt).toEqual(expect.any(Number))
      expect(localStorageMock.setItem).toHaveBeenCalledWith(
        'cookie-consent',
        JSON.stringify(store.consent)
      )
    })

    it('enregistre un refus avec sa date', () => {
      store.declinePreferences()

      expect(store.consent.preferences).toBe(false)
      expect(store.consent.choiceMadeAt).toEqual(expect.any(Number))
    })

    it('recharge un consentement déjà enregistré', () => {
      localStorageMock.setItem(
        'cookie-consent',
        JSON.stringify({ preferences: true, choiceMadeAt: 1_770_000_000_000 })
      )

      store.initializeCookies()
      expect(store.consent).toEqual({ preferences: true, choiceMadeAt: 1_770_000_000_000 })
    })

    it('remet le consentement à zéro', () => {
      store.acceptPreferences()
      store.resetConsent()

      expect(store.consent).toEqual({ preferences: false, choiceMadeAt: null })
      expect(localStorageMock.removeItem).toHaveBeenCalledWith('cookie-consent')
    })

    it('setConsent renvoie true quand la persistance réussit', () => {
      expect(store.setConsent(true)).toBe(true)
    })

    it("setConsent renvoie false si l'écriture en localStorage échoue (quota dépassé, navigation privée...)", () => {
      localStorageMock.setItem.mockImplementationOnce(() => {
        throw new Error('QuotaExceededError')
      })
      const logged = vi.spyOn(console, 'error').mockImplementation(() => {})

      expect(store.setConsent(true)).toBe(false)
      // L'échec est journalisé, avec sa cause.
      expect(logged).toHaveBeenCalledExactlyOnceWith('Error saving consent:', expect.objectContaining({ message: 'QuotaExceededError' }))
      logged.mockRestore()
      // L'état en mémoire change quand même : la session en cours reste utilisable.
      expect(store.consent.preferences).toBe(true)
    })
  })

  describe('Validation de ce qui est relu depuis localStorage', () => {
    it('ignore un JSON corrompu et repart d\'un consentement vierge', () => {
      localStorageMock.setItem('cookie-consent', '{ pas du json')

      store.initializeCookies()
      expect(store.consent).toEqual({ preferences: false, choiceMadeAt: null })
    })

    it('rejette une structure qui ne correspond pas au modèle', () => {
      // preferences doit être un booléen : une chaîne "true" bricolée à la main
      // ne doit pas passer pour un consentement donné.
      localStorageMock.setItem(
        'cookie-consent',
        JSON.stringify({ preferences: 'true', choiceMadeAt: 1_770_000_000_000 })
      )

      store.initializeCookies()
      expect(store.hasAcceptedPreferences).toBe(false)
      expect(store.hasUserChoice).toBe(false)
    })

    it('ne conserve pas les clés inconnues glissées dans le consentement', () => {
      localStorageMock.setItem(
        'cookie-consent',
        JSON.stringify({ preferences: true, choiceMadeAt: 1_770_000_000_000, tracking: true })
      )

      store.initializeCookies()
      expect(store.consent).toEqual({ preferences: true, choiceMadeAt: 1_770_000_000_000 })
      expect(store.consent.tracking).toBeUndefined()
    })

    it('ignore des données de confort qui ne sont pas un objet', () => {
      localStorageMock.setItem('comfort-cookies', JSON.stringify(['pas', 'un', 'objet']))

      store.initializeCookies()
      expect(store.comfortData).toEqual({ theme: 'dark', locale: 'fr' })
    })
  })

  describe("Migration depuis l'ancien format (liste plate)", () => {
    it("reprend un ancien consentement 'comfort' sans resolliciter l'utilisateur", () => {
      localStorageMock.setItem('cookie-comply', JSON.stringify(['comfort', 'session']))

      store.initializeCookies()
      expect(store.consent.preferences).toBe(true)
      expect(store.hasUserChoice).toBe(true) // pas de bannière au prochain chargement
    })

    it("traduit un ancien refus (ou un 'session' seul) en préférences refusées", () => {
      // 'session' ne conditionnait rien : son seul lecteur était un computed mort.
      localStorageMock.setItem('cookie-comply', JSON.stringify(['session']))

      store.initializeCookies()
      expect(store.consent.preferences).toBe(false)
      expect(store.hasUserChoice).toBe(true)
    })

    it('réécrit le consentement au nouveau format et supprime l\'ancienne clé', () => {
      localStorageMock.setItem('cookie-comply', JSON.stringify(['comfort']))

      store.initializeCookies()
      expect(localStorageMock.setItem).toHaveBeenCalledWith(
        'cookie-consent',
        JSON.stringify(store.consent)
      )
      expect(localStorageMock.removeItem).toHaveBeenCalledWith('cookie-comply')
    })

    it('le nouveau format prime si les deux clés coexistent', () => {
      localStorageMock.setItem('cookie-comply', JSON.stringify(['comfort']))
      localStorageMock.setItem(
        'cookie-consent',
        JSON.stringify({ preferences: false, choiceMadeAt: 1_770_000_000_000 })
      )

      store.initializeCookies()
      expect(store.consent.preferences).toBe(false)
    })
  })

  describe('clearConsentedStorage', () => {
    it('purge les données stockées sur consentement', () => {
      localStorageMock.setItem('comfort-cookies', JSON.stringify({ theme: 'light' }))
      localStorageMock.setItem('cookie-consent', JSON.stringify({ preferences: true, choiceMadeAt: 1 }))

      store.clearConsentedStorage()
      expect(localStorageMock.removeItem).toHaveBeenCalledWith('comfort-cookies')
      expect(localStorageMock.removeItem).toHaveBeenCalledWith('cookie-consent')
    })

    it("n'emporte jamais le jeton d'authentification", () => {
      // Régression sur l'ancien clearCookies(), qui faisait un localStorage.clear() :
      // purger le consentement déconnectait l'utilisateur au passage.
      localStorageMock.setItem('auth_token', 'un-jeton')
      localStorageMock.setItem('auth_user', '{"id":1}')
      localStorageMock.setItem('comfort-cookies', JSON.stringify({ theme: 'light' }))

      store.clearConsentedStorage()
      expect(localStorageMock.removeItem).not.toHaveBeenCalledWith('auth_token')
      expect(localStorageMock.removeItem).not.toHaveBeenCalledWith('auth_user')
      expect(localStorageMock._raw.auth_token).toBe('un-jeton')
    })
  })

  describe('Comfort data — lecture/écriture génériques', () => {
    it('getComfortData retourne la valeur en mémoire', () => {
      expect(store.getComfortData('theme')).toBe('dark')
      expect(store.getComfortData('inexistant', 'fallback')).toBe('fallback')
    })

    it('setComfortData change la valeur en mémoire même sans consentement', () => {
      store.setComfortData('theme', 'light')
      expect(store.getComfortData('theme')).toBe('light')
    })

    it('setComfortData ne persiste PAS en localStorage sans consentement', () => {
      store.setComfortData('theme', 'light')
      expect(localStorageMock.setItem).not.toHaveBeenCalledWith('comfort-cookies', expect.anything())
    })

    it('setComfortData persiste une fois les préférences acceptées', () => {
      store.acceptPreferences()
      store.setComfortData('theme', 'light')

      expect(localStorageMock.setItem).toHaveBeenCalledWith(
        'comfort-cookies',
        JSON.stringify({ theme: 'light', locale: 'fr' })
      )
    })

    it('accepter persiste les changements faits en mémoire avant le consentement', () => {
      store.setComfortData('theme', 'light') // avant consentement : mémoire seulement
      store.acceptPreferences()

      expect(localStorageMock.setItem).toHaveBeenCalledWith(
        'comfort-cookies',
        JSON.stringify({ theme: 'light', locale: 'fr' })
      )
    })

    it('refuser (ou retirer) purge les données de confort déjà stockées', () => {
      store.acceptPreferences()
      store.setComfortData('theme', 'light')
      localStorageMock.setItem.mockClear()

      store.declinePreferences()
      expect(localStorageMock.removeItem).toHaveBeenCalledWith('comfort-cookies')
    })

    it('initializeCookies charge les données de confort déjà persistées', () => {
      localStorageMock.setItem('comfort-cookies', JSON.stringify({ theme: 'light', locale: 'en' }))

      store.initializeCookies()
      expect(store.comfortData.theme).toBe('light')
      expect(store.comfortData.locale).toBe('en')
    })

    describe('le choix est lu avant toute écriture (14/12/2026)', () => {
      const OLD_BAG = JSON.stringify({ theme: 'light', locale: 'en', guet_lists: { '2026-12-13': 'liste' } })
      const ACCEPTED = JSON.stringify({ preferences: true, choiceMadeAt: 1796119200000 })
      const comfortWrites = () => localStorageMock.setItem.mock.calls.filter(([key]) => key.startsWith('comfort-'))

      it('ancien sac trouvé sans choix : il n\'est ni réécrit ni effacé, mais ce qui est commun au navigateur est lu', () => {
        localStorageMock.setItem('comfort-cookies', OLD_BAG)
        localStorageMock.setItem.mockClear()

        store.initializeCookies()

        expect(comfortWrites()).toEqual([])
        expect(localStorageMock.removeItem).not.toHaveBeenCalledWith('comfort-cookies')
        expect(localStorageMock._raw['comfort-cookies']).toBe(OLD_BAG)
        expect(store.comfortData.theme).toBe('light')
        expect(store.getComfortData('guet_lists', null)).toBeNull() // une saisie sans propriétaire n'est plus relue
      })

      it('ancien sac trouvé avec un choix sans date (qui ne vaut pas un accord) ou avec un refus : pas d\'écriture non plus', () => {
        for (const consent of [{ preferences: true }, { preferences: false, choiceMadeAt: 1796119200000 }]) {
          localStorageMock.clear()
          setActivePinia(createPinia())
          localStorageMock.setItem('cookie-consent', JSON.stringify(consent))
          localStorageMock.setItem('comfort-cookies', OLD_BAG)
          localStorageMock.setItem.mockClear()

          useCookieStore().initializeCookies()

          expect(comfortWrites()).toEqual([])
          expect(localStorageMock._raw['comfort-cookies']).toBe(OLD_BAG)
        }
      })

      it('« Préférences » acceptées : le sac est réécrit filtré, une seule fois (témoin)', () => {
        localStorageMock.setItem('cookie-consent', ACCEPTED)
        localStorageMock.setItem('comfort-cookies', OLD_BAG)
        localStorageMock.setItem.mockClear()

        store.initializeCookies()

        expect(JSON.parse(localStorageMock._raw['comfort-cookies'])).toEqual({ theme: 'light', locale: 'en' })
        expect(comfortWrites()).toHaveLength(1)
      })

      it('ancien format du choix (`cookie-comply`) : migré D\'ABORD, puis le sac est réécrit filtré si l\'ancien choix acceptait ; sinon il reste tel quel', () => {
        localStorageMock.setItem('cookie-comply', JSON.stringify(['comfort', 'session']))
        localStorageMock.setItem('comfort-cookies', OLD_BAG)
        store.initializeCookies()
        expect(store.hasAcceptedPreferences).toBe(true)
        expect(JSON.parse(localStorageMock._raw['comfort-cookies'])).toEqual({ theme: 'light', locale: 'en' })

        localStorageMock.clear()
        setActivePinia(createPinia())
        localStorageMock.setItem('cookie-comply', JSON.stringify(['session']))
        localStorageMock.setItem('comfort-cookies', OLD_BAG)
        useCookieStore().initializeCookies()
        expect(localStorageMock._raw['comfort-cookies']).toBe(OLD_BAG)
      })

      it('après la bannière : accepter écrase l\'ancien sac par le sac filtré, refuser l\'efface', () => {
        localStorageMock.setItem('comfort-cookies', OLD_BAG)
        store.initializeCookies()
        store.acceptPreferences()
        expect(JSON.parse(localStorageMock._raw['comfort-cookies'])).toEqual({ theme: 'light', locale: 'en' })

        localStorageMock.clear()
        setActivePinia(createPinia())
        localStorageMock.setItem('comfort-cookies', OLD_BAG)
        const refused = useCookieStore()
        refused.initializeCookies()
        refused.declinePreferences()
        expect(localStorageMock._raw['comfort-cookies']).toBeUndefined()
      })
    })

    it('setTheme et setLocale passent par le même mécanisme de confort', () => {
      store.acceptPreferences()
      store.setTheme('light')
      store.setLocale('en')

      expect(store.comfortData.theme).toBe('light')
      expect(store.comfortData.locale).toBe('en')
    })
  })
})
