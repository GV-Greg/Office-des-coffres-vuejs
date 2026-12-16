// @vitest-environment node
import { describe, it, expect } from 'vitest'
import whatsNew from '../../src/data/whatsNew.json'

/*
  La chronique de l'Office annonce les Réserves, pour qui a un compte (`scope: private`) : le texte validé, en français ET en anglais.
  L'entrée est retrouvée par son identifiant : une annonce future peut parler des réserves à son tour.
*/
const FR = 'Le Bilan des stocks accueille les Réserves : mettez de côté ce qui est destiné, par exemple, aux armées, à un stock pour votre royaume ou à toute autre réserve, et voyez d\'un coup d\'œil ce qui reste du stock provincial.'
const EN = 'The Stock Report welcomes Reserves: set aside what is meant, for example, for the armies, for a stock for your kingdom or for any other reserve, and see at a glance what remains of the provincial stock.'

describe('Chronique de l\'Office — les Réserves', () => {
  const entry = whatsNew.find(item => item.id === 'inventory-reserves')

  it('le texte français est celui qui a été validé', () => {
    expect(entry.fr).toBe(FR)
  })

  it('le texte anglais est celui qui a été validé', () => {
    expect(entry.en).toBe(EN)
  })

  it('elle est réservée à qui a un compte', () => {
    expect(entry.scope).toBe('private')
  })
})
