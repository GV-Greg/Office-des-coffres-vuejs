import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useCookieStore } from '../../src/stores/cookieStore'

// Le choix des cookies est lu avant toute écriture : sur le vrai localStorage du test.
const OLD_BAG = { theme: 'light', guet_lists: { '2026-12-14': 'ancienne saisie de liste' } }
const OLD_BAG_RAW = JSON.stringify(OLD_BAG)
const bag = () => JSON.parse(localStorage.getItem('comfort-cookies'))

let store
beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  store = useCookieStore()
  localStorage.setItem('comfort-cookies', OLD_BAG_RAW)
})

describe('cookieStore.initializeCookies : le choix est lu avant toute écriture', () => {
  it('sans choix enregistré : l\'ancien sac est inchangé (ni réécrit, ni effacé)', () => {
    expect(localStorage.getItem('cookie-consent')).toBeNull()

    store.initializeCookies()

    expect(localStorage.getItem('comfort-cookies')).toBe(OLD_BAG_RAW)
  })

  it('avec un refus : l\'ancien sac est inchangé (ni réécrit, ni effacé)', () => {
    localStorage.setItem('cookie-consent', JSON.stringify({ preferences: false, choiceMadeAt: 1760000000000 }))

    store.initializeCookies()

    expect(store.hasUserChoice).toBe(true) // témoin : le refus a bien été lu
    expect(store.hasAcceptedPreferences).toBe(false)
    expect(localStorage.getItem('comfort-cookies')).toBe(OLD_BAG_RAW)
  })

  it('avec les « Préférences » acceptées : le sac ne contient plus la saisie d\'outil mais garde la clé commune', () => {
    localStorage.setItem('cookie-consent', JSON.stringify({ preferences: true, choiceMadeAt: 1760000000000 }))

    store.initializeCookies()

    expect(store.hasAcceptedPreferences).toBe(true) // témoin : l'acceptation a bien été lue
    expect(localStorage.getItem('comfort-cookies')).not.toBeNull()
    expect(bag()).not.toHaveProperty('guet_lists')
    expect(bag().theme).toBe('light')
  })
})
