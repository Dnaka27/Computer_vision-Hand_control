import { describe, expect, it } from 'vitest'
import { HandController } from '../src/hand.ts'
import type { Point } from '../src/smoothing.ts'
import { clock, fakePointer } from './helpers.ts'

type Shape = { thumb: 'open' | 'closed'; fingers: number; x?: number }

/** Mão sintética de 21 pontos com palma de 100 px; `fingers` = quantos dedos esticados, do indicador. */
function hand({ thumb, fingers, x = 320 }: Shape): Point[] {
  const points: Point[] = Array.from({ length: 21 }, () => [x, 400])
  points[5] = [x - 30, 305]
  points[9] = [x, 300]
  points[4] = [x - 30 - (thumb === 'open' ? 90 : 30), 305]
  for (const [i, [joint, tip]] of [[6, 8], [10, 12], [14, 16], [18, 20]].entries()) {
    points[joint] = [x, 250]
    points[tip] = [x, i < fingers ? 180 : 300]
  }
  return points
}

const point: Shape = { thumb: 'open', fingers: 1 }
const pinch: Shape = { thumb: 'closed', fingers: 1 }
const fist: Shape = { thumb: 'closed', fingers: 0 }
const palm: Shape = { thumb: 'open', fingers: 4 }

function setup() {
  const fake = fakePointer()
  const controller = new HandController(fake.pointer)
  const run = clock()
  const show = (seconds: number, shape: Shape | null) => run(seconds, (now) => controller.update(shape && hand(shape), 640, 480, now))
  return { ...fake, controller, show }
}

describe('mão', () => {
  it('o indicador move o cursor', () => {
    const { show, moves } = setup()
    show(1, point)
    expect(moves.at(-1)![0]).toBeCloseTo(0.5, 2)
    show(1, { ...point, x: 420 })
    expect(moves.at(-1)![0]).toBeGreaterThan(0.7)
  })

  it('recolher e abrir o polegar clica', () => {
    const { show, actions } = setup()
    show(0.5, point)
    show(0.2, pinch)
    expect(actions).toEqual([])
    show(0.2, point)
    expect(actions).toEqual(['click'])
  })

  it('polegar recolhido sem ter aberto antes, ou por um quadro, não clica', () => {
    const { show, actions } = setup()
    show(0.2, pinch)
    show(0.5, point)
    show(1 / 30, pinch)
    show(0.5, point)
    expect(actions).toEqual([])
  })

  it('o cursor congela com o polegar recolhido', () => {
    const { show, moves } = setup()
    show(0.5, point)
    const count = moves.length
    show(0.2, { ...pinch, x: 400 })
    expect(moves.length).toBe(count)
  })

  it('segurar arrasta, resiste a um quadro falho e solta ao abrir', () => {
    const { show, actions } = setup()
    show(0.5, point)
    show(1, pinch)
    expect(actions).toEqual(['down'])
    show(1 / 30, point)
    show(0.5, pinch)
    expect(actions).toEqual(['down'])
    show(0.5, point)
    expect(actions).toEqual(['down', 'up'])
  })

  it('mão perdida solta o arraste', () => {
    const { show, actions } = setup()
    show(0.5, point)
    show(1, pinch)
    show(0.5, null)
    expect(actions).toEqual(['down', 'up'])
  })

  it('punho sustentado copia uma vez e sair dele não clica', () => {
    const { show, actions } = setup()
    show(0.5, point)
    show(2, fist)
    show(0.5, point)
    expect(actions).toEqual(['copy'])
  })

  it.each([['punho', fist], ['palma', palm]])('saindo do gesto de %s direto para o polegar recolhido não clica', (_, pose) => {
    const { show, actions } = setup()
    show(0.5, point)
    show(0.2, pose)
    show(0.2, pinch)
    show(0.5, point)
    expect(actions).toEqual([])
  })

  it('palma sustentada cola uma vez, e de novo depois de sair', () => {
    const { show, actions } = setup()
    show(0.8, palm)
    expect(actions).toEqual([])
    show(2, palm)
    expect(actions).toEqual(['paste'])
    show(0.5, point)
    show(1.5, palm)
    expect(actions).toEqual(['paste', 'paste'])
  })
})
