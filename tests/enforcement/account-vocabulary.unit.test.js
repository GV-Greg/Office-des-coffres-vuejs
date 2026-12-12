// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { readLocale } from '../helpers/readLocale.js'

/*
  Garde-fou — vocabulaire des textes lus par un joueur (décision de Greg, 12/12/2026).

  Un joueur ne sait pas ce que veut dire « mode privé » ou « mode public ». Tout texte qui lui est montré dit « avec un compte » et
  « sans compte » (EN : « with an account », « without an account »). Ce test lit la langue ASSEMBLÉE (fichier principal + textes légaux)
  et refuse les formules qui nomment le mode d'une activité ou l'accès sans compte avec un autre mot.

  Ne sont PAS couverts : les noms techniques (`private`, `anonymous`, clés `…Private`), les commentaires et la documentation. Les mots qui
  ne disent pas « avec ou sans compte » restent permis : « page publique » (la page à partager d'une activité), « annonce publique »,
  « informations publiques dans le jeu », « code source public », « Procureur public », « historique public des postes ».

  Une exception se règle ici, pas dans le texte : on l'ajoute à `ALLOWED` avec sa raison.
*/

const FORBIDDEN = [
  [/mode\s+(privé|prive|public|anonyme)/i, '« mode privé / public / anonyme »'],
  [/\b(private|public|anonymous)\s+mode\b/i, '« private / public / anonymous mode »'],
  [/\ben\s+(privé|public)\b/i, '« en privé / en public »'],
  [/\bin\s+(private|public)\b/i, '« in private / in public »'],
  [/\b(deux|both)\s+modes?\b/i, '« les deux modes / both modes »'],
  [/\b(activités?|grilles?|salles?)\s+(privée|privées|publique|publiques)\b/i, '« activité / grille privée ou publique »'],
  [/\b(private|public)\s+(activity|activities|grids?)\b/i, '« private / public activity or grid »'],
  [/\boutils?\s+publics?\b/i, '« outils publics »'],
  [/\bpublic\s+tools?\b/i, '« public tools »'],
  [/\boutils?\s+privés?\b/i, '« outils privés »'],
  [/\bprivate\s+tools?\b/i, '« private tools »'],
  [/\bmodules?\s+publics?\b/i, '« modules publics »'],
  [/\bpublic\s+modules?\b/i, '« public modules »'],
  // Badges et libellés courts : la valeur ENTIÈRE du libellé (un mot seul), jamais le mot dans une phrase (« membre du conseil » reste permis).
  [/^\s*(Membres?|Members?|Privée?|Private|Visiteurs?|Visitors?|Invité(e)?s?|Guests?|Anonymes?|Anonymous)\s*$/i, 'libellé court « Membre(s) / Privé / Visiteur / Invité / Anonyme » : dire « Avec compte » ou « Sans compte »'],
]

// Chemin de clé → raison.
const ALLOWED = {
  'Animation.Grid.ConfirmHelp': '« rendre la grille publique » : la page à partager devient visible après le tirage, ce n\'est pas un mode',
}

const walk = (node, prefix = '') =>
  Object.entries(node).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string') return [[path, value]]
    if (value && typeof value === 'object') return walk(value, path)
    return []
  })

describe.each(['fr', 'en'])('Vocabulaire « avec un compte / sans compte » — %s', (lang) => {
  const texts = walk(readLocale(lang))

  it('lit bien des textes (le garde-fou ne tourne pas à vide)', () => {
    expect(texts.length).toBeGreaterThan(1000)
  })

  it('aucun texte ne dit « mode privé », « mode public », « outils publics »… à la place de « avec / sans compte »', () => {
    const found = texts.flatMap(([path, text]) => (
      ALLOWED[path] ? [] : FORBIDDEN.filter(([re]) => re.test(text)).map(([, label]) => `${path} : ${label}`)
    ))
    expect(found).toEqual([])
  })

  it('le détecteur reconnaît bien les formules refusées (contrôle positif)', () => {
    const samples = ['en mode privé', 'in public mode', 'Une activité privée', 'public tools', 'les deux modes', 'outils publics', 'outils privés', 'private tools', 'modules publics', 'public modules', 'Membres', 'Members', 'Privé', 'Visiteur', 'Invité', 'Anonyme']
    for (const sample of samples) {
      expect(FORBIDDEN.some(([re]) => re.test(sample)), sample).toBe(true)
    }
    for (const fine of ['la page publique de l\'activité', 'le code source est public', 'avec un compte', 'sans compte', 'Light mode', 'Avec compte', 'Sans compte', 'membre du conseil', 'Members of the council']) {
      expect(FORBIDDEN.some(([re]) => re.test(fine)), fine).toBe(false)
    }
  })
})
