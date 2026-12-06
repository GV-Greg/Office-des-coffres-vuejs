// La mesure de contraste existante (textContrast.mjs), lancée avec les autres contrôles du navigateur.
import { test, expect } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { comparerContraste, lireReference, releverContraste } from './textContrast.mjs'

test("contraste : l'ensemble des textes sous le seuil ou non mesurables est celui de la référence", async ({ browser, baseURL }) => {
  test.setTimeout(180_000)
  const releve = await releverContraste(browser, baseURL)
  if (process.env.RAPPORTS) writeFileSync(`${process.env.RAPPORTS}/contraste.json`, JSON.stringify(releve, null, 2) + '\n')

  expect(comparerContraste(lireReference(), releve)).toEqual([])
})
