import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { createI18n } from 'vue-i18n'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createTestRouter } from '../helpers/testRouter'
import ProfilView from '../../src/views/auth/ProfilView.vue'

vi.mock('../../src/api.js', () => ({
  http: { get: vi.fn() }
}))

vi.mock('notivue', () => ({
  push: { success: vi.fn(), error: vi.fn() }
}))

import { http } from '../../src/api.js'
import { push } from 'notivue'
import { withRealLocales } from '../helpers/withRealLocales.js'

const i18n = createI18n({
  legacy: false,
  locale: 'fr',
  messages: withRealLocales({
    fr: {
      Profil: {
        Title: 'Mon personnage | Mes personnages',
        NoCharacter: "Vous n'avez pas encore de personnage.",
        AddCharacter: 'Ajouter un personnage',
        ActiveCharacter: 'Personnage actif à la connexion',
        SetActive: 'Définir comme actif à la connexion',
        Status: { ValidatedBadge: 'Validé', PendingBadge: 'En attente', PendingMessage: 'En attente.' },
        DeleteAccount: {
          SectionTitle: 'Suppression du compte',
          Warning: 'Action irréversible.',
          Button: 'Supprimer mon compte',
          Step1Title: 'Supprimer votre compte',
          Step1Text: 'Voici ce qui sera effacé.',
          Step1ItemEmail: 'votre email ;',
          Step1ItemCharacters: 'vos personnages : {names} ;',
          Step1ItemPreferences: 'vos préférences.',
          Step1Continue: 'Continuer',
          Step1Cancel: 'Annuler',
          Step2Title: 'Confirmation',
          Step2Text: 'Saisissez votre mot de passe.',
          Step2PasswordLabel: 'Mot de passe',
          Step2Confirm: 'Supprimer',
          SuccessToast: 'Compte supprimé.',
        },
        DataExport: {
          SectionTitle: 'Mes données',
          Text: 'Deux copies de vos données.',
          PdfHint: 'Le résumé donne des compteurs.',
          JsonHint: 'La copie complète contient tout le détail.',
          Button: 'Télécharger le résumé (PDF)',
          ButtonJson: 'Télécharger la copie complète (JSON)',
          Preparing: 'Préparation…',
          SuccessToast: 'Vos données ont été téléchargées.',
          RateLimitToast: 'Trop de demandes. Réessayez dans une minute.',
          ErrorToast: 'Le téléchargement a échoué. Réessayez plus tard.',
        },
      },
      Cookies: { Button: { Preferences: 'Gérer mes préférences' } },
      Auth: { Errors: { NetworkError: 'Erreur réseau.' } },
    },
    en: {
      Profil: {
        Title: 'My character | My characters',
        NoCharacter: "You don't have a character yet.",
        AddCharacter: 'Add a character',
        ActiveCharacter: 'Active character at login',
        SetActive: 'Set as active at login',
        Status: { ValidatedBadge: 'Validated', PendingBadge: 'Pending', PendingMessage: 'Pending validation.' },
        DeleteAccount: {
          SectionTitle: 'Delete account',
          Warning: 'Irreversible.',
          Button: 'Delete my account',
          Step1Title: 'Delete account',
          Step1Text: 'What will be deleted.',
          Step1ItemEmail: 'your email;',
          Step1ItemCharacters: 'your characters: {names};',
          Step1ItemPreferences: 'your preferences.',
          Step1Continue: 'Continue',
          Step1Cancel: 'Cancel',
          Step2Title: 'Confirm',
          Step2Text: 'Enter your password.',
          Step2PasswordLabel: 'Password',
          Step2Confirm: 'Delete',
          SuccessToast: 'Account deleted.',
        },
        DataExport: {
          SectionTitle: 'My data',
          Text: 'Two copies of your data.',
          PdfHint: 'The summary gives counts.',
          JsonHint: 'The complete copy contains every detail.',
          Button: 'Download the summary (PDF)',
          ButtonJson: 'Download the complete copy (JSON)',
          Preparing: 'Preparing…',
          SuccessToast: 'Your data has been downloaded.',
          RateLimitToast: 'Too many requests. Please try again in a minute.',
          ErrorToast: 'The download failed. Please try again later.',
        },
      },
      Cookies: { Button: { Preferences: 'Manage preferences' } },
      Auth: { Errors: { NetworkError: 'Network error.' } },
    },
  })
})

function mountProfil(token = 'fake-token') {
  const router = createTestRouter('/app/profil')

  const wrapper = mount(ProfilView, {
    global: {
      plugins: [
        createTestingPinia({
          createSpy: vi.fn,
          initialState: {
            auth: {
              user: { id: 1, email: 'test@test.com', characters: [] },
              token,
            }
          }
        }),
        i18n,
        router,
      ],
      stubs: { NavMenu: true, CharacterMandates: true, CityCascadeSelect: true }
    }
  })
  return wrapper
}

describe('DataExport — ProfilView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    i18n.global.locale.value = 'fr'
    URL.createObjectURL = vi.fn().mockReturnValue('blob:fake-url')
    URL.revokeObjectURL = vi.fn()
    vi.spyOn(document.body, 'appendChild').mockImplementation((el) => { el.click?.(); return el })
    vi.spyOn(document.body, 'removeChild').mockReturnValue(undefined)
  })

  it('affiche la section « Mes données » et les deux boutons dans les deux langues', async () => {
    const wrapper = mountProfil()
    expect(wrapper.find('[data-testid="data-export-section"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="export-data-button"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="export-json-button"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Mes données')
    expect(wrapper.text()).toContain('Télécharger le résumé (PDF)')
    expect(wrapper.text()).toContain('Télécharger la copie complète (JSON)')
    expect(wrapper.text()).toContain('Le résumé donne des compteurs.')
    expect(wrapper.text()).toContain('La copie complète contient tout le détail.')

    i18n.global.locale.value = 'en'
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('My data')
    expect(wrapper.text()).toContain('Download the summary (PDF)')
    expect(wrapper.text()).toContain('Download the complete copy (JSON)')
  })

  it('les textes réels du profil existent et diffèrent dans les deux langues (résumé PDF, copie JSON)', () => {
    for (const lang of ['fr', 'en']) {
      const bundle = JSON.parse(readFileSync(resolve(__dirname, `../../src/locales/${lang}.json`), 'utf8'))
      const block = bundle.Profil.DataExport
      for (const key of ['Text', 'PdfHint', 'JsonHint', 'Button', 'ButtonJson']) {
        expect(block[key], `${lang}.Profil.DataExport.${key}`).toBeTruthy()
      }
      expect(block.Button).not.toBe(block.ButtonJson)
      expect(block.Button).toContain('PDF')
      expect(block.ButtonJson).toContain('JSON')
    }
  })

  it('le bouton JSON appelle la route de la copie complète et télécharge un fichier .json', async () => {
    http.get.mockResolvedValueOnce({ data: new Blob(['{}'], { type: 'application/json' }) })

    const wrapper = mountProfil()
    await wrapper.find('[data-testid="export-json-button"]').trigger('click')
    await flushPromises()

    expect(http.get).toHaveBeenCalledOnce()
    expect(http.get.mock.calls[0][0]).toBe('auth/account/export')
    expect(http.get.mock.calls[0][1]).toMatchObject({ responseType: 'blob', headers: { Authorization: 'Bearer fake-token' } })
    const today = new Date().toISOString().slice(0, 10)
    expect(document.body.appendChild.mock.calls[0]?.[0]?.download).toBe(`office-des-coffres-export-${today}.json`)
    expect(push.success).toHaveBeenCalledWith('Vos données ont été téléchargées.')
  })

  it('le bouton PDF appelle toujours la route du résumé', async () => {
    http.get.mockResolvedValueOnce({ data: new Blob(['%PDF-'], { type: 'application/pdf' }) })

    const wrapper = mountProfil()
    await wrapper.find('[data-testid="export-data-button"]').trigger('click')
    await flushPromises()

    expect(http.get.mock.calls[0][0]).toBe('auth/account/export/pdf')
  })

  it('pendant un téléchargement, les deux boutons sont désactivés, et seul celui du clic dit « Préparation… »', async () => {
    let resolveRequest
    http.get.mockReturnValueOnce(new Promise((resolve) => { resolveRequest = resolve }))

    const wrapper = mountProfil()
    wrapper.find('[data-testid="export-json-button"]').trigger('click')
    await wrapper.vm.$nextTick()

    const json = wrapper.find('[data-testid="export-json-button"]')
    const pdf = wrapper.find('[data-testid="export-data-button"]')
    expect(json.attributes('disabled')).toBeDefined()
    expect(pdf.attributes('disabled')).toBeDefined()
    expect(json.attributes('aria-busy')).toBe('true')
    expect(pdf.attributes('aria-busy')).toBe('false')
    expect(json.text()).toBe('Préparation…')
    expect(pdf.text()).toBe('Télécharger le résumé (PDF)')

    resolveRequest({ data: new Blob(['{}'], { type: 'application/json' }) })
    await flushPromises()
    expect(json.attributes('disabled')).toBeUndefined()
    expect(pdf.attributes('disabled')).toBeUndefined()
  })

  it('429 sur le bouton JSON : toast dédié, boutons réactivés', async () => {
    http.get.mockRejectedValueOnce({ response: { status: 429 } })

    const wrapper = mountProfil()
    await wrapper.find('[data-testid="export-json-button"]').trigger('click')
    await flushPromises()

    expect(push.error).toHaveBeenCalledWith('Trop de demandes. Réessayez dans une minute.')
    expect(wrapper.find('[data-testid="export-json-button"]').attributes('disabled')).toBeUndefined()
  })

  it('désactive le bouton et pose aria-busy pendant le téléchargement', async () => {
    let resolveRequest
    http.get.mockReturnValueOnce(new Promise((resolve) => { resolveRequest = resolve }))

    const wrapper = mountProfil()
    const button = wrapper.find('[data-testid="export-data-button"]')

    expect(button.attributes('disabled')).toBeUndefined()
    expect(button.attributes('aria-busy')).toBe('false')

    button.trigger('click')
    await wrapper.vm.$nextTick()

    expect(button.attributes('disabled')).toBeDefined()
    expect(button.attributes('aria-busy')).toBe('true')
    expect(button.text()).toBe('Préparation…')

    resolveRequest({ data: new Blob(['{}'], { type: 'application/json' }) })
    await flushPromises()
  })

  it('succès : createObjectURL appelé, nom daté, revokeObjectURL suivi, toast succès', async () => {
    http.get.mockResolvedValueOnce({ data: new Blob(['{}'], { type: 'application/json' }) })

    const wrapper = mountProfil()
    await wrapper.find('[data-testid="export-data-button"]').trigger('click')
    await flushPromises()

    expect(URL.createObjectURL).toHaveBeenCalledOnce()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake-url')
    const today = new Date().toISOString().slice(0, 10)
    const anchor = document.body.appendChild.mock.calls[0]?.[0]
    expect(anchor?.download).toBe(`office-des-coffres-export-${today}.pdf`)
    expect(push.success).toHaveBeenCalledWith('Vos données ont été téléchargées.')
    expect(wrapper.find('[data-testid="export-data-button"]').attributes('disabled')).toBeUndefined()
  })

  it('429 : toast dédié, bouton réactivé', async () => {
    http.get.mockRejectedValueOnce({ response: { status: 429 } })

    const wrapper = mountProfil()
    await wrapper.find('[data-testid="export-data-button"]').trigger('click')
    await flushPromises()

    expect(push.error).toHaveBeenCalledWith('Trop de demandes. Réessayez dans une minute.')
    expect(wrapper.find('[data-testid="export-data-button"]').attributes('disabled')).toBeUndefined()
  })

  it('autre erreur : toast générique, bouton réactivé', async () => {
    http.get.mockRejectedValueOnce({ response: { status: 500 } })

    const wrapper = mountProfil()
    await wrapper.find('[data-testid="export-data-button"]').trigger('click')
    await flushPromises()

    expect(push.error).toHaveBeenCalledWith('Le téléchargement a échoué. Réessayez plus tard.')
    expect(wrapper.find('[data-testid="export-data-button"]').attributes('disabled')).toBeUndefined()
  })
})
