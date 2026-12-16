import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { h, ref } from 'vue'
import { steadyClock } from '../helpers/steadyClock.js'

// Un clic de test ne doit pas se perdre quand l'horloge de la machine recule (helpers/steadyClock.js).
const Counter = { setup() { const n = ref(0); return () => h('button', { onClick: () => { n.value++ } }, String(n.value)) } }
const START = 1_800_000_000_000

afterEach(() => vi.restoreAllMocks())

async function clickAfterSetback(wrap) {
  let time = START
  vi.spyOn(Date, 'now').mockImplementation(wrap(() => time))
  const button = mount(Counter)
  time -= 1000
  await button.trigger('click')
  return button.text()
}

describe('horloge des tests', () => {
  it('avance avec la source, et garde la dernière heure quand la source recule', () => {
    const times = [10, 20, 5, 19, 21]
    const now = steadyClock(() => times.shift())
    expect([now(), now(), now(), now(), now()]).toEqual([10, 20, 20, 20, 21])
  })

  it('après un recul d\'une seconde, le clic compte ; témoin : sans la protection, il est perdu', async () => {
    expect(await clickAfterSetback(clock => clock)).toBe('0')
    expect(await clickAfterSetback(steadyClock)).toBe('1')
  })

  it('tests/setup.js la pose sur chaque fichier de test', () => {
    expect(Date.now.name).toBe('steadyNow')
  })
})
