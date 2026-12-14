import { describe, it, expect, beforeEach, vi } from 'vitest'
import { nextTick } from 'vue'
import { setActivePinia, createPinia } from 'pinia'
import { useInventoryStore } from '../../src/stores/inventoryStore'
import { useAuthStore } from '../../src/stores/authStore'
import { useCookieStore } from '../../src/stores/cookieStore'

/*
  Inventaire et saisies rangées par personnage (14/12/2026) : à la première connexion d'un personnage dont la base est vide, les RÉGLAGES faits
  sans compte sont repris en base puis ne sont plus dans l'espace sans compte ; l'inventaire COLLÉ, lui, n'est jamais envoyé au serveur.
  Vrai `localStorage` (vidé avant chaque test), `http` simulé.
*/
vi.mock('notivue', () => ({ push: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../src/api.js', () => ({
  http: { get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn(), interceptors: { response: { use: vi.fn() } } },
}))

import { http } from '../../src/api.js'

const ACCOUNT = { id: 1, email: 'un@exemple.fr', characters: [{ id: 7, pseudo: 'Artifice', city_id: 5 }, { id: 8, pseudo: 'Second', city_id: 5 }] }

const SETTINGS = (data, version = 0) => ({ data, version, updated_at: null, scope: { level: 'personal', id: 7, name: 'Artifice' } })
const ok = (data) => Promise.resolve({ data })

// Les réglages faits sans compte, une valeur reconnaissable par clé.
const GUEST_SETTINGS = {
  inventory_cat_config: { custom: [{ key: 'epices', fr: 'Épices', en: 'Spices' }], hiddenBuiltIn: ['animaux'], order: ['epices', 'divers'], exportColor: 'darkred' },
  inventory_custom_cats: { Poivre: 'epices' },
  inventory_visibility: { hiddenCategories: ['animaux'], hiddenItems: ['Poivre'] },
  inventory_export_qty_format: 'suffix',
  inventory_export_ecus: false,
  inventory_export_wrapper: 'rp',
}
const PASTE = 'COLLAGE-SANS-COMPTE 596Miches de pain2980'

const lsKeys = () => Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
const lsDump = () => lsKeys().map((key) => `${key}=${localStorage.getItem(key)}`).join('\n')
const textPuts = () => http.put.mock.calls.filter(([url]) => /\/inventory\/(personal|city)$/.test(url))
const settingsPuts = () => http.put.mock.calls.filter(([url]) => url.includes('inventory-settings'))

// Un visiteur sans compte qui a réglé et collé, puis un personnage qui se connecte (base vide).
async function setup({ settings = true, paste = true } = {}) {
  setActivePinia(createPinia())
  const cookies = useCookieStore()
  cookies.initializeCookies()
  const auth = useAuthStore()
  cookies.acceptPreferences()
  if (settings) for (const [key, value] of Object.entries(GUEST_SETTINGS)) cookies.setComfortData(key, value)
  if (paste) cookies.setComfortData('inventory_paste', PASTE)
  const store = useInventoryStore()
  auth.setToken('jeton')
  auth.setUser(JSON.parse(JSON.stringify(ACCOUNT)))
  await nextTick() // le store d'inventaire se remet à zéro par un `watch` quand le personnage arrive : on le laisse passer avant de charger
  return { cookies, auth, store }
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.clearAllMocks()
  http.get.mockImplementation((url) => (url.includes('inventory-settings')
    ? ok({ settings: SETTINGS(null, 0) })
    : ok({ inventory: { raw: 'TEXTE-DU-SERVEUR', saved_at: null } })))
  http.put.mockImplementation((url, body) => ok({ settings: SETTINGS(body.data, 1), inventory: {} }))
  http.post.mockResolvedValue({ data: {} })
})

describe('Règle 9 — les réglages sont repris à la première connexion', () => {
  it('load(personal) envoie au serveur tous les réglages faits sans compte', async () => {
    const { store } = await setup()
    expect(store.serverMode).toBe(true) // témoin : un personnage est bien connecté

    await store.load('personal')

    expect(settingsPuts()).toHaveLength(1)
    const [url, body] = settingsPuts()[0]
    expect(url).toBe('characters/7/inventory-settings/personal')
    expect(body.version).toBe(0)
    expect(body.data).toMatchObject({
      custom: [{ key: 'epices', fr: 'Épices', en: 'Spices' }],
      hiddenBuiltIn: ['animaux'],
      order: ['epices', 'divers'],
      exportColor: 'darkred',
      itemCategories: { Poivre: 'epices' },
      visibility: { hiddenCategories: ['animaux'], hiddenItems: ['Poivre'] },
      exportQtyFormat: 'suffix',
      exportShowEcus: false,
      exportWrapper: 'rp',
    })
    expect(store.imported).toBe(true)
  })

  it('déconnecté ensuite, on ne relit plus ces réglages dans l\'espace sans compte', async () => {
    const { store, cookies, auth } = await setup()
    await store.load('personal')
    expect(settingsPuts()).toHaveLength(1) // la reprise a bien eu lieu

    auth.clearSession()

    for (const key of Object.keys(GUEST_SETTINGS)) expect(cookies.getComfortData(key)).toBeNull()
    expect(store.serverMode).toBe(false)
    expect(store.doc('personal')).toMatchObject({ custom: [], hiddenBuiltIn: [], order: [], itemCategories: {}, exportQtyFormat: 'prefix', exportShowEcus: true, exportWrapper: 'none' })
    expect(lsDump()).not.toContain('Poivre')
    expect(lsDump()).not.toContain('darkred')
  })

  it('le serveur déjà garni ne reçoit rien et les réglages sans compte restent (témoin du cas contraire)', async () => {
    const { store, cookies, auth } = await setup()
    http.get.mockImplementation((url) => (url.includes('inventory-settings')
      ? ok({ settings: SETTINGS({ exportColor: 'darkcyan' }, 2) })
      : ok({ inventory: { raw: '', saved_at: null } })))

    await store.load('personal')

    expect(settingsPuts()).toHaveLength(0)
    auth.clearSession()
    expect(cookies.getComfortData('inventory_custom_cats')).toEqual({ Poivre: 'epices' })
  })

  it('une réponse du serveur en échec laisse les réglages sans compte intacts', async () => {
    const { store, cookies, auth } = await setup()
    http.put.mockRejectedValue({ response: { status: 500, data: {} } })

    await store.load('personal')

    expect(settingsPuts()).toHaveLength(1) // l'envoi a été tenté
    auth.clearSession()
    expect(cookies.getComfortData('inventory_custom_cats')).toEqual({ Poivre: 'epices' })
  })
})

describe('Règle 9 — l\'inventaire collé n\'est pas repris', () => {
  it('loadPaste(personal) n\'envoie rien au serveur et rend le texte du serveur', async () => {
    const { store } = await setup({ settings: false })
    await store.load('personal')

    const text = await store.loadPaste('personal')

    expect(http.get).toHaveBeenCalledWith('characters/7/inventory/personal', expect.anything()) // le serveur a bien été lu
    expect(text).toBe('TEXTE-DU-SERVEUR')
    expect(http.put).not.toHaveBeenCalled()
  })

  it('avec réglages ET collage sans compte : seuls les réglages partent, jamais le collage', async () => {
    const { store } = await setup()
    await store.load('personal')
    const text = await store.loadPaste('personal')

    expect(settingsPuts()).toHaveLength(1) // témoin : la reprise a eu lieu
    expect(textPuts()).toHaveLength(0)
    expect(text).toBe('TEXTE-DU-SERVEUR')
    for (const [, body] of http.put.mock.calls) expect(JSON.stringify(body)).not.toContain('COLLAGE-SANS-COMPTE')
  })

  it('déconnecté, on relit toujours le collage sans compte, même après la reprise des réglages', async () => {
    const { store, cookies, auth } = await setup()
    await store.load('personal')
    await store.loadPaste('personal')
    expect(settingsPuts()).toHaveLength(1) // la reprise des réglages a eu lieu

    auth.clearSession()

    expect(cookies.getComfortData('inventory_paste')).toBe(PASTE)
    expect(store.localPaste()).toBe(PASTE)
    expect(await store.loadPaste('personal')).toBe(PASTE)
  })

  it('le collage sans compte n\'est pas lu par le personnage connecté (espaces séparés)', async () => {
    const { store, cookies } = await setup()
    await store.load('personal')

    expect(cookies.getComfortData('inventory_paste')).toBeNull()
    expect(store.localPaste()).toBe('')
  })
})
