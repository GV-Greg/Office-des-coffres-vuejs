import { createMemoryHistory, createRouter } from 'vue-router'
import appRouter from '../../src/router/index.js'

/*
  Routeur de test commun : la VRAIE table des routes de l'application (chemins, noms, paramètres, redirections, imbrication), pour qu'un test ne
  redéclare pas à la main une partie des routes (un lien vers une route oubliée donnait « No match found », un composant monté sans routeur donnait
  « injection Symbol(router) not found »). Les composants des pages sont remplacés par un bouchon et les gardes d'accès retirées : le test monte
  lui-même la vue qu'il éprouve, et les gardes ont leurs propres tests (tests/auth).

  Usage : plugins: [..., createTestRouter('/app/profil')] — l'adresse donnée est celle de départ.
*/
const RouteStub = { name: 'RouteStub', render: () => null }

function withStubs(route) {
  const stubbed = { ...route }
  delete stubbed.beforeEnter
  if (route.component) stubbed.component = RouteStub
  if (route.components) stubbed.components = Object.fromEntries(Object.keys(route.components).map(view => [view, RouteStub]))
  if (route.children) stubbed.children = route.children.map(withStubs)
  return stubbed
}

export function createTestRouter(path = '/') {
  const history = createMemoryHistory()
  history.replace(path)
  return createRouter({ history, routes: appRouter.options.routes.map(withStubs) })
}
