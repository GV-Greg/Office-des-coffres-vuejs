// Cinq pages publiques du site construit, API simulée : chacune s'affiche, sans erreur en console, et axe-core n'y
// trouve rien de nouveau par rapport à `axe.baseline.json`. Le contraste est laissé à `contraste.pw.js`, qui le
// mesure contre le fond réellement peint (voir l'en-tête de textContrast.mjs) : la règle d'axe est éteinte ici.
import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { readFileSync, writeFileSync } from 'node:fs'
import { nouveautes, resumer } from './axeReference.mjs'

const REFERENCE = new URL('./axe.baseline.json', import.meta.url)
const NOTE = "Défauts d'accessibilité connus, par page et par règle (nombre d'éléments). Voir docs/CONTROLES.md : l'agrandir est une décision de Greg."
const ACTUALISER = process.env.ACTUALISER_REFERENCE_AXE === '1'

// Le repère dit que la page voulue est là : une structure, pas un texte, qui changerait au fil des retouches.
const PAGES = [
  { chemin: '/', repere: 'main h1 img' },
  { chemin: '/app/secu/guet', repere: 'main textarea' },
  { chemin: '/app/eco/mines', repere: 'main textarea' },
  { chemin: '/login', repere: 'main input[type="password"]' },
  { chemin: '/legal/privacy', repere: '[data-testid="privacy-policy-content"]' },
]

const releves = {}
const details = {}

async function preparer(page) {
  await page.route(/\/api\/v1\//, (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: route.request().url().includes('/map') ? '[]' : '{}',
  }))
  // Choix des cookies déjà enregistré : la bannière ne couvre pas la page analysée.
  await page.addInitScript(() => localStorage.setItem('cookie-consent', JSON.stringify({ preferences: false, choiceMadeAt: Date.now() })))
}

for (const { chemin, repere } of PAGES) {
  test(`${chemin} : s'affiche, sans erreur en console, sans défaut d'accessibilité nouveau`, async ({ page }) => {
    const erreurs = []
    page.on('console', (message) => message.type() === 'error' && erreurs.push(message.text()))
    page.on('pageerror', (erreur) => erreurs.push(erreur.message))
    await preparer(page)

    await page.goto(chemin, { waitUntil: 'networkidle' })
    await expect(page.locator(repere).first()).toBeVisible()
    expect(new URL(page.url()).pathname.startsWith(chemin)).toBe(true)
    // L'écran de chargement retiré : l'analyse porte sur la page.
    await expect(page.locator('div.fixed.inset-0[role="status"]')).toHaveCount(0)

    const { violations } = await new AxeBuilder({ page }).disableRules(['color-contrast']).analyze()
    releves[chemin] = resumer(violations)
    details[chemin] = violations.map((v) => ({ regle: v.id, gravite: v.impact, aide: v.helpUrl, elements: v.nodes.map((n) => n.target.join(' ')) }))

    expect(erreurs, 'erreurs en console').toEqual([])
    if (!ACTUALISER) {
      const reference = JSON.parse(readFileSync(REFERENCE, 'utf-8')).pages[chemin]
      expect(nouveautes(reference, violations), "défauts d'accessibilité nouveaux").toEqual([])
    }
  })
}

test.afterAll(() => {
  if (process.env.RAPPORTS) writeFileSync(`${process.env.RAPPORTS}/axe.json`, JSON.stringify(details, null, 2) + '\n')
  if (ACTUALISER) writeFileSync(`${process.env.RAPPORTS ?? '.'}/axe.baseline.json`, JSON.stringify({ note: NOTE, pages: releves }, null, 2) + '\n')
})
