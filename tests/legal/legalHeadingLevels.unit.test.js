// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

/*
  Niveaux de titres des pages légales : après le h1, aucun niveau sauté. Les balises gardent leur TAILLE (h3, h4) et disent leur niveau par
  `aria-level` (Greg, 15/12/2026 : corriger les niveaux sans changer aucune taille).
*/
const dir = resolve(dirname(fileURLToPath(import.meta.url)), '../../src/views/legal')

describe.each(['CookiesPolicyView', 'DataPageView', 'MentionsLegalesView', 'PrivacyPolicyView'])('%s', (page) => {
  it('les titres descendent d\'un niveau à la fois', () => {
    const source = readFileSync(resolve(dir, `${page}.vue`), 'utf-8')
    const levels = [...source.matchAll(/<h([1-6])\b([^>]*)>/g)].map(([, tag, attrs]) => Number(attrs.match(/aria-level="(\d)"/)?.[1] ?? tag))

    expect(levels.length).toBeGreaterThan(2)
    expect(levels[0]).toBe(1)
    levels.reduce((previous, level) => {
      expect(level - previous).toBeLessThanOrEqual(1)
      return level
    })
  })
})
