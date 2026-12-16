import { describe, it, expect } from 'vitest'
import { splitInventory } from '@/modules/inventoryColumns'

const group = (key, count) => [key, Array.from({ length: count }, (_, i) => ({ name: `${key}-${i}`, quantity: 1 }))]
const names = parts => parts.flatMap(part => part.items.map(item => item.name))
const TOP = { left: 230, right: 330 }

describe('splitInventory : la liste du Bilan sur deux colonnes', () => {
  it('un petit inventaire reste tout entier à gauche', () => {
    const { left, right } = splitInventory([group('food', 1), group('misc', 1)], TOP)
    expect(left.map(part => part.key)).toEqual(['food', 'misc'])
    expect(right).toEqual([])
  })

  it('un inventaire plus long déborde à droite, sans perdre ni déplacer un article', () => {
    const groups = [group('food', 12), group('tools', 9), group('clothes', 10)]
    const { left, right } = splitInventory(groups, TOP)
    expect(left.length).toBeGreaterThan(0)
    expect(right.length).toBeGreaterThan(0)
    expect([...names(left), ...names(right)]).toEqual(groups.flatMap(([, items]) => items.map(item => item.name)))
  })

  it('la gauche se remplit d\'abord : cinq, deux et deux articles donnent deux catégories à gauche, une à droite', () => {
    const { left, right } = splitInventory([group('food', 5), group('tools', 2), group('clothes', 2)], TOP)
    expect(left.map(part => part.key)).toEqual(['food', 'tools'])
    expect(right.map(part => part.key)).toEqual(['clothes'])
  })

  it('une très grande catégorie se partage : la suite est marquée, le total reste celui de la catégorie', () => {
    const { left, right } = splitInventory([group('food', 40)], TOP)
    expect(left).toHaveLength(1)
    expect(right).toHaveLength(1)
    expect(left[0].continued).toBe(false)
    expect(right[0].continued).toBe(true)
    expect(left[0].count).toBe(40)
    expect(left[0].items.length + right[0].items.length).toBe(40)
    expect(Math.min(left[0].items.length, right[0].items.length)).toBeGreaterThanOrEqual(3)
  })

  it('une catégorie de cinq articles ne se partage jamais', () => {
    const { left, right } = splitInventory([group('food', 5)], { left: 230, right: 0 })
    expect([...left, ...right]).toHaveLength(1)
  })

  it('sans article, rien à ranger', () => {
    expect(splitInventory([], TOP)).toEqual({ left: [], right: [] })
  })
})
