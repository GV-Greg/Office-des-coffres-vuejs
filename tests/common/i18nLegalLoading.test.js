import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

/*
  Textes des pages légales chargés à la demande — src/i18n/index.js (`loadLegalMessages`) et routes `/legal/*`
  (`legalPage`, src/router/index.js). 06/12/2026.

  Ce que ces tests tiennent :
  - le bundle d'entrée n'embarque que les trois libellés de liens, le reste arrive avec la page ;
  - une page légale n'est jamais affichée avec ses clés brutes : si le fichier de textes manque, la ROUTE échoue (comme n'importe quelle
    page chargée à la demande) avec l'erreur d'origine, que `chunkReload.js` reconnaît ;
  - changer de langue sur une page légale charge aussi les textes de la nouvelle langue, et un échec laisse la langue courante.

  Chaque test réimporte les modules (`vi.resetModules`) : l'instance i18n et les ensembles « déjà chargé » sont des singletons de module.
*/

const LEGAL_FR = '../../src/locales/legal.fr.json'
const LEGAL_EN = '../../src/locales/legal.en.json'
const EN = '../../src/locales/en.json'

const importI18n = () => import('../../src/i18n/index.js')

beforeEach(() => {
  vi.resetModules()
  for (const path of [LEGAL_FR, LEGAL_EN, EN, '../../src/i18n/index.js']) vi.doUnmock(path)
  vi.doMock('notivue', () => ({ push: { error: vi.fn() } }))
  localStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('i18n — textes légaux à la demande', () => {
  it('au démarrage, seuls les trois libellés de liens sont connus', async () => {
    const { default: i18n } = await importI18n()
    const { te } = i18n.global

    expect(te('Legal.Privacy.CookiesPolicyLink')).toBe(true)
    expect(te('Legal.Cookies.PrivacyPolicyLink')).toBe(true)
    expect(te('Legal.Mentions.PageTitle')).toBe(true)
    // Un texte de page légale n'est pas là tant que la page n'a pas été ouverte.
    expect(te('Legal.Cookies.PageTitle')).toBe(false)
    expect(te('Legal.Privacy.PageTitle')).toBe(false)
  })

  it('loadLegalMessages ajoute les textes sans retirer les libellés embarqués', async () => {
    const { default: i18n, loadLegalMessages } = await importI18n()

    await loadLegalMessages()

    expect(i18n.global.te('Legal.Cookies.PageTitle')).toBe(true)
    expect(i18n.global.t('Legal.Cookies.PageTitle')).toContain('cookies')
    expect(i18n.global.te('Legal.Mentions.PageTitle')).toBe(true)
    expect(i18n.global.te('Legal.Privacy.CookiesPolicyLink')).toBe(true)
  })

  it('ne charge un fichier qu\'une seule fois par langue', async () => {
    const factory = vi.fn(() => ({ default: { Legal: { Cookies: { PageTitle: 'Titre du test' } } } }))
    vi.doMock(LEGAL_FR, factory)
    const { loadLegalMessages } = await importI18n()

    await loadLegalMessages('fr')
    await loadLegalMessages('fr')
    await Promise.all([loadLegalMessages('fr'), loadLegalMessages('fr')])

    expect(factory).toHaveBeenCalledTimes(1)
  })

  it('changer de langue AVANT d\'avoir ouvert une page légale ne télécharge pas ses textes', async () => {
    const legalEn = vi.fn(() => ({ default: { Legal: {} } }))
    vi.doMock(LEGAL_EN, legalEn)
    const { setLocale } = await importI18n()

    expect(await setLocale('en')).toBe('en')

    expect(legalEn).not.toHaveBeenCalled()
  })

  it('les textes légaux arrivés AVANT la langue ne sont pas écrasés par elle (régression vue en navigateur)', async () => {
    const { default: i18n, loadLegalMessages, setLocale } = await importI18n()

    // Ordre du démarrage d'un visiteur anglais : la route a ses textes légaux, puis `en.json` finit de se charger.
    await loadLegalMessages('en')
    expect(i18n.global.t('Legal.Cookies.PageTitle', {}, { locale: 'en' })).toBe('Cookies and local storage policy')
    await setLocale('en')

    expect(i18n.global.t('Legal.Cookies.PageTitle')).toBe('Cookies and local storage policy')
    expect(i18n.global.t('Common.SiteName')).toBeTruthy()
    expect(i18n.global.te('Legal.Mentions.PageTitle')).toBe(true)
  })

  it('changer de langue APRÈS une page légale charge aussi les textes de la nouvelle langue', async () => {
    const { default: i18n, loadLegalMessages, setLocale } = await importI18n()
    await loadLegalMessages('fr')

    expect(await setLocale('en')).toBe('en')

    expect(i18n.global.t('Legal.Cookies.PageTitle', {}, { locale: 'en' })).toBe('Cookies and local storage policy')
  })

  it('si les textes légaux de la nouvelle langue manquent, la langue ne bascule pas', async () => {
    vi.doMock(LEGAL_EN, () => { throw new Error('Failed to fetch dynamically imported module') })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { default: i18n, loadLegalMessages, setLocale } = await importI18n()
    await loadLegalMessages('fr')

    expect(await setLocale('en')).toBe('fr')

    expect(i18n.global.locale.value).toBe('fr')
    expect(warn).toHaveBeenCalled()
  })
})

describe('routes /legal/* — la page et ses textes arrivent ensemble', () => {
  const legalRoute = async (name) => {
    const { default: router } = await import('../../src/router/index.js')
    return router.getRoutes().find((route) => route.name === name)
  }

  it.each(['legal-cookies', 'legal-privacy', 'legal-data', 'legal-mentions'])('%s : la vue n\'est rendue qu\'une fois les textes chargés', async (name) => {
    const { default: i18n } = await importI18n()
    expect(i18n.global.te('Legal.Cookies.PageTitle')).toBe(false)

    const route = await legalRoute(name)
    const module = await route.components.default()

    expect(module.default).toBeTruthy()
    expect(i18n.global.te('Legal.Cookies.PageTitle')).toBe(true)
  })

  it('si le fichier de textes manque, la route échoue, jamais une page sans texte', async () => {
    vi.doMock(LEGAL_FR, () => { throw new Error('Failed to fetch dynamically imported module') })
    const route = await legalRoute('legal-cookies')

    await expect(route.components.default()).rejects.toThrow()
  })

  it('l\'erreur de chargement traverse la route TELLE QUELLE : c\'est ainsi que chunkReload la reconnaît', async () => {
    // `vite:preloadError` désigne l'objet d'erreur lui-même (chunkReload.js) : un message ré-emballé ne serait plus reconnu.
    const failure = new Error('Failed to fetch dynamically imported module')
    vi.doMock('../../src/i18n/index.js', async (importOriginal) => ({
      ...(await importOriginal()),
      loadLegalMessages: () => Promise.reject(failure),
    }))
    const route = await legalRoute('legal-cookies')

    await expect(route.components.default()).rejects.toBe(failure)
  })

  it('au démarrage en anglais, la route attend la langue VISÉE : les textes légaux français ne sont pas téléchargés pour rien', async () => {
    const legalFr = vi.fn(() => ({ default: { Legal: {} } }))
    vi.doMock(LEGAL_FR, legalFr)
    const { default: i18n, setLocale } = await importI18n()
    const route = await legalRoute('legal-cookies')

    // La première navigation part avant la fin du chargement de la langue (main.js).
    const switching = setLocale('en')
    await route.components.default()
    await switching

    expect(legalFr).not.toHaveBeenCalled()
    expect(i18n.global.t('Legal.Cookies.PageTitle')).toBe('Cookies and local storage policy')
  })

  it('une bascule de langue qui échoue ne change pas la langue visée par les pages légales', async () => {
    vi.doMock(EN, () => { throw new Error('Failed to fetch dynamically imported module') })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { default: i18n, setLocale } = await importI18n()
    const route = await legalRoute('legal-cookies')

    expect(await setLocale('en')).toBe('fr')
    await route.components.default()

    expect(i18n.global.t('Legal.Cookies.PageTitle')).toBe('Politique cookies et stockage local')
  })

  it('la langue courante décide du fichier chargé', async () => {
    const { default: i18n, setLocale } = await importI18n()
    await setLocale('en')
    const route = await legalRoute('legal-privacy')

    await route.components.default()

    expect(i18n.global.t('Legal.Cookies.PageTitle')).toBe('Cookies and local storage policy')
  })
})
