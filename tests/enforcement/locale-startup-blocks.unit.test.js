// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { readMainLocale } from '../helpers/readLocale.js'

/*
  Garde-fou — aucun NOUVEAU bloc de textes dans les fichiers du démarrage (décision de Greg, 13/12/2026).

  `fr.json` est embarqué dans le bundle d'entrée (et `en.json` le suit par parité) : 1 Ko de texte y pèse environ 1,36 Ko, et
  c'est ce qui avait porté le bundle à 330,7 Ko pour un seuil de 300. La règle (docs/ARCHITECTURE.md, section i18n) : tout
  nouveau module naît avec son propre fichier de textes, chargé avec ses pages, comme `legal.*` et `animation.*`.

  La liste ci-dessous est FIGÉE à l'état du 13/12/2026. Ce test ne refuse que les AJOUTS :
    - ajouter une clé dans un bloc déjà listé reste permis (un libellé de menu, un message d'erreur commun…) ;
    - retirer un bloc est permis, et souhaité (un module qui sort ses textes) : retirer alors son nom d'ici.
  Un bloc qui sert vraiment au démarrage (lu par un fichier du bundle d'entrée : portail, connexion, inscription, barre du haut,
  menu, pied de page, élément toujours monté) peut être ajouté à la liste, AVEC SA RAISON en commentaire sur sa ligne.
*/

const STARTUP_BLOCKS = [
  'Cookies', 'Common', 'Profil', 'Validation', 'Welcome', 'Home', 'Announcement', 'Maintenance', 'NotFound', 'ClosedDoor',
  'Auth', 'Login', 'PasswordReset', 'Register', 'VerifyEmail', 'VerifyEmailChange', 'AddCharacter', 'NavBar', 'NavMenu',
  'Security', 'SecurityCustoms', 'SecurityCustomsTable', 'SecurityOfficers',
  'Economy', 'EconomyMenu', 'EconomyInventoryRegistry', 'EconomyInventory', 'EconomyBalance', 'EconomyBirths', 'EconomyMines',
  'Company', 'Legal', 'username', 'password', 'email', 'confirmation', 'Province', 'MonBureau', 'Chest',
]

const consigne = (fichier, nouveaux) =>
  `Nouveau(x) bloc(s) de premier niveau dans ${fichier} : ${nouveaux.join(', ')}.\n`
  + 'Les textes d\'un nouveau module ne vont pas dans les fichiers du démarrage : créer src/locales/<module>.fr.json et '
  + '<module>.en.json, chargés avec les pages du module (modèle : animation.fr.json, loadAnimationMessages dans src/i18n/index.js, '
  + 'animationPage dans src/router/index.js), et les ajouter à tests/helpers/readLocale.js. Voir docs/ARCHITECTURE.md, section i18n.\n'
  + 'Si le bloc sert vraiment au démarrage, l\'ajouter à STARTUP_BLOCKS de ce test, avec sa raison.'

describe('Fichiers de textes du démarrage — aucun nouveau bloc de premier niveau', () => {
  it.each(['fr', 'en'])('%s.json ne contient que des blocs de la liste figée', (langue) => {
    const nouveaux = Object.keys(readMainLocale(langue)).filter((bloc) => !STARTUP_BLOCKS.includes(bloc))
    expect(nouveaux, consigne(`${langue}.json`, nouveaux)).toEqual([])
  })

  it('la liste figée ne garde aucun nom de bloc disparu (un bloc sorti du démarrage ne doit pas pouvoir y revenir)', () => {
    const presents = new Set([...Object.keys(readMainLocale('fr')), ...Object.keys(readMainLocale('en'))])
    expect(STARTUP_BLOCKS.filter((bloc) => !presents.has(bloc))).toEqual([])
  })

  it('les blocs sortis du démarrage n\'y sont plus : Animation', () => {
    expect(STARTUP_BLOCKS).not.toContain('Animation')
    expect(Object.keys(readMainLocale('fr'))).not.toContain('Animation')
    expect(Object.keys(readMainLocale('en'))).not.toContain('Animation')
  })
})
