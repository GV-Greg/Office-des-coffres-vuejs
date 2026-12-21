import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { readLocale } from '../helpers/readLocale.js'
import CarrouselCompetitionForm from '../../src/components/anim/CarrouselCompetitionForm.vue'
import CarrouselPlaceField from '../../src/components/anim/CarrouselPlaceField.vue'
import CarrouselHero from '../../src/components/anim/CarrouselHero.vue'
import SlugField from '../../src/components/anim/SlugField.vue'
import { ANIM_COMPONENTS } from '../../src/components/anim/animHeroes.js'
import { placeLines } from '../../src/modules/carrouselPlace.js'
import { http } from '../../src/api.js'

// Le formulaire d'une compétition du Carrousel, son champ de lieu à trois niveaux et l'adresse. Aucune règle côté site : le bouton attend
// un formulaire rempli, le serveur juge le reste.

vi.mock('../../src/api.js', () => ({ http: { get: vi.fn() } }))
vi.mock('../../src/stores/authStore', () => ({ useAuthStore: () => ({ getToken: 'jeton' }) }))

const messages = { fr: readLocale('fr'), en: readLocale('en') }
const map = {
  kingdoms: [
    { id: 1, kingdom_name: 'Kingdom of France', provinces: [
      { id: 2, province_name: 'Artois', cities: [{ id: 3, city_name: 'Arras' }, { id: 5, city_name: 'Béthune' }] },
      { id: 6, province_name: 'Berry', cities: [{ id: 7, city_name: 'Bourges' }] },
    ] },
    { id: 8, kingdom_name: 'Saint Empire Romain Germanique', provinces: [] },
  ],
}
const slugAnswer = (over = {}) => ({ data: { proposal: 'joutes-de-mai', slug: 'joutes-de-mai', valid: true, taken: false, min: 3, max: 20, ...over } })
const server = (slug = slugAnswer()) => http.get.mockImplementation(async url => (url === 'map' ? { data: map } : slug))

const mountWith = async (component, props, locale = 'fr') => {
  const w = mount(component, { props, global: { plugins: [createI18n({ legacy: false, locale, messages })], stubs: { 'v-icon': true } } })
  await flushPromises()
  return w
}
const byId = (w, id) => w.find(`[data-testid="${id}"]`)

beforeEach(() => {
  vi.clearAllMocks()
  server()
})

describe('CarrouselPlaceField — le lieu à trois niveaux', () => {
  const field = (props = {}) => mountWith(CarrouselPlaceField, { modelValue: { kingdom_id: null, province_id: null, city_id: null }, ...props })
  const last = w => w.emitted('update:modelValue').at(-1)[0]

  it('à la création, propose les trois niveaux d\'après la ville du personnage', async () => {
    const w = await field({ initialCityId: 5 })

    expect(http.get).toHaveBeenCalledWith('map')
    expect(last(w)).toEqual({ kingdom_id: 1, province_id: 2, city_id: 5 })
  })

  it('le Tenant peut s\'arrêter à la province, ou au royaume : les niveaux du dessous sont vidés', async () => {
    const w = await field({ modelValue: { kingdom_id: 1, province_id: 2, city_id: 3 } })

    await byId(w, 'carrousel-place-city').setValue('')
    expect(last(w)).toEqual({ kingdom_id: 1, province_id: 2, city_id: null })

    await byId(w, 'carrousel-place-province').setValue('')
    expect(last(w)).toEqual({ kingdom_id: 1, province_id: null, city_id: null })
  })

  it('changer de royaume vide la province et la ville ; changer de province vide la ville', async () => {
    const w = await field({ modelValue: { kingdom_id: 1, province_id: 2, city_id: 3 } })

    await byId(w, 'carrousel-place-province').setValue('6')
    expect(last(w)).toEqual({ kingdom_id: 1, province_id: 6, city_id: null })

    await byId(w, 'carrousel-place-kingdom').setValue('8')
    expect(last(w)).toEqual({ kingdom_id: 8, province_id: null, city_id: null })
  })

  it('une valeur déjà là (modification) n\'est pas remplacée par la ville du personnage', async () => {
    const w = await field({ modelValue: { kingdom_id: 1, province_id: 6, city_id: null }, initialCityId: 3 })

    expect(w.emitted('update:modelValue')).toBeUndefined()
    expect(byId(w, 'carrousel-place-province').element.value).toBe('6')
    expect(byId(w, 'carrousel-place-city').findAll('option').map(o => o.text())).toEqual(['Toute la province', 'Bourges'])
  })

  it('sans royaume, la province et la ville sont inactives ; le royaume est traduit dans la langue de la page', async () => {
    const w = await mountWith(CarrouselPlaceField, { modelValue: { kingdom_id: null, province_id: null, city_id: null } }, 'en')

    expect(byId(w, 'carrousel-place-province').attributes('disabled')).toBeDefined()
    expect(byId(w, 'carrousel-place-city').attributes('disabled')).toBeDefined()
    expect(byId(w, 'carrousel-place-kingdom').text()).toContain('Kingdom of France')
    expect(w.findAll('label').map(l => l.text().replace(' *', ''))).toEqual(['Kingdom', 'Province', 'City'])
  })

  it('carte en panne : le dit, et « Réessayer » la relit', async () => {
    http.get.mockRejectedValueOnce(new Error('réseau'))
    const w = await field()

    expect(byId(w, 'carrousel-place-error').attributes('role')).toBe('alert')
    await byId(w, 'carrousel-place-retry').trigger('click')
    await flushPromises()
    expect(byId(w, 'carrousel-place-row').exists()).toBe(true)
  })
})

describe('CarrouselCompetitionForm — ouvrir et modifier', () => {
  const form = (props = {}) => mountWith(CarrouselCompetitionForm, { slugDelay: 0, ...props })

  it('création : le bouton attend un nom, une adresse libre et un royaume ; l\'envoi porte la saisie', async () => {
    const w = await form({ residenceCityId: 3 })
    expect(byId(w, 'carrousel-form-submit').attributes('disabled')).toBeDefined()

    await byId(w, 'carrousel-name').setValue('Joutes de mai')
    await flushPromises()
    await byId(w, 'carrousel-setting').setValue('Au pied des remparts.')
    expect(http.get).toHaveBeenCalledWith('anim/carrousel-slug', { params: { name: 'Joutes de mai' }, headers: { Authorization: 'Bearer jeton' } })
    expect(byId(w, 'carrousel-form-submit').attributes('disabled')).toBeUndefined()

    await byId(w, 'carrousel-form').trigger('submit')

    expect(w.emitted('confirm')[0][0]).toEqual({ name: 'Joutes de mai', slug: 'joutes-de-mai', kingdom_id: 1, province_id: 2, city_id: 3, setting: 'Au pied des remparts.' })
  })

  it('une adresse déjà prise garde le bouton inactif, et le champ le dit', async () => {
    server(slugAnswer({ taken: true }))
    const w = await form({ residenceCityId: 3 })

    await byId(w, 'carrousel-name').setValue('Joutes de mai')
    await flushPromises()

    expect(byId(w, 'carrousel-status').text()).toContain('déjà prise')
    expect(byId(w, 'carrousel-form-submit').attributes('disabled')).toBeDefined()
    await byId(w, 'carrousel-form').trigger('submit')
    expect(w.emitted('confirm')).toBeUndefined()
  })

  it('modification : pas de champ d\'adresse, la compétition préremplit, « Annuler » est rouge, l\'envoi ne porte pas d\'adresse', async () => {
    const competition = { id: 4, slug: 'joutes', name: 'Joutes', setting: 'Avant.', place: { kingdom: { id: 1, name: 'Kingdom of France' }, province: { id: 6, name: 'Berry' }, city: null } }
    const w = await form({ competition, residenceCityId: 3 })

    expect(byId(w, 'carrousel-input').exists()).toBe(false)
    expect(byId(w, 'carrousel-name').element.value).toBe('Joutes')
    expect(byId(w, 'carrousel-setting').element.value).toBe('Avant.')
    expect(byId(w, 'carrousel-form-cancel').classes()).toContain('odc--red')

    await byId(w, 'carrousel-setting').setValue('')
    await byId(w, 'carrousel-form').trigger('submit')
    expect(w.emitted('confirm')[0][0]).toEqual({ name: 'Joutes', kingdom_id: 1, province_id: 6, city_id: null, setting: '' })

    await byId(w, 'carrousel-form-cancel').trigger('click')
    expect(w.emitted('cancel')).toHaveLength(1)
  })

  it('les refus du serveur s\'affichent sous leur champ, annoncés', async () => {
    const w = await form({ errors: { name: 'Nom trop court.', slug: 'Adresse prise.', place: 'Lieu incohérent.', setting: 'Décor trop long.' } })

    for (const [id, text] of [['carrousel-name-error', 'Nom trop court.'], ['carrousel-slug-error', 'Adresse prise.'], ['carrousel-place-error', 'Lieu incohérent.'], ['carrousel-setting-error', 'Décor trop long.']]) {
      expect(byId(w, id).text()).toBe(text)
      expect(byId(w, id).attributes('role')).toBe('alert')
    }
  })

  it('le décor est borné à 2 000 caractères et son compteur suit la saisie ; chaque champ a son libellé', async () => {
    const w = await form()

    expect(byId(w, 'carrousel-setting').attributes('maxlength')).toBe('2000')
    await byId(w, 'carrousel-setting').setValue('abc')
    expect(byId(w, 'carrousel-setting-count').text()).toBe('3 / 2000')
    for (const id of ['carrousel-name', 'carrousel-setting', 'carrousel-slug', 'carrousel-place-kingdom']) {
      expect(w.find(`label[for="${id}"]`).exists(), id).toBe(true)
    }
  })

  it('le texte d\'aide ne promet pas « une seule à la fois »', () => {
    for (const lang of ['fr', 'en']) {
      expect(JSON.stringify(messages[lang].Carrousel)).not.toMatch(/une (seule )?à la fois|one at a time/i)
    }
  })
})

describe('SlugField — l\'adresse du Carrousel', () => {
  it('interroge la route du Carrousel, avec le jeton, et lit les textes communs de l\'adresse', async () => {
    const w = await mountWith(SlugField, { name: '', modelValue: '', delay: 0, activityType: 'carrousel' })

    await w.setProps({ name: 'Joutes de mai' })
    await flushPromises()

    expect(http.get).toHaveBeenCalledWith('anim/carrousel-slug', { params: { name: 'Joutes de mai' }, headers: { Authorization: 'Bearer jeton' } })
    expect(w.emitted('update:modelValue').at(-1)).toEqual(['joutes-de-mai'])
    expect(w.find('label').text()).toContain('Adresse de l\'activité')
  })
})

describe('L\'encadré du Carrousel et le lieu', () => {
  it('l\'encadré porte le trophée, un titre h1 et la pastille d\'état ; il est déclaré parmi les encadrés d\'Animation', async () => {
    const w = await mountWith(CarrouselHero, { title: 'Joutes', statusLabel: 'Ouverte', closedNotice: 'Close.' })

    expect(w.find('h1').text()).toBe('Joutes')
    expect(byId(w, 'carrousel-status').text()).toBe('Ouverte')
    expect(byId(w, 'carrousel-closed').attributes('role')).toBe('note')
    expect(byId(w, 'carrousel-hero-visual').find('v-icon-stub').attributes('name')).toBe('gi-trophy')
    // Le trophée est dans une case, comme les visuels de Décode et de la Grille : sombre, à bord sarcelle, icône sarcelle clair.
    expect(byId(w, 'carrousel-hero-visual').classes()).toEqual(expect.arrayContaining(['bg-slate-800', 'border-teal-600', 'text-teal-300']))
    expect(ANIM_COMPONENTS.carrousel.hero).toBe(CarrouselHero)
  })

  it('placeLines : du royaume à la ville, les niveaux non retenus sans ligne, le royaume traduit', () => {
    const place = { kingdom: { id: 1, name: 'Kingdom of France' }, province: { id: 2, name: 'Artois' }, city: null }

    expect(placeLines(place, 'fr')).toEqual([{ level: 'Kingdom', name: 'Royaume de France' }, { level: 'Province', name: 'Artois' }])
    expect(placeLines(place, 'en')[0]).toEqual({ level: 'Kingdom', name: 'Kingdom of France' })
    expect(placeLines(null, 'fr')).toEqual([])
  })
})
