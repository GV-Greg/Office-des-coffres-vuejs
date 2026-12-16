import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import CookiesPolicyView from '../../src/views/legal/CookiesPolicyView.vue'
import { readLocale } from '../helpers/readLocale.js'
import { createTestRouter } from '../helpers/testRouter.js'

// Textes validés par Greg : ils font foi, au mot près.
const VALIDATED = {
  fr: {
    dataContains: "l'identifiant de votre personnage par défaut, rangé par compte,",
    dataEnd:
      "Ces saisies sont rangées par personnage : avec un compte, chaque personnage retrouve les siennes sans voir celles des autres ; sans compte, elles vont dans un espace « sans compte », à part. Ce rangement évite de mélanger les saisies, il ne les protège pas : tout ce qui est gardé reste lisible par toute personne qui utilise ce navigateur.",
    retentionEnd:
      "Les saisies d'un personnage sont aussi effacées de ce navigateur quand ce personnage n'existe plus, ou quand vous supprimez votre compte depuis ce navigateur. Vous déconnecter n'efface aucune de ces saisies.",
    storageFull: "Votre navigateur n'a plus de place : vos dernières saisies ne seront pas gardées pour votre prochaine visite.",
    forbidden: ['confidentiel', 'confidentialité', 'privé', 'sécurisé', "à l'abri"],
    witness: 'il ne les protège pas',
    date: '16 décembre 2026',
  },
  en: {
    dataContains: 'default character ID, kept per account,',
    dataEnd:
      "These inputs are kept per character: with an account, each character finds its own and does not see the others'; without an account, they go into a separate “without an account” space. This arrangement keeps inputs from being mixed up, it does not protect them: everything kept remains readable by anyone who uses this browser.",
    retentionEnd:
      "A character's inputs are also erased from this browser when that character no longer exists, or when you delete your account from this browser. Logging out erases none of these inputs.",
    storageFull: 'Your browser has run out of space: your latest inputs will not be kept for your next visit.',
    forbidden: ['confidential', 'private', 'secure', 'safe from'],
    witness: 'it does not protect them',
    date: '16 December 2026',
  },
}

const preferencesOf = lang => readLocale(lang).Legal.Cookies.Section3.Preferences

// Toutes les chaînes d'un objet de langue, y compris dans les tableaux.
const allStrings = node => {
  if (typeof node === 'string') return [node]
  if (node && typeof node === 'object') return Object.values(node).flatMap(allStrings)
  return []
}

describe.each(['fr', 'en'])('textes validés des cookies (%s)', lang => {
  const expected = VALIDATED[lang]

  it('Preferences.Data contient le rangement du personnage par défaut', () => {
    expect(preferencesOf(lang).Data).toContain(expected.dataContains)
  })

  it('Preferences.Data finit par les deux phrases validées', () => {
    const data = preferencesOf(lang).Data
    expect(data.endsWith(expected.dataEnd)).toBe(true)
  })

  it('Preferences.Retention finit par les phrases validées', () => {
    const retention = preferencesOf(lang).Retention
    expect(retention.endsWith(expected.retentionEnd)).toBe(true)
  })

  it('Preferences ne promet aucune confidentialité (témoin : Data dit que le rangement ne protège pas)', () => {
    const preferences = preferencesOf(lang)
    const strings = allStrings(preferences)
    // Garde : on parcourt bien les chaînes de la section, pas un objet vide.
    expect(strings.length).toBeGreaterThanOrEqual(5)
    expect(preferences.Data).toContain(expected.witness)

    const text = strings.join('\n').toLowerCase()
    for (const word of expected.forbidden) {
      expect(text, `mot interdit : ${word}`).not.toContain(word.toLowerCase())
    }
  })

  it('Cookies.StorageFull est la chaîne validée entière', () => {
    expect(readLocale(lang).Cookies.StorageFull).toBe(expected.storageFull)
  })
})

describe('page des cookies : textes et date rendus', () => {
  const mountPage = async lang => {
    const i18n = createI18n({ legacy: false, locale: lang, fallbackLocale: 'fr', messages: { fr: readLocale('fr'), en: readLocale('en') } })
    const router = createTestRouter('/')
    await router.push({ name: 'legal-cookies' })
    await router.isReady()
    return mount(CookiesPolicyView, {
      global: { plugins: [i18n, router], stubs: { SelectorMenu: true, 'v-icon': true } },
    })
  }

  it('affiche en français la fin de Data, la fin de Retention et la date du 16 décembre 2026', async () => {
    const text = (await mountPage('fr')).get('[data-testid="cookies-policy-content"]').text()
    expect(text).toContain(VALIDATED.fr.dataEnd)
    expect(text).toContain(VALIDATED.fr.retentionEnd)
    expect(text).toContain(VALIDATED.fr.date)
    // Témoin : une autre date n'est pas affichée.
    expect(text).not.toContain('13 décembre 2026')
  })

  it('affiche en anglais la fin de Data, la fin de Retention et la date du 16 December 2026', async () => {
    const text = (await mountPage('en')).get('[data-testid="cookies-policy-content"]').text()
    expect(text).toContain(VALIDATED.en.dataEnd)
    expect(text).toContain(VALIDATED.en.retentionEnd)
    expect(text).toContain(VALIDATED.en.date)
  })
})
