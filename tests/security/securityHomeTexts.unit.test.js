import { describe, it, expect } from 'vitest'
import { mount, RouterLinkStub } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { ref } from 'vue'
import { readLocale } from '../helpers/readLocale.js'
import SecurityHomeView from '../../src/views/modules/security/SecurityHomeView.vue'

/*
  Page principale de la Sécurité (Greg, 15/12/2026) : le titre, la phrase et le descriptif de chaque page, dans les deux langues. Les
  textes attendus sont recopiés ici, jamais lus dans les fichiers de textes du site.
*/
const messages = { fr: readLocale('fr'), en: readLocale('en') }
const mountHome = (locale, { customs = true, table = true } = {}) => mount(SecurityHomeView, {
  global: {
    plugins: [createI18n({ legacy: false, locale, messages })],
    provide: { securityCanOpenCustoms: ref(customs), securityCanOpenTable: ref(table), securityAccessReady: ref(true) },
    stubs: { RouterLink: RouterLinkStub, 'v-icon': true },
  },
})

const TEXTS = {
  fr: {
    title: 'La Salle des gardes',
    intro: "Voici les coffres que l'Office met à disposition pour le guet, la douane et la défense des villes.",
    guet: ['Relevé de guet', 'Collez ce que vous voyez en jeu : l\'Office dit qui est entré et sorti de la ville, et le scribe prépare votre rapport.'],
    customs: ['Registre de douane', 'Feuilletez les bilans de défense de vos villes, jour par jour, avec les listes rouge et verte de la province.'],
    table: ['Table des douanes', 'Voyez d\'un coup d\'œil le dernier bilan de chaque ville de la province que vous pouvez lire.'],
  },
  en: {
    title: 'The Guardroom',
    intro: 'These are the chests the Office holds for the watch, the customs and the defence of the towns.',
    guet: ['Watch Report', 'Paste what you see in the game: the Office tells who entered and left the town, and the scribe prepares your report.'],
    customs: ['Customs Register', "Browse the defence reports of your towns, day by day, with the province's red and green lists."],
    table: ['Customs Table', 'See at a glance the latest report of each town of the province that you can read.'],
  },
}

describe.each(['fr', 'en'])('page principale de la Sécurité — %s', (lang) => {
  const expected = TEXTS[lang]

  it('le titre et la phrase', () => {
    const w = mountHome(lang)
    expect(w.find('[data-testid="security-home-title"]').text()).toBe(expected.title)
    expect(w.find('[data-testid="security-home-intro"]').text()).toBe(expected.intro)
  })

  it.each(['guet', 'customs', 'table'])('la carte « %s » : son nom et son descriptif', (key) => {
    const card = mountHome(lang).find(`[data-testid="card-${key}"]`)
    expect(card.exists()).toBe(true)
    expect(card.find('h3').text()).toBe(expected[key][0])
    expect(card.find('p').text()).toBe(expected[key][1])
  })

  it('une page fermée au personnage n\'est pas annoncée (témoin : la carte du guet reste)', () => {
    const w = mountHome(lang, { customs: false, table: false })
    expect(w.find('[data-testid="card-guet"]').text()).toContain(expected.guet[1])
    expect(w.find('[data-testid="card-customs"]').exists()).toBe(false)
    expect(w.find('[data-testid="card-table"]').exists()).toBe(false)
    expect(w.text()).not.toContain(expected.customs[1])
    expect(w.text()).not.toContain(expected.table[1])
  })
})

describe('page principale de la Sécurité — la langue entière', () => {
  it('en anglais, aucun texte français ne reste sur la page', () => {
    const text = mountHome('en').text()
    for (const word of ['Salle des gardes', 'Relevé', 'Registre', 'Table des douanes', "l'Office", 'Voici', 'Collez', 'Feuilletez', 'Voyez']) {
      expect(text, word).not.toContain(word)
    }
  })
})
