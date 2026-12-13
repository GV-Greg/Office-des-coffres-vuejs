/*
  Icônes du BUNDLE D'ENTRÉE : celles du portail, de la connexion, de l'inscription et de ce qui est toujours monté (bannière des
  cookies, loader, porte close, sélecteur de thème). Toutes les autres vivent dans `app.js`, chargé à la demande (`loadAppIcons.js`).

  ⚠️ Le suffixe `?shell` est voulu. Le paquet range toutes les icônes d'une famille dans UN seul fichier (`icons/gi/index.js`…), et
  un fichier ne part que dans un seul morceau du site : importées sans suffixe, ces dix icônes ramèneraient dans le bundle d'entrée
  toutes les icônes de leur famille employées ailleurs (≈ 48 Ko). Avec le suffixe, Vite en fait un module à part, dont il ne garde
  que ces dix-là.

  Une icône employée par un fichier du bundle d'entrée doit être ICI : gardé par `tests/enforcement/icons-registered.unit.test.js`.
*/
import { BiShieldLockFill } from 'oh-vue-icons/icons/bi/index.js?shell'
import { FaReply, FaSlidersH, FaSyncAlt, FaTimes } from 'oh-vue-icons/icons/fa/index.js?shell'
import { GiBroadheadArrow, GiDungeonGate, GiScrollUnfurled } from 'oh-vue-icons/icons/gi/index.js?shell'
import { RiMoonFill, RiSunFill } from 'oh-vue-icons/icons/ri/index.js?shell'

export default [
  BiShieldLockFill,
  FaReply,
  FaSlidersH,
  FaSyncAlt,
  FaTimes,
  GiBroadheadArrow,
  GiDungeonGate,
  GiScrollUnfurled,
  RiMoonFill,
  RiSunFill,
]
