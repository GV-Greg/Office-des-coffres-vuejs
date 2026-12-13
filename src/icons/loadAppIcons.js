import { addIcons } from 'oh-vue-icons'

/*
  Charge et enregistre les icônes de l'application (`app.js`), une seule fois. Le routeur l'appelle au départ de toute navigation
  vers une page chargée à la demande et attend son retour avant d'afficher la page (voir `router/index.js`) : une page ne
  s'affiche donc jamais avec des icônes vides.

  Un échec reste un échec jusqu'au rechargement, comme tout `import()` raté dans le navigateur : la promesse rejetée est gardée
  telle quelle, pour que l'erreur d'ORIGINE arrive au routeur (c'est elle que `chunkReload.js` reconnaît).
*/
let pending = null

export function loadAppIcons() {
  pending ??= import('./app.js').then((module) => { addIcons(...module.default) })
  return pending
}
