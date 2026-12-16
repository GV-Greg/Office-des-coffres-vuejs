import { describe, it, expect } from 'vitest'
import { mount, RouterLinkStub } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { ref } from 'vue'
import { readLocale } from '../helpers/readLocale.js'
import router from '../../src/router'
import SecurityHomeView from '../../src/views/modules/security/SecurityHomeView.vue'

// La page principale de la Sécurité (Greg, 15/12/2026) : textes validés, dans les deux langues, et l'adresse du module.
const messages = { fr: readLocale('fr'), en: readLocale('en') }
const mountHome = ({ locale = 'fr', customs = true, table = true, ready = true } = {}) => mount(SecurityHomeView, {
  global: {
    plugins: [createI18n({ legacy: false, locale, messages })],
    provide: { securityCanOpenCustoms: ref(customs), securityCanOpenTable: ref(table), securityAccessReady: ref(ready) },
    stubs: { RouterLink: RouterLinkStub, 'v-icon': true },
  },
})

describe('Page principale de la Sécurité', () => {
  it.each([
    ['fr', 'La Salle des gardes', 'le scribe prépare votre rapport.', ['Relevé de guet', 'Registre de douane', 'Table des douanes']],
    ['en', 'The Guardroom', 'the scribe prepares your report.', ['Watch Report', 'Customs Register', 'Customs Table']],
  ])('%s : titre, case du guet et noms des pages', (locale, title, guet, names) => {
    const w = mountHome({ locale })
    expect(w.find('h1').text()).toBe(title)
    expect(w.find('[data-testid="card-guet"]').text()).toContain(guet)
    expect(w.findAll('article h3').map(h => h.text())).toEqual(names)
    expect(w.findAllComponents(RouterLinkStub).map(l => l.props('to').name)).toEqual(['security-guet', 'security-customs', 'security-customs-table'])
  })

  it('droits inconnus : le titre reste, une porte attend', () => {
    const w = mountHome({ ready: false })
    expect(w.find('h1').exists()).toBe(true)
    expect(w.find('[data-testid="card-guet"]').exists()).toBe(false)
    expect(w.find('[data-testid="chest-loader"]').exists()).toBe(true)
  })

  it('/app/secu ouvre cette page ; /app/secu/guet reste le Relevé de guet', () => {
    expect(router.resolve('/app/secu').name).toBe('security-home')
    expect(router.resolve('/app/secu/guet').name).toBe('security-guet')
  })
})
