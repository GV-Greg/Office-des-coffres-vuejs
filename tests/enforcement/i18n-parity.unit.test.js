// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readLocale, readMainLocale, readLegalLocale } from '../helpers/readLocale.js'

/*
  Garde-fou — parité des clés FR / EN.

  Contrepartie du chargement à la demande de l'anglais (src/i18n/index.js). Le français,
  embarqué, reste le `fallbackLocale` : une clé absente de `en.json` s'afficherait donc en
  français au milieu d'une page anglaise, sans que personne ne le remarque. Ce test fait
  échouer l'oubli au lieu de laisser le fallback le masquer.

  ⚠️ Lecture par `fs`, jamais par `import` : le plugin @intlify précompile les .json en
  fonctions de rendu, et un import statique ne rendrait pas l'objet attendu ici.

  Les textes des pages légales vivent dans `legal.fr.json` / `legal.en.json`, chargés à la demande (src/i18n/index.js) : la parité
  porte sur la langue ASSEMBLÉE (fichier principal + fichier légal), comme l'application la voit. Un second groupe de tests garde le
  découpage lui-même (06/12/2026) : le bundle d'entrée n'embarque que trois libellés légaux.
*/

const localesDir = resolve(dirname(fileURLToPath(import.meta.url)), '../../src/locales')

// Aplatit en chemins « A.B.C », pour qu'un écart désigne la clé exacte et pas un objet.
const flatten = (obj, prefix = '') =>
  Object.entries(obj).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return value && typeof value === 'object' && !Array.isArray(value)
      ? flatten(value, path)
      : [path]
  })

describe('Parité des locales FR / EN', () => {
  const fr = flatten(readLocale('fr'))
  const en = flatten(readLocale('en'))

  it('ne laisse aucune clé française sans équivalent anglais', () => {
    const manquantes = fr.filter((k) => !en.includes(k))
    expect(manquantes, `Clés absentes de en.json : ${manquantes.join(', ')}`).toEqual([])
  })

  it('ne laisse aucune clé anglaise sans équivalent français', () => {
    const manquantes = en.filter((k) => !fr.includes(k))
    expect(manquantes, `Clés absentes de fr.json : ${manquantes.join(', ')}`).toEqual([])
  })

  it('ne contient aucune valeur vide, qui afficherait du blanc à la place du texte', () => {
    const vides = []
    for (const [nom, fichier] of [
      ['fr.json', readMainLocale('fr')], ['en.json', readMainLocale('en')],
      ['legal.fr.json', readLegalLocale('fr')], ['legal.en.json', readLegalLocale('en')],
    ]) {
      const parcourir = (obj, prefix = '') => {
        for (const [key, value] of Object.entries(obj)) {
          const path = prefix ? `${prefix}.${key}` : key
          if (value && typeof value === 'object') parcourir(value, path)
          else if (typeof value === 'string' && value.trim() === '') vides.push(`${nom} → ${path}`)
        }
      }
      parcourir(fichier)
    }
    expect(vides, `Valeurs vides : ${vides.join(', ')}`).toEqual([])
  })
})

describe('Textes légaux chargés à la demande — le découpage tient', () => {
  // Les seuls textes légaux lus ailleurs que dans les quatre pages `/legal/*` : liens du pied de page, de l'accueil et de l'inscription.
  const EMBARQUES = ['Legal.Cookies.PrivacyPolicyLink', 'Legal.Mentions.PageTitle', 'Legal.Privacy.CookiesPolicyLink']

  it.each(['fr', 'en'])('%s : le fichier principal n\'embarque que les trois libellés de liens', (lang) => {
    expect(flatten(readMainLocale(lang)).filter((k) => k.startsWith('Legal.')).sort()).toEqual(EMBARQUES)
  })

  it.each(['fr', 'en'])('%s : le fichier légal ne contient que le bloc Legal, sans doublon avec le principal', (lang) => {
    const legal = readLegalLocale(lang)
    expect(Object.keys(legal)).toEqual(['Legal'])
    const principal = new Set(flatten(readMainLocale(lang)))
    const doublons = flatten(legal).filter((k) => principal.has(k))
    expect(doublons, `Clés en double (le fichier légal écraserait le principal) : ${doublons.join(', ')}`).toEqual([])
  })

  it('aucune clé Legal.* n\'est lue hors des pages légales, sauf les trois libellés embarqués', () => {
    // Un texte légal lu ailleurs s'afficherait brut tant qu'aucune page légale n'a été ouverte.
    const horsPages = [
      'components/AppFooter.vue', 'views/WelcomeView.vue', 'views/auth/RegisterView.vue',
    ]
    for (const file of horsPages) {
      const source = readFileSync(resolve(localesDir, '..', file), 'utf-8')
      const cles = [...source.matchAll(/['"`](Legal\.[A-Za-z0-9_.]+)['"`]/g)].map((m) => m[1])
      for (const cle of cles) expect(EMBARQUES, `${file} lit ${cle}, qui n'est pas embarquée`).toContain(cle)
    }
  })
})
