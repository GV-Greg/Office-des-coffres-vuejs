import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { createI18n } from 'vue-i18n'
import { createTestRouter } from '../helpers/testRouter'
import HomeView from '../../src/views/HomeView.vue'

vi.mock('../../src/data/whatsNew.json', () => ({
  default: [
    { id: 'old-public', date: '2026-08-01', scope: 'public', type: 'feature', fr: 'Ancienne annonce publique', en: 'Old public announcement' },
    { id: 'new-public', date: '2026-08-05', scope: 'public', type: 'feature', fr: 'Nouvelle annonce publique', en: 'New public announcement' },
    { id: 'members-only', date: '2026-08-05', scope: 'private', type: 'feature', fr: 'Annonce réservée aux membres', en: 'Members-only announcement' },
    { id: 'a-fix', date: '2026-08-06', scope: 'public', type: 'fix', fr: 'Correction du bug X', en: 'Fixed bug X' },
    { id: 'an-improvement', date: '2026-08-07', scope: 'public', type: 'improvement', fr: 'Le bilan se lit mieux', en: 'The report reads better' },
    { id: 'private-improvement', date: '2026-08-04', scope: 'private', type: 'improvement', fr: 'Amélioration réservée aux membres', en: 'Members-only improvement' },
  ]
}))

const i18n = createI18n({
  legacy: false,
  locale: 'fr',
  messages: {
    fr: {
      Common: { SiteName: 'Office des coffres' },
      Home: {
        WelcomeMessage: "L'{brand} vous souhaite la bienvenue !",
        News: "Chroniques de l'Office",
        NewsMembers: 'Avec compte',
        NewsWithoutAccount: 'Sans compte',
        RegistryTitle: 'Registre des réparations et des améliorations',
        TagFix: 'Réparation',
        TagImprovement: 'Amélioration',
        LoginButton: 'Se connecter'
      }
    }
  }
})

function mountHome(initialState = {}) {
  const router = createTestRouter('/app/')

  return mount(HomeView, {
    global: {
      plugins: [createTestingPinia({ createSpy: vi.fn, initialState }), i18n, router],
      stubs: { NavMenu: true, AnnouncementBanner: true }
    }
  })
}

describe('HomeView', () => {
  it('renders properly', () => {
    const wrapper = mountHome()
    expect(wrapper.exists()).toBe(true)
    expect(wrapper.text()).toContain('Office des coffres')
  })

  it('le titre de bienvenue est le seul h1, et garde son allure (normal, ardoise, 3xl)', () => {
    const wrapper = mountHome()
    const titles = wrapper.findAll('h1')
    expect(titles).toHaveLength(1)
    expect(titles[0].text()).toContain('vous souhaite la bienvenue')
    expect(titles[0].classes()).toEqual(expect.arrayContaining(['bg-none', 'text-3xl', 'laptop:text-3xl', 'text-slate-800']))
    expect(wrapper.find('h2').exists()).toBe(false)
  })

  it('les deux intertitres sont en gras et dans une teinte foncée (contraste)', () => {
    const wrapper = mountHome({ auth: { token: 'faketoken', user: { characters: [] } } })
    expect(wrapper.find('#home-news-title').classes()).toEqual(expect.arrayContaining(['uppercase', 'font-bold', 'text-orange-700']))
    expect(wrapper.find('#home-fixes-title').classes()).toEqual(expect.arrayContaining(['uppercase', 'font-bold', 'text-slate-600']))
  })

  it('affiche uniquement les nouveautés publiques quand déconnecté', () => {
    const wrapper = mountHome()
    expect(wrapper.text()).toContain('Nouvelle annonce publique')
    expect(wrapper.text()).toContain('Ancienne annonce publique')
    expect(wrapper.text()).not.toContain('Annonce réservée aux membres')
  })

  it('affiche aussi les nouveautés privées une fois connecté', () => {
    const wrapper = mountHome({ auth: { token: 'faketoken', user: { characters: [] } } })
    expect(wrapper.text()).toContain('Annonce réservée aux membres')
    expect(wrapper.text()).toContain('Avec compte')
  })

  it('chaque annonce porte son badge : « Sans compte » si elle est visible par tous, « Avec compte » si elle demande un compte', () => {
    const wrapper = mountHome({ auth: { token: 'faketoken', user: { characters: [] } } })
    const badgeOf = (text) => wrapper.findAll('li').find(li => li.text().includes(text))
    const news = (text) => badgeOf(text).find('[data-testid="news-badge-account"], [data-testid="news-badge-no-account"]')
    expect(news('Nouvelle annonce publique').attributes('data-testid')).toBe('news-badge-no-account')
    expect(news('Nouvelle annonce publique').text()).toBe('Sans compte')
    expect(news('Annonce réservée aux membres').attributes('data-testid')).toBe('news-badge-account')
    expect(news('Annonce réservée aux membres').text()).toBe('Avec compte')
    // le registre : même vocabulaire, une pastille par entrée
    const reg = (text) => badgeOf(text).find('[data-testid="registry-badge-account"], [data-testid="registry-badge-no-account"]')
    expect(reg('Correction du bug X').text()).toBe('Sans compte')
    expect(reg('Le bilan se lit mieux').text()).toBe('Sans compte')
    expect(reg('Amélioration réservée aux membres').text()).toBe('Avec compte')
  })

  it('les quatre badges ont la même écriture : majuscules, semi-gras, interlettrage léger', () => {
    const wrapper = mountHome({ auth: { token: 'faketoken', user: { characters: [] } } })
    const badges = wrapper.findAll('[data-testid="registry-tag"], [data-testid$="badge-account"], [data-testid$="badge-no-account"]')
    expect(badges.length).toBeGreaterThan(4)
    for (const badge of badges) {
      expect(badge.classes(), badge.text()).toEqual(expect.arrayContaining(['uppercase', 'font-semibold', 'tracking-wide', 'text-[0.65rem]']))
    }
  })

  it('« Avec compte » et « Sans compte » ont la même couleur dans les chroniques et dans le registre : vert et orange', () => {
    const wrapper = mountHome({ auth: { token: 'faketoken', user: { characters: [] } } })
    for (const id of ['news-badge-account', 'registry-badge-account']) {
      expect(wrapper.find(`[data-testid="${id}"]`).classes(), id).toContain('bg-green-700')
      expect(wrapper.find(`[data-testid="${id}"]`).classes(), id).toContain('text-white')
    }
    for (const id of ['news-badge-no-account', 'registry-badge-no-account']) {
      expect(wrapper.find(`[data-testid="${id}"]`).classes(), id).toContain('bg-orange-700')
      expect(wrapper.find(`[data-testid="${id}"]`).classes(), id).toContain('text-white')
    }
  })

  it('sans compte : tous les badges visibles disent « Sans compte », jamais « Avec compte »', () => {
    const wrapper = mountHome()
    expect(wrapper.findAll('[data-testid$="badge-no-account"]').length).toBeGreaterThan(0)
    expect(wrapper.findAll('[data-testid$="badge-account"]')).toHaveLength(0)
    expect(wrapper.text()).not.toContain('Avec compte')
  })

  it('trie les nouveautés de la plus récente à la plus ancienne', () => {
    const wrapper = mountHome({ auth: { token: 'faketoken', user: { characters: [] } } })
    const items = wrapper.findAll('li').map(li => li.text())
    const recentIndex = items.findIndex(t => t.includes('Nouvelle annonce publique'))
    const oldIndex = items.findIndex(t => t.includes('Ancienne annonce publique'))
    expect(recentIndex).toBeLessThan(oldIndex)
  })

  it('le registre porte réparations ET améliorations dans une liste unique, du plus récent au plus ancien, chacune avec son badge', () => {
    const wrapper = mountHome()
    expect(wrapper.find('#home-fixes-title').text()).toBe('Registre des réparations et des améliorations')
    const rows = wrapper.findAll('li').filter(r => /^registry-(fix|improvement)$/.test(r.attributes('data-testid') ?? ''))
    expect(rows.map(r => r.attributes('data-testid'))).toEqual(['registry-improvement', 'registry-fix'])
    expect(rows[0].find('[data-testid="registry-tag"]').text()).toBe('Amélioration')
    expect(rows[1].find('[data-testid="registry-tag"]').text()).toBe('Réparation')
    expect(rows[0].text()).toContain('Le bilan se lit mieux')
    expect(rows[1].text()).toContain('Correction du bug X')
  })

  it('la pastille reprend la couleur du badge de son type, en plus foncé : bleu (réparation), violet (amélioration), avec ou sans compte', () => {
    const wrapper = mountHome({ auth: { token: 'faketoken', user: { characters: [] } } })
    const dots = wrapper.findAll('[data-testid^="registry-dot-"]')
    const byText = text => dots.find(d => d.element.closest('li').textContent.includes(text))
    expect(byText('Le bilan se lit mieux').classes()).toContain('odc--violet')
    expect(byText('Correction du bug X').classes()).toContain('odc--blue')
    // une entrée qui demande un compte suit son type, pas son accès
    expect(byText('Amélioration réservée aux membres').classes()).toContain('odc--violet')
    expect(byText('Amélioration réservée aux membres').classes()).not.toContain('odc--teal')
    // les badges : bleu (réparation), violet (amélioration) ; le vert est réservé à « Avec compte », l'orange à « Sans compte »
    const tags = wrapper.findAll('[data-testid="registry-tag"]')
    expect(tags.find(t => t.text() === 'Réparation').classes()).toContain('bg-blue-600')
    expect(tags.find(t => t.text() === 'Amélioration').classes()).toContain('bg-violet-600')
    // fond foncé, texte blanc
    for (const tag of tags) expect(tag.classes()).toContain('text-white')
  })

  it("une amélioration réservée aux membres n'apparaît qu'une fois connecté, avec le badge « Avec compte »", () => {
    expect(mountHome().text()).not.toContain('Amélioration réservée aux membres')
    const wrapper = mountHome({ auth: { token: 'faketoken', user: { characters: [] } } })
    const row = wrapper.findAll('[data-testid="registry-improvement"]').find(r => r.text().includes('Amélioration réservée aux membres'))
    expect(row).toBeTruthy()
    expect(row.text()).toContain('Avec compte')
  })

  it("n'affiche pas les améliorations dans la Chronique", () => {
    expect(mountHome().find('.news').text()).not.toContain('Le bilan se lit mieux')
  })

  it("n'affiche pas les correctifs dans la Chronique", () => {
    const wrapper = mountHome()
    const chronicle = wrapper.find('.news')
    expect(chronicle.text()).not.toContain('Correction du bug X')
  })

  it('affiche le bouton de connexion quand déconnecté', () => {
    const wrapper = mountHome()
    expect(wrapper.text()).toContain('Se connecter')
  })

  it('masque le bouton de connexion une fois connecté', () => {
    const wrapper = mountHome({ auth: { token: 'faketoken', user: { characters: [] } } })
    expect(wrapper.text()).not.toContain('Se connecter')
  })

  it('affiche les correctifs dans une section « Registre des réparations et des améliorations » séparée', () => {
    const wrapper = mountHome()
    expect(wrapper.text()).toContain('Registre des réparations et des améliorations')
    const fixes = wrapper.find('.fixes')
    expect(fixes.exists()).toBe(true)
    expect(fixes.text()).toContain('Correction du bug X')
    expect(fixes.text()).not.toContain('Nouvelle annonce publique')
  })
})
