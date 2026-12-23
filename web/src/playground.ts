import type { Pointer } from './pointer.ts'

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!

/** Área de teste: cursor virtual, alvos, peça arrastável e copiar/colar internos (não toca no sistema). */
export function createPlayground(): Pointer {
  const stage = $('#stage')
  const cursor = $('#cursor')
  const target = $('#target')
  const piece = $('#piece')
  const dropZone = $('#drop')
  const source = $('#source')
  const paste = $('#paste')
  const log = $('#log')
  const score = $('#score')

  let x = 0
  let y = 0
  let hits = 0
  let clipboard = ''
  let grabbed: { dx: number; dy: number } | null = null

  const say = (message: string) => (log.textContent = message)

  const isOver = (element: HTMLElement, margin = 0) => {
    const box = element.getBoundingClientRect()
    const area = stage.getBoundingClientRect()
    const px = area.left + x
    const py = area.top + y
    return px >= box.left - margin && px <= box.right + margin && py >= box.top - margin && py <= box.bottom + margin
  }

  const placeTarget = () => {
    const right = hits % 3 === 2
    target.dataset.button = right ? 'right' : 'left'
    target.textContent = right ? 'Direito' : 'Clique'
    target.style.left = `${5 + Math.random() * 70}%`
    target.style.top = `${10 + Math.random() * 20}%`
  }

  const press = (button: 'left' | 'right') => {
    cursor.classList.remove('pulse')
    void cursor.offsetWidth // reinicia a animação
    cursor.classList.add('pulse')
    if (isOver(target) && target.dataset.button === button) {
      score.textContent = String(++hits)
      say('Acertou o alvo.')
      placeTarget()
    } else if (button === 'left' && isOver(source)) {
      source.classList.add('selected')
      say('Texto selecionado. Agora copie.')
    } else {
      say(button === 'left' ? 'Clique.' : 'Clique direito.')
    }
  }

  placeTarget()

  const pointer: Pointer = {
    move(nx, ny) {
      x = nx * stage.clientWidth
      y = ny * stage.clientHeight
      cursor.style.left = `${nx * 100}%`
      cursor.style.top = `${ny * 100}%`
      if (grabbed) {
        const within = (value: number, max: number) => Math.max(0, Math.min(value, max))
        piece.style.left = `${(within(x - grabbed.dx, stage.clientWidth - piece.offsetWidth) / stage.clientWidth) * 100}%`
        piece.style.top = `${(within(y - grabbed.dy, stage.clientHeight - piece.offsetHeight) / stage.clientHeight) * 100}%`
      }
    },
    down() {
      cursor.classList.add('held')
      if (!isOver(piece, 20)) return // margem: o cursor por gestos é menos preciso que o mouse
      const box = piece.getBoundingClientRect()
      const area = stage.getBoundingClientRect()
      grabbed = { dx: x - (box.left - area.left), dy: y - (box.top - area.top) }
      say('Segurando a peça.')
    },
    up() {
      cursor.classList.remove('held')
      if (!grabbed) return
      grabbed = null
      const done = isOver(dropZone)
      dropZone.classList.toggle('done', done)
      say(done ? 'Peça entregue.' : 'Peça solta fora da área.')
    },
    click: () => press('left'),
    rightClick: () => press('right'),
    copy() {
      if (!source.classList.contains('selected')) return say('Clique no texto para selecioná-lo antes de copiar.')
      clipboard = source.textContent!.trim()
      say('Copiado.')
    },
    paste() {
      if (!clipboard) return say('Nada copiado ainda.')
      paste.textContent = clipboard
      say('Colado.')
    },
  }
  pointer.move(0.5, 0.5)
  return pointer
}
