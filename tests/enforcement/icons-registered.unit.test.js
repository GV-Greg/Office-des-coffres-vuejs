// @vitest-environment node
// Une icône employée mais non enregistrée dans main.js laisse un bouton sans icône, sans aucune erreur aux tests (les `v-icon`
// y sont doublés) : c'était le cas de `fa-cog` (relevé le 12/12/2026). Ne voit que les noms écrits en clair.
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve, join } from 'node:path'

const SRC = resolve(__dirname, '../../src')

const fichiers = (dossier) => readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
  if (e.isDirectory()) return fichiers(join(dossier, e.name))
  return /\.(vue|js)$/.test(e.name) ? [join(dossier, e.name)] : []
})

// `FaArrowAltCircleLeft` s'emploie sous le nom `fa-arrow-alt-circle-left`, `RiDownload2Line` sous `ri-download-2-line`.
const nomDe = (composant) => composant.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([a-z])(\d)/g, '$1-$2').toLowerCase()

describe('icônes', () => {
  const [, liste] = readFileSync(join(SRC, 'main.js'), 'utf-8').match(/addIcons\(([\s\S]*?)\n\)/)
  const enregistrees = new Set(liste.split(',').map((s) => nomDe(s.trim())).filter(Boolean))

  it('toute icône nommée dans le code est enregistrée', () => {
    const manquantes = fichiers(SRC).flatMap((fichier) =>
      [...readFileSync(fichier, 'utf-8').matchAll(/(?:\bname="|\bicon: ?'|\bicon=")((?:bi|fa|gi|ri|si)-[a-z0-9-]+)['"]/g)]
        .map(([, nom]) => nom)
        .filter((nom) => !enregistrees.has(nom))
        .map((nom) => `${nom} (${fichier.slice(SRC.length + 1)})`))

    expect(manquantes).toEqual([])
  })
})
