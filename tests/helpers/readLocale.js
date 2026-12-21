import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

/*
  Les VRAIS textes d'une langue, tels que l'application les assemble : le fichier principal (`fr.json`, `en.json`) PLUS les
  textes des pages légales (`legal.fr.json`, `legal.en.json`), ceux du module Animation (`animation.fr.json`,
  `animation.en.json`) et les textes récents de la Sécurité, de l'Économie et de Mon bureau (`security.*.json`, `economy.*.json`, `desk.*.json`), chargés à la demande dans l'application (voir src/i18n/index.js) mais toujours réunis ici — un test lit une
  langue, pas un fichier.

  Lecture par fs : un import de src/locales/*.json est précompilé par le plugin vue-i18n et rend des messages inutilisables en test.
*/
const localesDir = resolve(dirname(fileURLToPath(import.meta.url)), '../../src/locales')
const readJson = name => JSON.parse(readFileSync(resolve(localesDir, name), 'utf-8'))

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

function deepMerge(base, extra) {
  const out = { ...base }
  for (const [key, value] of Object.entries(extra)) {
    out[key] = isObject(value) && isObject(out[key]) ? deepMerge(out[key], value) : value
  }
  return out
}

export const readMainLocale = lang => readJson(`${lang}.json`)
export const readLegalLocale = lang => readJson(`legal.${lang}.json`)
export const readAnimationLocale = lang => readJson(`animation.${lang}.json`)
export const readCarrouselLocale = lang => readJson(`carrousel.${lang}.json`)
export const readSecurityLocale = lang => readJson(`security.${lang}.json`)
export const readEconomyLocale = lang => readJson(`economy.${lang}.json`)
export const readDeskLocale = lang => readJson(`desk.${lang}.json`)
export const readLocale = lang => [readLegalLocale, readAnimationLocale, readCarrouselLocale, readSecurityLocale, readEconomyLocale, readDeskLocale].reduce((all, read) => deepMerge(all, read(lang)), readMainLocale(lang))
