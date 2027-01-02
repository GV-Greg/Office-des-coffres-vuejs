/**
 * Le règlement d'une épreuve du Carrousel, mis en forme pour le forum du jeu, dans la langue de l'interface (retouche de Greg,
 * 02/01/2027) ; les phrases arrivent déjà écrites. Pas de lien : la compétition n'a pas encore de page à partager pour ses épreuves.
 */
import { signBBcode } from '@/modules/bbcodeSignature'

const LABELS = {
  fr: { city: name => `Ville de ${name}`, province: name => `Comté de ${name}`, host: name => `tenu par ${name}`, event: name => `Épreuve : ${name} - Règlement` },
  en: { city: name => `City of ${name}`, province: name => `County of ${name}`, host: name => `hosted by ${name}`, event: name => `Event: ${name} - Rules` },
}

/** Le lieu le plus précis de la compétition, tel que `placeLines` le rend (du royaume à la ville). */
function placeText(lines, label) {
  const last = lines.at(-1)
  if (!last) return ''
  if (last.level === 'City') return label.city(last.name)
  if (last.level === 'Province') return label.province(last.name)
  return last.name
}

/**
 * @param {Object} rules { competition, place (lignes de `placeLines`), host, event (nom saisi ou type), sentences, locale }
 * @returns {string}
 */
export function rulesBBcode({ competition, place, host, event, sentences, locale = 'fr' }) {
  const label = LABELS[locale] ?? LABELS.fr
  const lines = [
    `[color=darkcyan][size=18][b]${competition}[/b][/size][/color]`,
    `[size=12]${[placeText(place, label), label.host(host)].filter(Boolean).join(' · ')}[/size]`,
    '',
    `[size=14][b]${label.event(event)}[/b][/size]`,
    '[list]',
    ...sentences.map(sentence => `[*] ${sentence}`),
    '[/list]',
  ]
  return signBBcode(lines.join('\n'), { activity: true, locale })
}
