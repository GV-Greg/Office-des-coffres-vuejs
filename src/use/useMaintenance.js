import { ref, computed } from 'vue'

// Mode maintenance (18/11/2026).
//
// Quand l'Office est fermé, l'API répond 503 `{ message: "maintenance", retry_after }` à tout appel.
// api.js le signale ici (reportMaintenance) et MaintenanceNotice affiche sa page, embarquée dans
// l'application : elle ne dépend d'aucun appel à l'API.
//
// Accès administrateur : le secret de `php artisan down --secret` (posé par le workflow de déploiement) est TAPÉ par
// l'administrateur dans le champ de la page de maintenance, envoyé UNE fois à l'API (`POST maintenance/bypass`, voir
// maintenanceProbe.tryBypass), qui répond par un cookie HttpOnly de 12 h que le navigateur renvoie ensuite tout seul. Le site
// ne garde donc JAMAIS le secret : ni stockage du navigateur, ni en-tête sur chaque appel, ni adresse (l'ancienne entrée
// `/maintenance/<secret>` ne lit plus rien). Sert à essayer une mise à jour avant de rouvrir l'Office.
//
// 🔴 Stockage : seulement un DRAPEAU « accès actif » (la valeur est toujours `1`, rien de sensible) dans l'onglet (sessionStorage).
// Il sert à n'envoyer le cookie (`withCredentials`) qu'aux appels d'un administrateur qui a ouvert l'accès, et à afficher le
// liseré « accès de maintenance ». Hors consentement, comme le jeton d'auth (liste blanche de tests/enforcement/storage-usage).

export const DEFAULT_RETRY_SECONDS = 300

const STORAGE_KEY = 'maintenance_access'
// Ancienne clé (jusqu'au 06/12/2026) : elle gardait le SECRET lui-même. Effacée au chargement d'un onglet qui l'aurait encore.
const LEGACY_STORAGE_KEY = 'maintenance_bypass'
// Le secret voyage dans le corps d'une requête : on n'en accepte que la forme que le workflow de déploiement impose
// (scripts/maintenance.sh côté backend).
const SECRET_PATTERN = /^[A-Za-z0-9_-]{1,128}$/

const isMaintenance = ref(false)
const retryAfter = ref(DEFAULT_RETRY_SECONDS)
// Vérification de démarrage en cours (use/maintenanceProbe.js) : le loader global couvre le site
// tant que l'API n'a pas dit si l'Office est ouvert, pour qu'un site fermé ne s'affiche pas une
// seconde avant sa page de maintenance (Greg, 18/11/2026).
const isChecking = ref(false)

const readStoredAccess = () => {
  try {
    sessionStorage.removeItem(LEGACY_STORAGE_KEY)
    return sessionStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

const access = ref(readStoredAccess())

// Une 503 de maintenance : celle de Laravel porte `message: "maintenance"`. Un 503 quelconque
// de l'hébergeur n'est PAS une maintenance (il n'a pas ce corps) : l'appelant affiche son
// erreur réseau habituelle.
export const isMaintenanceError = (error) =>
  error?.response?.status === 503 && error.response.data?.message === 'maintenance'

export const reportMaintenance = (error) => {
  const seconds = Number(error?.response?.data?.retry_after)
  retryAfter.value = Number.isFinite(seconds) && seconds > 0 ? seconds : DEFAULT_RETRY_SECONDS
  isMaintenance.value = true
}

export const setChecking = (value) => {
  isChecking.value = value
}

export const isValidBypassSecret = (secret) => SECRET_PATTERN.test(secret ?? '')

export const hasBypassAccess = () => access.value

// L'accès vient d'être ouvert (l'API a posé le cookie, maintenanceProbe.tryBypass l'a vérifié) : on lève le drapeau.
export const grantBypass = () => {
  access.value = true
  // Un accès ouvert, c'est la page de maintenance affichée avant qui se retire.
  isMaintenance.value = false
  try {
    sessionStorage.setItem(STORAGE_KEY, '1')
  } catch {
    // Stockage refusé : le drapeau reste en mémoire, valable jusqu'au rechargement de la page.
  }
}

// « Quitter cet accès » : le cookie n'est plus envoyé (il expire de lui-même au bout de 12 h).
export const clearBypass = () => {
  access.value = false
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // rien à retirer
  }
}

export default function useMaintenance() {
  return {
    isMaintenance,
    isChecking,
    retryAfter,
    hasBypass: computed(() => access.value),
    grantBypass,
    clearBypass,
  }
}
