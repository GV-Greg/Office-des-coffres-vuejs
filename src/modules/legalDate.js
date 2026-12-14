/**
 * Date de mise à jour d'une page légale (politique, cookies, « Vos données », mentions légales), écrite dans la vue sous la
 * forme AAAA-MM-JJ. C'est un JOUR, pas un instant : il se lit en UTC, pour que tous les visiteurs voient la même date.
 * Lu dans le fuseau du visiteur, `2026-12-14` (minuit UTC) s'affichait « 13 décembre » à l'ouest de Greenwich (14/12/2026).
 */
export function formatLegalDate(day, locale) {
  return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', {
    timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric',
  }).format(new Date(`${day}T00:00:00Z`))
}
