import { http } from '@/api.js'
import { useAuthStore } from '@/stores/authStore'
import useSharedResource from '@/use/useSharedResource'

/*
  Le Registre financier côté serveur (GET characters/{id}/finance) : droits (`can_record`, `read`, `past_mandates`), province, `today`,
  `first_day` ; et ses lectures (lot 2).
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
    /** Le Registre financier du mandat en cours (bailli et dirigeant). */
    registry: async () => (await http.get(url(current(), '/registry'), auth())).data,
    /** Un mandat passé, lecture seule. */
    pastMandate: async id => (await http.get(url(current(), `/mandates/${id}`), auth())).data,
    /** Un jour du registre en entier (jours d'avant le mandat du lecteur). */
    registryDay: async date => (await http.get(url(current(), `/registry/days/${date}`), auth())).data,
    /** Inscrit le bilan ; un autre bilan en place répond 409 tant que `confirm_replace` n'est pas donné. */
    record: async body => (await http.post(url(current(), '/reports'), body, auth())).data,
  }
}
