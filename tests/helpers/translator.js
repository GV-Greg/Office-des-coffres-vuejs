import { createI18n } from 'vue-i18n'
import { readLocale } from './readLocale.js'

/** Le `t` d'une langue, avec les vrais textes du site : pour tester un module pur qui reçoit `t` de son écran. */
export const translator = lang => createI18n({ legacy: false, locale: lang, messages: { [lang]: readLocale(lang) } }).global.t
