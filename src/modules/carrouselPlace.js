import { translateKingdomName } from '@/modules/kingdomTranslations'

/*
  Le lieu d'une compétition du Carrousel, tel que le serveur le sert ({ kingdom, province, city }, chacun { id, name } ou nul), en lignes à
  afficher du plus large au plus fin : le royaume (son nom dans la langue de la page), la province, la ville. Un niveau non retenu n'a pas
  de ligne. Pur : aucun texte d'interface (`level` désigne le libellé, que la page traduit).
*/
export function placeLines(place, locale) {
  if (!place) return []
  return [
    place.kingdom?.name ? { level: 'Kingdom', name: translateKingdomName(place.kingdom.name, locale) } : null,
    place.province?.name ? { level: 'Province', name: place.province.name } : null,
    place.city?.name ? { level: 'City', name: place.city.name } : null,
  ].filter(Boolean)
}
