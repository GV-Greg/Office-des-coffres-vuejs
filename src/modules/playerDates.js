import { gameYear } from '@/modules/gameCalendar'

/**
 * Le calendrier appartient au CHAMP DE DATE, pas à l'écran : une date se montre toujours dans la même année sur toutes les surfaces joueur.
 * Ce tableau est la SEULE déclaration de cette règle côté frontend — aucun composant ne choisit
 * lui-même entre 1474 et 2026.
 *
 * `game` : un fait de jeu (élection, prise de fonction, durée d'un mandat) → année du jeu.
 * `real` : un acte de l'Office (décision, révocation, vérification) → année réelle.
 *
 * Un champ absent d'ici lève une erreur : une date nouvelle doit être classée avant d'être affichée,
 * sans quoi elle prendrait en silence la convention de sa voisine.
 */
export const DATE_FIELDS = Object.freeze({
  // Mandats (API /mandates)
  declared_started_at: 'game',
  started_at: 'game',
  in_office_from: 'game',
  valid_until: 'game',
  holds_until: 'game',
  // Périodes de poste (office_history)
  period_started_at: 'game',
  period_ended_at: 'game',
  // Historique des postes d'une province (« Ma province » — API characters/{id}/province)
  history_started_at: 'game',
  history_ended_at: 'game',
  // Prix des mines par période (API provinces/{id}/mine-prices) : toutes les dates se lisent en année du
  // JEU (Greg, 15/10/2026), la saisie et la correction comprises.
  price_effective_from: 'game',
  price_created_at: 'game',
  price_updated_at: 'game',
  // Historique des inventaires de la province (API characters/{id}/inventory/province) : jour où l'inventaire a été collé,
  // lu en année du JEU comme les relevés des mines.
  inventory_snapshot_date: 'game',
  // Livre des naissances (API characters/{id}/livestock) : jour d'une naissance, date d'effet d'un prix de la nourriture et
  // bornes d'un mandat passé — des faits de jeu, en année du JEU.
  livestock_birth_day: 'game',
  livestock_price_from: 'game',
  livestock_mandate_from: 'game',
  livestock_mandate_until: 'game',
  // Registre de douane (module Sécurité) : jour du jeu d'un bilan et jour d'ajout d'une entrée de liste, lus en année du JEU (comme les relevés
  // des mines et les inventaires).
  // Registre des mines, mandats PASSÉS (fil bilans-passes-mines) : entrée en fonction et fin d'un mandat — des faits de jeu, en année du JEU.
  mine_mandate_from: 'game',
  mine_mandate_until: 'game',
  // Bilan financier (API characters/{id}/finance) : jour d'un bilan et premier jour du mandat, des faits de jeu en année du JEU ;
  // moment d'une inscription au Registre financier, un geste fait sur l'Office, en année RÉELLE.
  finance_report_day: 'game',
  finance_first_day: 'game',
  finance_recorded_at: 'real',
  // Registre financier, mandats PASSÉS (lot 2) : entrée en fonction et fin d'un mandat — des faits de jeu, en année du JEU.
  finance_mandate_from: 'game',
  finance_mandate_until: 'game',
  customs_report_day: 'game',
  customs_list_added_on: 'game',
  // Douaniers (module Sécurité) : actes de l'Office (demande, validation, dernier bilan, échéance d'inactivité), lus en année RÉELLE comme les
  // gestes de l'Office — ce ne sont pas des faits de jeu.
  customs_requested_at: 'real',
  customs_in_office_from: 'real',
  customs_last_report_at: 'real',
  customs_lapses_at: 'real',
  // Grille des lots (liste de l'accueil) : tirage et clôture sont des gestes faits sur le site, en année RÉELLE.
  grid_drawn_at: 'real',
  grid_closed_at: 'real',
  // Le Carrousel : la création et la clôture d'une compétition sont des gestes faits sur le site, en année RÉELLE.
  competition_created_at: 'real',
  competition_closed_at: 'real',
  // Gestes de l'Office
  processed_at: 'real',
  revoked_at: 'real',
})

const formatters = new Map()
const formatterFor = (locale) => {
  if (!formatters.has(locale)) {
    formatters.set(locale, new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'fr-BE', {
      timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric',
    }))
  }
  return formatters.get(locale)
}

/**
 * Date d'un champ, jour civil de Paris, dans l'année que le champ déclare. `value` : ISO 8601 ou
 * AAAA-MM-JJ (forme de l'API). Vide si la valeur l'est.
 */
export function formatFieldDate(field, value, locale) {
  const calendar = DATE_FIELDS[field]
  if (!calendar) {
    throw new Error(`Champ de date non classé : « ${field} ». Déclarez-le dans src/modules/playerDates.js (jeu ou réel).`)
  }
  if (!value) return ''

  const parts = formatterFor(locale).formatToParts(new Date(value))
  return parts
    .map(part => (part.type === 'year' && calendar === 'game' ? String(gameYear(Number(part.value))) : part.value))
    .join('')
}
