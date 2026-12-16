import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { readLocale } from '../helpers/readLocale.js'
import { http } from '../../src/api.js'
import { push } from 'notivue'
import CityCascadeSelect from '../../src/components/forms/CityCascadeSelect.vue'

// La résidence du personnage préremplit la cascade, quel que soit le niveau où elle s'arrête : la ville, elle, reste à choisir.

vi.mock('../../src/api.js', () => ({
  http: { get: vi.fn().mockResolvedValue({ data: { kingdoms: [
    { id: 1, kingdom_name: 'Bretagne', provinces: [{ id: 10, province_name: 'Finistère', cities: [{ id: 100, city_name: 'Brest' }, { id: 101, city_name: 'Quimper' }] }] },
    { id: 2, kingdom_name: 'Provence', provinces: [{ id: 20, province_name: 'Var', cities: [{ id: 200, city_name: 'Toulon' }] }] },
  ] } }) },
}))
vi.mock('notivue', () => ({ push: { error: vi.fn() } }))

const fr = readLocale('fr')
const en = readLocale('en')

async function mountCascade(props) {
  const w = mount(CityCascadeSelect, { props, global: { plugins: [createI18n({ legacy: false, locale: 'fr', messages: { fr, en } })] } })
  await flushPromises()
  return w
}

describe('CityCascadeSelect — résidence proposée', () => {
  it('mode ville : royaume et province repris de la résidence, ville vide', async () => {
    const w = await mountCascade({ initialCityId: 100 })
    const selects = w.findAll('select')

    expect(selects[0].element.value).toBe('1')
    expect(selects[1].element.value).toBe('10')
    expect(selects[2].element.value).toBe('')
  })

  it('mode royaume : le royaume de la résidence est choisi et annoncé', async () => {
    const w = await mountCascade({ initialCityId: 200, stopAt: 'kingdom' })

    expect(w.find('select').element.value).toBe('2')
    expect(w.emitted('update:modelValue')[0][0]).toBe(2)
  })
})

describe('CityCascadeSelect — panne de la carte', () => {
  it('avec une couleur de module : le coffre le dit et « Réessayer » ramène les listes', async () => {
    http.get.mockRejectedValueOnce(new Error('panne'))
    const w = await mountCascade({ accent: 'slate' })
    expect(w.find('[data-testid="chest-error"]').text()).toBe(fr.AddCharacter.MapError)
    expect(w.find('select').exists()).toBe(false)
    expect(push.error).not.toHaveBeenCalled()

    await w.find('[data-testid="chest-retry"]').trigger('click')
    await flushPromises()
    expect(w.findAll('select')).toHaveLength(3)
  })
})
