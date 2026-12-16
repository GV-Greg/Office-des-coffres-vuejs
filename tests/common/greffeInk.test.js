import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createI18n } from 'vue-i18n'
import LoadingOverlay from '../../src/components/LoadingOverlay.vue'
import useNavigationLoading from '../../src/use/useNavigationLoading.js'

/*
  Le parchemin d'un envoi (Greg, 15/12/2026) prend la couleur du module où l'on est : celle de la Sécurité diffère de celle du Profil et de
  celle de Mon bureau. La couleur est la variable CSS `--greffe-ink` du parchemin ; le module affiché est `currentModule`.
*/
const i18n = createI18n({
  legacy: false,
  locale: 'fr',
  messages: { fr: { Common: { LoadingRoom: 'salle', LoadingOffice: 'Office', LoadingHall: 'hall', LoadingApi: 'Le greffe traite votre demande…' } } },
})

const inkOf = (wrapper) => {
  const style = wrapper.find('.greffe-in').attributes('style') ?? ''
  const found = /--greffe-ink:\s*([^;]+);/.exec(style)
  return found ? found[1].trim() : null
}

describe('le parchemin d\'un envoi, à la couleur du module', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    const { stopNavigationLoading, currentModule } = useNavigationLoading()
    stopNavigationLoading({ now: true })
    currentModule.value = null
    vi.useRealTimers()
  })

  it('pendant un envoi suivi par trackApiCall, la couleur change avec le module affiché', async () => {
    const { trackApiCall, currentModule, isNavigationLoading } = useNavigationLoading()
    const wrapper = mount(LoadingOverlay, { global: { plugins: [i18n] } })
    expect(wrapper.find('.greffe-in').exists()).toBe(false)

    let answer
    const sending = trackApiCall(new Promise((resolve) => { answer = resolve }))
    vi.advanceTimersByTime(150)
    await nextTick()
    expect(isNavigationLoading.value).toBe(true)
    expect(wrapper.find('.greffe-in').exists()).toBe(true)

    const inks = {}
    for (const module of ['security', 'profile', 'desk', null]) {
      currentModule.value = module
      await nextTick()
      inks[module] = inkOf(wrapper)
      expect(inks[module], `couleur pour ${module}`).toMatch(/^#[0-9a-f]{3,8}$/i)
    }

    expect(inks.security).not.toBe(inks.profile)
    expect(inks.security).not.toBe(inks.desk)
    expect(inks.profile).not.toBe(inks.desk)
    expect(inks.security).not.toBe(inks[null])

    answer('ok')
    await sending
    await nextTick()
    expect(isNavigationLoading.value).toBe(false)
  })

  it('la couleur suit le module quand on change de page pendant l\'envoi, dans les deux sens', async () => {
    const { startNavigationLoading, currentModule } = useNavigationLoading()
    const wrapper = mount(LoadingOverlay, { global: { plugins: [i18n] } })
    startNavigationLoading('api')
    vi.advanceTimersByTime(150)

    currentModule.value = 'security'
    await nextTick()
    const security = inkOf(wrapper)
    currentModule.value = 'desk'
    await nextTick()
    const desk = inkOf(wrapper)
    currentModule.value = 'security'
    await nextTick()

    expect(desk).not.toBe(security)
    expect(inkOf(wrapper)).toBe(security)
  })
})
