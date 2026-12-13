import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

/*
  Textes du module Animation chargés à la demande — src/i18n/index.js (`loadAnimationMessages`) et routes d'Animation
  (`animationPage`, src/router/index.js). 13/12/2026. Même contrat que les pages légales (i18nLegalLoading.test.js) :

  - le bundle d'entrée n'embarque aucun texte d'Animation, ils arrivent avec la page ;
  - une page d'Animation n'est jamais affichée avec ses clés brutes : si le fichier manque, la ROUTE échoue avec l'erreur d'origine ;
  - changer de langue après avoir ouvert une page d'Animation charge aussi les textes de la nouvelle langue.

  Chaque test réimporte les modules (`vi.resetModules`) : l'instance i18n et les ensembles « déjà chargé » sont des singletons de module.
*/

const ANIMATION_FR = '../../src/locales/animation.fr.json'
const ANIMATION_EN = '../../src/locales/animation.en.json'
const EN = '../../src/locales/en.json'

const importI18n = () => import('../../src/i18n/index.js')

beforeEach(() => {
  vi.resetModules()
  for (const path of [ANIMATION_FR, ANIMATION_EN, EN, '../../src/i18n/index.js']) vi.doUnmock(path)
  vi.doMock('notivue', () => ({ push: { error: vi.fn() } }))
  localStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('i18n — textes d\'Animation à la demande', () => {
  it('au démarrage, aucun texte d\'Animation n\'est connu ; le reste du français l\'est', async () => {
    const { default: i18n } = await importI18n()

    expect(i18n.global.te('Animation.Title')).toBe(false)
    expect(i18n.global.te('Common.SiteName')).toBe(true)
  })

  it('loadAnimationMessages ajoute les textes du module, dans la langue courante', async () => {
    const { default: i18n, loadAnimationMessages } = await importI18n()

    await loadAnimationMessages()

    expect(i18n.global.t('Animation.Title')).toBe('Coffres Animation')
    expect(i18n.global.te('Common.SiteName')).toBe(true)
  })

  it('ne charge un fichier qu\'une seule fois par langue', async () => {
    const factory = vi.fn(() => ({ default: { Animation: { Title: 'Titre du test' } } }))
    vi.doMock(ANIMATION_FR, factory)
    const { loadAnimationMessages } = await importI18n()

    await loadAnimationMessages('fr')
    await loadAnimationMessages('fr')

    expect(factory).toHaveBeenCalledTimes(1)
  })

  it('changer de langue AVANT d\'avoir ouvert une page d\'Animation ne télécharge pas ses textes', async () => {
    const animationEn = vi.fn(() => ({ default: { Animation: {} } }))
    vi.doMock(ANIMATION_EN, animationEn)
    const { setLocale } = await importI18n()

    expect(await setLocale('en')).toBe('en')

    expect(animationEn).not.toHaveBeenCalled()
  })

  it('les textes d\'Animation arrivés AVANT la langue ne sont pas écrasés par elle', async () => {
    const { default: i18n, loadAnimationMessages, setLocale } = await importI18n()

    // Ordre du démarrage d'un visiteur anglais sur une page d'Animation : la route a ses textes, puis `en.json` finit de se charger.
    await loadAnimationMessages('en')
    await setLocale('en')

    expect(i18n.global.t('Animation.Title')).toBe('Animation Chest')
    expect(i18n.global.t('Common.SiteName')).toBeTruthy()
  })

  it('changer de langue APRÈS une page d\'Animation charge aussi les textes de la nouvelle langue', async () => {
    const { default: i18n, loadAnimationMessages, setLocale } = await importI18n()
    await loadAnimationMessages('fr')

    expect(await setLocale('en')).toBe('en')

    expect(i18n.global.t('Animation.Title')).toBe('Animation Chest')
  })

  it('si les textes d\'Animation de la nouvelle langue manquent, la langue ne bascule pas', async () => {
    vi.doMock(ANIMATION_EN, () => { throw new Error('Failed to fetch dynamically imported module') })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { default: i18n, loadAnimationMessages, setLocale } = await importI18n()
    await loadAnimationMessages('fr')

    expect(await setLocale('en')).toBe('fr')

    expect(i18n.global.locale.value).toBe('fr')
    expect(i18n.global.t('Animation.Title')).toBe('Coffres Animation')
    expect(warn).toHaveBeenCalled()
  })

  it('les textes légaux et ceux d\'Animation se chargent indépendamment', async () => {
    const { default: i18n, loadAnimationMessages, loadLegalMessages } = await importI18n()

    await loadLegalMessages()
    expect(i18n.global.te('Animation.Title')).toBe(false)
    await loadAnimationMessages()

    expect(i18n.global.te('Animation.Title')).toBe(true)
    expect(i18n.global.te('Legal.Cookies.PageTitle')).toBe(true)
  })

  it('si la langue visée échoue, les textes déjà demandés par une page, légaux compris, arrivent dans la langue qui reste', async () => {
    vi.doMock(EN, () => { throw new Error('Failed to fetch dynamically imported module') })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { default: i18n, loadAnimationMessages, loadLegalMessages, setLocale } = await importI18n()

    // La page demande ses textes pendant la bascule : sans précision de langue, ils visent l'anglais.
    const switching = setLocale('en')
    const demanded = Promise.all([loadAnimationMessages(), loadLegalMessages()])

    expect(await switching).toBe('fr')
    await demanded
    expect(i18n.global.te('Animation.Title', 'fr')).toBe(true)
    expect(i18n.global.te('Legal.Cookies.PageTitle', 'fr')).toBe(true)
  })
})

describe('routes d\'Animation — la page et ses textes arrivent ensemble', () => {
  const routeNamed = async (name) => {
    const { default: router } = await import('../../src/router/index.js')
    return router.getRoutes().find((route) => route.name === name)
  }
  // Le cadre du module n'a pas de nom (le nom `animation` est celui de son accueil) : on le retrouve par son chemin.
  const frame = async () => {
    const { default: router } = await import('../../src/router/index.js')
    return router.getRoutes().find((route) => route.path === '/app/anim' && route.components?.Nav)
  }

  it('le cadre du module (parent de toutes les pages /app/anim/*) n\'est rendu qu\'une fois les textes chargés', async () => {
    const { default: i18n } = await importI18n()
    expect(i18n.global.te('Animation.Title')).toBe(false)

    const module = await (await frame()).components.default()

    expect(module.default).toBeTruthy()
    expect(i18n.global.te('Animation.Title')).toBe(true)
  }, 20000)

  it('toute page /app/anim/* est un enfant du cadre', async () => {
    const { default: router } = await import('../../src/router/index.js')
    const cadre = router.options.routes.find((route) => route.path === '/app/anim')
    const ailleurs = router.getRoutes()
      .filter((route) => route.path.startsWith('/app/anim') && route.path !== '/app/anim')
      .filter((route) => !cadre.children.some((child) => child.name === route.name || child.redirect === route.redirect))

    expect(cadre.children.length).toBeGreaterThan(10)
    expect(ailleurs.map((route) => route.path)).toEqual([])
  })

  it.each(['animation-public', 'animation-rewards-public'])('%s (page publique, hors du cadre) : rendue une fois les textes chargés', async (name) => {
    const { default: i18n } = await importI18n()

    const module = await (await routeNamed(name)).components.default()

    expect(module.default).toBeTruthy()
    expect(i18n.global.te('Animation.Title')).toBe(true)
  }, 20000)

  it('si le fichier de textes manque, la route échoue, jamais une page sans texte', async () => {
    vi.doMock(ANIMATION_FR, () => { throw new Error('Failed to fetch dynamically imported module') })

    await expect((await routeNamed('animation-public')).components.default()).rejects.toThrow()
  }, 20000)

  it('l\'erreur de chargement traverse la route TELLE QUELLE : c\'est ainsi que chunkReload la reconnaît', async () => {
    const failure = new Error('Failed to fetch dynamically imported module')
    vi.doMock('../../src/i18n/index.js', async (importOriginal) => ({
      ...(await importOriginal()),
      loadAnimationMessages: () => Promise.reject(failure),
    }))

    await expect((await routeNamed('animation-public')).components.default()).rejects.toBe(failure)
  }, 20000)

  it('au démarrage en anglais, la route attend la langue VISÉE : les textes français ne sont pas téléchargés pour rien', async () => {
    const animationFr = vi.fn(() => ({ default: { Animation: {} } }))
    vi.doMock(ANIMATION_FR, animationFr)
    const { default: i18n, setLocale } = await importI18n()
    const route = await routeNamed('animation-public')

    const switching = setLocale('en')
    await route.components.default()
    await switching

    expect(animationFr).not.toHaveBeenCalled()
    expect(i18n.global.t('Animation.Title')).toBe('Animation Chest')
  }, 20000)

  it('au démarrage en anglais, si `en.json` échoue, la page d\'Animation s\'affiche en français, pas en clés brutes', async () => {
    vi.doMock(EN, () => { throw new Error('Failed to fetch dynamically imported module') })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { default: i18n, setLocale } = await importI18n()
    const route = await routeNamed('animation-public')

    const switching = setLocale('en')
    await Promise.all([switching, route.components.default()])

    expect(i18n.global.locale.value).toBe('fr')
    expect(i18n.global.t('Animation.Title')).toBe('Coffres Animation')
    // Aucune page légale demandée : ses textes ne sont pas téléchargés pour autant.
    expect(i18n.global.te('Legal.Cookies.PageTitle')).toBe(false)
  }, 20000)

  it('bascule vers l\'anglais en cours de visite : la page attend la langue avant de s\'afficher, pages légales comprises', async () => {
    let releaseEnglish
    const english = new Promise((resolve) => { releaseEnglish = resolve })
    vi.doMock(EN, async (importOriginal) => { await english; return importOriginal() })
    const { default: i18n, loadLegalMessages, setLocale } = await importI18n()
    const route = await routeNamed('animation-public')

    const switching = setLocale('en')
    // Ce que chaque page afficherait au moment où la route la laisse passer.
    const pages = [
      route.components.default().then(() => i18n.global.t('Animation.Title')),
      loadLegalMessages().then(() => i18n.global.t('Legal.Cookies.PageTitle')),
    ]
    const stillWaiting = new Promise((resolve) => { setTimeout(resolve, 1000, 'en attente') })
    expect(await Promise.all(pages.map((page) => Promise.race([page, stillWaiting])))).toEqual(['en attente', 'en attente'])

    releaseEnglish()
    await switching
    const [animationTitle, legalTitle] = await Promise.all(pages)
    expect(animationTitle).toBe('Animation Chest')
    expect(legalTitle).not.toBe('Legal.Cookies.PageTitle')
  }, 20000)
})
