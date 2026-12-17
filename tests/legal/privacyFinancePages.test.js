import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import PrivacyPolicyView from '../../src/views/legal/PrivacyPolicyView.vue'
import DataPageView from '../../src/views/legal/DataPageView.vue'
import { createTestRouter } from '../helpers/testRouter'
import { readLocale } from '../helpers/readLocale.js'

// Le Registre financier dans les deux pages légales, montées avec les VRAIS textes (français et anglais) : la place des blocs à l'écran.
vi.mock('../../src/api.js', () => ({ http: { post: vi.fn(), get: vi.fn() } }))

const RouterLinkStub = {
  props: ['to'],
  template: '<a :href="typeof to === \'string\' ? to : JSON.stringify(to)"><slot /></a>',
}

function mountPage(component, path, lang) {
  const i18n = createI18n({ legacy: false, locale: lang, messages: { [lang]: readLocale(lang) } })
  return mount(component, { global: { plugins: [createPinia(), i18n, createTestRouter(path)], stubs: { RouterLink: RouterLinkStub } } })
}

const squash = s => s.replace(/\s+/g, ' ').trim()

describe.each(['fr', 'en'])('Politique de confidentialité (%s) — place du Registre financier', (lang) => {
  const { Privacy } = readLocale(lang).Legal
  const mountPolicy = () => mountPage(PrivacyPolicyView, '/legal/privacy', lang)

  it('§3 : l’introduction et la liste suivent immédiatement le bloc des naissances', () => {
    const wrapper = mountPolicy()
    const births = wrapper.find('[data-testid="privacy-births"]')
    const finance = wrapper.find('[data-testid="privacy-finance"]')
    expect(births.exists()).toBe(true)
    expect(finance.exists()).toBe(true)

    const intro = births.element.nextElementSibling
    expect(squash(intro.textContent)).toBe(squash(Privacy.Section3.FinanceIntro))
    expect(intro.nextElementSibling).toBe(finance.element)
    expect(finance.findAll('li')).toHaveLength(5)
    // Témoin : le bloc des naissances n’a pas pris les lignes du Registre financier.
    expect(births.findAll('li')).toHaveLength(4)
  })

  it('§3 : chaque ligne affiche son libellé puis son texte', () => {
    const lines = mountPolicy().findAll('[data-testid="privacy-finance"] li').map(li => squash(li.text()))
    expect(lines).toEqual(Privacy.Section3.FinanceFields.map(f => squash(`${f.Label} — ${f.Text}`)))
  })

  it('§5 et §6 : le paragraphe du Registre financier suit celui des naissances', () => {
    const items = mountPolicy().findAll('li').map(li => squash(li.text()))
    const at = text => items.indexOf(squash(text))

    expect(at(Privacy.Section5.Births)).toBeGreaterThan(-1)
    expect(at(Privacy.Section5.Finance)).toBe(at(Privacy.Section5.Births) + 1)

    expect(at(Privacy.Section6.BirthsHolders)).toBeGreaterThan(-1)
    expect(at(Privacy.Section6.FinanceHolders)).toBe(at(Privacy.Section6.BirthsHolders) + 1)
  })

  it('la ligne du Registre financier figure dans le tableau du §4, après celle des naissances', () => {
    const rows = mountPolicy().findAll('table tbody tr')
    const at = (index) => squash(rows[index].find('td').text())
    expect(rows).toHaveLength(Privacy.Section4.Rows.length)
    expect(at(11)).toBe(squash(Privacy.Section4.Rows[11].Data))
    expect(at(10)).toBe(squash(Privacy.Section4.Rows[10].Data))
    expect(at(11)).not.toBe(at(10))
  })

  it('les liens « une ligne par outil » mènent aux deux sections financières, dans l’ordre', () => {
    const hashes = mountPolicy().findAll('[data-testid="privacy-tools-links"] a').map(a => JSON.parse(a.attributes('href')).hash)
    const at = hashes.indexOf('#registre-des-naissances')
    expect(at).toBeGreaterThan(-1)
    expect(hashes[at + 1]).toBe('#bilan-financier')
    expect(hashes[at + 2]).toBe('#registre-financier')
  })
})

describe.each(['fr', 'en'])('Vos données, outil par outil (%s) — Bilan financier et Registre financier', (lang) => {
  const { Data } = readLocale(lang).Legal
  const mountData = () => mountPage(DataPageView, '/legal/data', lang)

  it('deux sections de plus, juste après celles des naissances, dans la page et au sommaire', () => {
    const wrapper = mountData()
    const ids = wrapper.findAll('section[id]').map(s => s.attributes('id'))
    const at = ids.indexOf('registre-des-naissances')
    expect(at).toBeGreaterThan(-1)
    expect(ids[at + 1]).toBe('bilan-financier')
    expect(ids[at + 2]).toBe('registre-financier')

    const toc = wrapper.findAll('[data-testid="data-toc"] a').map(a => a.attributes('href'))
    expect(toc.indexOf('#bilan-financier')).toBe(toc.indexOf('#registre-des-naissances') + 1)
    expect(toc.indexOf('#registre-financier')).toBe(toc.indexOf('#registre-des-naissances') + 2)
  })

  it('badges : « sans compte » pour le Bilan financier, « poste » pour le Registre financier', () => {
    const wrapper = mountData()
    const badge = id => wrapper.find(`section#${id} [data-testid="access-badge"]`).text()
    expect(badge('bilan-financier')).toBe(Data.Badges.none)
    expect(badge('registre-financier')).toBe(Data.Badges.office)
    // Témoin : les naissances portent les mêmes badges, deux à deux.
    expect(badge('livre-des-naissances')).toBe(Data.Badges.none)
    expect(badge('registre-des-naissances')).toBe(Data.Badges.office)
  })

  it('le Registre financier renvoie à la politique ; le Bilan financier non', () => {
    const wrapper = mountData()
    const link = id => wrapper.find(`section#${id} [data-testid="see-policy"]`)
    expect(link('registre-financier').exists()).toBe(true)
    expect(link('registre-financier').find('a').attributes('href')).toBe(JSON.stringify({ name: 'legal-privacy' }))
    expect(link('bilan-financier').exists()).toBe(false)
    // Témoin : le Registre des naissances renvoie, le Livre des naissances non.
    expect(link('registre-des-naissances').exists()).toBe(true)
    expect(link('livre-des-naissances').exists()).toBe(false)
  })

  it('chaque section affiche son titre et ses réponses', () => {
    const wrapper = mountData()
    expect(wrapper.find('section#bilan-financier h3').text()).toBe(Data.FinanceReport.Title)
    expect(wrapper.find('section#registre-financier h3').text()).toBe(Data.FinanceRegister.Title)
    expect(wrapper.findAll('section#bilan-financier dd')).toHaveLength(['Purpose', 'Input', 'Stored'].length)
    expect(wrapper.find('section#registre-financier').text()).toContain(squash(Data.FinanceRegister.Stored))
    expect(wrapper.find('section#bilan-financier').text()).toContain(squash(Data.FinanceReport.Stored))
  })
})
