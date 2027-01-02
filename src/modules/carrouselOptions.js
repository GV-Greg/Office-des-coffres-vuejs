/*
  Le cadre commun des réglages d'une épreuve du Carrousel (lot C2) : logique pure, sans écran et sans rien de propre à un type.
  Un type d'épreuve est décrit par un fichier à lui (`carrouselCourse.js`) :
    { type, models: [{ name, values }], essential: [clés], themes: [{ key, settings }], requiredAtLaunch: [clés],
      settings: { clé: { kind, options?, min?, max?, under?, when?, disabled? } }, sentences(values) }
  - `models` : un seul modèle, sans nom, tant qu'aucun n'est créé ; ses valeurs sont les valeurs de départ.
  - `under` + `when` : un réglage qu'un choix de l'essentiel exige monte juste sous ce choix, deux au plus.
  - `disabled(values)` : le code de la raison qui grise le réglage, ou rien.
  Rien n'est enregistré à ce lot.
*/
export const MAX_CLIMBED = 2

const copy = value => (value && typeof value === 'object' ? { ...value } : value)

export const startValues = description =>
  Object.fromEntries(Object.entries(description.models[0].values).map(([key, value]) => [key, copy(value)]))

export const climbedKeys = (description, values) => Object.keys(description.settings)
  .filter(key => description.settings[key].under && description.settings[key].when(values))
  .slice(0, MAX_CLIMBED)

export const climbedUnder = (description, values, parent) =>
  climbedKeys(description, values).filter(key => description.settings[key].under === parent)

/** Les réglages à l'écran : l'essentiel, ce qui y est monté, les thèmes. */
export const shownKeys = (description, values) => [
  ...description.essential.flatMap(key => [key, ...climbedUnder(description, values, key)]),
  ...description.themes.flatMap(theme => theme.settings),
]

export const disabledReason = (description, key, values) => description.settings[key].disabled?.(values) ?? null

const isEmpty = value => value === '' || value === null || value === undefined

export const isWholeNumber = (value, min, max) =>
  !isEmpty(value) && Number.isInteger(Number(value)) && Number(value) >= min && Number(value) <= max

/** `null`, ou { code: 'Bounds' | 'Order' | 'Length', min, max }. Un minimum et un maximum ont le droit de rester vides. */
export function errorOf(setting, value) {
  const bounds = { min: setting.min, max: setting.max }
  if (setting.kind === 'number') return isWholeNumber(value, setting.min, setting.max) ? null : { code: 'Bounds', ...bounds }
  if (setting.kind === 'range') {
    if ([value.min, value.max].some(v => !isEmpty(v) && !isWholeNumber(v, setting.min, setting.max))) return { code: 'Bounds', ...bounds }
    if (!isEmpty(value.min) && !isEmpty(value.max) && Number(value.min) > Number(value.max)) return { code: 'Order', ...bounds }
  }
  if (setting.kind === 'text' && value.length > setting.max) return { code: 'Length', ...bounds }
  return null
}

// Une saisie rend du texte : « 30 » retapé vaut la valeur de départ 30.
const same = (a, b) => (a && typeof a === 'object'
  ? Object.keys(a).every(key => String(a[key]) === String(b[key]))
  : String(a) === String(b))

export const isModified = (description, key, values) => !same(values[key], description.models[0].values[key])

export const isAnyModified = (description, values) => shownKeys(description, values).some(key => isModified(description, key, values))

/** Ce que le contrôle d'avant le lancement exigera : un choix requis resté vide, ou une valeur impossible. */
export const missingForLaunch = (description, values) => shownKeys(description, values)
  .filter(key => !disabledReason(description, key, values))
  .filter(key => (description.requiredAtLaunch.includes(key) && isEmpty(values[key])) || errorOf(description.settings[key], values[key]))

export const themeOf = (description, key) => description.themes.find(theme => theme.settings.includes(key))?.key ?? null
