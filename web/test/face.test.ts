import { describe, expect, it } from 'vitest'
import type { Calibration } from '../src/calibration.ts'
import { FaceController, type FaceReading } from '../src/face.ts'
import { clock, fakePointer } from './helpers.ts'

const REST: FaceReading = { nose: [0.5, 0.5], blinkLeft: 0.05, blinkRight: 0.05, browRaise: 0, jawOpen: 0 }

/** Controlador já centralizado, com os dois olhos abertos. */
function setup(saved: Calibration | null = null) {
  const fake = fakePointer()
  const controller = new FaceController(fake.pointer, saved)
  const run = clock()
  const face = (seconds: number, change: Partial<FaceReading> = {}) => run(seconds, (now) => controller.update({ ...REST, ...change }, now))
  const lost = (seconds: number) => run(seconds, (now) => controller.update(null, now))
  face(1)
  return { ...fake, controller, face, lost }
}

const CENTER = [expect.closeTo(0.5), expect.closeTo(0.5)]
const leftShut = { blinkLeft: 0.9 }
const rightShut = { blinkRight: 0.9 }
const bothShut = { blinkLeft: 0.9, blinkRight: 0.9 }

describe('piscadas', () => {
  it('olho esquerdo clica ao abrir', () => {
    const { face, actions } = setup()
    face(0.4, leftShut)
    expect(actions).toEqual([])
    face(0.3)
    expect(actions).toEqual(['click'])
  })

  it('olho direito clica com o botão direito', () => {
    const { face, actions } = setup()
    face(0.5, rightShut)
    face(0.3)
    expect(actions).toEqual(['rightClick'])
  })

  it('piscada curta demais ou com os dois olhos não faz nada', () => {
    const { face, actions } = setup()
    face(0.15, leftShut)
    face(0.3)
    face(0.2, rightShut)
    face(0.3)
    face(0.6, bothShut)
    face(0.3)
    expect(actions).toEqual([])
  })

  it('o outro olho apertando junto ainda conta como piscada de um olho', () => {
    const { face, actions } = setup()
    face(0.4, { blinkLeft: 0.95, blinkRight: 0.4 })
    face(0.3)
    expect(actions).toEqual(['click'])
  })

  it('segurar o esquerdo arrasta, resiste a um quadro falho e solta ao abrir', () => {
    const { face, actions } = setup()
    face(1.5, leftShut)
    expect(actions).toEqual(['down'])
    face(1 / 30)
    face(0.5, leftShut)
    expect(actions).toEqual(['down'])
    face(0.5)
    expect(actions).toEqual(['down', 'up'])
  })

  it('o cursor fica parado enquanto a piscada se forma', () => {
    const { face, moves } = setup()
    const count = moves.length
    face(0.3, { ...leftShut, nose: [0.55, 0.5] })
    expect(moves.length).toBe(count)
  })
})

describe('permanência', () => {
  it('clica uma vez com o cursor parado e só rearma depois de sair do lugar', () => {
    const { controller, face, actions } = setup()
    controller.dwell = true
    face(4)
    expect(actions).toEqual([]) // no centro automático não clica sozinho
    face(4, { nose: [0.56, 0.5] })
    expect(actions).toEqual(['click'])
    face(3, { nose: [0.44, 0.5] })
    expect(actions).toEqual(['click', 'click'])
  })

  it('desligada, nunca clica', () => {
    const { face, actions } = setup()
    face(1, { nose: [0.56, 0.5] })
    face(4, { nose: [0.56, 0.5] })
    expect(actions).toEqual([])
  })
})

describe('colar e copiar', () => {
  const gesture = { ...rightShut, jawOpen: 0.8 }

  it('olho direito fechado com a boca aberta cola uma vez, sem clique direito', () => {
    const { face, actions } = setup()
    face(2, gesture)
    face(0.5, rightShut) // fechou a boca antes de abrir o olho
    face(0.5)
    expect(actions).toEqual(['paste'])
  })

  it('soltar antes do tempo não cola nem clica', () => {
    const { face, actions } = setup()
    face(0.3, gesture)
    face(0.5)
    expect(actions).toEqual([])
  })

  it('rearma depois de abrir o olho', () => {
    const { face, actions } = setup()
    face(1, gesture)
    face(0.5)
    face(1, gesture)
    face(0.5)
    expect(actions).toEqual(['paste', 'paste'])
  })

  it('sobrancelhas levantadas copiam uma vez', () => {
    const { face, actions } = setup()
    face(2, { browRaise: 0.8 })
    expect(actions).toEqual(['copy'])
  })
})

describe('pausa', () => {
  it('não move nem age, e a piscada interrompida não clica ao voltar', () => {
    const { controller, face, actions, moves } = setup()
    face(0.4, leftShut)
    controller.togglePause()
    const count = moves.length
    face(1, { ...bothShut, nose: [0.6, 0.5] })
    face(1, { nose: [0.6, 0.5] })
    face(0.5, leftShut)
    face(0.5)
    expect(moves.length).toBe(count)
    controller.togglePause()
    face(0.5)
    expect(actions).toEqual([])
  })

  it('solta o arraste', () => {
    const { controller, face, actions } = setup()
    face(1.5, leftShut)
    controller.togglePause()
    expect(actions).toEqual(['down', 'up'])
  })
})

describe('centro', () => {
  it('não move antes de achar o centro e depois começa no meio', () => {
    const fake = fakePointer()
    const controller = new FaceController(fake.pointer)
    const run = clock()
    run(0.3, (now) => controller.update({ ...REST, nose: [0.3, 0.6] }, now))
    expect(fake.moves).toEqual([])
    expect(controller.status).toBe('status.centering')
    run(0.5, (now) => controller.update({ ...REST, nose: [0.3, 0.6] }, now))
    expect(fake.moves.at(-1)).toEqual(CENTER)
  })

  it('recentralizar põe o cursor no meio', () => {
    const { controller, face, moves } = setup()
    face(1, { nose: [0.6, 0.55] })
    expect(moves.at(-1)![0]).toBeGreaterThan(0.8)
    controller.recenter()
    face(0.1, { nose: [0.6, 0.55] })
    expect(moves.at(-1)).toEqual(CENTER)
  })

  it('pede um novo centro depois de um tempo sem rosto', () => {
    const { face, lost, moves } = setup()
    lost(2.5)
    face(1, { nose: [0.3, 0.4] })
    expect(moves.at(-1)).toEqual(CENTER)
  })

  it('rosto perdido solta o arraste', () => {
    const { face, lost, actions } = setup()
    face(1.5, leftShut)
    lost(0.5)
    expect(actions).toEqual(['down', 'up'])
  })
})

describe('olhos e recalibração', () => {
  it('sem calibração usa limiares fixos, que não mudam com o uso', () => {
    const { controller, face, actions } = setup()
    face(5, { blinkLeft: 0.45, blinkRight: 0.45 })
    expect(controller.eyes.map((eye) => eye.closed)).toEqual([false, false])
    face(5, bothShut)
    expect(controller.eyes.map((eye) => eye.closed)).toEqual([true, true])
    face(0.5)
    expect(controller.eyes.map((eye) => eye.threshold)).toEqual([0.55, 0.55])
    expect(actions).toEqual([])
  })

  it('calibra com os olhos abertos e depois fechados, e recentraliza', () => {
    const { controller, face, moves } = setup()
    const before = controller.eyes[0].threshold
    controller.startCalibration()
    face(3.1, { blinkLeft: 0.2, blinkRight: 0.2 })
    expect(controller.calibrationPhase).toBe('closed')
    face(3, bothShut)
    expect(controller.calibrationResult).toEqual([[0.2, 0.9], [0.2, 0.9]])
    face(1, { blinkLeft: 0.2, blinkRight: 0.2, nose: [0.35, 0.5] })
    expect(controller.eyes[0].threshold).toBeGreaterThan(before)
    expect(moves.at(-1)).toEqual(CENTER)
  })

  it.each(['cancelada', 'sem fechar os olhos'])('calibração %s mantém as referências', (how) => {
    const { controller, face } = setup([[0.1, 0.8], [0.1, 0.8]])
    const before = controller.eyes.map((eye) => eye.threshold)
    controller.startCalibration()
    face(how === 'cancelada' ? 2 : 6.1, { blinkLeft: 0.3, blinkRight: 0.3 })
    if (how === 'cancelada') controller.cancelCalibration()
    else expect(controller.calibrationResult).toBeNull()
    expect(controller.eyes.map((eye) => eye.threshold)).toEqual(before.map((value) => expect.closeTo(value, 2)))
  })
})
