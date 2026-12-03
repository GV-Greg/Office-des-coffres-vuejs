/*
  Garde-fou : un avertissement de Vue ou de Vue Router pendant un test le fait échouer (posé pour toute la suite par tests/setup.js). Un échec reste
  visible quel que soit le rapporteur de Vitest, alors que la sortie console d'un test réussi peut être masquée.

  Un test qui ATTEND un avertissement l'intercepte (vi.spyOn(console, 'warn').mockImplementation(…)) et le vérifie : il ne passe alors plus par ici.
  Les autres messages (intlify, console.error, console.log) ne sont pas concernés.
*/
const FRAMEWORK_WARNING = /^\[Vue(?: Router)? warn\]/

export function createWarningGuard(target = console) {
  const seen = []
  const original = target.warn

  const guarded = (...args) => {
    if (typeof args[0] === 'string' && FRAMEWORK_WARNING.test(args[0])) seen.push(args[0])
    original.apply(target, args)
  }
  guarded.isWarningGuard = true
  target.warn = guarded

  return {
    verify() {
      const found = seen.splice(0)
      if (!found.length) return
      const first = [...new Set(found)].slice(0, 5).join('\n- ')
      throw new Error(`${found.length} avertissement(s) Vue ou Vue Router imprévu(s) :\n- ${first}\nBesoin du routeur : createTestRouter() (tests/helpers/testRouter.js). Avertissement attendu : l'intercepter avec vi.spyOn(console, 'warn') et le vérifier.`)
    },
  }
}
