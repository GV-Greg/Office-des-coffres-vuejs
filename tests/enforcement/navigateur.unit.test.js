// @vitest-environment node
// Le contrôle du navigateur (tests/browser/), sans navigateur : l'image suit la version de Playwright, et les deux
// références refusent bien ce qu'elles doivent refuser.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { nouveautes, resumer } from '../browser/axeReference.mjs'
import { comparerContraste } from '../browser/textContrast.mjs'

const lire = (chemin) => readFileSync(resolve(__dirname, '../..', chemin), 'utf-8')

describe('image du navigateur', () => {
  const dev = JSON.parse(lire('package.json')).devDependencies
  const [, version] = lire('scripts/controles.sh').match(/^PLAYWRIGHT='mcr\.microsoft\.com\/playwright@sha256:[0-9a-f]{64}' +# v([\d.]+)-noble$/m)

  it('est désignée par empreinte, à la version exacte de @playwright/test et de playwright-core', () => {
    expect(dev['@playwright/test']).toBe(version)
    expect(dev['playwright-core']).toBe(version)
  })
})

describe('référence d\'accessibilité', () => {
  const violation = (id, nombre) => ({ id, impact: 'serious', helpUrl: '', nodes: Array.from({ length: nombre }, (_, i) => ({ target: [`#e${i}`] })) })

  it('compte les éléments en défaut par règle', () => {
    expect(resumer([violation('region', 2), violation('label', 1)])).toEqual({ label: 1, region: 2 })
  })

  it('refuse une règle nouvelle et un élément de plus', () => {
    expect(nouveautes({ region: 1 }, [violation('region', 2), violation('label', 1)]).map((n) => n.regle)).toEqual(['region', 'label'])
    expect(nouveautes(undefined, [violation('label', 1)])).toHaveLength(1)
  })

  it('accepte ce qui est connu, et un défaut corrigé', () => {
    expect(nouveautes({ region: 2, label: 1 }, [violation('region', 1)])).toEqual([])
  })
})

describe('référence de contraste', () => {
  const reference = { belowThreshold: ['clair / p « a » — 2:1'], unmeasurable: [] }

  it('est muette quand le relevé est conforme, même à un ratio près', () => {
    expect(comparerContraste(reference, { belowThreshold: ['clair / p « a » — 2.1:1'], unmeasurable: [] })).toEqual([])
  })

  it('signale un défaut nouveau comme un défaut disparu', () => {
    const messages = comparerContraste(reference, { belowThreshold: ['clair / p « b » — 2:1'], unmeasurable: [] })
    expect(messages).toHaveLength(2)
    expect(messages.join('\n')).toMatch(/NOUVEAU[\s\S]*DISPARU/)
  })
})
