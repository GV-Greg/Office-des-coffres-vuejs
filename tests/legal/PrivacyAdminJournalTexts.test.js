import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { createI18n } from 'vue-i18n'
import PrivacyPolicyView from '../../src/views/legal/PrivacyPolicyView.vue'
import { createTestRouter } from '../helpers/testRouter.js'
import { withRealLocales } from '../helpers/withRealLocales.js'
import { readLegalLocale } from '../helpers/readLocale.js'

/*
  Textes de la politique de confidentialité validés par Greg (Legal.Privacy) : les chaînes ci-dessous sont recopiées de
  l'échange de validation, jamais des fichiers de langue. Un écart d'un caractère (apostrophe, espace, ponctuation) fait échouer.

  La date de dernière modification (plus bas) ne dépend plus du fuseau de la machine depuis le 14/12/2026 : la page la lit en UTC
  (`modules/legalDate.js`). Avant, ce test n'était vert que sur une machine à l'heure d'UTC ou en avance sur elle.
*/

const privacy = lang => readLegalLocale(lang).Legal.Privacy

const TEXTS = {
  adminJournal: {
    fr: "Journal d'administration : pour mesurer l'utilisation du site, l'administrateur voit qui a fait une action avec un compte, où et quand, sans jamais en voir le contenu.",
    en: 'Administration log: to measure how the site is used, the site administrator sees who performed an action with an account, where and when, without ever seeing its content.',
  },
  birthFields: {
    fr: "Ce nom n'est pas montré aux autres lecteurs du registre ; l'administrateur du site le voit dans son journal d'administration (voir §6).",
    en: 'This name is not shown to the other readers of the register; the site administrator sees it in the administration log (see §6).',
  },
  inventoryHoldersEnd: {
    fr: "et aucune interface d'administration du site (voir §3) ; l'administrateur voit seulement qu'une inscription ou un enregistrement a eu lieu, où, quand et par qui.",
    en: 'and no site administration interface (see §3); the administrator only sees that a record or a save was made, where, when and by whom.',
  },
  securityHolders: {
    fr: "Parmi les joueurs, l'auteur d'une entrée de liste n'est visible que du trio ; les autres voient « ajoutée par moi » sur leurs propres entrées et rien sur celles des autres. L'auteur d'un bilan n'est jamais affiché aux joueurs. Jamais les autres conseillers, jamais un joueur sans titre, et aucune interface d'administration du site (voir §3) ; dans son journal d'administration, l'administrateur voit seulement qu'un bilan a été saisi, qu'une liste a été modifiée, qu'une demande de douanier a été faite, validée ou refusée, qu'un douanier a été révoqué ou que le réglage des douaniers a été modifié, où, quand et par qui.",
    en: 'Among players, the author of a list entry is visible only to the trio; others see "added by me" on their own entries and nothing on others\'. The author of a report is never displayed to players. Never the other councillors, never a player without a title, and no site administration interface (see §3); in the administration log, the administrator only sees that a report was entered, that a list was changed, that a customs officer application was made, validated or refused, that a customs officer was revoked or that the customs officers\' setting was changed, where, when and by whom.',
  },
  lastRow: {
    fr: {
      Data: 'Auteur, lieu et date de vos actions faites avec un compte, sans leur contenu',
      Purpose: "Mesurer l'utilisation du site : savoir quels outils servent, où et quand, dans le journal d'administration (voir §6)",
      LegalBasis: 'Intérêt légitime',
    },
    en: {
      Data: 'Author, place and date of the actions you perform with an account, without their content',
      Purpose: 'Measuring how the site is used: knowing which tools are used, where and when, in the administration log (see §6)',
      LegalBasis: 'Legitimate interest',
    },
  },
  noCommercialUse: {
    fr: "Aucune donnée personnelle n'est utilisée à des fins commerciales, publicitaires ou de profilage.",
    en: 'No personal data is used for commercial, advertising or profiling purposes.',
  },
  securityFields: {
    fr: "(conservé pour la traçabilité, jamais affiché aux joueurs ; l'administrateur du site le voit dans son journal d'administration, voir §6)",
    en: '(kept for traceability, never displayed to players; the site administrator sees it in the administration log, see §6)',
  },
  animationHoldersEnd: {
    fr: "Le journal d'administration (voir plus haut) montre aussi la création, le lancement, le tirage et la clôture d'une activité, qu'elle ait été créée avec ou sans compte, avec le nom de l'activité et le pseudo d'organisateur saisi ; jamais les coffres, les propositions ni les lots.",
    en: "The administration log (see above) also shows the creation, the launch, the draw and the closing of an activity, whether created with or without an account, with the activity's name and the organiser nickname entered; never the chests, the proposals or the prizes.",
  },
}

const LANGS = ['fr', 'en']

describe.each(LANGS)('Politique de confidentialité, textes validés (%s)', lang => {
  it('Section6.AdminJournal : la chaîne entière', () => {
    expect(privacy(lang).Section6.AdminJournal).toBe(TEXTS.adminJournal[lang])
  })

  it("Section3.BirthFields : le champ « Qui l'a inscrit » contient la phrase sur le journal d'administration", () => {
    const fields = privacy(lang).Section3.BirthFields
    expect(Array.isArray(fields)).toBe(true)
    const carriers = fields.filter(field => field.Text.includes(TEXTS.birthFields[lang]))
    expect(carriers).toHaveLength(1)
    expect(carriers[0].Label).toBe(lang === 'fr' ? "Qui l'a inscrit" : 'Who recorded it')
  })

  it('Section6.InventoryHolders : la chaîne finit par la phrase validée', () => {
    const value = privacy(lang).Section6.InventoryHolders
    expect(typeof value).toBe('string')
    expect(value.endsWith(TEXTS.inventoryHoldersEnd[lang])).toBe(true)
  })

  it('Section6.SecurityHolders : la chaîne finit par le texte validé (début « Parmi les joueurs, »)', () => {
    const value = privacy(lang).Section6.SecurityHolders
    expect(typeof value).toBe('string')
    expect(value.endsWith(TEXTS.securityHolders[lang])).toBe(true)
  })

  it('Section4.Rows : la dernière ligne du tableau est celle du journal d\'administration', () => {
    const rows = privacy(lang).Section4.Rows
    expect(Array.isArray(rows)).toBe(true)
    expect(rows.length).toBeGreaterThan(1)
    const last = rows[rows.length - 1]
    expect(last.Data).toBe(TEXTS.lastRow[lang].Data)
    expect(last.Purpose).toBe(TEXTS.lastRow[lang].Purpose)
    expect(last.LegalBasis).toBe(TEXTS.lastRow[lang].LegalBasis)
    // Témoin : la ligne n'a pas été ajoutée AU MILIEU — aucune autre ligne ne porte ce texte.
    expect(rows.slice(0, -1).some(row => row.Data === TEXTS.lastRow[lang].Data)).toBe(false)
  })

  it('Section4.NoCommercialUse : la chaîne entière', () => {
    expect(privacy(lang).Section4.NoCommercialUse).toBe(TEXTS.noCommercialUse[lang])
  })

  it('Section3.SecurityFields : un champ contient la parenthèse sur la traçabilité', () => {
    const fields = privacy(lang).Section3.SecurityFields
    expect(Array.isArray(fields)).toBe(true)
    expect(fields.filter(field => field.Text.includes(TEXTS.securityFields[lang]))).toHaveLength(1)
  })

  it('Section6.AnimationHolders : la chaîne finit par la phrase validée', () => {
    const value = privacy(lang).Section6.AnimationHolders
    expect(typeof value).toBe('string')
    expect(value.endsWith(TEXTS.animationHoldersEnd[lang])).toBe(true)
  })
})

describe('Section4 : plus de « statistiques agrégées »', () => {
  it('le mot n\'apparaît nulle part dans Section4 (français)', () => {
    const section4 = JSON.stringify(privacy('fr').Section4)
    // Témoin : la section est bien lue (elle contient la phrase validée sur l'usage commercial).
    expect(section4).toContain('profilage')
    expect(section4.toLowerCase()).not.toContain('statistiques agrégées')
    expect(section4.toLowerCase()).not.toContain('statistiques agr')
  })
})

function mountPage(lang) {
  const i18n = createI18n({ legacy: false, locale: lang, fallbackLocale: 'fr', messages: withRealLocales({ fr: {}, en: {} }) })
  return mount(PrivacyPolicyView, {
    global: {
      plugins: [createTestingPinia({ createSpy: vi.fn }), createTestRouter('/'), i18n],
      stubs: { SelectorMenu: true, 'v-icon': true },
    },
  })
}

describe.each(LANGS)('Politique de confidentialité, page rendue (%s)', lang => {
  it('Section 6 : la ligne du journal vient après « Editor » et avant « NoOneElse »', () => {
    const wrapper = mountPage(lang)
    const section6 = privacy(lang).Section6
    const items = wrapper.findAll('li').map(li => li.text())
    const at = text => items.findIndex(item => item === text)

    const journal = at(TEXTS.adminJournal[lang])
    const editor = at(section6.Editor)
    const noOneElse = at(section6.NoOneElse)

    // Les trois lignes sont bien rendues (sinon la comparaison d'ordre ne prouverait rien).
    expect(journal).toBeGreaterThanOrEqual(0)
    expect(editor).toBeGreaterThanOrEqual(0)
    expect(noOneElse).toBeGreaterThanOrEqual(0)
    expect(editor).toBeLessThan(journal)
    expect(journal).toBeLessThan(noOneElse)
    // Elles sont dans la même liste, l'une derrière l'autre pour le journal et Editor.
    expect(journal - editor).toBe(1)
  })

  it('affiche la date de dernière modification : 17 décembre 2026 (Registre financier, changement substantiel)', () => {
    const wrapper = mountPage(lang)
    const expected = lang === 'fr' ? 'Dernière modification : 17 décembre 2026' : 'Last updated: 17 December 2026'
    const footer = wrapper.findAll('p').filter(p => p.text().includes(lang === 'fr' ? 'Dernière modification' : 'Last updated'))
    expect(footer).toHaveLength(1)
    expect(footer[0].text()).toBe(expected)
  })
})
