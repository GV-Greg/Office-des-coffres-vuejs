// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { compilePattern, createExcluder, DEFAULT_EXCLUDES } from '../../.github/actions/deploy-site/src/glob.mjs'

// Chaque attente a été comparée à multimatch(…, { matchBase: true, dot: true }), le moteur de l'action
// remplacée, sur 120 000 chemins tirés au hasard et sur les arbres
// réels du frontend et du backend : aucun écart.
const BACKEND = [
  '**/.git*', '**/.git*/**', '**/node_modules/**', 'vendor/**', '**/storage/logs/**', '**/storage/framework/**', '**/storage/app/**',
  '.env', 'Dockerfile.dev', 'docker-entrypoint.sh', '.docker/**', 'tests/**', 'docs/**', 'scripts/**', 'resources/js/**',
  'resources/sass/**', 'README.md', 'CHANGELOG.md', '.env.example', 'package.json', 'vite.config.js',
]

describe('motifs d\'exclusion', () => {
  it.each([
    ['.git', true, true],
    ['.gitignore', false, true],
    ['.github/workflows/x.yml', false, true],
    ['sous/dossier/.gitkeep', false, true],
    ['node_modules', true, true],
    ['a/node_modules/b/c.js', false, true],
    ['assets/app.js', false, false],
    ['.htaccess', false, false],
    ['index.html', false, false],
  ])('défauts : %s (dossier : %s) → exclu : %s', (path, isDirectory, expected) => {
    expect(createExcluder(DEFAULT_EXCLUDES)(path, isDirectory)).toBe(expected)
  })

  it.each([
    ['vendor', true, true], // le dossier lui-même : « vendor/ »
    ['vendor/autoload.php', false, true],
    ['public/vendor/sweetalert/x.js', false, false], // jamais public/vendor
    ['vendor', false, false], // un fichier nommé « vendor » n'est pas le dossier
    ['.env', false, true],
    ['sous/.env', false, true], // un motif sans barre vise le nom, où qu'il soit
    ['public/.htaccess', false, false],
    ['README.md', false, true],
    ['storage/logs/laravel.log', false, true],
    ['storage/app/public', true, true],
    ['storage/framework/down', false, true],
    ['composer.json', false, false],
    ['composer.lock', false, false],
    ['artisan', false, false],
    ['resources/views/dashboard.blade.php', false, false],
    ['resources/js/app.js', false, true],
    ['tests/Pest.php', false, true],
  ])('backend : %s (dossier : %s) → exclu : %s', (path, isDirectory, expected) => {
    expect(createExcluder(BACKEND)(path, isDirectory)).toBe(expected)
  })

  it('les jokers ne franchissent pas une barre, ? vaut un caractère', () => {
    const excluded = createExcluder(['docs/*.md', 'a?.txt'])
    expect(excluded('docs/guide.md', false)).toBe(true)
    expect(excluded('docs/sous/guide.md', false)).toBe(false)
    expect(excluded('ab.txt', false)).toBe(true)
    expect(excluded('abc.txt', false)).toBe(false)
  })

  it.each(['{a,b}', '[abc]', '!x', 'x(y)', '', 'a\\b'])('refuse le motif non géré « %s » plutôt que de le mal lire', (pattern) => {
    expect(() => compilePattern(pattern)).toThrow(/non géré/)
  })
})
