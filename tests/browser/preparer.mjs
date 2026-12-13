// La préparation commune des contrôles du navigateur : API simulée et choix des cookies déjà enregistré (la bannière ne couvre
// pas la page analysée). `compte` : la session d'un joueur avec un compte, sinon la visite sans compte.
export async function preparer(page, { compte } = {}) {
  await page.route(/\/api\/v1\//, (route) => {
    const url = route.request().url()
    const corps = url.includes('/map') ? '[]' : compte && url.includes('/auth/me') ? JSON.stringify({ user: compte }) : '{}'
    return route.fulfill({ status: 200, contentType: 'application/json', body: corps })
  })
  await page.addInitScript((utilisateur) => {
    localStorage.setItem('cookie-consent', JSON.stringify({ preferences: false, choiceMadeAt: Date.now() }))
    if (utilisateur) {
      localStorage.setItem('auth_user', JSON.stringify(utilisateur))
      localStorage.setItem('auth_token', 'jeton-d-essai')
    }
  }, compte ?? null)
}
