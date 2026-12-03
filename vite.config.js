import { fileURLToPath, URL } from 'node:url'
import { resolve, dirname } from "node:path"
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import VueI18nPlugin from "@intlify/unplugin-vue-i18n/vite"
import Unimport from 'unimport/unplugin'
import { bundleBudgetPlugin } from './scripts/vite-bundle-budget.mjs'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiUrl = mode === 'production' ? env.VITE_API_ENDPOINT_PROD : env.VITE_API_ENDPOINT_DEV
  const apiOrigin = apiUrl ? new URL(apiUrl).origin : ''

  return {
    plugins: [
      vue(),
      VueI18nPlugin({
        include: resolve(dirname(fileURLToPath(import.meta.url)), './src/locales/**'),
        strictMessage: false
      }),
      Unimport.vite({
        addons: {
          vueTemplate: true
        },
        imports: [{ name: 'push', from: 'notivue' }]
      }),
      {
        name: 'inject-csp-api-origin',
        transformIndexHtml(html) {
          return html.replace('__API_ORIGIN__', apiOrigin)
        }
      },
      bundleBudgetPlugin()
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url))
      }
    },
    optimizeDeps: {
      exclude: ["oh-vue-icons/icons"]
    },
    server: {
      host: '0.0.0.0',
      port: 5001,
      watch: {
        usePolling: true
      }
    },
    // Pas de cartes des sources dans le site livré : rien ne les consomme et elles pesaient bien plus
    // lourd que le site lui-même. Pour déboguer un build de production : `npm run build -- --sourcemap`.
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            'vue-vendor': ['vue', 'vue-router', 'pinia'],
            'i18n-vendor': ['vue-i18n'],
            'icons': ['oh-vue-icons']
          }
        }
      }
    }
  }
})
