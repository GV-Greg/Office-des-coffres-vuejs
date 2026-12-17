import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia, setActivePinia } from 'pinia'
import EconomyFinanceReport from '../../src/views/modules/economy/EconomyFinanceReport.vue'
import { REGISTRY_OPEN } from '../../src/modules/financeRegistry.js'
import { useAuthStore } from '../../src/stores/authStore'
import { http } from '../../src/api.js'
import { readLocale } from '../helpers/readLocale'
import { DAY_FR } from './financeFixtures'

/*
  Le Registre financier fermé (Greg, 18/12/2026) : au lot 1, le bailli voit la plaque, mais « Inscrire au registre » est grisé et
  rien n'est envoyé. Sans mock de l'interrupteur : c'est l'état livré.
*/
vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }))
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), post: vi.fn() } }))

const RIGHTS = { province: { id: 3, name: 'Artois' }, can_record: true, today: '2026-03-05', first_day: '2026-03-01' }
const DAY = { day: '2026-03-03', recorded: null, previous: null, births: [], prices: [] }

beforeEach(() => {
  vi.clearAllMocks()
  http.get.mockImplementation(url => Promise.resolve({ data: url.endsWith('/finance') ? RIGHTS : DAY }))
})

describe('Registre financier fermé au lot 1', () => {
  it('l\'interrupteur livré est fermé', () => {
    expect(REGISTRY_OPEN).toBe(false)
  })

  it('le bailli voit la plaque, le bouton grisé et la phrase qui le dit ; un clic n\'envoie rien', async () => {
    setActivePinia(createPinia())
    useAuthStore().$patch({ user: { characters: [{ id: 7, pseudo: 'Artifice' }] }, token: 'jeton' })
    const i18n = createI18n({ legacy: false, locale: 'fr', messages: { fr: readLocale('fr'), en: readLocale('en') } })
    const w = mount(EconomyFinanceReport, { global: { plugins: [i18n], stubs: { 'v-icon': true } } })
    await flushPromises()
    await w.find('[data-testid="finance-day"]').setValue(DAY_FR)
    await flushPromises()
    expect(w.find('[data-testid="finance-registry"]').exists()).toBe(true) // le témoin : la plaque est là
    const button = w.find('[data-testid="finance-record"]')
    expect(button.attributes('disabled')).toBeDefined()
    expect(w.find('[data-testid="finance-registry-soon"]').text()).toBe('L\'inscription au registre ouvrira prochainement.')
    await button.trigger('click')
    await flushPromises()
    expect(http.post).not.toHaveBeenCalled()
    w.unmount()
  })
})
