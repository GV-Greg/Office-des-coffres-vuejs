// Au téléphone (375 px) : aucune page ne déborde en largeur, et la barre du haut tient sur une ligne sans chevauchement, sans
// compte comme avec un compte d'administrateur au long pseudo. Puis la barre complète, au premier pixel de son seuil (1280).
import { test, expect } from '@playwright/test'
import { preparer } from './preparer.mjs'

const COMPTE = {
  id: 1,
  email: 'essai@example.test',
  is_admin: true,
  characters: [
    { id: 1, pseudo: 'Brunehaut_de_Lapin', is_validated: true },
    { id: 2, pseudo: 'Buldo', is_validated: true },
  ],
}

const PAGES = ['/', '/app/', '/app/secu/guet', '/app/eco/mines', '/login', '/legal/privacy']

const deborde = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

// Les éléments de la barre qui se recouvrent ou sortent de l'écran, et ceux de moins de 44 px de haut.
const defautsDeBarre = (page, selecteur) => page.evaluate((s) => {
  const elements = [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null)
    .map((e) => ({ nom: e.getAttribute('aria-label') || e.textContent.trim(), rect: e.getBoundingClientRect() }))
  const defauts = []
  for (const [i, a] of elements.entries()) {
    if (a.rect.right > window.innerWidth + 0.5 || a.rect.left < -0.5) defauts.push(`${a.nom} : hors de l'écran`)
    if (a.rect.height < 44) defauts.push(`${a.nom} : ${a.rect.height} px de haut`)
    for (const b of elements.slice(i + 1)) {
      if (a.rect.left < b.rect.right - 0.5 && b.rect.left < a.rect.right - 0.5 && a.rect.top < b.rect.bottom - 0.5 && b.rect.top < a.rect.bottom - 0.5) {
        defauts.push(`${a.nom} recouvre ${b.nom}`)
      }
    }
  }
  return { nombre: elements.length, defauts }
}, selecteur)

test.describe('téléphone', () => {
  test.use({ viewport: { width: 375, height: 812 } })

  for (const chemin of PAGES) {
    test(`${chemin} : la page ne déborde pas en largeur`, async ({ page }) => {
      await preparer(page)
      await page.goto(chemin, { waitUntil: 'networkidle' })
      await expect(page.locator('div.fixed.inset-0[role="status"]')).toHaveCount(0)

      expect(await deborde(page)).toBeLessThanOrEqual(0)
    })
  }

  test('/app/ avec un compte : la barre tient, le menu s\'ouvre et la page ne déborde pas', async ({ page }) => {
    await preparer(page, { compte: COMPTE })
    await page.goto('/app/', { waitUntil: 'networkidle' })

    expect(await defautsDeBarre(page, 'header nav > a, header nav > div > div > button, header nav > button')).toEqual({ nombre: 4, defauts: [] })
    expect(await deborde(page)).toBeLessThanOrEqual(0)

    await page.getByTestId('navbar-menu-toggle').click()
    await expect(page.getByTestId('navbar-menu')).toBeVisible()
    expect(await defautsDeBarre(page, '#navbar-menu a, #navbar-menu button')).toEqual({ nombre: 5, defauts: [] })
    expect(await deborde(page)).toBeLessThanOrEqual(0)
  })
})

test.describe('barre complète, au seuil', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  for (const [nom, compte] of [['sans compte', undefined], ['administrateur avec un compte', COMPTE]]) {
    test(`${nom} : la barre tient sans chevauchement`, async ({ page }) => {
      await preparer(page, { compte })
      await page.goto('/app/', { waitUntil: 'networkidle' })

      await expect(page.getByTestId('navbar-menu-toggle')).toHaveCount(0)
      const { defauts } = await defautsDeBarre(page, 'header nav a, header nav button:not([role="option"])')
      expect(defauts).toEqual([])
      expect(await deborde(page)).toBeLessThanOrEqual(0)
    })
  }
})
