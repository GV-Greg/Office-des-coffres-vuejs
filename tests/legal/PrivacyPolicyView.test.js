import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import PrivacyPolicyView from '../../src/views/legal/PrivacyPolicyView.vue'
import { withRealLocales } from '../helpers/withRealLocales.js'
import { readLocale } from '../helpers/readLocale.js'
import { createTestRouter } from '../helpers/testRouter'

// Mock api.js (importé par authStore.js, lui-même importé par router/index.js)
vi.mock('../../src/api.js', () => ({
  http: {
    post: vi.fn(),
    get: vi.fn(),
  }
}))

const localStorageMock = (() => {
  let store = {}
  return {
    getItem:    vi.fn(key => store[key] ?? null),
    setItem:    vi.fn((key, value) => { store[key] = value.toString() }),
    removeItem: vi.fn(key => { delete store[key] }),
    clear:      vi.fn(() => { store = {} }),
  }
})()
Object.defineProperty(window, 'localStorage', { value: localStorageMock })

const messages = {
  fr: {
    Common: { SiteName: 'Office des coffres' },
    Legal: {
      Common: {
        Contact: {
          NameLabel: 'Nom / raison sociale',
          Name: '[À REMPLIR PAR GREG : nom]',
          AddressLabel: 'Adresse',
          Address: '[À REMPLIR PAR GREG : adresse]',
          EmailLabel: 'Email de contact',
          Email: '[À REMPLIR PAR GREG : email]',
        },
      },
      Data: {
        Account: { Title: 'Compte et personnages' },
        Offices: { Title: 'Postes déclarés et Ma province' },
        MinesReport: { Title: 'Bilan des mines' },
        MineRegistry: { Title: 'Registre des mines' },
        BirthRegister: { Title: 'Livre des naissances' },
        BirthHistory: { Title: 'Registre des naissances' },
        Inventory: { Title: 'Gestion des stocks' },
        InventoryBalance: { Title: 'La Balance des stocks' },
        InventoryRegistry: { Title: 'Registre des stocks' },
        Watch: { Title: 'Le Guet' },
Security: { Title: 'La Salle des gardes' },
        Map: { Title: 'Carte des royaumes' },
        Animation: { Title: 'Animation' },
      },
      Privacy: {
        PageTitle: 'Politique de confidentialité',
        Preamble: 'Préambule avec un lien vers {cookiesLink}.',
        CookiesPolicyLink: 'Politique cookies',
        Section1: { Title: '1. Rappel', Content: 'Contenu section 1.' },
        Section2: { Title: '2. Responsable de traitement' },
        Section3: {
          Title: '3. Compte',
          Intro: 'Création optionnelle.',
          AccountFieldsIntro: 'Deux informations :',
          AccountFields: [
            { Label: 'Email', Text: 'pour se connecter.' },
            { Label: 'Mot de passe', Text: 'haché.' },
          ],
          CharacterFieldsIntro: 'Puis les personnages :',
          CharacterFields: [
            { Label: 'Pseudo', Text: 'du jeu.' },
            { Label: 'Ville', Text: 'du référentiel.' },
            { Label: 'Statut', Text: 'validé ou non.' },
          ],
          MineRegistryIntro: 'Si vous tenez le registre, l’Office conserve :',
          MineRegistryFields: [
            { Label: 'Le texte collé', Text: 'tel quel.' },
            { Label: 'La province et le poste', Text: 'du poste, pas de la résidence.' },
          ],
          MinePricesIntro: 'Si vous gérez les prix, l’Office conserve :',
          MinePricesFields: [
            { Label: 'Les prix', Text: 'avec leur date.' },
          ],
          BirthIntro: 'Si vous inscrivez une naissance, l’Office conserve :',
          BirthFields: [
            { Label: 'La naissance', Text: 'chiffrée.' },
          ],
          FinanceIntro: 'Si vous inscrivez un bilan, l’Office conserve :',
          FinanceFields: [
            { Label: 'Les comptes du jour', Text: 'chiffrés.' },
            { Label: 'Ce qui n’est pas conservé', Text: 'les derniers événements.' },
          ],
          AnimIntro: 'Les activités d’Animation se jouent de deux façons.',
          AnimFields: [
            { Label: 'Un pseudo', Text: 'd’organisateur.' },
          ],
          AnimNote: 'Les noms de personnages saisis.',
          AnimActivitiesIntro: 'Selon l’activité :',
          AnimActivities: [
            { Label: 'Décode le code', Text: 'les coffres.' },
            { Label: 'Grille des lots', Text: 'les lots.' },
          ],
          InventoryIntro: 'Si vous utilisez la Gestion des stocks, l’Office conserve :',
          InventoryFields: [
            { Label: 'Vos réglages', Text: 'non chiffrés.' },
            { Label: 'Inventaire comtal', Text: 'avec un historique.' },
          ],
          InventoryNote: 'Aucune interface d’administration n’y donne accès.',
          SecurityIntro: 'Si vous utilisez la Salle des gardes, l’Office conserve :',
          SecurityFields: [
            { Label: 'Votre statut', Text: 'de douanier.' },
            { Label: 'Les listes', Text: 'rouge et verte.' },
          ],
          SecurityNote: 'Aucune interface d’administration ne permet de les consulter.',
          ToolsIntro: 'Outil par outil sur la page {dataLink} :',
        },
        DataPageLink: 'Vos données',
        Section4: {
          Title: '4. Ce que nous faisons',
          Headers: { Data: 'Donnée', Purpose: 'Finalité', LegalBasis: 'Base légale' },
          Rows: [
            { Data: 'Email', Purpose: 'Authentifier', LegalBasis: 'Contrat' },
            { Data: 'Mot de passe', Purpose: 'Vérifier identité', LegalBasis: 'Contrat' },
          ],
          NoCommercialUse: 'Aucun usage commercial.',
        },
        Section5: {
          Title: '5. Conservation',
          ActiveAccount: 'Compte actif : conservé.',
          InactiveAccount: 'Compte inactif : après [À REMPLIR PAR GREG : durée] sans connexion.',
          UnverifiedAccount: 'Compte non confirmé : supprimé après un rappel.',
          DeletedAccount: 'Compte supprimé : effacé.',
          Mandates: 'Postes : tout est effacé SAUF l’historique.',
          MineRegistry: 'Registre : sans limite.',
          MinePrices: 'Prix : sans limite.',
          Births: 'Naissances : sans limite.',
          Finance: 'Finances : sans limite.',
          Animation: 'Animation : contactez {email}.',
          Inventory: 'Stocks : tant que le personnage existe.',
          Security: 'Sécurité : sans limite.',
          TechnicalLogs: 'Logs : 12 mois.',
        },
        Section6: {
          Title: '6. Accessibilité',
          Yourself: 'Vous-même.',
          Editor: "L'éditeur.",
          AdminJournal: "Journal d'administration : qui, où, quand.",
          MineRegistryHolders: 'Le commissaire et le bailli.',
          MinePricesHolders: 'Les trois postes des prix.',
          BirthsHolders: 'Le bailli et le dirigeant.',
          FinanceHolders: 'Finances : le bailli et le dirigeant.',
          AnimationHolders: 'Animation : page visible de tous.',
          InventoryHolders: 'Stocks : le maire et le commissaire au commerce.',
          SecurityHolders: 'Sécurité : le trio et les douaniers.',
          ProvincePlayers: 'Les joueurs de la province.',
          NoOneElse: 'Personne d\'autre.',
          Hosting: 'Hébergeur : [À REMPLIR PAR GREG : hébergeur].',
        },
        Section7: {
          Title: '7. Droits RGPD',
          Intro: 'Vous disposez des droits suivants :',
          Rights: [
            { Label: "Droit d'accès", Text: 'obtenir une copie.' },
            { Label: 'Droit de rectification', Text: 'corriger.' },
          ],
          Complaint: 'Réclamation auprès de l\'{apdLink}.',
          HowToExercise: 'Contactez {email} pour exercer ces droits.',
          SecurityThirdParty: 'Salle des gardes : le recours relève du jeu.',
        },
        Section8: {
          Title: '8. Sécurité',
          Intro: 'Mesures mises en œuvre :',
          Measures: ['Mesure un', 'Mesure deux'],
          BreachNotice: 'Notification en cas de faille.',
        },
        Section9: {
          Title: '9. Cookies et stockage local',
          Content: 'Voir la politique dédiée : {cookiesLink}.',
        },
        Section10: { Title: '10. Modifications', Content: 'Peut être modifiée.' },
        Section11: { Title: '11. Contact', Content: 'Contactez {email}.' },
        LastUpdated: 'Dernière modification : {date}',
      },
    },
  },
}

const i18n = createI18n({ legacy: false, locale: 'fr', messages: withRealLocales(messages) })

// Stub maison (plutôt que `RouterLink: true`) : sérialise `to` dans le href pour pouvoir
// vérifier la cible réelle du lien, pas seulement sa présence.
const RouterLinkStub = {
  props: ['to'],
  template: '<a :href="typeof to === \'string\' ? to : JSON.stringify(to)"><slot /></a>',
}

function mountView() {
  return mount(PrivacyPolicyView, {
    global: {
      plugins: [createPinia(), i18n, createTestRouter('/legal/privacy')],
      stubs: { RouterLink: RouterLinkStub },
    },
  })
}

describe('PrivacyPolicyView', () => {
  beforeEach(() => {
    localStorageMock.clear()
  })

  it('affiche le titre de la page', () => {
    const wrapper = mountView()
    expect(wrapper.text()).toContain('Politique de confidentialité')
  })

  it('affiche les 11 sections de la politique', () => {
    const wrapper = mountView()
    for (const title of [
      '1. Rappel', '2. Responsable de traitement', '3. Compte',
      '4. Ce que nous faisons', '5. Conservation', '6. Accessibilité',
      '7. Droits RGPD', '8. Sécurité', '9. Cookies et stockage local',
      '10. Modifications', '11. Contact',
    ]) {
      expect(wrapper.text()).toContain(title)
    }
  })

  it('garde les placeholders [À REMPLIR PAR GREG] tels quels (responsable de traitement, clés partagées Legal.Common.Contact)', () => {
    const wrapper = mountView()
    expect(wrapper.text()).toContain('[À REMPLIR PAR GREG : nom]')
    expect(wrapper.text()).toContain('[À REMPLIR PAR GREG : adresse]')
    expect(wrapper.text()).toContain('[À REMPLIR PAR GREG : email]')
  })

  it('enveloppe l\'email de contact dans un vrai lien mailto (au moins une occurrence)', () => {
    const wrapper = mountView()
    const links = wrapper.findAll('a[href="mailto:[À REMPLIR PAR GREG : email]"]')
    expect(links.length).toBeGreaterThan(0)
  })

  it('garde les placeholders spécifiques à la politique de confidentialité (durée, hébergeur)', () => {
    const wrapper = mountView()
    expect(wrapper.text()).toContain('[À REMPLIR PAR GREG : durée]')
    expect(wrapper.text()).toContain('[À REMPLIR PAR GREG : hébergeur]')
  })

  it('rend les champs du compte et des personnages (§3)', () => {
    const wrapper = mountView()
    expect(wrapper.text()).toContain('Email')
    expect(wrapper.text()).toContain('pour se connecter.')
    expect(wrapper.text()).toContain('Pseudo')
    expect(wrapper.text()).toContain('du jeu.')
  })

  it('§6 : la ligne du journal d\'administration suit celle de l\'éditeur et précède « Personne d\'autre »', () => {
    const items = mountView().findAll('li').map(li => li.text())
    const editor = items.indexOf("L'éditeur.")
    const journal = items.indexOf("Journal d'administration : qui, où, quand.")
    expect(editor).toBeGreaterThan(-1)
    expect(journal).toBe(editor + 1)
    expect(items.indexOf('Personne d\'autre.')).toBeGreaterThan(journal)
  })

  it('rend le tableau des données traitées (§4)', () => {
    const wrapper = mountView()
    const table = wrapper.find('table')
    expect(table.exists()).toBe(true)
    expect(table.text()).toContain('Authentifier')
    expect(table.text()).toContain('Contrat')
  })

  it('rend la règle des comptes non confirmés (§5)', () => {
    const wrapper = mountView()
    expect(wrapper.text()).toContain('Compte non confirmé : supprimé après un rappel.')
  })

  it('rend les droits RGPD (§7)', () => {
    const wrapper = mountView()
    expect(wrapper.text()).toContain("Droit d'accès")
    expect(wrapper.text()).toContain('Droit de rectification')
  })

  it('rend les mesures de sécurité (§8)', () => {
    const wrapper = mountView()
    expect(wrapper.text()).toContain('Mesure un')
    expect(wrapper.text()).toContain('Mesure deux')
  })

  it('le lien vers la politique cookies est un vrai RouterLink navigable', () => {
    const wrapper = mountView()
    const cookiesLinks = wrapper.findAll('[data-testid="cookies-policy-link"]')
    expect(cookiesLinks.length).toBeGreaterThan(0)
    for (const link of cookiesLinks) {
      expect(link.attributes('href')).toBe(JSON.stringify({ name: 'legal-cookies' }))
    }
  })

  it('le lien APD est un vrai lien externe sécurisé', () => {
    const wrapper = mountView()
    const link = wrapper.find('a[href="https://www.autoriteprotectiondonnees.be"]')
    expect(link.exists()).toBe(true)
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toBe('noopener noreferrer')
  })


  it('rend ce que conserve le Registre des naissances (§3)', () => {
    expect(mountView().findAll('[data-testid="privacy-births"] li').map(li => li.text())).toEqual(['La naissance — chiffrée.'])
  })

  it('rend ce que conserve le Registre financier (§3), juste après les naissances', () => {
    const wrapper = mountView()
    expect(wrapper.findAll('[data-testid="privacy-finance"] li').map(li => li.text()))
      .toEqual(['Les comptes du jour — chiffrés.', 'Ce qui n’est pas conservé — les derniers événements.'])
    expect(wrapper.html().indexOf('data-testid="privacy-finance"')).toBeGreaterThan(wrapper.html().indexOf('data-testid="privacy-births"'))
  })

  // Registre des mines (texte validé le 06/10/2026) : posé AVANT l'ouverture de l'écriture.
  it('rend ce que conserve le Registre des mines (§3)', () => {
    const items = mountView().findAll('[data-testid="privacy-mine-registry"] li').map(li => li.text())
    expect(items).toEqual(['Le texte collé — tel quel.', 'La province et le poste — du poste, pas de la résidence.'])
  })

  it('place la durée du Registre juste après les postes déclarés (§5), et ses destinataires avant « Personne d’autre » (§6)', () => {
    const items = mountView().findAll('li').map(li => li.text())
    expect(items.indexOf('Registre : sans limite.')).toBe(items.indexOf('Postes : tout est effacé SAUF l’historique.') + 1)
    expect(items.indexOf('Prix : sans limite.')).toBe(items.indexOf('Registre : sans limite.') + 1)
    expect(items.indexOf('Sécurité : le trio et les douaniers.')).toBe(items.indexOf("Personne d'autre.") - 1)
    expect(items.indexOf('Stocks : le maire et le commissaire au commerce.')).toBe(items.indexOf('Sécurité : le trio et les douaniers.') - 1)
    expect(items.indexOf('Animation : page visible de tous.')).toBe(items.indexOf('Stocks : le maire et le commissaire au commerce.') - 1)
    expect(items.indexOf('Naissances : sans limite.')).toBe(items.indexOf('Prix : sans limite.') + 1)
    expect(items.indexOf('Finances : le bailli et le dirigeant.')).toBe(items.indexOf('Animation : page visible de tous.') - 1)
    expect(items.indexOf('Le bailli et le dirigeant.')).toBe(items.indexOf('Finances : le bailli et le dirigeant.') - 1)
    expect(items.indexOf('Finances : sans limite.')).toBe(items.indexOf('Naissances : sans limite.') + 1)
    expect(items.indexOf('Les trois postes des prix.')).toBe(items.indexOf('Le bailli et le dirigeant.') - 1)
    expect(items.indexOf('Le commissaire et le bailli.')).toBe(items.indexOf('Les trois postes des prix.') - 1)
  })

  // Animation (Décode le code, Grille des lots) : UN chapitre commun (fil animation-textes-legaux, 11/11/2026).
  it('rend ce que conserve Animation (§3, avec une ligne par activité), sa durée (§5, avec l’adresse de contact) et ses destinataires (§6)', () => {
    const wrapper = mountView()
    expect(wrapper.findAll('[data-testid="privacy-anim"] li').map(li => li.text())).toEqual(['Un pseudo — d’organisateur.'])
    expect(wrapper.findAll('[data-testid="privacy-anim-activities"] li').map(li => li.text()))
      .toEqual(['Décode le code — les coffres.', 'Grille des lots — les lots.'])
    const items = wrapper.findAll('li').map(li => li.text())
    expect(items.indexOf(items.find(t => t.startsWith('Animation : contactez ')))).toBe(items.indexOf('Finances : sans limite.') + 1)
    expect(items.find(t => t.startsWith('Animation : contactez '))).not.toContain('{email}')
  })
  // Gestion des stocks (inventaires) : texte de Cowork validé par Greg le 11/11/2026 (fil inventaire-scopes).
  it('rend ce que conserve la Gestion des stocks (§3), sa durée juste après Animation (§5) et ses destinataires juste avant « Personne d’autre » (§6)', () => {
    const wrapper = mountView()
    expect(wrapper.findAll('[data-testid="privacy-inventory"] li').map(li => li.text()))
      .toEqual(['Vos réglages — non chiffrés.', 'Inventaire comtal — avec un historique.'])
    expect(wrapper.text()).toContain('Aucune interface d’administration n’y donne accès.')
    const items = wrapper.findAll('li').map(li => li.text())
    expect(items.indexOf('Stocks : tant que le personnage existe.')).toBe(items.indexOf(items.find(t => t.startsWith('Animation : contactez '))) + 1)
  })

  // Brief pages-donnees-joueur §3 : la politique porte « une ligne par outil, avec son lien ».
  it("porte une ligne par outil, chacune liée à sa section de la page « Vos données »", () => {
    const links = mountView().findAll('[data-testid="privacy-tools-links"] a')
    expect(links.map(a => a.text())).toEqual([
      'Compte et personnages', 'Postes déclarés et Ma province', 'Bilan des mines',
      'Registre des mines', 'Livre des naissances', 'Registre des naissances', 'Bilan financier', 'Registre financier', 'Gestion des stocks', 'La Balance des stocks', 'Registre des stocks', 'Le Guet', 'La Salle des gardes', 'Carte des royaumes', 'Animation',
    ])
    expect(links[2].attributes('href')).toBe(JSON.stringify({ name: 'legal-data', hash: '#bilan-des-mines' }))
  })

  // Version B (fil pages-donnees-joueur, 06 et 07) : l'exception suit l'absolu qu'elle corrige, et
  // les joueurs de la province précèdent « Personne d'autre en dehors de ce qui précède ».
  it('garde l’exception des postes juste après le compte supprimé (§5), et les joueurs de la province avant les tenants du registre et « Personne d’autre » (§6)', () => {
    const items = mountView().findAll('li').map(li => li.text())
    expect(items.indexOf('Postes : tout est effacé SAUF l’historique.')).toBe(items.indexOf('Compte supprimé : effacé.') + 1)
    expect(items.indexOf('Les joueurs de la province.')).toBe(items.indexOf("Personne d'autre.") - 8)
  })

  // La Salle des gardes (fil module-securite, v2 validée par Greg le 22/11/2026) : durée au §5 juste après les stocks, destinataires au §6
  // juste avant « Personne d’autre », personnes citées au §7 juste après l’adresse de contact.
  it('rend ce que conserve la Salle des gardes (§3), sa durée (§5), ses destinataires (§6) et le paragraphe des personnes citées (§7)', () => {
    const wrapper = mountView()
    expect(wrapper.findAll('[data-testid="privacy-security"] li').map(li => li.text()))
      .toEqual(['Votre statut — de douanier.', 'Les listes — rouge et verte.'])
    expect(wrapper.text()).toContain('Aucune interface d’administration ne permet de les consulter.')
    const items = wrapper.findAll('li').map(li => li.text())
    expect(items.indexOf('Sécurité : sans limite.')).toBe(items.indexOf('Stocks : tant que le personnage existe.') + 1)
    expect(wrapper.find('[data-testid="privacy-security-third-party"]').text()).toBe('Salle des gardes : le recours relève du jeu.')
  })

  // Journal des suppressions de compte (lot 1b, texte validé par Greg le 11/12/2026, non substantiel) : juste après les journaux techniques (§5).
  it('rend le journal des suppressions de compte (§5) juste après les journaux techniques ; son texte anglais existe', () => {
    const wrapper = mountView()
    const items = wrapper.findAll('li').map(li => li.text())
    const log = 'Journal des suppressions de compte (numéro interne du compte, date et voie de suppression, sans adresse ni nom) : conservé 180 jours, puis effacé.'
    expect(items.indexOf(log)).toBeGreaterThan(-1)
    expect(items.indexOf(log)).toBe(items.indexOf('Logs : 12 mois.') + 1)

    // La vue est montée en français : le texte anglais se lit dans la locale réelle.
    expect(readLocale('en').Legal.Privacy.Section5.DeletionLog).toBe(
      'Account deletion log (internal account number, date and deletion path, no address or name): kept for 180 days, then erased.',
    )
  })

  it('affiche une date de dernière modification', () => {
    const wrapper = mountView()
    expect(wrapper.text()).toContain('Dernière modification :')
  })
})

describe('Route /legal/privacy', () => {
  it('est enregistrée, publique et pointe vers PrivacyPolicyView', async () => {
    const { default: router } = await import('../../src/router/index.js')
    const resolved = router.resolve('/legal/privacy')

    expect(resolved.name).toBe('legal-privacy')
    expect(resolved.meta.public).toBe(true)
  })
})
