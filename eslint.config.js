import js from '@eslint/js'
import pluginVue from 'eslint-plugin-vue'
import skipFormatting from '@vue/eslint-config-prettier/skip-formatting'
import { includeIgnoreFile } from '@eslint/compat'
import globals from 'globals'
import { fileURLToPath } from 'node:url'

const gitignorePath = fileURLToPath(new URL('.gitignore', import.meta.url))

export default [
  includeIgnoreFile(gitignorePath),

  js.configs.recommended,
  ...pluginVue.configs['flat/essential'],
  skipFormatting,

  {
    languageOptions: {
      globals: { ...globals.browser },
    },
  },

  // Fichiers exécutés par Node, pas par le navigateur : `module`, `process`
  // et consorts y sont légitimes.
  {
    files: ['*.cjs', '*.config.js', 'vitest.config.js', 'vite.config.js', 'scripts/**/*.mjs'],
    languageOptions: {
      globals: { ...globals.node },
    },
  },

  // Les tests tournent sous Vitest, qui fournit ses propres globales.
  {
    files: ['tests/**/*.js'],
    languageOptions: {
      globals: { ...globals.node, global: 'readonly' },
    },
  },

  // Scripts de test lancés directement par Node (mesure de contraste dans un navigateur).
  {
    files: ['tests/**/*.mjs'],
    languageOptions: {
      globals: { ...globals.node, global: 'readonly' },
    },
  },

  // Textes en dur dans les gabarits : tout texte passe par vue-i18n. Sont admis les symboles et les noms
  // propres ; le reste ancien est figé dans eslint-suppressions.json (docs/CONTROLES.md).
  {
    files: ['src/**/*.vue'],
    rules: {
      'vue/no-bare-strings-in-template': ['error', {
        allowlist: [
          // liste par défaut de la règle
          '(', ')', ',', '.', '&', '+', '-', '=', '*', '/', '#', '%', '!', '?', ':', '[', ']', '{', '}', '<', '>',
          '\u00b7', '\u2022', '\u2010', '\u2013', '\u2014', '\u2212', '|',
          // symboles
          '×', '→', '✕', '▼', '✂', '«', '»',
          // noms propres
          'Renaissance Kingdoms', 'APD', 'Office-des-coffres-vuejs', 'Office-des-coffres-backend',
        ],
      }],
    },
  },

  // Nom imposé par la route 404 : la règle « nom de composant en plusieurs
  // mots » n'a pas de sens ici.
  {
    files: ['src/views/404.vue'],
    rules: { 'vue/multi-word-component-names': 'off' },
  },
]
