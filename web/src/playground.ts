import type { Pointer } from './pointer.ts'

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!

/** Quais elementos aparecem: tudo, só o de um passo do tutorial, o desafio ou nada. */
export type Scene = 'free' | 'move' | 'click' | 'right' | 'drag' | 'copy' | 'paste' | 'challenge' | 'none'
export type PlayEvent = 'hit' | 'right-hit' | 'miss' | 'select' | 'dragged' | 'copied' | 'pasted'

/** Área de teste: cursor virtual, alvos, peça arrastável e copiar/colar internos (não toca no sistema). */
export function createPlayground() {
  const stage = $('#stage')
  const game = $('.game')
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
  let scene: Scene = 'free'
  let rightTargets = true // falso no modo mão e no clique por permanência
  let listener: (event: PlayEvent) => void = () => {}

  const say = (message: string) => (log.textContent = message)
  const emit = (event: PlayEvent) => listener(event)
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
    if (!box.width) return false // escondido nesta cena
    const area = stage.getBoundingClientRect()
    const px = area.left + x
    const py = area.top + y
    return px >= box.left - margin && px <= box.right + margin && py >= box.top - margin && py <= box.bottom + margin
  }

  const between = (min: number, max: number) => min + Math.random() * (max - min)
  const placeTarget = () => {
    const right = scene === 'right' || (scene === 'free' && rightTargets && hits % 3 === 2)
    target.dataset.button = right ? 'right' : 'left'
    target.textContent = scene === 'move' ? 'Aqui' : right ? 'Direito' : 'Clique'
    // No tutorial o cartão ocupa o alto do palco; o alvo fica embaixo, longe do centro onde o cursor nasce.
    const left = scene === 'free' || scene === 'challenge' ? between(8, 70) : Math.random() < 0.5 ? between(8, 18) : between(60, 70)
    const top = scene === 'free' ? between(16, 32) : scene === 'challenge' ? between(18, 70) : between(58, 66)
    target.style.left = `${left}%`
    target.style.top = `${top}%`
  }

  const press = (button: 'left' | 'right') => {
    cursor.classList.remove('pulse')
    void cursor.offsetWidth // reinicia a animação
    cursor.classList.add('pulse')
    if (scene === 'move' || scene === 'none') return
    if (isOver(target) && target.dataset.button === button) {
      score.textContent = String(++hits)
      complete(button === 'left' ? 'click' : 'right')
      say('Acertou o alvo.')
      placeTarget()
      emit(button === 'left' ? 'hit' : 'right-hit')
    } else if (button === 'left' && isOver(source)) {
      source.classList.add('selected')
      say('Texto selecionado. Agora copie.')
      emit('select')
    } else {
      say(button === 'left' ? 'Clique fora do alvo.' : 'Clique direito fora do alvo.')
      emit('miss')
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
      say(done ? 'Objeto no destino.' : 'Objeto solto fora do destino.')
      if (done) {
        complete('drag')
        emit('dragged')
      }
    },
    click: () => press('left'),
    rightClick: () => press('right'),
    copy() {
      if (!source.classList.contains('selected')) return void say('Clique no texto para selecioná-lo antes de copiar.')
      clipboard = source.textContent!.trim()
      complete('copy')
      say('Copiado.')
      emit('copied')
    },
    paste() {
      if (!clipboard) return void say('Nada copiado ainda.')
      paste.textContent = clipboard
      complete('paste')
      say('Colado.')
      emit('pasted')
    },
  } satisfies Pointer

  return {
    ...pointer,
    on(next: (event: PlayEvent) => void) {
      listener = next
    },
    hovering: () => isOver(target),
    setRightTargets(enabled: boolean) {
      rightTargets = enabled
      if (scene === 'free') placeTarget()
    },
    /** Mostra só o que o momento pede, com peça, destino e textos no estado inicial. */
    show(next: Scene) {
      scene = game.dataset.scene = next
      grabbed = null
      piece.removeAttribute('style')
      for (const element of [cursor, piece, dropZone, source]) element.classList.remove('held', 'grabbed', 'done', 'selected', 'hover')
      // no passo de colar o texto já foi copiado no passo anterior
      clipboard = next === 'paste' ? source.textContent!.trim() : ''
      paste.textContent = pasteHint
      placeTarget()
    },
    reset() {
      hits = 0
      score.textContent = '0'
      document.querySelectorAll('[data-task]').forEach((task) => task.classList.remove('done'))
      countTasks()
      say('Acerte o alvo.')
      this.show('free')
      pointer.move(0.5, 0.5)
    },
  }
}

export type Playground = ReturnType<typeof createPlayground>
