// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'

// La fonction `probe` de l'étape « Vérifier la redirection vers l'origine canonique » de deploy.yml est
// extraite du fichier et exécutée par bash avec un faux curl : un nouvel essai pour les seules erreurs
// RÉSEAU (curl sort en erreur), jamais pour une réponse du serveur, bonne ou mauvaise.
const deploy = readFileSync(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const probe = /^ {10}probe\(\) \{\n[\s\S]*?\n {10}\}$/m.exec(deploy)?.[0]

let dir
beforeEach(() => {
  dir = mkdtempSync(`${tmpdir()}/odc-probe-`)
  writeFileSync(`${dir}/curl`, `#!/bin/bash
n=$(($(cat "$FAKE_DIR/count" 2>/dev/null || echo 0) + 1)); echo "$n" > "$FAKE_DIR/count"
IFS=',' read -ra steps <<< "$FAKE_STEPS"
step="\${steps[$((n - 1))]:-\${steps[\${#steps[@]} - 1]}}"
case "$step" in
  net) echo "curl: (28) Resolving timed out" >&2; exit 28 ;;
  *) printf '%s' "$step" ;;
esac
`)
  chmodSync(`${dir}/curl`, 0o755)
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

function run(steps) {
  const result = spawnSync('bash', ['-e', '-c', `${probe}\nsleep() { :; }\nSTATUS=$(probe '%{http_code}' https://exemple.test)\necho "résultat=$STATUS"`], {
    env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, FAKE_DIR: dir, FAKE_STEPS: steps },
    encoding: 'utf8',
  })
  const attempts = Number(readFileSync(`${dir}/count`, 'utf8'))
  return { out: result.stdout.trim(), err: result.stderr, attempts, code: result.status }
}

describe('vérification des redirections : nouvel essai pour les seules erreurs réseau', () => {
  it('la fonction est bien trouvée dans deploy.yml', () => {
    expect(probe).toBeTruthy()
  })

  it('une erreur réseau puis une réponse : un nouvel essai, la réponse est rendue', () => {
    const { out, attempts, err } = run('net,net,200')
    expect(out).toBe('résultat=200')
    expect(attempts).toBe(3)
    expect(err.match(/erreur réseau/g)).toHaveLength(2)
  })

  it('une réponse incorrecte du serveur n\'est JAMAIS rejouée', () => {
    const { out, attempts } = run('404,200')
    expect(out).toBe('résultat=404')
    expect(attempts).toBe(1)
  })

  it('une mauvaise destination non plus', () => {
    const { out, attempts } = run('301 https://ailleurs.test/')
    expect(out).toBe('résultat=301 https://ailleurs.test/')
    expect(attempts).toBe(1)
  })

  it('cinq erreurs réseau : abandon avec un jeton qui fait échouer la comparaison, sans interrompre le script', () => {
    const { out, attempts, code } = run('net')
    expect(out).toBe('résultat=erreur-réseau')
    expect(attempts).toBe(5)
    expect(code).toBe(0)
  })
})
