// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { readLocale } from '../helpers/readLocale.js'

/*
  Les Réserves dans la politique de confidentialité et dans « Vos données » : les textes validés (règle 5 du fichier de comportement), en
  français ET en anglais. Un passage « ajouté » se vérifie contenu dans le texte en ligne ; ce qui ne devait pas disparaître reste là.

  Lecture par fs : un import de fr.json est précompilé par le plugin vue-i18n et rend undefined.
*/
const locale = lang => readLocale(lang)

const RESERVES_ENTRY = {
  fr: {
    label: 'Vos réserves',
    text: 'avec un compte seulement : le nom que vous donnez à chaque réserve, les objets et les quantités mises de côté, chiffrés en base de données, et son état (active ou désactivée), ainsi que ses dates de création et de dernière modification. Une réserve personnelle est rattachée à votre personnage et supprimée avec lui. Une réserve de ville ou de province est rattachée au poste : elle peut être désactivée, jamais supprimée, et elle est transmise à votre successeur ; l\'Office n\'enregistre pas qui l\'a créée ou modifiée. Une inscription au Registre des stocks garde aussi des réserves, chiffrées : celles qui sont actives à ce moment-là pour une inscription du jour, celles que vous indiquez pour une inscription à une date passée. Comme pour l\'inventaire, le rédacteur de l\'inscription est enregistré.',
  },
  en: {
    label: 'Your reserves',
    text: 'with an account only: the name you give each reserve, the items and the quantities set aside, encrypted in the database, and its state (active or deactivated), together with the dates it was created and last changed. A personal reserve is linked to your character and deleted with it. A city or province reserve is linked to the office: it can be deactivated, never deleted, and it is handed on to your successor; the Office does not record who created or changed it. An entry in the Stock Registry also keeps reserves, encrypted: those active at that moment for an entry made for the current day, those you enter for an entry made for a past date. As with the inventory, the author of the entry is recorded.',
  },
}

const NOTE = {
  fr: ['Les réglages, les inventaires et les réserves d\'une ville ou d\'une province sont des données du poste', 'ne permet de consulter vos inventaires, vos réserves ni vos réglages'],
  en: ['City and province settings, inventories and reserves are office data', 'lets anyone view your inventories, your reserves or your settings'],
}

const DURATIONS = {
  fr: ['vos réglages, vos réserves et votre inventaire personnels sont conservés', 'Les réglages, les réserves et l\'inventaire d\'une ville ou d\'une province sont conservés'],
  en: ['your personal settings, reserves and inventory are kept', 'A city\'s or a province\'s settings, reserves and inventory are kept'],
}

const HOLDERS = {
  fr: ['votre inventaire et vos réserves personnels, vous seul', 'L\'inventaire, les réserves et les réglages d\'une ville', 'L\'inventaire, les réserves et les réglages d\'une province'],
  en: ['your personal inventory and reserves, you alone', 'A city\'s inventory, reserves and settings', 'A province\'s inventory, reserves and settings'],
}

// Les anciennes formulations, sans les réserves, ne doivent plus rester seules.
const OLD = {
  fr: {
    note: 'Aucune interface d\'administration du site ne permet de consulter vos inventaires ni vos réglages',
    duration: 'vos réglages et votre inventaire personnels sont conservés',
    holders: 'L\'inventaire et les réglages d\'une ville',
  },
  en: {
    note: 'lets anyone view your inventories or your settings',
    duration: 'your personal settings and inventory are kept',
    holders: 'A city\'s inventory and settings',
  },
}

describe.each(['fr', 'en'])('Politique de confidentialité, les réserves (%s)', lang => {
  it('§ 3 : une entrée « Vos réserves » vient juste après l\'inventaire comtal, et dit tout ce qui est conservé', () => {
    const fields = locale(lang).Legal.Privacy.Section3.InventoryFields
    expect(fields).toHaveLength(6)
    const [, , , , province, reserves] = fields
    expect(province.Label).toBe(lang === 'fr' ? 'Inventaire comtal' : 'County inventory')
    expect(reserves.Label).toBe(RESERVES_ENTRY[lang].label)
    expect(reserves.Text).toBe(RESERVES_ENTRY[lang].text)
    expect(fields.filter(field => field.Label === RESERVES_ENTRY[lang].label)).toHaveLength(1)
  })

  it('§ 3 : la note des données du poste et la phrase d\'accès de l\'éditeur nomment les réserves', () => {
    const note = locale(lang).Legal.Privacy.Section3.InventoryNote
    for (const passage of NOTE[lang]) expect(note, passage).toContain(passage)
    expect(note).not.toContain(OLD[lang].note)
  })

  it('§ 5 : les durées de conservation nomment les réserves, pour le personnel et pour le poste', () => {
    const duration = locale(lang).Legal.Privacy.Section5.Inventory
    for (const passage of DURATIONS[lang]) expect(duration, passage).toContain(passage)
    expect(duration).not.toContain(OLD[lang].duration)
  })

  it('§ 6 : les destinataires nomment les réserves, pour vous seul, la ville et la province', () => {
    const holders = locale(lang).Legal.Privacy.Section6.InventoryHolders
    for (const passage of HOLDERS[lang]) expect(holders, passage).toContain(passage)
    expect(holders).not.toContain(OLD[lang].holders)
  })
})

describe.each(['fr', 'en'])('« Vos données », les réserves (%s)', lang => {
  const SAISIE_BILAN = {
    fr: 'Avec un compte, vous pouvez aussi créer des réserves : un nom et des quantités par objet.',
    en: 'With an account, you can also create reserves: a name and quantities per item.',
  }
  const SUPPRESSION_BILAN = {
    fr: 'Vos réserves personnelles suivent la première règle, celles de ville et de province la seconde ; aucune n\'a de bouton de suppression, une réserve se désactive.',
    en: 'Your personal reserves follow the first rule, city and province reserves the second; none has a delete button, a reserve is deactivated.',
  }
  const SAISIE_REGISTRE = {
    fr: 'Le registre enregistre l\'inventaire que vous avez déjà collé dans le Bilan des stocks. Une seule saisie lui est propre, facultative : les réserves de ce jour-là, quand vous choisissez une date passée.',
    en: 'The registry records the inventory you have already pasted in the Stock Report. Only one input is specific to it, and it is optional: the reserves of that day, when you choose a past date.',
  }
  const ENREGISTRE_REGISTRE = {
    fr: 'L\'inscription garde aussi, chiffrées, des réserves : celles qui sont actives à ce moment-là pour une inscription du jour, celles que vous indiquez pour une date passée.',
    en: 'The entry also keeps reserves, encrypted: those active at that moment for an entry made for the current day, those you enter for a past date.',
  }
  const ANCIENNE_SAISIE = { fr: 'Aucune saisie spécifique', en: 'No specific input' }

  it('Bilan, saisie : la phrase des réserves est ajoutée à la fin', () => {
    const { Input } = locale(lang).Legal.Data.Inventory
    expect(Input.endsWith(SAISIE_BILAN[lang])).toBe(true)
    expect(Input.length).toBeGreaterThan(SAISIE_BILAN[lang].length)
  })

  it('Bilan, à quoi sert un compte : les réglages partout, le dernier inventaire dans la Balance', () => {
    const { Purpose } = locale(lang).Legal.Data.Inventory
    expect(Purpose).toContain(lang === 'fr'
      ? 'un compte permet de retrouver vos réglages d\'un appareil à l\'autre, et de reprendre votre dernier inventaire dans la Balance des stocks.'
      : 'an account lets you find your settings from one device to another, and load your last inventory in the Stock Balance.')
  })

  it('Bilan, suppression : la phrase des réserves est ajoutée à la fin', () => {
    const { Deletion } = locale(lang).Legal.Data.Inventory
    expect(Deletion.endsWith(SUPPRESSION_BILAN[lang])).toBe(true)
    expect(Deletion.length).toBeGreaterThan(SUPPRESSION_BILAN[lang].length)
  })

  it('Registre, saisie : la phrase remplace « Aucune saisie spécifique… », la suite ne change pas', () => {
    const { Input } = locale(lang).Legal.Data.InventoryRegistry
    expect(Input.startsWith(SAISIE_REGISTRE[lang])).toBe(true)
    expect(Input).not.toContain(ANCIENNE_SAISIE[lang])
    expect(Input).toContain(lang === 'fr' ? 'Inscrire au registre' : 'Save to registry')
    expect(Input).toContain(lang === 'fr' ? 'jusqu\'à 14 jours avant le début de votre mandat' : 'up to 14 days before the start of your term')
  })

  it('Registre, enregistré : la phrase des réserves est ajoutée à la fin', () => {
    const { Stored } = locale(lang).Legal.Data.InventoryRegistry
    expect(Stored.endsWith(ENREGISTRE_REGISTRE[lang])).toBe(true)
    expect(Stored.length).toBeGreaterThan(ENREGISTRE_REGISTRE[lang].length)
  })
})
