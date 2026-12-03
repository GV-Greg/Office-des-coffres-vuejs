import { describe, expect, it, vi } from 'vitest'
import { createWarningGuard } from '../helpers/warningGuard'

const fakeConsole = () => ({ warn: vi.fn() })

describe('garde-fou des avertissements Vue et Vue Router', () => {
  it.each([
    '[Vue warn]: injection "Symbol(router)" not found.',
    '[Vue Router warn]: No match found for location with path ""',
  ])('fait échouer sur « %s »', (message) => {
    const target = fakeConsole()
    const guard = createWarningGuard(target)

    target.warn(message)

    expect(() => guard.verify()).toThrow(message)
  })

  it('laisse passer les autres messages', () => {
    const target = fakeConsole()
    const guard = createWarningGuard(target)

    target.warn('[intlify] Not found \'x\' key')
    target.warn(new Error('autre'))

    expect(() => guard.verify()).not.toThrow()
  })

  it('transmet toujours le message à la console', () => {
    const target = fakeConsole()
    const original = target.warn
    createWarningGuard(target)

    target.warn('[Vue warn]: essai', 'détail')

    expect(original).toHaveBeenCalledWith('[Vue warn]: essai', 'détail')
  })

  it('ne compte pas deux fois : un avertissement vérifié est oublié', () => {
    const target = fakeConsole()
    const guard = createWarningGuard(target)
    target.warn('[Vue warn]: essai')

    expect(() => guard.verify()).toThrow()
    expect(() => guard.verify()).not.toThrow()
  })

  it('est posé sur la console de toute la suite (tests/setup.js)', () => {
    expect(console.warn.isWarningGuard).toBe(true)
  })
})
