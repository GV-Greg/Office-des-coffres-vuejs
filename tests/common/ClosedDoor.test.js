import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { createI18n } from 'vue-i18n'
import { createRouter, createMemoryHistory } from 'vue-router'
import App from '../../src/App.vue'
import ClosedDoor from '../../src/components/ClosedDoor.vue'
import { closedDoor } from '../../src/modules/chunkReload'
import { withRealLocales } from '../helpers/withRealLocales.js'

vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), post: vi.fn() }, ADMIN_ORIGIN: '' }))

const i18n = createI18n({ legacy: false, locale: 'fr', messages: withRealLocales({ fr: {} }) })
const page = (text) => ({ template: `<div>${text}</div>` })

async function mountApp() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'welcome', component: page('portail') },
      { path: '/salle', name: 'salle', component: page('salle ouverte'), meta: { noFooter: true } },
    ],
  })
  router.push('/salle')
  await router.isReady()
  const wrapper = mount(App, {
    global: {
      plugins: [createTestingPinia({ createSpy: vi.fn }), router, i18n],
      stubs: { CookiesBanner: true, LoadingOverlay: true, MaintenanceNotice: true, Notivue: true, Notification: true, SelectorMenu: true, AppFooter: true, 'v-icon': true },
    },
  })
  return { router, wrapper }
}

describe('page « porte close »', () => {
  beforeEach(() => {
    closedDoor.value = false
  })

  it('prend la place de la page demandée, avec les deux boutons', async () => {
    const { wrapper } = await mountApp()
    expect(wrapper.text()).toContain('salle ouverte')
    expect(wrapper.findComponent(ClosedDoor).exists()).toBe(false)

    closedDoor.value = true
    await flushPromises()

    expect(wrapper.text()).not.toContain('salle ouverte')
    expect(wrapper.find('h1').text()).toBe('La porte est restée close')
    expect(wrapper.find('[data-testid="closed-door-reload"]').text()).toBe('Recharger la page')
    expect(wrapper.text()).toContain("Retour à l'entrée")
  })

  it('« Retour à l\'entrée » mène au portail', async () => {
    const { router, wrapper } = await mountApp()
    closedDoor.value = true
    await flushPromises()
    const push = vi.spyOn(router, 'push')

    await wrapper.findAll('button').find((b) => b.text() === "Retour à l'entrée").trigger('click')

    expect(push).toHaveBeenCalledWith({ name: 'welcome' })
  })
})

describe('le routeur de l\'Office', () => {
  it('referme la page « porte close » dès qu\'une navigation aboutit', async () => {
    const { default: router } = await import('../../src/router/index.js')
    closedDoor.value = true

    await router.push('/')

    expect(closedDoor.value).toBe(false)
  })
})
