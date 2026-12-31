/** Regressão do travamento: nada de detecção nem redesenho sem quadro novo. Conta chamadas, sem relógio real. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onVideoFrames } from '../src/frames.ts'
import main from '../src/main.ts?raw'
import { createRoom } from '../src/room.ts'

let pending: ((time: number) => void)[] = []
/** Um quadro da tela. */
const paint = (time: number) => pending.splice(0).forEach((callback) => callback(time))

beforeEach(() => {
  pending = []
  vi.stubGlobal('requestAnimationFrame', (callback: (time: number) => void) => pending.push(callback))
  vi.stubGlobal('cancelAnimationFrame', () => (pending = []))
})
afterEach(() => vi.unstubAllGlobals())

describe('detecção', () => {
  // main.ts depende da página inteira; aqui basta garantir que o laço dele não volte a seguir a tela.
  it('o laço da câmera é o de quadros do vídeo', () => {
    expect(main).toContain('onVideoFrames(video, tick)')
    expect(main).not.toMatch(/requestAnimationFrame|currentTime ===/)
  })

  it('roda uma vez por quadro da câmera, não por quadro da tela', () => {
    let deliver: (() => void) | null = null
    const video = {
      currentTime: 0,
      requestVideoFrameCallback: (callback: () => void) => ((deliver = callback), 1),
      cancelVideoFrameCallback: () => (deliver = null),
    }
    const detect = vi.fn()
    const stop = onVideoFrames(video as unknown as HTMLVideoElement, detect)
    for (let i = 0; i < 100; i++) {
      video.currentTime += 0.006 // na câmera ao vivo o relógio anda sem quadro novo
      paint(i * 6)
    }
    expect(detect).not.toHaveBeenCalled()
    for (let i = 0; i < 3; i++) deliver!()
    expect(detect).toHaveBeenCalledTimes(3)
    stop()
    expect(deliver).toBeNull()
  })

  it('se o navegador não avisar nenhum quadro, segue o relógio do vídeo', () => {
    vi.useFakeTimers()
    const video = { currentTime: 1, requestVideoFrameCallback: () => 1, cancelVideoFrameCallback: () => {} }
    const detect = vi.fn()
    const stop = onVideoFrames(video as unknown as HTMLVideoElement, detect)
    vi.advanceTimersByTime(2500)
    paint(2500)
    expect(detect).toHaveBeenCalledTimes(1)
    stop()
    expect(pending).toEqual([])
    vi.useRealTimers()
  })

  it('parar de dentro do próprio quadro não deixa nada agendado', () => {
    let deliver: (() => void) | null = null
    const video = {
      requestVideoFrameCallback: (callback: () => void) => ((deliver = callback), 1),
      cancelVideoFrameCallback: () => (deliver = null),
    }
    const stop: () => void = onVideoFrames(video as unknown as HTMLVideoElement, () => stop())
    deliver!()
    expect(deliver).toBeNull()
  })

  it('sem a API de quadros, não repete o mesmo instante do vídeo', () => {
    const video = { currentTime: 1 }
    const detect = vi.fn()
    const stop = onVideoFrames(video as HTMLVideoElement, detect)
    for (let i = 0; i < 10; i++) paint(i * 16)
    expect(detect).toHaveBeenCalledTimes(1)
    video.currentTime = 2
    paint(200)
    expect(detect).toHaveBeenCalledTimes(2)
    stop()
    expect(pending).toEqual([])
  })
})

describe('cenário', () => {
  const mesh = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }))

  /** Cenário num canvas falso; `draws()` conta quantas vezes a tela foi redesenhada. */
  function setup() {
    let draws = 0
    const context = new Proxy({} as Record<string, unknown>, {
      get: (target, name) => (name === 'clearRect' ? () => draws++ : (target[name as string] ?? (() => {}))),
    })
    let resize = () => {}
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    vi.stubGlobal('addEventListener', () => {})
    vi.stubGlobal('devicePixelRatio', 1)
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback
        }
        observe() {
          resize()
        }
      },
    )
    const canvas = { getContext: () => context, parentElement: { addEventListener: () => {} }, clientWidth: 800, clientHeight: 600 }
    const room = createRoom(canvas as unknown as HTMLCanvasElement)
    let time = 1000
    /** `seconds` de tela a `hz` quadros por segundo. */
    const screen = (seconds: number, hz: number) => {
      for (let i = Math.round(seconds * hz); i > 0; i--) paint((time += 1000 / hz))
    }
    return { room, screen, resize: () => resize(), draws: () => draws }
  }

  it('rastreando, redesenha só quando chega um quadro', () => {
    const { room, screen, draws } = setup()
    room.track(mesh, [0.5, 0.5], false)
    screen(1, 165)
    expect(draws()).toBe(1)
    room.track(mesh, [0.6, 0.5], false)
    screen(1, 165)
    expect(draws()).toBe(2)
  })

  it('redimensionar ou trocar de figura redesenha', () => {
    const { room, screen, resize, draws } = setup()
    room.track(mesh, [0.5, 0.5], false)
    screen(0.1, 165)
    resize()
    screen(0.1, 165)
    expect(draws()).toBe(2)
    room.setFigure('hand')
    screen(1 / 165, 165)
    expect(draws()).toBe(3)
  })

  it.each([
    [165, 57, 61],
    [144, 57, 61],
    [120, 57, 61],
    [90, 57, 61],
    [75, 57, 61],
    [60, 60, 60],
  ])('sem rosto, numa tela de %i Hz o balanço fica perto de 60 desenhos por segundo', (hz, min, max) => {
    const { screen, draws } = setup()
    screen(1, hz)
    expect(draws()).toBeGreaterThanOrEqual(min)
    expect(draws()).toBeLessThanOrEqual(max)
  })
})
