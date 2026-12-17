import { http } from '@/api.js'
import { useAuthStore } from '@/stores/authStore'
import useSharedResource from '@/use/useSharedResource'

/*
  Le Registre financier côté serveur (GET characters/{id}/finance) : droits (`can_record`), province, `today`, `first_day`.
  ⚠️ Aucune règle ici : qui inscrit, et quels jours, le serveur le dit ; ses refus arrivent en FR et EN (`apiMessage`).
  `characterId` : une ref, un getter ou une valeur ; null = sans compte (prêt tout de suite, rien à lire). Un échec laisse
  `rights` à null : la page reste lisible, seule l'inscription est indisponible.
  🔴 Seule l'ANALYSE du collage part à l'inscription, jamais le texte collé ni les « Derniers événements ».
*/
export default function useFinance(characterId) {
  const authStore = useAuthStore()
  const auth = () => ({ headers: { Authorization: `Bearer ${authStore.getToken}` } })
  const url = (id, suffix = '') => `characters/${id}/finance${suffix}`
  const current = () => (typeof characterId === 'function' ? characterId() : characterId?.value ?? characterId)

  const { data, error, ready, reload } = useSharedResource('finance', characterId, async id => (await http.get(url(id), auth())).data)

  return {
    rights: data,
    error,
    ready,
    reload,
    /** Contexte d'un jour (bailli) : inscription en place, veille inscrite, naissances et prix du jour. */
    day: async date => (await http.get(url(current(), `/days/${date}`), auth())).data,
    /** Inscrit le bilan ; un autre bilan en place répond 409 tant que `confirm_replace` n'est pas donné. */
    record: async body => (await http.post(url(current(), '/reports'), body, auth())).data,
  }
}
