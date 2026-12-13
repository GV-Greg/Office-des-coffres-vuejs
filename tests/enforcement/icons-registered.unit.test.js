// @vitest-environment node
// Une icône employée mais non enregistrée laisse un bouton sans icône, sans aucune erreur aux tests (les `v-icon` y sont doublés) :
// c'était le cas de `fa-cog` (relevé le 12/12/2026). Ne voit que les noms écrits en clair.
//
// Depuis le 13/12/2026, les icônes sont en DEUX listes : `src/icons/shell.js` (bundle d'entrée, enregistrée par main.js) et
// `src/icons/app.js` (chargée à la demande, avec la première page chargée à la demande). Une icône employée par un fichier du
// bundle d'entrée mais rangée dans `app.js` serait vide sur le portail ou la connexion : le second groupe de tests le refuse.
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { SRC, entryFiles, iconNamesIn } from '../helpers/entryGraph.js'

const fichiers = (dossier) => readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
  if (e.isDirectory()) return fichiers(join(dossier, e.name))
  return /\.(vue|js)$/.test(e.name) ? [join(dossier, e.name)] : []
})

// `FaArrowAltCircleLeft` s'emploie sous le nom `fa-arrow-alt-circle-left`, `RiDownload2Line` sous `ri-download-2-line`.
const nomDe = (composant) => composant.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([a-z])(\d)/g, '$1-$2').toLowerCase()

const source = (nom) => readFileSync(join(SRC, 'icons', nom), 'utf-8')
// La liste exportée par le fichier : `export default [ … ]`.
const listeDe = (nom) => {
  const [, liste] = source(nom).match(/export default \[([\s\S]*?)\]/)
  return liste.split(',').map((s) => s.trim()).filter(Boolean).map(nomDe)
}
const LISTES = ['shell.js', 'app.js', 'loadAppIcons.js'].map((nom) => join(SRC, 'icons', nom))

describe('icônes', () => {
  const entree = listeDe('shell.js')
  const application = listeDe('app.js')
  const enregistrees = new Set([...entree, ...application])

  it('les deux listes se lisent (contrôle du test lui-même)', () => {
    expect(entree).toContain('gi-dungeon-gate')
    expect(application).toContain('gi-chest')
  })

  it('toute icône nommée dans le code est enregistrée', () => {
    const manquantes = fichiers(SRC).flatMap((fichier) =>
      [...readFileSync(fichier, 'utf-8').matchAll(/(?:\bname="|\bicon: ?'|\bicon=")((?:bi|fa|gi|ri|si)-[a-z0-9-]+)['"]/g)]
        .map(([, nom]) => nom)
        .filter((nom) => !enregistrees.has(nom))
        .map((nom) => `${nom} (${fichier.slice(SRC.length + 1)})`))

    expect(manquantes).toEqual([])
  })

  it('une icône ne figure que dans une des deux listes', () => {
    expect(entree.filter((nom) => application.includes(nom))).toEqual([])
    expect(new Set(entree).size).toBe(entree.length)
    expect(new Set(application).size).toBe(application.length)
  })
})

describe('icônes du bundle d\'entrée', () => {
  const entree = new Set(listeDe('shell.js'))
  const fichiersEntree = entryFiles().filter((fichier) => !LISTES.includes(fichier))

  it('le parcours part bien de main.js et s\'arrête aux pages chargées à la demande (contrôle du test lui-même)', () => {
    const noms = fichiersEntree.map((fichier) => fichier.slice(SRC.length + 1))
    expect(noms).toEqual(expect.arrayContaining(['main.js', 'App.vue', 'router/index.js', 'views/WelcomeView.vue', 'views/auth/LoginView.vue', 'components/loading/GateIllustration.vue']))
    expect(noms).not.toContain('views/HomeView.vue')
    expect(noms).not.toContain('components/NavBar.vue')
    expect(noms).not.toContain('icons/app.js')
  })

  it('toute icône nommée dans un fichier du bundle d\'entrée est dans shell.js, pas dans app.js', () => {
    const horsListe = fichiersEntree.flatMap((fichier) =>
      iconNamesIn(fichier).filter((nom) => !entree.has(nom)).map((nom) => `${nom} (${fichier.slice(SRC.length + 1)})`))

    expect(horsListe, 'Ces icônes seraient vides tant qu\'aucune page chargée à la demande n\'a été ouverte : les déplacer de app.js vers shell.js').toEqual([])
  })

  it('les pages à la demande qui n\'attendent pas les icônes de l\'application n\'emploient que celles de shell.js', () => {
    // `forgot-password` et `reset-password` (NO_APP_ICON_ROUTE_NAMES, src/router/index.js) : on y passe sans écran de chargement.
    const routeur = readFileSync(join(SRC, 'router/index.js'), 'utf-8')
    const [, noms] = routeur.match(/NO_APP_ICON_ROUTE_NAMES = new Set\(\[\.\.\.SHELL_ROUTE_NAMES, ([^\]]*)\]\)/)
    const pages = { 'forgot-password': 'views/auth/ForgotPasswordView.vue', 'reset-password': 'views/auth/ResetPasswordView.vue' }
    expect(noms.split(',').map((nom) => nom.trim().replace(/'/g, '')).sort()).toEqual(Object.keys(pages).sort())

    for (const [nom, vue] of Object.entries(pages)) {
      expect(routeur).toMatch(new RegExp(`name: '${nom}',\\s*component: \\(\\) => import\\('@/${vue}'\\)`))
      const horsListe = entryFiles(join(SRC, vue)).flatMap((fichier) =>
        iconNamesIn(fichier).filter((icone) => !entree.has(icone)).map((icone) => `${icone} (${fichier.slice(SRC.length + 1)})`))
      expect(horsListe, `${nom} emploie une icône de app.js : la retirer de NO_APP_ICON_ROUTE_NAMES ou déplacer l'icône`).toEqual([])
    }
  })

  it('shell.js importe chaque famille avec le suffixe ?shell, app.js sans', () => {
    // Sans le suffixe, le bundle d'entrée reprend toutes les icônes des familles partagées (voir le commentaire de shell.js).
    const imports = (nom) => [...source(nom).matchAll(/from '([^']+)'/g)].map(([, chemin]) => chemin)
    expect(imports('shell.js').length).toBeGreaterThan(0)
    for (const chemin of imports('shell.js')) expect(chemin).toMatch(/^oh-vue-icons\/icons\/[a-z]+\/index\.js\?shell$/)
    expect(imports('app.js')).toEqual(['oh-vue-icons/icons'])
  })

  it('main.js n\'enregistre que la liste du bundle d\'entrée', () => {
    const main = readFileSync(join(SRC, 'main.js'), 'utf-8')
    expect(main).toContain('addIcons(...shellIcons)')
    // Aucun import de la liste de l'application ni des familles du paquet (un commentaire peut les nommer).
    expect(main).not.toMatch(/(?:from|import)\s*\(?['"][^'"]*(?:icons\/app|oh-vue-icons\/icons)/)
  })
})
