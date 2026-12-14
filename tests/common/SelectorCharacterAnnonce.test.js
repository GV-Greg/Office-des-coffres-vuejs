import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createTestingPinia } from '@pinia/testing'
import { createI18n } from 'vue-i18n'
import SelectorCharacter from '../../src/components/SelectorCharacter.vue'
import { useAuthStore } from '../../src/stores/authStore'
import { readLocale } from '../helpers/readLocale.js'

// Le changement de personnage s'annonce dans une zone d'état, avec les VRAIES actions du magasin d'authentification.
const fr = readLocale('fr')

function mountSelector() {
  const pinia = createTestingPinia({ createSpy: vi.fn, stubActions: false })
  const store = useAuthStore()
  store.$patch({ user: { characters: [{ id: 1, pseudo: 'Artifice' }, { id: 2, pseudo: 'Buldo' }] }, token: 'jeton' })
  const wrapper = mount(SelectorCharacter, {
    attachTo: document.body,
    global: { plugins: [createI18n({ legacy: false, locale: 'fr', messages: { fr } }), pinia], stubs: { 'v-icon': true } },
  })
  return { wrapper, store }
}
const announce = wrapper => wrapper.find('[data-testid="character-announce"]')

beforeEach(() => { document.body.innerHTML = '' })

describe('SelectorCharacter : le changement de personnage s\'annonce', () => {
  it('au montage, la zone d\'état est vide', async () => {
    const { wrapper } = mountSelector()
    await nextTick()

    expect(wrapper.find('[data-testid="character-selector"]').exists()).toBe(true) // le sélecteur est bien monté
    expect(announce(wrapper).exists()).toBe(true)
    expect(announce(wrapper).attributes('role')).toBe('status')
    expect(announce(wrapper).text()).toBe('')
  })

  it('un changement de personnage met le pseudo du nouveau personnage dans la zone ; le suivant la met à jour', async () => {
    const { wrapper, store } = mountSelector()
    await nextTick()
    expect(store.activeCharacter.pseudo).toBe('Artifice')

    store.setActiveCharacter(2)
    await nextTick()
    expect(store.activeCharacter.pseudo).toBe('Buldo') // le changement a bien eu lieu
    expect(announce(wrapper).text()).toContain('Buldo')
    expect(announce(wrapper).text()).not.toContain('Artifice')

    store.setActiveCharacter(1)
    await nextTick()
    expect(announce(wrapper).text()).toContain('Artifice')
    expect(announce(wrapper).text()).not.toContain('Buldo')
  })

  it('la zone est hors du bouton, et c\'est le seul role="status" du composant', async () => {
    const { wrapper, store } = mountSelector()
    await nextTick()
    store.setActiveCharacter(2)
    await nextTick()

    const button = wrapper.find('[data-testid="character-selector"]')
    expect(button.find('[data-testid="character-announce"]').exists()).toBe(false)
    expect(button.element.contains(announce(wrapper).element)).toBe(false)
    expect(announce(wrapper).element.closest('button')).toBeNull()
    expect(wrapper.findAll('[role="status"]')).toHaveLength(1)
  })
})
