import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia, setActivePinia } from 'pinia'
import { reactive } from 'vue'
import MainEconomy from '../../src/views/modules/economy/MainEconomy.vue'
import { http } from '../../src/api.js'
import { readLocale } from '../helpers/readLocale'

/*
  L'aide « i » du Bilan des stocks : une sixième et dernière étape, sur les réserves (règle 6 du fichier de comportement), en français ET en anglais.
*/
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn() } }))
const auth = reactive({ isLoggedIn: true, activeCharacter: { id: 7, pseudo: 'Artifice' }, getToken: 'jeton' })
vi.mock('../../src/stores/authStore', () => ({ useAuthStore: () => auth }))

const messages = { fr: readLocale('fr'), en: readLocale('en') }
const NO_SCOPES = { success: true, personal: { id: 7, can_write: true }, city: null, province: null }

const STEP = {
  fr: 'Avec un compte, crée une réserve pour mettre des quantités de côté, par exemple « Armée : 200 pains ». Chaque article réservé montre alors ce qui reste disponible. Une réserve ne peut pas dépasser le stock affiché ; quand elle ne sert plus, désactive-la.',
  en: 'With an account, create a reserve to set quantities aside, for example \'Army: 200 loaves\'. Each reserved item then shows what remains available. A reserve cannot exceed the stock shown; when it is no longer needed, deactivate it.',
}
const INVENTORY_LINK = { fr: 'Bilan des stocks', en: 'Stock Report' }

async function mountPage(lang) {
  setActivePinia(createPinia())
  http.get.mockImplementation(url => Promise.resolve({
    data: url.endsWith('inventory-scopes') ? NO_SCOPES : { success: true, read: { id: 1, name: 'Artois' }, write: null, prices: { write: null, read: null } },
  }))
  const w = mount(MainEconomy, {
    global: { plugins: [createI18n({ legacy: false, locale: lang, messages })], stubs: { NavMenu: true, RouterView: true, RouterLink: { template: '<a><slot /></a>' }, 'v-icon': true } },
  })
  await flushPromises()
  return w
}

beforeEach(() => vi.clearAllMocks())

describe.each(['fr', 'en'])('Aide du Bilan des stocks, étape des réserves (%s)', lang => {
  it('l\'aide du Bilan a six étapes, la sixième et dernière est celle des réserves', async () => {
    const w = await mountPage(lang)
    const row = w.findAll('div.inline-flex').find(div => div.find('a').exists() && div.find('a').text() === INVENTORY_LINK[lang])
    expect(row, 'la ligne du Bilan des stocks').toBeTruthy()
    await row.find('button').trigger('click')

    const modal = w.findAllComponents({ name: 'HelpModal' }).find(m => m.props('show'))
    expect(modal).toBeTruthy()
    const steps = modal.props('steps')
    expect(steps).toHaveLength(6)
    expect(steps[5]).toBe(STEP[lang])
    expect(steps.slice(0, 5)).not.toContain(STEP[lang])

    const items = modal.findAll('ol li')
    expect(items).toHaveLength(6)
    expect(items[5].text()).toContain(STEP[lang])
  })

  it('témoin : l\'aide du Registre des stocks garde ses cinq étapes, sans celle des réserves', async () => {
    setActivePinia(createPinia())
    http.get.mockImplementation(url => Promise.resolve({
      data: url.endsWith('inventory-scopes') ? { ...NO_SCOPES, city: { id: 1, name: 'Arras', can_write: true, can_read: true } } : { success: true },
    }))
    const w = mount(MainEconomy, {
      global: { plugins: [createI18n({ legacy: false, locale: lang, messages })], stubs: { NavMenu: true, RouterView: true, RouterLink: { template: '<a><slot /></a>' }, 'v-icon': true } },
    })
    await flushPromises()
    await w.find('[data-testid="stock-registry-help"]').trigger('click')
    const modal = w.findAllComponents({ name: 'HelpModal' }).find(m => m.props('show'))
    expect(modal.props('steps')).toHaveLength(5)
    expect(modal.props('steps')).not.toContain(STEP[lang])
  })
})
