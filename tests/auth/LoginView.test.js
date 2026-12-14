import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { createI18n } from 'vue-i18n'
import LoginView from '../../src/views/auth/LoginView.vue'
import SelectorMenu from '../../src/components/SelectorMenu.vue'
import { useAuthStore } from '../../src/stores/authStore'
import { useCookieStore } from '../../src/stores/cookieStore'
import useNavigationLoading from '../../src/use/useNavigationLoading'
import { withRealLocales } from '../helpers/withRealLocales.js'
import { createTestRouter } from '../helpers/testRouter'

vi.mock('notivue', () => ({
  push: { error: vi.fn() }
}))

// Mock api.js (importé par authStore.js)
vi.mock('../../src/api.js', () => ({
  http: {
    post: vi.fn(),
    get: vi.fn(),
  }
}))

const i18n = createI18n({
  legacy: false,
  locale: 'fr',
  messages: withRealLocales({
    fr: {
      Common: { SiteName: 'Office des coffres' },
      Login: {
        EnterWithoutAccount: 'Entrez sans compte',
        Heading: 'Connectez-vous',
        SubmitButton: 'Se connecter',
        NoAccount: "Vous n'avez pas de compte ?",
        RegisterLink: 'Enregistrez-vous!',
        UnverifiedWarning: 'Vérifiez votre boîte mail.',
        ResendButton: "Renvoyer l'email de vérification"
      },
      VerifyEmail: {
        ResendSuccess: 'Un nouveau lien vient de vous être envoyé.'
      },
      Auth: {
        EmailPlaceholder: 'Entrez votre email',
        PasswordPlaceholder: 'Entrez votre mot de passe',
        RememberMe: 'Rester connecté',
        Errors: {
          RequiredFields: "Vous n'avez pas rempli les champs requis !",
          EmailTooLong: "L'email doit contenir moins de 190 caractères !",
          PasswordTooShort: 'Le mot de passe doit contenir plus de 8 caractères !',
          PasswordTooLong: 'Le mot de passe doit contenir moins de 190 caractères !'
        }
      },
      email: 'email',
      password: 'mot de passe'
    }
  })
})

function mountLogin() {
  return mount(LoginView, {
    global: {
      plugins: [createTestingPinia({ createSpy: vi.fn }), i18n, createTestRouter('/login')],
      stubs: { RouterLink: true, SelectorMenu: true }
    }
  })
}

async function fillAndSubmit(wrapper, { email = 'buldo@test.com', password = 'password123' } = {}) {
  await wrapper.find('input[name="email"]').setValue(email)
  await wrapper.find('input[name="password"]').setValue(password)
  await wrapper.find('form').trigger('submit')
  await wrapper.vm.$nextTick()
}

describe('LoginView', () => {
  it('affiche le sélecteur thème/langue (dark mode + langue toujours disponibles)', () => {
    const wrapper = mountLogin()
    expect(wrapper.findComponent(SelectorMenu).exists()).toBe(true)
  })

  it("n'affiche pas le bandeau email non vérifié par défaut", () => {
    const wrapper = mountLogin()
    expect(wrapper.find('[data-testid="unverified-warning"]').isVisible()).toBe(false)
  })

  it("affiche le bandeau si l'email n'est pas encore vérifié", async () => {
    const wrapper = mountLogin()
    const authStore = useAuthStore()
    authStore.login.mockRejectedValueOnce({ response: { data: { message: 'Email non vérifié.' } } })

    await fillAndSubmit(wrapper)

    expect(wrapper.find('[data-testid="unverified-warning"]').isVisible()).toBe(true)
  })

  it("n'affiche pas le bandeau pour une autre erreur (ex. mauvais mot de passe)", async () => {
    const wrapper = mountLogin()
    const authStore = useAuthStore()
    authStore.login.mockRejectedValueOnce({ response: { data: { message: 'Identifiants incorrects.' } } })

    await fillAndSubmit(wrapper)

    expect(wrapper.find('[data-testid="unverified-warning"]').isVisible()).toBe(false)
  })

  it('transmet remember_me=false par défaut (case "Rester connecté" non cochée)', async () => {
    const wrapper = mountLogin()
    const authStore = useAuthStore()
    authStore.login.mockRejectedValueOnce({ response: { data: { message: 'Identifiants incorrects.' } } })

    await fillAndSubmit(wrapper)

    expect(authStore.login).toHaveBeenCalledWith(expect.objectContaining({ remember_me: false }))
  })

  it('transmet remember_me=true quand la case "Rester connecté" est cochée', async () => {
    const wrapper = mountLogin()
    const authStore = useAuthStore()
    authStore.login.mockRejectedValueOnce({ response: { data: { message: 'Identifiants incorrects.' } } })

    await wrapper.find('input[name="remember_me"]').setValue(true)
    await fillAndSubmit(wrapper)

    expect(authStore.login).toHaveBeenCalledWith(expect.objectContaining({
      email: 'buldo@test.com', password: 'password123', remember_me: true,
    }))
  })

  // Se connecter, c'est entrer dans l'Office (Greg, 14/12/2026) : l'écran tenu pendant l'envoi puis la navigation prend le
  // contexte `entry` (« Vous entrez dans l'Office », portique orange), jamais `office` (« Vous entrez dans la salle »).
  it('l\'envoi de la connexion tient l\'écran « Vous entrez dans l\'Office » (contexte « entry »)', async () => {
    const { navigationContext, stopNavigationLoading } = useNavigationLoading()
    stopNavigationLoading()
    navigationContext.value = 'office'
    const wrapper = mountLogin()
    const authStore = useAuthStore()
    // Envoi en cours, jamais terminé : on lit le contexte pendant l'attente.
    authStore.login.mockReturnValueOnce(new Promise(() => {}))

    await fillAndSubmit(wrapper)

    expect(authStore.login).toHaveBeenCalled()
    expect(navigationContext.value).toBe('entry')
    stopNavigationLoading()
  })
})

describe('LoginView — pré-remplissage "Rester connecté" (Refinement Option B)', () => {
  it('pré-coche la case et pré-remplit l\'email si mémorisés dans le cookieStore', () => {
    const pinia = createTestingPinia({ createSpy: vi.fn })
    const cookieStore = useCookieStore(pinia)
    cookieStore.getComfortData.mockImplementation((key, fallback) => ({
      remember_me_preference: true,
      last_login_email: 'buldo@test.com',
    })[key] ?? fallback)

    const wrapper = mount(LoginView, {
      global: {
        plugins: [pinia, i18n, createTestRouter('/login')],
        stubs: { RouterLink: true, SelectorMenu: true }
      }
    })

    expect(wrapper.find('input[name="email"]').element.value).toBe('buldo@test.com')
    expect(wrapper.find('input[name="remember_me"]').element.checked).toBe(true)
  })

  it("n'affiche pas une adresse mémorisée sans « Rester connecté » (reliquat d'avant la règle du 12/12/2026)", () => {
    const pinia = createTestingPinia({ createSpy: vi.fn })
    const cookieStore = useCookieStore(pinia)
    cookieStore.getComfortData.mockImplementation((key, fallback) => ({
      remember_me_preference: false,
      last_login_email: 'reliquat@test.com',
    })[key] ?? fallback)

    const wrapper = mount(LoginView, {
      global: {
        plugins: [pinia, i18n, createTestRouter('/login')],
        stubs: { RouterLink: true, SelectorMenu: true }
      }
    })

    expect(wrapper.find('input[name="email"]').element.value).toBe('')
    expect(wrapper.find('input[name="remember_me"]').element.checked).toBe(false)
  })

  it("case décochée et email vide par défaut (rien mémorisé — pas de consentement, ou consentement retiré)", () => {
    const wrapper = mountLogin()

    expect(wrapper.find('input[name="email"]').element.value).toBe('')
    expect(wrapper.find('input[name="remember_me"]').element.checked).toBe(false)
  })
})

describe('LoginView — logo à la place du titre texte (identité visuelle, 27/09/2026)', () => {
  it('le titre de page est le logo, nommé par le nom du site traduit', () => {
    const wrapper = mountLogin()
    const img = wrapper.find('h1 img')
    expect(img.exists()).toBe(true)
    expect(img.attributes('alt')).toBe('Office des coffres')
  })

  it("n'envoie qu'une tentative tant que la première est en attente (le limiteur les compte toutes)", async () => {
    const wrapper = mountLogin()
    const authStore = useAuthStore()
    let reject
    authStore.login.mockReturnValueOnce(new Promise((_, r) => { reject = r }))
    await fillAndSubmit(wrapper)
    await wrapper.find('form').trigger('submit')
    expect(authStore.login).toHaveBeenCalledTimes(1)

    // Un échec rend la main : la tentative suivante part.
    reject({ response: { data: { message: 'Identifiants incorrects.' } } })
    await flushPromises()
    authStore.login.mockRejectedValueOnce({ response: { data: { message: 'Identifiants incorrects.' } } })
    await wrapper.find('form').trigger('submit')
    expect(authStore.login).toHaveBeenCalledTimes(2)
  })
})

