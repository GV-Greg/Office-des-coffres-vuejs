// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readLocale } from '../helpers/readLocale.js'
import { DATA_PAGE_SECTIONS } from '../../src/modules/dataPageSections'

/*
  Garde-fou — les textes du Bilan financier et du Registre financier (lot 1) : politique de confidentialité, « Vos données, outil par outil »,
  aide « i » du menu, textes de l'écran, chroniques. On vérifie ici ce qui tient à la STRUCTURE (clés présentes dans les deux langues, place des
  lignes, phrases retirées, clés supprimées, libellés de boutons, portée et type des chroniques).
*/
const legal = lang => readLocale(lang).Legal
const finance = lang => readLocale(lang).EconomyFinance
const whatsNew = JSON.parse(readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../src/data/whatsNew.json'), 'utf-8'))

const filled = value => typeof value === 'string' && value.trim().length > 0

describe('Politique — Registre financier (§3, §4, §5, §6)', () => {
  it.each([
    ['fr', /Registre financier\)\.$/],
    ['en', /Financial Register\)\.$/],
  ])('%s : la liste des fonctionnalités d’un compte se termine par le Registre financier (§3)', (lang, ending) => {
    const { Intro } = legal(lang).Privacy.Section3
    expect(Intro).toMatch(ending)
    // Témoin : la liste ne se réduit pas au seul Registre financier.
    expect(Intro).toMatch(lang === 'fr' ? /Registre des mines, .*Registre financier\)/ : /Mines Registry, .*Financial Register\)/)
  })

  it.each(['fr', 'en'])('%s : l’introduction et les cinq lignes du §3 existent, chacune avec son libellé et son texte', (lang) => {
    const { Section3 } = legal(lang).Privacy
    expect(filled(Section3.FinanceIntro)).toBe(true)
    expect(Section3.FinanceFields).toHaveLength(5)
    for (const field of Section3.FinanceFields) {
      expect(filled(field.Label)).toBe(true)
      expect(filled(field.Text)).toBe(true)
    }
    // Les libellés se distinguent : cinq lignes, pas une ligne recopiée cinq fois.
    expect(new Set(Section3.FinanceFields.map(f => f.Label)).size).toBe(5)
    // Les naissances gardent leurs quatre lignes (témoin : le bloc voisin n’a pas été touché).
    expect(Section3.BirthFields).toHaveLength(4)
  })

  it.each([
    ['fr', /naissances/i],
    ['en', /births/i],
  ])('%s : le §4 gagne une ligne, juste après celle des naissances', (lang, births) => {
    const { Rows } = legal(lang).Privacy.Section4
    expect(Rows).toHaveLength(13)
    expect(Rows[10].Data).toMatch(births)
    expect(Rows[11].Data).not.toMatch(births)
    expect(filled(Rows[11].Data)).toBe(true)
    expect(filled(Rows[11].Purpose)).toBe(true)
    expect(filled(Rows[11].LegalBasis)).toBe(true)
    // La ligne suivante est celle du journal d’administration, inchangée de place.
    expect(Rows[12].Purpose).toMatch(lang === 'fr' ? /journal d'administration/ : /administration log/)
  })

  it.each(['fr', 'en'])('%s : les paragraphes du §5 et du §6 du Registre financier existent', (lang) => {
    const { Section5, Section6 } = legal(lang).Privacy
    expect(filled(Section5.Finance)).toBe(true)
    expect(filled(Section6.FinanceHolders)).toBe(true)
    expect(Section5.Finance).not.toBe(Section5.Births)
    expect(Section6.FinanceHolders).not.toBe(Section6.BirthsHolders)
  })

  // « le lien est supprimé » et non « anonymisé » : la phrase est retirée partout (échange 29), y compris sa variante de
  // MineRegistry (Greg, 17/12/2026, échange 35 Q2).
  it.each([
    ['fr', 'Nous écrivons « le lien est supprimé »'],
    ['en', 'We say "the link is removed"'],
  ])('%s : la phrase « lien supprimé / anonymisé » est retirée des six paragraphes du §5, MineRegistry compris', (lang, sentence) => {
    const { Section5 } = legal(lang).Privacy
    // Témoin : le lien coupé avec le compte reste dit dans MineRegistry, seule l'explication du mot est partie.
    expect(Section5.MineRegistry).toMatch(lang === 'fr' ? /le lien avec votre compte est supprimé/ : /link to your account is removed/)
    for (const key of ['MineRegistry', 'MinePrices', 'Births', 'Inventory', 'Security', 'Finance']) {
      expect(filled(Section5[key]), key).toBe(true)
      expect(Section5[key], key).not.toContain(sentence)
      expect(Section5[key], key).not.toMatch(/anonymi[sz]/)
      expect(Section5[key], key).not.toMatch(lang === 'fr' ? /Nous écrivons/ : /We (say|write)/)
    }
  })

  it.each(['fr', 'en'])('%s : le paragraphe du Registre financier (§5) ne reprend pas non plus la phrase retirée, et garde le lien coupé avec le compte', (lang) => {
    const text = legal(lang).Privacy.Section5.Finance
    expect(text).not.toMatch(/anonymi[sz]/)
    expect(text).toMatch(lang === 'fr' ? /le lien avec votre compte est supprimé/ : /link to your account is removed/)
  })
})

describe('« Vos données, outil par outil » — Bilan financier et Registre financier', () => {
  const ids = DATA_PAGE_SECTIONS.map(s => s.id)

  it('les deux sections suivent celles des naissances, avec le bon badge', () => {
    const at = ids.indexOf('registre-des-naissances')
    expect(at).toBeGreaterThan(-1)
    expect(ids[at + 1]).toBe('bilan-financier')
    expect(ids[at + 2]).toBe('registre-financier')
    const bySection = Object.fromEntries(DATA_PAGE_SECTIONS.map(s => [s.id, s]))
    expect(bySection['bilan-financier'].access).toBe('none')
    expect(bySection['registre-financier'].access).toBe('office')
    // Témoin : les naissances gardent leurs badges.
    expect(bySection['livre-des-naissances'].access).toBe('none')
    expect(bySection['registre-des-naissances'].access).toBe('office')
  })

  it.each(['fr', 'en'])('%s : chaque section a son titre et ses champs', (lang) => {
    const { Data } = legal(lang)
    const sections = Object.fromEntries(DATA_PAGE_SECTIONS.map(s => [s.id, s.key]))
    const report = Data[sections['bilan-financier']]
    const register = Data[sections['registre-financier']]
    for (const section of [report, register]) {
      expect(filled(section.Title)).toBe(true)
      expect(filled(section.Purpose)).toBe(true)
      expect(filled(section.Input)).toBe(true)
      expect(filled(section.Stored)).toBe(true)
    }
    expect(report.Title).not.toBe(register.Title)
    // Le registre garde son historique après le départ du bailli ; le Bilan, qui ne conserve rien, n’a pas de question de suppression.
    expect(filled(register.Deletion)).toBe(true)
    expect(report.Deletion).toBeUndefined()
  })
})

describe('Aide « i » du Bilan financier', () => {
  // Lot 1, registre grisé (Greg, 18/12/2026, échange 37) : trois étapes, l’étape 4 (le registre) revient au lot 2.
  it.each(['fr', 'en'])('%s : titre, but, vue d’ensemble et trois étapes — pas de quatrième', (lang) => {
    const f = finance(lang)
    for (const key of ['HelpTitle', 'HelpPurpose', 'HelpOverview', 'HelpStep1', 'HelpStep2', 'HelpStep3']) {
      expect(filled(f[key]), key).toBe(true)
    }
    expect(f.HelpStep4).toBeUndefined()
  })

  it('EN : à l’étape 3, le bouton porte le libellé anglais du site', () => {
    const f = finance('en')
    expect(f.ExportButton).toBe('Entrust to the scribe')
    expect(f.HelpStep3).toContain(f.ExportButton)
    expect(f.HelpStep3).not.toContain('Confier au scribe')
    expect(f.HelpStep3).not.toContain('Hand to the scribe')
  })

  it('FR : à l’étape 3, le bouton porte le libellé français de l’écran', () => {
    const f = finance('fr')
    expect(f.HelpStep3).toContain(f.ExportButton)
  })

  it.each(['fr', 'en'])('%s : ni la vue d’ensemble ni les étapes ne promettent l’inscription au registre', (lang) => {
    const f = finance(lang)
    const help = [f.HelpOverview, f.HelpStep1, f.HelpStep2, f.HelpStep3].join(' ')
    expect(help).not.toContain(f.RegistryRecord)
    expect(help).not.toMatch(lang === 'fr' ? /Registre financier/ : /Financial Register/)
  })
})

describe('Écran du Bilan financier — textes des blocs 2, 3 et 4', () => {
  it.each(['fr', 'en'])('%s : les trois messages d’écart existent, distincts, et TotalsMismatch n’existe plus', (lang) => {
    const f = finance(lang)
    for (const key of ['SectionMismatch', 'ResultMismatch', 'RegistryTotalsMismatch']) {
      expect(filled(f[key]), key).toBe(true)
    }
    expect(new Set([f.SectionMismatch, f.ResultMismatch, f.RegistryTotalsMismatch]).size).toBe(3)
    expect(f.SectionMismatch).toContain('{section}')
    expect('TotalsMismatch' in f).toBe(false)
    // Nulle part non plus dans le texte de l’écran (EconomyFinance) : aucune clé de ce nom, même imbriquée.
    expect(JSON.stringify(f)).not.toContain('"TotalsMismatch"')
  })

  it.each(['fr', 'en'])('%s : l’introduction existe', (lang) => {
    expect(filled(finance(lang).Intro)).toBe(true)
  })

  it('FR : l’introduction ne dit plus que le collage disparaît quand on quitte la page', () => {
    const { Intro } = finance('fr')
    expect(Intro).not.toContain('Le collage reste dans cette page et disparaît quand vous la quittez.')
    expect(Intro).not.toMatch(/disparaît/)
    expect(Intro).not.toMatch(/quittez/)
  })

  it('EN : l’introduction ne dit plus que le collage disparaît quand on quitte la page', () => {
    const { Intro } = finance('en')
    expect(Intro).not.toMatch(/stays in this page/i)
    expect(Intro).not.toMatch(/disappear/i)
    expect(Intro).not.toMatch(/leave/i)
  })
})

describe('Chroniques — Bilan financier et Registre financier', () => {
  const entry = id => whatsNew.find(e => e.id === id)

  it('finance-report : publique, nouveauté, en français et en anglais', () => {
    const e = entry('finance-report')
    expect(e).toBeTruthy()
    expect(e.scope).toBe('public')
    expect(e.type).toBe('feature')
    expect(filled(e.fr)).toBe(true)
    expect(filled(e.en)).toBe(true)
  })

  // Registre grisé au lot 1 (Greg, 18/12/2026, échange 39) : la chronique de l’inscription attend le lot 2.
  it('finance-register-record attend le lot 2 ; finance-report est unique et datée', () => {
    expect(entry('finance-report')).toBeTruthy() // le témoin
    expect(entry('finance-register-record')).toBeUndefined()
    expect(whatsNew.filter(e => e.id === 'finance-report')).toHaveLength(1)
    expect(entry('finance-report').date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('aucune chronique ne parle du forum', () => {
    expect(whatsNew.length).toBeGreaterThan(2)
    for (const e of whatsNew) {
      expect(e.fr, e.id).not.toMatch(/forum/i)
      expect(e.en, e.id).not.toMatch(/forum/i)
    }
  })
})
