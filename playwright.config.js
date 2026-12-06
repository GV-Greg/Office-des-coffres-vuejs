// Contrôles dans un vrai navigateur (`tests/browser/*.pw.js`), contre le site CONSTRUIT et servi par `vite preview`.
// Hors Vitest. Lancement : `bash scripts/controles.sh navigateur` (image officielle, la même qu'en CI), voir
// docs/CONTROLES.md.
import { defineConfig, devices } from '@playwright/test'

const PORT = 4173
const ORIGINE = `http://127.0.0.1:${PORT}`
const rapports = process.env.RAPPORTS

export default defineConfig({
  testDir: 'tests/browser',
  testMatch: '**/*.pw.js',
  outputDir: rapports ? `${rapports}/traces` : 'test-results',
  forbidOnly: true,
  workers: 1,
  reporter: rapports ? [['list'], ['json', { outputFile: `${rapports}/navigateur.json` }]] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: ORIGINE,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    contextOptions: { reducedMotion: 'reduce' },
  },
  webServer: {
    // L'API est placée sur l'origine du site servi, puis simulée : la construction d'essai ne contient jamais
    // l'adresse de production, et aucune requête ne quitte la machine.
    command: `npm run build && npx vite preview --host 127.0.0.1 --port ${PORT} --strictPort`,
    env: { VITE_API_ENDPOINT_PROD: `${ORIGINE}/api/v1/` },
    url: ORIGINE,
    timeout: 240_000,
    reuseExistingServer: false,
  },
})
