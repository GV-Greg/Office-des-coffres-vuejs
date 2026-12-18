// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readLocale } from '../helpers/readLocale.js'

/*
  Les textes validés du Bilan financier et du Registre financier, AU MOT PRÈS (politique §3 à §6, « Vos données », aide « i », écran, chroniques).
  Les phrases attendues sont recopiées du comportement validé, jamais des locales. Seules les espaces insécables (U+00A0, U+202F) sont ramenées
  à une espace simple, des deux côtés.
*/
const norm = value => (typeof value === 'string' ? value.replace(/[\u00A0\u202F]/g, ' ') : value)
const locale = lang => readLocale(lang)
const legal = lang => locale(lang).Legal
const finance = lang => locale(lang).EconomyFinance
const whatsNew = JSON.parse(readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../src/data/whatsNew.json'), 'utf-8'))

describe('Règle 1 — politique §3', () => {
  it.each([
    ['fr', '(Registre des mines, Registre des stocks, Salle des gardes, Registre des naissances, Registre financier).'],
    ['en', '(Mines Registry, Stock Registry, Guardroom, births recorded, Financial Register).'],
  ])('%s : Section3.Intro se termine par la liste validée', (lang, ending) => {
    const intro = norm(legal(lang).Privacy.Section3.Intro)
    expect(intro.endsWith(ending), intro).toBe(true)
  })

  it.each([
    ['fr', "Si vous êtes bailli d'une province et que vous inscrivez au registre le bilan d'un jour collé dans le Bilan financier, l'Office conserve :"],
    ['en', "If you are a province's Sheriff and you record in the register the report of a day pasted into the Financial Report, the Office keeps:"],
  ])('%s : Section3.FinanceIntro', (lang, expected) => {
    expect(norm(legal(lang).Privacy.Section3.FinanceIntro)).toBe(expected)
  })

  const fields = {
    fr: [
      ['Les comptes du jour', "la date du bilan, et pour chaque compte son numéro, son intitulé et son montant (produits, charges, variation des comptes financiers), avec les totaux et, s'il figure dans le collage, le montant de la trésorerie. Ces informations sont chiffrées en base de données."],
      ['Le cheptel', "si vous l'avez collé, le nombre d'animaux que la province est prête à fournir, par espèce, chiffré lui aussi."],
      ["Ce qui n'est pas conservé", "ni le texte collé, ni les « Derniers événements » (impôts, ventes, embauches…) et les noms de joueurs qu'ils contiennent : ils ne servent qu'à l'affichage et à l'export, dans votre navigateur."],
      ['La province', 'celle de votre poste, et non votre ville de résidence.'],
      ["Qui l'a inscrit", "le personnage qui a inscrit le bilan, avec la date et l'heure. Ce nom n'est pas montré aux autres lecteurs du registre ; l'administrateur du site le voit dans son journal d'administration (voir §6)."],
    ],
    en: [
      ["The day's accounts", "the date of the report and, for each account, its number, its label and its amount (products, expenses, fluctuations in financial accounts), with the totals and, if it appears in the paste, the treasury amount. This information is encrypted in the database."],
      ['The livestock', 'if you pasted it, the number of animals the province is ready to provide, by species, also encrypted.'],
      ['What is not kept', 'neither the pasted text nor the “Recent events” (taxes, sales, hirings…) and the player names they contain: they are only used for display and export, in your browser.'],
      ['The province', "your office's province, not your city of residence."],
      ['Who recorded it', 'the character who recorded the report, with the date and time. This name is not shown to the other readers of the register; the site administrator sees it in the administration log (see §6).'],
    ],
  }

  it.each(['fr', 'en'])('%s : Section3.FinanceFields, cinq lignes dans l’ordre, Label puis Text', (lang) => {
    const actual = legal(lang).Privacy.Section3.FinanceFields
    expect(actual).toHaveLength(5)
    expect(actual.map(f => [norm(f.Label), norm(f.Text)])).toEqual(fields[lang])
  })

  // Témoin : la comparaison distingue bien deux lignes permutées.
  it('témoin : deux lignes permutées ne passeraient pas la comparaison', () => {
    const actual = legal('fr').Privacy.Section3.FinanceFields.map(f => [norm(f.Label), norm(f.Text)])
    const swapped = [actual[1], actual[0], ...actual.slice(2)]
    expect(swapped).not.toEqual(fields.fr)
  })
})

describe('Règle 2 — §4, la ligne juste après celle des naissances', () => {
  const expected = {
    fr: { Data: "Comptes du jour d'une province", Purpose: "Tenir pour une province ses comptes jour après jour, d'un titulaire au suivant", LegalBasis: 'Exécution du contrat' },
    en: { Data: "A province's daily accounts", Purpose: "Keep a province's accounts day after day, from one office-holder to the next", LegalBasis: 'Performance of the contract' },
  }
  it.each([
    ['fr', /naissances/i],
    ['en', /births/i],
  ])('%s : la ligne suivant celle des naissances porte les trois textes validés', (lang, births) => {
    const { Rows } = legal(lang).Privacy.Section4
    const at = Rows.findIndex(r => births.test(r.Data))
    expect(at).toBeGreaterThan(-1)
    const row = Rows[at + 1]
    expect({ Data: norm(row.Data), Purpose: norm(row.Purpose), LegalBasis: norm(row.LegalBasis) }).toEqual(expected[lang])
  })
})

describe('Règle 3 — §5 et §6', () => {
  it.each([
    ['fr', "Registre financier : les bilans inscrits sont conservés sans limite de durée, parce qu'ils forment la mémoire de gestion d'une province, transmise d'un titulaire au suivant. Vous pouvez inscrire le bilan d'un jour de votre mandat, jusqu'à aujourd'hui, tant que vous tenez le poste, y compris pendant l'attente de votre successeur (30 jours au plus). Un jour déjà inscrit peut être remplacé, après confirmation : l'inscription remplacée reste conservée, mais n'est plus montrée. Personne ne peut effacer un bilan inscrit. À la suppression de votre personnage ou de votre compte, ces bilans restent, mais le lien avec votre compte est supprimé : ils gardent leur date et leur province, et ne désignent plus aucun personnage."],
    ['en', 'Financial Register: recorded reports are kept with no time limit, because they form a province\'s management record, handed from one office-holder to the next. You can record the report of a day of your term, up to today, while you hold the office, including while waiting for your successor (30 days at most). A day already recorded can be replaced, after confirmation: the replaced entry is kept, but no longer shown. No one can erase a recorded report. When your character or account is deleted, these reports stay, but their link to your account is removed: they keep their date and province and no longer name any character.'],
  ])('%s : Section5.Finance', (lang, expected) => {
    expect(norm(legal(lang).Privacy.Section5.Finance)).toBe(expected)
  })

  it.each([
    ['fr', 'Registre financier : le bailli de la province, qui le tient, et son dirigeant (comte, duc…), qui peut le consulter, ainsi que les anciens titulaires de ces postes, qui peuvent relire ce qui concerne la période de leur mandat — y compris les titulaires qui vous succéderont, et y compris après la suppression de votre compte. Jamais les autres conseillers, jamais un joueur d\'une autre province.'],
    ['en', 'Financial Register: the province\'s Sheriff, who keeps it, and its leader (count, duke…), who may read it, as well as former holders of these offices, who may read again what concerns their term — including the office-holders who succeed you, and including after your account is deleted. Never the other councillors, never a player from another province.'],
  ])('%s : Section6.FinanceHolders', (lang, expected) => {
    expect(norm(legal(lang).Privacy.Section6.FinanceHolders)).toBe(expected)
  })
})

describe('Règle 4 — « Vos données »', () => {
  const report = {
    fr: {
      Title: 'Bilan financier',
      Purpose: "Remettre en ordre le bilan d'un jour copié depuis le bureau du bailli (produits, charges, variation des comptes, trésorerie) et le rédiger pour le forum du jeu. Aucun compte n'est nécessaire.",
      Input: "Le texte de l'écran « Statistiques financières » d'un jour et, si vous le voulez, celui de la page du cheptel. Les « Derniers événements » de ce texte contiennent des noms de joueurs.",
      Stored: 'Rien : la lecture se fait dans votre navigateur, et le collage disparaît quand vous quittez la page.',
    },
    en: {
      Title: 'Financial Report',
      Purpose: "Put back in order a day's report copied from the Sheriff's office (products, expenses, fluctuations in accounts, treasury) and write it up for the game forum. No account is needed.",
      Input: 'The text of the “Financial statistics” screen for one day and, if you wish, that of the livestock page. The “Recent events” in this text contain player names.',
      Stored: 'Nothing: it is read in your browser, and the paste disappears when you leave the page.',
    },
  }
  const register = {
    fr: {
      Title: 'Registre financier',
      Purpose: "Garder les comptes d'une province jour après jour, transmis d'un titulaire à l'autre. Il faut y tenir le poste de bailli pour écrire, de bailli ou de dirigeant pour lire, et l'avoir fait valider dans l'Office.",
      Input: "Le bilan d'un jour collé dans le Bilan financier, et le cheptel s'il a été collé.",
      Stored: "Les comptes du jour et leurs totaux, la trésorerie et le cheptel, chiffrés ; la date, la province et le personnage qui les a inscrits. Jamais le texte collé ni les « Derniers événements ».",
      Deletion: "Ces données sont rattachées à la province, pas à votre compte : elles ne font pas partie de votre export de données et restent en place quand vous quittez vos fonctions. Le lien avec votre compte est supprimé avec lui.",
    },
    en: {
      Title: 'Financial Register',
      Purpose: "Keep a province's accounts day after day, handed from one office-holder to the next. Writing requires the office of Sheriff there, reading that of Sheriff or leader, validated in the Office.",
      Input: "A day's report pasted into the Financial Report, and the livestock if it was pasted.",
      Stored: 'The day\'s accounts and their totals, the treasury and the livestock, encrypted; the date, the province and the character who recorded them. Never the pasted text nor the “Recent events”.',
      Deletion: 'This data is attached to the province, not to your account: it is not part of your data export and stays when you leave office. The link to your account is removed with it.',
    },
  }
  const pick = (section, keys) => Object.fromEntries(keys.map(k => [k, norm(section[k])]))

  it.each(['fr', 'en'])('%s : Legal.Data.FinanceReport', (lang) => {
    expect(pick(legal(lang).Data.FinanceReport, ['Title', 'Purpose', 'Input', 'Stored'])).toEqual(report[lang])
  })

  it.each(['fr', 'en'])('%s : Legal.Data.FinanceRegister', (lang) => {
    expect(pick(legal(lang).Data.FinanceRegister, ['Title', 'Purpose', 'Input', 'Stored', 'Deletion'])).toEqual(register[lang])
  })
})

describe('Règle 5 — aide « i »', () => {
  const help = {
    fr: {
      HelpTitle: 'Le Bilan financier',
      HelpPurpose: "Remettre en ordre les comptes d'un jour copiés depuis le bureau du bailli, et les rédiger pour le forum du jeu.",
      // Lot 2 : la vue d'ensemble et la quatrième étape (versions « registre ») ne sont pas validées au mot près (Greg, échange 46 ;
      // correction de Cowork, 48) : seule leur présence est vérifiée plus bas. Restent au mot près les textes du lot 1 inchangés.
      HelpStep1: 'Dans le jeu, affichez les statistiques financières d\'un seul jour en choisissant la date du jour, copiez toute la page et collez-la dans la première case.',
      HelpStep2: 'Si vous le voulez, copiez aussi la page du cheptel et collez-la dans la seconde case : la première ligne suffit.',
      HelpStep3: "Cliquez sur « Confier au scribe » : le bilan est copié, remis en ordre dans la langue de l'interface, avec le résultat du jour et les derniers événements. Il ne reste qu'à le coller dans le forum du jeu ; les derniers événements ne sont jamais enregistrés.",
    },
    en: {
      HelpTitle: 'The Financial Report',
      HelpPurpose: "Put back in order a day's accounts copied from the Sheriff's office, and write them up for the game forum.",
      HelpStep1: "In the game, display the financial statistics for a single day by choosing that day's date, copy the whole page and paste it into the first box.",
      HelpStep2: 'If you wish, also copy the livestock page and paste it into the second box: the first line is enough.',
      HelpStep3: "Click “Entrust to the scribe”: the report is copied, put back in order in the interface language, with the day's result and the recent events. All that remains is to paste it into the game forum; recent events are never recorded.",
    },
  }

  it.each(['fr', 'en'])('%s : titre, but et étapes 1 à 3 mot pour mot ; vue d’ensemble présente', (lang) => {
    expect(norm(finance(lang).HelpOverview ?? '').length).toBeGreaterThan(0)
    const f = finance(lang)
    expect(Object.fromEntries(Object.keys(help[lang]).map(k => [k, norm(f[k])]))).toEqual(help[lang])
  })

  it.each(['fr', 'en'])('%s : exactement quatre étapes au lot 2 (l’étape du registre est revenue)', (lang) => {
    const f = finance(lang)
    const steps = Object.keys(f).filter(k => /^HelpStep\d+$/.test(k))
    expect(steps.sort()).toEqual(['HelpStep1', 'HelpStep2', 'HelpStep3', 'HelpStep4'])
    expect(f.HelpStep5).toBeUndefined()
  })
})

describe('Règle 6 — écran', () => {
  const screen = {
    fr: {
      NotRecognised: 'Ce texte n\'est pas reconnu comme des statistiques financières. Copiez toute la page, du titre « Statistiques financières » jusqu\'aux derniers événements.',
      SeveralDays: "Ce collage couvre plusieurs jours (du {from} au {to}). Dans le jeu, choisissez la date du jour pour n'afficher qu'un seul jour.",
      SectionMismatch: 'Les comptes de la section « {section} » ne tombent pas sur son total : le collage est peut-être coupé. Recopiez toute la page.',
      ResultMismatch: 'Les produits moins les charges ne donnent pas la variation des comptes financiers : vérifiez le collage.',
      LivestockNotRecognised: "Ce texte n'est pas reconnu comme la page du cheptel : il est laissé de côté.",
      LabelsAsPasted: "Les intitulés des comptes sont repris tels qu'ils ont été collés.",
      Result: 'Résultat du jour : {amount} écus',
      Treasury: 'Trésorerie : {amount} écus',
      Products: 'Produits',
      Expenses: 'Charges',
      Fluctuations: 'Variation des comptes financiers',
      PreviousResult: 'Veille : {amount} écus · écart : {difference} écus',
      RegistryTotalsMismatch: 'Un bilan dont une section ne tombe pas sur son total ne peut pas être inscrit.',
    },
    en: {
      NotRecognised: 'This text is not recognised as financial statistics. Copy the whole page, from the “Financial statistics” title down to the recent events.',
      SeveralDays: 'This paste covers several days ({from} to {to}). In the game, choose that day\'s date to display a single day.',
      SectionMismatch: 'The accounts in the “{section}” section do not add up to its total: the paste may be cut off. Copy the whole page again.',
      ResultMismatch: 'Products minus expenses do not match the fluctuations in financial accounts: check the paste.',
      LivestockNotRecognised: 'This text is not recognised as the livestock page: it is left aside.',
      LabelsAsPasted: 'Account labels are shown as they were pasted.',
      Result: "Day's result: {amount} écus",
      Treasury: 'Treasury: {amount} écus',
      Products: 'Products',
      Expenses: 'Expenses',
      Fluctuations: 'Fluctuations in financial accounts',
      PreviousResult: 'Day before: {amount} écus · difference: {difference} écus',
      RegistryTotalsMismatch: 'A report with a section that does not add up to its total cannot be recorded.',
    },
  }

  it.each(['fr', 'en'])('%s : chaque texte de l’écran, mot pour mot', (lang) => {
    const f = finance(lang)
    expect(Object.fromEntries(Object.keys(screen[lang]).map(k => [k, norm(f[k])]))).toEqual(screen[lang])
  })

  it.each(['fr', 'en'])('%s : la clé TotalsMismatch n’existe pas', (lang) => {
    const f = finance(lang)
    // Témoin : la clé voisine, elle, existe.
    expect(f.RegistryTotalsMismatch).toBeTruthy()
    expect('TotalsMismatch' in f).toBe(false)
    expect(JSON.stringify(f)).not.toContain('"TotalsMismatch"')
  })

  it.each([
    ['fr', 'Le collage reste dans cette page et disparaît quand vous la quittez.'],
    ['en', 'The paste stays in this page and disappears when you leave it.'],
  ])('%s : l’introduction ne contient plus la phrase retirée', (lang, removed) => {
    const { Intro } = finance(lang)
    // Témoin : l'introduction existe et n'est pas vide.
    expect(typeof Intro).toBe('string')
    expect(Intro.length).toBeGreaterThan(0)
    expect(norm(Intro)).not.toContain(removed)
  })
})

describe('Règle 7 — chroniques', () => {
  const entry = id => whatsNew.find(e => e.id === id)
  const expected = {
    'finance-report': {
      scope: 'public',
      type: 'feature',
      fr: "Nouveau coffre pour les finances : le Bilan financier remet en ordre les comptes d'un jour du bureau du bailli, calcule le résultat du jour, et le scribe en dresse l'état.",
      en: "New chest for finances: the Financial Report puts back in order a day's accounts from the Sheriff's office, works out the day's result, and the scribe draws up the statement.",
    },
    // Lot 2 : texte validé par Greg au mot près (échange 45 C, 46).
    'finance-register-record': {
      scope: 'private',
      type: 'feature',
      fr: 'Le bailli peut inscrire le bilan du jour au Registre financier, que le dirigeant peut consulter : les comptes jour après jour, la courbe de la trésorerie et les bilans de mi-mandat et de fin de mandat.',
      en: "The Sheriff can record the day's report in the Financial Register, which the leader can consult: the accounts day by day, the treasury curve and the mid-term and end-of-term reports.",
    },
  }
  it('finance-register-record est publiée au lot 2, une seule fois', () => {
    expect(whatsNew.filter(e => e.id === 'finance-register-record')).toHaveLength(1)
  })

  it.each(Object.keys(expected))('%s : portée, type et textes fr et en', (id) => {
    const e = entry(id)
    expect(e).toBeTruthy()
    expect({ scope: e.scope, type: e.type, fr: norm(e.fr), en: norm(e.en) }).toEqual(expected[id])
  })
})
