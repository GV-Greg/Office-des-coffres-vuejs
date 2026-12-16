import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import fs from 'node:fs'
import { resolve } from 'node:path'
import { http } from '../../src/api.js'
import router from '../../src/router/index.js'
import useMaintenance, {
  DEFAULT_RETRY_SECONDS, clearBypass, grantBypass, hasBypassAccess, isMaintenanceError, isValidBypassSecret,
} from '../../src/use/useMaintenance.js'
import MaintenanceNotice from '../../src/components/MaintenanceNotice.vue'
import LoadingOverlay from '../../src/components/LoadingOverlay.vue'
import GateIllustration from '../../src/components/loading/GateIllustration.vue'
import useNavigationLoading from '../../src/use/useNavigationLoading.js'
import { PROBE_TIMEOUT_MS, TRY_BYPASS_TIMEOUT_MS, coverArrival, probeMaintenance, tryBypass } from '../../src/use/maintenanceProbe.js'

// Mode maintenance (18/11/2026).

const SECRET = 'secret-de-test-0123456789'
const maintenanceError = (data = { success: false, message: 'maintenance', retry_after: 300 }, status = 503) => {
  const error = new Error('Request failed with status code ' + status)
  error.response = { status, data }
  return error
}

const original = http.defaults.adapter
const state = useMaintenance()

const messages = {
  fr: JSON.parse(fs.readFileSync(resolve(process.cwd(), 'src/locales/fr.json'), 'utf-8')),
  en: JSON.parse(fs.readFileSync(resolve(process.cwd(), 'src/locales/en.json'), 'utf-8')),
}
// Démontés après chaque test : un composant resté monté sonde encore l'API dès que l'état passe à « fermé ».
const mounted = []
const mountNotice = (locale = 'fr') => {
  const wrapper = mount(MaintenanceNotice, {
    global: { plugins: [createI18n({ legacy: false, locale, messages })] },
  })
  mounted.push(wrapper)
  return wrapper
}

beforeEach(() => {
  clearBypass()
  state.isMaintenance.value = false
  state.isChecking.value = false
})
afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  http.defaults.adapter = original
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('useMaintenance', () => {
  it('ne reconnaît que le 503 « maintenance » de Laravel, pas un 503 quelconque de l\'hébergeur', () => {
    expect(isMaintenanceError(maintenanceError())).toBe(true)
    expect(isMaintenanceError(maintenanceError('<html>Service Unavailable</html>'))).toBe(false)
    expect(isMaintenanceError(maintenanceError({ message: 'maintenance' }, 500))).toBe(false)
    expect(isMaintenanceError(new Error('Network Error'))).toBe(false)
  })

  it('n\'accepte qu\'un secret de la forme que le déploiement impose', () => {
    for (const bad of ['', 'a b', 'a"b', 'é', 'x'.repeat(129), undefined]) {
      expect(isValidBypassSecret(bad)).toBe(false)
    }
    expect(isValidBypassSecret(SECRET)).toBe(true)
  })

  it('ne garde qu\'un DRAPEAU pour l\'onglet, jamais le secret, et le retire à la demande', () => {
    expect(hasBypassAccess()).toBe(false)
    grantBypass()
    expect(hasBypassAccess()).toBe(true)
    expect(sessionStorage.getItem('maintenance_access')).toBe('1')
    expect(localStorage.getItem('maintenance_access')).toBeNull()
    // Rien de ce qui est gardé ne ressemble à un secret : une seule clé, la valeur est toujours « 1 ».
    expect(Object.keys(sessionStorage)).toEqual(['maintenance_access'])

    clearBypass()
    expect(sessionStorage.getItem('maintenance_access')).toBeNull()
    expect(hasBypassAccess()).toBe(false)
  })

  it('un accès ouvert retire la page de maintenance affichée avant', () => {
    state.isMaintenance.value = true
    grantBypass()
    expect(state.isMaintenance.value).toBe(false)
  })
})

describe('api.js', () => {
  it('une 503 « maintenance » fait afficher la page, avec le délai annoncé', async () => {
    http.defaults.adapter = () => Promise.reject(maintenanceError({ message: 'maintenance', retry_after: 120 }))

    await expect(http.get('map')).rejects.toBeTruthy()

    expect(state.isMaintenance.value).toBe(true)
    expect(state.retryAfter.value).toBe(120)
  })

  it('sans délai lisible, retombe sur celui du brief (300 s)', async () => {
    http.defaults.adapter = () => Promise.reject(maintenanceError({ message: 'maintenance' }))
    await expect(http.get('map')).rejects.toBeTruthy()
    expect(state.retryAfter.value).toBe(DEFAULT_RETRY_SECONDS)
  })

  it('un 503 sans le corps de Laravel n\'est pas une maintenance', async () => {
    http.defaults.adapter = () => Promise.reject(maintenanceError('Service Unavailable'))
    await expect(http.get('map')).rejects.toBeTruthy()
    expect(state.isMaintenance.value).toBe(false)
  })

  it('envoie les identifiants (le cookie de maintenance) SEULEMENT une fois l\'accès ouvert, et jamais le secret', async () => {
    const seen = []
    http.defaults.adapter = (config) => {
      seen.push({ withCredentials: config.withCredentials, headers: Object.keys(config.headers.toJSON()) })
      return Promise.resolve({ data: {}, status: 200, statusText: 'OK', headers: {}, config })
    }

    await http.get('map')
    grantBypass()
    await http.get('map')

    expect(seen[0].withCredentials).toBeFalsy()
    expect(seen[1].withCredentials).toBe(true)
    // L'ancien en-tête de secret n'existe plus.
    for (const call of seen) expect(call.headers.map((h) => h.toLowerCase())).not.toContain('x-maintenance-bypass')
  })
})

describe('MaintenanceNotice', () => {
  it('n\'affiche rien tant que l\'Office est ouvert', () => {
    const wrapper = mountNotice()
    expect(wrapper.find('[data-testid="maintenance-page"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="maintenance-bypass-banner"]').exists()).toBe(false)
  })

  it('le portique de la page de maintenance est orange : la fermeture est l\'affaire de l\'Office entier', () => {
    state.isMaintenance.value = true
    expect(mountNotice().findComponent(GateIllustration).props('accent')).toBe('orange')
  })

  it('affiche la page, en français puis en anglais, sans lien ni navigation', async () => {
    state.isMaintenance.value = true

    const fr = mountNotice('fr')
    expect(fr.get('h1').text()).toBe('Maintenance en cours')
    expect(fr.get('[data-testid="maintenance-logo"]').attributes('alt')).toBe(messages.fr.Common.SiteName)
    expect(fr.text()).toContain("L'Office est momentanément fermé pour travaux. Revenez dans quelques instants.")
    expect(fr.get('[data-testid="maintenance-descriptor"]').text()).toBe("Site d'aide, non officiel, à la communauté du jeu Renaissance Kingdoms.")
    expect(fr.get('[data-testid="maintenance-intro"]').text()).toContain("qui vous proposera des coffres")
    expect(fr.get('[data-testid="maintenance-access"]').text()).toContain('Vous pourrez bientôt franchir le seuil de l\'Office')
    expect(fr.find('a').exists()).toBe(false)
    // Aucune navigation ; le seul bouton est l'accès administrateur (Greg, 18/11/2026).
    expect(fr.findAll('button').map((b) => b.attributes('data-testid'))).toEqual(['maintenance-admin-toggle'])
    expect(fr.get('[data-testid="maintenance-admin-toggle"]').text()).toBe('Accès administrateur')

    const en = mountNotice('en')
    expect(en.get('h1').text()).toBe('Maintenance in progress')
    expect(en.get('[data-testid="maintenance-access"]').text()).toContain('You will soon be able to cross the threshold')
    expect(en.get('[data-testid="maintenance-descriptor"]').text()).toBe('Unofficial help site for the Renaissance Kingdoms community.')
    expect(en.text()).toContain('The Office is momentarily closed for maintenance. Please come back shortly.')
  })

  it('rappelle à l\'administrateur qu\'il voit l\'Office fermé, et lui laisse sortir', async () => {
    grantBypass()
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })

    const wrapper = mountNotice()
    expect(wrapper.find('[data-testid="maintenance-page"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="maintenance-bypass-banner"]').text()).toContain('Accès de maintenance')

    await wrapper.get('[data-testid="maintenance-bypass-leave"]').trigger('click')

    expect(hasBypassAccess()).toBe(false)
    expect(reload).toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('recharge dès que l\'API répond autrement que par la maintenance', async () => {
    vi.useFakeTimers()
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })
    state.isMaintenance.value = true
    mountNotice()

    // Encore fermé : on ne recharge pas.
    http.defaults.adapter = () => Promise.reject(maintenanceError())
    await vi.advanceTimersByTimeAsync(30000)
    expect(reload).not.toHaveBeenCalled()

    // Rouvert.
    http.defaults.adapter = (config) => Promise.resolve({ data: {}, status: 200, statusText: 'OK', headers: {}, config })
    await vi.advanceTimersByTimeAsync(30000)
    await flushPromises()
    expect(reload).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })
})

describe('route /maintenance/:secret', () => {
  it('ne lit PLUS le secret : elle renvoie à l\'accueil, sans laisser la page dans l\'historique', () => {
    const route = router.getRoutes().find((r) => r.name === 'maintenance-bypass')

    expect(route.path).toBe('/maintenance/:secret')
    expect(route.beforeEnter({ params: { secret: SECRET } })).toEqual({ name: 'home', replace: true })
    expect(hasBypassAccess()).toBe(false)
    expect(sessionStorage.length).toBe(0)
  })

  it('le code de la route n\'utilise pas son paramètre', () => {
    const route = router.getRoutes().find((r) => r.name === 'maintenance-bypass')

    expect(route.beforeEnter.length).toBe(0)
  })
})

describe('sonde de démarrage', () => {
  const answer = (status, data) => (config) => Promise.resolve({ data, status, statusText: '', headers: {}, config })

  it('Office fermé : la page de maintenance s\'affiche, le chargement est levé', async () => {
    http.defaults.adapter = answer(503, { success: false, message: 'maintenance', retry_after: 300 })

    await probeMaintenance()

    expect(state.isMaintenance.value).toBe(true)
    expect(state.isChecking.value).toBe(false)
  })

  it('Office ouvert : l\'API répond 401 sans jeton, c\'est la réponse normale — le site s\'ouvre', async () => {
    http.defaults.adapter = answer(401, { message: 'Unauthenticated.' })

    await probeMaintenance()

    expect(state.isMaintenance.value).toBe(false)
    expect(state.isChecking.value).toBe(false)
  })

  it('n\'envoie aucun jeton, et borne l\'attente', async () => {
    let seen
    http.defaults.adapter = (config) => {
      seen = config
      return answer(401, {})(config)
    }

    await probeMaintenance()

    expect(seen.url).toBe('auth/me')
    expect(seen.headers.Authorization).toBeUndefined()
    expect(seen.timeout).toBe(PROBE_TIMEOUT_MS)
  })

  it('API injoignable ou trop lente : le site s\'ouvre, jamais bloqué', async () => {
    http.defaults.adapter = () => Promise.reject(new Error('timeout of 2500ms exceeded'))

    await probeMaintenance()

    expect(state.isMaintenance.value).toBe(false)
    expect(state.isChecking.value).toBe(false)
  })

  it('un 503 qui n\'est pas celui de Laravel n\'est pas une maintenance', async () => {
    http.defaults.adapter = answer(503, '<html>Service Unavailable</html>')

    await probeMaintenance()

    expect(state.isMaintenance.value).toBe(false)
  })

  it.each([
    ['portail d\'accueil : 150 ms après le montage, sans attendre le serveur', true],
    ['autre page : jusqu\'à la réponse du serveur', false],
  ])('l\'arrivée a son portique — %s', async (_label, atGate) => {
    vi.useFakeTimers()
    let answered
    const mountedAt = coverArrival({ probe: new Promise((resolve) => { answered = resolve }), atGate })
    await vi.advanceTimersByTimeAsync(1000) // les textes tardent : rien n'est encore à l'écran, le portique attend
    expect(state.isChecking.value).toBe(true)

    mountedAt()
    await vi.advanceTimersByTimeAsync(149)
    expect(state.isChecking.value).toBe(true)
    await vi.advanceTimersByTimeAsync(1)
    expect(state.isChecking.value).toBe(!atGate)

    answered()
    await vi.advanceTimersByTimeAsync(0)
    expect(state.isChecking.value).toBe(false)
    vi.useRealTimers()
  })

  it('le loader global couvre le site pendant la vérification, puis se retire', async () => {
    const wrapper = mount(LoadingOverlay, {
      global: { plugins: [createI18n({ legacy: false, locale: 'fr', messages })] },
    })
    mounted.push(wrapper)
    expect(wrapper.find('[role="status"]').exists()).toBe(false)

    let release
    http.defaults.adapter = (config) => new Promise((resolve) => {
      release = () => resolve({ data: {}, status: 401, statusText: '', headers: {}, config })
    })
    const probing = probeMaintenance()
    const arrived = coverArrival({ probe: probing, atGate: false })()
    await flushPromises()

    expect(wrapper.get('[role="status"]').text()).toContain('Vous entrez dans l\'Office')
    expect(wrapper.get('[role="status"]').text()).not.toContain('la salle')

    release()
    await arrived
    await flushPromises()

    expect(state.isChecking.value).toBe(false)
  })
})

describe('loader de la vérification de démarrage', () => {
  it('couvre l\'arrivée avec le portique de la page demandée : sa couleur et « la salle » pour un module', async () => {
    const navigation = useNavigationLoading()
    const wrapper = mount(LoadingOverlay, {
      global: { plugins: [createI18n({ legacy: false, locale: 'fr', messages })] },
    })
    mounted.push(wrapper)

    vi.useFakeTimers()
    navigation.startNavigationLoading('room', { accent: 'teal' })
    state.isChecking.value = true
    await flushPromises()
    expect(wrapper.findComponent(GateIllustration).props('accent')).toBe('teal')
    expect(wrapper.get('[role="status"]').text()).toContain('Vous entrez dans la salle')

    // La page est prête avant la réponse : l'écran reste, tant que la vérification n'a pas fini.
    navigation.stopNavigationLoading({ now: true })
    await flushPromises()
    expect(wrapper.find('[role="status"]').exists()).toBe(true)
    state.isChecking.value = false
    await flushPromises()
    expect(navigation.isNavigationLoading.value).toBe(false)
  })
})

describe('accès administrateur depuis la page de maintenance', () => {
  const answer = (status, data) => (config) => Promise.resolve({ data, status, statusText: '', headers: {}, config })
  const maintenance503 = { success: false, message: 'maintenance', retry_after: 300 }
  // Le serveur : `maintenance/bypass` répond selon `exchange`, `auth/me` selon `check` (le cookie ouvre-t-il l'API ?).
  const server = ({ exchange = [200, { success: true }], check = [401, { message: 'Unauthenticated.' }] } = {}, seen = []) => (config) => {
    seen.push(config)
    const [status, data] = config.url === 'maintenance/bypass' ? exchange : check
    return answer(status, data)(config)
  }

  it('échange le secret contre le cookie (une fois, avec les identifiants), vérifie qu\'il ouvre l\'API, puis lève le drapeau', async () => {
    const seen = []
    http.defaults.adapter = server({}, seen)

    expect(await tryBypass(`  ${SECRET} `)).toBe('ok')

    expect(seen.map((c) => c.url)).toEqual(['maintenance/bypass', 'auth/me'])
    expect(seen[0].method).toBe('post')
    expect(JSON.parse(seen[0].data)).toEqual({ secret: SECRET })
    expect(seen[0].withCredentials).toBe(true)
    expect(seen[0].timeout).toBe(TRY_BYPASS_TIMEOUT_MS)
    // La vérification ne porte ni jeton ni secret, seulement le cookie.
    expect(seen[1].withCredentials).toBe(true)
    expect(seen[1].headers.Authorization).toBeUndefined()
    expect(JSON.stringify(seen[1].headers)).not.toContain(SECRET)
    expect(hasBypassAccess()).toBe(true)
  })

  it('le secret n\'est gardé nulle part : ni stockage, ni en-tête, ni adresse', async () => {
    const seen = []
    http.defaults.adapter = server({}, seen)

    await tryBypass(SECRET)

    expect(JSON.stringify({ ...sessionStorage })).not.toContain(SECRET)
    expect(JSON.stringify({ ...localStorage })).not.toContain(SECRET)
    for (const call of seen) {
      expect(call.url).not.toContain(SECRET)
      expect(JSON.stringify(call.headers)).not.toContain(SECRET)
    }
  })

  it('un secret refusé par l\'API (422 unique) n\'ouvre rien', async () => {
    http.defaults.adapter = server({ exchange: [422, { success: false, message: 'bypass_refused' }] })

    expect(await tryBypass(SECRET)).toBe('refused')
    expect(hasBypassAccess()).toBe(false)
  })

  it('un secret de forme invalide n\'atteint même pas l\'API', async () => {
    const adapter = vi.fn()
    http.defaults.adapter = adapter

    for (const bad of ['', '   ', 'a b', 'a"b', 'é', 'x'.repeat(129), undefined]) {
      expect(await tryBypass(bad)).toBe('refused')
    }
    expect(adapter).not.toHaveBeenCalled()
  })

  it('un réseau coupé ou un délai dépassé est dit comme tel, rien n\'est ouvert', async () => {
    http.defaults.adapter = () => Promise.reject(new Error('Network Error'))

    expect(await tryBypass(SECRET)).toBe('error')
    expect(hasBypassAccess()).toBe(false)
  })

  it('un limiteur (429), une route absente (404) ou une erreur serveur : « vérification impossible », jamais « refusé »', async () => {
    for (const status of [429, 404, 500, 503]) {
      http.defaults.adapter = server({ exchange: [status, { message: 'x' }] })
      expect(await tryBypass(SECRET)).toBe('error')
    }
    expect(hasBypassAccess()).toBe(false)
  })

  it('un cookie que le navigateur refuse (l\'API reste fermée après l\'échange) n\'ouvre pas l\'accès', async () => {
    http.defaults.adapter = server({ check: [503, maintenance503] })

    expect(await tryBypass(SECRET)).toBe('error')
    expect(hasBypassAccess()).toBe(false)
  })

  it('un onglet qui gardait l\'ancien secret l\'efface au chargement', async () => {
    sessionStorage.setItem('maintenance_bypass', 'ancien-secret-0123456789')
    vi.resetModules()

    await import('../../src/use/useMaintenance.js')

    expect(sessionStorage.getItem('maintenance_bypass')).toBeNull()
  })

  it('le lien ouvre un champ masqué, le bon secret ouvre l\'accès et recharge le site', async () => {
    state.isMaintenance.value = true
    http.defaults.adapter = server()
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })

    const wrapper = mountNotice()
    expect(wrapper.find('[data-testid="maintenance-admin-form"]').exists()).toBe(false)

    await wrapper.get('[data-testid="maintenance-admin-toggle"]').trigger('click')
    const input = wrapper.get('[data-testid="maintenance-admin-input"]')
    expect(input.attributes('type')).toBe('password')
    expect(wrapper.get('[data-testid="maintenance-admin-submit"]').attributes('disabled')).toBeDefined()

    await input.setValue(SECRET)
    await wrapper.get('[data-testid="maintenance-admin-form"]').trigger('submit')
    await flushPromises()

    expect(hasBypassAccess()).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })

  it('un mauvais secret affiche « Secret refusé. », vide le champ, ne recharge pas', async () => {
    state.isMaintenance.value = true
    http.defaults.adapter = server({ exchange: [422, { success: false, message: 'bypass_refused' }] })
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })

    const wrapper = mountNotice()
    await wrapper.get('[data-testid="maintenance-admin-toggle"]').trigger('click')
    await wrapper.get('[data-testid="maintenance-admin-input"]').setValue(SECRET)
    await wrapper.get('[data-testid="maintenance-admin-form"]').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[data-testid="maintenance-admin-error"]').text()).toBe('Secret refusé.')
    expect(wrapper.get('[data-testid="maintenance-admin-input"]').element.value).toBe('')
    expect(hasBypassAccess()).toBe(false)
    expect(reload).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('le champ dit que le secret n\'est pas gardé, en français puis en anglais', async () => {
    state.isMaintenance.value = true
    for (const [locale, text] of [['fr', 'Le secret n\'est pas gardé'], ['en', 'The secret is not kept']]) {
      const wrapper = mountNotice(locale)
      await wrapper.get('[data-testid="maintenance-admin-toggle"]').trigger('click')
      expect(wrapper.get('[data-testid="maintenance-admin-hint"]').text()).toContain(text)
    }
  })

  it('en anglais, le lien et le message d\'erreur sont traduits', async () => {
    state.isMaintenance.value = true
    http.defaults.adapter = () => Promise.reject(new Error('Network Error'))

    const wrapper = mountNotice('en')
    expect(wrapper.get('[data-testid="maintenance-admin-toggle"]').text()).toBe('Administrator access')
    await wrapper.get('[data-testid="maintenance-admin-toggle"]').trigger('click')
    await wrapper.get('[data-testid="maintenance-admin-input"]').setValue(SECRET)
    await wrapper.get('[data-testid="maintenance-admin-form"]').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[data-testid="maintenance-admin-error"]').text()).toBe('Could not verify, please try again.')
  })

  it('le secret n\'est écrit dans aucun fichier du site', () => {
    const dir = resolve(process.cwd(), 'src')
    const files = []
    const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(resolve(d, e.name)) : files.push(resolve(d, e.name))))
    walk(dir)
    const offenders = files.filter((f) => /\.(js|vue|json|html)$/.test(f) && /MAINTENANCE_SECRET|VITE_MAINTENANCE/.test(fs.readFileSync(f, 'utf-8')))
    expect(offenders, 'aucune variable de secret de maintenance côté site (le bundle est public)').toEqual([])
  })
})
