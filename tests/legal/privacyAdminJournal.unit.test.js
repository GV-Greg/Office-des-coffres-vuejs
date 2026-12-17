// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { readLocale } from '../helpers/readLocale.js'

/*
  Garde-fou — le journal d'administration dans la politique (textes validés par Greg le 14/12/2026, non substantiel).

  Le journal du panneau d'administration montre qui a fait une action avec un compte, où et quand, JAMAIS son contenu, pour
  mesurer l'utilisation du site. La politique le dit à trois endroits qui doivent rester d'accord : §6 (la ligne du journal, et
  ce que l'administrateur voit des stocks et de la Salle des gardes), §4 (la finalité et sa base légale) et §3 (le nom de qui
  inscrit une naissance). Ces chaînes ne se reformulent pas en passant : le backend applique « jamais le contenu » par son
  propre garde-fou (les colonnes que le journal a le droit de lire).

  Lecture par fs (readLocale) : un import de legal.fr.json est précompilé par le plugin vue-i18n et rend undefined.
*/
const privacy = lang => readLocale(lang).Legal.Privacy

const TEXTS = {
  fr: {
    journal: "Journal d'administration : pour mesurer l'utilisation du site, l'administrateur voit qui a fait une action avec un compte, où et quand, sans jamais en voir le contenu.",
    row: {
      Data: 'Auteur, lieu et date de vos actions faites avec un compte, sans leur contenu',
      Purpose: "Mesurer l'utilisation du site : savoir quels outils servent, où et quand, dans le journal d'administration (voir §6)",
      LegalBasis: 'Intérêt légitime',
    },
    noCommercialUse: "Aucune donnée personnelle n'est utilisée à des fins commerciales, publicitaires ou de profilage.",
    births: "Ce nom n'est pas montré aux autres lecteurs du registre ; l'administrateur du site le voit dans son journal d'administration (voir §6).",
    inventory: "aucune interface d'administration du site (voir §3) ; l'administrateur voit seulement qu'une inscription ou un enregistrement a eu lieu, où, quand et par qui.",
    security: [
      "Parmi les joueurs, l'auteur d'une entrée de liste n'est visible que du trio",
      "L'auteur d'un bilan n'est jamais affiché aux joueurs.",
      "dans son journal d'administration, l'administrateur voit seulement qu'un bilan a été saisi, qu'une liste a été modifiée, qu'une demande de douanier a été faite, validée ou refusée, qu'un douanier a été révoqué ou que le réglage des douaniers a été modifié, où, quand et par qui.",
    ],
    decider: "(conservé pour la traçabilité, jamais affiché aux joueurs ; l'administrateur du site le voit dans son journal d'administration, voir §6)",
    animation: "Le journal d'administration (voir plus haut) montre aussi la création, le lancement, le tirage et la clôture d'une activité, qu'elle ait été créée avec ou sans compte, avec le nom de l'activité et le pseudo d'organisateur saisi ; jamais les coffres, les propositions ni les lots.",
    neverShown: /jamais affiché\)/,
    removed: /statistiques agrégées/i,
  },
  en: {
    journal: 'Administration log: to measure how the site is used, the site administrator sees who performed an action with an account, where and when, without ever seeing its content.',
    row: {
      Data: 'Author, place and date of the actions you perform with an account, without their content',
      Purpose: 'Measuring how the site is used: knowing which tools are used, where and when, in the administration log (see §6)',
      LegalBasis: 'Legitimate interest',
    },
    noCommercialUse: 'No personal data is used for commercial, advertising or profiling purposes.',
    births: 'This name is not shown to the other readers of the register; the site administrator sees it in the administration log (see §6).',
    inventory: 'no site administration interface (see §3); the administrator only sees that a record or a save was made, where, when and by whom.',
    security: [
      'Among players, the author of a list entry is visible only to the trio',
      'The author of a report is never displayed to players.',
      "in the administration log, the administrator only sees that a report was entered, that a list was changed, that a customs officer application was made, validated or refused, that a customs officer was revoked or that the customs officers' setting was changed, where, when and by whom.",
    ],
    decider: '(kept for traceability, never displayed to players; the site administrator sees it in the administration log, see §6)',
    animation: "The administration log (see above) also shows the creation, the launch, the draw and the closing of an activity, whether created with or without an account, with the activity's name and the organiser nickname entered; never the chests, the proposals or the prizes.",
    neverShown: /never displayed\)/,
    removed: /aggregate statistics/i,
  },
}

describe("Politique de confidentialité — le journal d'administration", () => {
  it.each(['fr', 'en'])('%s : §6 dit ce que le journal montre, au mot près', (lang) => {
    expect(privacy(lang).Section6.AdminJournal).toBe(TEXTS[lang].journal)
  })

  it.each(['fr', 'en'])("%s : dans §6, la ligne du journal vient juste après celle de l'éditeur", (lang) => {
    const keys = Object.keys(privacy(lang).Section6)
    expect(keys.indexOf('AdminJournal')).toBe(keys.indexOf('Editor') + 1)
  })

  it.each(['fr', 'en'])('%s : §4 porte la finalité « mesurer l\'utilisation » et sa base légale, en dernière ligne', (lang) => {
    expect(privacy(lang).Section4.Rows.at(-1)).toEqual(TEXTS[lang].row)
  })

  it.each(['fr', 'en'])('%s : §4 ne promet plus l\'absence de statistiques, et garde le reste de la phrase', (lang) => {
    const { Section4 } = privacy(lang)
    expect(Section4.NoCommercialUse).toBe(TEXTS[lang].noCommercialUse)
    expect(JSON.stringify(Section4)).not.toMatch(TEXTS[lang].removed)
  })

  it.each(['fr', 'en'])("%s : §3 dit que l'administrateur voit le nom de qui inscrit une naissance", (lang) => {
    const text = privacy(lang).Section3.BirthFields.map(field => field.Text).join('\n')
    expect(text).toContain(TEXTS[lang].births)
  })

  it.each(['fr', 'en'])("%s : §6 dit ce que l'administrateur voit des stocks et de la Salle des gardes, sans rien retirer aux joueurs", (lang) => {
    const { Section6 } = privacy(lang)
    expect(Section6.InventoryHolders.endsWith(TEXTS[lang].inventory)).toBe(true)
    for (const sentence of TEXTS[lang].security) expect(Section6.SecurityHolders).toContain(sentence)
    expect(Section6.SecurityHolders.endsWith(TEXTS[lang].security.at(-1))).toBe(true)
  })

  it.each(['fr', 'en'])("%s : §3 ne promet plus que le décideur d'une demande de douanier n'est jamais affiché", (lang) => {
    const text = privacy(lang).Section3.SecurityFields.map(field => field.Text).join('\n')
    expect(text).toContain(TEXTS[lang].decider)
    expect(JSON.stringify(privacy(lang))).not.toMatch(TEXTS[lang].neverShown)
  })

  it.each(['fr', 'en'])("%s : §6 dit ce que le journal montre d'une activité d'animation, avec ou sans compte", (lang) => {
    expect(privacy(lang).Section6.AnimationHolders.endsWith(TEXTS[lang].animation)).toBe(true)
  })

  it("la vue rend la ligne du journal, avant « Personne d'autre »", async () => {
    const { readFileSync } = await import('node:fs')
    const source = readFileSync(new URL('../../src/views/legal/PrivacyPolicyView.vue', import.meta.url), 'utf-8')
    const journal = source.indexOf("t('Legal.Privacy.Section6.AdminJournal')")
    expect(journal).toBeGreaterThan(-1)
    expect(source.indexOf("t('Legal.Privacy.Section6.NoOneElse')")).toBeGreaterThan(journal)
  })

  it('la vue porte la date de la dernière mise à jour substantielle (Registre financier, 17/12/2026) et la rend', async () => {
    const { readFileSync } = await import('node:fs')
    const source = readFileSync(new URL('../../src/views/legal/PrivacyPolicyView.vue', import.meta.url), 'utf-8')
    expect(source).toContain("const LAST_UPDATED = '2026-12-17'")
    expect(source).toContain("t('Legal.Privacy.LastUpdated', { date: lastUpdated })")
  })
})
