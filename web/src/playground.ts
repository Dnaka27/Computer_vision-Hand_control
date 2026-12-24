import type { Pointer } from './pointer.ts'

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!

/** Área de teste: cursor virtual, alvos, peça arrastável e copiar/colar internos (não toca no sistema). */
export function createPlayground(): Pointer & { reset(): void } {
  const stage = $('#stage')
  const cursor = $('#cursor')
  const target = $('#target')
  const piece = $('#piece')
  const dropZone = $('#drop')
  const source = $('#source')
  const paste = $('#paste')
  const log = $('#log')
  const score = $('#score')
  const pasteHint = paste.textContent!

  let x = 0
  let y = 0
  let hits = 0
  let clipboard = ''
  let grabbed: { dx: number; dy: number } | null = null

  const say = (message: string) => (log.textContent = message)
  // Conta só as tarefas do modo atual, para o título do roteiro recolhido.
  const countTasks = () => {
    const other = document.body.dataset.mode === 'face' ? 'hand-only' : 'face-only'
    const tasks = [...document.querySelectorAll(`[data-task]:not(.${other})`)]
    $('#task-count').textContent = `${tasks.filter((task) => task.classList.contains('done')).length}/${tasks.length}`
  }
  const complete = (task: string) => {
    $(`[data-task="${task}"]`).classList.add('done')
    countTasks()
  }

  const isOver = (element: HTMLElement, margin = 0) => {
    const box = element.getBoundingClientRect()
    const area = stage.getBoundingClientRect()
    const px = area.left + x
    const py = area.top + y
    return px >= box.left - margin && px <= box.right + margin && py >= box.top - margin && py <= box.bottom + margin
  }

  const placeTarget = () => {
    // Só o modo rosto tem clique direito.
    const right = document.body.dataset.mode === 'face' && hits % 3 === 2
    target.dataset.button = right ? 'right' : 'left'
    target.textContent = right ? 'Direito' : 'Clique'
    target.style.left = `${8 + Math.random() * 68}%`
    target.style.top = `${16 + Math.random() * 16}%`
  }

  const press = (button: 'left' | 'right') => {
    cursor.classList.remove('pulse')
    void cursor.offsetWidth // reinicia a animação
    cursor.classList.add('pulse')
    if (isOver(target) && target.dataset.button === button) {
      score.textContent = String(++hits)
      complete(button === 'left' ? 'click' : 'right')
      say('Acertou o alvo.')
      placeTarget()
    } else if (button === 'left' && isOver(source)) {
      source.classList.add('selected')
      say('Texto selecionado. Agora copie.')
    } else {
      say(button === 'left' ? 'Clique fora do alvo.' : 'Clique direito fora do alvo.')
    }
  }

  countTasks()

  const pointer = {
    move(nx: number, ny: number) {
      x = nx * stage.clientWidth
      y = ny * stage.clientHeight
      cursor.style.left = `${nx * 100}%`
      cursor.style.top = `${ny * 100}%`
      for (const element of [target, piece, source]) element.classList.toggle('hover', isOver(element))
      if (grabbed) {
        const within = (value: number, max: number) => Math.max(0, Math.min(value, max))
        piece.style.left = `${(within(x - grabbed.dx, stage.clientWidth - piece.offsetWidth) / stage.clientWidth) * 100}%`
        piece.style.top = `${(within(y - grabbed.dy, stage.clientHeight - piece.offsetHeight) / stage.clientHeight) * 100}%`
        dropZone.classList.toggle('hover', isOver(dropZone))
      }
    },
    down() {
      cursor.classList.add('held')
      if (!isOver(piece, 20)) return // margem: o cursor por gestos é menos preciso que o mouse
      const box = piece.getBoundingClientRect()
      const area = stage.getBoundingClientRect()
      grabbed = { dx: x - (box.left - area.left), dy: y - (box.top - area.top) }
      piece.classList.add('grabbed')
      say('Objeto selecionado.')
    },
    up() {
      cursor.classList.remove('held')
      if (!grabbed) return
      grabbed = null
      piece.classList.remove('grabbed')
      dropZone.classList.remove('hover')
      const done = isOver(dropZone)
      dropZone.classList.toggle('done', done)
      if (done) complete('drag')
      say(done ? 'Objeto no destino.' : 'Objeto solto fora do destino.')
    },
    click: () => press('left'),
    rightClick: () => press('right'),
    copy() {
      if (!source.classList.contains('selected')) return say('Clique no texto para selecioná-lo antes de copiar.')
      clipboard = source.textContent!.trim()
      complete('copy')
      say('Copiado.')
    },
    paste() {
      if (!clipboard) return say('Nada copiado ainda.')
      paste.textContent = clipboard
      complete('paste')
      say('Colado.')
    },
    reset() {
      hits = 0
      clipboard = ''
      grabbed = null
      score.textContent = '0'
      paste.textContent = pasteHint
      piece.removeAttribute('style')
      for (const element of [cursor, piece, dropZone, source]) element.classList.remove('held', 'grabbed', 'done', 'selected', 'hover')
      document.querySelectorAll('[data-task]').forEach((task) => task.classList.remove('done'))
      countTasks()
      say('Acerte o alvo.')
      placeTarget()
      pointer.move(0.5, 0.5)
    },
  }
  return pointer
}
