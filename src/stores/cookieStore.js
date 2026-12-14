import { defineStore } from 'pinia'

// Rien n'est stocké en cookie HTTP sur ce site : tout passe par le localStorage.
// Le vocabulaire "cookie" survit dans les noms de clés historiques uniquement.
// Source de vérité de la stratégie : ODC-strategie-cookies.md, à la racine du projet.

const CONSENT_KEY = 'cookie-consent'
// Ancien format : liste plate ['comfort', 'session']. Migré puis supprimé au chargement.
const LEGACY_CONSENT_KEY = 'cookie-comply'
const COMFORT_DATA_KEY = 'comfort-cookies'

// Rangement des données de confort (14/12/2026). Quatre emplacements, tous sous le préfixe `comfort-` :
//   - `comfort-cookies`        : ce qui est commun au navigateur (BROWSER_KEYS) ;
//   - `comfort-account-<id>`   : ce qui tient au compte (ACCOUNT_KEYS) ;
//   - `comfort-character-<id>` : les saisies des outils, par personnage ;
//   - `comfort-guest`          : les mêmes saisies, sans compte.
// Le rangement se décide ICI, d'après la clé : les appelants gardent `getComfortData(clé)`. Une clé inconnue
// va à l'espace du personnage, pour qu'une clé ajoutée sans y penser ne soit jamais mélangée entre personnages.
// Ce rangement cache, il ne protège pas : tout reste lisible dans le navigateur.
const GUEST_SPACE = 'comfort-guest'
const accountSpace = (id) => `comfort-account-${id}`
const characterSpace = (id) => `comfort-character-${id}`
export const BROWSER_KEYS = ['theme', 'locale', 'remember_me_preference', 'last_login_email']
export const ACCOUNT_KEYS = ['default_character_id']
// `known_characters`, tenue par le store dans l'espace du compte : les personnages déjà vus, pour effacer l'espace de
// celui qui n'existe plus.

// Seuls préfixes que clearConsentedStorage() a le droit de purger. Le jeton d'auth
// (auth_token/auth_user) est un moyen strictement nécessaire au service demandé par
// l'utilisateur : il ne relève pas du consentement et ne doit jamais être emporté ici.
const CONSENTED_PREFIXES = ['cookie-', 'comfort-']

// Recommandation CNIL : resolliciter le consentement au bout de six mois environ.
const RENEWAL_AFTER_MS = 183 * 24 * 60 * 60 * 1000

const DEFAULT_COMFORT_DATA = {
  // Sombre par défaut, DÉLIBÉRÉMENT, sans lire prefers-color-scheme : c'est le thème fini, et
  // le clair n'est pas encore au seuil de contraste. Ce n'est pas un oubli — condition de
  // réouverture dans docs/DECISIONS.md, « Thème sombre par défaut ». Auditer les DEUX thèmes.
  theme: 'dark',
  locale: 'fr',
}

// choiceMadeAt à null = l'utilisateur n'a pas encore répondu (la bannière doit s'afficher).
const NO_CONSENT = { preferences: false, choiceMadeAt: null }

/**
 * Valide le consentement lu en localStorage plutôt que de l'étaler tel quel dans l'état :
 * une valeur bricolée à la main ou un reliquat d'un format futur ne doit pas pouvoir
 * injecter des clés inconnues ni faire passer `preferences` pour accepté.
 * Renvoie null si la valeur est inexploitable — l'appelant repart alors de NO_CONSENT.
 */
function parseConsent(raw) {
  if (!raw) return null
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  if (typeof parsed.preferences !== 'boolean') return null

  const choiceMadeAt = Number.isFinite(parsed.choiceMadeAt) ? parsed.choiceMadeAt : null
  if (choiceMadeAt === null) return null

  // Allowlist stricte : on ne conserve que les deux clés du modèle.
  return { preferences: parsed.preferences, choiceMadeAt }
}

/**
 * Migration de l'ancien format (liste plate) vers le modèle nommé. 'comfort' était la
 * seule catégorie à couvrir un traitement réel ; 'session' n'a jamais rien conditionné
 * (son unique lecteur était un computed mort), donc elle disparaît sans contrepartie.
 * Le périmètre couvert étant identique, on ne resollicite pas l'utilisateur.
 */
function migrateLegacyConsent(raw) {
  if (!raw) return null
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!Array.isArray(parsed)) return null
  return { preferences: parsed.includes('comfort'), choiceMadeAt: Date.now() }
}

/**
 * Les données de confort sont un sac générique, extensible par module (clés ajoutées
 * librement : liste du Guet, relevés de mines par semaine, personnage par défaut...).
 * On valide donc la forme, pas la liste des clés — contrairement au consentement.
 */
function parseComfortData(raw) {
  if (!raw) return null
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  return parsed
}

export const useCookieStore = defineStore('cookie', {
  state: () => ({
    // Modèle nommé et extensible : ajouter une clé ici si un futur module public
    // nécessite un consentement dédié, sans migration de format (§5 de la stratégie).
    consent: { ...NO_CONSENT },
    // Préférences UI (thème, langue) + données saisies dans les outils, pour éviter à
    // l'utilisateur de tout ressaisir. Seule leur PERSISTANCE dépend du consentement :
    // en mémoire, elles fonctionnent toujours (dégradation gracieuse).
    comfortData: { ...DEFAULT_COMFORT_DATA },
    // Les autres espaces, par emplacement (`comfort-account-7`, `comfort-character-12`, `comfort-guest`) : chargés quand
    // leur propriétaire arrive. Sans consentement ils vivent ici le temps de la visite, séparés de la même façon.
    spaces: {},
    // Qui est là : dit par authStore (connexion, déconnexion, changement de personnage). Personne = sans compte.
    owner: { accountId: null, characterId: null },
    // Une écriture a échoué (navigateur plein) : App.vue le dit une fois par visite.
    storageFull: false,
    // Pilote l'ouverture de la modale depuis n'importe où (footer, profil, bannière)
    // sans dépendre d'un state local à CookiesBanner.vue, seul composant qui la monte.
    isPreferencesModalOpen: false,
  }),

  getters: {
    hasUserChoice: (state) => state.consent.choiceMadeAt !== null,
    hasAcceptedPreferences: (state) => state.consent.preferences === true,
    // Change quand les saisies reproposées changent de propriétaire : les écrans qui gardent une saisie repartent alors.
    ownerKey: (state) => `${state.owner.accountId ?? ''}/${state.owner.characterId ?? ''}`,
  },

  actions: {
    /**
     * Vrai si le choix date de plus de six mois : la bannière peut être réaffichée.
     *
     * Action et non getter : un getter Pinia est un computed, mis en cache tant que
     * l'état dont il dépend ne change pas. Comme il ne dépend que de `choiceMadeAt`,
     * il ne se réévaluerait jamais au fil du temps — il renverrait la même valeur
     * pendant toute la session, même six mois plus tard sur un onglet resté ouvert.
     */
    needsRenewal() {
      if (this.consent.choiceMadeAt === null) return false
      return Date.now() - this.consent.choiceMadeAt > RENEWAL_AFTER_MS
    },

    initializeCookies() {
      // Le CHOIX d'abord (14/12/2026) : rien ne s'écrit dans le navigateur avant qu'il soit lu.
      this._loadConsent()

      this._loadSpace(GUEST_SPACE)
      const storedComfort = parseComfortData(localStorage.getItem(COMFORT_DATA_KEY))
      if (!storedComfort) return
      // Mise en ligne du rangement par personnage (14/12/2026) : l'ancien sac commun gardait aussi les saisies des
      // outils, sans propriétaire. Elles ne sont plus relues ; seul ce qui est commun au navigateur l'est. L'ancien
      // `default_character_id` attend le premier compte à qui ce personnage appartient (reconcileAccount), puis s'efface.
      const kept = Object.fromEntries(
        Object.entries(storedComfort).filter(([key]) => BROWSER_KEYS.includes(key) || ACCOUNT_KEYS.includes(key)),
      )
      this.comfortData = { ...this.comfortData, ...kept }
      // Le sac filtré n'est réécrit que si les « Préférences » sont acceptées. Sans choix valide, l'ancien sac reste tel
      // quel, ni écrit ni effacé, jusqu'à la réponse à la bannière : accepter l'écrase par le sac filtré, refuser efface
      // tout (_syncComfortPersistence).
      if (this.hasAcceptedPreferences && Object.keys(kept).length !== Object.keys(storedComfort).length) this._saveComfortData()
    },

    // Le choix des cookies, lu avant tout le reste. L'ancien format est migré puis supprimé.
    _loadConsent() {
      const stored = parseConsent(localStorage.getItem(CONSENT_KEY))
      if (stored) {
        this.consent = stored
        return
      }

      const migrated = migrateLegacyConsent(localStorage.getItem(LEGACY_CONSENT_KEY))
      if (migrated) {
        this.consent = migrated
        this._saveConsent()
      }
      // L'ancienne clé part dans tous les cas : illisible, elle n'a plus rien à dire.
      localStorage.removeItem(LEGACY_CONSENT_KEY)
    },

    // L'emplacement d'une clé pour qui est là : `null` = le sac commun au navigateur.
    _spaceOf(key) {
      if (BROWSER_KEYS.includes(key)) return null
      const { accountId, characterId } = this.owner
      if (accountId === null) return GUEST_SPACE
      if (ACCOUNT_KEYS.includes(key) || characterId === null) return accountSpace(accountId)
      return characterSpace(characterId)
    },

    // Lecture : toujours possible, ne fait que refléter l'état en mémoire.
    getComfortData(key, fallback = null) {
      const space = this._spaceOf(key)
      const bag = space === null ? this.comfortData : this.spaces[space]
      return bag?.[key] ?? fallback
    },

    // Écriture : la valeur change toujours en mémoire (la page/session en cours
    // fonctionne), mais n'est persistée que si les préférences sont acceptées.
    setComfortData(key, value) {
      const space = this._spaceOf(key)
      if (space === null) {
        this.comfortData[key] = value
        if (this.hasAcceptedPreferences) this._saveComfortData()
        return
      }
      if (!this.spaces[space]) this.spaces[space] = {}
      this.spaces[space][key] = value
      if (this.hasAcceptedPreferences) this._saveSpace(space)
    },

    // Suppression : la clé disparaît de la mémoire et, si les préférences sont acceptées, du stockage.
    removeComfortData(key) {
      const space = this._spaceOf(key)
      if (space === null) {
        delete this.comfortData[key]
        if (this.hasAcceptedPreferences) this._saveComfortData()
        return
      }
      if (!this.spaces[space] || !(key in this.spaces[space])) return
      delete this.spaces[space][key]
      if (this.hasAcceptedPreferences) this._saveSpace(space)
    },

    // L'espace « sans compte », lu ou vidé d'une clé quel que soit qui est là. Un seul usage : les réglages d'inventaire
    // faits sans compte, repris par le personnage qui se connecte puis effacés d'ici (inventoryStore, Greg, 14/12/2026).
    getGuestComfortData(key, fallback = null) {
      return this.spaces[GUEST_SPACE]?.[key] ?? fallback
    },

    removeGuestComfortData(key) {
      if (!this.spaces[GUEST_SPACE] || !(key in this.spaces[GUEST_SPACE])) return
      delete this.spaces[GUEST_SPACE][key]
      if (this.hasAcceptedPreferences) this._saveSpace(GUEST_SPACE)
    },

    /**
     * Qui est là, dit par authStore. Charge les espaces du compte et du personnage ; ne supprime rien : se déconnecter
     * ou changer de personnage n'efface aucune saisie, chacun retrouve les siennes en revenant.
     */
    setOwner({ accountId = null, characterId = null } = {}) {
      const next = { accountId, characterId: accountId === null ? null : characterId }
      if (next.accountId !== null) this._loadSpace(accountSpace(next.accountId))
      if (next.characterId !== null) this._loadSpace(characterSpace(next.characterId))
      if (next.accountId !== this.owner.accountId || next.characterId !== this.owner.characterId) this.owner = next
    },

    /**
     * La liste des personnages du compte vient d'arriver du serveur (connexion, `auth/me`). L'espace d'un personnage déjà
     * vu sur ce navigateur et absent de la liste est effacé : ce personnage n'existe plus. L'ancien personnage par
     * défaut, gardé sans propriétaire avant le 14/12/2026, va au premier compte à qui il appartient, et s'efface sinon.
     */
    reconcileAccount(accountId, characterIds) {
      if (accountId === null || accountId === undefined) return
      const space = accountSpace(accountId)
      this._loadSpace(space)
      const bag = this.spaces[space]
      let changed = false

      const known = Array.isArray(bag.known_characters) ? bag.known_characters : []
      for (const id of known) {
        if (!characterIds.includes(id)) this._dropSpace(characterSpace(id))
      }
      if (known.length !== characterIds.length || known.some((id) => !characterIds.includes(id))) {
        bag.known_characters = [...characterIds]
        changed = true
      }

      if ('default_character_id' in this.comfortData) {
        const legacy = this.comfortData.default_character_id
        if (characterIds.includes(legacy) && (bag.default_character_id ?? null) === null) {
          bag.default_character_id = legacy
          changed = true
        }
        delete this.comfortData.default_character_id
        if (this.hasAcceptedPreferences) this._saveComfortData()
      }

      if (changed && this.hasAcceptedPreferences) this._saveSpace(space)
    },

    /** Le compte vient d'être supprimé depuis ce navigateur : son espace et ceux de ses personnages partent avec lui. */
    forgetAccount(accountId, characterIds = []) {
      if (accountId === null || accountId === undefined) return
      const space = accountSpace(accountId)
      this._loadSpace(space)
      const known = Array.isArray(this.spaces[space].known_characters) ? this.spaces[space].known_characters : []
      for (const id of new Set([...known, ...characterIds])) this._dropSpace(characterSpace(id))
      this._dropSpace(space)
    },

    setTheme(theme) {
      this.setComfortData('theme', theme)
    },

    setLocale(locale) {
      this.setComfortData('locale', locale)
    },

    acceptPreferences() {
      this.setConsent(true)
    },

    declinePreferences() {
      this.setConsent(false)
    },

    // Renvoie le succès réel de l'écriture en localStorage (ex. quota dépassé, navigation
    // privée stricte) pour permettre à l'appelant de n'afficher une confirmation que si la
    // persistance a effectivement eu lieu.
    setConsent(preferences) {
      this.consent = { preferences, choiceMadeAt: Date.now() }
      const saved = this._saveConsent()
      this._syncComfortPersistence()
      return saved
    },

    resetConsent() {
      this.consent = { ...NO_CONSENT }
      localStorage.removeItem(CONSENT_KEY)
    },

    openPreferencesModal() {
      this.isPreferencesModalOpen = true
    },

    closePreferencesModal() {
      this.isPreferencesModalOpen = false
    },

    /**
     * Purge ce qui a été stocké sur la base d'un consentement, et rien d'autre.
     * Remplace un ancien clearCookies() qui faisait localStorage.clear() : il aurait
     * déconnecté l'utilisateur en emportant auth_token/auth_user au passage.
     */
    clearConsentedStorage() {
      // API standard length/key(i) plutôt qu'Object.keys : on collecte avant de
      // supprimer, retirer une clé en cours d'itération décale les index suivants.
      const doomed = []
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (key && CONSENTED_PREFIXES.some((prefix) => key.startsWith(prefix))) {
          doomed.push(key)
        }
      }
      for (const key of doomed) {
        localStorage.removeItem(key)
      }
    },

    _saveConsent() {
      try {
        localStorage.setItem(CONSENT_KEY, JSON.stringify(this.consent))
        return true
      } catch (e) {
        console.error('Error saving consent:', e)
        return false
      }
    },

    _saveComfortData() {
      try {
        localStorage.setItem(COMFORT_DATA_KEY, JSON.stringify(this.comfortData))
      } catch (e) {
        console.error('Error saving comfort data:', e)
        this.storageFull = true
      }
    },

    // Un espace déjà en mémoire n'est pas relu : la mémoire fait foi pendant la visite (sans consentement, elle est seule).
    _loadSpace(space) {
      if (this.spaces[space]) return
      this.spaces[space] = parseComfortData(localStorage.getItem(space)) ?? {}
    },

    // Chaque espace s'écrit à part : un espace qui ne tient plus n'empêche pas d'écrire les autres. Vide, il ne laisse rien.
    _saveSpace(space) {
      const bag = this.spaces[space] ?? {}
      try {
        if (Object.keys(bag).length === 0) localStorage.removeItem(space)
        else localStorage.setItem(space, JSON.stringify(bag))
      } catch (e) {
        console.error('Error saving comfort data:', e)
        this.storageFull = true
      }
    },

    _dropSpace(space) {
      delete this.spaces[space]
      localStorage.removeItem(space)
    },

    // Acceptation : persiste ce qui avait été changé en mémoire avant la réponse
    // (ex. thème basculé avant d'avoir répondu à la bannière).
    // Refus ou retrait : purge ce qui avait déjà été stocké, dans TOUS les espaces (la mémoire reste, le temps de la visite).
    _syncComfortPersistence() {
      if (this.hasAcceptedPreferences) {
        this._saveComfortData()
        for (const space of Object.keys(this.spaces)) this._saveSpace(space)
        return
      }
      const doomed = []
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (key && key.startsWith('comfort-')) doomed.push(key)
      }
      localStorage.removeItem(COMFORT_DATA_KEY)
      for (const key of doomed) localStorage.removeItem(key)
    },
  },
})
