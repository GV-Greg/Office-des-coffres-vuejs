import { describe, it, expect } from 'vitest'
import { readLegalLocale } from '../helpers/readLocale.js'

// Textes validés par Greg (14/12/2026, Q12, Q13, Q14) : comparaison au mot près, en français et en anglais.

const DELETION = {
  fr: "Rien n'est enregistré sur nos serveurs. Ce que ce navigateur garde pour vos personnages est effacé quand vous supprimez votre compte depuis ce navigateur.",
  en: 'Nothing is stored on our servers. What this browser keeps for your characters is erased when you delete your account from this browser.',
}

const DATA_LIST = {
  fr: "l'identifiant de votre personnage par défaut, rangé par compte, la liste des identifiants de vos personnages, un cache des textes",
  en: "default character ID, kept per account, the list of your characters' IDs, cache of texts",
}

const RETENTION_END = {
  fr: "Les saisies d'un personnage sont aussi effacées de ce navigateur quand ce personnage n'existe plus, ou quand vous supprimez votre compte depuis ce navigateur. Vous déconnecter n'efface aucune de ces saisies.",
  en: "A character's inputs are also erased from this browser when that character no longer exists, or when you delete your account from this browser. Logging out erases none of these inputs.",
}

const OLD_RETENTION = { fr: "n'efface rien", en: 'erases nothing' }
const NO_EFFECT_LINE = { fr: "n'est lié à aucun compte", en: 'is not tied to any account' }
const MINES_TAB = { fr: 'Gestion des mines', en: 'Management of the mines' }

function collectStrings(node, out = []) {
  if (typeof node === 'string') out.push(node)
  else if (Array.isArray(node)) node.forEach(item => collectStrings(item, out))
  else if (node && typeof node === 'object') Object.values(node).forEach(item => collectStrings(item, out))
  return out
}

describe.each(['fr', 'en'])('Textes légaux validés (%s)', lang => {
  const legal = readLegalLocale(lang).Legal

  describe('Règle 1 : Bilan des mines, ligne de suppression du compte', () => {
    it('la fiche du Bilan des mines est trouvée par son champ Purpose et son Deletion est exactement le texte validé', () => {
      const fiches = Object.values(legal.Data).filter(
        fiche => fiche && typeof fiche === 'object' && typeof fiche.Purpose === 'string' && fiche.Purpose.includes(MINES_TAB[lang]),
      )
      // Une seule fiche parle de l'onglet dans son Purpose : sinon le test ne désignerait pas la bonne.
      expect(fiches).toHaveLength(1)
      expect(fiches[0].Deletion).toBe(DELETION[lang])
    })
  })

  describe('Règle 2 : Relevé de guet, ligne de suppression du compte', () => {
    it('Legal.Data.Watch.Deletion est exactement le texte validé', () => {
      expect(legal.Data.Watch.Deletion).toBe(DELETION[lang])
    })
  })

  describe('Règle 3 : plus aucune ligne « Sans effet »', () => {
    it('aucune chaîne de Legal.Data ne contient la formule supprimée', () => {
      const strings = collectStrings(legal.Data)
      // Témoin : le parcours voit bien l'ensemble des chaînes.
      expect(strings.length).toBeGreaterThanOrEqual(10)
      const fautives = strings.filter(text => text.includes(NO_EFFECT_LINE[lang]))
      expect(fautives).toEqual([])
    })
  })

  describe('Règle 4 : Préférences, liste des identifiants', () => {
    it('Legal.Cookies.Section3.Preferences.Data cite la liste des identifiants des personnages', () => {
      const data = legal.Cookies.Section3.Preferences.Data
      expect(typeof data).toBe('string')
      expect(data).toContain(DATA_LIST[lang])
    })
  })

  describe('Règle 5 : Préférences, durée de conservation', () => {
    const retention = legal.Cookies.Section3.Preferences.Retention

    it('finit par le texte validé', () => {
      expect(typeof retention).toBe('string')
      expect(retention.endsWith(RETENTION_END[lang])).toBe(true)
    })

    it("ne contient plus l'ancienne formule", () => {
      expect(retention).not.toContain(OLD_RETENTION[lang])
    })
  })
})
