import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Delegate } from '../src/delegate.ts'

const frame = {} as HTMLCanvasElement

/** Importa de novo a cada teste: o módulo lembra que a GPU falhou. */
async function load(hasGpu = true) {
  vi.resetModules()
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => (hasGpu ? {} : null) }) })
  return (await import('../src/delegate.ts')).createDetector
}

/** Fábrica falsa; `broken` diz o que falha na GPU. */
function factory(broken?: 'create' | 'detect') {
  const made: Delegate[] = []
  const closed: Delegate[] = []
  const create = async (delegate: Delegate) => {
    made.push(delegate)
    if (broken === 'create' && delegate === 'GPU') throw new Error('sem GPU')
    return {
      detectForVideo: () => {
        if (broken === 'detect' && delegate === 'GPU') throw new Error('contexto perdido')
        return delegate
      },
      close: () => void closed.push(delegate),
    }
  }
  return { create, made, closed }
}

beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => {}))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('GPU com volta para a CPU', () => {
  it('usa a GPU quando há aceleração', async () => {
    const { create } = factory()
    const detector = await (await load())(create)
    expect(detector.detect(frame, 1)).toBe('GPU')
  })

  it('sem aceleração vai direto para a CPU', async () => {
    const { create, made } = factory()
    await (await load(false))(create)
    expect(made).toEqual(['CPU'])
  })

  it('falha ao criar na GPU cai na CPU e não tenta a GPU de novo', async () => {
    const { create, made } = factory('create')
    const createDetector = await load()
    expect((await createDetector(create)).detect(frame, 1)).toBe('CPU')
    await createDetector(create)
    expect(made).toEqual(['GPU', 'CPU', 'CPU'])
  })

  it('falha no meio da sessão troca para a CPU sem erro', async () => {
    const { create, closed } = factory('detect')
    const detector = await (await load())(create)
    expect(detector.detect(frame, 1)).toBeNull()
    await vi.waitFor(() => expect(detector.detect(frame, 2)).toBe('CPU'))
    detector.close()
    expect(closed).toEqual(['GPU', 'CPU'])
  })

  it('desligar durante a troca fecha o que chegar depois', async () => {
    const { create, closed } = factory('detect')
    const detector = await (await load())(create)
    detector.detect(frame, 1)
    detector.close()
    await vi.waitFor(() => expect(closed).toEqual(['GPU', 'CPU']))
  })

  it('falha também na CPU aparece como erro', async () => {
    const createDetector = await load()
    const detector = await createDetector(async (delegate) => {
      if (delegate === 'CPU') throw new Error('sem memória')
      return {
        detectForVideo: () => {
          throw new Error('contexto perdido')
        },
        close: () => {},
      }
    })
    detector.detect(frame, 1)
    await vi.waitFor(() => expect(() => detector.detect(frame, 2)).toThrow('sem memória'))
  })
})
