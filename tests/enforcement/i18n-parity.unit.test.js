// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readLocale, readMainLocale, readLegalLocale, readAnimationLocale, readCarrouselLocale, readSecurityLocale, readEconomyLocale, readDeskLocale } from '../helpers/readLocale.js'
import { entryFiles } from '../helpers/entryGraph.js'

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

  Même chose pour les textes du module Animation (`animation.fr.json` / `animation.en.json`, 13/12/2026) : ils entrent dans la langue
  assemblée, et un troisième groupe garde leur découpage.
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
      ['animation.fr.json', readAnimationLocale('fr')], ['animation.en.json', readAnimationLocale('en')],
      ['carrousel.fr.json', readCarrouselLocale('fr')], ['carrousel.en.json', readCarrouselLocale('en')],
      ['security.fr.json', readSecurityLocale('fr')], ['security.en.json', readSecurityLocale('en')],
      ['economy.fr.json', readEconomyLocale('fr')], ['economy.en.json', readEconomyLocale('en')],
      ['desk.fr.json', readDeskLocale('fr')], ['desk.en.json', readDeskLocale('en')],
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

describe('Textes d\'Animation chargés à la demande — le découpage tient', () => {
  const src = resolve(localesDir, '..')
  const fichiers = (dossier) => readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return fichiers(join(dossier, e.name))
    return /\.(vue|js)$/.test(e.name) ? [join(dossier, e.name)] : []
  })
  const relatif = (fichier) => fichier.slice(src.length + 1)

  // Le module Animation : ses pages, ses composants et ce qui ne sert qu'à eux. Ces fichiers ne s'exécutent que derrière une route
  // d'Animation, qui charge les textes avant d'afficher la page (`animationPage`, src/router/index.js).
  const ZONE = [/^views\/modules\/animation\//, /^components\/anim\//, /^use\/(useAnimKind|animApi|useDecodeActivities|useRewardsGrid)\.js$/, /^modules\/animKinds\.js$/]
  const dansLaZone = (nom) => ZONE.some((motif) => motif.test(nom))
  const LIT_ANIMATION = /['"`]Animation\.[A-Za-z0-9_.]*['"`$]|ns: ?['"]Animation/
  const IMPORTE_LA_ZONE = /['"][^'"]*(?:views\/modules\/animation\/|components\/anim\/|\/useAnimKind|\/animApi|\/useDecodeActivities|\/useRewardsGrid|\/animKinds)[^'"]*['"]/

  it.each(['fr', 'en'])('%s : le fichier principal n\'a plus de bloc Animation, le fichier d\'Animation ne contient que lui', (lang) => {
    expect(Object.keys(readMainLocale(lang))).not.toContain('Animation')
    expect(Object.keys(readAnimationLocale(lang))).toEqual(['Animation'])
    expect(flatten(readAnimationLocale(lang)).length).toBeGreaterThan(100)
  })

  it('aucun texte Animation.* n\'est lu hors du module Animation', () => {
    // Lu ailleurs, il s'afficherait en clé brute tant qu'aucune page d'Animation n'a été ouverte.
    const lecteurs = fichiers(src).map(relatif).filter((nom) => LIT_ANIMATION.test(readFileSync(join(src, nom), 'utf-8')))
    expect(lecteurs.some(dansLaZone), 'le motif ne trouve plus aucun lecteur : test à revoir').toBe(true)
    expect(lecteurs.filter((nom) => !dansLaZone(nom))).toEqual([])
  })

  it('aucun fichier hors du module Animation n\'importe un fichier du module, sauf le routeur', () => {
    // Un composant d'Animation monté sur une autre page lirait ses textes avant qu'ils ne soient chargés.
    const importeurs = fichiers(src).map(relatif)
      .filter((nom) => !dansLaZone(nom) && nom !== 'router/index.js')
      .filter((nom) => IMPORTE_LA_ZONE.test(readFileSync(join(src, nom), 'utf-8')))
    expect(importeurs).toEqual([])
  })

  it('aucun fichier du bundle d\'entrée ne fait partie du module Animation', () => {
    expect(entryFiles().map(relatif).filter(dansLaZone)).toEqual([])
  })

  it('le routeur enveloppe le cadre du module et les deux pages publiques', () => {
    const routeur = readFileSync(join(src, 'router/index.js'), 'utf-8')
    for (const vue of ['MainAnimation', 'DecodePublicView', 'RewardsGridPublicView']) {
      expect(routeur).toContain(`animationPage(() => import('@/views/modules/animation/${vue}.vue'))`)
    }
  })
})

describe('Textes du Carrousel chargés avec ses seules pages — la frontière tient', () => {
  const src = resolve(localesDir, '..')
  const fichiers = (dossier) => readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return fichiers(join(dossier, e.name))
    return /\.(vue|js)$/.test(e.name) ? [join(dossier, e.name)] : []
  })
  const contenus = fichiers(src).map((f) => [f.slice(src.length + 1), readFileSync(f, 'utf-8')])
  // Les pages du Carrousel (derrière `carrouselPage`) et les composants qu'elles seules montent.
  const ZONE = /^(views\/modules\/animation\/Carrousel|components\/anim\/Carrousel)\w*\.vue$/
  const LIT_CARROUSEL = /['"`]Carrousel\.[A-Za-z0-9_.]*['"`$]/
  const PAGES = ['CarrouselEntryView', 'CarrouselNewPage', 'CarrouselCompetitionPage', 'CarrouselPublicView']

  it.each(['fr', 'en'])('%s : le fichier du Carrousel ne contient que son bloc, absent du fichier principal et de celui d\'Animation', (lang) => {
    expect(Object.keys(readCarrouselLocale(lang))).toEqual(['Carrousel'])
    expect(Object.keys(readMainLocale(lang))).not.toContain('Carrousel')
    expect(Object.keys(readAnimationLocale(lang).Animation)).not.toContain('Carrousel')
  })

  it.each(['fr', 'en'])('%s : l\'Animation ne porte du Carrousel que le nom et le descriptif de l\'activité', (lang) => {
    const cles = flatten(readAnimationLocale(lang)).filter((k) => /carrousel/i.test(k)).sort()
    expect(cles).toEqual(['Animation.Types.carrousel.Description', 'Animation.Types.carrousel.Name'])
  })

  it('aucun texte Carrousel.* n\'est lu hors des pages et des composants du Carrousel', () => {
    // Lu ailleurs, il s'afficherait en clé brute tant qu'aucune page du Carrousel n'a été ouverte.
    const lecteurs = contenus.filter(([, code]) => LIT_CARROUSEL.test(code)).map(([nom]) => nom)
    expect(lecteurs.length, 'le motif ne trouve plus aucun lecteur : test à revoir').toBeGreaterThan(0)
    expect(lecteurs.filter((nom) => !ZONE.test(nom))).toEqual([])
  })

  it('un composant qui lit ces textes n\'est monté que par une page ou un composant du Carrousel', () => {
    // L'encadré et le trophée, eux, sont montés ailleurs (accueil d'Animation, `animHeroes.js`) : ils ne lisent donc aucun texte du Carrousel.
    const lecteurs = contenus.filter(([nom, code]) => ZONE.test(nom) && LIT_CARROUSEL.test(code)).map(([nom]) => nom)
    for (const lecteur of lecteurs) {
      const fichier = lecteur.split('/').pop()
      const importeurs = contenus.filter(([, code]) => code.includes(`/${fichier}'`)).map(([nom]) => nom)
      expect(importeurs.filter((nom) => !ZONE.test(nom) && nom !== 'router/index.js'), `${lecteur} est monté hors du Carrousel`).toEqual([])
    }
    for (const partage of ['components/anim/CarrouselHero.vue', 'components/anim/CarrouselVisual.vue']) expect(lecteurs).not.toContain(partage)
  })

  it('le routeur enveloppe les quatre pages du Carrousel, la page partagée comprise', () => {
    const routeur = readFileSync(join(src, 'router/index.js'), 'utf-8')
    for (const vue of PAGES) expect(routeur).toContain(`carrouselPage(() => import('@/views/modules/animation/${vue}.vue'))`)
    expect(routeur).toMatch(/const carrouselPage = .*loadAnimationMessages\(\), loadCarrouselMessages\(\)/)
  })
})

describe('Textes de Sécurité chargés à la demande (blocs SecurityExport, SecurityHome et SecurityWatch) — le découpage tient', () => {
  const src = resolve(localesDir, '..')
  const fichiers = (dossier) => readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return fichiers(join(dossier, e.name))
    return /\.(vue|js)$/.test(e.name) ? [join(dossier, e.name)] : []
  })
  const relatif = (fichier) => fichier.slice(src.length + 1)
  // Les pages du module (derrière `securityPage`), la fenêtre de confirmation et le message du forum, employés par elles seules.
  const ZONE = [/^views\/modules\/security\//, /^components\/customs\/CustomsRemovalConfirm\.vue$/, /^modules\/customsBBcode\.js$/]
  const dansLaZone = (nom) => ZONE.some((motif) => motif.test(nom))

  it.each(['fr', 'en'])('%s : le fichier de Sécurité ne contient que ses trois blocs, absents du fichier principal', (lang) => {
    expect(Object.keys(readSecurityLocale(lang))).toEqual(['SecurityExport', 'SecurityHome', 'SecurityWatch'])
    for (const bloc of ['SecurityExport', 'SecurityHome', 'SecurityWatch']) expect(Object.keys(readMainLocale(lang))).not.toContain(bloc)
  })

  it('aucun texte de ces blocs n\'est lu hors des pages du module Sécurité', () => {
    // Lu ailleurs, il s'afficherait en clé brute tant qu'aucune page de Sécurité n'a été ouverte.
    const lecteurs = fichiers(src).map(relatif).filter((nom) => /['"`]Security(Export|Home|Watch)\./.test(readFileSync(join(src, nom), 'utf-8')))
    expect(lecteurs.some(dansLaZone), 'le motif ne trouve plus aucun lecteur : test à revoir').toBe(true)
    expect(lecteurs.filter((nom) => !dansLaZone(nom))).toEqual([])
  })

  it('la fenêtre de confirmation n\'est importée que par une page du module', () => {
    const importeurs = fichiers(src).map(relatif).filter((nom) => /CustomsRemovalConfirm\.vue['"]/.test(readFileSync(join(src, nom), 'utf-8')))
    expect(importeurs.length).toBeGreaterThan(0)
    expect(importeurs.filter((nom) => !/^views\/modules\/security\//.test(nom))).toEqual([])
  })

  it('le routeur enveloppe le cadre du module', () => {
    expect(readFileSync(join(src, 'router/index.js'), 'utf-8')).toContain('securityPage(() => import(\'@/views/modules/security/MainSecurity.vue\'))')
  })
})

describe('Textes de l\'Économie et de Mon bureau chargés à la demande (15/12/2026) — le découpage tient', () => {
  const src = resolve(localesDir, '..')
  const fichiers = (dossier) => readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return fichiers(join(dossier, e.name))
    return /\.(vue|js)$/.test(e.name) ? [join(dossier, e.name)] : []
  })
  const contenus = fichiers(src).map((f) => [f.slice(src.length + 1), readFileSync(f, 'utf-8')])

  it.each([
    // Les deux modules d'export, employés par les seules pages de l'Économie (derrière `economyPage`).
    ['EconomyExport', ['EconomyExport', 'EconomyFinance', 'EconomyFinanceRegistry', 'EconomyReserves'], readEconomyLocale, /^modules\/mine(Day)?BBcode\.js$/, /mine(Day)?BBcode'/, /^(views\/modules\/economy|components\/mines|modules\/mineDayBBcode)/],
    // Les réserves (16/12/2026) : le bloc, sa fenêtre et leur composable, plus les pages du module.
    ['EconomyReserves', ['EconomyExport', 'EconomyFinance', 'EconomyFinanceRegistry', 'EconomyReserves'], readEconomyLocale, /^(views\/modules\/economy\/|components\/economy\/InventoryReserve|use\/useInventoryReserves\.js$)/, /InventoryReserve(Modal|sBlock)\.vue'|useInventoryReserves'/, /^(views\/modules\/economy\/|components\/economy\/InventoryReserve)/],
    // Le Bilan financier (17/12/2026) : sa page, ses deux composants et son export, employés par les seules pages du module.
    ['EconomyFinance', ['EconomyExport', 'EconomyFinance', 'EconomyFinanceRegistry', 'EconomyReserves'], readEconomyLocale, /^(views\/modules\/economy\/|components\/finance\/|modules\/financeBBcode\.js$)/, /components\/finance\/Finance\w+\.vue'|financeBBcode'/, /^(views\/modules\/economy\/|components\/finance\/)/],
    // Le Registre financier (18/12/2026) : sa page, ses composants et l'export des bilans, employés par les seules pages du module.
    ['EconomyFinanceRegistry', ['EconomyExport', 'EconomyFinance', 'EconomyFinanceRegistry', 'EconomyReserves'], readEconomyLocale, /^(views\/modules\/economy\/|components\/finance\/|modules\/financeBBcode\.js$)/, /components\/finance\/\w+\.vue'|financeBBcode'/, /^(views\/modules\/economy\/|components\/finance\/)/],
    // ProvinceView n'est plus reliée à aucune route.
    ['DeskExport', ['DeskExport'], readDeskLocale, /^modules\/provinceBBcode\.js$/, /provinceBBcode'/, /^views\/(MonBureauView|ProvinceView)\.vue$/],
  ])('%s : bloc prévu de son fichier, lu par ses seuls lecteurs, eux-mêmes employés par leur module', (bloc, blocs, lire, lecteur, importe, zone) => {
    for (const lang of ['fr', 'en']) {
      expect(Object.keys(lire(lang))).toEqual(blocs)
      expect(Object.keys(readMainLocale(lang))).not.toContain(bloc)
    }
    const lecteurs = contenus.filter(([, code]) => new RegExp(`['"\`]${bloc}\\.`).test(code)).map(([nom]) => nom)
    expect(lecteurs.length).toBeGreaterThan(0)
    expect(lecteurs.filter((nom) => !lecteur.test(nom))).toEqual([])
    const importeurs = contenus.filter(([, code]) => importe.test(code)).map(([nom]) => nom)
    expect(importeurs.length).toBeGreaterThan(0)
    expect(importeurs.filter((nom) => !zone.test(nom))).toEqual([])
  })

  it('le routeur enveloppe le cadre de l\'Économie et Mon bureau', () => {
    const routeur = readFileSync(join(src, 'router/index.js'), 'utf-8')
    expect(routeur).toContain('economyPage(() => import(\'@/views/modules/economy/MainEconomy.vue\'))')
    expect(routeur).toContain('deskPage(() => import(\'@/views/MonBureauView.vue\'))')
  })
})
