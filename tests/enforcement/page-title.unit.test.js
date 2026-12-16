// @vitest-environment node
// Le titre principal des pages de module (Greg, 12/12/2026) : un h1, une seule taille, la teinte foncée du module, à 4,5:1
// au moins sur la carte dans les deux thèmes. Le contrôle de contraste du navigateur ne voit que les pages publiques sans
// compte : la teinte se vérifie donc ici, contre les deux fonds de `.page-card`.
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import colors from 'tailwindcss/colors'

const SRC = resolve(__dirname, '../../src')
const lire = (chemin) => readFileSync(join(SRC, chemin), 'utf-8')
const style = lire('assets/style.css')

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contraste = (a, b) => {
  const [haut, bas] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (haut + 0.05) / (bas + 0.05)
}

// Carte des pages /app/* : bg-slate-50, et bg-gray-200 en thème sombre.
const CARTES = [colors.slate[50], colors.gray[200]]
const TEINTES = { 'title-eco': 'yellow', 'title-secu': 'rose', 'title-anim': 'teal', 'title-province': 'violet', 'title-profil': 'slate' }

describe('titre principal des pages de module', () => {
  it('a une seule taille : 3xl, 4xl dès laptop', () => {
    const [, regle] = style.match(/\.page-title \{\s*@apply ([^;]+);/)
    expect(regle.split(/\s+/)).toEqual(expect.arrayContaining(['bg-none', 'text-3xl', 'laptop:text-4xl']))
  })

  // Exception acceptée par Greg (13/12/2026) : l'Économie en 600, le jaune de son menu, SOUS les 3:1 d'un grand texte
  // (2,81 et 2,37). Le plancher 2,3 empêche d'éclaircir davantage. Les autres gardent 800 et 4,5:1.
  it.each(Object.entries(TEINTES))('%s porte la teinte de son module, au contraste convenu dans les deux thèmes', (classe, teinte) => {
    const [cran, seuil] = classe === 'title-eco' ? [600, 2.3] : [800, 4.5]
    expect(style).toMatch(new RegExp(`\\.${classe} \\{\\s*@apply text-${teinte}-${cran};`))
    for (const carte of CARTES) expect(contraste(colors[teinte][cran], carte)).toBeGreaterThanOrEqual(seuil)
  })

  // Exceptions acceptées par Greg (16/12/2026), sous les 4,5:1 d'un petit texte. Le plancher empêche d'éclaircir davantage.
  it('les titres de catégorie du Bilan des stocks prennent le jaune du titre (2,81 et 2,37)', () => {
    const [, titre] = lire('views/modules/economy/EconomyInventory.vue').match(/<h3\b([\s\S]*?)>\s*</)
    expect(titre).toContain("'text-yellow-600 dark:text-yellow-600'")
    for (const carte of CARTES) expect(contraste(colors.yellow[600], carte)).toBeGreaterThanOrEqual(2.3)
  })

  it('les liens du menu de l\'Économie sont en yellow-700 : conformes en clair (4,71), 3,98 en sombre', () => {
    const liens = [...lire('views/modules/economy/MainEconomy.vue').matchAll(/<RouterLink\b[^>]*class="(inline-flex items-center font-bold [^"]*)"/g)].map(([, classes]) => classes)
    expect(liens).toHaveLength(6)
    for (const classes of liens) expect(classes.split(' ')).toContain('text-yellow-700')
    const [clair, sombre] = CARTES.map((carte) => contraste(colors.yellow[700], carte))
    expect(clair).toBeGreaterThanOrEqual(4.5)
    expect(sombre).toBeGreaterThanOrEqual(3.9)
  })

  const fichiers = (dossier) => readdirSync(join(SRC, dossier), { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return fichiers(join(dossier, e.name))
    return e.name.endsWith('.vue') ? [join(dossier, e.name)] : []
  })
  const pages = [...fichiers('views/modules'), ...fichiers('components/anim'), 'views/MonBureauView.vue', 'views/auth/ProfilView.vue']

  it('habille tous les h1 des pages de module, sans taille propre', () => {
    const titres = pages.flatMap((fichier) => [...lire(fichier).matchAll(/<(?:h1|component :is="titleTag")\b[^>]*?class="([^"]*)"/g)]
      .map(([, classes]) => ({ fichier, classes: classes.split(/\s+/) })))

    expect(titres.length).toBeGreaterThan(15)
    for (const { fichier, classes } of titres) {
      expect(classes, fichier).toContain('page-title')
      expect(classes.filter((c) => /(^|:)text-\dxl$/.test(c)), fichier).toEqual([])
    }
  })

  it('ne laisse aucun h1 sans cet habillage', () => {
    const nus = pages.flatMap((fichier) => [...lire(fichier).matchAll(/<h1\b[^>]*>/g)]
      .filter(([balise]) => !/class="[^"]*\bpage-title\b/.test(balise))
      .map(([balise]) => `${balise} (${fichier})`))

    expect(nus).toEqual([])
  })

  // Ces pages portent leur titre DANS le contenu du coffre de chargement : sans `#title`, l'attente et la panne n'en ont aucun.
  it.each([
    'views/modules/economy/EconomyRegistry.vue',
    'views/modules/economy/EconomyPrices.vue',
    'views/modules/economy/EconomyInventoryRegistry.vue',
    'views/modules/security/SecurityCustoms.vue',
    'views/modules/security/SecurityCustomsTable.vue',
    'views/modules/animation/RewardsGridPublicView.vue',
    'views/modules/animation/RewardsGridPage.vue',
    'views/modules/animation/DecodeActivityView.vue',
    'views/modules/animation/MyDecodeActivities.vue',
  ])('%s garde un titre pendant l\'attente et la panne', (fichier) => {
    expect(lire(fichier)).toContain('<template #title>')
  })
})
