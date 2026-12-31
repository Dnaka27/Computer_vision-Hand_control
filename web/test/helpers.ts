import type { Pointer } from '../src/pointer.ts'

export const FPS = 30

/** Ponteiro falso: guarda as ações disparadas, com os movimentos à parte. */
export function fakePointer() {
  const actions: string[] = []
  const moves: [number, number][] = []
  const action = (name: string) => () => void actions.push(name)
  const pointer: Pointer = {
    move: (x, y) => void moves.push([x, y]),
    down: action('down'),
    up: action('up'),
    click: action('click'),
    rightClick: action('rightClick'),
    copy: action('copy'),
    paste: action('paste'),
  }
  return { pointer, actions, moves }
}

/** Relógio por quadros: `run` chama `step` a 30 quadros por segundo pelo tempo pedido. */
export function clock() {
  let frame = 0
  return (seconds: number, step: (now: number) => void) => {
    for (let i = Math.round(seconds * FPS); i > 0; i--) step(frame++ / FPS)
  }
}
