import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createTestingPinia } from '@pinia/testing'
import { createI18n } from 'vue-i18n'
import { createRouter, createMemoryHistory } from 'vue-router'
import { push } from 'notivue'
import App from '../../src/App.vue'
import { useCookieStore } from '../../src/stores/cookieStore'
import { withRealLocales } from '../helpers/withRealLocales.js'

vi.mock('notivue', async (original) => ({ ...(await original()), push: { info: vi.fn(), error: vi.fn(), success: vi.fn() } }))

const MESSAGE = "Votre navigateur n'a plus de place : vos dernières saisies ne seront pas gardées pour votre prochaine visite."
const i18n = createI18n({ legacy: false, locale: 'fr', messages: withRealLocales({ fr: {} }) })

async function mountApp(initialState = {}) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div/>' } },
      { path: '/legal/cookies', name: 'legal-cookies', component: { template: '<div/>' } },
      { path: '/legal/privacy', name: 'legal-privacy', component: { template: '<div/>' } },
      { path: '/legal/mentions', name: 'legal-mentions', component: { template: '<div/>' } },
    ],
  })
  router.push('/')
  await router.isReady()
  return mount(App, {
    global: {
      plugins: [createTestingPinia({ createSpy: () => () => {}, initialState }), router, i18n],
      stubs: { CookiesBanner: true, LoadingOverlay: true, Notivue: true, Notification: true },
    },
  })
}

// Navigateur plein (décision de Greg, 14/12/2026) : le message validé est dit, une fois, que l'écriture ait échoué avant
// le montage de la page ou pendant la visite.
describe('App — message « navigateur plein »', () => {
  beforeEach(() => push.info.mockClear())

  it("ne dit rien tant qu'aucune écriture n'a échoué (témoin)", async () => {
    await mountApp()
    expect(push.info).not.toHaveBeenCalled()
  })

  it('dit le message validé quand une écriture échoue pendant la visite, une seule fois', async () => {
    await mountApp()
    const cookieStore = useCookieStore()
    cookieStore.storageFull = true
    await nextTick()
    expect(push.info).toHaveBeenCalledTimes(1)
    expect(push.info).toHaveBeenCalledWith(MESSAGE)

    // Une seconde écriture qui échoue ne change pas le drapeau : pas de second message.
    cookieStore.storageFull = true
    await nextTick()
    expect(push.info).toHaveBeenCalledTimes(1)
  })

  it("dit le message quand l'écriture a échoué avant le montage de la page", async () => {
    await mountApp({ cookie: { storageFull: true } })
    expect(push.info).toHaveBeenCalledTimes(1)
    expect(push.info).toHaveBeenCalledWith(MESSAGE)
  })
})
