/** @type {import('tailwindcss').Config} */
import colors from "tailwindcss/colors"

export default {
  content: [
    "./index.html",
    "./src/**/*.{vue,js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  // Pas de safelist (27/09/2026). Tailwind détecte seul toute classe écrite littéralement dans
  // les fichiers de `content` ; seules les classes CONSTRUITES à l'exécution lui échappent. Leur
  // unique source était `NavMenu.vue` (`btn-${color}`, `text-${color}-100`) : le menu M1 passe
  // désormais ses couleurs en variables CSS. Construire une classe Tailwind par concaténation
  // la ferait disparaître du build de prod, sans erreur — c'est ce que garde
  // tests/enforcement/tailwind-safelist.unit.test.js.
  theme: {
    screens: {
      'tablet': '640px',
      // => @media (min-width: 640px) { ... }
      'laptop': '1024px',
      // => @media (min-width: 1024px) { ... }
      'desktop': '1280px',
      // => @media (min-width: 1280px) { ... }
    },
    container: {
      center: true,
    },
    colors: {
      transparent: "transparent",
      current: "currentColor",
      black: colors.black,
      white: colors.white,
      slate: colors.slate,
      gray: colors.gray,
      red: colors.red,
      orange: colors.orange,
      yellow: colors.yellow,
      lime: colors.lime,
      green: colors.green,
      teal: colors.teal,
      cyan: colors.cyan,
      blue: colors.blue,
      indigo: colors.indigo,
      violet: colors.violet,
      fuchsia: colors.fuchsia,
      rose: colors.rose,
    },
    fontSize: {
      'xs': '.75rem',
      'sm': '.875rem',
      'base': '1rem',
      'lg': '1.125rem',
      'xl': '1.25rem',
      '2xl': '1.5rem',
      '3xl': '1.875rem',
      '4xl': '2.25rem',
      '5xl': '3rem',
      '6xl': '3.75rem',
      '7xl': '4.5rem',
      '8xl': '6rem',
      '9xl': '8rem',
      '10xl': '10rem',
    },
    rotate: {
      '-180': '-180deg',
      '-90': '-90deg',
      '-45': '-45deg',
      '0': '0',
      '45': '45deg',
      '90': '90deg',
      '135': '135deg',
      '180': '180deg',
      '225': '225deg',
      '270': '270deg',
    },
    extend: {
      gridTemplateColumns: {
        // Simple 15 column grid
        '15': 'repeat(15, minmax(0, 1fr))',
      },
      gridTemplateRows: {
        // Simple 15 row grid
        '15': 'repeat(15, minmax(0, 1fr))',
      },
      // Rebond FINI pour l'invite « cliquez » de l'accueil. L'`animate-bounce` natif boucle à
      // l'infini : un mouvement automatique de PLUS de 5 s sans moyen de l'arrêter est un écart
      // WCAG 2.2.2 (niveau A). DEUX NOMBRES, pas un :
      //   - BUDGET DE CONCEPTION : 3 s (ici 3 × 1 s) — ce que le test fait respecter ; attirer
      //     l'œil sur « cliquez » n'en demande pas plus ;
      //   - PLAFOND RÉGLEMENTAIRE : 5 s — ce qu'on n'approche JAMAIS.
      // L'écart entre les deux EST la marge : un cycle allongé, un délai, un arrondi de
      // navigateur ne doivent pas suffire à basculer dans un écart de niveau A.
      // `forwards` : la flèche s'arrête EN HAUT du mouvement (demande de Greg, 25/09/2026).
      // À n'employer que derrière `motion-safe:`.
      animation: {
        'bounce-hint': 'bounce 1s 3 forwards',
        // Signal au changement de personnage (SelectorCharacter, 14/12/2026) : deux animations FINIES, jouées une fois, à
        // n'employer que derrière `motion-safe:`. Le nom arrive de la droite en 600 ms (24 px) ; le halo violet, hors de la face du
        // bouton, s'éteint en 1,8 s. Animation de signal, bornée par le budget de 3 s de la charte §8, pas par la fourchette des
        // transitions courtes (120 à 200 ms) : à 200 ms et 800 ms, le signal ne se voyait pas (Greg, à l'écran, 14/12/2026).
        'character-name': 'character-name .6s ease-out 1 both',
        'character-halo': 'character-halo 1.8s ease-out 1 both',
        // Même signal, en or, quand le Bilan des stocks change de niveau (Greg, 16/12/2026) : la page glisse du côté du bouton choisi, le halo s'éteint.
        'level-from-right': 'level-from-right .45s ease-out 1 both',
        'level-from-left': 'level-from-left .45s ease-out 1 both',
        'level-halo': 'level-halo 1.8s ease-out 1 both',
        // La naissance qu'on vient d'inscrire (BirthLedger, 19/12/2026, forme choisie par Greg) : sa ligne s'ouvre en fondu, puis
        // l'éclat doré s'éteint. Une fois, derrière `motion-safe:`. Durées acceptées par Greg à l'écran (0,4 s et 2,4 s).
        'birth-open': 'birth-open .4s ease-out 1 both',
        'birth-glow': 'birth-glow 2.4s ease .4s 1 both',
      },
      keyframes: {
        'character-name': {
          from: { opacity: '0', transform: 'translateX(24px)' },
          to: { opacity: '1', transform: 'translateX(0)' },
        },
        'level-from-right': {
          from: { opacity: '0', transform: 'translateX(24px)' },
          to: { opacity: '1', transform: 'none' },
        },
        'level-from-left': {
          from: { opacity: '0', transform: 'translateX(-24px)' },
          to: { opacity: '1', transform: 'none' },
        },
        'level-halo': {
          from: { boxShadow: '0 0 0 4px rgba(251,191,36,.85), 0 0 18px 4px rgba(217,119,6,.8)' },
          to: { boxShadow: '0 0 0 4px rgba(251,191,36,0), 0 0 18px 4px rgba(217,119,6,0)' },
        },
        'character-halo': {
          from: { boxShadow: '0 0 0 4px rgba(167,139,250,.75), 0 0 18px 4px rgba(139,92,246,.8)' },
          to: { boxShadow: '0 0 0 4px rgba(167,139,250,0), 0 0 18px 4px rgba(139,92,246,0)' },
        },
        // Hauteur réelle du contenu, sans valeur devinée : la grille passe d'une rangée nulle (0fr) à sa hauteur (1fr).
        'birth-open': {
          from: { gridTemplateRows: '0fr', opacity: '0' },
          to: { gridTemplateRows: '1fr', opacity: '1' },
        },
        'birth-glow': {
          '0%, 40%': { backgroundColor: '#e9d5b5' },
          '100%': { backgroundColor: 'transparent' },
        },
      },
    },
  },
  plugins: [],
}
