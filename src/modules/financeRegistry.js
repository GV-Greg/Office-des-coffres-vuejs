/*
  Interrupteur du Registre financier (Greg, 18/12/2026) : au lot 1, la plaque d'inscription est montrée au bailli, mais
  « Inscrire au registre » reste grisé et rien n'est envoyé. On le réactivera quand le registre sera prêt : passer à `true`.
  Les tests du registre le forcent à `true` (vi.mock) ; `financeRegistryClosed.test.js` vérifie l'état fermé.
*/
export const REGISTRY_OPEN = false
