import { http } from '@/api.js'
import { useAuthStore } from '@/stores/authStore'

/*
  Appels de l'API du Carrousel : les compétitions d'un personnage (le Tenant) et la page partagée. Toujours avec un compte pour organiser :
  il n'y a ni mot de passe ni gestion sans compte. Aucune règle ici : qui peut gérer, l'interrupteur, les règles de l'adresse et du lieu,
  tout vient du serveur, et ses refus arrivent en français et en anglais (`apiMessage`, `apiFieldErrors`).
*/
export default function useCarrousel() {
  const authStore = useAuthStore()
  const auth = () => ({ headers: { Authorization: `Bearer ${authStore.getToken}` } })
  const one = id => `carrousel-competitions/${id}`

  return {
    /** Page partagée, par l'adresse, sans compte. */
    async show(slug) {
      const { data } = await http.get(`anim/carrousel-competitions/${encodeURIComponent(slug)}`)
      return data.competition
    },
    /** Aperçu et disponibilité de l'adresse : { proposal, slug, valid, taken, min, max }. SEULE source des règles. */
    async slug({ name, slug } = {}) {
      const params = {}
      if (name !== undefined) params.name = name
      if (slug !== undefined) params.slug = slug
      const { data } = await http.get('anim/carrousel-slug', { params, ...auth() })
      return data
    },
    /** Types d'épreuve ouverts, dans l'ordre d'affichage ; aucun si le Carrousel est éteint. */
    async eventTypes() {
      const { data } = await http.get('anim/carrousel-event-types', auth())
      return data.types
    },
    async list(characterId) {
      const { data } = await http.get(`characters/${characterId}/carrousel-competitions`, auth())
      return data.competitions
    },
    async create(characterId, body) {
      const { data } = await http.post(`characters/${characterId}/carrousel-competitions`, body, auth())
      return data.competition
    },
    async update(id, body) {
      const { data } = await http.patch(one(id), body, auth())
      return data.competition
    },
    async close(id) {
      const { data } = await http.post(`${one(id)}/close`, {}, auth())
      return data.competition
    },
    async reopen(id) {
      const { data } = await http.post(`${one(id)}/reopen`, {}, auth())
      return data.competition
    },
    async remove(id) {
      await http.delete(one(id), auth())
    },
  }
}
