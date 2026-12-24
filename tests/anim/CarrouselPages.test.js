import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { reactive, ref } from 'vue'
import { readLocale } from '../helpers/readLocale.js'
import { push } from 'notivue'
import CarrouselEntryView from '../../src/views/modules/animation/CarrouselEntryView.vue'
import CarrouselNewPage from '../../src/views/modules/animation/CarrouselNewPage.vue'
import CarrouselCompetitionPage from '../../src/views/modules/animation/CarrouselCompetitionPage.vue'
import CarrouselPublicView from '../../src/views/modules/animation/CarrouselPublicView.vue'
import { http } from '../../src/api.js'

// Les quatre pages du Carrousel (lot L1) : l'entrée et ses compétitions, « Ouvrir une compétition », « Gérer ma compétition » et la page
// partagée. Aucune règle côté site : le serveur juge, ses refus s'affichent tels quels.

vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } }))
const auth = reactive({ getToken: 'jeton', isLoggedIn: true, activeCharacter: null })
vi.mock('../../src/stores/authStore', () => ({ useAuthStore: () => auth }))
const route = reactive({ params: {} })
const router = { replace: vi.fn(), resolve: vi.fn(to => ({ href: `/public/activite/carrousel/${to.params.slug}` })) }
vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => router,
  RouterLink: { props: ['to'], template: '<a :data-to="JSON.stringify(to)"><slot /></a>' },
}))

const fr = readLocale('fr')
const en = readLocale('en')
const bearer = { headers: { Authorization: 'Bearer jeton' } }

const competition = (over = {}) => ({
  id: 4, slug: 'joutes-de-mai', name: 'Joutes de mai', type: 'carrousel', status: 'open', organizer: 'Artifice',
  place: { kingdom: { id: 1, name: 'Kingdom of France' }, province: { id: 2, name: 'Artois' }, city: { id: 3, name: 'Arras' } },
  setting: 'Au pied des remparts.\nTrois jours de fête.', created_at: '2026-12-10T11:00:00+00:00', closed_at: null, ...over,
})
const map = { kingdoms: [{ id: 1, kingdom_name: 'Kingdom of France', provinces: [{ id: 2, province_name: 'Artois', cities: [{ id: 3, city_name: 'Arras' }, { id: 5, city_name: 'Béthune' }] }] }] }
const serverWith = (competitions) => http.get.mockImplementation(async (url) => {
  if (url === 'map') return { data: map }
  if (url === 'anim/carrousel-event-types') return { data: { success: true, types: [] } }
  if (url === 'anim/carrousel-slug') return { data: { proposal: 'joutes', slug: 'joutes', valid: true, taken: false, min: 3, max: 20 } }
  return { data: { success: true, competitions } }
})
const outage = { response: { status: 500, data: { messages: { fr: 'Panne.', en: 'Outage.' }, message: 'Panne.' } } }
const refusal = (field, messages) => ({ response: { status: 422, data: { errors: { [field]: [messages.fr] }, messages: { [field]: messages } } } })

const Form = {
  props: ['competition', 'errors', 'submitting', 'residenceCityId'],
  emits: ['confirm', 'cancel'],
  template: `<div data-testid="form-stub" :data-editing="!!competition" :data-city="residenceCityId" :data-errors="JSON.stringify(errors)">
    <button data-testid="stub-confirm" @click="$emit('confirm', { name: 'Joutes', kingdom_id: 1, province_id: null, city_id: null, setting: '' })">ok</button>
    <button data-testid="stub-cancel" @click="$emit('cancel')">non</button></div>`,
}
const mountPage = async (component, { locale = 'fr', types = ['carrousel'], stubs = {} } = {}) => {
  const w = mount(component, {
    global: {
      plugins: [createI18n({ legacy: false, locale, messages: { fr, en } })],
      provide: { animationTypes: ref(types) },
      stubs: { 'v-icon': true, CarrouselCompetitionForm: Form, SelectorMenu: true, ...stubs },
    },
  })
  mounted.push(w)
  await flushPromises()
  return w
}
const byId = (w, id) => w.find(`[data-testid="${id}"]`)
// Une page restée montée réagirait au compte remis en place pour le test suivant, et appellerait le serveur à sa place.
const mounted = []
afterEach(() => { mounted.splice(0).forEach(w => w.unmount()) })

beforeEach(() => {
  vi.clearAllMocks()
  auth.isLoggedIn = true
  auth.activeCharacter = { id: 7, pseudo: 'Artifice', city_id: 3 }
  route.params = { id: '4', slug: 'joutes-de-mai' }
  serverWith([])
})

describe('CarrouselEntryView — l\'entrée du Carrousel', () => {
  // Sans compte, le routeur n'ouvre pas la page (voir tests/auth/redirectToHomeIfNotLoggedIn.test.js). Si la session tombe
  // page ouverte, rien n'est demandé au serveur.
  it('sans compte : aucune liste, et rien n\'est demandé au serveur', async () => {
    auth.isLoggedIn = false
    const w = await mountPage(CarrouselEntryView)

    expect(byId(w, 'carrousel-list').exists()).toBe(false)
    expect(http.get).not.toHaveBeenCalled()
  })

  it('avec un compte sans personnage : invite à en présenter un', async () => {
    auth.activeCharacter = null
    const w = await mountPage(CarrouselEntryView)

    expect(byId(w, 'carrousel-entry-no-character').exists()).toBe(true)
    expect(byId(w, 'carrousel-entry-add-character').attributes('data-to')).toContain('character-new')
    expect(http.get).not.toHaveBeenCalled()
  })

  it('montre les compétitions du personnage, les ouvertes d\'abord, chacune avec son état et son lien de gestion', async () => {
    serverWith([competition({ id: 9, name: 'Close', status: 'closed', closed_at: '2026-12-12T11:00:00+00:00' }), competition(), competition({ id: 5, name: 'Seconde' })])
    const w = await mountPage(CarrouselEntryView)

    expect(http.get).toHaveBeenCalledWith('characters/7/carrousel-competitions', bearer)
    expect(w.findAll('[data-testid="carrousel-row-name"]').map(n => n.text())).toEqual(['Joutes de mai', 'Seconde', 'Close'])
    expect(w.findAll('[data-testid="carrousel-row-status"]').map(n => n.text())).toEqual(['Ouverte', 'Ouverte', 'Close'])
    expect(byId(w, 'carrousel-manage-4').attributes('data-to')).toBe(JSON.stringify({ name: 'animation-carrousel-competition', params: { id: 4 } }))
    expect(byId(w, 'carrousel-row-9').text()).toContain('Close le')
    expect(byId(w, 'carrousel-list-new').attributes('data-to')).toContain('animation-carrousel-new')
  })

  it('plusieurs compétitions ouvertes : « Ouvrir une compétition » reste proposé', async () => {
    serverWith([competition(), competition({ id: 5 })])
    const w = await mountPage(CarrouselEntryView)

    expect(byId(w, 'carrousel-list-new').exists()).toBe(true)
  })

  it('Carrousel fermé par l\'Office : plus de bouton de création, une phrase le dit, les compétitions restent gérables', async () => {
    serverWith([competition()])
    const w = await mountPage(CarrouselEntryView, { types: ['decode'] })

    expect(byId(w, 'carrousel-list-new').exists()).toBe(false)
    expect(byId(w, 'carrousel-list-closed').exists()).toBe(true)
    expect(byId(w, 'carrousel-manage-4').exists()).toBe(true)
  })

  it('aucune compétition : le dit', async () => {
    const w = await mountPage(CarrouselEntryView)

    expect(byId(w, 'carrousel-list-empty').text()).toBe('Aucune compétition pour le moment.')
  })

  it('en panne : le message du serveur et « Réessayer », qui relit', async () => {
    http.get.mockRejectedValueOnce(outage)
    const w = await mountPage(CarrouselEntryView)

    expect(byId(w, 'carrousel-entry-error').text()).toContain('Panne.')
    expect(byId(w, 'carrousel-list').exists()).toBe(false)

    serverWith([competition()])
    await byId(w, 'chest-retry').trigger('click')
    await flushPromises()
    expect(byId(w, 'carrousel-row-4').exists()).toBe(true)
  })

  it('la page a un titre h1 et des titres h2, en anglais comme en français', async () => {
    const w = await mountPage(CarrouselEntryView, { locale: 'en' })

    expect(w.find('h1').text()).toBe('Carousel')
    expect(w.findAll('h2').map(h => h.text())).toEqual(['Your competitions', 'How does it work?'])
  })
})

describe('CarrouselNewPage — ouvrir une compétition', () => {
  it('donne au formulaire la ville du personnage, et un « Retour » ardoise vers l\'entrée', async () => {
    const w = await mountPage(CarrouselNewPage)

    expect(byId(w, 'form-stub').attributes('data-city')).toBe('3')
    expect(byId(w, 'form-stub').attributes('data-editing')).toBe('false')
    expect(byId(w, 'carrousel-back').attributes('data-to')).toContain('"animation-carrousel"')
    expect(byId(w, 'carrousel-back').classes()).toContain('odc--slate')
    expect(w.findAll('h2')).toHaveLength(1)
  })

  it('crée la compétition, puis ouvre sa page sans garder le formulaire dans l\'historique', async () => {
    http.post.mockResolvedValue({ data: { success: true, competition: competition({ id: 12 }) } })
    const w = await mountPage(CarrouselNewPage)

    await byId(w, 'stub-confirm').trigger('click')
    await flushPromises()

    expect(http.post).toHaveBeenCalledWith('characters/7/carrousel-competitions', { name: 'Joutes', kingdom_id: 1, province_id: null, city_id: null, setting: '' }, bearer)
    expect(router.replace).toHaveBeenCalledWith({ name: 'animation-carrousel-competition', params: { id: 12 } })
    expect(push.success).toHaveBeenCalledWith('Compétition ouverte.')
  })

  it('un refus sur un champ va sous ce champ, dans la langue de la page, sans message flottant', async () => {
    http.post.mockRejectedValue(refusal('slug', { fr: 'Cette adresse est déjà prise.', en: 'This address is already taken.' }))
    const w = await mountPage(CarrouselNewPage, { locale: 'en' })

    await byId(w, 'stub-confirm').trigger('click')
    await flushPromises()

    expect(JSON.parse(byId(w, 'form-stub').attributes('data-errors'))).toEqual({ slug: 'This address is already taken.' })
    expect(push.error).not.toHaveBeenCalled()
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('Carrousel fermé : le refus du serveur est dit, rien n\'est ouvert', async () => {
    http.post.mockRejectedValue(refusal('type', { fr: 'Ce type d\'activité est fermé.', en: 'This activity type is closed.' }))
    const w = await mountPage(CarrouselNewPage)

    await byId(w, 'stub-confirm').trigger('click')
    await flushPromises()

    expect(push.error).toHaveBeenCalledWith('Ce type d\'activité est fermé.')
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('sans personnage : pas de formulaire', async () => {
    auth.activeCharacter = null
    const w = await mountPage(CarrouselNewPage)

    expect(byId(w, 'form-stub').exists()).toBe(false)
    expect(byId(w, 'carrousel-new-no-character').exists()).toBe(true)
  })
})

describe('CarrouselCompetitionPage — gérer ma compétition', () => {
  it('montre la seule compétition désignée par l\'adresse : nom, état, Tenant, lieu, décor en texte brut', async () => {
    serverWith([competition({ id: 9, name: 'Autre' }), competition({ setting: 'Ligne 1\n<b>Ligne 2</b>' })])
    const w = await mountPage(CarrouselCompetitionPage)

    expect(http.get).toHaveBeenCalledWith('characters/7/carrousel-competitions', bearer)
    expect(byId(w, 'carrousel-page-name').text()).toBe('Joutes de mai')
    expect(byId(w, 'carrousel-page-status').text()).toBe('Ouverte')
    expect(byId(w, 'carrousel-host').text()).toBe('Artifice')
    expect(byId(w, 'carrousel-place').text()).toContain('Royaume : Royaume de France')
    expect(byId(w, 'carrousel-place').text()).toContain('Ville : Arras')
    // Texte brut : la balise est montrée, jamais interprétée ; les retours à la ligne sont gardés par la mise en forme.
    expect(byId(w, 'carrousel-setting-text').text()).toContain('<b>Ligne 2</b>')
    expect(byId(w, 'carrousel-setting-text').find('b').exists()).toBe(false)
    expect(byId(w, 'carrousel-setting-text').classes()).toContain('whitespace-pre-line')
  })

  it('dans l\'encadré : la page partagée, « Copier » sarcelle et « Clore » ; « Modifier » dans la présentation ; « Supprimer » à côté, hors de l\'encadré', async () => {
    serverWith([competition()])
    const w = await mountPage(CarrouselCompetitionPage)
    const hero = w.find('header')

    expect(hero.find('[data-testid="carrousel-view-public"]').attributes('href')).toBe('/public/activite/carrousel/joutes-de-mai')
    expect(hero.find('[data-testid="carrousel-copy"]').classes()).toContain('odc--teal')
    expect(hero.find('[data-testid="carrousel-close"]').exists()).toBe(true)
    expect(hero.find('[data-testid="carrousel-reopen"]').exists()).toBe(false)
    expect(byId(w, 'carrousel-presentation').find('[data-testid="carrousel-edit"]').exists()).toBe(true)
    expect(hero.find('[data-testid="carrousel-delete"]').exists()).toBe(false)
    expect(byId(w, 'carrousel-presentation').find('[data-testid="carrousel-delete"]').classes()).toContain('odc--red')
  })

  it('« Clore » : la compétition passe close, « Rouvrir » sarcelle la remplace, « Modifier » s\'efface', async () => {
    serverWith([competition()])
    http.post.mockResolvedValue({ data: { success: true, competition: competition({ status: 'closed', closed_at: '2026-12-12T11:00:00+00:00' }) } })
    const w = await mountPage(CarrouselCompetitionPage)

    await byId(w, 'carrousel-close').trigger('click')
    await flushPromises()

    expect(http.post).toHaveBeenCalledWith('carrousel-competitions/4/close', {}, bearer)
    expect(byId(w, 'carrousel-page-status').text()).toBe('Close')
    expect(byId(w, 'carrousel-reopen').classes()).toContain('odc--teal')
    expect(byId(w, 'carrousel-close').exists()).toBe(false)
    expect(byId(w, 'carrousel-edit').exists()).toBe(false)
    expect(byId(w, 'carrousel-edit-closed').exists()).toBe(true)
    expect(byId(w, 'carrousel-delete').exists()).toBe(true) // close ou ouverte, elle se supprime
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('« Rouvrir » : la compétition redevient ouverte', async () => {
    serverWith([competition({ status: 'closed', closed_at: '2026-12-12T11:00:00+00:00' })])
    http.post.mockResolvedValue({ data: { success: true, competition: competition() } })
    const w = await mountPage(CarrouselCompetitionPage)

    await byId(w, 'carrousel-reopen').trigger('click')
    await flushPromises()

    expect(http.post).toHaveBeenCalledWith('carrousel-competitions/4/reopen', {}, bearer)
    expect(byId(w, 'carrousel-page-status').text()).toBe('Ouverte')
    expect(byId(w, 'carrousel-edit').exists()).toBe(true)
  })

  it('un geste refusé par le serveur : son message, et l\'écran ne change pas', async () => {
    serverWith([competition()])
    http.post.mockRejectedValue(refusal('competition', { fr: 'Refusé.', en: 'Refused.' }))
    const w = await mountPage(CarrouselCompetitionPage)

    await byId(w, 'carrousel-close').trigger('click')
    await flushPromises()

    expect(push.error).toHaveBeenCalledWith('Refusé.')
    expect(byId(w, 'carrousel-page-status').text()).toBe('Ouverte')
  })

  it('« Modifier » ouvre le formulaire sur la compétition ; enregistrer envoie la saisie et revient à la présentation', async () => {
    serverWith([competition()])
    http.patch.mockResolvedValue({ data: { success: true, competition: competition({ name: 'Joutes' }) } })
    const w = await mountPage(CarrouselCompetitionPage)

    await byId(w, 'carrousel-edit').trigger('click')
    expect(byId(w, 'form-stub').attributes('data-editing')).toBe('true')
    await byId(w, 'stub-confirm').trigger('click')
    await flushPromises()

    expect(http.patch).toHaveBeenCalledWith('carrousel-competitions/4', { name: 'Joutes', kingdom_id: 1, province_id: null, city_id: null, setting: '' }, bearer)
    expect(byId(w, 'form-stub').exists()).toBe(false)
    expect(byId(w, 'carrousel-page-name').text()).toBe('Joutes')
  })

  it('« Annuler » referme le formulaire sans rien envoyer ; un refus sur un champ le laisse ouvert', async () => {
    serverWith([competition()])
    const w = await mountPage(CarrouselCompetitionPage)

    await byId(w, 'carrousel-edit').trigger('click')
    await byId(w, 'stub-cancel').trigger('click')
    expect(byId(w, 'form-stub').exists()).toBe(false)
    expect(http.patch).not.toHaveBeenCalled()

    http.patch.mockRejectedValue(refusal('place', { fr: 'Lieu incohérent.', en: 'Inconsistent place.' }))
    await byId(w, 'carrousel-edit').trigger('click')
    await byId(w, 'stub-confirm').trigger('click')
    await flushPromises()
    expect(JSON.parse(byId(w, 'form-stub').attributes('data-errors'))).toEqual({ place: 'Lieu incohérent.' })
    expect(push.error).not.toHaveBeenCalled()
  })

  it('« Supprimer » demande une confirmation rouge, puis retourne à l\'entrée sans garder la page dans l\'historique', async () => {
    serverWith([competition()])
    http.delete.mockResolvedValue({ data: { success: true } })
    const w = await mountPage(CarrouselCompetitionPage)

    expect(byId(w, 'carrousel-delete-modal').exists()).toBe(false)
    await byId(w, 'carrousel-delete').trigger('click')
    expect(http.delete).not.toHaveBeenCalled()
    expect(byId(w, 'carrousel-delete-modal').text()).toContain('Supprimer « Joutes de mai » ?')
    expect(byId(w, 'carrousel-delete-confirm').classes()).toContain('odc--red')

    await byId(w, 'carrousel-delete-confirm').trigger('click')
    await flushPromises()

    expect(http.delete).toHaveBeenCalledWith('carrousel-competitions/4', bearer)
    expect(router.replace).toHaveBeenCalledWith({ name: 'animation-carrousel' })
  })

  it('fermer la fenêtre de suppression n\'envoie rien', async () => {
    serverWith([competition()])
    const w = await mountPage(CarrouselCompetitionPage)

    await byId(w, 'carrousel-delete').trigger('click')
    await byId(w, 'carrousel-delete-backdrop').trigger('click')

    expect(byId(w, 'carrousel-delete-modal').exists()).toBe(false)
    expect(http.delete).not.toHaveBeenCalled()
  })

  it('« Copier » met le lien entier dans le presse-papiers et l\'annonce', async () => {
    serverWith([competition()])
    const writeText = vi.fn().mockResolvedValue()
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    const w = await mountPage(CarrouselCompetitionPage)

    await byId(w, 'carrousel-copy').trigger('click')
    await flushPromises()

    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/public/activite/carrousel/joutes-de-mai`)
    // Annoncé par un message en haut à droite, plus dans la page (retouche de Greg, 21/12/2026).
    expect(push.success).toHaveBeenCalledWith('Lien copié.')
    expect(byId(w, 'carrousel-copy-status').text()).toBe('')
  })

  it('presse-papiers refusé : le dit, et donne le lien à lire', async () => {
    serverWith([competition()])
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockRejectedValue(new Error('refus')) }, configurable: true })
    const w = await mountPage(CarrouselCompetitionPage)

    await byId(w, 'carrousel-copy').trigger('click')
    await flushPromises()

    expect(byId(w, 'carrousel-copy-status').attributes('role')).toBe('status')
    expect(byId(w, 'carrousel-copy-status').text()).toContain('n\'a pas pu être copié')
    expect(byId(w, 'carrousel-copy-status').text()).toContain('/public/activite/carrousel/joutes-de-mai')
  })

  it('une compétition qui n\'est pas à ce personnage : le dit, sous un titre', async () => {
    serverWith([competition({ id: 9 })])
    const w = await mountPage(CarrouselCompetitionPage)

    expect(byId(w, 'carrousel-page-not-yours').text()).toContain('Artifice')
    expect(byId(w, 'carrousel-page-title').exists()).toBe(true)
    expect(byId(w, 'carrousel-presentation').exists()).toBe(false)
  })

  it('en panne : le message du serveur et « Réessayer », sous le titre', async () => {
    http.get.mockRejectedValueOnce(outage)
    const w = await mountPage(CarrouselCompetitionPage)

    expect(byId(w, 'carrousel-page-error').text()).toContain('Panne.')
    expect(byId(w, 'carrousel-page-title').exists()).toBe(true)
  })

  it('sans décor : la présentation le dit', async () => {
    serverWith([competition({ setting: null })])
    const w = await mountPage(CarrouselCompetitionPage)

    expect(byId(w, 'carrousel-setting-empty').exists()).toBe(true)
    expect(byId(w, 'carrousel-setting-text').exists()).toBe(false)
  })
})

describe('CarrouselPublicView — la page partagée', () => {
  const shown = (over = {}) => http.get.mockResolvedValue({ data: { success: true, competition: competition(over) } })

  it('se lit sans compte ni jeton : le nom de la compétition pour titre, Tenant, lieu, décor, mention « site non officiel »', async () => {
    auth.isLoggedIn = false
    shown()
    const w = await mountPage(CarrouselPublicView)

    expect(http.get).toHaveBeenCalledWith('anim/carrousel-competitions/joutes-de-mai')
    expect(byId(w, 'public-carrousel-title').text()).toBe('Joutes de mai')
    expect(byId(w, 'public-carrousel-status').text()).toBe('Ouverte')
    expect(w.find('header.relative').text()).toContain('Tenant : Artifice')
    expect(byId(w, 'public-carrousel-place').text()).toContain('Province : Artois')
    expect(byId(w, 'public-carrousel-setting-text').text()).toContain('Trois jours de fête.')
    expect(byId(w, 'public-carrousel-closed').exists()).toBe(false)
    expect(byId(w, 'public-footer').text()).toContain('Site non officiel')
  })

  it('en anglais : le titre reste le nom de la compétition, les libellés suivent la langue', async () => {
    shown()
    const w = await mountPage(CarrouselPublicView, { locale: 'en' })

    expect(byId(w, 'public-carrousel-title').text()).toBe('Joutes de mai')
    expect(w.find('header.relative').text()).toContain('Host: Artifice')
    expect(byId(w, 'public-carrousel-place').text()).toContain('Kingdom: Kingdom of France')
  })

  it('close et sans Tenant : la page reste lisible, dit qu\'elle est close, et ne nomme personne', async () => {
    shown({ status: 'closed', organizer: null, closed_at: '2026-12-12T11:00:00+00:00' })
    const w = await mountPage(CarrouselPublicView)

    expect(byId(w, 'public-carrousel-status').text()).toBe('Close')
    expect(byId(w, 'public-carrousel-closed').text()).toBe('Cette compétition est close.')
    expect(w.find('header.relative').text()).toContain('Tenant : son compte n\'existe plus')
    expect(w.text()).not.toContain('Artifice')
    expect(byId(w, 'public-carrousel-setting-text').exists()).toBe(true)
  })

  it('un lieu arrêté au royaume : une seule ligne', async () => {
    shown({ place: { kingdom: { id: 1, name: 'Kingdom of France' }, province: null, city: null } })
    const w = await mountPage(CarrouselPublicView)

    expect(byId(w, 'public-carrousel-place').findAll('span.block').filter(s => s.text().includes(' : '))).toHaveLength(1)
  })

  it('le décor est un texte brut : une balise est montrée, jamais interprétée', async () => {
    shown({ setting: '<img src=x onerror=alert(1)>' })
    const w = await mountPage(CarrouselPublicView)

    expect(byId(w, 'public-carrousel-setting-text').text()).toBe('<img src=x onerror=alert(1)>')
    expect(byId(w, 'public-carrousel-setting-text').find('img').exists()).toBe(false)
  })

  it('adresse inconnue : « introuvable », sans « Réessayer »', async () => {
    http.get.mockRejectedValue({ response: { status: 404, data: {} } })
    const w = await mountPage(CarrouselPublicView)

    expect(byId(w, 'public-carrousel-notfound').text()).toContain('Cette compétition n\'existe pas.')
    expect(byId(w, 'public-carrousel-error').exists()).toBe(false)
    expect(byId(w, 'public-carrousel-notfound-title').exists()).toBe(true)
  })

  it('en panne : le message du serveur et « Réessayer », qui relit', async () => {
    http.get.mockRejectedValueOnce(outage)
    const w = await mountPage(CarrouselPublicView)

    expect(byId(w, 'public-carrousel-error').text()).toContain('Panne.')

    shown()
    await byId(w, 'chest-retry').trigger('click')
    await flushPromises()
    expect(byId(w, 'public-carrousel-title').exists()).toBe(true)
  })
})
