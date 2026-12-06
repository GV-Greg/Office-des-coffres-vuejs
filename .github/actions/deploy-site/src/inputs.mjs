// Lecture des entrées de l'action (variables INPUT_<NOM> posées par GitHub, tirets conservés).

const lines = (value) => value.split('\n').map((line) => line.trim()).filter(Boolean)

/** « /front/ » → « front/ ». Refuse la racine du compte et tout chemin qui remonte. */
export function normalizeDir(value, what) {
  const segments = value.split('/').filter((s) => s && s !== '.')
  if (!segments.length || segments.includes('..')) {
    throw new Error(`${what} invalide (« ${value} ») : un dossier précis du compte est exigé, jamais la racine.`)
  }
  return `${segments.join('/')}/`
}

/** Nombre de connexions simultanées : de 1 à 8, 4 par défaut. */
function connections(value) {
  const count = Number(value.trim() || 4)
  if (!Number.isInteger(count) || count < 1 || count > 8) throw new Error('Le nombre de connexions doit être un entier de 1 à 8.')
  return count
}

export function readInputs(env) {
  const get = (name) => env[`INPUT_${name.toUpperCase()}`] ?? ''

  const command = get('command').trim() || 'deploy'
  if (!['deploy', 'pin'].includes(command)) throw new Error(`Commande inconnue : « ${command} » (deploy ou pin).`)

  // Un blanc en tête ou en fin d'un secret a déjà fait échouer `curl` (secret de l'adresse du frontend, 29/11/2026). Il est REFUSÉ, jamais
  // rogné : GitHub masque les secrets tels qu'ils sont ; une valeur rognée et imprimée dans un message pourrait échapper au masque, et
  // l'action n'a plus de commande `::add-mask::` pour la rattraper.
  const server = get('server')
  const username = get('username')
  const password = get('password')
  if (!server.trim() || !username.trim() || !password) throw new Error('Le serveur, l\'identifiant et le mot de passe sont exigés.')
  for (const [what, value] of [['serveur', server], ['identifiant', username], ['nom attendu', get('expected-name')]]) {
    if (value !== value.trim()) throw new Error(`Le ${what} commence ou finit par un blanc ou un saut de ligne : corrigez le secret GitHub correspondant (rien n'est rogné, rien n'est envoyé).`)
  }
  for (const [what, value] of [['serveur', server], ['identifiant', username], ['mot de passe', password]]) {
    if (/[\r\n\0]/.test(value)) throw new Error(`Le ${what} contient un saut de ligne ou un caractère nul.`)
  }

  const port = Number(get('port').trim() || 21)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Port invalide.')

  const base = { command, server, username, password, port, expectedName: get('expected-name') }
  if (command === 'pin') return base

  return {
    ...base,
    localDir: get('local-dir').trim().replace(/\/+$/, '') || '.',
    serverDir: normalizeDir(get('server-dir'), 'Le dossier du serveur'),
    stateName: get('state-name').trim() || '.ftp-deploy-sync-state.json',
    exclude: lines(get('exclude')),
    lastFiles: lines(get('last-files')),
    connections: connections(get('connections')),
    dryRun: get('dry-run').trim().toLowerCase() === 'true',
    allowMissingState: get('allow-missing-state').trim().toLowerCase() === 'true',
  }
}
