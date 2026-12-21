// @vitest-environment node
// Le calendrier appartient au champ (fil mandats-historique, 06 et 09) : une seule déclaration.
import { describe, it, expect } from 'vitest'
import { DATE_FIELDS, formatFieldDate } from '../../src/modules/playerDates'

describe('playerDates — un calendrier par champ', () => {
  it('la classification des champs est celle décidée (jeu / réel)', () => {
    expect(DATE_FIELDS).toEqual({
      declared_started_at: 'game', started_at: 'game', in_office_from: 'game', valid_until: 'game',
      holds_until: 'game', period_started_at: 'game', period_ended_at: 'game',
      history_started_at: 'game', history_ended_at: 'game',
      price_effective_from: 'game', price_created_at: 'game', price_updated_at: 'game',
      inventory_snapshot_date: 'game',
      livestock_birth_day: 'game', livestock_price_from: 'game', livestock_mandate_from: 'game', livestock_mandate_until: 'game', // Livre des naissances
      mine_mandate_from: 'game', mine_mandate_until: 'game', customs_report_day: 'game', customs_list_added_on: 'game', // Registre de douane : jour d'un bilan, jour d'ajout d'une entrée de liste
      customs_requested_at: 'real', customs_in_office_from: 'real', customs_last_report_at: 'real', customs_lapses_at: 'real', // douaniers : actes de l'Office
      grid_drawn_at: 'real', grid_closed_at: 'real', // Grille des lots : gestes faits sur le site
      competition_created_at: 'real', competition_closed_at: 'real', // Carrousel : gestes faits sur le site
      finance_report_day: 'game', finance_first_day: 'game', finance_recorded_at: 'real', // Bilan financier : jour d'un bilan et du mandat ; moment d'une inscription
      finance_mandate_from: 'game', finance_mandate_until: 'game', // Registre financier : bornes d'un mandat passé
      processed_at: 'real', revoked_at: 'real',
    })
  })

  it('un fait de jeu s\'affiche en année du jeu, un acte de l\'Office en année réelle', () => {
    expect(formatFieldDate('valid_until', '2026-11-21T23:00:00+00:00', 'fr')).toBe('22/11/1474')
    expect(formatFieldDate('processed_at', '2026-11-21T23:00:00+00:00', 'fr')).toBe('22/11/2026')
    expect(formatFieldDate('started_at', '2026-09-23', 'en')).toBe('23/09/1474')
  })

  it('un champ non classé lève une erreur au lieu de choisir une année au hasard', () => {
    expect(() => formatFieldDate('created_at', '2026-09-23', 'fr')).toThrow(/non classé/)
  })

  it('une valeur vide donne une chaîne vide', () => {
    expect(formatFieldDate('holds_until', null, 'fr')).toBe('')
  })
})
