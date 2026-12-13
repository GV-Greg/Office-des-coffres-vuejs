import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  ITEM_ICON_REF_REGEX, ITEM_ICON_REF_MAX, isIconRef, itemIconUrl, cleanIcons,
} from '../../src/modules/itemIcons'
import { exportInventoryToBBCode } from '../../src/modules/inventoryBBcode'
import { fetchItemIcons, clearItemIconCache } from '../../src/use/itemIconsApi'
import { http } from '../../src/api.js'

/*
  Icônes d'items, lot 2 : les références en texte (variante `1089_2`, code `PainDEpice`) en plus des numéros entiers.
*/
vi.mock('../../src/api.js', () => ({ http: { get: vi.fn() } }))

const BASE = 'https://lesroyaumes.cdn.oxv.fr/images/items/'

beforeEach(() => {
  vi.clearAllMocks()
  clearItemIconCache()
})

describe('A. isIconRef — la forme d\'une référence', () => {
  it('admet un numéro, un numéro et sa variante, un code qui commence par une lettre', () => {
    for (const ok of ['1089', '1', '1089_2', '1_1', '10_20', 'PainDEpice', 'Pain_2b', 'a', 'A1_b_']) {
      expect(isIconRef(ok), ok).toBe(true)
      expect(ITEM_ICON_REF_REGEX.test(ok), ok).toBe(true)
    }
  })

  it('limite à 40 caractères : 40 passe, 41 non', () => {
    expect(ITEM_ICON_REF_MAX).toBe(40)
    expect(isIconRef('a'.repeat(40))).toBe(true)
    expect(isIconRef('a'.repeat(41))).toBe(false)
    expect(isIconRef('1'.repeat(40))).toBe(true)
    expect(isIconRef('1'.repeat(41))).toBe(false)
    expect(isIconRef('1_' + '2'.repeat(38))).toBe(true)
    expect(isIconRef('1_' + '2'.repeat(39))).toBe(false)
  })

  it('refuse un zéro en tête, une variante à zéro, à zéro en tête ou vide', () => {
    for (const bad of ['089', '007', '0', '1089_0', '1089_02', '1089_', '_2', '1089_2_3']) {
      expect(isIconRef(bad), bad).toBe(false)
    }
  })

  it('refuse chiffre puis lettres, espace, tiret, point, accent, barre oblique, texte vide', () => {
    for (const bad of ['12ab', '1089 2', ' PainDEpice', 'PainDEpice ', 'Pain-2', 'Pain.png', '1089.5', 'Pâté', 'Épice', 'a/b', '../x', '', '_abc']) {
      expect(isIconRef(bad), JSON.stringify(bad)).toBe(false)
    }
  })

  it('refuse tout ce qui n\'est pas un texte', () => {
    for (const bad of [1089, 50, 0, 1.5, null, undefined, {}, [], ['50'], true, NaN]) {
      expect(isIconRef(bad), String(bad)).toBe(false)
    }
  })
})

describe('B. itemIconUrl — l\'adresse', () => {
  it('écrit la référence entière pour un entier et pour un texte admis', () => {
    expect(itemIconUrl(50)).toBe(`${BASE}item50.png`)
    expect(itemIconUrl('1089_2')).toBe(`${BASE}item1089_2.png`)
    expect(itemIconUrl('PainDEpice')).toBe(`${BASE}itemPainDEpice.png`)
    expect(itemIconUrl('1089')).toBe(`${BASE}item1089.png`)
  })

  it('revérifie la référence : un texte de forme non admise donne null', () => {
    for (const bad of ['1089_2][/img]', '../x', '50.png?x=1', '1089_2 ', '089', '1089_0', '12ab', '', 'a'.repeat(41)]) {
      expect(itemIconUrl(bad), JSON.stringify(bad)).toBeNull()
    }
  })

  it('refuse zéro, négatif, décimal, null, undefined', () => {
    for (const bad of [0, -1, -50, 1.5, 0.5, null, undefined, NaN, Infinity]) {
      expect(itemIconUrl(bad), String(bad)).toBeNull()
    }
  })
})

describe('C. cleanIcons — la réponse du serveur ne passe pas telle quelle', () => {
  it('garde les entiers positifs de rawIcons et les textes admis de rawRefs, rien d\'autre', () => {
    const out = cleanIcons(
      { A: 50, B: '51', C: 0, D: -3, E: 1.5, F: '1089_2', G: null },
      { Capes: '1089_2', Pains: 'PainDEpice', Piege: '1089_2][/img]', Zero: '089', Nombre: 1089, Vide: '', Nul: null, Chemin: '../x' },
    )
    expect(out).toEqual({ A: 50, Capes: '1089_2', Pains: 'PainDEpice' })
  })

  it('sans second argument, ou avec un second argument qui n\'est pas un objet : comme avant', () => {
    const raw = { A: 50, B: '51', C: 0, H: 52 }
    expect(cleanIcons(raw)).toEqual({ A: 50, H: 52 })
    for (const second of [undefined, null, 'PainDEpice', 5, true, ['1089_2'], []]) {
      expect(cleanIcons(raw, second), JSON.stringify(second)).toEqual({ A: 50, H: 52 })
    }
    expect(cleanIcons(null, { X: '1089_2' })).toEqual({ X: '1089_2' })
  })

  it('un nom présent dans les deux garde l\'entier de rawIcons', () => {
    expect(cleanIcons({ A: 50 }, { A: '1089_2', B: 'Code' })).toEqual({ A: 50, B: 'Code' })
  })

  it('un nom présent dans les deux, dont l\'entier est refusé, prend la référence de rawRefs', () => {
    expect(cleanIcons({ A: 0 }, { A: '1089_2' })).toEqual({ A: '1089_2' })
  })
})

describe('C. fetchItemIcons — lit icon_refs', () => {
  const reply = (icons, icon_refs) => Promise.resolve({ data: { success: true, icons, icon_refs } })

  it('rend les références en texte à côté des entiers', async () => {
    http.get.mockImplementation(() => reply({ 'Miches de pain': 50 }, { Capes: '1089_2', "Pains d'épices": 'PainDEpice' }))
    const out = await fetchItemIcons(['Miches de pain', 'Capes', "Pains d'épices", 'Inconnu'])
    expect(http.get).toHaveBeenCalledTimes(1)
    expect(out).toEqual({ 'Miches de pain': 50, Capes: '1089_2', "Pains d'épices": 'PainDEpice' })
  })

  it('ne garde pas une référence piégée dans icon_refs', async () => {
    http.get.mockImplementation(() => reply({}, { Capes: '1089_2][/img]', Pains: '../x', Bon: '1089_2', Zero: '089' }))
    expect(await fetchItemIcons(['Capes', 'Pains', 'Bon', 'Zero'])).toEqual({ Bon: '1089_2' })
  })

  it('une réponse sans icon_refs reste lue', async () => {
    http.get.mockImplementation(() => reply({ A: 1 }, undefined))
    expect(await fetchItemIcons(['A'])).toEqual({ A: 1 })
  })

  it('la mémoire de la page vaut aussi pour les références en texte', async () => {
    http.get.mockImplementation(() => reply({}, { Capes: '1089_2' }))
    expect(await fetchItemIcons(['Capes', 'Autre'])).toEqual({ Capes: '1089_2' })
    expect(http.get).toHaveBeenCalledTimes(1)
    http.get.mockClear()
    expect(await fetchItemIcons(['Capes', 'Autre'])).toEqual({ Capes: '1089_2' })
    expect(http.get).not.toHaveBeenCalled()
  })

  it('ne redemande que les noms nouveaux, références en texte comprises', async () => {
    http.get.mockImplementation(() => reply({}, { Capes: '1089_2', Pains: 'PainDEpice' }))
    await fetchItemIcons(['Capes'])
    http.get.mockClear()
    expect(await fetchItemIcons(['Capes', 'Pains'])).toEqual({ Capes: '1089_2', Pains: 'PainDEpice' })
    expect(http.get).toHaveBeenCalledTimes(1)
    expect(http.get.mock.calls[0][1].params.names).toEqual(['Pains'])
  })
})

describe('D. exportInventoryToBBCode — références en texte', () => {
  const items = [
    { quantity: 4, name: 'Capes' },
    { quantity: 12, name: "Pains d'épices" },
    { quantity: 175, name: 'Miches de pain' },
    { quantity: 3, name: 'Cailloux' },
  ]
  const run = icons => exportInventoryToBBCode(items, () => 'divers', {
    categoryKeys: ['divers'],
    getCategoryLabel: () => 'Divers',
    options: { qtyFormat: 'suffix', icons },
  })

  it('une variante et un code reçoivent leur [img] dans le gras, devant le texte, comme un numéro', () => {
    const out = run({ Capes: '1089_2', "Pains d'épices": 'PainDEpice', 'Miches de pain': 50 })
    expect(out).toContain(`[*][b][img]${BASE}item1089_2.png[/img] Capes (x4)[/b]`)
    expect(out).toContain(`[*][b][img]${BASE}itemPainDEpice.png[/img] Pains d'épices (x12)[/b]`)
    expect(out).toContain(`[*][b][img]${BASE}item50.png[/img] Miches de pain (x175)[/b]`)
    expect(out).toContain('[*][b]Cailloux (x3)[/b]')
    expect(out.match(/\[img\]https:\/\/lesroyaumes\.cdn\.oxv\.fr/g)).toHaveLength(3)
  })

  it('fonctionne aussi avec le nombre devant', () => {
    const out = exportInventoryToBBCode(items, () => 'divers', {
      categoryKeys: ['divers'], getCategoryLabel: () => 'Divers', options: { qtyFormat: 'prefix', icons: { Capes: '1089_2' } },
    })
    expect(out).toContain(`[*][b][img]${BASE}item1089_2.png[/img] 4 Capes[/b]`)
  })

  it('une référence en texte de forme non admise ne s\'écrit jamais en adresse : la ligne sort sans [img]', () => {
    for (const bad of ['1089_2][/img]', '../x', '50.png?x=1', '1089_2 ', '089', '1089_0']) {
      const out = run({ Capes: bad })
      expect(out, bad).not.toMatch(/\[b\]\[img\]/)
      expect(out, bad).not.toContain('cdn.oxv.fr')
      expect(out, bad).toContain('[*][b]Capes (x4)[/b]')
    }
  })

  it('témoin : une référence admise à côté d\'une refusée, seule la bonne ligne a son [img]', () => {
    const out = run({ Capes: '1089_2][/img]', "Pains d'épices": 'PainDEpice' })
    expect(out.match(/\[img\]https:\/\/lesroyaumes\.cdn\.oxv\.fr/g)).toHaveLength(1)
    expect(out).toContain('[*][b]Capes (x4)[/b]')
    expect(out).toContain(`[img]${BASE}itemPainDEpice.png[/img]`)
  })
})
