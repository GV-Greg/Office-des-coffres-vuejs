import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { reactive } from 'vue'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import RewardsStartPanel from '../../src/components/anim/RewardsStartPanel.vue'
import { http } from '../../src/api.js'

// « Votre grille » : ce que peut faire CE visiteur, selon qu'il est connecté, qu'il a un personnage et une grille, et que l'appareil se souvient
// (ou non) d'une grille sans compte. Six scénarios, aucune règle côté site : le serveur dit ce qui existe. Cas propre à la grille : une grille
// n'a pas de page publique avant son tirage — sans compte, on retrouve pourtant sa grille en cours de remplissage.

vi.mock('../../src/api.js', () => ({ http: { get: vi.fn() } }))
const router = { replace: vi.fn() }
vi.mock('vue-router', () => ({
  useRouter: () => router,
  RouterLink: { props: ['to'], template: '<a :data-to="JSON.stringify(to)"><slot /></a>' },
}))
const auth = reactive({ getToken: 'jeton', isLoggedIn: false, activeCharacter: null })
vi.mock('../../src/stores/authStore', () => ({ useAuthStore: () => auth }))
const cookies = reactive({ slug: '', accepted: false })
vi.mock('../../src/stores/cookieStore', () => ({
  useCookieStore: () => ({
    getComfortData: (key, fallback) => (key === 'anim_rewards_slug' && cookies.slug ? cookies.slug : fallback),
    get hasAcceptedPreferences() { return cookies.accepted },
  }),
}))

const localesDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src/locales')
const readLocale = lang => JSON.parse(fs.readFileSync(path.join(localesDir, `${lang}.json`), 'utf8'))
const fr = readLocale('fr')
const en = readLocale('en')

const mine = (over = {}) => ({ id: 1, slug: 'foire', name: 'Foire de Toulouse', status: 'incomplete', mode: 'private', width: 5, height: 5, ...over })
const anon = (over = {}) => ({ slug: 'foire-anonyme', name: 'Foire anonyme', status: 'confirmed', mode: 'anonymous', ...over })

// Le serveur répond selon l'adresse : la liste privée, la lecture publique (404 tant que la grille n'est pas tirée), l'aperçu du slug.
function server({ list = [], shown = null, showStatus = 200, taken = false } = {}) {
  http.get.mockImplementation(async (url) => {
    if (url.startsWith('characters/')) return { data: { success: true, grids: list } }
    if (url === 'anim/rewards-slug') return { data: { success: true, taken, valid: true } }
    if (showStatus !== 200) throw { response: { status: showStatus, data: {} } }
    return { data: { success: true, grid: shown } }
  })
}

async function mountPanel(locale = 'fr') {
  const i18n = createI18n({ legacy: false, locale, messages: { fr, en } })
  const wrapper = mount(RewardsStartPanel, { global: { plugins: [i18n] } })
  await flushPromises()
  return wrapper
}

const scenario = w => w.find('[data-testid="rewards-start"]').attributes('data-scenario')

beforeEach(() => {
  vi.clearAllMocks()
  window.history.replaceState(null, '')
  auth.isLoggedIn = false
  auth.activeCharacter = null
  cookies.slug = ''
  cookies.accepted = false
  server()
})

describe('RewardsStartPanel — connecté', () => {
  it('sans personnage : propose d\'en ajouter un, sans appeler l\'API privée', async () => {
    auth.isLoggedIn = true
    const w = await mountPanel()

    expect(scenario(w)).toBe('user-no-character')
    expect(w.find('[data-testid="rewards-action-character"]').attributes('data-to')).toContain('character-new')
    expect(http.get).not.toHaveBeenCalled()
  })

  const login = () => { auth.isLoggedIn = true; auth.activeCharacter = { id: 7, pseudo: 'Artifice' } }
  const byId = (w, id) => w.find(`[data-testid="${id}"]`)
  const rows = w => w.findAll('[data-testid^="grid-row-"][data-open]')

  it('avec une grille ouverte : sa ligne, son bouton « Gérer », pas de « Créer », et on va droit à sa page', async () => {
    login()
    server({ list: [mine()] })
    const w = await mountPanel()

    expect(http.get).toHaveBeenCalledWith('characters/7/rewards-grids', { headers: { Authorization: 'Bearer jeton' } })
    expect(scenario(w)).toBe('user-resume')
    expect(byId(w, 'grid-list-intro').text()).toBe('Grilles organisées avec Artifice.')
    expect(byId(w, 'grid-row-1').text()).toContain('Foire de Toulouse')
    expect(byId(w, 'grid-row-size').text()).toBe('5 × 5')
    expect(byId(w, 'grid-row-status').text()).toBe(fr.Animation.GridStatus.incomplete)
    expect(byId(w, 'grid-row-date').exists()).toBe(false) // pas encore tirée : aucun geste daté
    expect(byId(w, 'grid-manage-1').attributes('data-to')).toBe(JSON.stringify({ name: 'animation-rewards-grid', params: { id: 1 } }))
    expect(byId(w, 'grid-manage-1').attributes('aria-label')).toBe('Gérer la grille « Foire de Toulouse »')
    expect(byId(w, 'grid-list-new').exists()).toBe(false)
    expect(router.replace).toHaveBeenCalledWith({ name: 'animation-rewards-grid', params: { id: 1 } })
  })

  it.each([
    [3, 8, 3, 8],
    [3, 20, 2, 12],
    [20, 5, 12, 3],
    [20, 20, 12, 12],
  ])('la miniature d\'une grille %s × %s garde ses proportions (%s × %s)', async (width, height, columns, lines) => {
    login()
    server({ list: [mine({ width, height })] })
    const board = byId(await mountPanel(), 'grid-row-board')

    expect(board.find('div').attributes('style')).toContain(`repeat(${columns}, minmax(0, 1fr))`)
    expect(board.findAll('span')).toHaveLength(columns * lines)
  })

  it('arrivé de l\'intérieur du module, on ne renvoie pas', async () => {
    window.history.replaceState({ back: '/app/anim/grille/mes-grilles/1' }, '')
    login()
    server({ list: [mine()] })
    await mountPanel()

    expect(router.replace).not.toHaveBeenCalled()
  })

  it('revenu par le « précédent » du navigateur depuis sa grille, on reste sur la liste', async () => {
    window.history.replaceState({ back: '/app/profil', forward: '/app/anim/grille/mes-grilles/1' }, '')
    login()
    server({ list: [mine()] })
    const w = await mountPanel()

    expect(router.replace).not.toHaveBeenCalled()
    expect(byId(w, 'grid-row-1').exists()).toBe(true)
  })

  it('sans grille : le dit, propose « Créer une grille », sans redirection', async () => {
    login()
    const w = await mountPanel()

    expect(scenario(w)).toBe('user-create')
    expect(byId(w, 'grid-list-empty').text()).toBe(fr.Animation.Grid.Empty)
    expect(byId(w, 'grid-list-new').attributes('data-to')).toContain('animation-rewards-new')
    expect(byId(w, 'grid-list-new').classes()).toContain('odc--green')
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('que des grilles closes : toutes listées dans l\'ordre du serveur, datées, avec « Créer une grille » et sans redirection', async () => {
    login()
    server({ list: [
      mine({ id: 3, name: 'Automne', status: 'closed', closed_at: '2026-12-11T10:00:00+00:00' }),
      mine({ id: 2, name: 'Été', status: 'closed', closed_at: '2026-09-02T10:00:00+00:00' }),
    ] })
    const w = await mountPanel()

    expect(rows(w).map(r => r.attributes('data-testid'))).toEqual(['grid-row-3', 'grid-row-2'])
    expect(byId(w, 'grid-row-3').text()).toContain('Close le 11/12/2026') // année réelle
    expect(byId(w, 'grid-list-new').exists()).toBe(true)
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('la grille ouverte passe en tête et se distingue ; tirée, elle porte la date du tirage', async () => {
    login()
    server({ list: [
      mine({ id: 3, status: 'closed', closed_at: '2026-12-11T10:00:00+00:00' }),
      mine({ id: 2, status: 'confirmed', drawn_at: '2026-12-10T10:00:00+00:00' }),
    ] })
    const w = await mountPanel()

    expect(rows(w).map(r => r.attributes('data-testid'))).toEqual(['grid-row-2', 'grid-row-3'])
    expect(rows(w).map(r => r.attributes('data-open'))).toEqual(['true', 'false'])
    expect(byId(w, 'grid-row-2').text()).toContain('Tirée le 10/12/2026')
  })

  it('lecture en panne : le message, sans liste ni bouton de création', async () => {
    login()
    http.get.mockRejectedValue({ response: { status: 500, data: { messages: { fr: 'Panne.', en: 'Outage.' }, message: 'Panne.' } } })
    const w = await mountPanel()

    expect(byId(w, 'grid-list-error').text()).toBe('Panne.')
    expect(byId(w, 'grid-list-new').exists()).toBe(false)
    expect(byId(w, 'grid-list-empty').exists()).toBe(false)
  })

  it('en anglais : introduction, bouton et dates', async () => {
    login()
    server({ list: [mine({ status: 'closed', closed_at: '2026-12-11T10:00:00+00:00' })] })
    const w = await mountPanel('en')

    expect(byId(w, 'grid-list-intro').text()).toBe('Grids organized with Artifice.')
    expect(byId(w, 'grid-row-1').text()).toContain('Closed on 11/12/2026')
    expect(byId(w, 'grid-list-new').text()).toContain(en.Animation.Grid.CreateTitle)
  })
})

describe('RewardsStartPanel — déconnecté', () => {
  it('rien de mémorisé : créer sans compte ou retrouver la sienne', async () => {
    const w = await mountPanel()

    expect(scenario(w)).toBe('guest-start')
    expect(w.find('[data-testid="rewards-action-create"]').attributes('data-to')).toContain('animation-rewards-create')
    expect(w.find('[data-testid="rewards-action-manage"]').attributes('data-to')).toContain('animation-rewards-manage')
    expect(http.get).not.toHaveBeenCalled()
  })

  it('sans préférences acceptées, le dit une fois', async () => {
    const w = await mountPanel()

    expect(w.find('[data-testid="start-cookie-hint"]').exists()).toBe(true)
  })

  it('adresse mémorisée et grille tirée : la reprendre, voir sa page, et aller droit à la gestion', async () => {
    cookies.slug = 'foire-anonyme'
    cookies.accepted = true
    server({ shown: anon() })
    const w = await mountPanel()

    expect(http.get).toHaveBeenCalledWith('anim/rewards-grids/foire-anonyme')
    expect(scenario(w)).toBe('guest-resume')
    expect(w.find('[data-testid="start-remembered-text"]').text()).toContain('Foire anonyme')
    expect(w.find('[data-testid="rewards-action-page"]').attributes('data-to')).toContain('animation-rewards-public')
    expect(router.replace).toHaveBeenCalledWith({ name: 'animation-rewards-manage' })
  })

  it('adresse mémorisée mais grille PAS ENCORE TIRÉE (page publique introuvable) : la reprise est proposée, sans lien vers une page absente', async () => {
    cookies.slug = 'foire-anonyme'
    cookies.accepted = true
    server({ showStatus: 404, taken: true })
    const w = await mountPanel()

    expect(scenario(w)).toBe('guest-resume')
    expect(w.find('[data-testid="rewards-action-manage"]').exists()).toBe(true)
    expect(w.find('[data-testid="rewards-action-page"]').exists()).toBe(false)
    expect(router.replace).toHaveBeenCalledWith({ name: 'animation-rewards-manage' })
  })

  it('adresse mémorisée mais inconnue du serveur : rien n\'est proposé à la reprise', async () => {
    cookies.slug = 'disparue'
    cookies.accepted = true
    server({ showStatus: 404, taken: false })
    const w = await mountPanel()

    expect(scenario(w)).toBe('guest-start')
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('adresse mémorisée d\'une grille close : rien n\'est proposé à la reprise', async () => {
    cookies.slug = 'foire-anonyme'
    server({ shown: anon({ status: 'closed' }) })
    const w = await mountPanel()

    expect(scenario(w)).toBe('guest-start')
  })

  it('en anglais, les textes viennent de la locale anglaise', async () => {
    const w = await mountPanel('en')

    expect(w.find('[data-testid="rewards-start-title"], h3').text()).toBe(en.Animation.Rewards.Start.Title)
  })
})

describe('RewardsStartPanel — connecté avec une grille sans compte mémorisée', () => {
  it('elle reste atteignable', async () => {
    auth.isLoggedIn = true
    auth.activeCharacter = { id: 7, pseudo: 'Artifice' }
    cookies.slug = 'foire-anonyme'
    server({ list: [], shown: anon() })
    const w = await mountPanel()

    expect(w.find('[data-testid="start-also-remembered"]').exists()).toBe(true)
  })
})
