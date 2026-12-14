import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { createI18n } from 'vue-i18n'
import SelectorCharacter from '../../src/components/SelectorCharacter.vue'
import { useAuthStore } from '../../src/stores/authStore'

// Sélecteur de personnage : liste dessinée par le site (motif listbox de l'APG W3C).
const i18n = createI18n({ legacy: false, locale: 'fr', messages: { fr: {
  NavBar: { CharacterSelector: 'Changer de personnage', ActiveCharacterAnnounce: 'Personnage actif : {pseudo}' }, Profil: { ActiveCharacter: 'Personnage actif à la connexion' },
} } })

// `realActions` : le magasin change vraiment de personnage (sinon ses actions sont des espions qui ne font rien).
function mountSelector({ realActions = false } = {}) {
  const wrapper = mount(SelectorCharacter, {
    attachTo: document.body,
    global: { plugins: [i18n, createTestingPinia({ createSpy: vi.fn, stubActions: !realActions })], stubs: { 'v-icon': true } },
  })
  const store = useAuthStore()
  store.$patch({ user: { characters: [{ id: 1, pseudo: 'Artifice' }, { id: 2, pseudo: 'Buldo' }] }, token: 'jeton' })
  return { wrapper, store }
}

beforeEach(() => { document.body.innerHTML = '' })

describe('SelectorCharacter', () => {
  it('fermé par défaut ; le bouton annonce une liste et son état', async () => {
    const { wrapper } = mountSelector()
    await wrapper.vm.$nextTick()
    const button = wrapper.find('[data-testid="character-selector"]')
    expect(button.attributes('aria-haspopup')).toBe('listbox')
    expect(button.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('[data-testid="character-options"]').isVisible()).toBe(false)
  })

  it('s\'ouvre au clic, la liste prend le focus, l\'option active est annoncée', async () => {
    const { wrapper } = mountSelector()
    await wrapper.vm.$nextTick()
    await wrapper.find('[data-testid="character-selector"]').trigger('click')
    const list = wrapper.find('[data-testid="character-options"]')

    expect(list.isVisible()).toBe(true)
    expect(document.activeElement).toBe(list.element)
    expect(wrapper.findAll('[role="option"]')).toHaveLength(2)
    expect(list.attributes('aria-activedescendant')).toBe('character-option-0')
  })

  it('l\'option active porte un indicateur visible (liseré ≥ 3:1), pas seulement un fond pâle', async () => {
    const { wrapper } = mountSelector()
    await wrapper.vm.$nextTick()
    await wrapper.find('[data-testid="character-selector"]').trigger('click')
    const [active, other] = wrapper.findAll('[role="option"]')

    expect(active.classes()).toContain('border-violet-700')
    // violet de « Mon bureau » : l'orange est celui de l'Accueil (Greg, 13/12/2026)
    expect(wrapper.find('[data-testid="character-selector"]').classes()).toContain('odc--violet')
    expect(other.classes()).toContain('border-transparent')
  })

  it('↓ puis Entrée choisit le personnage suivant, ferme et rend le focus au bouton', async () => {
    const { wrapper, store } = mountSelector()
    await wrapper.vm.$nextTick()
    const button = wrapper.find('[data-testid="character-selector"]')
    await button.trigger('click')
    const list = wrapper.find('[data-testid="character-options"]')
    await list.trigger('keydown', { key: 'ArrowDown' })
    await list.trigger('keydown', { key: 'Enter' })

    expect(store.setActiveCharacter).toHaveBeenCalledWith(2)
    expect(list.isVisible()).toBe(false)
    expect(document.activeElement).toBe(button.element)
  })

  it('Échap ferme sans rien changer', async () => {
    const { wrapper, store } = mountSelector()
    await wrapper.vm.$nextTick()
    await wrapper.find('[data-testid="character-selector"]').trigger('click')
    await wrapper.find('[data-testid="character-options"]').trigger('keydown', { key: 'Escape' })

    expect(store.setActiveCharacter).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="character-options"]').isVisible()).toBe(false)
  })

  describe('signal au changement de personnage (14/12/2026)', () => {
    const announce = wrapper => wrapper.find('[data-testid="character-announce"]')
    const halo = wrapper => wrapper.find('[data-testid="character-halo"]')

    it('au montage : ni halo ni annonce, le nom n\'est pas animé', async () => {
      const { wrapper } = mountSelector()
      await wrapper.vm.$nextTick()

      expect(halo(wrapper).exists()).toBe(false)
      expect(announce(wrapper).text()).toBe('')
      expect(wrapper.find('[data-testid="character-name"]').classes()).not.toContain('motion-safe:animate-character-name')
    })

    it('le personnage change : le nom est rejoué, le halo paraît, l\'annonce dit le nouveau nom, hors du bouton', async () => {
      const { wrapper, store } = mountSelector({ realActions: true })
      await wrapper.vm.$nextTick()
      const before = wrapper.find('[data-testid="character-name"]').element

      store.setActiveCharacter(2)
      await wrapper.vm.$nextTick()

      const name = wrapper.find('[data-testid="character-name"]')
      expect(name.text()).toBe('Buldo')
      expect(name.element).not.toBe(before) // un nouvel élément : l'animation repart
      expect(name.classes()).toContain('motion-safe:animate-character-name')
      expect(halo(wrapper).classes()).toContain('motion-safe:animate-character-halo')
      expect(halo(wrapper).attributes('aria-hidden')).toBe('true')
      expect(announce(wrapper).text()).toBe('Personnage actif : Buldo')
      expect(announce(wrapper).attributes('role')).toBe('status')
      expect(announce(wrapper).classes()).toContain('sr-only')
      expect(wrapper.find('[data-testid="character-selector"]').element.contains(announce(wrapper).element)).toBe(false)
      expect(wrapper.findAll('[role="status"]')).toHaveLength(1)
    })

    it('chaque changement rejoue le signal et met l\'annonce à jour', async () => {
      const { wrapper, store } = mountSelector({ realActions: true })
      await wrapper.vm.$nextTick()
      store.setActiveCharacter(2)
      await wrapper.vm.$nextTick()
      const first = halo(wrapper).element

      store.setActiveCharacter(1)
      await wrapper.vm.$nextTick()

      expect(halo(wrapper).element).not.toBe(first)
      expect(announce(wrapper).text()).toBe('Personnage actif : Artifice')
    })

    it('toute animation est derrière `motion-safe:` (mouvement réduit : rien ne bouge, l\'annonce reste)', async () => {
      const { wrapper, store } = mountSelector({ realActions: true })
      await wrapper.vm.$nextTick()
      store.setActiveCharacter(2)
      await wrapper.vm.$nextTick()

      const animated = wrapper.findAll('*').flatMap(node => node.classes()).filter(name => name.includes('animate-character'))
      expect(animated.length).toBeGreaterThan(0)
      expect(animated.every(name => name.startsWith('motion-safe:'))).toBe(true)
    })
  })

  it('un clic à l\'extérieur ferme la liste', async () => {
    const { wrapper } = mountSelector()
    await wrapper.vm.$nextTick()
    await wrapper.find('[data-testid="character-selector"]').trigger('click')
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="character-options"]').isVisible()).toBe(false)
  })
})
