import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { createI18n } from 'vue-i18n'
import { createRouter, createMemoryHistory } from 'vue-router'
import NavBar from '../../src/components/NavBar.vue'
import SelectorMenu from '../../src/components/SelectorMenu.vue'
import SelectorCharacter from '../../src/components/SelectorCharacter.vue'
import { useAuthStore } from '../../src/stores/authStore'
import { useCookieStore } from '../../src/stores/cookieStore'
import { withRealLocales } from '../helpers/withRealLocales.js'

vi.mock('notivue', () => ({
  push: { success: vi.fn(), error: vi.fn() }
}))

const i18n = createI18n({
  legacy: false,
  locale: 'fr',
  messages: withRealLocales({
    fr: {
      Common: { SiteName: 'Office des coffres' },
      NavBar: { Home: 'Accueil', Logout: 'Se déconnecter', LoggedOut: 'Vous avez été déconnecté.', Admin: 'Admin', CharacterSelector: 'Changer de personnage', Menu: 'Menu', Login: 'Se connecter' },
      Cookies: { Button: { Preferences: 'Gérer mes préférences' } }
    },
    en: { NavBar: { Home: 'Home', Menu: 'Menu', Login: 'Log in' } }
  })
})

async function mountNavBar({ isLoggedIn = false, isAdmin = false, characters = [], locale = 'fr', attach = false } = {}) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/app/', name: 'home', component: { template: '<div/>' } },
      { path: '/', name: 'welcome', component: { template: '<div/>' } },
      { path: '/login', name: 'login', component: { template: '<div/>' } }
    ]
  })
  router.push('/app/')
  await router.isReady()
  i18n.global.locale.value = locale

  const wrapper = mount(NavBar, {
    ...(attach ? { attachTo: document.body } : {}),
    global: {
      plugins: [
        createTestingPinia({
          createSpy: vi.fn,
          initialState: {
            auth: {
              token: isLoggedIn ? 'fake-token' : null,
              user: isLoggedIn ? { is_admin: isAdmin, characters } : null,
            }
          }
        }),
        router,
        i18n
      ],
      stubs: { SelectorMenu: true }
    }
  })

  return { wrapper, router }
}

describe('NavBar', () => {
  it('affiche le sélecteur thème/langue (dark mode + langue disponibles sur les pages /app/*)', async () => {
    const { wrapper } = await mountNavBar()
    expect(wrapper.findComponent(SelectorMenu).exists()).toBe(true)
  })

  it("affiche le libellé d'accueil traduit", async () => {
    const { wrapper } = await mountNavBar()
    expect(wrapper.text()).toContain('Accueil')
  })

  it("ne montre pas le bouton de déconnexion si l'utilisateur n'est pas connecté", async () => {
    const { wrapper } = await mountNavBar({ isLoggedIn: false })
    expect(wrapper.find('[aria-label="Se déconnecter"]').exists()).toBe(false)
  })

  it("montre le bouton de déconnexion si l'utilisateur est connecté", async () => {
    const { wrapper } = await mountNavBar({ isLoggedIn: true })
    expect(wrapper.find('[aria-label="Se déconnecter"]').exists()).toBe(true)
  })

  it('monte le sélecteur de personnage directement dans la NavBar (pas via SelectorMenu partagé)', async () => {
    const characters = [{ id: 1, pseudo: 'Artifice' }, { id: 2, pseudo: 'Buldo' }]
    const { wrapper } = await mountNavBar({ isLoggedIn: true, characters })
    expect(wrapper.findComponent(SelectorCharacter).exists()).toBe(true)
  })

  it("ne montre pas le lien admin si l'utilisateur n'est pas connecté", async () => {
    const { wrapper } = await mountNavBar({ isLoggedIn: false })
    expect(wrapper.text()).not.toContain('Admin')
  })

  it("ne montre pas le lien admin pour un compte connecté non-admin", async () => {
    const { wrapper } = await mountNavBar({ isLoggedIn: true, isAdmin: false })
    expect(wrapper.text()).not.toContain('Admin')
  })

  it('montre le lien admin pour un compte connecté avec le rôle admin', async () => {
    const { wrapper } = await mountNavBar({ isLoggedIn: true, isAdmin: true })
    expect(wrapper.text()).toContain('Admin')
  })

  it('déconnecte et redirige vers l\'accueil au clic sur le bouton de déconnexion', async () => {
    const { wrapper, router } = await mountNavBar({ isLoggedIn: true })
    const authStore = useAuthStore()
    authStore.logout.mockResolvedValue()
    const pushSpy = vi.spyOn(router, 'push')

    await wrapper.find('[aria-label="Se déconnecter"]').trigger('click')
    await flushPromises()

    expect(authStore.logout).toHaveBeenCalled()
    expect(pushSpy).toHaveBeenCalledWith({ name: 'welcome' })
  })

  it('ouvre la modale de préférences cookies au clic sur Gérer mes préférences, à côté d\'Accueil', async () => {
    const { wrapper } = await mountNavBar()
    const cookieStore = useCookieStore()
    const button = wrapper.findAll('button').find((b) => b.text().includes('Gérer mes préférences'))
    await button.trigger('click')

    expect(cookieStore.openPreferencesModal).toHaveBeenCalled()
  })

  it("affiche le logo comme lien vers l'accueil, avec un texte alternatif traduit", async () => {
    const { wrapper } = await mountNavBar()
    const logo = wrapper.find('[data-testid="site-logo"]')
    expect(logo.attributes('href')).toBe('/app/')
    expect(logo.find('img').attributes('alt')).toBe('Office des coffres')
  })

  it("montre le logo aussi sur la page d'accueil (plus de masquage sur `home`)", async () => {
    const { wrapper } = await mountNavBar()
    expect(wrapper.find('[data-testid="site-logo"]').classes()).not.toContain('invisible')
  })

  it('les boutons à icône seule portent un nom accessible traduit', async () => {
    const { wrapper } = await mountNavBar({ isLoggedIn: true })
    const iconOnly = wrapper.findAll('.odc-btn--icon')
    expect(iconOnly.length).toBeGreaterThan(0)
    for (const button of iconOnly) {
      expect(button.attributes('aria-label')).toBeTruthy()
    }
  })
})

// Petit écran (sous le point de rupture `desktop`) : un menu.
describe('NavBar sur petit écran', () => {
  const listeners = []
  let wide = false

  beforeEach(() => {
    wide = false
    listeners.length = 0
    vi.stubGlobal('matchMedia', (query) => ({
      matches: query === '(min-width: 1280px)' && wide,
      addEventListener: (_, listener) => listeners.push(listener),
      removeEventListener() {},
    }))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  const toggle = (w) => w.find('[data-testid="navbar-menu-toggle"]')
  const panel = (w) => w.find('[data-testid="navbar-menu"]')
  const isOpen = (w) => toggle(w).attributes('aria-expanded') === 'true'
  const item = (w, name) => w.find(`[data-testid="navbar-menu-${name}"]`)

  it('garde le logo, « Accueil » en icône seule, le personnage et le bouton menu ; le reste est dans le panneau, fermé', async () => {
    const characters = [{ id: 1, pseudo: 'Artifice' }, { id: 2, pseudo: 'Buldo' }]
    const { wrapper } = await mountNavBar({ isLoggedIn: true, characters, attach: true })

    expect(wrapper.find('[data-testid="site-logo"]').exists()).toBe(true)
    const home = wrapper.find('[data-testid="navbar-home"]')
    expect(home.attributes('aria-label')).toBe('Accueil')
    expect(home.text()).toBe('')
    expect(home.classes()).toContain('odc-btn--icon')
    expect(home.classes()).toContain('odc--orange') // l'Accueil porte l'orange du site (Greg, 13/12/2026)
    expect(wrapper.findComponent(SelectorCharacter).exists()).toBe(true)
    expect(toggle(wrapper).attributes('aria-controls')).toBe('navbar-menu')
    expect(toggle(wrapper).attributes('aria-label')).toBe('Menu')
    expect(toggle(wrapper).find('v-icon-stub').attributes('name')).toBe('fa-bars')
    expect(panel(wrapper).attributes('id')).toBe('navbar-menu')
    expect(panel(wrapper).isVisible()).toBe(false)
    // SelectorTheme reste monté menu fermé : c'est lui qui applique le thème.
    expect(wrapper.findComponent(SelectorMenu).exists()).toBe(true)
  })

  it('le bouton menu ouvre le panneau et devient une croix, puis le referme', async () => {
    const { wrapper } = await mountNavBar({ attach: true })

    await toggle(wrapper).trigger('click')
    expect(isOpen(wrapper)).toBe(true)
    expect(panel(wrapper).isVisible()).toBe(true)
    expect(toggle(wrapper).find('v-icon-stub').attributes('name')).toBe('fa-times')

    await toggle(wrapper).trigger('click')
    expect(isOpen(wrapper)).toBe(false)
  })

  it('Échap ferme le panneau et rend le focus au bouton menu', async () => {
    const { wrapper } = await mountNavBar({ attach: true })
    await toggle(wrapper).trigger('click')

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()

    expect(isOpen(wrapper)).toBe(false)
    expect(document.activeElement).toBe(toggle(wrapper).element)
  })

  it('un toucher hors du panneau le ferme ; dans le panneau, non', async () => {
    const { wrapper } = await mountNavBar({ attach: true })
    await toggle(wrapper).trigger('click')

    await panel(wrapper).trigger('pointerdown')
    expect(isOpen(wrapper)).toBe(true)

    await wrapper.find('[data-testid="navbar-home"]').trigger('pointerdown')
    expect(isOpen(wrapper)).toBe(false)
  })

  it('un choix referme le panneau : « Gérer mes préférences » ouvre la fenêtre', async () => {
    const { wrapper } = await mountNavBar({ attach: true })
    await toggle(wrapper).trigger('click')

    await item(wrapper, 'preferences').trigger('click')

    expect(useCookieStore().openPreferencesModal).toHaveBeenCalled()
    expect(isOpen(wrapper)).toBe(false)
  })

  it('sans compte : préférences et connexion, ni déconnexion ni administration', async () => {
    const { wrapper } = await mountNavBar({ attach: true })

    expect(item(wrapper, 'login').text()).toBe('Se connecter')
    expect(item(wrapper, 'login').attributes('href')).toBe('/login')
    expect(item(wrapper, 'logout').exists()).toBe(false)
    expect(item(wrapper, 'admin').exists()).toBe(false)
  })

  it('administrateur avec un compte : administration et déconnexion, pas de connexion', async () => {
    const { wrapper } = await mountNavBar({ isLoggedIn: true, isAdmin: true, attach: true })
    useAuthStore().logout.mockResolvedValue()

    expect(item(wrapper, 'admin').text()).toBe('Admin')
    expect(item(wrapper, 'login').exists()).toBe(false)

    await toggle(wrapper).trigger('click')
    await item(wrapper, 'logout').trigger('click')
    await flushPromises()

    expect(useAuthStore().logout).toHaveBeenCalled()
    expect(isOpen(wrapper)).toBe(false)
  })

  it('le nom anglais du bouton de connexion', async () => {
    const { wrapper } = await mountNavBar({ locale: 'en', attach: true })
    expect(item(wrapper, 'login').text()).toBe('Log in')
  })

  it('en passant au grand écran, la barre complète revient sans menu', async () => {
    const { wrapper } = await mountNavBar({ isLoggedIn: true, attach: true })
    expect(toggle(wrapper).exists()).toBe(true)

    wide = true
    for (const listener of listeners) listener({ matches: true })
    await flushPromises()

    expect(toggle(wrapper).exists()).toBe(false)
    expect(wrapper.find('[aria-label="Se déconnecter"]').exists()).toBe(true)
  })
})
