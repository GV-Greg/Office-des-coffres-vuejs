// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { availableOf, isComplete, reservedTotals, shortages, withReserve } from '../../src/modules/inventoryReserves'
import { exportInventoryToBBCode } from '../../src/modules/inventoryBBcode'

/* Le calcul des réserves et leur place dans le message du forum. */
const PAIN = 'Miches de pain'
const VIANDE = 'Morceaux de viande'
const stock = [{ name: PAIN, quantity: 596 }, { name: VIANDE, quantity: 121 }]
const army = { id: 1, name: 'Armée', items: [{ name: PAIN, quantity: 200 }, { name: VIANDE, quantity: 50 }] }
const war = { id: 2, name: 'Guerre', items: [{ name: PAIN, quantity: 396 }] }

describe('réserves — calcul', () => {
  it('additionne les quantités de toutes les réserves, par objet', () => {
    expect([...reservedTotals([army, war])]).toEqual([[PAIN, 596], [VIANDE, 50]])
    expect(reservedTotals(null).size).toBe(0)
  })

  it('la somme peut atteindre le stock, jamais le dépasser ; un objet absent vaut 0', () => {
    expect(shortages([army, war], stock)).toEqual([])
    const more = { id: 3, name: 'Royaume', items: [{ name: PAIN, quantity: 1 }, { name: 'Épée', quantity: 2 }] }
    expect(shortages([army, war, more], stock)).toEqual([{ item: 'Épée', reserved: 2, stock: 0 }, { item: PAIN, reserved: 597, stock: 596 }])
  })

  it('une réserve ne répond pas d\'un dépassement qui ne concerne aucun de ses objets', () => {
    const low = [{ name: PAIN, quantity: 596 }, { name: VIANDE, quantity: 10 }]
    expect(shortages([army, war], low)).toHaveLength(1)
    expect(shortages([army, war], low, war.items)).toEqual([])
  })

  it('une réserve modifiée remplace son ancienne version, elle ne s\'y ajoute pas', () => {
    expect(reservedTotals(withReserve([army, war], { ...army, items: [{ name: PAIN, quantity: 10 }] })).get(PAIN)).toBe(406)
    expect(withReserve([army], { id: null, name: 'Neuve', items: [] })).toHaveLength(2)
  })

  it('le disponible ne descend pas sous zéro', () => {
    expect(availableOf(596, 200)).toBe(396)
    expect(availableOf(150, 200)).toBe(0)
  })

  it.each([
    ['nom vide', { name: '  ', items: [{ name: PAIN, quantity: 1 }] }],
    ['aucun objet', { name: 'Armée', items: [] }],
    ['objet non choisi', { name: 'Armée', items: [{ name: '', quantity: 1 }] }],
    ['quantité nulle', { name: 'Armée', items: [{ name: PAIN, quantity: 0 }] }],
    ['quantité à virgule', { name: 'Armée', items: [{ name: PAIN, quantity: 1.5 }] }],
    ['objet en double', { name: 'Armée', items: [{ name: PAIN, quantity: 1 }, { name: PAIN, quantity: 2 }] }],
  ])('saisie incomplète : %s', (_, reserve) => {
    expect(isComplete(reserve)).toBe(false)
    expect(isComplete(army)).toBe(true)
  })
})

describe('réserves — message du forum (français fixe)', () => {
  const build = options => exportInventoryToBBCode(stock, () => 'alimentation', {
    categoryKeys: ['alimentation'], getCategoryLabel: () => 'Alimentation', options: { qtyFormat: 'prefix', ...options },
  })

  it('avec les réserves : le détail sur chaque objet réservé, puis une ligne par réserve à la fin', () => {
    const bbcode = build({ reserves: [army] })
    expect(bbcode).toContain('596 Miches de pain (réservé : 200, disponible : 396)')
    expect(bbcode).toContain('[b]Réserves[/b]')
    expect(bbcode).toContain('Armée : 200 Miches de pain, 50 Morceaux de viande')
    expect(bbcode.indexOf('[b]Réserves[/b]')).toBeGreaterThan(bbcode.indexOf('Alimentation'))
  })

  it('un objet sans réserve garde sa ligne', () => {
    expect(build({ reserves: [war] })).toContain('[b]121 Morceaux de viande[/b]')
  })

  it('sans les réserves, rien n\'en paraît', () => {
    expect(build({})).not.toMatch(/réserv|disponible/i)
    expect(build({ reserves: [] })).toBe(build({}))
  })
})
