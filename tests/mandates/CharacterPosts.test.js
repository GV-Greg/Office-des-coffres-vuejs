import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import CharacterPosts from '../../src/components/mandates/CharacterPosts.vue'
import { useAuthStore } from '../../src/stores/authStore'
import { customsVersion } from '../../src/use/customsRefresh'
import { http } from '../../src/api.js'
import { readLocale } from '../helpers/readLocale.js'

// La zone des postes du Profil attend d'un bloc : « aucun poste » ne s'affiche jamais avant la réponse du serveur.
vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }))

const fr = readLocale('fr')
const character = { id: 7, pseudo: 'Artifice', is_validated: true }
let wrapper
const mountZone = (props = {}) => {
  setActivePinia(createPinia())
  useAuthStore().$patch({ user: { characters: [character] }, token: 'jeton' })
  wrapper = mount(CharacterPosts, { props: { character, ...props }, global: { plugins: [createI18n({ legacy: false, locale: 'fr', messages: { fr } })], stubs: { 'v-icon': true } } })
  return wrapper
}
const find = (w, id) => w.find(`[data-testid="${id}"]`)

beforeEach(() => {
  vi.clearAllMocks()
  http.get.mockResolvedValue({ data: { success: true, officer: null, can_request: true, decider: null } })
})
afterEach(() => wrapper.unmount()) // `customsVersion` est partagé : une zone restée montée relirait aussi

describe('Profil — la zone des postes', () => {
  it('rien ne s\'affiche avant la liste des mandats ET le rôle de douanier', async () => {
    const w = mountZone({ loading: true })
    await flushPromises() // le rôle est connu, pas la liste
    expect(find(w, 'chest-loader').exists()).toBe(true)
    expect(w.text()).not.toContain(fr.Profil.Mandates.Empty)

    await w.setProps({ loading: false })
    await flushPromises()
    expect(find(w, 'chest-loader').exists()).toBe(false)
    expect(w.text()).toContain(fr.Profil.Mandates.Empty)
    expect(find(w, 'request-office').exists()).toBe(true)
  })

  it('liste en échec : elle est dite, avec « Réessayer », sans prétendre qu\'il n\'y a aucun poste', async () => {
    const w = mountZone({ error: fr.Profil.Mandates.LoadError })
    await flushPromises()

    expect(find(w, 'mandates-error').text()).toBe(fr.Profil.Mandates.LoadError)
    expect(w.text()).not.toContain(fr.Profil.Mandates.Empty)
    await find(w, 'chest-retry').trigger('click')
    expect(w.emitted('retry')).toHaveLength(1)
  })

  it('le rôle se lit une seule fois, puis après une demande, sans remettre le coffre', async () => {
    const w = mountZone()
    await flushPromises()
    expect(http.get).toHaveBeenCalledTimes(1)

    customsVersion.value++
    await w.vm.$nextTick()
    expect(find(w, 'chest-loader').exists()).toBe(false)
    await flushPromises()
    expect(http.get).toHaveBeenCalledTimes(2)
  })
})
