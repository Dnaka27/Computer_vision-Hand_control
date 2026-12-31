import { afterEach, describe, expect, it, vi } from 'vitest'
import { EyeCalibration } from '../src/calibration.ts'
import { messages } from '../src/i18n.ts'
import { clamp01 } from '../src/pointer.ts'
import { ExponentialSmoother, OneEuroFilter } from '../src/smoothing.ts'

describe('suavização', () => {
  it('a exponencial começa no primeiro valor e anda só a fração alpha', () => {
    const smoother = new ExponentialSmoother(0.4)
    expect(smoother.update(1, 2)).toEqual([1, 2])
    expect(smoother.update(2, 4)).toEqual([1.4, 2.8])
  })

  it('One Euro segura o ruído parado e acompanha um salto', () => {
    const filter = new OneEuroFilter(1.2, 12)
    filter.update(0.5, 0.5, 0)
    const [noisy] = filter.update(0.501, 0.5, 1 / 30)
    expect(Math.abs(noisy - 0.5)).toBeLessThan(0.0005)
    const [jumped] = filter.update(0.9, 0.5, 2 / 30)
    expect(jumped).toBeGreaterThan(0.75)
    filter.reset()
    expect(filter.update(0.1, 0.2, 3 / 30)).toEqual([0.1, 0.2])
  })
})

describe('calibração', () => {
  const sample = (open: number, closed: number) => {
    const calibration = new EyeCalibration()
    for (let frame = 0; frame < 180; frame++) {
      const score = frame < 90 ? open : closed
      calibration.update([score, score], frame / 30)
    }
    return calibration
  }

  it('termina depois das duas fases e devolve aberto e fechado de cada olho', () => {
    const calibration = sample(0.1, 0.8)
    expect(calibration.update([0, 0], 6)).toBe('done')
    expect(calibration.result()).toEqual([[0.1, 0.8], [0.1, 0.8]])
  })

  it('falha sem diferença entre aberto e fechado ou sem amostras', () => {
    expect(sample(0.4, 0.45).result()).toBeNull()
    expect(new EyeCalibration().result()).toBeNull()
  })
})

it('clamp01 prende o valor entre 0 e 1', () => {
  expect([clamp01(-1), clamp01(0.3), clamp01(2)]).toEqual([0, 0.3, 1])
})

describe('textos', () => {
  it('português e inglês têm as mesmas chaves, sem texto vazio', () => {
    expect(Object.keys(messages.en).sort()).toEqual(Object.keys(messages.pt).sort())
    for (const lang of [messages.pt, messages.en]) expect(Object.values(lang).filter((text) => !text)).toEqual([])
  })
})

describe('armazenamento bloqueado', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('não quebra e vale pela visita', async () => {
    const blocked = () => {
      throw new Error('SecurityError')
    }
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked })
    const { read, write } = await import('../src/storage.ts')
    expect(read('chave')).toBeNull()
    expect(() => write('chave', '1')).not.toThrow()
    expect(read('chave')).toBe('1')
  })
})
