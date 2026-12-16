import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import LoadingOverlay from '../../src/components/LoadingOverlay.vue'
import useNavigationLoading from '../../src/use/useNavigationLoading.js'

const i18n = createI18n({
  legacy: false,
  locale: 'fr',
  messages: {
    fr: { Common: { LoadingRoom: 'Vous entrez dans la salle…', LoadingOffice: 'Vous entrez dans l\'Office…', LoadingHall: 'Vous regagnez le hall de l\'Office…', LoadingApi: 'Le greffe traite votre demande…' } },
    en: { Common: { LoadingRoom: 'You step into the room…', LoadingApi: 'The clerk is handling your request…' } }
  }
})

function mountOverlay() {
  return mount(LoadingOverlay, { global: { plugins: [i18n] } })
}

describe('LoadingOverlay', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    const { stopNavigationLoading } = useNavigationLoading()
    stopNavigationLoading({ now: true })
    vi.useRealTimers()
  })

  it("reste invisible tant qu'aucune navigation n'est en cours", () => {
    const wrapper = mountOverlay()
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
  })

  it('affiche le portique et « Vous entrez dans la salle » en entrant dans un module', async () => {
    const { startNavigationLoading } = useNavigationLoading()
    const wrapper = mountOverlay()
    startNavigationLoading('room')
    vi.advanceTimersByTime(150)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.gate').exists()).toBe(true)
    expect(wrapper.find('.gate .icon').attributes('name')).toBe('gi-dungeon-gate')
    expect(wrapper.find('.greffe-in').exists()).toBe(false)
    expect(wrapper.text()).toContain('Vous entrez dans la salle')
  })

  it('du portail d\'accueil vers l\'Accueil (contexte « entry ») : « Vous entrez dans l\'Office », portique orange (couleur de l\'Accueil)', async () => {
    const { startNavigationLoading } = useNavigationLoading()
    const wrapper = mountOverlay()
    startNavigationLoading('entry')
    vi.advanceTimersByTime(150)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.gate').attributes('style')).toContain('--gate-ink: #c2410c')
    expect(wrapper.text()).toContain('Vous entrez dans l\'Office')
    expect(wrapper.text()).not.toContain('la salle')
  })

  it('le portique d\'un module « Coffres X » prend la couleur du module', async () => {
    const { startNavigationLoading } = useNavigationLoading()
    const wrapper = mountOverlay()
    startNavigationLoading('room', { accent: 'rose' })
    vi.advanceTimersByTime(150)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.gate').attributes('style')).toContain('--gate-ink: #e11d48')
    expect(wrapper.text()).toContain('Vous entrez dans la salle')
  })

  it('de retour à l\'Accueil : « le hall », portique orange', async () => {
    const { startNavigationLoading } = useNavigationLoading()
    const wrapper = mountOverlay()
    startNavigationLoading('hall')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.gate').attributes('style')).toContain('--gate-ink: #c2410c')
    expect(wrapper.text()).toContain('Vous regagnez le hall de l\'Office')
  })

  it('le parchemin d\'un envoi prend la couleur du module où l\'on est ; orange hors module', async () => {
    const { startNavigationLoading, currentModule } = useNavigationLoading()
    const wrapper = mountOverlay()
    startNavigationLoading('api')
    vi.advanceTimersByTime(150)
    for (const [module, ink] of [['security', '#e11d48'], ['profile', '#475569'], [null, '#c2410c']]) {
      currentModule.value = module
      await wrapper.vm.$nextTick()
      expect(wrapper.find('.greffe-in').attributes('style')).toContain(`--greffe-ink: ${ink}`)
    }
  })

  it('affiche le registre du greffe, pas le portique, pendant un envoi à l\'API', async () => {
    const { startNavigationLoading } = useNavigationLoading()
    const wrapper = mountOverlay()
    startNavigationLoading('api')
    vi.advanceTimersByTime(150)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.greffe-in').attributes('name')).toBe('gi-scroll-unfurled')
    expect(wrapper.find('.gate').exists()).toBe(false)
    expect(wrapper.text()).toContain('Le greffe traite votre demande')
  })

  it('expose role="status" et aria-live="polite" pour l\'accessibilité', async () => {
    const { startNavigationLoading } = useNavigationLoading()
    const wrapper = mountOverlay()
    startNavigationLoading('room')
    vi.advanceTimersByTime(150)
    await wrapper.vm.$nextTick()
    const el = wrapper.find('[role="status"]')
    expect(el.exists()).toBe(true)
    expect(el.attributes('aria-live')).toBe('polite')
  })
})
